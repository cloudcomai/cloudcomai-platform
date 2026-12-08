/**
 * Mobile chat attachment policy. Keep values aligned with the web policy and
 * backend CLOUDCOMAI_CHAT_* upload limits.
 */
export const CHAT_ATTACHMENT_POLICY = Object.freeze({
  maxFiles: 10,
  maxFileBytes: 60 * 1024 * 1024,
  maxBatchBytes: 60 * 1024 * 1024,
});

export function validateAttachmentBatch(assets, policy = CHAT_ATTACHMENT_POLICY) {
  const accepted = [];
  const excluded = [];
  let totalBytes = 0;
  for (const asset of Array.from(assets || [])) {
    const size = Number(asset?.fileSize ?? asset?.size ?? 0);
    if (!Number.isFinite(size) || size <= 0 || size > policy.maxFileBytes) {
      excluded.push({ asset, reason: 'individual-size' });
      continue;
    }
    if (accepted.length >= policy.maxFiles) {
      excluded.push({ asset, reason: 'attachment-count' });
      continue;
    }
    if (totalBytes + size > policy.maxBatchBytes) {
      excluded.push({ asset, reason: 'batch-size' });
      continue;
    }
    accepted.push(asset);
    totalBytes += size;
  }
  return { accepted, excluded, totalBytes, maxBatchBytes: policy.maxBatchBytes };
}
