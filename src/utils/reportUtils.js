export function getLocalDateStr(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateDDMMYYYY(raw = new Date()) {
  const dt = parseOrderDate(raw);
  if (Number.isNaN(dt.getTime())) return '';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Parses timestamps safely into local Date.
 * FastAPI/Postgres often returns naive UTC ISO strings without a trailing 'Z'
 * (e.g. "2026-12-02T14:25:00.123456"), which JS would otherwise treat as local time.
 */
export function parseOrderDate(rawTs) {
  if (rawTs instanceof Date) return rawTs;
  if (typeof rawTs === 'number') return new Date(rawTs);
  const str = String(rawTs || '').trim();
  if (!str) return new Date();

  const normalized = str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str;
  const hasIsoDateAndTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(normalized);
  const hasTz = /([Zz]|[+-]\d{2}:?\d{2})$/.test(normalized);

  if (hasIsoDateAndTime && !hasTz) {
    return new Date(`${normalized}Z`);
  }
  return new Date(normalized);
}

export function formatTime12h(rawTs) {
  const dt = parseOrderDate(rawTs);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatHourRange12h(hr24) {
  const h = ((Number(hr24) % 24) + 24) % 24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const padded = String(h12).padStart(2, '0');
  return `${padded}:00 ${period} - ${padded}:59 ${period}`;
}

export function extractOrdersList(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  return data.orders || data.items || data.data || data.results || [];
}

export function extractOrderItems(order) {
  if (!order || typeof order !== 'object') return [];
  const list =
    order.items ||
    order.order_items ||
    order.line_items ||
    order.cart ||
    order.details ||
    order.products ||
    [];
  return Array.isArray(list) ? list : [];
}

/**
 * Merges two order lists (e.g. /orders and /reports/total-sales), enriching any
 * order missing items when the matching order in the secondary list has them.
 */
export function mergeOrdersWithFallback(primaryOrders = [], secondaryOrders = []) {
  const byClientId = new Map();
  const byId = new Map();
  const byBillNo = new Map();

  for (const sec of Array.isArray(secondaryOrders) ? secondaryOrders : []) {
    if (!sec) continue;
    if (sec.client_order_id) byClientId.set(String(sec.client_order_id), sec);
    if (sec.id != null) byId.set(String(sec.id), sec);
    const secBill = sec.bill_no ?? sec.bill_number ?? sec.billNo;
    if (secBill != null) byBillNo.set(String(secBill), sec);
  }

  const seenClientIds = new Set();
  const seenIds = new Set();
  const seenBills = new Set();
  const result = [];

  for (const ord of Array.isArray(primaryOrders) ? primaryOrders : []) {
    if (!ord) continue;
    const cid = ord.client_order_id ? String(ord.client_order_id) : null;
    const oid = ord.id != null ? String(ord.id) : (ord.order_id != null ? String(ord.order_id) : null);
    const bill = ord.bill_no ?? ord.bill_number ?? ord.billNo;
    const billKey = bill != null ? String(bill) : null;

    const match =
      (cid && byClientId.get(cid)) ||
      (oid && byId.get(oid)) ||
      (billKey && byBillNo.get(billKey)) ||
      null;

    const existingItems = extractOrderItems(ord);
    const matchItems = match ? extractOrderItems(match) : [];

    const enriched =
      match && existingItems.length === 0 && matchItems.length > 0
        ? { ...match, ...ord, items: matchItems }
        : ord;

    if (cid) seenClientIds.add(cid);
    if (oid) seenIds.add(oid);
    if (billKey) seenBills.add(billKey);
    result.push(enriched);
  }

  for (const sec of Array.isArray(secondaryOrders) ? secondaryOrders : []) {
    if (!sec) continue;
    const cid = sec.client_order_id ? String(sec.client_order_id) : null;
    const oid = sec.id != null ? String(sec.id) : null;
    const bill = sec.bill_no ?? sec.bill_number ?? sec.billNo;
    const billKey = bill != null ? String(bill) : null;
    if ((cid && seenClientIds.has(cid)) || (oid && seenIds.has(oid)) || (billKey && seenBills.has(billKey))) {
      continue;
    }
    result.push(sec);
  }

  return result;
}

export function isOrderAC(order) {
  if (!order) return false;
  if (order.is_ac === true || order.isAC === true) return true;
  const table = String(order.table_number || order.table || '').toUpperCase();
  return table.includes('(AC)') || table === 'AC';
}

export function getOrderTimestamp(order) {
  return (
    order?.timestamp ||
    order?.created_at ||
    order?.order_date ||
    order?.createdAt ||
    order?.date ||
    new Date().toISOString()
  );
}

export function getOrderTotal(order) {
  if (order?.total_amount != null) return Number(order.total_amount);
  if (order?.total != null) return Number(order.total);
  const items = extractOrderItems(order);
  const sub = items.reduce((s, i) => {
    const qty = Number(i.quantity ?? i.qty ?? i.count ?? 1);
    const rate = Number(i.price ?? i.unit_price ?? i.rate ?? i.menu_item?.price ?? 0);
    return s + rate * qty;
  }, 0);
  return sub + Number(order?.extra_charges ?? order?.extraCharges ?? 0);
}

export function filterOrdersByDateAndAc(orders = [], { fromDate, toDate, acFilter = 'all' } = {}) {
  const from = fromDate || getLocalDateStr();
  const to = toDate || from;

  return (Array.isArray(orders) ? orders : []).filter((o) => {
    let day = o.businessDate;
    if (!day) {
      const dt = parseOrderDate(getOrderTimestamp(o));
      day = Number.isNaN(dt.getTime()) ? String(getOrderTimestamp(o)).slice(0, 10) : getLocalDateStr(dt);
    }
    if (day < from || day > to) return false;
    if (acFilter === 'ac') return isOrderAC(o);
    if (acFilter === 'non-ac') return !isOrderAC(o);
    return true;
  });
}

export function aggregateHourlySales(orders = []) {
  const map = new Map();
  let totalRevenue = 0;

  for (const o of orders) {
    const dt = parseOrderDate(getOrderTimestamp(o));
    const hr = Number.isNaN(dt.getTime()) ? 0 : dt.getHours();
    const label = formatHourRange12h(hr);
    const amt = getOrderTotal(o);
    totalRevenue += amt;
    const prev = map.get(hr) || { hour: hr, hourLabel: label, ordersCount: 0, revenue: 0 };
    prev.ordersCount += 1;
    prev.revenue += amt;
    map.set(hr, prev);
  }

  if (map.size === 0) {
    return { rows: [], totalRevenue: 0 };
  }

  const hours = Array.from(map.keys());
  const minHour = Math.min(...hours);
  const maxHour = Math.max(...hours);

  const rows = [];
  for (let hr = minHour; hr <= maxHour; hr += 1) {
    rows.push(
      map.get(hr) || {
        hour: hr,
        hourLabel: formatHourRange12h(hr),
        ordersCount: 0,
        revenue: 0,
      }
    );
  }

  return { rows, totalRevenue };
}

export function aggregateItemWiseSales(orders = []) {
  const map = new Map();
  let totalRevenue = 0;

  for (const o of orders) {
    const items = extractOrderItems(o);
    for (const it of items) {
      const name =
        it.name ||
        it.item_name ||
        it.menu_item_name ||
        it.product_name ||
        it.title ||
        it.menu_item?.name ||
        it.item?.name ||
        'Item';
      const qty = Number(it.quantity ?? it.qty ?? it.count ?? 1);
      const rate = Number(it.price ?? it.unit_price ?? it.rate ?? it.menu_item?.price ?? 0);
      const rev =
        it.total_price != null
          ? Number(it.total_price)
          : it.subtotal != null
          ? Number(it.subtotal)
          : it.amount != null
          ? Number(it.amount)
          : qty * rate;
      totalRevenue += rev;
      const prev = map.get(name) || { name, quantity: 0, revenue: 0 };
      prev.quantity += qty;
      prev.revenue += rev;
      map.set(name, prev);
    }
    const extra = Number(o.extra_charges ?? o.extraCharges ?? 0);
    if (extra > 0) {
      totalRevenue += extra;
      const prev = map.get('Extra Charges') || { name: 'Extra Charges', quantity: 0, revenue: 0 };
      prev.quantity += 1;
      prev.revenue += extra;
      map.set('Extra Charges', prev);
    }
  }

  const rows = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  return { rows, totalRevenue };
}

/**
 * Normalizes rows returned directly from /reports/items or /reports/total-sales
 */
export function normalizeServerItemReport(data) {
  const raw = Array.isArray(data)
    ? data
    : data?.items || data?.report || data?.data || [];
  if (!Array.isArray(raw) || raw.length === 0) return { rows: [], totalRevenue: 0 };
  let totalRevenue = 0;
  const rows = raw.map((r) => {
    const rev = Number(r.revenue ?? r.total_revenue ?? r.amount ?? r.total ?? 0);
    totalRevenue += rev;
    return {
      name: r.name || r.item_name || r.menu_item_name || 'Item',
      quantity: Number(r.quantity ?? r.total_quantity ?? r.qty ?? 0),
      revenue: rev,
    };
  });
  return { rows, totalRevenue: Number(data?.total_sales ?? data?.total_revenue ?? totalRevenue) };
}

function parseTimelineHour(label) {
  const m = String(label || '').match(/^\s*(\d{1,2})\s*(AM|PM)/i);
  if (!m) return null;
  let hr = Number(m[1]) % 12;
  if (m[2].toUpperCase() === 'PM') hr += 12;
  return hr;
}

/**
 * Normalizes rows returned directly from /reports/hourly (supports both `hours` and `timeline`)
 */
export function normalizeServerHourlyReport(data) {
  if (Array.isArray(data?.timeline)) {
    const nonZero = [];
    let totalRevenue = 0;
    for (const entry of data.timeline) {
      const hr = parseTimelineHour(entry?.time);
      const rev = Number(entry?.sales ?? entry?.revenue ?? entry?.amount ?? 0);
      if (hr === null) continue;
      totalRevenue += rev;
      if (rev > 0) {
        nonZero.push({
          hour: hr,
          hourLabel: formatHourRange12h(hr),
          ordersCount: Number(entry?.ordersCount ?? entry?.orders ?? entry?.count ?? 0),
          revenue: rev,
        });
      }
    }
    if (nonZero.length === 0) {
      return { rows: [], totalRevenue: Number(data?.total_sales ?? 0) };
    }
    const byHr = new Map(nonZero.map((r) => [r.hour, r]));
    const minH = Math.min(...byHr.keys());
    const maxH = Math.max(...byHr.keys());
    const rows = [];
    for (let hr = minH; hr <= maxH; hr += 1) {
      rows.push(
        byHr.get(hr) || {
          hour: hr,
          hourLabel: formatHourRange12h(hr),
          ordersCount: 0,
          revenue: 0,
        }
      );
    }
    return { rows, totalRevenue: Number(data?.total_sales ?? data?.total_revenue ?? totalRevenue) };
  }

  const raw = Array.isArray(data)
    ? data
    : data?.hours || data?.hourly || data?.items || data?.data || [];
  if (!Array.isArray(raw) || raw.length === 0) return { rows: [], totalRevenue: 0 };
  const map = new Map();
  let totalRevenue = 0;
  for (const r of raw) {
    const hr = Number(r.hour ?? r.hr ?? 0);
    const rev = Number(r.revenue ?? r.total ?? r.amount ?? 0);
    totalRevenue += rev;
    map.set(hr, {
      hour: hr,
      hourLabel: formatHourRange12h(hr),
      ordersCount: Number(r.ordersCount ?? r.orders ?? r.bill_count ?? r.count ?? 0),
      revenue: rev,
    });
  }
  const hours = Array.from(map.keys());
  const minH = Math.min(...hours);
  const maxH = Math.max(...hours);
  const rows = [];
  for (let hr = minH; hr <= maxH; hr += 1) {
    rows.push(
      map.get(hr) || {
        hour: hr,
        hourLabel: formatHourRange12h(hr),
        ordersCount: 0,
        revenue: 0,
      }
    );
  }
  return { rows, totalRevenue: Number(data?.total_sales ?? data?.total_revenue ?? totalRevenue) };
}
