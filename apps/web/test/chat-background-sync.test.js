import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const canvas = fs.readFileSync(new URL('../src/components/ChatCanvas.jsx', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

test('web chat backgrounds resolve per-chat overrides then group/private and all-chat preferences', () => {
  assert.match(canvas, /backgroundSettings\?\.chats\?\.\[String\(selectedChat\.id\)\]/);
  assert.match(canvas, /backgroundSettings\?\.\[chatBackgroundScope\]/);
  assert.match(canvas, /backgroundSettings\?\.all/);
});

test('web chat background picker persists changes through the account privacy API', () => {
  assert.match(app, /platformApi\.updatePrivacySettings\(\{ chat_backgrounds \}\)/);
  assert.match(app, /backgroundSettings=\{privacySettings\.chat_backgrounds/);
  assert.doesNotMatch(canvas, /localStorage\.setItem\(backgroundStorageKey/);
});
