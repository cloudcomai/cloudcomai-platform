import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const sidebar = read('../src/components/Sidebar.jsx');
const app = read('../src/App.jsx');
const panel = read('../src/components/CreatorClicksPanel.jsx');
const postControls = read('../src/components/CreatorClicksPostControls.jsx');
const community = read('../src/components/CreatorClicksCommunityManager.jsx');
const routes = read('../../../packages/api-client/src/endpoints.js');
const client = read('../../../packages/api-client/src/cloudcomai-api.js');
const contract = JSON.parse(read('../../../backend/api-contract.json'));
const api = read('../../../backend/api/creator_clicks.php');
const mediaUpload = read('../../../backend/api/creator_clicks/media_upload.php');
const phpConfig = read('../../../backend/.user.ini');
const creatorClicksPhpConfig = read('../../../backend/api/creator_clicks/.user.ini');
const migration = read('../../../backend/database/migrations/033_creator_clicks.sql');

test('Creator Clicks keeps its Web navigation entry and mounts the full workspace', () => {
  assert.match(sidebar, /setModal\('creator_clicks'\)/);
  assert.match(sidebar, /Creator Clicks/);
  assert.match(app, /CreatorClicksPanel/);
  assert.ok(app.includes('<CreatorClicksPanel user={user}'));
});

test('Creator Clicks uses a dedicated authenticated API route and typed client methods', () => {
  assert.equal(contract.routes['v1/creator-clicks'].handler, 'creator_clicks.php');
  assert.deepEqual(contract.routes['v1/creator-clicks'].methods, ['GET', 'POST', 'DELETE']);
  assert.match(routes, /CREATOR_CLICKS: 'v1\/creator-clicks'/);
  assert.match(client, /listCreatorClicksFeed/);
  assert.match(client, /publishCreatorClick/);
  assert.match(client, /followCreator/);
  assert.equal(client.split('\n  followCreator(creatorId').length - 1, 1, 'followCreator must have one canonical method');
  assert.equal(client.split('\n  followCreator(creatorId').length - 1, 1, 'followCreator must have one canonical method');
});

test('Creator Clicks reactions use one accessible picker with all seven backend-supported types', () => {
  assert.match(postControls, /Choose a reaction/);
  assert.match(postControls, /Available reactions/);
  for (const reaction of ['👍','❤️','😂','🔥','👏','😮','😢']) assert.ok(postControls.includes(reaction), 'Missing supported reaction ' + reaction);
  assert.match(postControls, /cc-reaction-toast/);
});

test('Web Following feed is limited to followed creators and supports cursor pagination', () => {
  assert.match(panel, /const feedItems = useMemo\(\(\) => posts, \[posts\]\)/);
  assert.match(panel, /listCreatorClicksFeed\(\{ query: \{ before_id: feedCursor, limit: 20 \} \}\)/);
  assert.match(panel, /Load more Following posts/);
});

test('Web channel cover and profile picture are loaded, editable, removable and follower count opens list', () => {
  assert.match(panel, /profile-media/);
  assert.match(panel, /Upload Profile Picture/);
  assert.match(panel, /Upload Background Picture/);
  assert.match(panel, /Remove cover image/);
  assert.match(panel, /Remove profile picture/);
  assert.match(panel, /setTab\('followers'\)/);
});

