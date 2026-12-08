const MAX_DIMENSION = 1920;
const MIN_SOURCE_BYTES = 512 * 1024;
export const IMAGE_UPLOAD_QUALITY = 0.82;
const QUALITY_STEPS = [IMAGE_UPLOAD_QUALITY];

const supportedTypes = new Set(['image/jpeg', 'image/png']);

function makeWebpFile(blob, source) {
  const base = String(source.name || 'image').replace(/\.[^.]+$/, '') || 'image';
  return new File([blob], `${base}.webp`, {
    type: 'image/webp',
    lastModified: Number(source.lastModified) || Date.now(),
  });
}

/**
 * Compress a supported static raster image before upload at the 82% quality target.
 * Unsupported/animated formats and all failures return the original File.
 * The returned file is never larger than the original.
 */
export async function optimizeImageForUpload(file, options = {}) {
  if (typeof File === 'undefined' || !(file instanceof File)) return file;
  if (!supportedTypes.has(String(file.type || '').toLowerCase())) return file;
  if (file.size < (options.minBytes ?? MIN_SOURCE_BYTES)) return file;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;

  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    if (!bitmap.width || !bitmap.height) return file;

    const maxDimension = Math.max(320, Number(options.maxDimension) || MAX_DIMENSION);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    if (scale === 1 && file.size < (options.alwaysCompressAboveBytes ?? 2 * 1024 * 1024)) return file;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);

    for (const quality of QUALITY_STEPS) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
      if (!blob || blob.type !== 'image/webp') return file;
      if (blob.size > 0 && blob.size < file.size) return makeWebpFile(blob, file);
    }
    return file;
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

export async function optimizeImagesForUpload(files, options) {
  return Promise.all(Array.from(files || [], file => optimizeImageForUpload(file, options)));
}
