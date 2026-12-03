/**
 * Pure-JS PDF-1.4 Tax Invoice Generator & Meta WhatsApp Cloud API Dispatcher
 */

function sanitizePdfText(text) {
  return String(text ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function padRight(str, len) {
  const s = String(str ?? '');
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

function padLeft(str, len) {
  const s = String(str ?? '');
  return s.length >= len ? s.slice(0, len) : ' '.repeat(len - s.length) + s;
}

/**
 * Generates a valid PDF-1.4 Buffer representing a tax invoice / receipt.
 * Uses pure JS with built-in Courier Type1 font (no external dependencies).
 */
function generateInvoicePdfBuffer(bill) {
  const hotel = bill.hotel || {};
  const hotelName = hotel.name || process.env.EXPO_PUBLIC_HOTEL_NAME || 'New Hotel';
  const branchName = hotel.branchName || process.env.EXPO_PUBLIC_BRANCH_NAME || '';
  const address = hotel.address || process.env.EXPO_PUBLIC_HOTEL_ADDRESS || '';
  const phone = hotel.phone || process.env.EXPO_PUBLIC_HOTEL_PHONE || '';
  const gstin = hotel.gstin || process.env.EXPO_PUBLIC_HOTEL_GSTIN || '';
  const fssai = hotel.fssai || process.env.EXPO_PUBLIC_HOTEL_FSSAI || '';

  const lines = [];
  const sep = '------------------------------------------------';
  lines.push(hotelName.toUpperCase());
  if (branchName) lines.push(branchName);
  if (address) lines.push(address);
  if (phone) lines.push(`Tel: ${phone}`);
  if (gstin) lines.push(`GSTIN: ${gstin}`);
  if (fssai) lines.push(`FSSAI: ${fssai}`);
  lines.push(sep);
  lines.push(`TAX INVOICE / BILL NO: ${bill.billNo || bill.bill_number || '-'}`);
  lines.push(`Date: ${bill.dateStr || new Date().toLocaleString()}`);
  lines.push(`Mode: ${bill.orderModeLabel || bill.orderType || 'Take Away'} (${bill.isAC ? 'AC' : 'NON-AC'})`);
  lines.push(`Payment: ${bill.paymentMethod || 'Cash'}`);
  if (bill.customerName) lines.push(`Customer: ${bill.customerName}`);
  if (bill.customerPhone) lines.push(`Phone: ${bill.customerPhone}`);
  if (bill.deliveryAddress) lines.push(`Address: ${bill.deliveryAddress}`);
  lines.push(sep);
  lines.push(`${padRight('ITEM', 22)} ${padLeft('QTY', 5)} ${padLeft('RATE', 8)} ${padLeft('AMT', 10)}`);
  lines.push(sep);

  const items = Array.isArray(bill.items) ? bill.items : [];
  for (const item of items) {
    const qty = Number(item.quantity || 1);
    const rate = Number(item.price || item.rate || 0);
    const amt = qty * rate;
    const name = String(item.name || item.item_name || 'Item');
    if (name.length > 22) {
      lines.push(name.slice(0, 48));
      lines.push(`${padRight('', 22)} ${padLeft(qty.toFixed(qty % 1 ? 2 : 0), 5)} ${padLeft(rate.toFixed(2), 8)} ${padLeft(amt.toFixed(2), 10)}`);
    } else {
      lines.push(`${padRight(name, 22)} ${padLeft(qty.toFixed(qty % 1 ? 2 : 0), 5)} ${padLeft(rate.toFixed(2), 8)} ${padLeft(amt.toFixed(2), 10)}`);
    }
  }

  lines.push(sep);
  const subtotal = Number(bill.subtotal ?? items.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0));
  const extraCharges = Number(bill.extraCharges || 0);
  const total = Number(bill.total ?? subtotal + extraCharges);

  lines.push(`${padRight('Subtotal:', 37)} ${padLeft('Rs.' + subtotal.toFixed(2), 10)}`);
  if (extraCharges > 0) {
    lines.push(`${padRight('Extra Charges:', 37)} ${padLeft('Rs.' + extraCharges.toFixed(2), 10)}`);
  }
  lines.push(`${padRight('GRAND TOTAL:', 37)} ${padLeft('Rs.' + total.toFixed(2), 10)}`);
  lines.push(sep);
  lines.push('Thank you for dining with us! Visit again.');

  // Build PDF content stream
  const pageWidth = 595;
  const pageHeight = Math.max(420, 120 + lines.length * 14);
  let y = pageHeight - 40;
  const textOps = ['BT', '/F1 10 Tf'];
  for (const line of lines) {
    textOps.push(`1 0 0 1 36 ${y} Tm (${sanitizePdfText(line)}) Tj`);
    y -= 14;
  }
  textOps.push('ET');
  const streamContent = textOps.join('\n');

  const objects = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n`);
  objects.push(`4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`);
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n');

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length > 10) return digits;
  return '';
}

function formatCompanionTextReceipt(bill) {
  const hotel = bill.hotel || {};
  const hotelName = hotel.name || process.env.EXPO_PUBLIC_HOTEL_NAME || 'New Hotel';
  const items = Array.isArray(bill.items) ? bill.items : [];
  const lines = [
    `*${hotelName}*`,
    `Bill No: *${bill.billNo || '-'}*`,
    `Date: ${bill.dateStr || new Date().toLocaleString()}`,
    `Mode: ${bill.orderModeLabel || bill.orderType || 'Take Away'} (${bill.isAC ? 'AC' : 'Non-AC'})`,
    '--------------------------------',
  ];
  for (const item of items) {
    const qty = Number(item.quantity || 1);
    const rate = Number(item.price || item.rate || 0);
    const amt = (qty * rate).toFixed(2);
    lines.push(`${item.name || item.item_name} x ${qty} = Rs.${amt}`);
  }
  lines.push('--------------------------------');
  if (Number(bill.extraCharges || 0) > 0) {
    lines.push(`Extra Charges: Rs.${Number(bill.extraCharges).toFixed(2)}`);
  }
  lines.push(`*Total: Rs.${Number(bill.total || 0).toFixed(2)}*`);
  lines.push('Thank you for your order!');
  return lines.join('\n');
}

async function sendBillBundle(payload) {
  const { bill = {}, whatsappConfig = {} } = payload || {};
  const token = whatsappConfig.apiToken || process.env.WHATSAPP_API_TOKEN || process.env.EXPO_PUBLIC_WHATSAPP_API_TOKEN;
  const phoneNumberId = whatsappConfig.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.EXPO_PUBLIC_WHATSAPP_PHONE_NUMBER_ID;
  const templateName = whatsappConfig.templateName || process.env.WHATSAPP_TEMPLATE_NAME || process.env.EXPO_PUBLIC_WHATSAPP_TEMPLATE_NAME || 'data_udipi_reciept';

  const toPhone = normalizePhone(bill.customerPhone || payload.phone);
  if (!toPhone) {
    return { success: false, error: 'Invalid customer phone number for WhatsApp' };
  }
  if (!token || !phoneNumberId) {
    return { success: false, fallbackRequired: true, error: 'Meta WhatsApp credentials not configured locally' };
  }

  const pdfBuffer = generateInvoicePdfBuffer(bill);
  const billNoStr = String(bill.billNo || bill.bill_number || 'BILL');
  const filename = `Invoice_${billNoStr}.pdf`;

  // 1. Upload PDF media to Meta Cloud API
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', 'application/pdf');
  form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), filename);

  const mediaRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/media`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
  });

  const mediaJson = await mediaRes.json().catch(() => ({}));
  if (!mediaRes.ok || !mediaJson.id) {
    return {
      success: false,
      fallbackRequired: true,
      error: mediaJson?.error?.message || `Media upload failed (${mediaRes.status})`,
    };
  }

  const mediaId = mediaJson.id;
  const dateParam = String(bill.dateShort || new Date().toLocaleDateString('en-IN'));
  const totalParam = `Rs.${Number(bill.total || 0).toFixed(2)}`;

  // 2. Send template message with PDF header + body params
  const templateRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en' },
        components: [
          {
            type: 'header',
            parameters: [
              {
                type: 'document',
                document: {
                  id: mediaId,
                  filename,
                },
              },
            ],
          },
          {
            type: 'body',
            parameters: [
              { type: 'text', text: billNoStr },
              { type: 'text', text: dateParam },
              { type: 'text', text: totalParam },
            ],
          },
        ],
      },
    }),
  });

  const templateJson = await templateRes.json().catch(() => ({}));
  if (!templateRes.ok) {
    return {
      success: false,
      fallbackRequired: true,
      error: templateJson?.error?.message || `Template send failed (${templateRes.status})`,
    };
  }

  // 3. Send itemized companion text bill
  const textBody = formatCompanionTextReceipt(bill);
  const textRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'text',
      text: { body: textBody },
    }),
  });

  const textJson = await textRes.json().catch(() => ({}));
  return {
    success: true,
    mediaId,
    templateMessageId: templateJson?.messages?.[0]?.id || null,
    textMessageId: textJson?.messages?.[0]?.id || null,
    textWarning: !textRes.ok ? (textJson?.error?.message || `Companion text status ${textRes.status}`) : null,
  };
}

module.exports = {
  generateInvoicePdfBuffer,
  formatCompanionTextReceipt,
  sendBillBundle,
};
