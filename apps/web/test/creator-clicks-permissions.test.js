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
  assert.match(api,/p\.audience=[\"']public[\"']/);
  assert.match(api,/p\.audience IN \('public','followers'\)/);
  assert.match(api,/p\\.audience=[\"']followers[\"'] AND EXISTS/);
  assert.match(api,/p\.creator_id=\? OR p\.audience='public'/);
});

test('Creator Clicks reaction, view, comment, save and share actions authorize current post visibility',()=>{
  assert.match(api,/function cc_authorized_post/);
  assert.match(api,/cc_interaction_allowed\(\$post,'reaction'\)/);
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
