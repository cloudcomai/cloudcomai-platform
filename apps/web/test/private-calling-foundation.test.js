import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const canvas = read('../src/components/ChatCanvas.jsx');

test('web calling actions are rendered only for one-to-one private chats', () => {
  assert.match(canvas, /selectedChat\?\.type === 'private' && !isGroup && !isPublicChat/);
  assert.match(canvas, /aria-label="Voice calling coming soon"/);
  assert.match(canvas, /aria-label="Video calling coming soon"/);
});

test('web calling actions only show Coming Soon and do not start calls or request permissions', () => {
  assert.match(canvas, /Voice calling is coming soon\./);
  assert.match(canvas, /Video calling is coming soon\./);
  assert.doesNotMatch(canvas, /ApiRoute\.CALLS|navigator\.mediaDevices|getUserMedia|RTCPeerConnection/);
});
