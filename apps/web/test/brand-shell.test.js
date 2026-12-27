import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const home = fs.readFileSync(new URL('../src/components/HomePage.jsx', import.meta.url), 'utf8');

test('TextTora web build does not mount the CloudComAI session and API application', () => {
  assert.match(app, /if \(APP_BRAND\.id === 'texttora'\)/);
  assert.match(app, /return <CloudComAIWebApp \/>/);
  assert.match(home, /Sign-in and registration will be enabled after separate account services are ready/);
});
