import { api } from './api';

/**
 * Dispatches PDF + text receipt bundle via Electron IPC (direct Meta Cloud API),
 * falling back to backend `/whatsapp/send-bill-bundle` when running in Web mode
 * or when local Meta credentials are absent.
 */
export async function dispatchWhatsAppBill(bill) {
  const payload = {
    bill,
    phone: bill.customerPhone,
    whatsappConfig: {
      apiToken: process.env.EXPO_PUBLIC_WHATSAPP_API_TOKEN || '',
      phoneNumberId: process.env.EXPO_PUBLIC_WHATSAPP_PHONE_NUMBER_ID || '',
      senderNumber: process.env.EXPO_PUBLIC_WHATSAPP_SENDER_NUMBER || '',
      businessAccountId: process.env.EXPO_PUBLIC_WHATSAPP_BUSINESS_ACCOUNT_ID || '',
      templateName: process.env.EXPO_PUBLIC_WHATSAPP_TEMPLATE_NAME || 'data_udipi_reciept',
    },
  };

  if (typeof window !== 'undefined' && window.electronAPI?.sendWhatsAppBill) {
    const res = await window.electronAPI.sendWhatsAppBill(payload);
    if (res?.success) return res;
    if (!res?.fallbackRequired) return res;
  }

  // Fallback to backend WhatsApp bundle endpoint
  try {
    const res = await api.post('/whatsapp/send-bill-bundle', {
      phone: bill.customerPhone,
      bill_number: bill.billNo,
      restaurant_id: bill.restaurantId || bill.hotel?.id,
      bill,
    });
    return { success: true, viaBackend: true, data: res.data };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.detail || err?.message || 'WhatsApp dispatch failed',
    };
  }
}
