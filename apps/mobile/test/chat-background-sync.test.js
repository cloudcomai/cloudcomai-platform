import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../../../', import.meta.url);
const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const themeService = fs.readFileSync(new URL('../src/services/chatTheme.js', import.meta.url), 'utf8');
const settingsUi = fs.readFileSync(new URL('../src/components/ChatThemeSettings.js', import.meta.url), 'utf8');

test('mobile chat backgrounds load and save through the authenticated account privacy API', () => {
  assert.match(themeService, /platformApi\.getPrivacySettings\(\)/);
  assert.match(themeService, /platformApi\.updatePrivacySettings\(\{chat_backgrounds:/);
  assert.match(themeService, /response\?\.data\?\.settings\?\.chat_backgrounds/);
});

test('mobile applies per-chat overrides before group, private and all-chat backgrounds', () => {
  assert.match(app, /backgrounds\?\.chats\?\.\[String\(chat\.id\)\]/);
  assert.match(app, /backgrounds\?\.\[chatScope\]/);
  assert.match(app, /backgrounds\?\.all/);
});

test('mobile wallpaper photos are encoded for account synchronization and rendered from data URLs', () => {
  assert.match(settingsUi, /base64:true/);
  assert.match(settingsUi, /data:\$\{mime\};base64,\$\{asset\.base64\}/);
  assert.match(app, /chatBackground\.dataUrl \|\| chatBackground\.uri/);
});
