import AsyncStorage from '@react-native-async-storage/async-storage';

export const BUSINESS_DAY_START_HOUR = 0;
const WEB_COUNTER_KEY = 'maitred_bill_counter_state';

/**
 * Computes the local business date string (YYYY-MM-DD) honoring BUSINESS_DAY_START_HOUR.
 */
export function getBusinessDate(now = new Date()) {
  const shifted = new Date(now.getTime() - BUSINESS_DAY_START_HOUR * 3600 * 1000);
  const year = shifted.getFullYear();
  const month = String(shifted.getMonth() + 1).padStart(2, '0');
  const day = String(shifted.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function peekBillNumber(restaurantId = null) {
  const businessDate = getBusinessDate();
  const rid = restaurantId != null && restaurantId !== '' ? String(restaurantId) : 'default';
  if (typeof window !== 'undefined' && window.electronAPI?.peekBillNumber) {
    return await window.electronAPI.peekBillNumber(businessDate, rid);
  }
  try {
    const raw = await AsyncStorage.getItem(`${WEB_COUNTER_KEY}_${rid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.businessDate === businessDate) {
        return Number(parsed.lastNumber || 0) + 1;
      }
    }
  } catch (_) {}
  return 1;
}

export async function allocateBillNumber(restaurantId = null) {
  const businessDate = getBusinessDate();
  const rid = restaurantId != null && restaurantId !== '' ? String(restaurantId) : 'default';
  if (typeof window !== 'undefined' && window.electronAPI?.allocateBillNumber) {
    return await window.electronAPI.allocateBillNumber(businessDate, rid);
  }
  let nextNum = 1;
  try {
    const storageKey = `${WEB_COUNTER_KEY}_${rid}`;
    const raw = await AsyncStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.businessDate === businessDate) {
        nextNum = Number(parsed.lastNumber || 0) + 1;
      }
    }
    await AsyncStorage.setItem(
      storageKey,
      JSON.stringify({ businessDate, lastNumber: nextNum, updatedAt: new Date().toISOString() })
    );
  } catch (_) {}
  return nextNum;
}
