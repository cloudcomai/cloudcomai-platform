import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/components/PublicChatsList.js', import.meta.url), 'utf8');

test('public chats exposes collapsible city and language sections', () => {
  assert.ok(source.includes('Public Chat Rooms'));
  assert.ok(source.includes('Language Chat Rooms'));
  assert.ok(source.includes('LayoutAnimation.configureNext'));
  assert.ok(source.includes('Search room, city, language, category or keyword'));
  assert.ok(source.includes("room?.room_type === 'language'"));
});

test('language room list is backed by the shared public-room renderer', () => {
  assert.ok(source.includes('languageRooms.map(item => renderRoom'));
  assert.ok(source.includes('const renderRoom ='));
  assert.ok(source.includes('platformApi.joinPublicChat'));
  assert.ok(source.includes('onOpenChat?.({ ...(data.chat'));
});
