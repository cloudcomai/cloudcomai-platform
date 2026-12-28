import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

test('TextTora mounts the shared authenticated application after backend release gating', () => {
  assert.match(app, /function App\(\)\s*\{\s*return <CloudComAIWebApp \/>;\s*\}/);
  assert.doesNotMatch(app, /APP_BRAND\.id === 'texttora'/);
});

test('Google Contacts callback listener follows the active brand', () => {
  const panel = fs.readFileSync(new URL('../src/components/GoogleContactsPanel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /\$\{APP_BRAND\.id\}-google/);
  assert.match(panel, /APP_BRAND\.name/);
});
