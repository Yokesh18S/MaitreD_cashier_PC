import AsyncStorage from '@react-native-async-storage/async-storage';
import { getBusinessDate } from './billCounter';

const WEB_QUEUE_KEY = 'maitred_web_sync_queue';
const WEB_FAILED_KEY = 'maitred_web_sync_failed';
const LOCAL_BILLS_PREFIX = 'local_bills_';

let isSyncing = false;
let syncIntervalId = null;
let listeners = new Set();

export function subscribeSyncStatus(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

async function notifyListeners() {
  const counts = await getSyncCounts();
  for (const cb of listeners) {
    try {
      cb(counts);
    } catch (_) {}
  }
}

export function buildRequestKey(config) {
  const url = String(config.url || '');
  const base = String(config.baseURL || '');
  const fullPath = url.startsWith('http') ? url : `${base.replace(/\/$/, '')}/${url.replace(/^\//, '')}`;
  const params = config.params || {};
  const sortedKeys = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort();
  if (sortedKeys.length === 0) return fullPath;
  const query = sortedKeys.map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`).join('&');
  return `${fullPath}?${query}`;
}

export async function cacheApiResponse(key, data) {
  const payload = JSON.stringify({ data, cachedAt: Date.now() });
  try {
    if (typeof window !== 'undefined' && window.electronAPI?.saveStorageItem) {
      await window.electronAPI.saveStorageItem(`api_cache_${key}`, payload);
    } else {
      await AsyncStorage.setItem(`api_cache_${key}`, payload);
    }
  } catch (_) {}
}

export async function getCachedApiResponse(key) {
  try {
    let raw = null;
    if (typeof window !== 'undefined' && window.electronAPI?.getStorageItem) {
      raw = await window.electronAPI.getStorageItem(`api_cache_${key}`);
    } else {
      raw = await AsyncStorage.getItem(`api_cache_${key}`);
    }
    if (!raw) return null;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed?.data ?? null;
  } catch (_) {
    return null;
  }
}

export async function saveLocalBill(restaurantId, orderRecord) {
  const rid = String(restaurantId || 'default');
  const key = `${LOCAL_BILLS_PREFIX}${rid}`;
  try {
    const existing = await getLocalBills(rid);
    const idKey = orderRecord.client_order_id || orderRecord.id;
    const filtered = existing.filter(
      (b) => (b.client_order_id || b.id) !== idKey
    );
    const updated = [orderRecord, ...filtered].slice(0, 500);
    if (typeof window !== 'undefined' && window.electronAPI?.saveStorageItem) {
      await window.electronAPI.saveStorageItem(key, JSON.stringify(updated));
    } else {
      await AsyncStorage.setItem(key, JSON.stringify(updated));
    }
  } catch (_) {}
}

export async function getLocalBills(restaurantId) {
  const rid = String(restaurantId || 'default');
  const key = `${LOCAL_BILLS_PREFIX}${rid}`;
  try {
    let raw = null;
    if (typeof window !== 'undefined' && window.electronAPI?.getStorageItem) {
      raw = await window.electronAPI.getStorageItem(key);
    } else {
      raw = await AsyncStorage.getItem(key);
    }
    if (!raw) return [];
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (_) {
    return [];
  }
}

/**
 * Merges server orders with locally cached offline/recent bills without duplicates.
 */
export function mergeServerAndLocalOrders(serverOrders = [], localOrders = []) {
  const seenClientIds = new Set();
  const seenServerIds = new Set();
  const seenBillDayKeys = new Set();
  const merged = [];

  const getOrderDay = (o) => {
    if (o.businessDate) return o.businessDate;
    const ts = o.timestamp || o.created_at || o.date;
    if (ts) return String(ts).slice(0, 10);
    return getBusinessDate();
  };

  const getBillNum = (o) => o?.bill_no ?? o?.bill_number ?? o?.billNo ?? null;

  const localByClientId = new Map();
  const localByServerId = new Map();
  const localByBillDay = new Map();
  for (const l of Array.isArray(localOrders) ? localOrders : []) {
    if (!l) continue;
    if (l.client_order_id) localByClientId.set(String(l.client_order_id), l);
    if (l.id != null) localByServerId.set(String(l.id), l);
    const lb = getBillNum(l);
    if (lb != null) localByBillDay.set(`${getOrderDay(l)}::${lb}`, l);
  }

  for (const s of Array.isArray(serverOrders) ? serverOrders : []) {
    if (!s) continue;
    const cid = s.client_order_id ? String(s.client_order_id) : null;
    const sid = s.id != null ? String(s.id) : (s.order_id != null ? String(s.order_id) : null);
    const sb = getBillNum(s);
    const bKey = sb != null ? `${getOrderDay(s)}::${sb}` : null;

    if (cid) seenClientIds.add(cid);
    if (sid) seenServerIds.add(sid);
    if (bKey) seenBillDayKeys.add(bKey);

    const localMatch =
      (cid && localByClientId.get(cid)) ||
      (sid && localByServerId.get(sid)) ||
      (bKey && localByBillDay.get(bKey)) ||
      null;

    const srvItems = Array.isArray(s.items) ? s.items : [];
    const locItems = localMatch && Array.isArray(localMatch.items) ? localMatch.items : [];
    if (localMatch && srvItems.length === 0 && locItems.length > 0) {
      merged.push({
        ...s,
        items: locItems,
        is_ac: s.is_ac ?? localMatch.is_ac,
        extra_charges: s.extra_charges ?? localMatch.extra_charges,
        bill_number: s.bill_number ?? s.bill_no ?? localMatch.bill_number,
      });
    } else {
      merged.push(s);
    }
  }

  for (const l of Array.isArray(localOrders) ? localOrders : []) {
    if (!l) continue;
    const cid = l.client_order_id ? String(l.client_order_id) : null;
    const sid = l.id != null ? String(l.id) : null;
    const lb = getBillNum(l);
    const bKey = lb != null ? `${getOrderDay(l)}::${lb}` : null;
    if ((cid && seenClientIds.has(cid)) || (sid && seenServerIds.has(sid)) || (bKey && seenBillDayKeys.has(bKey))) {
      continue;
    }
    merged.push(l);
  }

  return merged.sort((a, b) => {
    const ta = new Date(a.timestamp || a.created_at || 0).getTime();
    const tb = new Date(b.timestamp || b.created_at || 0).getTime();
    return tb - ta;
  });
}

export async function enqueueOfflineAction(action) {
  const record = {
    ...action,
    clientActionId: action.clientActionId || action.payload?.client_order_id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: action.timestamp || action.payload?.timestamp || new Date().toISOString(),
    attempts: 0,
    nextRetryAt: 0,
  };

  if (typeof window !== 'undefined' && window.electronAPI?.enqueueSyncAction) {
    const saved = await window.electronAPI.enqueueSyncAction(record);
    await notifyListeners();
    return saved;
  }

  // Web AsyncStorage fallback FIFO queue
  const raw = await AsyncStorage.getItem(WEB_QUEUE_KEY);
  const queue = raw ? JSON.parse(raw) : [];
  const filename = `${String(Date.now()).padStart(14, '0')}-${queue.length}.json`;
  const webRecord = { ...record, filename };
  queue.push(webRecord);
  await AsyncStorage.setItem(WEB_QUEUE_KEY, JSON.stringify(queue));
  await notifyListeners();
  return webRecord;
}

export async function saveReceiptBackup(receiptData) {
  if (typeof window !== 'undefined' && window.electronAPI?.saveReceiptBackup) {
    try {
      return await window.electronAPI.saveReceiptBackup(receiptData);
    } catch (_) {}
  }
  return null;
}

export async function getSyncCounts() {
  if (typeof window !== 'undefined' && window.electronAPI?.getSyncCounts) {
    try {
      return await window.electronAPI.getSyncCounts();
    } catch (_) {}
  }
  try {
    const q = JSON.parse((await AsyncStorage.getItem(WEB_QUEUE_KEY)) || '[]');
    const f = JSON.parse((await AsyncStorage.getItem(WEB_FAILED_KEY)) || '[]');
    return { pending: q.length, failed: f.length, completed: 0, corrupt: 0 };
  } catch (_) {
    return { pending: 0, failed: 0, completed: 0, corrupt: 0 };
  }
}

async function readQueueItems() {
  if (typeof window !== 'undefined' && window.electronAPI?.getSyncQueue) {
    return await window.electronAPI.getSyncQueue();
  }
  const raw = await AsyncStorage.getItem(WEB_QUEUE_KEY);
  return raw ? JSON.parse(raw) : [];
}

async function updateQueueItem(filename, item) {
  if (typeof window !== 'undefined' && window.electronAPI?.updateSyncItem) {
    return await window.electronAPI.updateSyncItem(filename, item);
  }
  const queue = await readQueueItems();
  const next = queue.map((q) => (q.filename === filename ? item : q));
  await AsyncStorage.setItem(WEB_QUEUE_KEY, JSON.stringify(next));
}

async function completeQueueItem(filename, meta) {
  if (typeof window !== 'undefined' && window.electronAPI?.markSyncCompleted) {
    return await window.electronAPI.markSyncCompleted(filename, meta);
  }
  const queue = await readQueueItems();
  const next = queue.filter((q) => q.filename !== filename);
  await AsyncStorage.setItem(WEB_QUEUE_KEY, JSON.stringify(next));
}

async function failQueueItem(filename, errorInfo) {
  if (typeof window !== 'undefined' && window.electronAPI?.markSyncFailed) {
    return await window.electronAPI.markSyncFailed(filename, errorInfo);
  }
  const queue = await readQueueItems();
  const target = queue.find((q) => q.filename === filename);
  const next = queue.filter((q) => q.filename !== filename);
  await AsyncStorage.setItem(WEB_QUEUE_KEY, JSON.stringify(next));
  if (target) {
    const failedRaw = await AsyncStorage.getItem(WEB_FAILED_KEY);
    const failed = failedRaw ? JSON.parse(failedRaw) : [];
    failed.push({ ...target, failedAt: new Date().toISOString(), errorInfo });
    await AsyncStorage.setItem(WEB_FAILED_KEY, JSON.stringify(failed));
  }
}

export async function processSyncQueue(apiClient, refreshTokenFn) {
  if (isSyncing) return { skipped: true };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { offline: true };
  }

  isSyncing = true;
  let syncedCount = 0;
  try {
    const userRaw = await AsyncStorage.getItem('auth_user');
    const activeUser = userRaw ? JSON.parse(userRaw) : null;
    if (!activeUser) return { skipped: true, reason: 'unauthenticated' };

    const queue = await readQueueItems();
    const now = Date.now();

    for (const item of queue) {
      const itemRid = item.restaurantId || item.payload?.restaurant_id || item.params?.restaurant_id;
      if (
        activeUser.role !== 'SUPER_ADMIN' &&
        itemRid != null &&
        activeUser.restaurant_id != null &&
        String(itemRid) !== String(activeUser.restaurant_id)
      ) {
        // Do not flush another restaurant's offline order under a different cashier's session
        continue;
      }
      if (item.nextRetryAt && item.nextRetryAt > now) {
        // Strict FIFO: stop draining when head item is in backoff
        break;
      }

      const clientActionId = item.clientActionId || item.payload?.client_order_id || item.filename;
      const originalTs = item.timestamp || item.payload?.timestamp || item.createdAt;
      const headers = {
        'Idempotency-Key': clientActionId,
        'X-Client-Action-Id': clientActionId,
        'X-Offline-Replay': 'true',
        'X-Original-Timestamp': originalTs,
      };

      try {
        const res = await apiClient.request({
          method: item.method || 'POST',
          url: item.url,
          params: item.params,
          data: item.payload,
          headers,
          _skipOfflineQueue: true,
        });
        await completeQueueItem(item.filename, { status: res.status, id: res.data?.id });
        syncedCount += 1;
      } catch (err) {
        const status = err?.response?.status;
        // 409 Conflict means server already recorded this idempotency key
        if (status === 409) {
          await completeQueueItem(item.filename, { status: 409, deduplicated: true });
          syncedCount += 1;
          continue;
        }

        // Try refreshing auth token on 401/403 before counting failure
        if ((status === 401 || status === 403) && typeof refreshTokenFn === 'function') {
          const refreshed = await refreshTokenFn();
          if (refreshed) {
            try {
              const retryRes = await apiClient.request({
                method: item.method || 'POST',
                url: item.url,
                params: item.params,
                data: item.payload,
                headers,
                _skipOfflineQueue: true,
              });
              await completeQueueItem(item.filename, { status: retryRes.status, id: retryRes.data?.id });
              syncedCount += 1;
              continue;
            } catch (retryErr) {
              // fall through to failure handling
            }
          }
        }

        // Permanent 4xx (except 401/403/408/409/429) -> Dead-letter sync_failed/
        if (status && status >= 400 && status < 500 && ![401, 403, 408, 409, 429].includes(status)) {
          await failQueueItem(item.filename, {
            status,
            message: err?.response?.data?.detail || err?.message || 'Permanent 4xx rejection',
          });
          continue;
        }

        const attempts = Number(item.attempts || 0) + 1;
        if (attempts >= 50) {
          await failQueueItem(item.filename, {
            status: status || 0,
            message: `Max retry cap (50) exceeded: ${err?.message || 'Unknown error'}`,
          });
          continue;
        }

        const delayMs = Math.min(300000, 5000 * Math.pow(2, Math.min(attempts - 1, 6)));
        await updateQueueItem(item.filename, {
          ...item,
          attempts,
          nextRetryAt: Date.now() + delayMs,
          lastError: err?.message || 'Network/Server error',
        });
        // Preserve strict FIFO ordering
        break;
      }
    }
  } finally {
    isSyncing = false;
    await notifyListeners();
  }

  return { syncedCount };
}

export function startOfflineSyncLoop(apiClient, refreshTokenFn) {
  if (syncIntervalId) return;
  syncIntervalId = setInterval(() => {
    processSyncQueue(apiClient, refreshTokenFn);
  }, 15000);

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', () => {
      processSyncQueue(apiClient, refreshTokenFn);
    });
  }
}

export function stopOfflineSyncLoop() {
  if (syncIntervalId) {
    clearInterval(syncIntervalId);
    syncIntervalId = null;
  }
}
