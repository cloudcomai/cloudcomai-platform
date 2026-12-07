import assert from 'node:assert/strict';
import test from 'node:test';
import { creatorClicksImageMimeType, isCreatorClicksImageFilename } from '../src/utils/creatorClicksMedia.js';

const hash = '0123456789abcdef0123456789abcdef';

test('Creator Clicks accepts backend-compatible image filenames', () => {
  for (const extension of ['jpg', 'png', 'webp']) {
    assert.equal(isCreatorClicksImageFilename(`${hash}.${extension}`), true);
    assert.equal(isCreatorClicksImageFilename(`${hash.toUpperCase()}.${extension.toUpperCase()}`), true);
  }
});

test('Creator Clicks rejects malformed or path-bearing image references', () => {
  for (const filename of ['', 'photo.jpg', `${hash}.gif`, `${hash}.jpg/other`, `../${hash}.jpg`, `${hash}.jpg?x=1`, `${hash}x.jpg`]) {
    assert.equal(isCreatorClicksImageFilename(filename), false, filename);
  }
});

test('Creator Clicks determines image MIME type from the actual filename extension', () => {
  assert.equal(creatorClicksImageMimeType(`${hash}.jpg`), 'image/jpeg');
  assert.equal(creatorClicksImageMimeType(`${hash}.PNG`), 'image/png');
  assert.equal(creatorClicksImageMimeType(`${hash}.webp`), 'image/webp');
});
