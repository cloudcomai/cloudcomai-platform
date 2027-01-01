import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
const api=read('../../../backend/api/creator_clicks.php');
const media=read('../../../backend/api/creator_clicks_media.php');
const migration=read('../../../backend/database/migrations/038_creator_clicks_integrity.sql');
const controls=read('../src/components/CreatorClicksPostControls.jsx');
const community=read('../src/components/CreatorClicksCommunityManager.jsx');
const client=read('../../../packages/api-client/src/cloudcomai-api.js');

test('Creator Clicks Discover and Following enforce post audience in SQL',()=>{
  assert.match(api,/p\.audience=["']public["']/);
  assert.match(api,/p\.audience IN \(["']public["'],["']followers["']\)/);
  assert.match(api,/p\.audience=["']followers["'] AND EXISTS/);
  assert.match(api,/p\.creator_id=\? OR p\.audience=["']public["']/);
});

test('Creator Clicks reaction, view, comment, save and share actions authorize current post visibility',()=>{
  assert.match(api,/function cc_authorized_post/);
  assert.match(api,/reaction_policy.*disabled/);
  assert.match(api,/cc_interaction_allowed\(\$post,'comment'\)/);
  assert.match(api,/cc_interaction_allowed\(\$post,'save'\)/);
  assert.match(api,/cc_interaction_allowed\(\$post,'share'\)/);
  assert.match(api,/report_comment/);
});

test('Restricted Creator Clicks media is checked against current audience and approved follow state',()=>{
  assert.match(media,/p\.audience/);
  assert.match(media,/\$audience === 'public'/);
  assert.match(media,/\$audience === 'followers' && \$isFollower/);
  assert.match(media,/Cache-Control: private, no-store/);
});

test('Follow approval has database uniqueness and approval lifecycle storage',()=>{
  assert.match(migration,/uq_creator_clicks_one_pending_request/);
  assert.match(migration,/pending_slot/);
  assert.match(api,/decide_follow_request/);
  assert.match(api,/follow_policy/);
});

test('Creator Clicks Web exposes per-post permissions, comments, saving and sharing',()=>{
  assert.match(controls,/updateCreatorClickSettings/);
  assert.match(controls,/listCreatorClickComments/);
  assert.match(controls,/saveCreatorClick/);
  assert.match(controls,/shareCreatorClick/);
  assert.match(community,/getCreatorClicksFollowers/);
  assert.match(community,/getCreatorClicksFollowRequests/);
  assert.match(community,/listSavedCreatorClicks/);
});

test('Creator Clicks API client exposes dedicated Creator Clicks operations only',()=>{
  for(const method of ['updateCreatorClickSettings','decideCreatorClicksFollowRequest','createCreatorClickComment','saveCreatorClick','shareCreatorClick']) assert.match(client,new RegExp(method+'\\('));
  assert.doesNotMatch(controls,/sendMessage|forwardMessage|ApiRoute\.MESSAGES|WebSocket/i);
});

test('Creator Clicks shared links reopen the full workspace through the current audience check',()=>{
  const app=read('../src/App.jsx');
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(app,/creatorClicksPostIdFromLocation/);
  assert.match(app,/useState\(\(\) => creatorClicksPostIdFromLocation\(\) \? 'creator_clicks' : null\)/);
  assert.match(app,/<CreatorClicksPanel user=\{user\}/);
  assert.match(panel,/getCreatorClicksPost/);
  assert.match(panel,/window\.location\.hash\.match/);
  assert.match(api,/if \(\$action === 'post'\)/);
  assert.match(api,/share_url/);
});

test('Creator Clicks comment editing and reporting are available in Web',()=>{
  assert.match(controls,/editCreatorClickComment/);
  assert.match(controls,/reportCreatorClickComment/);
});

test('Web publishing sends audience and four independent interaction policies to the backend',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/publishAudience/);
  assert.match(panel,/publishPolicies/);
  assert.match(client,/publishCreatorClick\(body, options = \{\}, settings = \{\}\)/);
  assert.match(api,/INSERT INTO creator_clicks_posts\(brand_id,creator_id,content_type,body,media_manifest,audience,reaction_policy,comment_policy,share_policy,save_policy/);
});


test('Web Following and Discover keep independent creator collections',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/followingCreators/);
  assert.match(panel,/discoverCreators/);
  assert.match(panel,/setDiscoverCreators\(items\)/);
  assert.match(panel,/followedCreators = useMemo\(\(\) => followingCreators/);
});

test('Web Discover uses offset pagination without stale search overwrites',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/discoverRequestRef\.current/);
  assert.match(panel,/offset: nextPage \* 100/);
  assert.match(panel,/loadMoreDiscoverCreators/);
  assert.match(panel,/Load more creators/);
});

test('Web Creator Clicks preserves in-workspace Back history from search and nested pages',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/tabHistoryRef\.current\.push\(tab\)/);
  assert.match(panel,/const goBack = \(\) =>/);
  assert.match(panel,/onFocus=\{\(\) => \{ if \(tab !== 'discover'\) navigate\('discover'\); \}\}/);
  assert.match(panel,/cc-workspace-back/);
});

test('Web Creator Clicks supports permission-checked one-level comment replies',()=>{
  const controls=read('../src/components/CreatorClicksPostControls.jsx');
  assert.match(controls,/createCreatorClickComment\(post\.id, draft\.trim\(\), replyingTo\?\.id \|\| null\)/);
  assert.match(controls,/Replying to/);
  assert.match(controls,/comment\.parent_comment_id/);
  assert.match(api,/parent_comment_id IS NULL AND deleted_at IS NULL/);
});


test('Web Creator Clicks does not expose public account identifiers in channel or community screens',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.doesNotMatch(panel,/profile\.cloudcomai_id|@\{profile\.user_id/);
  assert.doesNotMatch(community,/cloudcomai_id/);
  assert.doesNotMatch(controls,/cloudcomai_id/);
});

test('Web reaction controls consume the backend can_reaction permission field',()=>{
  assert.match(api,/can_'\.\$feature/);
  assert.match(controls,/post\.can_reaction !== false/);
  assert.doesNotMatch(controls,/post\.can_react !== false/);
});

test('Web creator avatars request supported creator media kind',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/kind="creator"/);
  assert.doesNotMatch(panel,/kind="profile"/);
  const mediaRoute=read('../../../backend/api/creator_clicks_profile_media.php');
  assert.match(mediaRoute,/\['creator','channel','background'\]/);
});

test('Web Following loads followed creators from a dedicated relationship query, not the first directory page',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/listCreatorClicksFollowingCreators\(\)/);
  assert.match(panel,/setFollowingCreators\(following\?\.data\?\.creators \|\| \[\]\)/);
  assert.match(client,/listCreatorClicksFollowingCreators\(options = \{\}\)/);
  assert.match(api,/action === 'following_creators'/);
  assert.match(api,/WHERE f\.brand_id=\? AND f\.follower_id=\?/);
  assert.match(panel,/followedCreators\.map\(creator =>/);
  assert.doesNotMatch(panel,/followedCreators\.slice\(0,18\)/);
});


test('Creator Clicks profile and follower-list privacy are enforced by backend policy',()=>{
  const privacyMigration=read('../../../backend/database/migrations/059_creator_clicks_profile_privacy.sql');
  const profileMedia=read('../../../backend/api/creator_clicks_profile_media.php');
  assert.match(privacyMigration,/profile_visibility ENUM\('public','private'\)/);
  assert.match(privacyMigration,/follower_list_visibility ENUM\('owner','followers','public'\)/);
  assert.match(api,/action === 'update_profile_privacy'/);
  assert.match(api,/profile_visibility.*private/);
  assert.match(api,/This follower list is private/);
  assert.match(profileMedia,/profile_visibility/);
  assert.match(profileMedia,/WHERE brand_id=\? AND follower_id=\? AND creator_id=\?/);
  assert.match(client,/updateCreatorClicksProfilePrivacy\(profileVisibility, followerListVisibility/);
});


test('Web Creator Clicks settings expose owner-controlled profile and follower-list privacy',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/Profile privacy/);
  assert.match(panel,/Private · approved followers only/);
  assert.match(panel,/Approved followers/);
  assert.match(panel,/Save privacy settings/);
  assert.match(panel,/saveProfilePrivacy/);
  assert.match(panel,/updateCreatorClicksProfilePrivacy\(profileVisibility, followerListVisibility\)/);
});

