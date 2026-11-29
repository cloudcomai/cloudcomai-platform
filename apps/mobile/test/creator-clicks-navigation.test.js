import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const screen = fs.readFileSync(new URL('../src/components/CreatorClicksScreen.js', import.meta.url), 'utf8');

test('Creator Clicks is placed between Settings and Polls in the mobile Home quick actions', () => {
  const settings = app.indexOf('accessibilityLabel="Open settings"');
  const creator = app.indexOf('accessibilityLabel="Open Creator Clicks"');
  const polls = app.indexOf('accessibilityLabel="Create poll"');
  assert.ok(settings >= 0 && creator > settings && polls > creator);
});

test('Creator Clicks opens as an independent screen without changing chat routes', () => {
  assert.match(app, /<CreatorClicksScreen user=\{session\.user\}/);
  assert.match(app, /setCreatorClicksOpen\(true\)/);
  assert.match(screen, /platformApi\.listCreatorClicksFeed\(\)/);
});

test('Live Streaming is displayed as Coming Soon only', () => {
  assert.match(screen, /Live broadcasting is coming soon/);\n  assert.match(screen, /COMING SOON/);
  assert.doesNotMatch(screen, /getUserMedia|RTCPeerConnection|WebRTC|MediaStream/);
});

test('Channel creation and broadcast publishing live only in the My channel tab', () => {
  const feedStart = screen.indexOf("{tab === 'feed'");
  const discoverStart = screen.indexOf("{tab === 'discover'");
  const channelStart = screen.indexOf("{tab === 'profile'");
  const footerStart = screen.indexOf('styles.footer');
  const feed = screen.slice(feedStart, discoverStart);
  const channel = screen.slice(channelStart, footerStart);
  assert.doesNotMatch(feed, /Create my channel|Publish a broadcast|>Publish</);
  assert.match(channel, /Create my channel/);
  assert.match(channel, /Create Broadcast/);
  assert.match(channel, />Publish Broadcast</);
});


test('Creator Clicks Mobile supports direct channel navigation, seven reactions and channel creation CTA', () => {
  assert.match(screen, /onPress=\{\(\) => openProfile\(post\.creator_id\)\}/);
  assert.match(screen, /onPress=\{\(\) => openProfile\(creator\.user_id\)\}/);
  assert.match(screen, /const reactions = \['👍','❤️','😂','🔥','👏','😮','😢'\]/);
  assert.doesNotMatch(screen, /😍/);
  assert.match(screen, /Your channel is scheduled for permanent deletion/);
  assert.match(screen, /Restore my channel/);
  assert.match(screen, /Live broadcasting is coming soon/);
});


test('Creator Clicks Mobile channel history paginates and publishing is owner-only', () => {
  assert.match(screen, /profileHasMore/);
  assert.match(screen, /before_id: profileCursor, limit: 20/);
  assert.match(screen, /Load more posts/);
  assert.match(screen, /profile && Number\(profile\.user_id\) === Number\(user\?\.id\)/);
});


test('Mobile Discover cards keep profile, metadata and equal-width actions in separate rows', () => {
  const discoverStart = screen.indexOf("{tab === 'discover'");
  const postsStart = screen.indexOf("{discoverPosts.map", discoverStart);
  const discover = screen.slice(discoverStart, postsStart);
  assert.match(discover, /placeholder="Search creators\.\.\."/);
  assert.match(discover, /size=\{50\}/);
  assert.match(discover, /numberOfLines=\{1\}/);
  assert.match(discover, /flexDirection: 'column'/);
  assert.match(discover, /flex: 1, minWidth: 0, minHeight: 42/);
  assert.match(discover, /creator\.follower_count/);
  assert.match(discover, /onPress=\{\(\) => follow\(creator\)\}/);
  assert.match(discover, /onPress=\{\(\) => openProfile\(creator\.user_id\)\}/);
});
