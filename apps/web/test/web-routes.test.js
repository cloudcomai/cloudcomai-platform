import test from 'node:test';
import assert from 'node:assert/strict';
import { screenFromLocation } from '../src/utils/webRoutes.js';

test('standalone legal paths resolve directly and ignore hash fragments', () => {
  assert.equal(screenFromLocation({ pathname: '/terms', hash: '' }), 'terms');
  assert.equal(screenFromLocation({ pathname: '/privacy/', hash: '#app' }), 'privacy');
});

test('existing hash navigation and password recovery retain priority', () => {
  assert.equal(screenFromLocation({ pathname: '/', hash: '#app/groups' }), 'app');
  assert.equal(screenFromLocation({ pathname: '/', hash: '#terms' }), 'home');
  assert.equal(screenFromLocation({ pathname: '/terms', hash: '' }, true), 'reset');
});

test('unknown paths continue to resolve to the public landing page', () => {
  assert.equal(screenFromLocation({ pathname: '/unknown', hash: '' }), 'home');
});
