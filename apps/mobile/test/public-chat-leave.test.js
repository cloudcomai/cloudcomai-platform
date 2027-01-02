import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const component = fs.readFileSync(path.join(here, '../src/components/PublicChatsList.js'), 'utf8');
const app = fs.readFileSync(path.join(here, '../App.js'), 'utf8');
const api = fs.readFileSync(path.join(here, '../../../packages/api-client/src/cloudcomai-api.js'), 'utf8');
const contract = JSON.parse(fs.readFileSync(path.join(here, '../../../backend/api-contract.json'), 'utf8'));
const handler = fs.readFileSync(path.join(here, '../../../backend/api/public_chats.php'), 'utf8');

test('public chat browser provides full-screen layout, live search, expandable favorites and scrolling', () => {
  assert.match(component, /flex: 1, minHeight: 0/);
  assert.match(component, /Search room, city, (?:language, )?category or keyword/);
  assert.match(component, /onChangeText=\{setQuery\}/);
  assert.match(component, /favoritesOpen/);
  assert.ok(component.includes('[publicRoomsOpen, setPublicRoomsOpen] = useState(true)'), 'City and town rooms should be expanded when Public Chats opens');
  assert.ok(component.includes('[languageRoomsOpen, setLanguageRoomsOpen] = useState(true)'), 'Language rooms should be expanded when Public Chats opens');
  assert.match(component, /roomContextLabel/);
  assert.match(component, /language_code/);
  assert.match(component, /accessibilityState=\{\{ expanded: favoritesOpen \}\}/);
  assert.match(component, /<ScrollView style=\{styles\.container\}/);
  assert.match(component, /cityRooms\.map\(item => renderRoom/);
  assert.match(component, /languageRooms\.map\(item => renderRoom/);
  assert.match(component, /refreshControl=\{<RefreshControl/);
  assert.match(component, /searchableRoomText/);
  assert.match(component, /leaveRoom\s*=\s*room\s*=>/);
  assert.ok(component.includes('onPress={() => leaveRoom(item)}'), 'Joined rooms should expose a Leave action in the directory');
  assert.ok(component.includes('accessibilityLabel={`Leave ${item.name} public chat`}'), 'Leave action should be accessible');
  assert.ok(component.includes('const requestId = ++loadSequence.current'), 'Older search responses must not replace newer results');
  assert.match(component, /platformApi\.leavePublicChat\(Number\(room\.id\)\)/);
  assert.match(component, /style:\s*'destructive'/);
  assert.match(component, /onOpenChat\?\.\(\{.*type: 'public'/s);
});

test('public chats remain a first-class section in the home navigation', () => {
  assert.match(app, /PublicChatsList/);
  assert.match(app, /section === 'public' \? <PublicChatsList/);
  assert.match(app, /\['public','Public Chats'\]/);
});

test('mobile API client and backend contract expose public chat search, favorites and leave', () => {
  assert.match(api, /leavePublicChat\(roomId, options = \{\}\)/);
  assert.match(api, /listPublicChats\(options = \{\}\)/);
  assert.match(contract.routes['v1/public-chats'].handler, /public_chats\.php/);
  assert.ok(contract.routes['v1/public-chats'].methods.includes('DELETE'));
  assert.match(handler, /\$method === 'DELETE'/);
  assert.match(handler, /status='removed'/);
  assert.match(handler, /notifications_muted=1/);
  assert.match(handler, /c\.name LIKE/);
  assert.match(handler, /favorites/);
});
