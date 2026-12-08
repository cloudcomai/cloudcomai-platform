/**
 * Chat attachment policy. Keep in sync with backend/lib/media_upload.php.
 * The batch limit is configurable in the backend via CLOUDCOMAI_CHAT_BATCH_MAX_BYTES.
 */
export const CHAT_ATTACHMENT_POLICY = Object.freeze({
  maxFiles: 10,
  maxFileBytes: 25 * 1024 * 1024,
  maxBatchBytes: 50 * 1024 * 1024,
});

const MIME_BY_EXTENSION = Object.freeze({
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp',
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
});
const ALLOWED_MIMES = new Set(Object.values(MIME_BY_EXTENSION));

export function isSupportedAttachmentFile(file, selectionKind = 'media') {
  const name = String(file?.name || '').split(/[?#]/, 1)[0];
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const inferredMime = MIME_BY_EXTENSION[extension] || '';
  const reportedMime = String(file?.type || '').toLowerCase();
  const mime = reportedMime && reportedMime !== 'application/octet-stream' ? reportedMime : inferredMime;
  if (!ALLOWED_MIMES.has(mime)) return false;
  if (inferredMime && reportedMime && reportedMime !== 'application/octet-stream' && reportedMime !== inferredMime) return false;
  if (selectionKind === 'photos' && !mime.startsWith('image/')) return false;
  if (selectionKind === 'videos' && !mime.startsWith('video/')) return false;
  return Boolean(inferredMime || ALLOWED_MIMES.has(reportedMime));
}

export function validateAttachmentBatch(files, policy = CHAT_ATTACHMENT_POLICY) {
  const accepted = [];
  const excluded = [];
  let totalBytes = 0;
  for (const file of Array.from(files || [])) {
    const size = Number(file?.size ?? file?.fileSize ?? 0);
    if (!Number.isFinite(size) || size <= 0 || size > policy.maxFileBytes) {
      excluded.push({ file, reason: 'individual-size' });
      continue;
    }
    if (accepted.length >= policy.maxFiles) {
      excluded.push({ file, reason: 'attachment-count' });
      continue;
    }
    if (totalBytes + size > policy.maxBatchBytes) {
      excluded.push({ file, reason: 'batch-size' });
      continue;
    }
    accepted.push(file);
    totalBytes += size;
  }
  return { accepted, excluded, totalBytes, maxBatchBytes: policy.maxBatchBytes };
}
