import { ApiRoute, createApiClient, createCloudComAiApi } from '@cloudcomai/api-client';
import { resolveApiBaseUrl } from '../utils/apiBaseUrl.js';
import {
  createAuthSessionManager,
  createWebStorageAdapter,
} from '@cloudcomai/auth';

export const API_BASE_URL = resolveApiBaseUrl({
  configuredUrl: import.meta.env.VITE_API_BASE_URL,
  brand: import.meta.env.VITE_APP_BRAND || 'cloudcomai',
});

const storage = createWebStorageAdapter(window.localStorage);
export const sessionManager = createAuthSessionManager({ storage });

const rememberedDeviceStorageKey = 'cloudcomai.rememberedDeviceToken';
export const getRememberedDeviceToken = () => window.localStorage.getItem(rememberedDeviceStorageKey);
export const saveRememberedDeviceToken = value => {
  if (typeof value === 'string' && value.length >= 32 && value.length <= 200) window.localStorage.setItem(rememberedDeviceStorageKey, value);
};
export const clearRememberedDeviceToken = () => window.localStorage.removeItem(rememberedDeviceStorageKey);

export const saveWebSession = async (session) => {
  if (session?.device_token) saveRememberedDeviceToken(session.device_token);
  await sessionManager.setSession(session);
  return session;
};

export const clearWebSession = async () => {
  await sessionManager.clearSession();
};

export const loadWebSession = () => sessionManager.getSession();

export const apiClient = createApiClient({
  baseUrl: API_BASE_URL,
  tokenProvider: () => sessionManager.getToken(),
  onUnauthorized: async () => {
    await clearWebSession();
    window.dispatchEvent(new CustomEvent('cloudcomai:unauthorized'));
  },
});

export const platformApi = createCloudComAiApi(apiClient);

export const requestApi = async (route, options = {}) => {
  const { method = 'GET', body, headers, ...requestOptions } = options;
  let normalizedBody = body;
  if (typeof body === 'string') {
    try {
      normalizedBody = JSON.parse(body);
    } catch {
      normalizedBody = body;
    }
  }

  const result = await apiClient.request(route, {
    ...requestOptions,
    method,
    body: normalizedBody,
    headers,
  });
  return result.data;
};

export const fetchApiBlob = async (route, query, options = {}) => {
  const result = await apiClient.get(route, { ...options, query, responseType: 'blob' });
  return result.data;
};

export const mediaUrl = (type, id) => {
  const url = new URL(ApiRoute.MEDIA, `${API_BASE_URL}/`);
  url.searchParams.set('type', type);
  url.searchParams.set('id', String(id ?? ''));
  return url.toString();
};

const creatorClicksUploadError = (message, status = 0, code = null) => Object.assign(new Error(message), { status, code });

export const uploadCreatorClicksMediaWithProgress = (formData, { onProgress, onCancelAvailable, maxAttempts = 3 } = {}) => {
  let activeRequest = null;
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
    activeRequest?.abort();
  };
  onCancelAvailable?.(cancel);

  const attemptUpload = async attempt => {
    if (cancelled) throw creatorClicksUploadError('The media upload was cancelled.', 0, 'UPLOAD_CANCELLED');
    const token = await sessionManager.getToken();
    if (cancelled) throw creatorClicksUploadError('The media upload was cancelled.', 0, 'UPLOAD_CANCELLED');
    const result = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      activeRequest = xhr;
      xhr.open('POST', new URL(ApiRoute.CREATOR_CLICKS_MEDIA_UPLOAD, API_BASE_URL.endsWith('/') ? API_BASE_URL : API_BASE_URL + '/').toString());
      if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.timeout = 600000;
      xhr.upload.onprogress = event => {
        if (!cancelled && event.lengthComputable) onProgress?.(Math.min(1, event.loaded / event.total));
      };
      xhr.onload = () => {
        let payload = null;
        try { payload = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch {}
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ data: payload?.data || payload, status: xhr.status });
          return;
        }
        reject(creatorClicksUploadError(payload?.error || payload?.message || 'Creator Clicks media upload failed (HTTP ' + xhr.status + ').', xhr.status, payload?.code || null));
      };
      xhr.onerror = () => reject(creatorClicksUploadError('The upload connection was interrupted. Retry when your connection is stable.', 0, 'UPLOAD_NETWORK_ERROR'));
      xhr.ontimeout = () => reject(creatorClicksUploadError('The media upload timed out. Check your connection and retry.', 0, 'UPLOAD_TIMEOUT'));
      xhr.onabort = () => reject(creatorClicksUploadError('The media upload was cancelled.', 0, 'UPLOAD_CANCELLED'));
      xhr.send(formData);
    });
    activeRequest = null;
    if (result.status === 401) {
      await clearWebSession();
      window.dispatchEvent(new CustomEvent('cloudcomai:unauthorized'));
    }
    return result;
  };

  const run = async () => {
    let lastError;
    try {
      for (let attempt = 0; attempt < Math.max(1, Math.min(3, Number(maxAttempts) || 1)); attempt += 1) {
        if (cancelled) throw creatorClicksUploadError('The media upload was cancelled.', 0, 'UPLOAD_CANCELLED');
        try { return await attemptUpload(attempt); }
        catch (error) {
          lastError = error;
          if (error?.status === 401) {
            await clearWebSession();
            window.dispatchEvent(new CustomEvent('cloudcomai:unauthorized'));
            throw error;
          }
          if (cancelled || error?.code === 'UPLOAD_CANCELLED' || (error?.status && error.status !== 408 && error.status !== 429 && error.status < 500)) throw error;
          if (attempt < Math.max(1, Math.min(3, Number(maxAttempts) || 1)) - 1) {
            await new Promise(resolve => window.setTimeout(resolve, 500 * (attempt + 1)));
          }
        }
      }
      throw lastError || creatorClicksUploadError('Unable to upload Creator Clicks media.');
    } finally {
      activeRequest = null;
      onCancelAvailable?.(null);
    }
  };
  return run();
};
