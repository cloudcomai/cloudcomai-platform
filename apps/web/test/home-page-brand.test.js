import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const homePageSource = await readFile(new URL('../src/components/HomePage.jsx', import.meta.url), 'utf8');
const brandLogoSource = await readFile(new URL('../src/components/BrandLogo.jsx', import.meta.url), 'utf8');

test('TextTora uses the shared landing page with login and registration actions', () => {
  assert.doesNotMatch(homePageSource, /Coming soon|Sign-in and registration will be enabled/i);
  assert.match(homePageSource, /onClick={onLogin}/);
  assert.match(homePageSource, /onClick={onRegister}/);
  assert.match(homePageSource, /onClick={user \? onOpenApp : onRegister}/);
});

test('TextTora keeps the shared legal document entry points', () => {
  assert.match(homePageSource, /APP_BRAND\.legal && <div>/);
  assert.match(homePageSource, /APP_BRAND\.legal && legalDocument === 'terms'/);
  assert.match(homePageSource, /APP_BRAND\.legal && legalDocument === 'privacy'/);
});

test('TextTora uses its own brand artwork in the shared web and auth logo component', () => {
  assert.match(brandLogoSource, /APP_BRAND\.id === 'texttora'/);
  assert.match(brandLogoSource, /brands\/texttora\/icon-512x512\.png/);
  assert.match(brandLogoSource, />TextTora</);
});
