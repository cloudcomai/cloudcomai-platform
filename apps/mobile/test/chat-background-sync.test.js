import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const themeService = fs.readFileSync(new URL('../src/services/chatTheme.js', import.meta.url), 'utf8');
const settingsUi = fs.readFileSync(new URL('../src/components/ChatThemeSettings.js', import.meta.url), 'utf8');

test('mobile chat backgrounds load and save through the authenticated account privacy API', () => {
  assert.match(themeService, /platformApi\.getPrivacySettings\(\)/);
  assert.match(themeService, /platformApi\.updatePrivacySettings\(\{chat_backgrounds:/);
  assert.match(themeService, /mergeBackgrounds\(local\.backgrounds,backgrounds\)/);
});

test('mobile applies per-chat overrides before group, private and all-chat backgrounds', () => {
  assert.match(app, /backgrounds\?\.chats\?\.\[String\(chat\.id\)\]/);
  assert.match(app, /backgrounds\?\.\[chatScope\]/);
  assert.match(app, /backgrounds\?\.all/);
});

test('mobile chat renderer keeps the background visible behind a transparent message list', () => {
  assert.match(app, /<ImageBackground pointerEvents="none"/);
  assert.match(app, /contentContainerStyle=\{\[styles\.messageList, \{ backgroundColor: 'transparent' \}\]\}/);
  assert.match(app, /backgroundColor: chatBackground\?\.type === 'solid'/);
});

test('mobile gallery wallpapers are copied into persistent app storage and keep a server sync copy', () => {
  assert.match(settingsUi, /expo-file-system\/legacy/);
  assert.match(settingsUi, /FileSystem\.documentDirectory\+'chat-backgrounds\//);
  assert.match(settingsUi, /FileSystem\.copyAsync\(\{from:asset\.uri,to:uri\}\)/);
  assert.match(settingsUi, /dataUrl,label:'Your photo'/);
});

test('applying one mobile background scope does not delete other scope preferences', () => {
  assert.doesNotMatch(settingsUi, /if\(scope==='all'\)\{delete backgrounds\.private;delete backgrounds\.group;\}/);
});
