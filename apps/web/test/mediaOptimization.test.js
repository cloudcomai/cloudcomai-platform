import test from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_UPLOAD_QUALITY, optimizeImageForUpload, optimizeImagesForUpload } from '../src/utils/mediaOptimization.js';
import { isSupportedAttachmentFile } from '../src/utils/attachmentPolicy.js';

test('image upload quality target stays in the agreed 80–85% range', () => {
  assert.equal(IMAGE_UPLOAD_QUALITY, 0.82);
});

test('unsupported and non-image assets pass through unchanged', async () => {
  const assets = [
    { name: 'clip.mp4', type: 'video/mp4', size: 4_000_000 },
    { name: 'animated.gif', type: 'image/gif', size: 2_000_000 },
    { name: 'report.pdf', type: 'application/pdf', size: 1_000_000 },
  ];
  for (const asset of assets) {
    assert.equal(await optimizeImageForUpload(asset), asset);
  }
});

test('batch optimization preserves order and passes through unsupported files', async () => {
  const files = [
    { name: 'clip.mp4', type: 'video/mp4' },
    { name: 'document.pdf', type: 'application/pdf' },
  ];
  const result = await optimizeImagesForUpload(files);
  assert.deepEqual(result, files);
});

test('small image assets are not transformed', async () => {
  const file = { name: 'small.jpg', type: 'image/jpeg', size: 32_000 };
  assert.equal(await optimizeImageForUpload(file), file);
});

test('attachment picker accepts supported extensions when browsers report a generic MIME type', () => {
  assert.equal(isSupportedAttachmentFile({ name: 'report.pdf', type: 'application/octet-stream', size: 1024 }, 'documents'), true);
  assert.equal(isSupportedAttachmentFile({ name: 'clip.mp4', type: '', size: 1024 }, 'videos'), true);
  assert.equal(isSupportedAttachmentFile({ name: 'photo.jpg', type: 'application/octet-stream', size: 1024 }, 'photos'), true);
  assert.equal(isSupportedAttachmentFile({ name: 'report.exe', type: 'application/octet-stream', size: 1024 }, 'documents'), false);
  assert.equal(isSupportedAttachmentFile({ name: 'clip.mp4', type: 'application/octet-stream', size: 1024 }, 'photos'), false);
});

test('attachment picker rejects a known extension with a conflicting reported MIME type', () => {
  assert.equal(isSupportedAttachmentFile({ name: 'report.pdf', type: 'image/png', size: 1024 }, 'documents'), false);
});
