import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const screen = fs.readFileSync(new URL('../src/components/CreatorClicksScreen.js', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('../../../packages/api-client/src/cloudcomai-api.js', import.meta.url), 'utf8');

test('Mobile exposes separate owner-only post and channel deletion confirmations', () => {
  assert.match(screen, /Delete Post/);
  assert.match(screen, /Delete Channel/);
  assert.match(screen, /Only this selected post will be deleted/);
  assert.match(screen, /\$\{APP_BRAND\.name\} account, Chats, contacts and Moments will remain unchanged/);
  assert.match(screen, /import \{ APP_BRAND \} from '\.\.\/utils\/brand'/);
  assert.match(screen, /Number\(post\.creator_id\) !== Number\(user\?\.id\)/);
  assert.match(screen, /Number\(profile\?\.user_id\) !== Number\(user\?\.id\)/);
  assert.match(client, /deleteCreatorClick\(postId/);
  assert.match(client, /deleteCreatorClicksChannel/);
});


test('Mobile Creator Clicks keeps channel avatar and background media independently editable', () => {
  assert.match(screen, /pendingProfileMedia\.channel/);
  assert.match(screen, /pendingProfileMedia\.background/);
  assert.match(screen, /Change profile picture/);
  assert.match(screen, /Change Cover Image/);
  assert.match(screen, /saveProfilePicture\('channel'\)/);
  assert.match(screen, /saveProfilePicture\('background'\)/);
  assert.match(screen, /removeProfilePicture\('channel'\)/);
  assert.match(screen, /removeProfilePicture\('background'\)/);
  assert.match(screen, /CreatorClickProfileAvatar/);
  assert.match(client, /removeCreatorClicksProfilePicture\(userId, kind/);
});


test('Mobile channel deletion resets the channel screen and does not send a broadcast id', () => {
  assert.match(screen, /const deleted = await platformApi\.deleteCreatorClicksChannel\(\);\s*setRecovery\(/);
  assert.match(client, /deleteCreatorClicksChannel\(options = \{\}\)/);
  const channelDeleteMethod = client.slice(client.indexOf('deleteCreatorClicksChannel'), client.indexOf('\n', client.indexOf('deleteCreatorClicksChannel')));
  assert.match(channelDeleteMethod, /method: 'DELETE'/);
  assert.match(channelDeleteMethod, /query: \{ \.\.\.options\.query, action: 'channel' \}/);
  assert.match(channelDeleteMethod, /body: \{ \.\.\.\(options\.body \|\| \{\}\), action: 'channel' \}/);
  assert.doesNotMatch(channelDeleteMethod, /broadcastId|broadcast_id|post_id/);
});

test('Mobile Creator Clicks exposes a mutually exclusive 30-day recovery state and creator search', () => {
  assert.match(screen, /restoreCreatorClicksChannel/);
  assert.match(screen, /Restore my channel/);
  assert.match(screen, /days remaining to restore your channel/);
  assert.match(screen, /Search creators\.\.\./);
  assert.match(screen, /KeyboardAvoidingView/);
  assert.match(screen, /media could not be loaded|image could not be loaded/i);
});
