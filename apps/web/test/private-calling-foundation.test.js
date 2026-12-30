import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const canvas = fs.readFileSync(new URL('../src/components/ChatCanvas.jsx', import.meta.url), 'utf8');
test('web calling controls are restricted to private one-to-one chats and remain Coming Soon', () => {
  assert.match(canvas, /selectedChat\?\.type === 'private' && !isGroup && !isPublicChat/);
  assert.match(canvas, /aria-label="Voice calling coming soon"/);
  assert.match(canvas, /aria-label="Video calling coming soon"/);
  assert.match(canvas, /Voice calling is coming soon\./);
  assert.match(canvas, /Video calling is coming soon\./);
});
