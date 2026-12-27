import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const home = fs.readFileSync(new URL('../src/components/HomePage.jsx', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('../src/components/Auth.jsx', import.meta.url), 'utf8');

test('TextTora web landing avoids CloudComAI support and legal content', () => {
  assert.match(home, /APP_BRAND\.id === 'texttora'/);
  assert.match(home, /TextTora legal and support details will be published before public launch/);
  assert.match(home, /Open TextTora/);
});

test('web app titles and account identifier label use the selected brand', () => {
  assert.match(app, /home: `\$\{APP_BRAND\.name\}/);
  assert.match(auth, /\$\{APP_BRAND\.name\} User ID/);
});