test('Creator Clicks exposes a dedicated Following list and navigates to each followed profile', () => {
  assert.match(community, /listCreatorClicksFollowingCreators/);
  assert.match(community, /Following \(/);
  assert.match(community, /onOpenCreator/);
});

test('Web and mobile publishing preserve mixed image/video media as mixed content type', () => {
  assert.match(panel, /uploaded\.some\(item => item\.type === 'image'\) && uploaded\.some\(item => item\.type === 'video'\) \? 'mixed'/);
  const mobile = read('../../mobile/src/components/CreatorClicksScreen.js');
  assert.match(mobile, /uploaded\.some\(item => item\.type === 'image'\) && uploaded\.some\(item => item\.type === 'video'\) \? 'mixed'/);
  assert.match(api, /\$contentType === 'mixed'/);
});

test('Creator Clicks reaction selection toggles off, updates counts and shows an animated burst over media', () => {
  assert.match(api, /if \(\$previousReaction === \$reaction\)/);
  assert.match(api, /'removed'=>true/);
  assert.match(panel, /result\?\.data\?\.removed === true/);
  assert.match(panel, /cc-reaction-burst/);
  assert.match(read('../src/components/CreatorClicksWorkspace.css'), /@keyframes cc-reaction-burst/);
});

test('Creator Clicks follower identities open the selected creator profile on Web', () => {
  assert.match(community, /onOpenCreator/);
  assert.match(community, /cc-community-member/);
  assert.match(panel, /onOpenCreator=\{openCreator\}/);
  assert.match(panel, /tabHistoryRef\.current\.push\(tab\)/);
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

test('Creator Clicks mounts its existing workspace instead of a title-only shell', () => {
  assert.match(app, /CreatorClicksPanel/);
  assert.ok(app.includes('<CreatorClicksPanel user={user}'));
  assert.match(panel, /Creator Clicks/);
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

test('Web Creator Clicks accepts unlimited mixed media within aggregate and per-file limits', () => {
  assert.match(panel, /multiple onChange=\{chooseMedia\}/);
  assert.match(panel, /50 \* 1024 \* 1024/);
  assert.match(panel, /file\.type\.startsWith\('image\/'\) && file\.size > 10 \* 1024 \* 1024/);
  assert.doesNotMatch(panel, /file\.type\.startsWith\('video\/'\) && file\.size > (?:50|60) \* 1024 \* 1024/);
  assert.match(panel, /totalBytes > 250 \* 1024 \* 1024/);
  assert.match(panel, /duration > 60/);
  assert.match(panel, /window\.alert\('Media limit/);
  assert.match(panel, /duration > 60/);
  assert.match(panel, /Unlimited images and videos/);
  assert.doesNotMatch(panel, /selectedMedia\.length > 3/);
});


test('Creator Clicks Web navigation exposes verified destinations without duplicate menu bars', () => {
  for (const label of ['Following', 'Discover', 'My Channel', 'Live', 'Followers & Requests', 'Saved Posts', 'Creator Studio & Analytics', 'Channel & Privacy Settings', 'Notifications']) assert.ok(panel.includes("label: '" + label + "'"), 'Missing navigation item: ' + label);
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
  assert.match(api, /DELETE FROM creator_clicks_blocks WHERE brand_id=\? AND blocker_id=\? AND blocked_id=\?/);
  assert.match(api, /DELETE FROM creator_clicks_follows WHERE brand_id=\? AND \(\(follower_id=\? AND creator_id=\?\) OR \(follower_id=\? AND creator_id=\?\)\)/);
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
  assert.match(api, /followingCheck\s*=\s*\$pdo->prepare\('SELECT 1 FROM creator_clicks_follows WHERE brand_id=\? AND follower_id=\? AND creator_id=\? LIMIT 1'\)/);
  assert.match(api, /followingCheck->execute\(\[current_brand_id\(\),\$userId,\$creatorId\]\)/);
});


test('Creator Clicks Web validates video responses as video blobs and image responses as image blobs', () => {
  assert.ok(panel.includes("const expectedMediaPrefix = item.type === 'video' ? 'video/' : 'image/'"));
  assert.match(panel, /startsWith\(expectedMediaPrefix\)/);
});


test('Creator Clicks enforces 10 MB images, 250 MB combined media and 60-second video duration without a per-video byte cap', () => {
  assert.ok(panel.includes("file.size > 10 * 1024 * 1024"));
  assert.ok(panel.includes('totalBytes > 250 * 1024 * 1024'));
  assert.ok(panel.includes('duration > 60'));
  assert.ok(panel.includes("window.alert('Media limit"));
  assert.ok(mediaUpload.includes("$size > 10 * 1024 * 1024"));
  assert.ok(!mediaUpload.includes('$size > 60 * 1024 * 1024'));
  assert.ok(phpConfig.includes('upload_max_filesize = 60M'));
  assert.ok(phpConfig.includes('post_max_size = 70M'));
  assert.ok(creatorClicksPhpConfig.includes('upload_max_filesize = 250M'));
  assert.ok(creatorClicksPhpConfig.includes('post_max_size = 260M'));
  assert.ok(api.includes('$totalMediaBytes > 250 * 1024 * 1024'));
});


test('Creator Clicks notifications use a separate persisted inbox API and do not reuse generic Chat notifications', () => {
  const notificationMigration = read('../../../backend/database/migrations/060_creator_clicks_notifications.sql');
  assert.match(notificationMigration, /CREATE TABLE creator_clicks_notifications/);
  assert.match(notificationMigration, /uq_creator_clicks_notifications_brand_dedupe/);
  assert.match(api, /action === 'notifications'/);
  assert.match(api, /action === 'mark_notifications_read'/);
  assert.match(client, /listCreatorClicksNotifications/);
  assert.match(client, /markCreatorClicksNotificationsRead/);
  assert.match(panel, /Creator Clicks notifications/);
  assert.match(panel, /listCreatorClicksNotifications/);
  assert.match(panel, /markCreatorClicksNotificationsRead/);
  assert.match(panel, /creatorNotificationUnread \? String\(creatorNotificationUnread\)/);
  assert.match(panel, /cc-nav-note/);
});


test('Web Creator Clicks reaction details are loaded through the authorized API and rendered in the post controls', () => {
  assert.match(client, /listCreatorClickReactions/);
  assert.match(api, /action === 'reaction_details'/);
  assert.match(api, /cc_authorized_post\(\$pdo,\$postId,\$userId\)/);
  assert.match(postControls, /listCreatorClickReactions/);
  assert.match(postControls, /People who reacted/);
  assert.match(postControls, /reactionDetails\.counts/);
});
