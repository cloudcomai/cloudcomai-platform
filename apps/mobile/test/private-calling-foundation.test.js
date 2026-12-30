import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
test('mobile calling controls are restricted to private one-to-one chats and remain Coming Soon', () => {
  assert.match(app, /chat\.type === 'private'/);
  assert.match(app, /accessibilityLabel="Voice calling is coming soon"/);
  assert.match(app, /accessibilityLabel="Video calling is coming soon"/);
  assert.match(app, /Voice calling is coming soon\./);
  assert.match(app, /Video calling is coming soon\./);
});
