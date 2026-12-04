import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildRequestKey,
  cacheApiResponse,
  getCachedApiResponse,
  enqueueOfflineAction,
  saveReceiptBackup,
  saveLocalBill,
} from './offlineSync';

export function normalizeBaseUrl(rawUrl) {
  const base = String(rawUrl || 'http://localhost:8000/api/v1').trim().replace(/\/+$/, '');
  if (base.endsWith('/api/v1')) return base;
  return `${base}/api/v1`;
}

export const API_BASE_URL = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);

async function serializeFormDataForIpc(formData) {
  const parts = [];
  for (const [name, value] of formData.entries()) {
    if (value && typeof value === 'object' && typeof value.arrayBuffer === 'function') {
      const ab = await value.arrayBuffer();
      const bytes = new Uint8Array(ab);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      parts.push({
        isFile: true,
        name,
        filename: value.name || 'upload.bin',
        type: value.type || 'application/octet-stream',
        base64: btoa(binary),
      });
    } else if (value && typeof value === 'object' && value.uri) {
      try {
        const fetched = await fetch(value.uri);
        const ab = await fetched.arrayBuffer();
        const bytes = new Uint8Array(ab);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        parts.push({
          isFile: true,
          name,
          filename: value.name || 'upload.jpg',
          type: value.type || 'image/jpeg',
          base64: btoa(binary),
        });
      } catch (_) {
        parts.push({ isFile: false, name, value: String(value.uri) });
      }
    } else {
      parts.push({ isFile: false, name, value: String(value ?? '') });
    }
  }
  return parts;
}

async function electronIpcAdapter(config) {
  const fullUrl = axios.getUri(config);
  const headers = {};
  if (config.headers) {
    const plain = typeof config.headers.toJSON === 'function' ? config.headers.toJSON() : config.headers;
    for (const [k, v] of Object.entries(plain)) {
      if (v !== undefined && v !== null) headers[k] = String(v);
    }
  }

  let body = config.data ?? null;
  let multipartParts = null;
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    multipartParts = await serializeFormDataForIpc(body);
    body = null;
  }

  const res = await window.electronAPI.apiRequest({
    url: fullUrl,
    method: (config.method || 'GET').toUpperCase(),
    headers,
    body,
    multipartParts,
    timeout: config.timeout || 20000,
  });

  if (!res || !res.ok) {
    const netErr = new Error(res?.message || 'Network Error');
    netErr.code = res?.code || 'ERR_NETWORK';
    netErr.config = config;
    netErr.isAxiosError = true;
    throw netErr;
  }

  const axiosRes = {
    data: res.data,
    status: res.status,
    statusText: res.statusText || '',
    headers: res.headers || {},
    config,
  };

  if (res.status >= 400) {
    const httpErr = new Error(`Request failed with status code ${res.status}`);
    httpErr.config = config;
    httpErr.response = axiosRes;
    httpErr.isAxiosError = true;
    throw httpErr;
  }

  return axiosRes;
}

const useElectronAdapter =
  typeof window !== 'undefined' && typeof window.electronAPI?.apiRequest === 'function';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  ...(useElectronAdapter ? { adapter: electronIpcAdapter } : {}),
});

let refreshPromise = null;

