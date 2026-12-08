import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_ATTACHMENT_POLICY, validateAttachmentBatch } from '../src/utils/attachmentPolicy.js';

test('chat attachments allow up to ten files and cap the combined batch at 60 MB', () => {
  assert.equal(CHAT_ATTACHMENT_POLICY.maxFiles, 10);
  assert.equal(CHAT_ATTACHMENT_POLICY.maxFileBytes, 60 * 1024 * 1024);
  assert.equal(CHAT_ATTACHMENT_POLICY.maxBatchBytes, 60 * 1024 * 1024);
  const withinLimit = validateAttachmentBatch([
    { fileSize: 30 * 1024 * 1024 },
    { fileSize: 30 * 1024 * 1024 },
  ]);
  assert.equal(withinLimit.accepted.length, 2);
  assert.equal(withinLimit.excluded.length, 0);
  const overLimit = validateAttachmentBatch([
    { fileSize: 30 * 1024 * 1024 },
    { fileSize: 30 * 1024 * 1024 },
    { fileSize: 1 },
  ]);
  assert.equal(overLimit.accepted.length, 2);
  assert.equal(overLimit.excluded.length, 1);
  assert.equal(overLimit.excluded[0].reason, 'batch-size');
});
