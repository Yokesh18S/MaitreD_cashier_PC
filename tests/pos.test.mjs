import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { generateInvoicePdfBuffer, formatCompanionTextReceipt } = require('../electron/whatsappSender.js');

import {
  findMenuItemByCode,
  addOrIncrementCartItem,
  applyAcModeToCart,
  shouldIgnoreSpacebar,
  resolveNextZone,
} from '../src/utils/cashierKeyboard.js';

import {
  isOrderAC,
  filterOrdersByDateAndAc,
  aggregateHourlySales,
  aggregateItemWiseSales,
  parseOrderDate,
  formatHourRange12h,
  formatDateDDMMYYYY,
  extractOrdersList,
  mergeOrdersWithFallback,
  normalizeServerItemReport,
  normalizeServerHourlyReport,
} from '../src/utils/reportUtils.js';

import { resolveBranchInfo, registerBranchesFromServer } from '../src/utils/branchUtils.js';
import {
  isTandooriItem,
  buildBillThermalHtml,
  buildItemCodesHtml,
} from '../src/utils/printTemplates.js';

test('PDF-1.4 invoice generator outputs valid %PDF-1.4 binary with trailer and EOF', () => {
  const buf = generateInvoicePdfBuffer({
    billNo: 42,
    hotel: { name: 'Aurora Grand', branchName: 'Downtown', gstin: '29ABCDE1234F1Z5' },
    items: [
      { name: 'Masala Dosa', quantity: 2, price: 90 },
      { name: 'Filter Coffee', quantity: 1.5, price: 40 },
    ],
    extraCharges: 10,
    total: 250,
  });
  const txt = buf.toString('utf8');
  assert.ok(txt.startsWith('%PDF-1.4'));
  assert.ok(txt.includes('AURORA GRAND'));
  assert.ok(txt.includes('TAX INVOICE / BILL NO: 42'));
  assert.ok(txt.includes('Masala Dosa'));
  assert.ok(txt.includes('%%EOF'));

  const waText = formatCompanionTextReceipt({
    billNo: 42,
    hotel: { name: 'Aurora Grand' },
    items: [{ name: 'Masala Dosa', quantity: 2, price: 90 }],
    total: 180,
  });
  assert.ok(waText.includes('*Aurora Grand*'));
  assert.ok(waText.includes('Bill No: *42*'));
});

test('Cashier keyboard helpers: lookup, AC surcharge, Spacebar guard, Zone navigation', () => {
  const menu = [
    { id: 101, item_code: 'MD01', name: 'Masala Dosa', price: 80 },
    { id: 102, product_code: 'FC02', name: 'Filter Coffee', price: 30 },
  ];

  assert.equal(findMenuItemByCode(menu, 'md01')?.id, 101);
  assert.equal(findMenuItemByCode(menu, 'fc02')?.id, 102);
  assert.equal(findMenuItemByCode(menu, '101')?.id, 101);
  assert.equal(findMenuItemByCode(menu, 'missing'), null);

  // Add item when AC is OFF then toggle ON and OFF
  const { nextCart } = addOrIncrementCartItem([], menu[0], false, 10);
  assert.equal(nextCart[0].price, 80);
  assert.equal(nextCart[0].original_rate, 80);

  const acCart = applyAcModeToCart(nextCart, true, 10);
  assert.equal(acCart[0].price, 90);
  assert.equal(acCart[0].original_rate, 80);

  const { nextCart: addedInAc } = addOrIncrementCartItem(acCart, menu[1], true, 10);
  assert.equal(addedInAc[1].price, 40);

  const restoredCart = applyAcModeToCart(addedInAc, false, 10);
  assert.equal(restoredCart[0].price, 80);
  assert.equal(restoredCart[1].price, 30);

  // Spacebar guards
  assert.equal(shouldIgnoreSpacebar({ hasOpenModal: true }), true);
  assert.equal(shouldIgnoreSpacebar({ hasOpenModal: false, activeAllowSpace: 'true' }), true);
  assert.equal(shouldIgnoreSpacebar({ hasOpenModal: false, activeZone: '2' }), true);
  assert.equal(shouldIgnoreSpacebar({ hasOpenModal: false, activeZone: '1', productCodeValue: 'MD' }), true);
  assert.equal(shouldIgnoreSpacebar({ hasOpenModal: false, activeZone: '1', productCodeValue: '' }), false);
  assert.equal(shouldIgnoreSpacebar({ hasOpenModal: false, activeZone: '0', productCodeValue: '' }), false);

  // Zone navigation
  assert.equal(resolveNextZone(null, 'down'), 1);
  assert.equal(resolveNextZone(0, 'down'), 1);
  assert.equal(resolveNextZone(5, 'down'), 5);
  assert.equal(resolveNextZone(0, 'up'), 0);
  assert.equal(resolveNextZone(3, 'up'), 2);
});

