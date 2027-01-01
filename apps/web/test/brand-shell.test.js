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

test('The public landing page uses active-brand copy and never borrows CloudComAI support details', () => {
  const home = fs.readFileSync(new URL('../src/components/HomePage.jsx', import.meta.url), 'utf8');
  assert.match(home, /APP_BRAND\.name/);
  assert.match(home, /APP_BRAND\.description/);
  assert.match(home, /APP_BRAND\.legal\.supportEmail/);
  assert.doesNotMatch(home, /support@cloudcomai\.com/);
});

test('Invitation fallbacks use the active brand instead of a fixed CloudComAI label', () => {
  const invitation = fs.readFileSync(new URL('../src/components/InvitationPage.jsx', import.meta.url), 'utf8');
  assert.match(invitation, /APP_BRAND\.name/);
  assert.doesNotMatch(invitation, /CloudComAI group/);
});


test('registration form imports the active brand before rendering its brand-specific User ID label', () => {
  const auth = fs.readFileSync(new URL('../src/components/Auth.jsx', import.meta.url), 'utf8');
  assert.match(auth, /import \{ APP_BRAND \} from '\.\.\/brand\.js';/);
  assert.match(auth, /\$\{APP_BRAND\.name\} User ID/);
});
