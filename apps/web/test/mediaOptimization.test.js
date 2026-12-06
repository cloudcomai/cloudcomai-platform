import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeImageForUpload, optimizeImagesForUpload } from '../src/utils/mediaOptimization.js';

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
