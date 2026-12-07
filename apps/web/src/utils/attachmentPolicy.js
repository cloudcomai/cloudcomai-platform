/**
 * Chat attachment policy. Keep in sync with backend/lib/media_upload.php.
 * The batch limit is configurable in the backend via CLOUDCOMAI_CHAT_BATCH_MAX_BYTES.
 */
export const CHAT_ATTACHMENT_POLICY = Object.freeze({
  maxFiles: 10,
  maxFileBytes: 25 * 1024 * 1024,
  maxBatchBytes: 50 * 1024 * 1024,
});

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
