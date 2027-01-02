import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const api = read('../../../backend/api/creator_clicks.php');
const migration = read('../../../backend/database/migrations/034_creator_clicks_lifecycle.sql');
const worker = read('../../../backend/cron/creator_clicks_cleanup.php');
const panel = read('../src/components/CreatorClicksPanel.jsx');
const client = read('../../../packages/api-client/src/cloudcomai-api.js');

test('Creator Clicks separates 24-hour feed expiry from 90-day history retention', () => {
  assert.match(migration, /feed_expires_at/);
  assert.match(migration, /DATE_ADD\(created_at, INTERVAL 24 HOUR\)/);
  assert.match(api, /INTERVAL 24 HOUR/);
  assert.match(api, /INTERVAL 90 DAY/);
  assert.match(api, /p\.feed_expires_at>UTC_TIMESTAMP\(\)/);
  assert.match(api, /p\.expires_at>UTC_TIMESTAMP\(\)/);
});

test('Discover search includes active followed and unfollowed creators by name and channel without exposing account-ID lookup', () => {
  assert.match(api, /p\.display_name LIKE \?/);
  assert.match(api, /p\.channel_name LIKE \?/);
  assert.doesNotMatch(api, /u\.user_id LIKE \?/);
  assert.doesNotMatch(api, /ORDER BY CASE WHEN u\.user_id=\? THEN 0 ELSE 1 END/);
  assert.match(api, /EXISTS\(SELECT 1 FROM creator_clicks_follows f WHERE f\.brand_id=p\.brand_id AND f\.creator_id=p\.creator_id AND f\.follower_id=\?\)/);
});
test('Post deletion is a separate owner-scoped transaction and never deletes the channel', () => {
  assert.match(api, /WHERE id=\? AND brand_id=\? AND creator_id=\? AND deleted_at IS NULL FOR UPDATE/);
  assert.match(api, /'channel_preserved' => true/);
  assert.match(api, /DELETE FROM creator_clicks_posts WHERE id=\? AND brand_id=\? AND creator_id=\?/);
  assert.match(panel, /Delete Post/);
  assert.match(client, /deleteCreatorClick\(postId/);
});

test('Channel deletion is a soft-delete with a 30-day recovery window and account isolation', () => {
  assert.match(api, /\$operation === 'channel'/);
  assert.match(api, /channel_delete_expires_at=UTC_TIMESTAMP\(\)\+INTERVAL 30 DAY/);
  assert.match(api, /'recoverable_for_days' => 30/);
  assert.match(api, /'account_preserved' => true/);
  assert.match(api, /channel_deleted_at=UTC_TIMESTAMP\(\)/);
  assert.match(api, /channel_deleted_at IS NULL/);
  assert.match(api, /restore_channel/);
  assert.match(api, /channel_purged_at/);
  assert.match(panel, /Delete Channel/);
  assert.match(client, /deleteCreatorClicksChannel/);
  assert.match(api, /\$deleteData = input\(\)/);
  assert.match(api, /\$_GET\['action'\] \?\? \$deleteData\['action'\]/);
  const channelDeleteStart = api.indexOf("if ($operation === 'channel')");
  const channelDeleteEnd = api.indexOf("$postId = (int)($_GET['post_id']", channelDeleteStart);
  const channelDelete = api.slice(channelDeleteStart, channelDeleteEnd);
  assert.ok(channelDeleteStart >= 0 && channelDeleteEnd > channelDeleteStart);
  assert.doesNotMatch(channelDelete, /\$postId|\$_GET\[['"]post_id['"]\]|broadcast_id/);
  assert.match(panel, /setProfile\(null\);\s*setPosts\(\[\]\)/);
});

test('Creator Clicks cleanup is retryable, CLI-only, and scoped to its own media directory', () => {
  assert.match(worker, /PHP_SAPI !== 'cli'/);
  assert.match(worker, /creator_clicks_posts/);
  assert.match(worker, /uploads\/creator-clicks/);
  assert.match(worker, /attempts<8/);
  assert.doesNotMatch(worker, /DELETE FROM (messages|chats|stories)/i);
});

test('Creator Clicks validates and serves isolated images, videos, and profile pictures', () => {
  const upload = read('../../../backend/api/creator_clicks/media_upload.php');
  const serve = read('../../../backend/api/creator_clicks_media.php');
  const profileUpload = read('../../../backend/api/creator_clicks_profile_upload.php');
  const profileMedia = read('../../../backend/api/creator_clicks_profile_media.php');
  const contract = JSON.parse(read('../../../backend/api-contract.json'));
  assert.ok(!upload.includes('$size > 60 * 1024 * 1024'));
  assert.ok(upload.includes('$size > 10 * 1024 * 1024'));
  assert.match(upload, /cloudcomai_video_duration_seconds/);
  const mediaHelper = read('../../../backend/lib/media_upload.php');
  assert.match(mediaHelper, /cloudcomai_iso_bmff_duration_seconds/);
  assert.match(mediaHelper, /ffprobe/);
  const publishApi = read('../../../backend/api/creator_clicks.php');
  assert.match(publishApi, /\$totalMediaBytes > 250 \* 1024 \* 1024/);
  assert.match(publishApi, /\$hasImage = count\(array_filter\(\$files/);
  assert.doesNotMatch(publishApi, /count\(\$mediaInput\) > [35]/);
  assert.match(publishApi, /\$duration > 60/);
  assert.match(serve, /HTTP_RANGE/);
  assert.match(serve, /p\.feed_expires_at/);
  assert.match(serve, /p\.expires_at>UTC_TIMESTAMP\(\)/);
  assert.match(serve, /cc_media_blocked\(\$userId, \$creatorId\)/);
  assert.match(profileUpload, /5 \* 1024 \* 1024/);
  assert.match(profileMedia, /channel_avatar_path/);
  assert.equal(contract.routes['v1/creator-clicks/media/upload'].handler, 'creator_clicks/media_upload.php');
  assert.equal(contract.routes['v1/creator-clicks/profile/upload'].handler, 'creator_clicks_profile_upload.php');
});


test('Channel profile and background pictures are independent, persistent media slots', () => {
  const profileUpload = read('../../../backend/api/creator_clicks_profile_upload.php');
  const profileMedia = read('../../../backend/api/creator_clicks_profile_media.php');
  const profileApi = read('../../../backend/api/creator_clicks.php');
  const migration = read('../../../backend/database/migrations/035_creator_clicks_background_image.sql');
  const contract = JSON.parse(read('../../../backend/api-contract.json'));
  assert.match(migration, /ADD COLUMN background_path VARCHAR\(255\) NULL/);
  assert.match(profileUpload, /'creator','channel','background'/);
  assert.match(profileUpload, /\$kind === 'background' \? 'background_path'/);
  assert.match(profileMedia, /\['GET','DELETE'\]/);
  assert.match(profileMedia, /\$kind === 'background' \? 'background_path'/);
  assert.match(profileMedia, /SET ' \. \$column \. '=NULL/);
  assert.match(profileApi, /p\.channel_avatar_path,p\.background_path/);
  assert.match(profileApi, /background_path=NULL/);
  assert.deepEqual(contract.routes['v1/creator-clicks/profile-media'].methods, ['GET','DELETE']);
  assert.match(panel, /pendingProfileMedia\.channel/);
  assert.match(panel, /pendingProfileMedia\.background/);
  assert.match(panel, /Upload Profile Picture/);
  assert.match(panel, /Upload Background Picture/);
  assert.match(panel, /removeProfilePicture\('channel'\)/);
  assert.match(panel, /removeProfilePicture\('background'\)/);
  assert.match(client, /removeCreatorClicksProfilePicture\(userId, kind/);
});


test('Creator Clicks channel pages are publicly viewable with 90-day history while respecting blocks', () => {
  const media = read('../../../backend/api/creator_clicks_media.php');
  const profileStart = api.indexOf("if ($action === 'profile')");
  const profileEnd = api.indexOf("\n    }\n    $stmt = $pdo->prepare('SELECT p.id", profileStart);
  const profileRoute = api.slice(profileStart, profileEnd);
  assert.doesNotMatch(profileRoute, /Follow this creator to view their broadcasts/);
  assert.match(profileRoute, /p\.audience/);
  assert.match(profileRoute, /creator_clicks_follows/);
  assert.match(profileRoute, /p\.expires_at>UTC_TIMESTAMP\(\)/);
  assert.match(media, /cc_media_blocked\(\$userId, \$creatorId\)/);
  assert.match(media, /p\.audience/);
  assert.doesNotMatch(media, /Follow this creator to view this media/);
});

test('Creator Clicks exposes only the seven requested reactions in Web and backend', () => {
  assert.match(panel, /const reactions = \['👍','❤️','😂','🔥','👏','😮','😢'\]/);
  assert.match(api, /\$allowed = \['👍','❤️','😂','🔥','👏','😮','😢'\]/);
  assert.doesNotMatch(panel, /😍/);
  assert.doesNotMatch(api, /'😍'/);
  assert.match(panel, /Your channel is scheduled for permanent deletion/);
  assert.match(panel, /Restore my channel/);
  assert.match(panel, /openCreator\(post\.creator_id\)/);
});


test('Creator Clicks channel history paginates through the complete retained post window', () => {
  assert.match(panel, /profileHasMore/);
  assert.match(panel, /before_id: profileCursor, limit: 20/);
  assert.match(panel, /Load more posts/);
  assert.match(panel, /profile && Number\(profile\.user_id\) === Number\(user\?\.id\)/);
});

test('Creator Clicks view tracking is unique per viewer and excludes owner self-views', () => {
  assert.match(api, /INSERT IGNORE INTO creator_clicks_post_views\(brand_id,post_id,viewer_id,viewed_at\)/);
  assert.match(api, /\$creatorId === \$userId/);
  assert.match(api, /channel_deleted_at IS NULL/);
});

test('Creator Clicks media and recovery surfaces expose retry and 30-day recovery states', () => {
  const recoveryMigration = read('../../../backend/database/migrations/036_creator_clicks_recovery.sql');
  const privateStorage = read('../../../backend/uploads/creator-clicks/.htaccess');
  assert.match(recoveryMigration, /channel_id CHAR\(36\)/);
  assert.match(recoveryMigration, /DATE_ADD\(channel_deleted_at, INTERVAL 30 DAY\)/);
  assert.match(recoveryMigration, /channel_recovery_incomplete TINYINT\(1\)/);
  assert.match(recoveryMigration, /SET channel_recovery_incomplete = 1/);
  assert.match(privateStorage, /Require all denied/);
  assert.match(worker, /channel_purged_at IS NULL/);
  assert.match(worker, /channel_purged_at=UTC_TIMESTAMP\(\)/);
  assert.match(api, /TIMESTAMPDIFF\(SECOND,UTC_TIMESTAMP\(\),channel_delete_expires_at\)/);
  assert.match(api, /channel_deleted_at=NULL,channel_delete_expires_at=NULL/);
  assert.match(api, /legacy_data_incomplete/);
  assert.match(panel, /No matching creator channels found/);
  assert.match(panel, /media could not be loaded/);
  assert.match(panel, /Retry/);
});
