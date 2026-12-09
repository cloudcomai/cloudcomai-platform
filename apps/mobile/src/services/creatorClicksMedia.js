import { Directory, File, Paths } from 'expo-file-system';
import { ApiError } from '@cloudcomai/api-client';
import { API_BASE_URL, sessionManager } from './platform';
import { buildApiUrl } from '../utils/media';
import { creatorClicksImageMimeType, isCreatorClicksImageFilename } from '../utils/creatorClicksMedia';

const DOWNLOAD_TIMEOUT_MS = 20000;
const MAX_DOWNLOAD_ATTEMPTS = 3;

function isSupportedCreatorImage(bytes, mimeType) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return false;
  const starts = (...values) => values.every((value, index) => bytes[index] === value);
  if (mimeType === 'image/jpeg') return starts(0xff, 0xd8, 0xff);
  if (mimeType === 'image/png') return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (mimeType === 'image/webp') return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return false;
}

function responseError(response, body) {
  let message = 'Unable to load this broadcast image. Please retry.';
  try {
    const payload = JSON.parse(body);
    if (typeof payload?.error === 'string' && payload.error.trim()) message = payload.error.trim();
    else if (typeof payload?.message === 'string' && payload.message.trim()) message = payload.message.trim();
  } catch {
    // Do not surface HTML, proxy pages, or arbitrary response bodies to the UI.
  }
  return new ApiError(message, { status: response.status });
}

export async function downloadCreatorClicksMedia(postId, filename, { refresh = false } = {}) {
  const id = Number(postId);
  const name = String(filename || '');
  if (!Number.isSafeInteger(id) || id <= 0 || !isCreatorClicksImageFilename(name)) {
    throw new ApiError('Creator Clicks image reference is invalid.');
  }

  const session = await sessionManager.getSession();
  const token = session?.token;
  const accountId = Number(session?.user?.id);
  if (!token) throw new ApiError('Authentication is required to view this image.', { status: 401 });
  if (!Number.isSafeInteger(accountId) || accountId <= 0) throw new ApiError('Your account session could not be verified. Sign in again to view this image.', { status: 401 });

  // Keep private Creator Clicks media caches isolated between accounts on a shared device.
  const directory = new Directory(Paths.cache, 'cloudcomai-creator-clicks-media-' + accountId);
  directory.create({ intermediates: true, idempotent: true });
  const file = new File(directory, `${id}-${name}`);
  const mimeType = creatorClicksImageMimeType(name);

  if (refresh && file.exists) file.delete();
  if (file.exists && Number(file.size || 0) > 0) {
    try {
      if (isSupportedCreatorImage(await file.bytes(), mimeType)) return file;
    } catch {
      // A stale or corrupt cache entry must not prevent a fresh authenticated download.
    }
    try { file.delete(); } catch {}
  }

  let lastError;
  for (let attempt = 0; attempt < MAX_DOWNLOAD_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
    try {
      // Use the same authenticated fetch path as the rest of the API client, then
      // persist the verified bytes. This avoids platform-specific native download
      // handling of protected API responses and makes HTTP errors observable.
      const response = await fetch(
        buildApiUrl(API_BASE_URL, 'v1/creator-clicks/media', { post_id: id, file: name }),
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'image/jpeg,image/png,image/webp',
          },
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw responseError(response, body);
      }

      const contentType = String(response.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase();
      if (contentType && contentType.startsWith('image/') && contentType !== mimeType) {
        throw new ApiError('The broadcast image format does not match its file name.', { status: 415 });
      }

      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!isSupportedCreatorImage(bytes, mimeType)) {
        throw new ApiError('The media server did not return a valid image. The image may be unavailable or access may have expired.');
      }

      file.write(bytes);
      if (!file.exists || Number(file.size || 0) !== bytes.byteLength) {
        throw new ApiError('The downloaded broadcast image could not be saved to the device cache.');
      }
      return file;
    } catch (error) {
      lastError = error?.name === 'AbortError'
        ? new ApiError('Image download timed out. Please check your connection and retry.')
        : error;
      try { if (file.exists) file.delete(); } catch {}
      const status = Number(lastError?.status || 0);
      if (status && status !== 429 && status < 500) break;
    } finally {
      clearTimeout(timeoutId);
    }
    if (attempt < MAX_DOWNLOAD_ATTEMPTS - 1) {
      await new Promise(resolve => setTimeout(resolve, 400 * (2 ** attempt)));
    }
  }
  throw lastError || new ApiError('Unable to download this broadcast image.');
}
