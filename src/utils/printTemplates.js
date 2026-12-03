function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapThermalDocument(bodyHtml, title = 'Receipt') {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { margin: 0; size: 72mm auto; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 4px 6px;
    width: 68mm;
    max-width: 68mm;
    font-family: 'Courier New', Courier, monospace;
    font-size: 11px;
    line-height: 1.3;
    color: #000;
    background: #fff;
  }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: 700; }
  .title { font-size: 14px; font-weight: 700; letter-spacing: 0.3px; }
  .subtitle { font-size: 10px; }
  .divider { border-top: 1px dashed #000; margin: 5px 0; }
  .double-divider { border-top: 2px solid #000; margin: 5px 0; }
  .row { display: flex; justify-content: space-between; gap: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { padding: 2px 0; vertical-align: top; }
  th { border-bottom: 1px dashed #000; text-align: left; }
  .num { text-align: right; white-space: nowrap; }
  .page-break { page-break-after: always; break-after: page; }
  .badge { display: inline-block; border: 1px solid #000; padding: 1px 5px; font-weight: 700; font-size: 10px; margin-bottom: 3px; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

export function isTandooriItem(item) {
  const itemName = String(item?.name || item?.item_name || '').toLowerCase();
  const catName = String(item?.category_name || item?.category || '').toLowerCase();
  return itemName.includes('tandoori') || catName.includes('tandoori');
}

function buildKotSectionHtml(bill, tandooriItems) {
  const hotel = bill.hotel || {};
  const rows = tandooriItems
    .map(
      (i) => `
      <tr>
        <td class="bold">${escapeHtml(i.name || i.item_name)}</td>
        <td class="num bold">x ${Number(i.quantity || 1)}</td>
      </tr>`
    )
    .join('');

  return `
    <div class="page-break">
      <div class="center">
        <div class="badge">KOT - TANDOORI SECTION</div>
        <div class="bold">${escapeHtml(hotel.name || 'Hotel')}</div>
        <div class="subtitle">Bill No: ${escapeHtml(bill.billNo)} | ${escapeHtml(bill.dateStr)}</div>
        <div class="subtitle">${escapeHtml(bill.orderModeLabel || bill.orderType)} ${bill.isAC ? '(AC)' : '(NON-AC)'}</div>
      </div>
      <div class="divider"></div>
      <table>
        <thead><tr><th>Item</th><th class="num">Qty</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="divider"></div>
      <div class="center subtitle">-- KITCHEN ORDER TICKET --</div>
    </div>
  `;
}

function buildCustomerCopyHtml(bill, copyLabel = '') {
  const hotel = bill.hotel || {};
  const items = Array.isArray(bill.items) ? bill.items : [];
  const subtotal = Number(
    bill.subtotal ?? items.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0)
  );
  const extraCharges = Number(bill.extraCharges || 0);
  const total = Number(bill.total ?? subtotal + extraCharges);

  const rows = items
    .map((i) => {
      const qty = Number(i.quantity || 1);
      const rate = Number(i.price || i.rate || 0);
      const amt = qty * rate;
      return `
        <tr>
          <td>${escapeHtml(i.name || i.item_name)}</td>
          <td class="num">${rate.toFixed(0)}</td>
          <td class="num">${qty % 1 ? qty.toFixed(2) : qty}</td>
          <td class="num">${amt.toFixed(2)}</td>
        </tr>`;
    })
    .join('');

  return `
    <div>
      <div class="center">
        ${copyLabel ? `<div class="badge">${escapeHtml(copyLabel)}</div>` : ''}
        <div class="title">${escapeHtml(hotel.name || 'New Hotel')}</div>
        ${hotel.branchName ? `<div class="subtitle bold">${escapeHtml(hotel.branchName)}</div>` : ''}
        ${hotel.address ? `<div class="subtitle">${escapeHtml(hotel.address)}</div>` : ''}
        ${hotel.phone ? `<div class="subtitle">Ph: ${escapeHtml(hotel.phone)}</div>` : ''}
        ${hotel.gstin ? `<div class="subtitle">GSTIN: ${escapeHtml(hotel.gstin)}</div>` : ''}
        ${hotel.fssai ? `<div class="subtitle">FSSAI: ${escapeHtml(hotel.fssai)}</div>` : ''}
      </div>
      <div class="divider"></div>
      <div class="row"><span class="bold">Bill No: ${escapeHtml(bill.billNo)}</span><span>${escapeHtml(bill.dateShort || '')}</span></div>
      <div class="row"><span>Time: ${escapeHtml(bill.timeStr || '')}</span><span>Mode: ${escapeHtml(bill.orderModeLabel || bill.orderType)}</span></div>
      <div class="row"><span>Hall: ${bill.isAC ? 'AC' : 'NON-AC'}</span><span>Pay: ${escapeHtml(bill.paymentMethod || 'Cash')}</span></div>
      ${bill.customerName ? `<div>Customer: ${escapeHtml(bill.customerName)}</div>` : ''}
      ${bill.customerPhone ? `<div>Phone: ${escapeHtml(bill.customerPhone)}</div>` : ''}
      ${bill.deliveryAddress ? `<div>Addr: ${escapeHtml(bill.deliveryAddress)}</div>` : ''}
      ${bill.futureDeliveryStr ? `<div class="bold">Delivery: ${escapeHtml(bill.futureDeliveryStr)}</div>` : ''}
      <div class="divider"></div>
      <table>
        <thead>
          <tr><th>Item</th><th class="num">Rate</th><th class="num">Qty</th><th class="num">Amt</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="divider"></div>
      <div class="row"><span>Subtotal</span><span>Rs.${subtotal.toFixed(2)}</span></div>
      ${extraCharges > 0 ? `<div class="row"><span>Extra Charges</span><span>Rs.${extraCharges.toFixed(2)}</span></div>` : ''}
      <div class="double-divider"></div>
      <div class="row bold" style="font-size:13px;"><span>TOTAL</span><span>Rs.${total.toFixed(2)}</span></div>
      <div class="divider"></div>
      <div class="center subtitle">Thank you! Visit Again</div>
    </div>
  `;
}

export function buildBillThermalHtml(bill, options = {}) {
  const items = Array.isArray(bill.items) ? bill.items : [];
  const tandooriItems = items.filter(isTandooriItem);

  let sections = '';
  if (tandooriItems.length > 0 && !options.skipKot) {
    sections += buildKotSectionHtml(bill, tandooriItems);
  }
  sections += buildCustomerCopyHtml(bill, options.copyLabel || '');

  if (options.printHotelCopy) {
    sections += `<div class="page-break"></div>`;
    sections += buildCustomerCopyHtml(bill, 'HOTEL COPY');
  }

  return wrapThermalDocument(sections, `Bill ${bill.billNo || ''}`);
}

function formatPrintTimestamp12h(now = new Date()) {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const time = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${dd}/${mm}/${yyyy} ${time}`;
}

export function buildItemCodesHtml(items = [], hotel = {}) {
  const rows = items
    .map(
      (it) => `
      <tr>
        <td class="bold">${escapeHtml(it.item_code || it.product_code || it.id)}</td>
        <td>${escapeHtml(it.name)}</td>
        <td class="num">${Number(it.price || 0).toFixed(0)}</td>
      </tr>`
    )
    .join('');

  return wrapThermalDocument(
    `
      <div class="center">
        <div class="title">${escapeHtml(hotel.name || 'Menu Item Codes')}</div>
        <div class="subtitle">Printed: ${escapeHtml(formatPrintTimestamp12h())}</div>
      </div>
      <div class="divider"></div>
      <table>
        <thead><tr><th>Code</th><th>Item Name</th><th class="num">Rate</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `,
    'Menu Item Codes'
  );
}

export function buildHourlyReportHtml(title, rows = [], totalRevenue = 0, hotel = {}) {
  const trs = rows
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.hourLabel || r.hour)}</td>
        <td class="num">${r.ordersCount ?? r.orders ?? 0}</td>
        <td class="num">${Number(r.revenue ?? r.total ?? 0).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return wrapThermalDocument(
    `
      <div class="center">
        <div class="title">${escapeHtml(hotel.name || 'Sales Report')}</div>
        <div class="bold">${escapeHtml(title)}</div>
        <div class="subtitle">${escapeHtml(formatPrintTimestamp12h())}</div>
      </div>
      <div class="divider"></div>
      <table>
        <thead><tr><th>Hour</th><th class="num">Bills</th><th class="num">Amount</th></tr></thead>
        <tbody>${trs}</tbody>
      </table>
      <div class="double-divider"></div>
      <div class="row bold"><span>TOTAL</span><span>Rs.${Number(totalRevenue || 0).toFixed(2)}</span></div>
    `,
    title
  );
}

export function buildItemWiseReportHtml(title, rows = [], totalRevenue = 0, hotel = {}) {
  const trs = rows
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.name)}</td>
        <td class="num">${Number(r.quantity || 0)}</td>
        <td class="num">${Number(r.revenue || 0).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return wrapThermalDocument(
    `
      <div class="center">
        <div class="title">${escapeHtml(hotel.name || 'Item Sales Report')}</div>
        <div class="bold">${escapeHtml(title)}</div>
        <div class="subtitle">${escapeHtml(formatPrintTimestamp12h())}</div>
      </div>
      <div class="divider"></div>
      <table>
        <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Amt</th></tr></thead>
        <tbody>${trs}</tbody>
      </table>
      <div class="double-divider"></div>
      <div class="row bold"><span>TOTAL</span><span>Rs.${Number(totalRevenue || 0).toFixed(2)}</span></div>
    `,
    title
  );
}
