import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiBaseUrl } from '../src/utils/apiBaseUrl.js';

test('requires an explicitly configured API URL', () => {
  assert.throws(() => resolveApiBaseUrl(), /VITE_API_BASE_URL is required/);
  assert.throws(() => resolveApiBaseUrl({ configuredUrl: '   ' }), /VITE_API_BASE_URL is required/);
});

test('uses the configured production API URL and removes trailing slashes', () => {
  assert.equal(
    resolveApiBaseUrl({ configuredUrl: 'https://www.cloudcomai.com/apiapp/api///' }),
    'https://www.cloudcomai.com/apiapp/api',
  );
});

test('allows HTTP only for the approved TextTora production hosts', () => {
  assert.equal(
    resolveApiBaseUrl({
      configuredUrl: 'http://www.texttora.com/apiapp/api///',
      brand: 'texttora',
    }),
    'http://www.texttora.com/apiapp/api',
  );
  assert.equal(
    resolveApiBaseUrl({ configuredUrl: 'http://texttora.com/apiapp/api', brand: 'texttora' }),
    'http://texttora.com/apiapp/api',
  );
});

test('rejects HTTP for CloudComAI and unapproved TextTora hosts', () => {
  for (const [configuredUrl, brand] of [
    ['http://www.cloudcomai.com/api', 'cloudcomai'],
    ['http://www.texttora.com/apiapp/api', 'cloudcomai'],
    ['http://attacker.example/api', 'texttora'],
    ['http://texttora.com.evil.example/api', 'texttora'],
    ['http://localhost:8080/api', 'texttora'],
  ]) {
    assert.throws(() => resolveApiBaseUrl({ configuredUrl, brand }), TypeError);
  }
});

test('rejects local and development hosts even when HTTPS is used', () => {
  for (const configuredUrl of [
    'https://localhost/api',
    'https://cloudcomai.freedev.app/apiapp/api',
    'https://freedev.app/api',
    '/api',
  ]) {
    assert.throws(() => resolveApiBaseUrl({ configuredUrl }), TypeError);
  }
});

test('rejects query strings and fragments in API base URLs', () => {
  assert.throws(
    () => resolveApiBaseUrl({ configuredUrl: 'https://www.cloudcomai.com/api?debug=1' }),
    /query string or fragment/,
  );
});