test('Creator Clicks web media uploads expose progress, bounded retry and cancellation without using chat upload APIs',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  const platform=read('../src/services/platform.js');
  assert.match(panel,/uploadCreatorClicksMediaWithProgress/);
  assert.match(panel,/onProgress: ratio => setUploadProgress/);
  assert.match(panel,/onCancelAvailable: setCancelCreatorUpload/);
  assert.match(panel,/Cancel upload/);
  assert.match(platform,/maxAttempts = 3/);
  assert.match(platform,/xhr\.upload\.onprogress/);
  assert.match(platform,/UPLOAD_NETWORK_ERROR/);
  assert.match(platform,/UPLOAD_CANCELLED/);
  assert.match(platform,/setTimeout\(resolve, 500 \* \(attempt \+ 1\)\)/);
  assert.doesNotMatch(platform,/UPLOAD_ATTACHMENT|ApiRoute\.UPLOAD_ATTACHMENT/);
});

test('Creator Clicks web videos can be opened in a dedicated full-screen viewer',()=>{
  const panel=read('../src/components/CreatorClicksPanel.jsx');
  assert.match(panel,/Open video fullscreen/);
  assert.match(panel,/Fullscreen video viewer/);
  assert.match(panel,/Close video viewer/);
  assert.match(panel,/autoPlay playsInline/);
});