test('Report aggregation & AC filtering', () => {
  const orders = [
    {
      id: 1,
      businessDate: '2026-12-02',
      timestamp: '2026-12-02T10:15:00.000Z',
      is_ac: false,
      total_amount: 200,
      items: [{ name: 'Idli', quantity: 4, price: 50 }],
    },
    {
      id: 2,
      businessDate: '2026-12-02',
      timestamp: '2026-12-02T10:45:00.000Z',
      is_ac: true,
      table_number: 'Take Away (AC)',
      total_amount: 120,
      items: [{ name: 'Idli', quantity: 2, price: 60 }],
    },
  ];

  assert.equal(isOrderAC(orders[0]), false);
  assert.equal(isOrderAC(orders[1]), true);

  const nonAc = filterOrdersByDateAndAc(orders, {
    fromDate: '2026-12-02',
    toDate: '2026-12-02',
    acFilter: 'non-ac',
  });
  assert.equal(nonAc.length, 1);
  assert.equal(aggregateHourlySales(nonAc).totalRevenue, 200);
  assert.equal(aggregateItemWiseSales(nonAc).rows[0].quantity, 4);

  // Naive UTC timestamp without Z must equal UTC Z timestamp (no local timezone shift)
  const naive = parseOrderDate('2026-12-02T14:25:00.123456');
  const explicit = parseOrderDate('2026-12-02T14:25:00.123456Z');
  assert.equal(naive.getTime(), explicit.getTime());

  // 12-hour format buckets
  assert.equal(formatHourRange12h(0), '12:00 AM - 12:59 AM');
  assert.equal(formatHourRange12h(9), '09:00 AM - 09:59 AM');
  assert.equal(formatHourRange12h(12), '12:00 PM - 12:59 PM');
  assert.equal(formatHourRange12h(19), '07:00 PM - 07:59 PM');

  // Empty in-between hours should appear with 0 bills & 0 revenue
  const sparseOrders = [
    { id: 10, timestamp: new Date(2026, 11, 2, 9, 15).toISOString(), total_amount: 100 },
    { id: 11, timestamp: new Date(2026, 11, 2, 12, 30).toISOString(), total_amount: 250 },
  ];
  const hourly = aggregateHourlySales(sparseOrders);
  assert.equal(hourly.rows.length, 4); // 9 AM, 10 AM, 11 AM, 12 PM
  assert.equal(hourly.rows[0].hourLabel, '09:00 AM - 09:59 AM');
  assert.equal(hourly.rows[1].hourLabel, '10:00 AM - 10:59 AM');
  assert.equal(hourly.rows[1].ordersCount, 0);
  assert.equal(hourly.rows[1].revenue, 0);
  assert.equal(hourly.rows[2].hourLabel, '11:00 AM - 11:59 AM');
  assert.equal(hourly.rows[2].ordersCount, 0);
  assert.equal(hourly.rows[3].hourLabel, '12:00 PM - 12:59 PM');
  assert.equal(hourly.rows[3].ordersCount, 1);
  assert.equal(hourly.totalRevenue, 350);

  // DD/MM/YYYY formatting
  assert.equal(formatDateDDMMYYYY(new Date(2026, 11, 2, 19, 0)), '02/12/2026');

  // Flexible backend order list & item field aliases (order_items, menu_item_name, qty, unit_price)
  const paginated = extractOrdersList({
    items: [
      {
        id: 55,
        created_at: '2026-12-03T03:45:00',
        order_items: [{ menu_item_name: 'Ghee Roast', qty: 2, unit_price: 95 }],
      },
    ],
  });
  assert.equal(paginated.length, 1);
  const itemAgg = aggregateItemWiseSales(paginated);
  assert.equal(itemAgg.rows[0].name, 'Ghee Roast');
  assert.equal(itemAgg.rows[0].quantity, 2);
  assert.equal(itemAgg.totalRevenue, 190);

  // /reports/items & /reports/hourly normalizers
  const srvItems = normalizeServerItemReport({
    items: [{ item_name: 'Idli', total_quantity: 5, total_revenue: 175 }],
  });
  assert.equal(srvItems.rows[0].name, 'Idli');
  assert.equal(srvItems.totalRevenue, 175);

  const srvHourly = normalizeServerHourlyReport([
    { hour: 9, orders: 2, revenue: 120 },
    { hour: 11, orders: 1, revenue: 80 },
  ]);
  assert.equal(srvHourly.rows.length, 3);
  assert.equal(srvHourly.rows[1].ordersCount, 0);
});

