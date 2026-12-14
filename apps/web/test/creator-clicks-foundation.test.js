<<<<<<< PR #271 — feature/combined-creator-clicks-navigation-safety
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const sidebar = read('../src/components/Sidebar.jsx');
const app = read('../src/App.jsx');
const panel = read('../src/components/CreatorClicksPanel.jsx');
const routes = read('../../../packages/api-client/src/endpoints.js');
const client = read('../../../packages/api-client/src/cloudcomai-api.js');
const contract = JSON.parse(read('../../../backend/api-contract.json'));
const api = read('../../../backend/api/creator_clicks.php');
const migration = read('../../../backend/database/migrations/033_creator_clicks.sql');

test('Creator Clicks has a separate Web navigation entry and panel', () => {
  assert.match(sidebar, /setModal\('creator_clicks'\)/);
  assert.match(sidebar, /Creator Clicks/);
  assert.match(app, /CreatorClicksPanel/);
  assert.match(panel, /Live Stream · Coming Soon/);
});

test('Creator Clicks uses a dedicated authenticated API route and typed client methods', () => {
  assert.equal(contract.routes['v1/creator-clicks'].handler, 'creator_clicks.php');
  assert.deepEqual(contract.routes['v1/creator-clicks'].methods, ['GET', 'POST', 'DELETE']);
  assert.match(routes, /CREATOR_CLICKS: 'v1\/creator-clicks'/);
  assert.match(client, /listCreatorClicksFeed/);
  assert.match(client, /publishCreatorClick/);
  assert.match(client, /followCreator/);
});

test('Creator Clicks storage is isolated from chat and Moments tables', () => {
  assert.match(migration, /creator_clicks_profiles/);
  assert.match(migration, /creator_clicks_posts/);
  assert.match(migration, /creator_clicks_follows/);
  assert.doesNotMatch(migration, /CREATE TABLE[^;]*(messages|stories|chats)/i);
  assert.match(api, /INTERVAL 90 DAY/);
  assert.match(api, /creator_clicks_blocks/);
});

test('Creator milestone badges require platform verification', () => {
  assert.match(migration, /platform_verified_at DATETIME NULL/);
  assert.match(api, /platform_verified_at/);
  assert.match(api, /\$row\['platform_verified_at'\] !== null/);
});