export async function refreshAuthToken() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const currentToken = await AsyncStorage.getItem('auth_token');
      const res = await axios.post(
        `${API_BASE_URL}/auth/refresh`,
        {},
        {
          timeout: 15000,
          withCredentials: true,
          headers: currentToken ? { Authorization: `Bearer ${currentToken}` } : {},
          ...(useElectronAdapter ? { adapter: electronIpcAdapter } : {}),
        }
      );
      const newToken = res.data?.access_token || res.data?.token;
      if (newToken) {
        await AsyncStorage.setItem('auth_token', newToken);
        return newToken;
      }
      return null;
    } catch (_) {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('auth_token');
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Auto-inject restaurant_id for Super Admin restaurant switching or active user restaurant
  try {
    const userRaw = await AsyncStorage.getItem('auth_user');
    const user = userRaw ? JSON.parse(userRaw) : null;
    const isPublicAuth = String(config.url || '').includes('/auth/') || String(config.url || '').includes('/public/');

    if (!isPublicAuth && user) {
      let targetRestaurantId = user.restaurant_id;
      if (user.role === 'SUPER_ADMIN') {
        const selectedRaw = await AsyncStorage.getItem('admin_selected_restaurant');
        if (selectedRaw) {
          const selected = JSON.parse(selectedRaw);
          if (selected?.id) targetRestaurantId = selected.id;
        }
        if (targetRestaurantId && !(config.params && config.params.restaurant_id)) {
          config.params = { ...(config.params || {}), restaurant_id: targetRestaurantId };
        }
      } else if (user.restaurant_id) {
        // Strictly lock CASHIER / HOTEL_ADMIN / MANAGER requests to their assigned restaurant_id
        config.params = { ...(config.params || {}), restaurant_id: user.restaurant_id };
      }
    }
  } catch (_) {}

  return config;
});

api.interceptors.response.use(
  async (response) => {
    if ((response.config?.method || 'get').toLowerCase() === 'get') {
      const key = buildRequestKey(response.config);
      await cacheApiResponse(key, response.data);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config || {};
    const status = error?.response?.status;

    // Automatic 401 token refresh
    if (
      status === 401 &&
      !originalRequest._retry &&
      !String(originalRequest.url || '').includes('/auth/login') &&
      !String(originalRequest.url || '').includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAuthToken();
      if (newToken) {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      }
    }

    // Offline GET cache fallback
    const method = (originalRequest.method || 'get').toLowerCase();
    const isNetworkOrTimeout =
      !error.response || error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK';

    if (method === 'get' && isNetworkOrTimeout) {
      const key = buildRequestKey(originalRequest);
      const cached = await getCachedApiResponse(key);
      if (cached !== null) {
        return {
          data: cached,
          status: 200,
          statusText: 'OK (Cached)',
          headers: {},
          config: originalRequest,
          _fromCache: true,
        };
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Submits a POS order with atomic local backup, local bill caching, idempotency headers,
 * and automatic failover to the FIFO offline sync queue on network/timeout/5xx error.
 */
export async function submitOrderWithOfflineFallback(orderPayload, restaurantId) {
  const clientOrderId =
    orderPayload.client_order_id ||
    `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const timestamp = orderPayload.timestamp || new Date().toISOString();

  const fullPayload = {
    ...orderPayload,
    client_order_id: clientOrderId,
    idempotency_key: clientOrderId,
    timestamp,
    original_timestamp: timestamp,
  };

  // Persist receipt backup & local bill cache BEFORE network POST
  await saveReceiptBackup(fullPayload);
  await saveLocalBill(restaurantId, { ...fullPayload, synced: false });

  try {
    const res = await api.post('/orders', fullPayload, {
      params: restaurantId ? { restaurant_id: restaurantId } : undefined,
      headers: {
        'Idempotency-Key': clientOrderId,
        'X-Client-Action-Id': clientOrderId,
        'X-Original-Timestamp': timestamp,
      },
    });
    await saveLocalBill(restaurantId, { ...fullPayload, ...(res.data || {}), synced: true });
    return { synced: true, queued: false, order: { ...fullPayload, ...(res.data || {}) } };
  } catch (err) {
    const status = err?.response?.status;
    if (status === 409) {
      await saveLocalBill(restaurantId, { ...fullPayload, synced: true });
      return { synced: true, queued: false, deduplicated: true, order: fullPayload };
    }

    const isRecoverable =
      !err.response ||
      err.code === 'ECONNABORTED' ||
      err.code === 'ERR_NETWORK' ||
      (status >= 500 && status < 600);

    if (isRecoverable) {
      await enqueueOfflineAction({
        type: 'CREATE_ORDER',
        restaurantId,
        method: 'POST',
        url: '/orders',
        params: restaurantId ? { restaurant_id: restaurantId } : undefined,
        payload: fullPayload,
        clientActionId: clientOrderId,
        timestamp,
      });
      return { synced: false, queued: true, order: fullPayload };
    }

    throw err;
  }
}