test('Branch resolution by ID and name', () => {
  registerBranchesFromServer([
    { id: 'b-99', name: 'Crestview Palace', branch_name: 'East Wing', gstin: '33XYZ' },
  ]);
  const byId = resolveBranchInfo('b-99');
  assert.equal(byId.name, 'Crestview Palace');
  assert.equal(byId.gstin, '33XYZ');

  const byName = resolveBranchInfo(null, 'Crestview Palace');
  assert.equal(byName.id, 'b-99');
});

test('Thermal printing templates: Tandoori KOT split, F4 HOTEL COPY, and F9 Item Codes', () => {
  const tandooriItem = { name: 'Tandoori Roti', category_name: 'Breads', quantity: 2, price: 35 };
  const normalItem = { name: 'Paneer Butter Masala', category_name: 'Curries', quantity: 1, price: 220 };
  assert.equal(isTandooriItem(tandooriItem), true);
  assert.equal(isTandooriItem(normalItem), false);

  const html = buildBillThermalHtml(
    {
      billNo: 15,
      hotel: { name: 'New Hotel', gstin: 'GST123', fssai: 'FSSAI456' },
      dateStr: '02/12/2026',
      orderModeLabel: 'Dine In',
      isAC: true,
      paymentMethod: 'UPI',
      items: [tandooriItem, normalItem],
      subtotal: 290,
      total: 290,
    },
    { printHotelCopy: true }
  );

  assert.ok(html.includes('KOT - TANDOORI SECTION'));
  assert.ok(html.includes('page-break'));
  assert.ok(html.includes('HOTEL COPY'));
  assert.ok(html.includes('GSTIN: GST123'));
  assert.ok(html.includes('FSSAI: FSSAI456'));

  const codesHtml = buildItemCodesHtml([{ item_code: 'TR01', name: 'Tandoori Roti', price: 35 }], {
    name: 'New Hotel',
  });
  assert.ok(codesHtml.includes('TR01'));
  assert.ok(codesHtml.includes('Tandoori Roti'));
});

test('Backend /reports/items, /reports/hourly timeline, and /reports/total-sales compatibility', () => {
  // Backend /reports/items format: { items: [{ name, rate, qty, amount }], total_sales }
  const backendItems = normalizeServerItemReport({
    items: [
      { name: 'Idly (2)', rate: 35, qty: 2, amount: 70 },
      { name: 'Ghee Dosai', rate: 120, qty: 1, amount: 120 },
    ],
    total_sales: 190,
  });
  assert.equal(backendItems.rows.length, 2);
  assert.equal(backendItems.rows[0].name, 'Idly (2)');
  assert.equal(backendItems.rows[0].quantity, 2);
  assert.equal(backendItems.rows[0].revenue, 70);
  assert.equal(backendItems.totalRevenue, 190);

  // Backend /reports/hourly timeline format: { timeline: [{ time: "9 AM To 10 AM", sales: 70 }], total_sales }
  const backendHourly = normalizeServerHourlyReport({
    timeline: [
      { time: '8 AM To 9 AM', sales: 0 },
      { time: '9 AM To 10 AM', sales: 70 },
      { time: '10 AM To 11 AM', sales: 0 },
      { time: '11 AM To 12 PM', sales: 120 },
    ],
    total_sales: 190,
  });
  assert.equal(backendHourly.rows.length, 3); // 9 AM, 10 AM, 11 AM
  assert.equal(backendHourly.rows[0].hourLabel, '09:00 AM - 09:59 AM');
  assert.equal(backendHourly.rows[0].revenue, 70);
  assert.equal(backendHourly.rows[2].revenue, 120);
  assert.equal(backendHourly.totalRevenue, 190);

  // Enrich /orders missing items from /reports/total-sales orders array
  const enriched = mergeOrdersWithFallback(
    [{ id: 41, bill_no: 125, client_order_id: 'ord_41', total_amount: 45, items: [] }],
    [
      {
        id: 41,
        bill_no: 125,
        client_order_id: 'ord_41',
        total_amount: 45,
        items: [{ name: 'Coffee', quantity: 1, rate: 45, amount: 45 }],
      },
      {
        id: 42,
        bill_no: 126,
        total_amount: 120,
        items: [{ name: 'Ghee Dosai', quantity: 1, rate: 120, amount: 120 }],
      },
    ]
  );
  assert.equal(enriched.length, 2);
  assert.equal(enriched[0].items[0].name, 'Coffee');
  const agg = aggregateItemWiseSales(enriched);
  assert.equal(agg.rows.length, 2);
  assert.equal(agg.totalRevenue, 165);
});
