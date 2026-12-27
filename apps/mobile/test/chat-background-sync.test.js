import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveChatBackground, mergeBackgroundPreference, mergeBackgroundMap } from '../src/services/chatBackgroundResolver.js';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const themeService = fs.readFileSync(new URL('../src/services/chatTheme.js', import.meta.url), 'utf8');
const settingsUi = fs.readFileSync(new URL('../src/components/ChatThemeSettings.js', import.meta.url), 'utf8');

test('mobile chat backgrounds load and save through the authenticated account privacy API', () => {
  assert.match(themeService, /platformApi\.getPrivacySettings\(\)/);
  assert.match(themeService, /platformApi\.updatePrivacySettings\(\{chat_backgrounds:/);
  assert.match(themeService, /mergeBackgroundMap\(local\.backgrounds,backgrounds\)/);
});

test('background resolution prefers an individual chat override', () => {
  const individual = { type: 'solid', color: '#111111', updatedAt: 1 };
  const result = resolveChatBackground({
    all: { type: 'solid', color: '#222222', updatedAt: 99 },
    private: { type: 'solid', color: '#333333', updatedAt: 100 },
    chats: { '42': individual },
  }, { id: 42 });
  assert.equal(result, individual);
});

test('newer category background wins over older all-chat background without crossing scopes', () => {
  const privateBackground = { type: 'solid', color: '#111111', updatedAt: 20 };
  const groupBackground = { type: 'solid', color: '#222222', updatedAt: 30 };
  const allBackground = { type: 'solid', color: '#333333', updatedAt: 10 };
  const backgrounds = { all: allBackground, private: privateBackground, group: groupBackground };
  assert.equal(resolveChatBackground(backgrounds, { id: 1 }), privateBackground);
  assert.equal(resolveChatBackground(backgrounds, { id: 2, isGroup: true }), groupBackground);
  assert.equal(resolveChatBackground(backgrounds, { id: 3, isPublic: true }), groupBackground);
});

test('newer all-chat background supersedes an older category background', () => {
  const allBackground = { type: 'solid', color: '#111111', updatedAt: 50 };
  const result = resolveChatBackground({
    all: allBackground,
    private: { type: 'solid', color: '#222222', updatedAt: 40 },
  }, { id: 7 });
  assert.equal(result, allBackground);
});

test('equal, missing and invalid timestamps resolve deterministically to the narrower scope', () => {
  const specific = { type: 'solid', color: '#111111', updatedAt: 'invalid' };
  const all = { type: 'solid', color: '#222222', updatedAt: null };
  assert.equal(resolveChatBackground({ all, private: specific }, { id: 1 }), specific);
  const equalSpecific = { ...specific, updatedAt: 10 };
  assert.equal(resolveChatBackground({ all: { ...all, updatedAt: 10 }, private: equalSpecific }, { id: 2 }), equalSpecific);
  const validGlobal = { ...all, updatedAt: 10 };
  assert.equal(resolveChatBackground({ all: validGlobal, private: { ...specific, updatedAt: 'bad' } }, { id: 3 }), validGlobal);
});

test('invalid background data falls back safely and a missing selection returns no background', () => {
  const fallback = { type: 'solid', color: '#ffffff' };
  assert.equal(resolveChatBackground({ private: { type: 'image', uri: '' } }, { id: 1 }, fallback), fallback);
  assert.equal(resolveChatBackground({ private: { type: 'gradient', colors: ['#fff'] } }, { id: 1 }), null);
});

test('mobile chat renderer places non-interactive backgrounds behind transparent message content', () => {
  assert.match(app, /<ImageBackground pointerEvents="none"/);
  assert.match(app, /contentContainerStyle=\{\[styles\.messageList, \{ backgroundColor: 'transparent' \}\]\}/);
  assert.match(app, /backgroundColor: chatBackground\?\.type === 'solid'/);
  assert.match(app, /resolveChatBackground\(chatBackgroundOverrides, chat,/);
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

test('account synchronization keeps the newer preference instead of reviving stale device settings', () => {
  const localNewer = { type: 'solid', color: '#111111', updatedAt: 30 };
  const remoteOlder = { type: 'solid', color: '#222222', updatedAt: 20 };
  assert.equal(mergeBackgroundPreference(localNewer, remoteOlder), localNewer);
  const remoteNewer = { type: 'solid', color: '#333333', updatedAt: 40 };
  assert.equal(mergeBackgroundPreference(localNewer, remoteNewer), remoteNewer);
});

test('account synchronization retains a local gallery URI while using the server sync image', () => {
  const local = { type: 'image', uri: 'file:///app/chat-backgrounds/wallpaper.jpg', updatedAt: 10 };
  const remote = { type: 'image', dataUrl: 'data:image/jpeg;base64,abc', updatedAt: 10 };
  const merged = mergeBackgroundPreference(local, remote);
  assert.equal(merged.uri, local.uri);
  assert.equal(merged.dataUrl, remote.dataUrl);
});

test('an explicit empty account background map clears stale device preferences', () => {
  const local = {
    all: { type: 'solid', color: '#111111', updatedAt: 1 },
    private: { type: 'solid', color: '#222222', updatedAt: 2 },
    chats: { '8': { type: 'solid', color: '#333333', updatedAt: 3 } },
  };
  assert.deepEqual(mergeBackgroundMap(local, {}), {});
});
