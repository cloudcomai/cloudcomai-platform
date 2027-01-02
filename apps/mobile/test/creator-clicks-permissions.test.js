import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
const screen=read('../src/components/CreatorClicksScreen.js');
const controls=read('../src/components/CreatorClicksSocialControls.js');
const client=read('../../../packages/api-client/src/cloudcomai-api.js');

test('Mobile Creator Clicks integrates independent audience and interaction controls',()=>{
  assert.match(screen,/CreatorClicksSocialControls/);
  assert.match(screen,/CreatorClicksCommunityManager/);
  assert.match(controls,/updateCreatorClickSettings/);
  assert.match(controls,/listCreatorClickComments/);
  assert.match(controls,/saveCreatorClick/);
  assert.match(controls,/shareCreatorClick/);
});

test('Mobile Creator Clicks exposes follower lists, approval requests and private Saved collection',()=>{
  assert.match(controls,/getCreatorClicksFollowers/);
  assert.match(controls,/getCreatorClicksFollowRequests/);
  assert.match(controls,/listSavedCreatorClicks/);
  assert.match(controls,/decideCreatorClicksFollowRequest/);
  assert.match(controls,/removeCreatorClicksFollower/);
});

test('Creator Clicks controls do not call Chat or Moments messaging APIs',()=>{
  assert.doesNotMatch(controls,/sendMessage|forwardMessage|ApiRoute\.MESSAGES|WebSocket/i);
  assert.match(client,/shareCreatorClick/);
});

test('Mobile Creator Clicks supports comment editing, deletion and reporting',()=>{
  assert.match(controls,/editCreatorClickComment/);
  assert.match(controls,/deleteCreatorClickComment/);
  assert.match(controls,/reportCreatorClickComment/);
});

test('Mobile Saved posts can reopen the selected post with current permissions',()=>{
  assert.match(screen,/getCreatorClicksPost/);
  assert.match(screen,/onOpenPost/);
});

test('Mobile publishing sends audience and independent interaction policies',()=>{
  assert.match(screen,/publishAudience/);
  assert.match(screen,/publishPolicies/);
  assert.match(client,/publishCreatorClick\(body, options = \{\}, settings = \{\}\)/);
});

test('Creator Clicks never exposes CloudComAI account IDs in mobile UI or public API source',()=>{
  const backend=read('../../../backend/api/creator_clicks.php');
  assert.doesNotMatch(screen,/cloudcomai_id|Creator ID unavailable|>ID:\s*\{/i);
  assert.doesNotMatch(controls,/cloudcomai_id/i);
  assert.doesNotMatch(backend,/cloudcomai_id/i);
});

test('Creator Clicks avatars fall back from channel media to creator media and show initials on failure',()=>{
  assert.match(screen,/imageKind === 'channel'/);
  assert.match(screen,/kind=' \+ imageKind/);
  assert.match(screen,/name=\{creator\.channel_name \|\| creator\.display_name\}/);
  assert.match(controls,/CreatorClicksMemberAvatar/);
  assert.match(screen,/imageKind === 'creator'/);
  assert.match(screen,/mediaUrl\('user'/);
  assert.match(controls,/mediaUrl\('user'/);
  assert.match(screen,/cache: 'reload'/);
  assert.match(controls,/cache:'reload'/);
});


test('Creator Clicks directory search does not search or rank by CloudComAI account ID',()=>{
  const backend=read('../../../backend/api/creator_clicks.php');
  assert.doesNotMatch(backend,/u\.user_id LIKE \?/);
  assert.doesNotMatch(backend,/ORDER BY CASE WHEN u\.user_id/);
});

test('Saved broadcasts can be loaded when the current user has no channel profile',()=>{
  assert.match(controls,/getCreatorClicksProfile\(Number\(userId\)\)\.catch\(\(\)=>null\)/);
  assert.match(controls,/savedOnly/);
});

test('Creator Clicks mobile images download through the authenticated file API before native rendering',()=>{
  const platform=read('../src/services/platform.js');
  assert.match(screen,/downloadCreatorClicksMedia\(postId, item\.filename/);
  assert.match(screen,/<Image source=\{\{ uri: localUri \}\}/);
  assert.doesNotMatch(screen,/<Image source=\{\{ uri, headers: token/);
  assert.match(platform,/File\.downloadFileAsync\([\s\S]*v1\/creator-clicks\/media[\s\S]*Authorization/);
  assert.match(platform,/cloudcomai-creator-clicks-media/);
});


test('Mobile Creator Clicks supports unlimited mixed media with 10 MB images, 250 MB aggregate and 60-second video duration',()=>{
  assert.match(screen,/mediaTypes: \['images', 'videos'\]/);
  assert.match(screen,/allowsMultipleSelection: true/);
  assert.match(screen,/totalBytes > 250 \* 1024 \* 1024/);
  assert.ok(screen.includes('maxBytes: isVideo ? 250 * 1024 * 1024 : 10 * 1024 * 1024'));
  assert.match(screen,/duration > 60/);
  assert.match(screen,/Unlimited images and videos/);
  assert.doesNotMatch(screen,/selectionLimit:/);
  assert.doesNotMatch(screen,/result\.assets\.length > [35]/);
});

test('Mobile channel cover and profile picture are editable, removable and authenticated',()=>{
  assert.match(screen,/chooseProfilePicture\('background'\)/);
  assert.match(screen,/chooseProfilePicture\('channel'\)/);
  assert.match(screen,/Change Cover Image/);
  assert.match(screen,/Change profile picture/);
  assert.match(screen,/Remove cover image/);
  assert.match(screen,/Remove profile picture/);
  assert.match(screen,/Open followers list/);
});

test('Mobile Creator Clicks exposes a Following list with profile navigation',()=>{
  assert.match(controls,/listCreatorClicksFollowingCreators/);
  assert.match(controls,/Following \(/);
  assert.match(controls,/onOpenCreator/);
});

test('Mobile Creator Clicks supports reaction removal and a one-second animated media reaction',()=>{
  const backend=read('../../../backend/api/creator_clicks.php');
  assert.match(backend,/if \(\$previousReaction === \$reaction\)/);
  assert.match(screen,/reactionBurst/);
  assert.match(screen,/Animated\.sequence/);
});

test('Creator Clicks mobile video player reports playback errors and supports a fresh authenticated retry',()=>{
  assert.match(screen,/player\.addListener\('statusChange'/);
  assert.match(screen,/status === 'error'/);
  assert.match(screen,/status === 'readyToPlay'/);
  assert.match(screen,/<CreatorClickVideo key=\{attempt\}/);
  assert.match(screen,/onError=\{handleVideoError\}/);
  assert.match(screen,/onReady=\{handleVideoReady\}/);
  assert.match(screen,/Authorization: 'Bearer ' \+ token/);
  assert.match(screen,/This video could not be loaded/);
});
