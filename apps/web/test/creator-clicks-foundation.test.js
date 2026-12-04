import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const sidebar = read('../src/components/Sidebar.jsx');
const app = read('../src/App.jsx');
const panel = read('../src/components/CreatorClicksPanel.jsx');
const css = read('../src/components/CreatorClicksWorkspace.css');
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


test('Creator Clicks supports Cloud Light, Midnight Creator and Aurora themes with legacy preference compatibility', () => {
  assert.match(panel, /savedTheme === 'dark'.*return 'midnight'/s);
  assert.match(panel, /savedTheme === 'light'.*return 'cloud-light'/s);
  assert.match(panel, /\['cloud-light', 'midnight', 'aurora'\]/);
  assert.match(panel, /value="cloud-light">Cloud Light/);
  assert.match(panel, /value="midnight">Midnight Creator/);
  assert.match(panel, /value="aurora">Aurora/);
  assert.match(css, /\.cc-workspace\[data-theme="aurora"\]/);
  assert.match(css, /--cc-muted:#56637a/i);
  assert.match(css, /\.cc-theme-picker/);
});
