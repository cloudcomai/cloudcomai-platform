import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('mobile calling actions are rendered only for one-to-one private chats', () => {
  assert.match(app, /!chat\.isGroup && !chat\.isPublic && chat\.type === 'private' && Number\(chat\.other_user_id\) > 0/);
  assert.match(app, /accessibilityLabel="Voice calling is coming soon"/);
  assert.match(app, /accessibilityLabel="Video calling is coming soon"/);
});

test('mobile calling actions only show Coming Soon and do not request microphone or camera permissions', () => {
  assert.match(app, /Voice calling is coming soon\./);
  assert.match(app, /Video calling is coming soon\./);
  assert.doesNotMatch(app, /ApiRoute\.CALLS|RTCPeerConnection/);
  assert.match(app, /onPress=\{\(\) => Alert\.alert\('TextTora', 'Voice calling is coming soon\.'\)\}/);
  assert.match(app, /onPress=\{\(\) => Alert\.alert\('TextTora', 'Video calling is coming soon\.'\)\}/);
});
