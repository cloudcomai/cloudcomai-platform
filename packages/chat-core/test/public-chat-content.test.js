import test from 'node:test';
import assert from 'node:assert/strict';
import { getPublicChatContentViolation } from '../src/public-chat-content.js';

test('blocks explicit URLs, naked domains, markdown links and HTML links', () => {
  for (const value of ['https://example.com/path', 'www.example.com', 'example.com', '[visit](https://example.com)', '<a href="https://example.com">site</a>']) {
    assert.ok(getPublicChatContentViolation(value), value);
  }
});

test('blocks email addresses and common obfuscations', () => {
  for (const value of ['person@example.com', 'person [at] example [dot] com', 'person at example dot com']) {
    assert.match(getPublicChatContentViolation(value), /Email addresses/);
  }
});

test('blocks hxxp and whitespace-obfuscated domains', () => {
  assert.ok(getPublicChatContentViolation('hxxps://example.com'));
  assert.ok(getPublicChatContentViolation('example . com'));
});

test('allows ordinary text and non-domain dotted abbreviations', () => {
  assert.equal(getPublicChatContentViolation('Hello everyone, see you at 5.30.'), null);
  assert.equal(getPublicChatContentViolation('This is a normal public chat message.'), null);
});

test('returns null for empty input', () => {
  assert.equal(getPublicChatContentViolation('  '), null);
});
