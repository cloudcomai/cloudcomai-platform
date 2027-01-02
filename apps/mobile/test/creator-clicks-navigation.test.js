import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const screen = fs.readFileSync(new URL('../src/components/CreatorClicksScreen.js', import.meta.url), 'utf8');
const api = fs.readFileSync(new URL('../../../backend/api/creator_clicks.php', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('../../../packages/api-client/src/cloudcomai-api.js', import.meta.url), 'utf8');
const controls = fs.readFileSync(new URL('../src/components/CreatorClicksSocialControls.js', import.meta.url), 'utf8');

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
  assert.match(screen, /Live broadcasting is coming soon/);
  assert.match(screen, /COMING SOON/);
  assert.doesNotMatch(screen, /getUserMedia|RTCPeerConnection|WebRTC|MediaStream/);
});

test('Channel creation and broadcast publishing live only in the My channel tab', () => {
  const feedStart = screen.indexOf("{tab === 'feed'");
  const discoverStart = screen.indexOf("{tab === 'discover'");
  const channelStart = screen.indexOf("{(tab === 'profile' || tab === 'broadcasts')");
  const footerStart = screen.indexOf('styles.footer');
  const feed = screen.slice(feedStart, discoverStart);
  const channel = screen.slice(channelStart, footerStart);
  assert.doesNotMatch(feed, /Create my channel|Publish a broadcast|>Publish</);
  assert.match(channel, /Create my channel/);
  assert.match(channel, /Create Broadcast/);
  assert.match(channel, /Publish Broadcast/);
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


test('Mobile Creator Clicks uses one accessible reaction picker with all seven supported reactions', () => {
  assert.match(controls, /Choose a reaction/);
  assert.match(controls, /Available reactions/);
  for (const reaction of ['👍','❤️','😂','🔥','👏','😮','😢']) assert.ok(controls.includes(reaction), 'Missing supported reaction ' + reaction);
  assert.match(controls, /Reaction saved:/);
});

test('Mobile Following feed supports cursor pagination and refreshes the current feed only', () => {
  assert.match(screen, /listCreatorClicksFeed\(\{ query: \{ before_id: feedCursor, limit: 20 \} \}\)/);
  assert.match(screen, /Load more Following posts/);
  assert.match(screen, /RefreshControl/);
});

test('Creator Clicks follower avatars and names open the selected profile on mobile', () => {
  assert.match(controls, /onOpenCreator/);
  assert.match(controls, /Open '\+\(item\.name/);
  assert.match(screen, /onOpenCreator=\{openProfile\}/);
  assert.match(screen, /pageHistoryRef\.current\.push/);
});

test('Creator Clicks Mobile channel history paginates and publishing is owner-only', () => {
  assert.match(screen, /profileHasMore/);
  assert.match(screen, /before_id: profileCursor, limit: 20/);
  assert.match(screen, /Load more broadcasts/);
  assert.match(screen, /Number\(profile\.user_id\)===Number\(user\?\.id\)/);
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


test('Premium Creator Clicks mobile shell uses a single hamburger navigation instead of duplicate tab bars', () => {
  assert.doesNotMatch(screen, /\['feed','Following'\],\['discover','Discover'\],\['profile','My Channel'\],\['live','Live'\]/);
  assert.match(screen, /accessibilityLabel="Open Creator Clicks menu"/);
  assert.match(screen, /label: 'Following'/);
  assert.match(screen, /label: 'Discover'/);
  assert.match(screen, /label: 'My Channel'/);
  assert.match(screen, /RefreshControl/);
  assert.match(screen, /styles\.storyRail/);
  assert.match(screen, /Following feed/);
  assert.match(screen, /Discover Creators/);
});

test('Creator channel has dedicated Edit Profile, Dashboard and Danger Zone screens', () => {
  assert.match(screen, /tab === 'edit'/);
  assert.match(screen, /tab === 'dashboard'/);
  assert.match(screen, /tab === 'settings'/);
  assert.match(screen, /Change Cover Image/);
  assert.match(screen, /Creator Dashboard/);
  assert.match(screen, /Danger Zone/);
  assert.match(screen, /Delete Channel/);
  assert.match(screen, /profileSection==='broadcasts'/);
  assert.match(screen, /profileSection==='media'/);
  assert.match(screen, /profileSection==='about'/);
});

test('Creator Dashboard never fabricates unavailable analytics', () => {
  assert.match(screen, /profile\.follower_count/);
  assert.match(screen, /profile\.post_count/);
  assert.match(screen, /analyticsData\?\.engagement_rate/);
  assert.match(screen, /Total views/);
  assert.match(screen, /Audience demographics and detailed audience insights are not available yet/);
});

test('Broadcast composer exposes text and mixed photo/video publishing', () => {
  assert.match(screen, /tab === 'composer'/);
  assert.match(screen, /Add photos & videos/);
  assert.match(screen, /mediaTypes: \['images', 'videos'\]/);
  assert.match(screen, /Draft saving and link attachments are not available yet/);
});


test('Creator Dashboard uses the authenticated analytics API and real date ranges', () => {
  assert.match(screen, /getCreatorClicksAnalytics\(range\)/);
  assert.match(screen, /\['7','30','90'\]/);
  assert.match(screen, /analyticsData\.total_views/);
  assert.match(screen, /analyticsData\.follower_growth/);
  assert.match(screen, /Audience demographics and detailed audience insights are not available yet/);
});


test('Following feed includes loading skeletons, pull-to-refresh and a working overflow action', () => {
  assert.match(screen, /initialLoading && !posts\.length/);
  assert.match(screen, /RefreshControl/);
  assert.match(screen, /openPostMenu\(post\)/);
  assert.match(screen, /platformApi\.reportCreatorClick\(post\.id, 'Spam'\)/);
  assert.match(screen, /Delete broadcast/);
});


test('Creator Clicks tab labels reserve vertical space and remain readable with Android font padding disabled', () => {
  assert.match(screen, /minHeight: 42/);
  assert.match(screen, /lineHeight: 19/);
  assert.match(screen, /includeFontPadding: false/);
  assert.match(screen, /allowFontScaling/);
  assert.match(screen, /flexShrink: 0/);
});

test('Creator Clicks waits for the stored session token before loading protected media', () => {
  assert.match(screen, /sessionManager\.getToken\(\)/);
  assert.match(screen, /if \(authReady\) load\(\)/);
  assert.match(screen, /if \(!token\) return <View/);
  assert.match(screen, /headers:\{Authorization:'Bearer '\+authToken\}/);
  assert.match(screen, /setImageKind\('channel'\); setFailed\(false\); \}, \[userId, token\]/);
});

test('Creator Clicks cover media is requested only with an authenticated session and can recover on load', () => {
  assert.match(screen, /profile\.background_path && authReady && authToken/);
  assert.match(screen, /onLoad=\{\(\)=>setBackgroundImageFailed\(false\)\}/);
  assert.match(screen, /setBackgroundImageFailed\(false\); \}, \[profile\?\.user_id, profile\?\.background_path, authToken\]/);
});

test('Creator Clicks broadcast image requests retain authenticated access and retry behavior', () => {
  assert.match(screen, /headers: token \? \{ Authorization: 'Bearer ' \+ token \} : \{\}/);
  assert.match(screen, /setAttempt\(value => value \+ 1\)/);
  assert.match(screen, /This image could not be loaded\. Check your connection or access permissions and try again\./);
});

test('Creator Clicks keeps a local page history and handles Android hardware Back one level at a time',()=>{
  assert.match(screen,/pageHistoryRef/);
  assert.match(screen,/const navigateTo = useCallback/);
  assert.match(screen,/const goBack = useCallback/);
  assert.match(screen,/BackHandler\.addEventListener\('hardwareBackPress'/);
  assert.match(screen,/accessibilityLabel="Back"/);
});


test('Saved broadcasts are reachable without owning a Creator Clicks channel and open a dedicated detail route',()=>{
  assert.match(screen,/tab === 'saved'/);
  assert.match(screen,/initialSection="saved" savedOnly/);
  assert.match(screen,/openSavedBroadcast/);
  assert.match(screen,/tab === 'broadcastDetails'/);
  assert.match(screen,/navigateTo\('broadcastDetails'\)/);
});

test('Publishing refreshes the channel and returns to the previous page instead of resetting navigation',()=>{
  const publishStart=screen.indexOf('const publish = async');
  const publishEnd=screen.indexOf('const follow = async',publishStart);
  const publishBody=screen.slice(publishStart,publishEnd);
  assert.match(publishBody,/getCreatorClicksProfile\(Number\(user\?\.id\)\)/);
  assert.match(publishBody,/goBack\(\)/);
  assert.doesNotMatch(publishBody,/switchRootTab\('profile'\)|openProfile\(Number\(user\?\.id\)\)/);
});


test('Following creator rail is isolated from Discover search results',()=>{
  assert.match(screen,/const \[followingCreators, setFollowingCreators\] = useState\(\[\]\)/);
  assert.match(screen,/const \[discoverCreators, setDiscoverCreators\] = useState\(\[\]\)/);
  assert.match(screen,/setDiscoverCreators\(items\)/);
  assert.match(screen,/\(followingCreators \|\| \[\]\)\.filter\(item => item\.is_following\)/);
});

test('Header search preserves nested Creator Clicks navigation history',()=>{
  assert.match(screen,/onPress=\{\(\) => \{ navigateTo\('discover'\); searchCreators\(discoverSearch\); \}\}/);
});

test('iOS edge swipe returns one Creator Clicks page while Android hardware Back remains supported',()=>{
  assert.match(screen,/PanResponder\.create/);
  assert.match(screen,/event\.nativeEvent\.pageX <= 28/);
  assert.match(screen,/gesture\.dx > 80/);
  assert.match(screen,/BackHandler\.addEventListener\('hardwareBackPress'/);
});


test('Discover creator directory uses paged results and keeps request ordering stable',()=>{
  assert.match(screen,/discoverPage/);
  assert.match(screen,/offset: nextPage \* 100/);
  assert.match(screen,/discoverRequestRef\.current/);
  assert.match(screen,/loadMoreDiscoverCreators/);
  assert.match(api,/p\.user_id DESC LIMIT 100 OFFSET/);
  assert.doesNotMatch(screen,/creators\.find\(/);
});


test('Creator Clicks comments support permission-checked one-level replies without Chat message APIs',()=>{
  assert.match(api,/parent_comment_id/);
  assert.match(api,/parent_comment_id IS NULL AND deleted_at IS NULL/);
  assert.match(api,/INSERT INTO creator_clicks_comments\(brand_id,post_id,parent_comment_id,author_id,body\)/);
  assert.match(client,/createCreatorClickComment\(postId, body, parentCommentId = null/);
  assert.match(controls,/Replying to/);
});


test('Creator Clicks Back restores the previous screen resource context, not only its tab name',()=>{
  assert.match(screen,/pageHistoryRef\.current\.push\(\{ tab: tabRef\.current, snapshot: navigationSnapshotRef\.current \}\)/);
  assert.match(screen,/setProfile\(snapshot\.profile\)/);
  assert.match(screen,/setPosts\(snapshot\.posts\)/);
  assert.match(screen,/setSelectedBroadcast\(snapshot\.selectedBroadcast\)/);
});


test('Creator Clicks mobile hamburger menu exposes verified destinations without duplicate navigation entries', () => {
  for (const label of ['Following', 'Discover', 'My Channel', 'Live', 'Followers & Requests', 'Saved Posts', 'Creator Studio & Analytics', 'Channel & Privacy Settings']) assert.ok(screen.includes("label: '" + label + "'"), 'Missing menu item: ' + label);
  assert.match(screen, /label: 'Live',[^}]*note: 'Coming Soon'/);
  assert.match(screen, /accessibilityLabel="Open Creator Clicks menu"/);
  assert.match(screen, /tab === 'followers'/);
  assert.doesNotMatch(screen, /Creator Clicks Messages|creator_clicks_messages/);
});


test('Creator Clicks uses the same horizontal media carousel in Discover and channel media views', () => {
  assert.match(screen, /discoverPosts\.map\(post =>[\s\S]*?<CreatorClickMediaCarousel items=\{post\.media \|\| \[\]\} postId=\{post\.id\} token=\{authToken\}\/\>/);
  assert.match(screen, /profileSection==='broadcasts'[\s\S]*?<CreatorClickMediaCarousel items=\{post\.media \|\| \[\]\} postId=\{post\.id\} token=\{authToken\}\/\>/);
});


test('Creator Clicks full-screen image viewer uses native pinch and pan gestures without zoom controls', () => {
  assert.match(screen, /PanResponder\.create/);
  assert.match(screen, /setViewerScale\(nextScale\)/);
  assert.match(screen, /setViewerOffset\(/);
  assert.match(screen, /accessibilityLabel="Close image viewer"/);
  assert.doesNotMatch(screen, /viewerZoom|viewerZoomTools|Zoom percentage/);
});


test('Creator Clicks private media cache is isolated by the authenticated account', () => {
  const mediaService = fs.readFileSync(new URL('../src/services/creatorClicksMedia.js', import.meta.url), 'utf8');
  assert.match(mediaService, /sessionManager\.getSession\(\)/);
  assert.match(mediaService, /session\?\.user\?\.id/);
  assert.match(mediaService, /cloudcomai-creator-clicks-media-' \+ accountId/);
});


test('Creator Clicks Mobile upload ceiling matches its isolated PHP limit', () => {
  const uploadConfig = fs.readFileSync(new URL('../../../backend/api/creator_clicks/.user.ini', import.meta.url), 'utf8');
  assert.match(screen, /maxBytes: isVideo \? 250 \* 1024 \* 1024 : 10 \* 1024 \* 1024/);
  assert.match(screen, /maxBatchBytes: 250 \* 1024 \* 1024/);
  assert.match(uploadConfig, /upload_max_filesize = 250M/);
  assert.match(uploadConfig, /post_max_size = 260M/);
});


test('Creator Clicks image downloads use authenticated API fetch and persist verified binary bytes', () => {
  const mediaService = fs.readFileSync(new URL('../src/services/creatorClicksMedia.js', import.meta.url), 'utf8');
  assert.match(mediaService, /Authorization: `Bearer \${token}`/);
  assert.match(mediaService, /Accept: 'image\/jpeg,image\/png,image\/webp'/);
  assert.match(mediaService, /await response\.arrayBuffer\(\)/);
  assert.match(mediaService, /file\.write\(bytes\)/);
  assert.match(mediaService, /response\.ok/);
  assert.match(mediaService, /responseError\(response, body\)/);
  assert.match(mediaService, /new AbortController\(\)/);
});

test('Creator Clicks image cache is only returned after image signature and byte-count verification', () => {
  const mediaService = fs.readFileSync(new URL('../src/services/creatorClicksMedia.js', import.meta.url), 'utf8');
  assert.match(mediaService, /isSupportedCreatorImage\(await file\.bytes\(\), mimeType\)/);
  assert.match(mediaService, /isSupportedCreatorImage\(bytes, mimeType\)/);
  assert.match(mediaService, /Number\(file\.size \|\| 0\) !== bytes\.byteLength/);
});


test('Creator Clicks three-line menu opens its own navigation drawer, not the CloudComAI main menu', () => {
  assert.match(screen, /accessibilityLabel="Open Creator Clicks menu"/);
  assert.match(screen, /visible=\{creatorMenuOpen\}/);
  assert.match(screen, /setCreatorMenuOpen\(true\)/);
  assert.match(screen, /onPress=\{\(\) => openCreatorMenuItem\(item\.id\)\}/);
  assert.doesNotMatch(app, /onOpenMenu=\{\(\) => openMenu\('menu'\)\}/);
});

test('Creator Clicks drawer exposes Following, Discover, My Channel, Followers, Saved Posts and Live Coming Soon', () => {
  for (const label of ['Following', 'Followers & Requests', 'Saved Posts', 'My Channel', 'Live', 'Coming Soon', 'Discover']) {
    assert.ok(screen.includes(label), 'Missing Creator Clicks navigation item: ' + label);
  }
  assert.match(screen, /switchRootTab\('feed'\)/);
  assert.match(screen, /openProfile\(Number\(user\?\.id\)\)/);
  assert.match(screen, /switchRootTab\('live'\)/);
  assert.match(screen, /switchRootTab\('discover'\)/);
  assert.match(screen, /setProfileSection\('broadcasts'\)/);
});

test('Creator Clicks drawer routes followers, saved posts, Creator Studio and settings to existing destinations', () => {
  assert.match(screen, /if \(item === 'followers'\)[\s\S]*?setCommunityInitialSection\('followers'\)/);
  assert.match(screen, /initialSection=\{communityInitialSection\}/);
  assert.match(screen, /if \(item === 'saved'\)[\s\S]*?switchRootTab\('saved'\)/);
  assert.match(screen, /if \(item === 'dashboard' \|\| item === 'settings'\)/);
  for (const label of ['Saved Posts', 'Creator Studio & Analytics', 'Channel & Privacy Settings']) assert.ok(screen.includes(label));
});

 
test('Mobile Creator Clicks settings expose owner-controlled profile and follower-list privacy', () => {
  assert.match(screen, /Profile privacy/);
  assert.match(screen, /Private · approved followers only/);
  assert.match(screen, /Approved followers/);
  assert.match(screen, /Save privacy settings/);
  assert.match(screen, /saveProfilePrivacy/);
  assert.match(screen, /updateCreatorClicksProfilePrivacy\(profileVisibility, followerListVisibility\)/);
});

test('Mobile Creator Clicks media publishing reports upload progress and supports cancelling the active upload', () => {
  assert.match(screen, /onProgress: ratio => setUploadProgress/);
  assert.match(screen, /onCancelAvailable: setCancelCreatorUpload/);
  assert.match(screen, /Uploading media ·/);
  assert.match(screen, /Cancel upload/);
  assert.match(screen, /cancelCreatorUpload\?\.\(\)/);
  assert.match(screen, /setUploadProgress\(null\)/);
  assert.match(screen, /uploadCreatorClicksMediaWithRetry/);
  assert.match(screen, /attempt < 3/);
  assert.match(screen, /status !== 408 && status !== 429 && status < 500/);
});

test('Creator Clicks mobile videos expose native full-screen playback controls', () => {
  assert.match(screen, /<VideoView player=\{player\}[\s\S]*?nativeControls allowsFullscreen/);
});

test('Mobile reaction controls respect the backend can_reaction permission field', () => {
  assert.match(controls, /post\.can_reaction!==false/);
  assert.match(controls, /post\.can_react!==false/);
});

test('Mobile Creator Clicks has a dedicated persisted notifications inbox', () => {
  assert.match(screen, /listCreatorClicksNotifications/);
  assert.match(screen, /markCreatorClicksNotificationsRead/);
  assert.match(screen, /tab === 'notifications'/);
  assert.match(screen, /Creator Clicks notifications/);
  assert.match(screen, /creatorNotificationUnread/);
  assert.match(screen, /note: creatorNotificationUnread \? String\(creatorNotificationUnread\)/);
});

test('Mobile Creator Clicks exposes authorized reaction details and visible counts', () => {
  assert.match(client, /listCreatorClickReactions/);
  assert.match(api, /action === 'reaction_details'/);
  assert.match(controls, /listCreatorClickReactions/);
  assert.match(controls, /People who reacted/);
  assert.match(controls, /reactionDetails\.counts/);
});
