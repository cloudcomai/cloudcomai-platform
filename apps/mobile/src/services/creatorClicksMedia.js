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
    let timeoutId;
    try {
      const download = File.downloadFileAsync(
        buildApiUrl(API_BASE_URL, 'v1/creator-clicks/media', { post_id: id, file: name }),
        file,
        { headers: { Authorization: `Bearer ${token}` }, idempotent: true }
      );
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new ApiError('Image download timed out. Please check your connection and retry.')), DOWNLOAD_TIMEOUT_MS);
      });
      const downloaded = await Promise.race([download, timeout]);
      const bytes = await downloaded.bytes();
      if (!isSupportedCreatorImage(bytes, mimeType)) {
        throw new ApiError('The media server did not return a valid image. The image may be unavailable or access may have expired.');
      }
      if (!downloaded.exists || Number(downloaded.size || 0) <= 0) {
        throw new ApiError('The downloaded broadcast image could not be saved to the device cache.');
      }
      return downloaded;
    } catch (error) {
      lastError = error;
      try { if (file.exists) file.delete(); } catch {}
      const status = Number(error?.status || 0);
      if (status && status !== 429 && status < 500) break;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    if (attempt < MAX_DOWNLOAD_ATTEMPTS - 1) {
      await new Promise(resolve => setTimeout(resolve, 400 * (2 ** attempt)));
    }
  }
  throw lastError || new ApiError('Unable to download this broadcast image.');
}