test('Live Streaming remains a disabled placeholder with no streaming implementation', () => {
  assert.match(panel, /disabled style=\{\{ \.\.\.buttonStyle/);
  assert.match(panel, /Coming Soon/);
  assert.doesNotMatch(panel, /getUserMedia|RTCPeerConnection|WebRTC|MediaStream/);
});

test('Channel creation, editing and publishing are available inside the dedicated channel workspace', () => {
  assert.match(panel, /tab === 'profile'/);
  assert.match(panel, /Create my channel/);
  assert.match(panel, /Publish a broadcast/);
  assert.match(panel, /onSubmit=\{publish\}/);
  assert.match(panel, /tab === 'edit'/);
  assert.match(panel, /Upload Profile Picture/);
  assert.match(panel, /Upload Background Picture/);
});

test('Web Discover uses creator search, categories, featured and trending creator cards', () => {
  const discover = panel;
  assert.match(discover, /placeholder="Search creators\.\.\."/);
  assert.match(discover, /cc-category-row/);
  assert.match(discover, /Featured creators/);
  assert.match(discover, /Trending broadcasts/);
  assert.match(discover, /CreatorClickCover/);
  assert.match(discover, /toggleFollow\(creator\)/);
  assert.match(discover, /View Channel/);
  assert.match(discover, /No matching creator channels found/);
});

test('Creator Clicks is a full-screen responsive web workspace with isolated navigation', () => {
  const styles = read('../src/components/CreatorClicksWorkspace.css');
  assert.match(app, /modal === 'creator_clicks' \? <CreatorClicksPanel/);
  assert.match(panel, /cc-topbar/);
  assert.match(panel, /label: 'Home'/);
  assert.match(panel, /Creator Studio/);
  assert.match(panel, /Live Streaming/);
  assert.match(panel, /Return to Messenger/);
  assert.match(styles, /position: fixed; inset: 0/);
  assert.match(styles, /cc-mobile-bottom-nav/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(panel, /getCreatorClicksAnalytics/);
  assert.match(panel, /Share · Coming soon/);
});


test('My Channel hydrates its own posts from the profile response independently of the Home Feed', () => {
  assert.match(panel, /const \[channelPosts, setChannelPosts\] = useState\(\[\]\)/);
  assert.match(panel, /Array\.isArray\(own\?\.data\?\.posts\) \? own\.data\.posts : \[\]/);
  assert.match(panel, /setChannelPosts\(ownChannelPosts\)/);
  assert.match(panel, /setChannelPosts\(nextChannelPosts\)/);
  assert.match(panel, /channelPosts\.length \? channelPosts\.map/);
  assert.match(panel, /setChannelPosts\(current => \[\.\.\.current, \.\.\.nextPosts\]\)/);
});

test('WORKSPACE My Channel navigation always hydrates the signed-in creator profile and stays active on edit', () => {
  assert.match(panel, /if \(next === 'profile'\) openCreator\(Number\(user\?\.id\)\)/);
  assert.match(panel, /item\.id === 'profile' && tab === 'edit'/);
  assert.match(panel, /tab === item\.id/);
});

test('Web Creator Clicks accepts up to three videos and validates each at 60 seconds', () => {
  assert.match(panel, /files\.length > 3/);
  assert.match(panel, /duration > 60/);
  assert.match(panel, /multiple=\{mediaType==='image'\|\|mediaType==='video'\}/);
  assert.match(panel, /Up to 3 videos · maximum 60 seconds each/);
  assert.match(panel, /selectedMedia\.length > 3/);
});


test('Creator Clicks Web navigation exposes the six requested sections and a separate followers view', () => {
  for (const label of ['Home', 'Followers', 'Broadcasts', 'My Channels', 'Live Streaming', 'Users']) assert.ok(panel.includes("label: '" + label + "'"), 'Missing navigation item: ' + label);
  assert.match(panel, /tab === 'followers'/);
  assert.match(panel, /tab === 'broadcasts'/);
  assert.doesNotMatch(panel, /Creator Clicks Messages|creator_clicks_messages/);
});

test('Re-following a creator with approval policy reopens an existing follow request', () => {
  assert.match(api, /ON DUPLICATE KEY UPDATE status='pending'/);
  assert.match(api, /decided_at=NULL,updated_at=UTC_TIMESTAMP\(\)/);
});

test('Creator Clicks block and unblock is exposed on Web and Mobile with a blocked-user manager', () => {
  assert.match(api, /\$action === 'blocked_creators'/);
  assert.match(api, /INSERT IGNORE INTO creator_clicks_blocks/);
  assert.match(api, /DELETE FROM creator_clicks_blocks WHERE blocker_id=\? AND blocked_id=\?/);
  assert.match(api, /DELETE FROM creator_clicks_follows WHERE \(follower_id=\? AND creator_id=\?\) OR \(follower_id=\? AND creator_id=\?\)/);
  assert.match(api, /function cc_blocked/);
  assert.match(client, /listBlockedCreatorClicksUsers/);
  assert.match(client, /blockCreatorClicksUser/);
  assert.match(client, /unblockCreatorClicksUser/);
  assert.match(panel, /Blocked creators/);
  assert.match(panel, /blockCreator\(profile\.user_id\)/);
  const mobile = read('../../mobile/src/components/CreatorClicksScreen.js');
  assert.match(mobile, /Blocked creators/);
  assert.match(mobile, /blockCreator\(profile\.user_id\)/);
});

test('Creator Clicks blocks prevent channel and media access in both directions', () => {
  assert.match(api, /cc_blocked\(\$pdo, \$viewerId, \$ownerId\)/);
  assert.match(api, /cc_blocked\(\$pdo,\$viewerId,\(int\)\$post\['creator_id'\]\)/);
  const profileMedia = read('../../../backend/api/creator_clicks_profile_media.php');
  const postMedia = read('../../../backend/api/creator_clicks_media.php');
  assert.match(profileMedia, /creator_clicks_blocks/);
  assert.match(postMedia, /cc_media_blocked/);
});

test('Creator Clicks follow action checks the follow relationship without an undefined helper', () => {
  assert.doesNotMatch(api, /cc_is_follower\s*\(/);
  assert.match(api, /followingCheck\s*=\s*\$pdo->prepare\('SELECT 1 FROM creator_clicks_follows WHERE follower_id=\? AND creator_id=\? LIMIT 1'\)/);
  assert.match(api, /followingCheck->execute\(\[\$userId,\$creatorId\]\)/);
});
======= PR #274 — fix/creator-clicks-media-reliability
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const sidebar = read('../src/components/Sidebar.jsx');
const app = read('../src/App.jsx');
const panel = read('../src/components/CreatorClicksPanel.jsx');
const routes = read('../../../packages/api-client/src/endpoints.js');
const client = read('../../../packages/api-client/src/cloudcomai-api.js');
const contract = JSON.parse(read('../../../backend/api-contract.json'));
const api = read('../../../backend/api/creator_clicks.php');
const mediaUpload = read('../../../backend/api/creator_clicks_media_upload.php');
const phpConfig = read('../../../backend/.user.ini');
const migration = read('../../../backend/database/migrations/033_creator_clicks.sql');

test('Creator Clicks has a separate Web navigation entry and panel', () => {
  assert.match(sidebar, /setModal\('creator_clicks'\)/);
  assert.match(sidebar, /Creator Clicks/);
  assert.match(app, /CreatorClicksPanel/);
  assert.match(panel, /Live Stream · Coming Soon/);
});

test('Creator Clicks uses a dedicated authenticated API route and typed client methods', () => {
  assert.equal(contract.routes['v1/creator-clicks'].handler, 'creator_clicks.php');
  assert.deepEqual(contract.routes['v1/creator-clicks'].methods, ['GET', 'POST', 'DELETE']);
  assert.match(routes, /CREATOR_CLICKS: 'v1\/creator-clicks'/);
  assert.match(client, /listCreatorClicksFeed/);
  assert.match(client, /publishCreatorClick/);
  assert.match(client, /followCreator/);
});

test('Creator Clicks storage is isolated from chat and Moments tables', () => {
  assert.match(migration, /creator_clicks_profiles/);
  assert.match(migration, /creator_clicks_posts/);
  assert.match(migration, /creator_clicks_follows/);
  assert.doesNotMatch(migration, /CREATE TABLE[^;]*(messages|stories|chats)/i);
  assert.match(api, /INTERVAL 90 DAY/);
  assert.match(api, /creator_clicks_blocks/);
});

test('Creator milestone badges require platform verification', () => {
  assert.match(migration, /platform_verified_at DATETIME NULL/);
  assert.match(api, /platform_verified_at/);
  assert.match(api, /\$row\['platform_verified_at'\] !== null/);
});

test('Live Streaming remains a disabled placeholder with no streaming implementation', () => {
  assert.match(panel, /disabled style=\{\{ \.\.\.buttonStyle/);
  assert.match(panel, /Coming Soon/);
  assert.doesNotMatch(panel, /getUserMedia|RTCPeerConnection|WebRTC|MediaStream/);
});

test('Channel creation, editing and publishing are available inside the dedicated channel workspace', () => {
  assert.match(panel, /tab === 'profile'/);
  assert.match(panel, /Create my channel/);
  assert.match(panel, /Publish a broadcast/);
  assert.match(panel, /onSubmit=\{publish\}/);
  assert.match(panel, /tab === 'edit'/);
  assert.match(panel, /Upload Profile Picture/);
  assert.match(panel, /Upload Background Picture/);
});

test('Web Discover uses creator search, categories, featured and trending creator cards', () => {
  const discover = panel;
  assert.match(discover, /placeholder="Search creators\.\.\."/);
  assert.match(discover, /cc-category-row/);
  assert.match(discover, /Featured creators/);
  assert.match(discover, /Trending broadcasts/);
  assert.match(discover, /CreatorClickCover/);
  assert.match(discover, /toggleFollow\(creator\)/);
  assert.match(discover, /View Channel/);
  assert.match(discover, /No matching creator channels found/);
});

test('Creator Clicks is a full-screen responsive web workspace with isolated navigation', () => {
  const styles = read('../src/components/CreatorClicksWorkspace.css');
  assert.match(app, /modal === 'creator_clicks' \? <CreatorClicksPanel/);
  assert.match(panel, /cc-topbar/);
  assert.match(panel, /Home Feed/);
  assert.match(panel, /Creator Studio/);
  assert.match(panel, /Live Streaming/);
  assert.match(panel, /Return to Messenger/);
  assert.match(styles, /position: fixed; inset: 0/);
  assert.match(styles, /cc-mobile-bottom-nav/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(panel, /getCreatorClicksAnalytics/);
  assert.match(panel, /Share · Coming soon/);
});


test('My Channel hydrates its own posts from the profile response independently of the Home Feed', () => {
  assert.match(panel, /const \[channelPosts, setChannelPosts\] = useState\(\[\]\)/);
  assert.match(panel, /Array\.isArray\(own\?\.data\?\.posts\) \? own\.data\.posts : \[\]/);
  assert.match(panel, /setChannelPosts\(ownChannelPosts\)/);
  assert.match(panel, /setChannelPosts\(nextChannelPosts\)/);
  assert.match(panel, /channelPosts\.length \? channelPosts\.map/);
  assert.match(panel, /setChannelPosts\(current => \[\.\.\.current, \.\.\.nextPosts\]\)/);
});

test('WORKSPACE My Channel navigation always hydrates the signed-in creator profile and stays active on edit', () => {
  assert.match(panel, /if \(next === 'profile'\) openCreator\(Number\(user\?\.id\)\)/);
  assert.match(panel, /item\.id === 'profile' && tab === 'edit'/);
  assert.match(panel, /tab === item\.id/);
});

test('Web Creator Clicks accepts up to three videos and validates each at 60 seconds', () => {
  assert.match(panel, /files\.length > 3/);
  assert.match(panel, /duration > 60/);
  assert.match(panel, /multiple=\{mediaType==='image'\|\|mediaType==='video'\}/);
  assert.match(panel, /Up to 3 videos · maximum 60 seconds each/);
  assert.match(panel, /selectedMedia\.length > 3/);
});


test('Creator Clicks Web validates video responses as video blobs and image responses as image blobs', () => {
  assert.ok(panel.includes("const expectedMediaPrefix = item.type === 'video' ? 'video/' : 'image/'"));
  assert.match(panel, /startsWith\(expectedMediaPrefix\)/);
});


test('Creator Clicks Web and PHP upload validation match the existing 60 MB host limit', () => {
  assert.match(panel, /file\.size > 60 \* 1024 \* 1024/);
  assert.match(mediaUpload, /\$size > 60 \* 1024 \* 1024/);
  assert.match(mediaUpload, /cloudcomai_upload_error_message\(\$error\)/);
  assert.match(phpConfig, /upload_max_filesize = 60M/);
});
>>>>>>> END CONFLICT — manually reconcile both versions
