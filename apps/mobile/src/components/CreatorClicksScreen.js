<<<<<<< PR #271 — feature/combined-creator-clicks-navigation-safety
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Dimensions, Image, Modal, PanResponder, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { ApiRoute } from '@cloudcomai/api-client';
import { API_BASE_URL, mediaUrl, platformApi, sessionManager, uploadMobileFile } from '../services/platform';
import { downloadCreatorClicksMedia } from '../services/creatorClicksMedia';
import { resolveChatTheme } from '../services/chatTheme';
import { CreatorClicksSocialControls, CreatorClicksCommunityManager } from './CreatorClicksSocialControls';

const reactions = ['👍','❤️','😂','🔥','👏','😮','😢'];
const CREATOR_PRIMARY = '#0878ED';

function formatCreatorTimestamp(value) {
  if (!value) return '';
  const raw = String(value);
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) { const minutes = Math.floor(seconds / 60); return minutes === 1 ? '1 minute ago' : minutes + ' minutes ago'; }
  if (seconds < 86400) { const hours = Math.floor(seconds / 3600); return hours === 1 ? '1 hour ago' : hours + ' hours ago'; }
  if (seconds < 172800) return 'Yesterday';
  if (seconds < 604800) { const days = Math.floor(seconds / 86400); return days === 1 ? '1 day ago' : days + ' days ago'; }
  return date.toLocaleDateString();
}

function CreatorClickVideo({ uri, token, preview = false, attempt = 0, onError, onReady, isActive = true }) {
  const player = useVideoPlayer({ uri, headers: token ? { Authorization: 'Bearer ' + token } : {} }, instance => { instance.loop = false; });
  useEffect(() => { if (!isActive) { try { player.pause(); } catch {} } }, [player, isActive]);
  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'error') onError?.(error);
      else if (status === 'readyToPlay') onReady?.();
    });
    return () => subscription.remove();
  }, [player, attempt, onError, onReady]);
  return <VideoView player={player} style={{ width: preview ? 160 : '100%', height: preview ? 100 : 240, borderRadius: 10, marginVertical: 8 }} nativeControls contentFit="contain" />;
}

function CreatorClickMedia({ item, postId, token, isActive = true }) {
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(item.type !== 'video');
  const [attempt, setAttempt] = useState(0);
  const [localUri, setLocalUri] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerZoom, setViewerZoom] = useState(1);
  const uri = API_BASE_URL + '/v1/creator-clicks/media?post_id=' + Number(postId) + '&file=' + encodeURIComponent(item.filename);
  useEffect(() => {
    if (item.type === 'video' || !token) return undefined;
    let active = true;
    setFailed(false);
    setLoading(true);
    setLocalUri('');
    downloadCreatorClicksMedia(postId, item.filename, { refresh: attempt > 0 })
      .then(file => { if (active) setLocalUri(file.uri); })
      .catch(() => { if (active) { setLoading(false); setFailed(true); } });
    return () => { active = false; };
  }, [postId, item.filename, item.type, token, attempt]);
  if (!token) return <View accessibilityRole="alert" style={{ width: '100%', minHeight: 180, justifyContent: 'center', alignItems: 'center', padding: 16 }}><Text style={{ color: '#9a3412', textAlign: 'center' }}>Sign in again to view this broadcast image.</Text></View>;
  const handleVideoError = useCallback(() => { setLoading(false); setFailed(true); }, []);
  const handleVideoReady = useCallback(() => { setLoading(false); setFailed(false); }, []);
  if (item.type === 'video') return failed
    ? <View style={{ padding: 12, marginVertical: 8, backgroundColor: '#fff7ed', borderRadius: 10 }}><Text style={{ color: '#9a3412' }}>This video could not be loaded. Check your connection or access permissions and try again.</Text><Pressable onPress={() => { setFailed(false); setLoading(true); setAttempt(value => value + 1); }}><Text style={{ color: '#3157d5', fontWeight: '700', marginTop: 6 }}>Retry</Text></Pressable></View>
    : <View style={{ width: '100%', minHeight: 180, justifyContent: 'center' }}><CreatorClickVideo key={attempt} uri={uri} token={token} attempt={attempt} onError={handleVideoError} onReady={handleVideoReady} isActive={isActive} />{loading ? <ActivityIndicator color="#3157d5" style={{ position: 'absolute', alignSelf: 'center' }} /> : null}</View>;
  return failed
    ? <View style={{ padding: 12, marginVertical: 8, backgroundColor: '#fff7ed', borderRadius: 10 }}><Text style={{ color: '#9a3412' }}>This image could not be loaded. Check your connection or access permissions and try again.</Text><Pressable onPress={() => { setFailed(false); setAttempt(value => value + 1); }}><Text style={{ color: '#3157d5', fontWeight: '700', marginTop: 6 }}>Retry</Text></Pressable></View>
    : <View style={{ width: '100%', minHeight: 180, justifyContent: 'center', alignItems: 'center' }}>{localUri ? <Pressable onPress={()=>{setViewerZoom(1);setViewerOpen(true);}} accessibilityRole="button" accessibilityLabel="Open image fullscreen"><Image source={{ uri: localUri }} onLoad={() => setLoading(false)} onError={() => { setLoading(false); setFailed(true); }} resizeMode="contain" style={{ width: '100%', height: 260, borderRadius: 10, marginVertical: 8 }} /></Pressable> : null}{loading ? <ActivityIndicator color="#3157d5" style={{ position: 'absolute' }} /> : null}<Modal visible={viewerOpen} transparent animationType="fade" onRequestClose={()=>setViewerOpen(false)}><View style={{flex:1,backgroundColor:'#000',justifyContent:'center',alignItems:'center'}}><Pressable onPress={()=>setViewerOpen(false)} style={{position:'absolute',top:48,right:20,zIndex:3,padding:10}}><Text style={{color:'#fff',fontSize:30}}>×</Text></Pressable>{localUri ? <Pressable onPress={()=>setViewerZoom(value=>value>1?1:2)}><Image source={{uri:localUri}} resizeMode="contain" style={{width:'100%',height:'82%',transform:[{scale:viewerZoom}]}} /></Pressable> : null}<View style={{position:'absolute',bottom:32,flexDirection:'row',alignItems:'center',gap:22,backgroundColor:'rgba(35,35,35,0.9)',borderRadius:24,paddingHorizontal:18,paddingVertical:9}}><Pressable onPress={()=>setViewerZoom(value=>Math.max(1,value/1.5))}><Text style={{color:'#fff',fontSize:22}}>−</Text></Pressable><Text style={{color:'#fff',fontSize:12}}>{Math.round(viewerZoom*100)}%</Text><Pressable onPress={()=>setViewerZoom(value=>Math.min(4,value*1.5))}><Text style={{color:'#fff',fontSize:22}}>+</Text></Pressable><Pressable onPress={()=>setViewerZoom(1)}><Text style={{color:'#fff',fontWeight:'700'}}>Reset</Text></Pressable></View></View></Modal></View>;
}

function CreatorClickProfileAvatar({ userId, token, size = 42, name = 'Creator' }) {
  const [imageKind, setImageKind] = useState('channel');
  const [failed, setFailed] = useState(false);
  const uri = imageKind === 'user'
    ? mediaUrl('user', Number(userId))
    : API_BASE_URL + '/v1/creator-clicks/profile-media?kind=' + imageKind + '&user_id=' + Number(userId);
  useEffect(() => { setImageKind('channel'); setFailed(false); }, [userId, token]);
  const initials = Array.from(String(name || 'Creator').trim())[0]?.toUpperCase() || 'C';
  const fallback = <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#e8edf5', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#475569', fontWeight: '800' }}>{initials}</Text></View>;
  if (!token || !Number(userId)) return fallback;
  if (failed) return fallback;
  return <Image source={{ uri, headers: { Authorization: 'Bearer ' + token }, cache: 'reload' }} onError={() => {
    if (imageKind === 'channel') { setImageKind('creator'); setFailed(false); }
    else if (imageKind === 'creator') { setImageKind('user'); setFailed(false); }
    else setFailed(true);
  }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#e8edf5' }} />;
}


function CreatorClickMediaCarousel({ items = [], postId, token }) {
  const [index, setIndex] = useState(0);
  const scrollRef = useRef(null);
  const width = Math.max(260, Dimensions.get('window').width - 52);
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) return null;
  const current = Math.min(index, safeItems.length - 1);
  const goTo = next => { const target = Math.max(0, Math.min(safeItems.length - 1, next)); setIndex(target); scrollRef.current?.scrollTo({x:target*width,animated:true}); };
  return <View style={{width:'100%'}}>
    <ScrollView ref={scrollRef} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={event=>setIndex(Math.max(0,Math.min(safeItems.length-1,Math.round(event.nativeEvent.contentOffset.x/width))))}>
      {safeItems.map((item,i)=><View key={item.filename} style={{width,paddingHorizontal:2}}><CreatorClickMedia item={item} postId={postId} token={token} isActive={i===current}/></View>)}
    </ScrollView>
    {safeItems.length > 1 ? <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:18,marginVertical:6}}><Pressable accessibilityRole="button" accessibilityLabel="Previous media" disabled={current===0} onPress={()=>goTo(current-1)} style={{paddingHorizontal:12,paddingVertical:4,opacity:current===0?0.35:1}}><Text style={{fontSize:22,color:CREATOR_PRIMARY}}>‹</Text></Pressable><Text style={{fontSize:12,color:'#64748b'}}>{current+1} / {safeItems.length}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next media" disabled={current===safeItems.length-1} onPress={()=>goTo(current+1)} style={{paddingHorizontal:12,paddingVertical:4,opacity:current===safeItems.length-1?0.35:1}}><Text style={{fontSize:22,color:CREATOR_PRIMARY}}>›</Text></Pressable></View> : null}
    {safeItems.length > 1 ? <View style={{flexDirection:'row',justifyContent:'center',gap:5,marginBottom:6}}>{safeItems.map((item,i)=><Pressable key={item.filename} accessibilityRole="button" accessibilityLabel={`Show media ${i+1}`} onPress={()=>goTo(i)} style={{width:6,height:6,borderRadius:3,backgroundColor:i===current?CREATOR_PRIMARY:'#cbd5e1'}}/>)}</View> : null}
  </View>;
}

export default function CreatorClicksScreen({ user, themeSettings, onBack }) {
  const theme = resolveChatTheme(themeSettings);
  const [, setTimestampTick] = useState(0);
  useEffect(() => { const timer = setInterval(() => setTimestampTick(value => value + 1), 60000); return () => clearInterval(timer); }, []);
  const [tab, setTabState] = useState('feed');
  const [creatorMenuOpen, setCreatorMenuOpen] = useState(false);
  const tabRef = useRef('feed');
  const pageHistoryRef = useRef([]);
  const navigationSnapshotRef = useRef(null);
  const goBackRef = useRef(null);
  const edgeSwipeStartRef = useRef(false);
  const setTab = useCallback(next => { tabRef.current = next; setTabState(next); }, []);
  const navigateTo = useCallback(next => {
    if (tabRef.current !== next) pageHistoryRef.current.push({ tab: tabRef.current, snapshot: navigationSnapshotRef.current });
    setTab(next);
  }, [setTab]);
  const switchRootTab = useCallback(next => {
    pageHistoryRef.current = [];
    setTab(next);
  }, [setTab]);
  const goBack = useCallback(() => {
    const previous = pageHistoryRef.current.pop();
    if (previous?.tab) {
      const snapshot = previous.snapshot;
      if (snapshot) {
        setProfile(snapshot.profile);
        setPosts(snapshot.posts);
        setProfileCursor(snapshot.profileCursor);
        setProfileHasMore(snapshot.profileHasMore);
        setRecovery(snapshot.recovery);
        setSelectedBroadcast(snapshot.selectedBroadcast);
        setProfileSection(snapshot.profileSection);
        setAnalyticsData(snapshot.analyticsData);
        setDashboardRange(snapshot.dashboardRange);
      }
      setTab(previous.tab);
      return;
    }
    onBack?.();
  }, [onBack, setTab]);
  goBackRef.current = goBack;
  const iosBackPanResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponderCapture: event => {
      edgeSwipeStartRef.current = Platform.OS === 'ios' && event.nativeEvent.pageX <= 28;
      return false;
    },
    onMoveShouldSetPanResponderCapture: (_event, gesture) => edgeSwipeStartRef.current && gesture.dx > 55 && Math.abs(gesture.dy) < 36,
    onPanResponderRelease: (_event, gesture) => {
      if (edgeSwipeStartRef.current && gesture.dx > 80) goBackRef.current?.();
      edgeSwipeStartRef.current = false;
    },
    onPanResponderTerminate: () => { edgeSwipeStartRef.current = false; },
  })).current;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [goBack]);
  const [posts, setPosts] = useState([]);
  const [profileCursor, setProfileCursor] = useState(0);
  const [profileHasMore, setProfileHasMore] = useState(false);
  const [followingCreators, setFollowingCreators] = useState([]);
  const [discoverCreators, setDiscoverCreators] = useState([]);
  const [discoverPosts, setDiscoverPosts] = useState([]);
  const [selectedBroadcast, setSelectedBroadcast] = useState(null);
  const [profile, setProfile] = useState(null);
  const [blockedCreators, setBlockedCreators] = useState([]);
  const [recovery, setRecovery] = useState(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverSearchBusy, setDiscoverSearchBusy] = useState(false);
  const [discoverPage, setDiscoverPage] = useState(0);
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const discoverRequestRef = useRef(0);
  const [body, setBody] = useState('');
  const [editingPost, setEditingPost] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const channelNameInputRef = useRef(null);
  const [channelBio, setChannelBio] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [publishAudience, setPublishAudience] = useState('public');
  const [publishPolicies, setPublishPolicies] = useState({ reaction_policy: 'everyone', comment_policy: 'everyone', share_policy: 'everyone', save_policy: 'everyone' });
  const [assets, setAssets] = useState([]);
  const [authToken, setAuthToken] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [pendingProfileMedia, setPendingProfileMedia] = useState({});
  const [profileMediaErrors, setProfileMediaErrors] = useState({});
  const [backgroundImageFailed, setBackgroundImageFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardRange, setDashboardRange] = useState('30');
  const [profileSection, setProfileSection] = useState('broadcasts');
  const [discoverCategory, setDiscoverCategory] = useState('All');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  navigationSnapshotRef.current = { profile, posts, profileCursor, profileHasMore, recovery, selectedBroadcast, profileSection, analyticsData, dashboardRange };

  const load = useCallback(async () => {
    setError('');
    try {
      const [feed, directory, discover, own] = await Promise.all([
        platformApi.listCreatorClicksFeed(),
        platformApi.listCreatorDirectory(),
        platformApi.listCreatorClicksDiscoverFeed(),
        platformApi.getCreatorClicksProfile(Number(user?.id)),
      ]);
      const visiblePosts = [...(feed?.data?.posts || []), ...(discover?.data?.posts || [])];
      visiblePosts.forEach(post => { if (Number(post.creator_id) !== Number(user?.id)) platformApi.viewCreatorClick(post.id).catch(() => {}); });
      setPosts(feed?.data?.posts || []);
      setFollowingCreators(directory?.data?.creators || []);
      setDiscoverCreators(directory?.data?.creators || []);
      setDiscoverPosts(discover?.data?.posts || []);
      setProfile(own?.data?.profile || null);
      setRecovery(own?.data?.recovery || null);
    } catch (e) {
      try {
        const [feed, directory, discover] = await Promise.all([platformApi.listCreatorClicksFeed(), platformApi.listCreatorDirectory(), platformApi.listCreatorClicksDiscoverFeed()]);
        setPosts(feed?.data?.posts || []);
        setFollowingCreators(directory?.data?.creators || []);
        setDiscoverCreators(directory?.data?.creators || []);
        setDiscoverPosts(discover?.data?.posts || []);
      } catch (inner) { setError(inner?.message || e?.message || 'Unable to load Creator Clicks.'); }
    } finally { setInitialLoading(false); }
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    sessionManager.getToken()
      .then(value => { if (active) setAuthToken(value || ''); })
      .catch(() => {})
      .finally(() => { if (active) setAuthReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (authReady) load(); }, [authReady, load]);
  useEffect(() => { setBackgroundImageFailed(false); }, [profile?.user_id, profile?.background_path, authToken]);

  const chooseProfilePicture = async kind => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: kind === 'channel', quality: 0.82 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (Number(asset.fileSize || asset.size || 0) > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');
      setPendingProfileMedia(current => ({ ...current, [kind]: asset }));
      setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
      setError('');
    } catch (e) { setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to select this image.' })); }
  };

  const cancelProfilePicture = kind => {
    setPendingProfileMedia(current => {
      const next = { ...current };
      delete next[kind];
      return next;
    });
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
  };

  const saveProfilePicture = async kind => {
    const asset = pendingProfileMedia[kind];
    if (!asset || busy) return;
    setBusy(true);
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
    try {
      const uploaded = await uploadMobileFile(ApiRoute.CREATOR_CLICKS_PROFILE_UPLOAD, { ...asset, size: asset.fileSize || asset.size }, {
        fieldName: 'file',
        fallbackName: kind === 'background' ? 'creator-channel-background.jpg' : 'creator-channel-profile.jpg',
        fallbackMime: 'image/jpeg',
        maxBytes: 5 * 1024 * 1024,
        multipartPartMode: 'expo-file',
        parameters: { kind },
      });
      cancelProfilePicture(kind);
      const field = kind === 'channel' ? 'channel_avatar_path' : 'background_path';
      if (uploaded?.data?.filename) setProfile(current => current ? { ...current, [field]: uploaded.data.filename } : current);
      try {
        const result = await platformApi.getCreatorClicksProfile(Number(user?.id));
        setProfile(result?.data?.profile || null);
      } catch { /* Upload succeeded; keep the saved field until the next refresh. */ }
      setBackgroundImageFailed(false);
    } catch (e) {
      cancelProfilePicture(kind);
      setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to save this image. Your previous image is unchanged.' }));
    } finally { setBusy(false); }
  };

  const removeProfilePicture = kind => {
    if (busy || Number(profile?.user_id) !== Number(user?.id)) return;
    Alert.alert(kind === 'background' ? 'Remove background picture?' : 'Remove profile picture?', 'Only this channel image will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        setBusy(true);
        setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
        try {
          await platformApi.removeCreatorClicksProfilePicture(Number(user.id), kind);
          const field = kind === 'channel' ? 'channel_avatar_path' : 'background_path';
          setProfile(current => current ? { ...current, [field]: null } : current);
          try {
            const result = await platformApi.getCreatorClicksProfile(Number(user.id));
            setProfile(result?.data?.profile || null);
          } catch { /* Removal succeeded; local state already shows the empty slot. */ }
          if (kind === 'background') setBackgroundImageFailed(false);
        } catch (e) {
          setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to remove this image.' }));
        } finally { setBusy(false); }
      } },
    ]);
  };

  const pickMedia = async nextType => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: nextType === 'image' ? ['images'] : ['videos'],
        allowsMultipleSelection: true,
        selectionLimit: nextType === 'image' ? 5 : 3,
        allowsEditing: false,
        quality: 0.82,
      });
      if (result.canceled || !result.assets?.length) return;
      if (nextType === 'image') {
        if (result.assets.length > 5) throw new Error('Choose no more than 5 images per post.');
        if (result.assets.some(item => Number(item.fileSize || item.size || 0) > 10 * 1024 * 1024)) throw new Error('Each image must be 10 MB or smaller.');
      } else {
        if (result.assets.length > 3) throw new Error('Choose no more than 3 videos per post.');
        for (const asset of result.assets) {
          const duration = Number(asset.duration || 0) / 1000;
          if (!Number.isFinite(duration) || duration <= 0) throw new Error('The selected video duration could not be verified. Please choose another video.');
          if (duration > 60) throw new Error('Each video must be 60 seconds or shorter.');
        }
      }
      setMediaType(nextType);
      setAssets(result.assets);
    } catch (e) { setError(e.message || 'Unable to select media.'); }
  };

  const createProfile = async () => {
    setBusy(true); setError('');
    try {
      const result = await platformApi.saveCreatorClicksProfile({ display_name: user?.name || 'Creator', channel_name: channelName.trim() || user?.name || 'Creator', bio: channelBio.trim(), category: 'Creator' });
      setProfile(result?.data?.profile || null);
      await load();
    } catch (e) { setError(e.message || 'Unable to create your creator profile.'); }
    finally { setBusy(false); }
  };

  const publish = async () => {
    if ((mediaType === 'text' && !body.trim()) || busy) return;
    setBusy(true); setError('');
    try {
      if (mediaType === 'text') {
        await platformApi.publishCreatorClick(body.trim(), {}, { audience: publishAudience, ...publishPolicies });
      } else {
        if (!assets.length) throw new Error('Choose media before publishing.');
        const uploaded = [];
        for (const asset of assets) {
          const isVideo = mediaType === 'video';
          const response = await uploadMobileFile(ApiRoute.CREATOR_CLICKS_MEDIA_UPLOAD, { ...asset, size: asset.fileSize || asset.size }, {
            fieldName: 'file',
            fallbackName: isVideo ? 'creator-video.mp4' : 'creator-image.jpg',
            fallbackMime: isVideo ? 'video/mp4' : 'image/jpeg',
            maxBytes: isVideo ? 100 * 1024 * 1024 : 10 * 1024 * 1024,
            multipartPartMode: 'expo-file',
          });
          const item = response?.data || {};
          if (!item.filename || !item.type) throw new Error('The media upload did not return a valid file.');
          uploaded.push(item);
        }
        await platformApi.publishCreatorClickMedia({ content_type: mediaType, body: body.trim(), media: uploaded, audience: publishAudience, ...publishPolicies });
      }
      setBody('');
      setAssets([]);
      setMediaType('text');
      await load();
      const refreshedChannel = await platformApi.getCreatorClicksProfile(Number(user?.id));
      setProfile(refreshedChannel?.data?.profile || null);
      setRecovery(refreshedChannel?.data?.recovery || null);
      setPosts(refreshedChannel?.data?.posts || []);
      setProfileCursor((refreshedChannel?.data?.posts || []).length ? Number(refreshedChannel.data.posts[refreshedChannel.data.posts.length - 1].id) : 0);
      setProfileHasMore((refreshedChannel?.data?.posts || []).length >= 20);
      goBack();
    } catch (e) { setError(e.message || 'Unable to publish this broadcast.'); }
    finally { setBusy(false); }
  };

  const loadBlockedCreators = useCallback(async () => {
    try { const result = await platformApi.listBlockedCreatorClicksUsers(); setBlockedCreators(result?.data?.creators || []); }
    catch (e) { setError(e.message || 'Unable to load blocked creators.'); }
  }, []);

  const blockCreator = creatorId => {
    const id = Number(creatorId);
    if (!id || id === Number(user?.id)) return;
    Alert.alert('Block creator?', 'This person will no longer be able to view your Creator Clicks channel, broadcasts or channel media. Your follow relationship will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.blockCreatorClicksUser(id);
          setPosts(items => items.filter(item => Number(item.creator_id) !== id));
          setDiscoverPosts(items => items.filter(item => Number(item.creator_id) !== id));
          setFollowingCreators(items => items.filter(item => Number(item.user_id) !== id));
          setDiscoverCreators(items => items.filter(item => Number(item.user_id) !== id));
          if (Number(profile?.user_id) === id) { setProfile(null); setTab('feed'); setPosts([]); }
          await loadBlockedCreators();
          await load();
        } catch (e) { setError(e.message || 'Unable to block this creator.'); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const unblockCreator = async creator => {
    const id = Number(creator?.user_id || creator);
    setBusy(true); setError('');
    try { await platformApi.unblockCreatorClicksUser(id); await loadBlockedCreators(); await load(); }
    catch (e) { setError(e.message || 'Unable to unblock this creator.'); }
    finally { setBusy(false); }
  };

  useEffect(() => { if (tab === 'settings') loadBlockedCreators(); }, [tab, loadBlockedCreators]);

  const follow = async creator => {
    setBusy(true); setError('');
    try {
      let status='not_following';
      if (creator.is_following) { await platformApi.unfollowCreator(creator.user_id); }
      else if (creator.follow_request_pending) { await platformApi.cancelCreatorClicksFollowRequest(creator.user_id); }
      else { const result=await platformApi.followCreator(creator.user_id); status=result?.data?.status || 'approved'; }
      setProfile(current=>current && Number(current.user_id)===Number(creator.user_id)?{...current,is_following:status==='approved',follow_request_pending:status==='pending'}:current);
      await load();
      if (tab === 'profile') await openProfile(creator.user_id);
      if (discoverSearch.trim()) await searchCreators(discoverSearch);
    } catch (e) { setError(e.message || 'Unable to update your follow.'); }
    finally { setBusy(false); }
  };

  const react = async (post, reaction) => {
    try {
      await platformApi.reactToCreatorClick(post.id, reaction);
      const updateReaction = items => items.map(item => Number(item.id) === Number(post.id)
        ? { ...item, my_reaction: reaction, reaction_count: Number(item.reaction_count || 0) + (post.my_reaction ? 0 : 1) }
        : item);
      setPosts(updateReaction);
      setDiscoverPosts(updateReaction);
    } catch (e) { setError(e.message || 'Unable to save reaction.'); }
  };

  const openSavedBroadcast = async postId => {
    try {
      const result = await platformApi.getCreatorClicksPost(postId);
      const post = result?.data?.post;
      if (!post) throw new Error('This saved broadcast is no longer available.');
      setSelectedBroadcast(post);
      navigateTo('broadcastDetails');
    } catch (e) { setError(e.message || 'This saved broadcast is no longer available.'); }
  };

  const openProfile = async creatorId => {
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(creatorId);
      setProfile(result?.data?.profile || null);
      setRecovery(Number(creatorId) === Number(user?.id) ? (result?.data?.recovery || null) : null);
      const channelPosts = result?.data?.posts || [];
      setPosts(channelPosts);
      setProfileCursor(channelPosts.length ? Number(channelPosts[channelPosts.length - 1].id) : 0);
      setProfileHasMore(channelPosts.length >= 20);
      navigateTo('profile');
    } catch (e) { setError(e.message || 'Unable to open creator profile.'); }
    finally { setBusy(false); }
  };

  const loadMoreProfilePosts = async () => {
    if (!profileHasMore || busy || !profile?.user_id) return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(Number(profile.user_id), { query: { before_id: profileCursor, limit: 20 } });
      const nextPosts = result?.data?.posts || [];
      setPosts(current => [...current, ...nextPosts]);
      setProfileCursor(nextPosts.length ? Number(nextPosts[nextPosts.length - 1].id) : profileCursor);
      setProfileHasMore(nextPosts.length >= 20);
    } catch (e) { setError(e.message || 'Unable to load more channel posts.'); }
    finally { setBusy(false); }
  };

  const deletePost = post => {
    if (Number(post.creator_id) !== Number(user?.id)) return;
    Alert.alert('Delete post?', 'Only this selected post will be deleted. Your channel and other posts will remain.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Post', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.deleteCreatorClick(post.id);
          setPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
          const refreshed = await platformApi.getCreatorClicksProfile(Number(user.id));
          setProfile(refreshed?.data?.profile || null);
          setPosts(refreshed?.data?.posts || []);
        } catch (e) { setError(e.message || 'Unable to delete this post.'); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const startEditPost = post => { if (Number(post.creator_id) !== Number(user?.id)) return; setEditingPost(post); setEditBody(post.body || ''); };
  const saveEditedPost = async () => {
    if (!editingPost || busy) return;
    setBusy(true); setError('');
    try {
      await platformApi.updateCreatorClickPost(editingPost.id, { body: editBody.trim(), content_type: editingPost.content_type || 'text', media: editingPost.media || [], audience: editingPost.audience || 'public', reaction_policy: editingPost.reaction_policy || 'everyone', comment_policy: editingPost.comment_policy || 'everyone', share_policy: editingPost.share_policy || 'everyone', save_policy: editingPost.save_policy || 'everyone' });
      setEditingPost(null); await load();
      if (Number(profile?.user_id) === Number(user?.id)) await openProfile(Number(user.id));
    } catch (e) { setError(e.message || 'Unable to edit this broadcast.'); }
    finally { setBusy(false); }
  };

  const openPostMenu = post => {
    const owner = Number(post.creator_id) === Number(user?.id);
    Alert.alert('Broadcast options', owner ? 'Manage this broadcast.' : 'Report this broadcast if it violates the community rules.', [
      { text: 'Cancel', style: 'cancel' },
      ...(owner ? [{ text: 'Edit broadcast', onPress: () => startEditPost(post) }, { text: 'Delete broadcast', style: 'destructive', onPress: () => deletePost(post) }] : [
        { text: 'Report as spam', onPress: async () => {
          try { await platformApi.reportCreatorClick(post.id, 'Spam'); setError('Broadcast reported.'); }
          catch (e) { setError(e.message || 'Unable to report this broadcast.'); }
        } },
      ]),
    ]);
  };

  const deleteChannel = () => {
    if (Number(profile?.user_id) !== Number(user?.id)) return;
    const channelName = profile?.channel_name || profile?.display_name || 'your channel';
    Alert.alert('Delete Creator Clicks channel?', 'Your channel will be hidden immediately. You can restore it within 30 days. After 30 days, its posts and followers will be permanently deleted. Your CloudComAI account, Chats, contacts and Moments will remain unchanged.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Channel', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          const deleted = await platformApi.deleteCreatorClicksChannel();
          setRecovery({ status: 'recoverable', expires_at: deleted?.data?.expires_at, days_remaining: 30 });
          setProfile(null);
          setPosts([]);
          setProfileCursor(0);
          setProfileHasMore(false);
          await load();
          goBack();
        } catch (e) { setError(e.message || 'Unable to delete your Creator Clicks channel.'); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const restoreChannel = async () => {
    if (busy || recovery?.status !== 'recoverable') return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.restoreCreatorClicksChannel();
      setProfile(result?.data?.profile || null);
      setRecovery(null);
      await load();
      switchRootTab('profile');
    } catch (e) { setError(e.message || 'Unable to restore your Creator Clicks channel.'); }
    finally { setBusy(false); }
  };

  const loadAnalytics = async days => {
    const range = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
    setDashboardRange(String(range));
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const result = await platformApi.getCreatorClicksAnalytics(range);
      setAnalyticsData(result?.data || null);
    } catch (e) {
      setAnalyticsError(e.message || 'Creator analytics are temporarily unavailable.');
    } finally { setAnalyticsLoading(false); }
  };

  const saveChannelProfile = async () => {
    if (busy || !profile || Number(profile.user_id) !== Number(user?.id)) return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.saveCreatorClicksProfile({ display_name: profile.display_name || user?.name || 'Creator', channel_name: channelName.trim() || profile.channel_name || profile.display_name, bio: channelBio.trim(), category: profile.category || 'Creator' });
      setProfile(result?.data?.profile || profile);
      await load();
      goBack();
    } catch (e) { setError(e.message || 'Unable to save channel profile.'); }
    finally { setBusy(false); }
  };

  const searchCreators = async value => {
    setDiscoverSearch(value);
    const requestId = ++discoverRequestRef.current;
    setDiscoverPage(0);
    setDiscoverHasMore(false);
    setDiscoverSearchBusy(true);
    try {
      const result = await platformApi.listCreatorDirectory(value.trim(), { query: { offset: 0 } });
      if (requestId !== discoverRequestRef.current) return;
      const items = result?.data?.creators || [];
      setDiscoverCreators(items);
      setDiscoverHasMore(items.length === 100);
      setError('');
    } catch (e) { if (requestId === discoverRequestRef.current) setError(e.message || 'Unable to search creators.'); }
    finally { if (requestId === discoverRequestRef.current) setDiscoverSearchBusy(false); }
  };

  const loadMoreDiscoverCreators = async () => {
    if (discoverSearchBusy || !discoverHasMore) return;
    const nextPage = discoverPage + 1;
    const requestId = ++discoverRequestRef.current;
    setDiscoverSearchBusy(true);
    try {
      const result = await platformApi.listCreatorDirectory(discoverSearch.trim(), { query: { offset: nextPage * 100 } });
      if (requestId !== discoverRequestRef.current) return;
      const items = result?.data?.creators || [];
      setDiscoverCreators(current => [...current, ...items]);
      setDiscoverPage(nextPage);
      setDiscoverHasMore(items.length === 100);
    } catch (e) { if (requestId === discoverRequestRef.current) setError(e.message || 'Unable to load more creators.'); }
    finally { if (requestId === discoverRequestRef.current) setDiscoverSearchBusy(false); }
  };

  const refresh = async () => { setRefreshing(true); try { await load(); } finally { setRefreshing(false); } };

  const openCreatorMenuItem = async value => {
    setCreatorMenuOpen(false);
    if (value === 'home') { switchRootTab('feed'); await load(); return; }
    if (value === 'followers') { switchRootTab('followers'); return; }
    if (value === 'broadcasts') { switchRootTab('profile'); setProfileSection('broadcasts'); await openProfile(Number(user?.id)); setTab('broadcasts'); return; }
    if (value === 'channels') { switchRootTab('profile'); await openProfile(Number(user?.id)); return; }
    if (value === 'live') { switchRootTab('live'); return; }
    if (value === 'users') { switchRootTab('discover'); await searchCreators(''); }
  };
  const card = [styles.card, { backgroundColor: theme.colors.surface || theme.colors.panel || theme.colors.background, borderColor: theme.colors.border }];
  const textColor = theme.colors.text;
  const mutedColor = theme.colors.secondary || '#64748b';
  const discoverCategories = ['All', ...new Set((discoverCreators || []).map(item => String(item.category || '').trim()).filter(Boolean))];
  const filteredCreators = discoverCategory === 'All' ? discoverCreators : discoverCreators.filter(item => String(item.category || '') === discoverCategory);

  return (
    <SafeAreaView {...(Platform.OS === 'ios' ? iosBackPanResponder.panHandlers : {})} style={[styles.page, { backgroundColor: theme.colors.background }]} edges={['top','bottom','left','right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Back" style={styles.headerIcon}><Text style={[styles.back, { color: CREATOR_PRIMARY }]}>‹</Text></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.heading, { color: textColor }]}>Creator Clicks</Text>
          <Text style={{ color: mutedColor, fontSize: 11, marginTop: 1 }}>Create. Connect. Broadcast.</Text>
        </View>
        <Pressable onPress={() => { navigateTo('discover'); searchCreators(discoverSearch); }} accessibilityRole="button" accessibilityLabel="Search creators" style={styles.headerIcon}><Text style={{ color: CREATOR_PRIMARY, fontSize: 20 }}>⌕</Text></Pressable>
        <Pressable onPress={() => setCreatorMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Open Creator Clicks menu" accessibilityHint="Opens Home, Followers, Broadcasts, My Channels, Live Streaming and Users" style={styles.headerIcon}><Text style={{ color: CREATOR_PRIMARY, fontSize: 20, fontWeight: '900' }}>☰</Text></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {[['feed','Following'],['discover','Discover'],['profile','My Channel'],['live','Live']].map(([value,label]) => <Pressable key={value} onPress={() => { switchRootTab(value); if (value === 'feed') load(); if (value === 'discover') searchCreators(discoverSearch); if (value === 'profile') openProfile(Number(user?.id)); }} style={[styles.tab, { borderRadius: 999, borderColor: tab === value ? CREATOR_PRIMARY : theme.colors.border, backgroundColor: tab === value ? CREATOR_PRIMARY : (theme.colors.panel || 'transparent') }]}><Text allowFontScaling style={styles.tabLabel}>{label}</Text></Pressable>)}
      </ScrollView>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {busy ? <ActivityIndicator color={CREATOR_PRIMARY} style={{ marginVertical: 10 }} /> : null}
      {tab === 'feed' ? <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={CREATOR_PRIMARY} colors={[CREATOR_PRIMARY]} />} contentContainerStyle={styles.content}>
        {initialLoading && !posts.length ? <View style={{gap:12,marginBottom:16}}>{[1,2,3].map(item=><View key={item} style={[card,{padding:16}]}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={{width:44,height:44,borderRadius:22,backgroundColor:theme.colors.panel}}/><View style={{flex:1,gap:7}}><View style={{height:12,width:'55%',borderRadius:6,backgroundColor:theme.colors.panel}}/><View style={{height:9,width:'32%',borderRadius:5,backgroundColor:theme.colors.panel}}/></View></View><View style={{height:14,marginTop:18,width:'90%',borderRadius:6,backgroundColor:theme.colors.panel}}/><View style={{height:120,marginTop:12,borderRadius:12,backgroundColor:theme.colors.panel}}/></View>)}</View> : null}\n        <View style={styles.sectionHeading}><Text style={[styles.sectionTitle,{color:textColor}]}>Following</Text><Text style={{color:mutedColor,fontSize:12}}>Creators you follow</Text></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRail}>
          {(followingCreators || []).filter(item => item.is_following).map(creator => <Pressable key={creator.user_id} onPress={() => openProfile(creator.user_id)} style={styles.storyItem}><View style={[styles.storyRing,{borderColor:CREATOR_PRIMARY}]}><CreatorClickProfileAvatar userId={creator.user_id} token={authToken} size={54} name={creator.channel_name || creator.display_name}/></View><Text numberOfLines={1} style={{color:textColor,fontSize:11,marginTop:5,maxWidth:68,textAlign:'center'}}>{creator.channel_name || creator.display_name || 'Creator'}</Text></Pressable>)}
          {!(followingCreators || []).some(item => item.is_following) ? <Pressable onPress={() => {switchRootTab('discover');searchCreators('');}} style={[styles.storyItem,styles.addStory]}><View style={[styles.storyRing,{borderColor:theme.colors.border,backgroundColor:theme.colors.panel}]}><Text style={{fontSize:24,color:CREATOR_PRIMARY}}>＋</Text></View><Text style={{color:mutedColor,fontSize:11,marginTop:5}}>Find creators</Text></Pressable> : null}
        </ScrollView>
        <View style={{flexDirection:'row',justifyContent:'flex-end',marginTop:10}}><Pressable onPress={()=>navigateTo('saved')} style={[styles.secondaryAction,{borderColor:theme.colors.border}]}><Text style={{color:textColor,fontWeight:'700'}}>Saved broadcasts</Text></Pressable></View>
        <View style={[styles.sectionHeading,{marginTop:18}]}><Text style={[styles.sectionTitle,{color:textColor}]}>Latest broadcasts</Text><Text style={{color:mutedColor,fontSize:12}}>{posts.length} updates</Text></View>
        {posts.map(post => <View key={post.id} style={[card,styles.broadcastCard]}>
          <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
            <Pressable onPress={() => openProfile(post.creator_id)}><CreatorClickProfileAvatar userId={post.creator_id} token={authToken} size={44} name={post.display_name || post.name}/></Pressable>
            <Pressable onPress={() => openProfile(post.creator_id)} style={{flex:1,minWidth:0}}>
              <Text numberOfLines={1} style={[styles.cardTitle,{color:textColor}]}>{post.display_name || post.name || 'Creator'}</Text>
              <Text style={{color:mutedColor,fontSize:11,marginTop:2}}>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</Text>
            </Pressable>
            <Pressable onPress={()=>openPostMenu(post)} accessibilityRole="button" accessibilityLabel="Broadcast options" hitSlop={8}><Text style={{color:mutedColor,fontSize:20}}>•••</Text></Pressable>
          </View>
          {post.body ? <Text style={[styles.postBody,{color:textColor}]}>{post.body}</Text> : null}
          <CreatorClickMediaCarousel items={post.media || []} postId={post.id} token={authToken}/>

          <CreatorClicksSocialControls post={post} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={react} onPostUpdated={updated=>{setPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));setDiscoverPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));}} />
        </View>)}
        {!posts.length ? <View style={[card,styles.emptyState]}>
          <Text style={{fontSize:34,marginBottom:8}}>✦</Text>
          <Text style={[styles.sectionTitle,{color:textColor,textAlign:'center'}]}>Your feed starts here</Text>
          <Text style={{color:mutedColor,textAlign:'center',lineHeight:20,marginTop:6}}>Follow creators to see their latest broadcasts in one place.</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8,marginTop:14}}>
            {(followingCreators || []).filter(item => !item.is_following).slice(0,3).map(creator => <View key={creator.user_id} style={[styles.suggestedCreator,{borderColor:theme.colors.border,backgroundColor:theme.colors.panel}]}>
              <CreatorClickProfileAvatar userId={creator.user_id} token={authToken} size={34} name={creator.display_name}/>
              <Text numberOfLines={1} style={{color:textColor,fontWeight:'700',fontSize:12,marginTop:5,maxWidth:88}}>{creator.display_name || 'Creator'}</Text>
              <Pressable onPress={() => follow(creator)} style={{marginTop:5,backgroundColor:CREATOR_PRIMARY,borderRadius:8,paddingHorizontal:10,paddingVertical:5}}><Text style={{color:'#fff',fontSize:11,fontWeight:'700'}}>{creator.is_following?'Following':creator.follow_request_pending?'Requested · Cancel':'Follow'}</Text></Pressable>
            </View>)}
          </View>
          <Pressable onPress={() => {switchRootTab('discover');searchCreators('');}} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:16,paddingHorizontal:24}]}><Text style={styles.primaryText}>Discover Creators</Text></Pressable>
        </View> : null}
      </ScrollView> : null}
      {tab === 'followers' ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}><View style={styles.subHeader}><Text style={[styles.cardTitle,{color:textColor}]}>Followers</Text><View style={{width:34}}/></View><CreatorClicksCommunityManager userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} initialSection="followers" onCommunityChanged={count=>setProfile(current=>current?{...current,follower_count:count}:current)} /></ScrollView> : null}
      {tab === 'saved' ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Saved broadcasts</Text><View style={{width:34}}/></View>
        <CreatorClicksCommunityManager userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} initialSection="saved" savedOnly onOpenPost={openSavedBroadcast}/>
      </ScrollView> : null}
      {tab === 'broadcastDetails' && selectedBroadcast ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Broadcast</Text><View style={{width:34}}/></View>
        <View style={[card,styles.broadcastCard]}>
          <View style={{flexDirection:'row',alignItems:'center',gap:10}}><CreatorClickProfileAvatar userId={selectedBroadcast.creator_id} token={authToken} size={42} name={selectedBroadcast.display_name || selectedBroadcast.name}/><View style={{flex:1}}><Text style={[styles.cardTitle,{color:textColor}]}>{selectedBroadcast.display_name || selectedBroadcast.name || 'Creator'}</Text><Text style={{color:mutedColor,fontSize:11}}>{formatCreatorTimestamp(selectedBroadcast.created_at) + (selectedBroadcast.is_edited ? ' · Edited' : '')}</Text></View></View>
          {selectedBroadcast.body ? <Text style={[styles.postBody,{color:textColor}]}>{selectedBroadcast.body}</Text> : null}
          <CreatorClickMediaCarousel items={selectedBroadcast.media || []} postId={selectedBroadcast.id} token={authToken}/>
          <CreatorClicksSocialControls post={selectedBroadcast} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={(post,reaction)=>{react(post,reaction);setSelectedBroadcast(current=>current&&Number(current.id)===Number(post.id)?{...current,my_reaction:reaction}:current);}} onPostUpdated={updated=>setSelectedBroadcast(updated)}/>
        </View>
      </ScrollView> : null}
      {tab === 'live' ? <ScrollView contentContainerStyle={[styles.content,{flexGrow:1,justifyContent:'center'}]}>
        <View style={[card,styles.emptyState]}>
          <Text style={{fontSize:42,marginBottom:12}}>◉</Text>
          <Text style={[styles.sectionTitle,{color:textColor,textAlign:'center'}]}>Live broadcasting is coming soon</Text>
          <Text style={{color:mutedColor,textAlign:'center',lineHeight:21,marginTop:8}}>We’re preparing live experiences for Creator Clicks. Live streaming is not available yet.</Text>
          <View style={[styles.livePill,{backgroundColor:theme.colors.panel,borderColor:theme.colors.border}]}><Text style={{color:mutedColor,fontWeight:'700',fontSize:12}}>COMING SOON</Text></View>
        </View>
      </ScrollView> : null}
      {tab === 'discover' ? <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={CREATOR_PRIMARY}/>} contentContainerStyle={[styles.content, { paddingTop: 8, paddingHorizontal: 12 }]}><View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 12, minHeight: 46, marginBottom: 12, backgroundColor: theme.colors.panel }}><Text style={{ color: mutedColor, fontSize: 19, marginRight: 8 }}>⌕</Text><TextInput value={discoverSearch} onChangeText={searchCreators} placeholder="Search creators..." placeholderTextColor={mutedColor} returnKeyType="search" accessibilityLabel="Search creators" style={{ flex: 1, minWidth: 0, paddingVertical: 10, color: textColor }} /></View><Text style={[styles.sectionTitle,{color:textColor,marginBottom:8}]}>Explore creators</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingBottom:10}}>{discoverCategories.map(category=><Pressable key={category} onPress={()=>setDiscoverCategory(category)} style={[styles.rangeButton,{flexGrow:0,paddingHorizontal:14,backgroundColor:discoverCategory===category?CREATOR_PRIMARY:theme.colors.panel,borderColor:theme.colors.border}]}><Text style={{color:discoverCategory===category?'#fff':textColor,fontWeight:'700'}}>{category}</Text></Pressable>)}</ScrollView><Text style={{color:mutedColor,fontSize:12,marginBottom:8}}>Featured and suggested channels</Text>{discoverSearchBusy ? <Text style={{ color: mutedColor, paddingVertical: 8 }}>Searching creators…</Text> : null}{filteredCreators.map(creator => <View key={creator.user_id} style={[card, { width: '100%', alignSelf: 'stretch', flexDirection: 'column', alignItems: 'stretch', padding: 14, marginBottom: 10, borderRadius: 14, borderColor: theme.colors.border, backgroundColor: theme.colors.panel }]}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}><Pressable onPress={() => openProfile(creator.user_id)} accessibilityLabel={`Open ${creator.display_name || 'creator'} profile`} style={{ flexShrink: 0 }}><CreatorClickProfileAvatar userId={creator.user_id} token={authToken} size={50} name={creator.channel_name || creator.display_name}/></Pressable><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} ellipsizeMode="tail" style={[styles.cardTitle, { color: textColor, flexShrink: 1 }]}>{creator.display_name || 'Creator'}</Text><Text numberOfLines={1} ellipsizeMode="tail" style={{ color: mutedColor, fontSize: 13, marginTop: 4 }}>{creator.channel_name || creator.bio || creator.category || 'Creator'} · {creator.follower_count ?? 0} followers</Text></View></View><View style={{ flexDirection: 'row', gap: 8, marginTop: 12, width: '100%' }}><Pressable onPress={() => follow(creator)} disabled={busy || Number(creator.user_id) === Number(user?.id)} style={{ flex: 1, minWidth: 0, minHeight: 42, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: CREATOR_PRIMARY, opacity: busy || Number(creator.user_id) === Number(user?.id) ? 0.55 : 1 }}><Text numberOfLines={1} style={{ color: '#fff', fontWeight: '700' }}>{creator.is_following ? 'Unfollow' : creator.follow_request_pending ? 'Requested · Cancel' : 'Follow'}</Text></Pressable><Pressable onPress={() => openProfile(creator.user_id)} style={{ flex: 1, minWidth: 0, minHeight: 42, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: CREATOR_PRIMARY, backgroundColor: 'transparent' }}><Text numberOfLines={1} style={{ color: CREATOR_PRIMARY, fontWeight: '700' }}>View channel</Text></Pressable></View></View>)}{!filteredCreators.length ? <Text style={{ color: mutedColor, padding: 12 }}>{discoverSearch.trim() ? 'No matching creator channels found.' : 'No creator channels in this category yet.'}</Text> : null}
        {discoverHasMore ? <Pressable disabled={discoverSearchBusy} onPress={loadMoreDiscoverCreators} style={[styles.secondaryAction,{borderColor:theme.colors.border,marginBottom:12}]}><Text style={{color:textColor,fontWeight:'700'}}>{discoverSearchBusy?'Loading…':'Load more creators'}</Text></Pressable> : null}
        <Text style={[styles.sectionTitle,{color:textColor,marginTop:14,marginBottom:10}]}>Trending broadcasts</Text>{discoverPosts.map(post => <View key={post.id} style={card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={() => openProfile(post.creator_id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}><CreatorClickProfileAvatar userId={post.creator_id} token={authToken} size={40} name={post.display_name || post.name}/><Text style={[styles.cardTitle, { color: textColor }]}>{post.display_name || post.name || 'Creator'}</Text></Pressable>
            <Pressable disabled={busy} onPress={() => follow(discoverCreators.find(item=>Number(item.user_id)===Number(post.creator_id)) || { user_id: post.creator_id, is_following: false })} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>{discoverCreators.find(item=>Number(item.user_id)===Number(post.creator_id))?.is_following?'Following':discoverCreators.find(item=>Number(item.user_id)===Number(post.creator_id))?.follow_request_pending?'Requested · Cancel':'Follow'}</Text></Pressable>
          </View>
          <Text style={[styles.postBody, { color: textColor }]}>{post.body}</Text>
          {(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} token={authToken} />)}

          <CreatorClicksSocialControls post={post} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={react} onPostUpdated={updated=>setDiscoverPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item))} />
        </View>)}
      </ScrollView> : null}
      {(tab === 'profile' || tab === 'broadcasts') ? <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={CREATOR_PRIMARY}/>} contentContainerStyle={styles.content}>
        {profile ? <>
          <View style={[card,{padding:0,overflow:'hidden',borderRadius:18}]}>
            <View style={{height:156,backgroundColor:theme.colors.panel,justifyContent:'flex-end'}}>
              {profile.background_path && authReady && authToken && !backgroundImageFailed ? <Image source={{uri:API_BASE_URL+'/v1/creator-clicks/profile-media?kind=background&user_id='+Number(profile.user_id),headers:{Authorization:'Bearer '+authToken}}} onLoad={()=>setBackgroundImageFailed(false)} onError={()=>setBackgroundImageFailed(true)} resizeMode="cover" style={{position:'absolute',width:'100%',height:156}}/> : <View style={{position:'absolute',width:'100%',height:156,backgroundColor:theme.colors.panel}}/>}
              <View style={{alignSelf:'flex-end',margin:12,backgroundColor:'rgba(16,33,61,0.72)',paddingHorizontal:10,paddingVertical:6,borderRadius:9}}><Text style={{color:'#fff',fontSize:11,fontWeight:'700'}}>CREATOR CHANNEL</Text></View>
            </View>
            <View style={{padding:16}}>
              <View style={{flexDirection:'row',alignItems:'flex-end',marginTop:-48,marginBottom:12}}>
                <View style={{padding:3,borderRadius:42,backgroundColor:theme.colors.surface || theme.colors.background,borderWidth:1,borderColor:theme.colors.border}}><CreatorClickProfileAvatar key={profile.channel_avatar_path || 'channel-avatar'} userId={profile.user_id} token={authToken} size={76} name={profile.channel_name || profile.display_name}/></View>
                <View style={{flex:1,alignItems:'flex-end',paddingBottom:5}}>
                  {Number(profile.user_id)===Number(user?.id) ? <Pressable onPress={()=>{setChannelName(profile.channel_name || '');setChannelBio(profile.bio || '');navigateTo('edit');}} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,paddingHorizontal:16}]}><Text style={styles.primaryText}>Edit Profile</Text></Pressable> : <View style={{flexDirection:'row',gap:8}}><Pressable disabled={busy} onPress={()=>follow({user_id:profile.user_id,is_following:profile.is_following,follow_request_pending:profile.follow_request_pending})} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,paddingHorizontal:16}]}><Text style={styles.primaryText}>{profile.is_following?'Following':profile.follow_request_pending?'Requested · Cancel':'Follow'}</Text></Pressable><Pressable disabled={busy} onPress={()=>blockCreator(profile.user_id)} style={[styles.secondaryAction,{borderColor:'#dc2626',paddingHorizontal:14}]}><Text style={{color:'#dc2626',fontWeight:'800'}}>Block</Text></Pressable></View>}
                </View>
              </View>
              <Text style={[styles.channelName,{color:textColor}]}>{profile.channel_name || profile.display_name}</Text>
              <Text style={{color:mutedColor,fontSize:12,marginTop:3}}>{profile.category || 'Creator'}{profile.badge ? ' · '+profile.badge+' creator' : ''}</Text>
              <Text style={{color:textColor,lineHeight:21,marginTop:10}}>{profile.bio || 'This creator has not added a channel description yet.'}</Text>
              <View style={styles.statsRow}>
                <View style={[styles.statTile,{backgroundColor:theme.colors.panel}]}><Text style={[styles.statValue,{color:textColor}]}>{profile.follower_count ?? 0}</Text><Text style={{color:mutedColor,fontSize:11}}>Followers</Text></View>
                <View style={[styles.statTile,{backgroundColor:theme.colors.panel}]}><Text style={[styles.statValue,{color:textColor}]}>{profile.post_count ?? 0}</Text><Text style={{color:mutedColor,fontSize:11}}>Broadcasts</Text></View>
                <View style={[styles.statTile,{backgroundColor:theme.colors.panel}]}><Text style={[styles.statValue,{color:textColor}]}>{analyticsData ? analyticsData.total_views : '—'}</Text><Text style={{color:mutedColor,fontSize:11}}>Total views</Text></View>
              </View>
              {Number(profile.user_id)===Number(user?.id) ? <View style={{flexDirection:'row',gap:8,marginTop:14}}>
                <Pressable onPress={()=>navigateTo('composer')} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,flex:1}]}><Text style={styles.primaryText}>＋ Create Broadcast</Text></Pressable>
                <Pressable onPress={()=>navigateTo('settings')} style={[styles.secondaryAction,{borderColor:theme.colors.border}]}><Text style={{color:textColor,fontWeight:'700'}}>Settings</Text></Pressable>
              </View> : null}
            </View>
          </View>
          {Number(profile.user_id)===Number(user?.id) ? <CreatorClicksCommunityManager userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onOpenPost={openSavedBroadcast} onCommunityChanged={count=>setProfile(current=>current?{...current,follower_count:count}:current)} /> : null}
          {Number(profile.user_id)===Number(user?.id) ? <Pressable onPress={()=>{navigateTo('dashboard');loadAnalytics(30);}} style={[card,styles.dashboardCard]}>
            <View style={{flex:1}}><Text style={[styles.cardTitle,{color:textColor}]}>Creator Dashboard</Text><Text style={{color:mutedColor,fontSize:12,marginTop:4}}>Channel performance and audience insights</Text></View><Text style={{color:CREATOR_PRIMARY,fontSize:22}}>›</Text>
          </Pressable> : null}
          <View style={styles.profileTabs}>
            {['broadcasts','media','about'].map(value=><Pressable key={value} onPress={()=>setProfileSection(value)} style={[styles.profileTab,{borderBottomColor:profileSection===value?CREATOR_PRIMARY:'transparent'}]}><Text style={{color:profileSection===value?CREATOR_PRIMARY:mutedColor,fontWeight:'700',textTransform:'capitalize'}}>{value}</Text></Pressable>)}
          </View>
          {profileSection==='about' ? <View style={[card,{marginTop:12}]}><Text style={[styles.cardTitle,{color:textColor}]}>About this channel</Text><Text style={{color:mutedColor,marginTop:8,lineHeight:21}}>{profile.bio || 'No channel description has been added.'}</Text><Text style={{color:mutedColor,fontSize:12,marginTop:12}}>Category · {profile.category || 'Creator'}</Text></View> : null}
          {(profileSection==='broadcasts' ? posts : posts.filter(post=>(post.media || []).length>0)).map(post=><View key={post.id} style={[card,styles.broadcastCard]}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:mutedColor,fontSize:11}}>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</Text>{Number(post.creator_id)===Number(user?.id)?<Pressable disabled={busy} onPress={()=>deletePost(post)}><Text style={{color:'#dc2626',fontWeight:'700'}}>Delete</Text></Pressable>:null}</View>
            {post.body ? <Text style={[styles.postBody,{color:textColor}]}>{post.body}</Text>:null}
            {(post.media || []).map(item=><CreatorClickMedia key={item.filename} item={item} postId={post.id} token={authToken}/>)}

            <CreatorClicksSocialControls post={post} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={react} onPostUpdated={updated=>setPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item))} />
          </View>)}
          {profileSection!=='about' && !(profileSection==='media'?posts.some(post=>(post.media || []).length>0):posts.length>0) ? <Text style={{color:mutedColor,textAlign:'center',padding:22}}>No {profileSection==='media'?'media':'broadcasts'} published yet.</Text>:null}
          {profileHasMore && profileSection!=='about' ? <Pressable disabled={busy} onPress={loadMoreProfilePosts} style={[styles.secondaryAction,{borderColor:theme.colors.border,alignItems:'center',marginBottom:12}]}><Text style={{color:textColor,fontWeight:'700'}}>Load more broadcasts</Text></Pressable>:null}
          {profile.channel_recovery_incomplete ? <Text style={{color:'#9a3412',marginBottom:8}}>This is a legacy channel. Some older posts, followers or media may have been removed before recovery was introduced.</Text>:null}
        </> : (recovery?.status==='recoverable' ? <View style={[card,{backgroundColor:theme.colors.panel}]}><Text style={[styles.cardTitle,{color:textColor}]}>Your channel is scheduled for permanent deletion</Text><Text style={{color:mutedColor,marginVertical:10}}>You have {recovery.days_remaining ?? 0} days remaining to restore your channel.</Text><Pressable disabled={busy} onPress={restoreChannel} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY}]}><Text style={styles.primaryText}>Restore my channel</Text></Pressable></View> : <View style={card}><Text style={[styles.cardTitle,{color:textColor}]}>Start your creator journey</Text><Text style={{color:mutedColor,marginTop:6}}>Create a channel to publish broadcasts and grow your audience.</Text><TextInput value={channelName} onChangeText={setChannelName} maxLength={100} placeholder="Choose your channel name" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border}]}/><TextInput value={channelBio} onChangeText={setChannelBio} maxLength={300} multiline placeholder="Describe your channel (up to 300 characters)" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border}]}/><Pressable disabled={busy} onPress={createProfile} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:10}]}><Text style={styles.primaryText}>Create my channel</Text></Pressable></View>)}
      </ScrollView> : null}
      {tab === 'edit' && profile ? <ScrollView contentContainerStyle={styles.content}>
        <View style={[card,{padding:18}]}>
          <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Edit Profile</Text><View style={{width:34}}/></View>
          <Text style={{color:mutedColor,fontSize:12,marginBottom:6}}>Channel cover image</Text>
          <View style={{height:130,borderRadius:14,overflow:'hidden',backgroundColor:theme.colors.panel,justifyContent:'center',alignItems:'center'}}>
            {pendingProfileMedia.background ? <Image source={{uri:pendingProfileMedia.background.uri}} style={{width:'100%',height:'100%'}} resizeMode="cover"/> : profile.background_path && authReady && authToken && !backgroundImageFailed ? <Image source={{uri:API_BASE_URL+'/v1/creator-clicks/profile-media?kind=background&user_id='+Number(profile.user_id),headers:{Authorization:'Bearer '+authToken}}} onLoad={()=>setBackgroundImageFailed(false)} onError={()=>setBackgroundImageFailed(true)} style={{width:'100%',height:'100%'}} resizeMode="cover"/> : <Text style={{color:mutedColor}}>No cover image selected</Text>}<Pressable onPress={()=>chooseProfilePicture('background')} style={{position:'absolute',right:10,bottom:10,backgroundColor:'rgba(16,33,61,0.82)',borderRadius:10,paddingHorizontal:10,paddingVertical:7}}><Text style={{color:'#fff',fontWeight:'700'}}>📷 Change cover</Text></Pressable>
          </View>
          <Pressable onPress={()=>chooseProfilePicture('background')} style={[styles.secondaryAction,{borderColor:theme.colors.border,marginTop:8}]}><Text style={{color:textColor,fontWeight:'700'}}>Change Cover Image</Text></Pressable>{profile.background_path && !pendingProfileMedia.background ? <Pressable onPress={()=>removeProfilePicture('background')} style={{marginTop:8}}><Text style={{color:'#dc2626',fontWeight:'700'}}>Remove cover image</Text></Pressable>:null}
          {pendingProfileMedia.background ? <View style={{flexDirection:'row',gap:8,marginTop:8}}><Pressable onPress={()=>cancelProfilePicture('background')} style={[styles.secondaryAction,{borderColor:theme.colors.border,flex:1}]}><Text style={{color:textColor}}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={()=>saveProfilePicture('background')} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,flex:1}]}><Text style={styles.primaryText}>Save Cover</Text></Pressable></View>:null}
          <View style={{flexDirection:'row',alignItems:'center',gap:12,marginTop:18}}>
            <CreatorClickProfileAvatar userId={profile.user_id} token={authToken} size={68} name={profile.channel_name || profile.display_name}/>
            <View style={{flex:1}}><Text style={{color:textColor,fontWeight:'700'}}>Channel profile picture</Text><Pressable onPress={()=>chooseProfilePicture('channel')}><Text style={{color:CREATOR_PRIMARY,marginTop:5,fontWeight:'700'}}>Change profile picture</Text></Pressable>{profile.channel_avatar_path && !pendingProfileMedia.channel ? <Pressable onPress={()=>removeProfilePicture('channel')} style={{marginTop:5}}><Text style={{color:'#dc2626',fontWeight:'700'}}>Remove profile picture</Text></Pressable>:null}</View>
          </View>
          {pendingProfileMedia.channel ? <View style={{flexDirection:'row',gap:8,marginTop:8}}><Pressable onPress={()=>cancelProfilePicture('channel')} style={[styles.secondaryAction,{borderColor:theme.colors.border,flex:1}]}><Text style={{color:textColor}}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={()=>saveProfilePicture('channel')} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,flex:1}]}><Text style={styles.primaryText}>Save Picture</Text></Pressable></View>:null}
          <Text style={{color:textColor,fontWeight:'700',marginTop:20}}>Channel name</Text><TextInput value={channelName} onChangeText={setChannelName} maxLength={100} placeholder={profile.channel_name || 'Channel name'} placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border,minHeight:48}]}/>
          <Text style={{color:textColor,fontWeight:'700'}}>Description</Text><TextInput value={channelBio} onChangeText={setChannelBio} maxLength={300} multiline placeholder="Describe your channel" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border}]}/>
          <Text style={{color:mutedColor,textAlign:'right',fontSize:11}}>{Array.from(channelBio).length}/300</Text>
          <Pressable disabled={busy} onPress={saveChannelProfile} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:14}]}><Text style={styles.primaryText}>Save Changes</Text></Pressable>
        </View>
      </ScrollView> : null}
      {tab === 'dashboard' && profile ? <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>loadAnalytics(dashboardRange)} tintColor={CREATOR_PRIMARY}/>} contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Creator Dashboard</Text><View style={{width:34}}/></View>
        <View style={styles.rangeRow}>{['7','30','90'].map(value=><Pressable key={value} disabled={analyticsLoading} onPress={()=>loadAnalytics(value)} style={[styles.rangeButton,{backgroundColor:dashboardRange===value?CREATOR_PRIMARY:theme.colors.panel,borderColor:theme.colors.border,opacity:analyticsLoading?0.6:1}]}><Text style={{color:dashboardRange===value?'#fff':textColor,fontWeight:'700'}}>{value} days</Text></Pressable>)}</View>
        {analyticsError ? <Text style={styles.error}>{analyticsError}</Text> : null}
        {analyticsLoading ? <ActivityIndicator color={CREATOR_PRIMARY} style={{marginVertical:14}}/> : null}
        <View style={styles.dashboardGrid}>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>Total followers</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData?.total_followers ?? profile.follower_count ?? 0}</Text></View>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>Total views</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData ? analyticsData.total_views : '—'}</Text></View>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>Engagement rate</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData?.engagement_rate == null ? '—' : analyticsData.engagement_rate+'%'}</Text></View>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>New followers · {dashboardRange}d</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData ? analyticsData.follower_growth : '—'}</Text></View>
        </View>
        {analyticsData ? <View style={[card,{padding:16}]}><Text style={[styles.cardTitle,{color:textColor}]}>Performance · last {dashboardRange} days</Text><Text style={{color:mutedColor,marginTop:8}}>{analyticsData.period_views} views · {analyticsData.period_reactions} reactions</Text></View> : null}
        <View style={[card,{padding:16}]}><Text style={[styles.cardTitle,{color:textColor}]}>Recent broadcast performance</Text>
          {analyticsData?.recent_broadcasts?.length ? analyticsData.recent_broadcasts.map(item=><View key={item.id} style={{paddingVertical:10,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:theme.colors.border}}><Text numberOfLines={2} style={{color:textColor,fontWeight:'700'}}>{item.body || (item.content_type==='video'?'Video broadcast':'Image broadcast')}</Text><Text style={{color:mutedColor,fontSize:12,marginTop:4}}>{item.view_count} views · {item.reaction_count} reactions</Text></View>) : <Text style={{color:mutedColor,marginTop:8}}>{analyticsData ? 'No broadcasts in this period.' : 'Performance data will appear when analytics are loaded.'}</Text>}
        </View>
        <View style={[card,{padding:16}]}><Text style={[styles.cardTitle,{color:textColor}]}>Audience insights</Text><Text style={{color:mutedColor,lineHeight:20,marginTop:8}}>Audience demographics and detailed audience insights are not available yet. No audience characteristics are inferred or displayed.</Text></View>
      </ScrollView> : null}
      {tab === 'settings' && profile ? <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Channel Settings</Text><View style={{width:34}}/></View>
        <View style={card}><Text style={[styles.cardTitle,{color:textColor}]}>Channel preferences</Text><Text style={{color:mutedColor,marginTop:6}}>Manage your Creator Clicks channel profile and content.</Text><Pressable onPress={()=>{setChannelName(profile.channel_name || '');setChannelBio(profile.bio || '');navigateTo('edit');}} style={[styles.secondaryAction,{borderColor:theme.colors.border,marginTop:14}]}><Text style={{color:textColor,fontWeight:'700'}}>Edit Profile</Text></Pressable></View>
        <View style={card}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={[styles.cardTitle,{color:textColor}]}>Blocked creators</Text><Pressable onPress={loadBlockedCreators}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>Refresh</Text></Pressable></View><Text style={{color:mutedColor,fontSize:12,marginTop:5}}>Blocked accounts cannot view your channel or broadcasts.</Text>{blockedCreators.length ? blockedCreators.map(item=><View key={item.user_id} style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:theme.colors.border}}><View style={{flex:1}}><Text style={{color:textColor,fontWeight:'700'}}>{item.channel_name || item.display_name || item.name || 'Creator'}</Text><Text style={{color:mutedColor,fontSize:11}}>Blocked {formatCreatorTimestamp(item.created_at)}</Text></View><Pressable disabled={busy} onPress={()=>unblockCreator(item)} style={[styles.secondaryAction,{borderColor:theme.colors.border,paddingVertical:7,paddingHorizontal:12}]}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>Unblock</Text></Pressable></View>) : <Text style={{color:mutedColor,marginTop:12}}>You have not blocked any creators.</Text>}</View>
        <View style={[card,{borderColor:'#ef4444'}]}><Text style={{color:'#dc2626',fontWeight:'800'}}>Danger Zone</Text><Text style={{color:mutedColor,marginVertical:8}}>Deleting your channel hides it immediately. It can be restored for 30 days before permanent cleanup.</Text><Pressable disabled={busy} onPress={deleteChannel} style={[styles.secondaryAction,{borderColor:'#ef4444'}]}><Text style={{color:'#dc2626',fontWeight:'800'}}>Delete Channel</Text></Pressable></View>
      </ScrollView> : null}
      {tab === 'composer' && profile ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={[card,{padding:16}]}>
          <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Create Broadcast</Text><View style={{width:34}}/></View>
          <TextInput multiline value={body} onChangeText={setBody} maxLength={300} placeholder="What would you like to share with your audience?" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border,minHeight:120}]}/>
          <Text style={{color:mutedColor,textAlign:'right',fontSize:11}}>{Array.from(body).length}/300 characters</Text>
          <View style={styles.reactions}>{['text','image','video'].map(type=><Pressable key={type} onPress={()=>{setMediaType(type);setAssets([]);if(type!=='text')pickMedia(type);}} style={[styles.reaction,{borderColor:mediaType===type?CREATOR_PRIMARY:theme.colors.border}]}><Text style={{color:textColor}}>{type==='text'?'Text':type==='image'?'Add images':'Add videos'}</Text></Pressable>)}</View>
          {assets.map((asset,index)=><View key={asset.uri || index} style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:10}}>{mediaType==='image'?<Image source={{uri:asset.uri}} style={{width:76,height:76,borderRadius:10}} resizeMode="cover"/>:<CreatorClickVideo uri={asset.uri} token="" preview/>}<Text numberOfLines={1} style={{color:mutedColor,flex:1}}>{asset.fileName || 'Selected media'}</Text><Pressable onPress={()=>setAssets(current=>current.filter((_,i)=>i!==index))}><Text style={{color:'#dc2626'}}>Remove</Text></Pressable></View>)}
          <Text style={{color:mutedColor,fontSize:11,marginTop:10}}>{mediaType==='image'?'Up to 5 images · 10 MB each':mediaType==='video'?'Up to 3 videos · maximum 60 seconds each':'Text broadcast'} · 24-hour feed visibility</Text>
          <View style={{marginTop:12,padding:12,borderRadius:12,backgroundColor:theme.colors.panel,borderWidth:1,borderColor:theme.colors.border}}>
            <Text style={{color:textColor,fontWeight:'800',marginBottom:8}}>Post audience and interaction permissions</Text>
            <Pressable disabled={busy} onPress={()=>setPublishAudience(value=>value==='public'?'followers':value==='followers'?'private':'public')} style={{paddingVertical:9,borderBottomWidth:0.5,borderBottomColor:theme.colors.border}}><Text style={{color:textColor}}>Audience: {publishAudience==='public'?'Public':publishAudience==='followers'?'Followers':'Private · only me'} · Change</Text></Pressable>
            {Object.entries(publishPolicies).map(([key,value])=><Pressable key={key} disabled={busy} onPress={()=>setPublishPolicies(current=>({...current,[key]:value==='everyone'?'followers':value==='followers'?'disabled':'everyone'}))} style={{paddingVertical:9,borderBottomWidth:0.5,borderBottomColor:theme.colors.border}}><Text style={{color:textColor}}>{key.replace('_policy','').replace(/^./,s=>s.toUpperCase())}: {value==='everyone'?'Everyone who can view':value==='followers'?'Followers only':'Disabled'} · Change</Text></Pressable>)}
          </View>
          <Pressable disabled={busy || (mediaType==='text'?!body.trim():!assets.length)} onPress={publish} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:14}]}><Text style={styles.primaryText}>{busy?'Publishing…':'Publish Broadcast'}</Text></Pressable>
          <Text style={{color:mutedColor,fontSize:11,marginTop:10}}>Draft saving and link attachments are not available yet.</Text>
        </View>
      </ScrollView> : null}
      <Text style={[styles.footer, { color: mutedColor }]}>Creator Clicks is separate from Chats and Moments. Live Streaming is not available yet.</Text>
      <Modal visible={creatorMenuOpen} transparent animationType="fade" onRequestClose={() => setCreatorMenuOpen(false)}>
        <Pressable onPress={() => setCreatorMenuOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.42)', justifyContent: 'flex-start', paddingTop: 72, paddingHorizontal: 14 }}>
          <Pressable onPress={event => event.stopPropagation()} style={{ alignSelf: 'flex-end', width: 260, maxWidth: '100%', padding: 10, borderRadius: 16, backgroundColor: theme.colors.surface || theme.colors.panel || theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, elevation: 12 }}>
            <Text style={{ color: textColor, fontSize: 14, fontWeight: '900', paddingHorizontal: 10, paddingVertical: 10 }}>Creator Clicks</Text>
            {[[ 'home', 'Home', '⌂' ],[ 'followers', 'Followers', '♙' ],[ 'broadcasts', 'Broadcasts', '▤' ],[ 'channels', 'My Channels', '◉' ],[ 'live', 'Live Streaming · Coming Soon', '◉' ],[ 'users', 'Users', '◎' ]].map(([value,label,glyph]) => <Pressable key={value} onPress={() => openCreatorMenuItem(value)} style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 10 }}><Text style={{ width: 22, color: CREATOR_PRIMARY, fontSize: 19, textAlign: 'center' }}>{glyph}</Text><Text style={{ color: textColor, fontSize: 13, fontWeight: '700' }}>{label}</Text></Pressable>)}
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={!!editingPost} transparent animationType="fade" onRequestClose={()=>setEditingPost(null)}><View style={{flex:1,backgroundColor:'rgba(0,0,0,0.55)',justifyContent:'center',padding:22}}><View style={{backgroundColor:theme.colors.panel,borderRadius:16,padding:18}}><Text style={{fontSize:18,fontWeight:'800',color:textColor,marginBottom:12}}>Edit broadcast</Text><TextInput value={editBody} onChangeText={setEditBody} multiline maxLength={300} placeholder="Write a caption" placeholderTextColor={mutedColor} style={{minHeight:110,textAlignVertical:'top',borderWidth:1,borderColor:theme.colors.border,borderRadius:10,padding:12,color:textColor}}/><Text style={{fontSize:11,color:mutedColor,textAlign:'right',marginTop:5}}>{editBody.length}/300</Text><View style={{flexDirection:'row',justifyContent:'flex-end',gap:10,marginTop:16}}><Pressable onPress={()=>setEditingPost(null)} style={{padding:11}}><Text style={{color:textColor,fontWeight:'700'}}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={saveEditedPost} style={{backgroundColor:CREATOR_PRIMARY,borderRadius:9,paddingHorizontal:16,paddingVertical:11,opacity:busy?0.6:1}}><Text style={{color:'#fff',fontWeight:'800'}}>{busy?'Saving…':'Save changes'}</Text></Pressable></View></View></View></Modal>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { minHeight: 62, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,120,237,0.08)' },
  back: { fontSize: 16, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '800' },
  tabs: { paddingHorizontal: 14, paddingVertical: 8, gap: 8, alignItems: 'center' },
  tab: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 999, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  tabLabel: { fontSize: 13, lineHeight: 19, includeFontPadding: false, fontWeight: '700', textAlign: 'center' },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  storyRail: { gap: 12, paddingVertical: 2, paddingRight: 8 },
  storyItem: { width: 68, alignItems: 'center' },
  storyRing: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, padding: 2, alignItems: 'center', justifyContent: 'center' },
  addStory: { opacity: 0.9 },
  broadcastCard: { padding: 14, borderRadius: 16, shadowColor: '#10213D', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: {width:0,height:4}, elevation: 2 },
  broadcastActions: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, paddingHorizontal: 18, borderRadius: 18 },
  suggestedCreator: { borderWidth: 1, borderRadius: 12, padding: 10, alignItems: 'center', minWidth: 104 },
  livePill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginTop: 18 },

  comingSoon: { opacity: 0.65 },
  content: { padding: 12, paddingTop: 8, paddingBottom: 28 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  channelName: {fontSize:23,fontWeight:'900',letterSpacing:-0.4},
  statsRow: {flexDirection:'row',gap:8,marginTop:16},
  statTile: {flex:1,minWidth:0,borderRadius:12,padding:10,alignItems:'center'},
  statValue: {fontSize:19,fontWeight:'900'},
  secondaryAction: {borderWidth:1,borderRadius:11,paddingHorizontal:14,paddingVertical:11,alignItems:'center',justifyContent:'center'},
  dashboardCard: {flexDirection:'row',alignItems:'center',marginTop:12},
  profileTabs: {flexDirection:'row',borderBottomWidth:1,borderBottomColor:'#94a3b8',marginTop:16},
  profileTab: {flex:1,alignItems:'center',paddingVertical:12,borderBottomWidth:2},
  subHeader: {flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:16},
  rangeRow: {flexDirection:'row',gap:8,marginBottom:12},
  dashboardGrid: {flexDirection:'row',flexWrap:'wrap',gap:8},
  dashboardMetric: {width:'48%',flexGrow:1,padding:14},
  rangeButton: {flex:1,borderWidth:1,borderRadius:10,paddingVertical:10,alignItems:'center'},
  dashboardValue: {fontSize:26,fontWeight:'900',marginTop:5},
  input: { minHeight: 90, borderWidth: 1, borderRadius: 10, padding: 12, textAlignVertical: 'top', marginVertical: 10 },
  primary: { padding: 12, borderRadius: 10, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  postBody: { fontSize: 15, lineHeight: 22, marginVertical: 10 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reaction: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 6 },
  creatorRow: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  smallButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  error: { color: '#b91c1c', backgroundColor: '#fef2f2', margin: 12, padding: 10, borderRadius: 8 },
  footer: { padding: 12, fontSize: 11, textAlign: 'center' },
});
======= PR #274 — fix/creator-clicks-media-reliability
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Dimensions, Image, Modal, PanResponder, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { ApiRoute } from '@cloudcomai/api-client';
import { API_BASE_URL, mediaUrl, platformApi, sessionManager, uploadMobileFile } from '../services/platform';
import { downloadCreatorClicksMedia } from '../services/creatorClicksMedia';
import { resolveChatTheme } from '../services/chatTheme';
import { CreatorClicksSocialControls, CreatorClicksCommunityManager } from './CreatorClicksSocialControls';

const reactions = ['👍','❤️','😂','🔥','👏','😮','😢'];
const CREATOR_PRIMARY = '#0878ED';

function formatCreatorTimestamp(value) {
  if (!value) return '';
  const raw = String(value);
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) { const minutes = Math.floor(seconds / 60); return minutes === 1 ? '1 minute ago' : minutes + ' minutes ago'; }
  if (seconds < 86400) { const hours = Math.floor(seconds / 3600); return hours === 1 ? '1 hour ago' : hours + ' hours ago'; }
  if (seconds < 172800) return 'Yesterday';
  if (seconds < 604800) { const days = Math.floor(seconds / 86400); return days === 1 ? '1 day ago' : days + ' days ago'; }
  return date.toLocaleDateString();
}

function CreatorClickVideo({ uri, token, preview = false, attempt = 0, onError, onReady, isActive = true }) {
  const player = useVideoPlayer({ uri, headers: token ? { Authorization: 'Bearer ' + token } : {} }, instance => { instance.loop = false; });
  useEffect(() => { if (!isActive) { try { player.pause(); } catch {} } }, [player, isActive]);
  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'error') onError?.(error);
      else if (status === 'readyToPlay') onReady?.();
    });
    return () => subscription.remove();
  }, [player, attempt, onError, onReady]);
  return <VideoView player={player} style={{ width: preview ? 160 : '100%', height: preview ? 100 : 240, borderRadius: 10, marginVertical: 8 }} nativeControls contentFit="contain" />;
}

function CreatorClickMedia({ item, postId, token, isActive = true }) {
  const [failed, setFailed] = useState(false);
  const [failureMessage, setFailureMessage] = useState('');
  const [loading, setLoading] = useState(item.type !== 'video');
  const [attempt, setAttempt] = useState(0);
  const [localUri, setLocalUri] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerScale, setViewerScale] = useState(1);
  const [viewerOffset, setViewerOffset] = useState({ x: 0, y: 0 });
  const gestureRef = useRef({ startDistance: 0, startScale: 1, startMidX: 0, startMidY: 0, startOffsetX: 0, startOffsetY: 0 });
  const uri = API_BASE_URL + '/v1/creator-clicks/media?post_id=' + Number(postId) + '&file=' + encodeURIComponent(item.filename);
  const viewerPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: event => viewerOpen && ((event.nativeEvent.touches || []).length >= 2 || viewerScale > 1),
    onMoveShouldSetPanResponder: event => viewerOpen && ((event.nativeEvent.touches || []).length >= 2 || viewerScale > 1),
    onPanResponderGrant: event => {
      const touches = event.nativeEvent.touches || [];
      gestureRef.current.startScale = viewerScale;
      gestureRef.current.startOffsetX = viewerOffset.x;
      gestureRef.current.startOffsetY = viewerOffset.y;
      if (touches.length >= 2) {
        const [first, second] = touches;
        gestureRef.current.startDistance = Math.max(1, Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY));
        gestureRef.current.startMidX = (first.pageX + second.pageX) / 2;
        gestureRef.current.startMidY = (first.pageY + second.pageY) / 2;
      } else {
        gestureRef.current.startDistance = 0;
      }
    },
    onPanResponderMove: (event, gesture) => {
      const touches = event.nativeEvent.touches || [];
      if (touches.length >= 2 && gestureRef.current.startDistance > 0) {
        const [first, second] = touches;
        const distance = Math.max(1, Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY));
        const midX = (first.pageX + second.pageX) / 2;
        const midY = (first.pageY + second.pageY) / 2;
        const startScale = gestureRef.current.startScale;
        const nextScale = Math.max(1, Math.min(4.5, startScale * distance / gestureRef.current.startDistance));
        const ratio = nextScale / Math.max(1, startScale);
        const centerX = Dimensions.get('window').width / 2;
        const centerY = Dimensions.get('window').height / 2;
        setViewerScale(nextScale);
        setViewerOffset({
          x: gestureRef.current.startOffsetX + (midX - gestureRef.current.startMidX) + (gestureRef.current.startMidX - centerX) * (1 - ratio),
          y: gestureRef.current.startOffsetY + (midY - gestureRef.current.startMidY) + (gestureRef.current.startMidY - centerY) * (1 - ratio),
        });
      } else if (viewerScale > 1) {
        setViewerOffset({
          x: gestureRef.current.startOffsetX + gesture.dx,
          y: gestureRef.current.startOffsetY + gesture.dy,
        });
      }
    },
    onPanResponderRelease: () => {
      if (viewerScale <= 1.01) {
        setViewerScale(1);
        setViewerOffset({ x: 0, y: 0 });
      }
    },
    onPanResponderTerminate: () => {
      if (viewerScale <= 1.01) {
        setViewerScale(1);
        setViewerOffset({ x: 0, y: 0 });
      }
    },
  }), [viewerOpen, viewerScale, viewerOffset]);
  useEffect(() => {
    if (item.type === 'video' || !token) return undefined;
    let active = true;
    setFailed(false);
    setFailureMessage('');
    setLoading(true);
    setLocalUri('');
    downloadCreatorClicksMedia(postId, item.filename, { refresh: attempt > 0 })
      .then(file => { if (active) setLocalUri(file.uri); })
      .catch(error => { if (active) { setLoading(false); setFailureMessage(error?.message || 'Unable to load this broadcast image. Please retry.'); setFailed(true); } });
    return () => { active = false; };
  }, [postId, item.filename, item.type, token, attempt]);
  const handleVideoError = useCallback(() => { setLoading(false); setFailed(true); }, []);
  const handleVideoReady = useCallback(() => { setLoading(false); setFailed(false); }, []);
  if (!token) return <View accessibilityRole="alert" style={{ width: '100%', minHeight: 180, justifyContent: 'center', alignItems: 'center', padding: 16 }}><Text style={{ color: '#9a3412', textAlign: 'center' }}>Sign in again to view this broadcast image.</Text></View>;
  if (item.type === 'video') return failed
    ? <View style={{ padding: 12, marginVertical: 8, backgroundColor: '#fff7ed', borderRadius: 10 }}><Text style={{ color: '#9a3412' }}>This video could not be loaded. Check your connection or access permissions and try again.</Text><Pressable onPress={() => { setFailed(false); setLoading(true); setAttempt(value => value + 1); }}><Text style={{ color: '#3157d5', fontWeight: '700', marginTop: 6 }}>Retry</Text></Pressable></View>
    : <View style={{ width: '100%', minHeight: 180, justifyContent: 'center' }}><CreatorClickVideo key={attempt} uri={uri} token={token} attempt={attempt} onError={handleVideoError} onReady={handleVideoReady} isActive={isActive} />{loading ? <ActivityIndicator color="#3157d5" style={{ position: 'absolute', alignSelf: 'center' }} /> : null}</View>;
  return failed
    ? <View style={{ padding: 12, marginVertical: 8, backgroundColor: '#fff7ed', borderRadius: 10 }}><Text style={{ color: '#9a3412' }}>{failureMessage || 'This image could not be loaded. Check your connection or access permissions and try again.'}</Text><Pressable onPress={() => { setFailed(false); setFailureMessage(''); setAttempt(value => value + 1); }}><Text style={{ color: '#3157d5', fontWeight: '700', marginTop: 6 }}>Retry</Text></Pressable></View>
    : <View style={{ width: '100%', minHeight: 180, justifyContent: 'center', alignItems: 'center' }}>{localUri ? <Pressable onPress={()=>{setViewerScale(1);setViewerOffset({x:0,y:0});setViewerOpen(true);}} accessibilityRole="button" accessibilityLabel="Open image fullscreen"><Image source={{ uri: localUri }} onLoad={() => setLoading(false)} onError={() => { setLoading(false); setFailed(true); }} resizeMode="contain" style={{ width: '100%', height: 260, borderRadius: 10, marginVertical: 8 }} /></Pressable> : null}{loading ? <ActivityIndicator color="#3157d5" style={{ position: 'absolute' }} /> : null}<Modal visible={viewerOpen} transparent animationType="fade" onRequestClose={()=>setViewerOpen(false)}><View style={{flex:1,backgroundColor:'#000',justifyContent:'center',alignItems:'center'}}><Pressable onPress={()=>setViewerOpen(false)} accessibilityRole="button" accessibilityLabel="Close image viewer" style={{position:'absolute',top:48,right:20,zIndex:3,padding:10}}><Text style={{color:'#fff',fontSize:30}}>×</Text></Pressable>{localUri ? <View {...viewerPanResponder.panHandlers} style={{width:'100%',height:'82%',justifyContent:'center',alignItems:'center',overflow:'hidden'}}><Image source={{uri:localUri}} resizeMode="contain" style={{width:'100%',height:'100%',transform:[{translateX:viewerOffset.x},{translateY:viewerOffset.y},{scale:viewerScale}]}} /></View> : null}</View></Modal></View>;
}

function CreatorClickProfileAvatar({ userId, token, size = 42, name = 'Creator' }) {
  const [imageKind, setImageKind] = useState('channel');
  const [failed, setFailed] = useState(false);
  const uri = imageKind === 'user'
    ? mediaUrl('user', Number(userId))
    : API_BASE_URL + '/v1/creator-clicks/profile-media?kind=' + imageKind + '&user_id=' + Number(userId);
  useEffect(() => { setImageKind('channel'); setFailed(false); }, [userId, token]);
  const initials = Array.from(String(name || 'Creator').trim())[0]?.toUpperCase() || 'C';
  const fallback = <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#e8edf5', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#475569', fontWeight: '800' }}>{initials}</Text></View>;
  if (!token || !Number(userId)) return fallback;
  if (failed) return fallback;
  return <Image source={{ uri, headers: { Authorization: 'Bearer ' + token }, cache: 'reload' }} onError={() => {
    if (imageKind === 'channel') { setImageKind('creator'); setFailed(false); }
    else if (imageKind === 'creator') { setImageKind('user'); setFailed(false); }
    else setFailed(true);
  }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#e8edf5' }} />;
}


function CreatorClickMediaCarousel({ items = [], postId, token }) {
  const [index, setIndex] = useState(0);
  const scrollRef = useRef(null);
  const width = Math.max(260, Dimensions.get('window').width - 52);
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) return null;
  const current = Math.min(index, safeItems.length - 1);
  const goTo = next => { const target = Math.max(0, Math.min(safeItems.length - 1, next)); setIndex(target); scrollRef.current?.scrollTo({x:target*width,animated:true}); };
  return <View style={{width:'100%'}}>
    <ScrollView ref={scrollRef} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={event=>setIndex(Math.max(0,Math.min(safeItems.length-1,Math.round(event.nativeEvent.contentOffset.x/width))))}>
      {safeItems.map((item,i)=><View key={item.filename} style={{width,paddingHorizontal:2}}><CreatorClickMedia item={item} postId={postId} token={token} isActive={i===current}/></View>)}
    </ScrollView>
    {safeItems.length > 1 ? <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:18,marginVertical:6}}><Pressable accessibilityRole="button" accessibilityLabel="Previous media" disabled={current===0} onPress={()=>goTo(current-1)} style={{paddingHorizontal:12,paddingVertical:4,opacity:current===0?0.35:1}}><Text style={{fontSize:22,color:CREATOR_PRIMARY}}>‹</Text></Pressable><Text style={{fontSize:12,color:'#64748b'}}>{current+1} / {safeItems.length}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next media" disabled={current===safeItems.length-1} onPress={()=>goTo(current+1)} style={{paddingHorizontal:12,paddingVertical:4,opacity:current===safeItems.length-1?0.35:1}}><Text style={{fontSize:22,color:CREATOR_PRIMARY}}>›</Text></Pressable></View> : null}
    {safeItems.length > 1 ? <View style={{flexDirection:'row',justifyContent:'center',gap:5,marginBottom:6}}>{safeItems.map((item,i)=><Pressable key={item.filename} accessibilityRole="button" accessibilityLabel={`Show media ${i+1}`} onPress={()=>goTo(i)} style={{width:6,height:6,borderRadius:3,backgroundColor:i===current?CREATOR_PRIMARY:'#cbd5e1'}}/>)}</View> : null}
  </View>;
}

export default function CreatorClicksScreen({ user, themeSettings, onBack }) {
  const theme = resolveChatTheme(themeSettings);
  const [, setTimestampTick] = useState(0);
  useEffect(() => { const timer = setInterval(() => setTimestampTick(value => value + 1), 60000); return () => clearInterval(timer); }, []);
  const [creatorMenuOpen, setCreatorMenuOpen] = useState(false);
  const [tab, setTabState] = useState('feed');
  const tabRef = useRef('feed');
  const pageHistoryRef = useRef([]);
  const navigationSnapshotRef = useRef(null);
  const goBackRef = useRef(null);
  const edgeSwipeStartRef = useRef(false);
  const setTab = useCallback(next => { tabRef.current = next; setTabState(next); }, []);
  const navigateTo = useCallback(next => {
    if (tabRef.current !== next) pageHistoryRef.current.push({ tab: tabRef.current, snapshot: navigationSnapshotRef.current });
    setTab(next);
  }, [setTab]);
  const switchRootTab = useCallback(next => {
    pageHistoryRef.current = [];
    setTab(next);
  }, [setTab]);
  const goBack = useCallback(() => {
    const previous = pageHistoryRef.current.pop();
    if (previous?.tab) {
      const snapshot = previous.snapshot;
      if (snapshot) {
        setProfile(snapshot.profile);
        setPosts(snapshot.posts);
        setProfileCursor(snapshot.profileCursor);
        setProfileHasMore(snapshot.profileHasMore);
        setRecovery(snapshot.recovery);
        setSelectedBroadcast(snapshot.selectedBroadcast);
        setProfileSection(snapshot.profileSection);
        setCommunityInitialSection(snapshot.communityInitialSection || 'followers');
        setAnalyticsData(snapshot.analyticsData);
        setDashboardRange(snapshot.dashboardRange);
      }
      setTab(previous.tab);
      return;
    }
    onBack?.();
  }, [onBack, setTab]);
  goBackRef.current = goBack;
  const iosBackPanResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponderCapture: event => {
      edgeSwipeStartRef.current = Platform.OS === 'ios' && event.nativeEvent.pageX <= 28;
      return false;
    },
    onMoveShouldSetPanResponderCapture: (_event, gesture) => edgeSwipeStartRef.current && gesture.dx > 55 && Math.abs(gesture.dy) < 36,
    onPanResponderRelease: (_event, gesture) => {
      if (edgeSwipeStartRef.current && gesture.dx > 80) goBackRef.current?.();
      edgeSwipeStartRef.current = false;
    },
    onPanResponderTerminate: () => { edgeSwipeStartRef.current = false; },
  })).current;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [goBack]);
  const [posts, setPosts] = useState([]);
  const [profileCursor, setProfileCursor] = useState(0);
  const [profileHasMore, setProfileHasMore] = useState(false);
  const [followingCreators, setFollowingCreators] = useState([]);
  const [discoverCreators, setDiscoverCreators] = useState([]);
  const [discoverPosts, setDiscoverPosts] = useState([]);
  const [selectedBroadcast, setSelectedBroadcast] = useState(null);
  const [profile, setProfile] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverSearchBusy, setDiscoverSearchBusy] = useState(false);
  const [discoverPage, setDiscoverPage] = useState(0);
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const discoverRequestRef = useRef(0);
  const [body, setBody] = useState('');
  const [editingPost, setEditingPost] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const channelNameInputRef = useRef(null);
  const [channelBio, setChannelBio] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [publishAudience, setPublishAudience] = useState('public');
  const [publishPolicies, setPublishPolicies] = useState({ reaction_policy: 'everyone', comment_policy: 'everyone', share_policy: 'everyone', save_policy: 'everyone' });
  const [assets, setAssets] = useState([]);
  const [authToken, setAuthToken] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [pendingProfileMedia, setPendingProfileMedia] = useState({});
  const [profileMediaErrors, setProfileMediaErrors] = useState({});
  const [backgroundImageFailed, setBackgroundImageFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardRange, setDashboardRange] = useState('30');
  const [profileSection, setProfileSection] = useState('broadcasts');
  const [communityInitialSection, setCommunityInitialSection] = useState('followers');
  const [discoverCategory, setDiscoverCategory] = useState('All');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  navigationSnapshotRef.current = { profile, posts, profileCursor, profileHasMore, recovery, selectedBroadcast, profileSection, communityInitialSection, analyticsData, dashboardRange };

  const load = useCallback(async () => {
    setError('');
    try {
      const [feed, directory, discover, own] = await Promise.all([
        platformApi.listCreatorClicksFeed(),
        platformApi.listCreatorDirectory(),
        platformApi.listCreatorClicksDiscoverFeed(),
        platformApi.getCreatorClicksProfile(Number(user?.id)),
      ]);
      const visiblePosts = [...(feed?.data?.posts || []), ...(discover?.data?.posts || [])];
      visiblePosts.forEach(post => { if (Number(post.creator_id) !== Number(user?.id)) platformApi.viewCreatorClick(post.id).catch(() => {}); });
      setPosts(feed?.data?.posts || []);
      setFollowingCreators(directory?.data?.creators || []);
      setDiscoverCreators(directory?.data?.creators || []);
      setDiscoverPosts(discover?.data?.posts || []);
      setProfile(own?.data?.profile || null);
      setRecovery(own?.data?.recovery || null);
    } catch (e) {
      try {
        const [feed, directory, discover] = await Promise.all([platformApi.listCreatorClicksFeed(), platformApi.listCreatorDirectory(), platformApi.listCreatorClicksDiscoverFeed()]);
        setPosts(feed?.data?.posts || []);
        setFollowingCreators(directory?.data?.creators || []);
        setDiscoverCreators(directory?.data?.creators || []);
        setDiscoverPosts(discover?.data?.posts || []);
      } catch (inner) { setError(inner?.message || e?.message || 'Unable to load Creator Clicks.'); }
    } finally { setInitialLoading(false); }
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    sessionManager.getToken()
      .then(value => { if (active) setAuthToken(value || ''); })
      .catch(() => {})
      .finally(() => { if (active) setAuthReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (authReady) load(); }, [authReady, load]);
  useEffect(() => { setBackgroundImageFailed(false); }, [profile?.user_id, profile?.background_path, authToken]);

  const chooseProfilePicture = async kind => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: kind === 'channel', quality: 0.82 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (Number(asset.fileSize || asset.size || 0) > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');
      setPendingProfileMedia(current => ({ ...current, [kind]: asset }));
      setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
      setError('');
    } catch (e) { setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to select this image.' })); }
  };

  const cancelProfilePicture = kind => {
    setPendingProfileMedia(current => {
      const next = { ...current };
      delete next[kind];
      return next;
    });
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
  };

  const saveProfilePicture = async kind => {
    const asset = pendingProfileMedia[kind];
    if (!asset || busy) return;
    setBusy(true);
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
    try {
      const uploaded = await uploadMobileFile(ApiRoute.CREATOR_CLICKS_PROFILE_UPLOAD, { ...asset, size: asset.fileSize || asset.size }, {
        fieldName: 'file',
        fallbackName: kind === 'background' ? 'creator-channel-background.jpg' : 'creator-channel-profile.jpg',
        fallbackMime: 'image/jpeg',
        maxBytes: 5 * 1024 * 1024,
        multipartPartMode: 'expo-file',
        parameters: { kind },
      });
      cancelProfilePicture(kind);
      const field = kind === 'channel' ? 'channel_avatar_path' : 'background_path';
      if (uploaded?.data?.filename) setProfile(current => current ? { ...current, [field]: uploaded.data.filename } : current);
      try {
        const result = await platformApi.getCreatorClicksProfile(Number(user?.id));
        setProfile(result?.data?.profile || null);
      } catch { /* Upload succeeded; keep the saved field until the next refresh. */ }
      setBackgroundImageFailed(false);
    } catch (e) {
      cancelProfilePicture(kind);
      setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to save this image. Your previous image is unchanged.' }));
    } finally { setBusy(false); }
  };

  const removeProfilePicture = kind => {
    if (busy || Number(profile?.user_id) !== Number(user?.id)) return;
    Alert.alert(kind === 'background' ? 'Remove background picture?' : 'Remove profile picture?', 'Only this channel image will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        setBusy(true);
        setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
        try {
          await platformApi.removeCreatorClicksProfilePicture(Number(user.id), kind);
          const field = kind === 'channel' ? 'channel_avatar_path' : 'background_path';
          setProfile(current => current ? { ...current, [field]: null } : current);
          try {
            const result = await platformApi.getCreatorClicksProfile(Number(user.id));
            setProfile(result?.data?.profile || null);
          } catch { /* Removal succeeded; local state already shows the empty slot. */ }
          if (kind === 'background') setBackgroundImageFailed(false);
        } catch (e) {
          setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to remove this image.' }));
        } finally { setBusy(false); }
      } },
    ]);
  };

  const pickMedia = async nextType => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: nextType === 'image' ? ['images'] : ['videos'],
        allowsMultipleSelection: true,
        selectionLimit: nextType === 'image' ? 5 : 3,
        allowsEditing: false,
        quality: 0.82,
      });
      if (result.canceled || !result.assets?.length) return;
      if (nextType === 'image') {
        if (result.assets.length > 5) throw new Error('Choose no more than 5 images per post.');
        if (result.assets.some(item => Number(item.fileSize || item.size || 0) > 10 * 1024 * 1024)) throw new Error('Each image must be 10 MB or smaller.');
      } else {
        if (result.assets.length > 3) throw new Error('Choose no more than 3 videos per post.');
        for (const asset of result.assets) {
          const duration = Number(asset.duration || 0) / 1000;
          if (!Number.isFinite(duration) || duration <= 0) throw new Error('The selected video duration could not be verified. Please choose another video.');
          if (duration > 60) throw new Error('Each video must be 60 seconds or shorter.');
        }
      }
      setMediaType(nextType);
      setAssets(result.assets);
    } catch (e) { setError(e.message || 'Unable to select media.'); }
  };

  const createProfile = async () => {
    setBusy(true); setError('');
    try {
      const result = await platformApi.saveCreatorClicksProfile({ display_name: user?.name || 'Creator', channel_name: channelName.trim() || user?.name || 'Creator', bio: channelBio.trim(), category: 'Creator' });
      setProfile(result?.data?.profile || null);
      await load();
    } catch (e) { setError(e.message || 'Unable to create your creator profile.'); }
    finally { setBusy(false); }
  };

  const publish = async () => {
    if ((mediaType === 'text' && !body.trim()) || busy) return;
    setBusy(true); setError('');
    try {
      if (mediaType === 'text') {
        await platformApi.publishCreatorClick(body.trim(), {}, { audience: publishAudience, ...publishPolicies });
      } else {
        if (!assets.length) throw new Error('Choose media before publishing.');
        const uploaded = [];
        for (const asset of assets) {
          const isVideo = mediaType === 'video';
          const response = await uploadMobileFile(ApiRoute.CREATOR_CLICKS_MEDIA_UPLOAD, { ...asset, size: asset.fileSize || asset.size }, {
            fieldName: 'file',
            fallbackName: isVideo ? 'creator-video.mp4' : 'creator-image.jpg',
            fallbackMime: isVideo ? 'video/mp4' : 'image/jpeg',
            maxBytes: isVideo ? 60 * 1024 * 1024 : 10 * 1024 * 1024,
            maxBatchBytes: 60 * 1024 * 1024,
            multipartPartMode: 'expo-file',
          });
          const item = response?.data || {};
          if (!item.filename || !item.type) throw new Error('The media upload did not return a valid file.');
          uploaded.push(item);
        }
        await platformApi.publishCreatorClickMedia({ content_type: mediaType, body: body.trim(), media: uploaded, audience: publishAudience, ...publishPolicies });
      }
      setBody('');
      setAssets([]);
      setMediaType('text');
      await load();
      const refreshedChannel = await platformApi.getCreatorClicksProfile(Number(user?.id));
      setProfile(refreshedChannel?.data?.profile || null);
      setRecovery(refreshedChannel?.data?.recovery || null);
      setPosts(refreshedChannel?.data?.posts || []);
      setProfileCursor((refreshedChannel?.data?.posts || []).length ? Number(refreshedChannel.data.posts[refreshedChannel.data.posts.length - 1].id) : 0);
      setProfileHasMore((refreshedChannel?.data?.posts || []).length >= 20);
      goBack();
    } catch (e) { setError(e.message || 'Unable to publish this broadcast.'); }
    finally { setBusy(false); }
  };

  const follow = async creator => {
    setBusy(true); setError('');
    try {
      let status='not_following';
      if (creator.is_following) { await platformApi.unfollowCreator(creator.user_id); }
      else if (creator.follow_request_pending) { await platformApi.cancelCreatorClicksFollowRequest(creator.user_id); }
      else { const result=await platformApi.followCreator(creator.user_id); status=result?.data?.status || 'approved'; }
      setProfile(current=>current && Number(current.user_id)===Number(creator.user_id)?{...current,is_following:status==='approved',follow_request_pending:status==='pending'}:current);
      await load();
      if (tab === 'profile') await openProfile(creator.user_id);
      if (discoverSearch.trim()) await searchCreators(discoverSearch);
    } catch (e) { setError(e.message || 'Unable to update your follow.'); }
    finally { setBusy(false); }
  };

  const react = async (post, reaction) => {
    try {
      await platformApi.reactToCreatorClick(post.id, reaction);
      const updateReaction = items => items.map(item => Number(item.id) === Number(post.id)
        ? { ...item, my_reaction: reaction, reaction_count: Number(item.reaction_count || 0) + (post.my_reaction ? 0 : 1) }
        : item);
      setPosts(updateReaction);
      setDiscoverPosts(updateReaction);
    } catch (e) { setError(e.message || 'Unable to save reaction.'); }
  };

  const openSavedBroadcast = async postId => {
    try {
      const result = await platformApi.getCreatorClicksPost(postId);
      const post = result?.data?.post;
      if (!post) throw new Error('This saved broadcast is no longer available.');
      setSelectedBroadcast(post);
      navigateTo('broadcastDetails');
    } catch (e) { setError(e.message || 'This saved broadcast is no longer available.'); }
  };

  const openProfile = async creatorId => {
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(creatorId);
      setProfile(result?.data?.profile || null);
      setRecovery(Number(creatorId) === Number(user?.id) ? (result?.data?.recovery || null) : null);
      const channelPosts = result?.data?.posts || [];
      setPosts(channelPosts);
      setProfileCursor(channelPosts.length ? Number(channelPosts[channelPosts.length - 1].id) : 0);
      setProfileHasMore(channelPosts.length >= 20);
      navigateTo('profile');
    } catch (e) { setError(e.message || 'Unable to open creator profile.'); }
    finally { setBusy(false); }
  };

  const loadMoreProfilePosts = async () => {
    if (!profileHasMore || busy || !profile?.user_id) return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(Number(profile.user_id), { query: { before_id: profileCursor, limit: 20 } });
      const nextPosts = result?.data?.posts || [];
      setPosts(current => [...current, ...nextPosts]);
      setProfileCursor(nextPosts.length ? Number(nextPosts[nextPosts.length - 1].id) : profileCursor);
      setProfileHasMore(nextPosts.length >= 20);
    } catch (e) { setError(e.message || 'Unable to load more channel posts.'); }
    finally { setBusy(false); }
  };

  const deletePost = post => {
    if (Number(post.creator_id) !== Number(user?.id)) return;
    Alert.alert('Delete post?', 'Only this selected post will be deleted. Your channel and other posts will remain.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Post', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.deleteCreatorClick(post.id);
          setPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
          const refreshed = await platformApi.getCreatorClicksProfile(Number(user.id));
          setProfile(refreshed?.data?.profile || null);
          setPosts(refreshed?.data?.posts || []);
        } catch (e) { setError(e.message || 'Unable to delete this post.'); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const startEditPost = post => { if (Number(post.creator_id) !== Number(user?.id)) return; setEditingPost(post); setEditBody(post.body || ''); };
  const saveEditedPost = async () => {
    if (!editingPost || busy) return;
    setBusy(true); setError('');
    try {
      await platformApi.updateCreatorClickPost(editingPost.id, { body: editBody.trim(), content_type: editingPost.content_type || 'text', media: editingPost.media || [], audience: editingPost.audience || 'public', reaction_policy: editingPost.reaction_policy || 'everyone', comment_policy: editingPost.comment_policy || 'everyone', share_policy: editingPost.share_policy || 'everyone', save_policy: editingPost.save_policy || 'everyone' });
      setEditingPost(null); await load();
      if (Number(profile?.user_id) === Number(user?.id)) await openProfile(Number(user.id));
    } catch (e) { setError(e.message || 'Unable to edit this broadcast.'); }
    finally { setBusy(false); }
  };

  const openPostMenu = post => {
    const owner = Number(post.creator_id) === Number(user?.id);
    Alert.alert('Broadcast options', owner ? 'Manage this broadcast.' : 'Report this broadcast if it violates the community rules.', [
      { text: 'Cancel', style: 'cancel' },
      ...(owner ? [{ text: 'Edit broadcast', onPress: () => startEditPost(post) }, { text: 'Delete broadcast', style: 'destructive', onPress: () => deletePost(post) }] : [
        { text: 'Report as spam', onPress: async () => {
          try { await platformApi.reportCreatorClick(post.id, 'Spam'); setError('Broadcast reported.'); }
          catch (e) { setError(e.message || 'Unable to report this broadcast.'); }
        } },
      ]),
    ]);
  };

  const deleteChannel = () => {
    if (Number(profile?.user_id) !== Number(user?.id)) return;
    const channelName = profile?.channel_name || profile?.display_name || 'your channel';
    Alert.alert('Delete Creator Clicks channel?', 'Your channel will be hidden immediately. You can restore it within 30 days. After 30 days, its posts and followers will be permanently deleted. Your CloudComAI account, Chats, contacts and Moments will remain unchanged.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Channel', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          const deleted = await platformApi.deleteCreatorClicksChannel();
          setRecovery({ status: 'recoverable', expires_at: deleted?.data?.expires_at, days_remaining: 30 });
          setProfile(null);
          setPosts([]);
          setProfileCursor(0);
          setProfileHasMore(false);
          await load();
          goBack();
        } catch (e) { setError(e.message || 'Unable to delete your Creator Clicks channel.'); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const restoreChannel = async () => {
    if (busy || recovery?.status !== 'recoverable') return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.restoreCreatorClicksChannel();
      setProfile(result?.data?.profile || null);
      setRecovery(null);
      await load();
      switchRootTab('profile');
    } catch (e) { setError(e.message || 'Unable to restore your Creator Clicks channel.'); }
    finally { setBusy(false); }
  };

  const loadAnalytics = async days => {
    const range = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
    setDashboardRange(String(range));
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const result = await platformApi.getCreatorClicksAnalytics(range);
      setAnalyticsData(result?.data || null);
    } catch (e) {
      setAnalyticsError(e.message || 'Creator analytics are temporarily unavailable.');
    } finally { setAnalyticsLoading(false); }
  };

  const saveChannelProfile = async () => {
    if (busy || !profile || Number(profile.user_id) !== Number(user?.id)) return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.saveCreatorClicksProfile({ display_name: profile.display_name || user?.name || 'Creator', channel_name: channelName.trim() || profile.channel_name || profile.display_name, bio: channelBio.trim(), category: profile.category || 'Creator' });
      setProfile(result?.data?.profile || profile);
      await load();
      goBack();
    } catch (e) { setError(e.message || 'Unable to save channel profile.'); }
    finally { setBusy(false); }
  };

  const searchCreators = async value => {
    setDiscoverSearch(value);
    const requestId = ++discoverRequestRef.current;
    setDiscoverPage(0);
    setDiscoverHasMore(false);
    setDiscoverSearchBusy(true);
    try {
      const result = await platformApi.listCreatorDirectory(value.trim(), { query: { offset: 0 } });
      if (requestId !== discoverRequestRef.current) return;
      const items = result?.data?.creators || [];
      setDiscoverCreators(items);
      setDiscoverHasMore(items.length === 100);
      setError('');
    } catch (e) { if (requestId === discoverRequestRef.current) setError(e.message || 'Unable to search creators.'); }
    finally { if (requestId === discoverRequestRef.current) setDiscoverSearchBusy(false); }
  };

  const loadMoreDiscoverCreators = async () => {
    if (discoverSearchBusy || !discoverHasMore) return;
    const nextPage = discoverPage + 1;
    const requestId = ++discoverRequestRef.current;
    setDiscoverSearchBusy(true);
    try {
      const result = await platformApi.listCreatorDirectory(discoverSearch.trim(), { query: { offset: nextPage * 100 } });
      if (requestId !== discoverRequestRef.current) return;
      const items = result?.data?.creators || [];
      setDiscoverCreators(current => [...current, ...items]);
      setDiscoverPage(nextPage);
      setDiscoverHasMore(items.length === 100);
    } catch (e) { if (requestId === discoverRequestRef.current) setError(e.message || 'Unable to load more creators.'); }
    finally { if (requestId === discoverRequestRef.current) setDiscoverSearchBusy(false); }
  };

  const refresh = async () => { setRefreshing(true); try { await load(); } finally { setRefreshing(false); } };
  const card = [styles.card, { backgroundColor: theme.colors.surface || theme.colors.panel || theme.colors.background, borderColor: theme.colors.border }];
  const textColor = theme.colors.text;
  const mutedColor = theme.colors.secondary || '#64748b';
  const discoverCategories = ['All', ...new Set((discoverCreators || []).map(item => String(item.category || '').trim()).filter(Boolean))];
  const filteredCreators = discoverCategory === 'All' ? discoverCreators : discoverCreators.filter(item => String(item.category || '') === discoverCategory);
  const openCreatorMenuItem = useCallback(async item => {
    setCreatorMenuOpen(false);
    if (item === 'home') {
      switchRootTab('feed');
      load();
      return;
    }
    if (item === 'followers') {
      setCommunityInitialSection('followers');
      setProfileSection('broadcasts');
      await openProfile(Number(user?.id));
      return;
    }
    if (item === 'broadcasts' || item === 'channels') {
      setProfileSection('broadcasts');
      await openProfile(Number(user?.id));
      return;
    }
    if (item === 'saved') {
      switchRootTab('saved');
      return;
    }
    if (item === 'dashboard' || item === 'settings') {
      if (Number(profile?.user_id) !== Number(user?.id)) {
        await openProfile(Number(user?.id));
        return;
      }
      switchRootTab(item);
      if (item === 'dashboard') loadAnalytics(30);
      return;
    }
    if (item === 'live') {
      switchRootTab('live');
      return;
    }
    if (item === 'users') {
      switchRootTab('discover');
      searchCreators('');
    }
  }, [switchRootTab, load, openProfile, searchCreators, loadAnalytics, user?.id]);


  return (
    <SafeAreaView {...(Platform.OS === 'ios' ? iosBackPanResponder.panHandlers : {})} style={[styles.page, { backgroundColor: theme.colors.background }]} edges={['top','bottom','left','right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Back" style={styles.headerIcon}><Text style={[styles.back, { color: CREATOR_PRIMARY }]}>‹</Text></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.heading, { color: textColor }]}>Creator Clicks</Text>
          <Text style={{ color: mutedColor, fontSize: 11, marginTop: 1 }}>Create. Connect. Broadcast.</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Pressable onPress={() => { navigateTo('discover'); searchCreators(discoverSearch); }} accessibilityRole="button" accessibilityLabel="Search creators" hitSlop={8} style={styles.headerIcon}><Text style={{ color: CREATOR_PRIMARY, fontSize: 20 }}>⌕</Text></Pressable>
          <Pressable onPress={() => setCreatorMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Open Creator Clicks menu" hitSlop={8} style={styles.headerIcon}><Text style={{ color: CREATOR_PRIMARY, fontSize: 23, fontWeight: '800' }}>☰</Text></Pressable>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {[['feed','Following'],['discover','Discover'],['profile','My Channel'],['live','Live']].map(([value,label]) => <Pressable key={value} onPress={() => { switchRootTab(value); if (value === 'feed') load(); if (value === 'discover') searchCreators(discoverSearch); if (value === 'profile') openProfile(Number(user?.id)); }} style={[styles.tab, { borderRadius: 999, borderColor: tab === value ? CREATOR_PRIMARY : theme.colors.border, backgroundColor: tab === value ? CREATOR_PRIMARY : (theme.colors.panel || 'transparent') }]}><Text allowFontScaling style={styles.tabLabel}>{label}</Text></Pressable>)}
      </ScrollView>

      <Modal visible={creatorMenuOpen} transparent animationType="fade" onRequestClose={() => setCreatorMenuOpen(false)}>
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: 'rgba(8, 18, 34, 0.48)' }}>
          <View style={{ width: '82%', maxWidth: 320, height: '100%', backgroundColor: theme.colors.surface || theme.colors.background, paddingTop: Platform.OS === 'ios' ? 54 : 28, paddingHorizontal: 18, paddingBottom: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border }}>
              <View>
                <Text style={{ color: textColor, fontSize: 19, fontWeight: '900' }}>Creator Clicks</Text>
                <Text style={{ color: mutedColor, fontSize: 12, marginTop: 3 }}>Creator navigation</Text>
              </View>
              <Pressable onPress={() => setCreatorMenuOpen(false)} accessibilityRole="button" accessibilityLabel="Close Creator Clicks menu" hitSlop={10} style={{ padding: 8 }}>
                <Text style={{ color: textColor, fontSize: 26 }}>×</Text>
              </Pressable>
            </View>
            <View style={{ paddingTop: 14, gap: 6 }}>
              {[
                { id: 'home', label: 'Home', icon: '⌂' },
                { id: 'followers', label: 'Followers', icon: '♧' },
                { id: 'broadcasts', label: 'Broadcasts', icon: '▤' },
                { id: 'channels', label: 'My Channels', icon: '▣' },
                { id: 'live', label: 'Live Streaming', icon: '◉', note: 'Coming Soon' },
                { id: 'users', label: 'Users', icon: '♙' },
                { id: 'saved', label: 'Saved Broadcasts', icon: '▣' },
                { id: 'dashboard', label: 'Creator Studio', icon: '▥' },
                { id: 'settings', label: 'Settings', icon: '⚙' },
              ].map(item => (
                <Pressable key={item.id} onPress={() => openCreatorMenuItem(item.id)} accessibilityRole="button" accessibilityLabel={item.note ? item.label + ', ' + item.note : item.label}
                  style={{ minHeight: 52, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: (item.id === 'home' && tab === 'feed') || (['followers','broadcasts','channels'].includes(item.id) && tab === 'profile') || (item.id === 'live' && tab === 'live') || (item.id === 'users' && tab === 'discover') || (item.id === 'saved' && tab === 'saved') || (item.id === 'dashboard' && tab === 'dashboard') || (item.id === 'settings' && tab === 'settings') ? (theme.colors.panel || 'rgba(8,120,237,0.08)') : 'transparent' }}>
                  <Text style={{ color: CREATOR_PRIMARY, fontSize: 21, width: 34, fontWeight: '800' }}>{item.icon}</Text>
                  <Text style={{ color: textColor, fontSize: 15, fontWeight: '700', flex: 1 }}>{item.label}</Text>
                  {item.note ? <View style={{ backgroundColor: theme.colors.panel, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 }}><Text style={{ color: mutedColor, fontSize: 10, fontWeight: '800' }}>{item.note}</Text></View> : null}
                </Pressable>
              ))}
            </View>
            <View style={{ flex: 1 }} />
            <Text style={{ color: mutedColor, fontSize: 11, lineHeight: 17 }}>Creator Clicks is separate from your CloudComAI Chats and Moments.</Text>
          </View>
          <Pressable style={{ flex: 1 }} onPress={() => setCreatorMenuOpen(false)} accessibilityRole="button" accessibilityLabel="Dismiss Creator Clicks menu" />
        </View>
      </Modal>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {busy ? <ActivityIndicator color={CREATOR_PRIMARY} style={{ marginVertical: 10 }} /> : null}
      {tab === 'feed' ? <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={CREATOR_PRIMARY} colors={[CREATOR_PRIMARY]} />} contentContainerStyle={styles.content}>
        {initialLoading && !posts.length ? <View style={{gap:12,marginBottom:16}}>{[1,2,3].map(item=><View key={item} style={[card,{padding:16}]}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={{width:44,height:44,borderRadius:22,backgroundColor:theme.colors.panel}}/><View style={{flex:1,gap:7}}><View style={{height:12,width:'55%',borderRadius:6,backgroundColor:theme.colors.panel}}/><View style={{height:9,width:'32%',borderRadius:5,backgroundColor:theme.colors.panel}}/></View></View><View style={{height:14,marginTop:18,width:'90%',borderRadius:6,backgroundColor:theme.colors.panel}}/><View style={{height:120,marginTop:12,borderRadius:12,backgroundColor:theme.colors.panel}}/></View>)}</View> : null}\n        <View style={styles.sectionHeading}><Text style={[styles.sectionTitle,{color:textColor}]}>Following</Text><Text style={{color:mutedColor,fontSize:12}}>Creators you follow</Text></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRail}>
          {(followingCreators || []).filter(item => item.is_following).map(creator => <Pressable key={creator.user_id} onPress={() => openProfile(creator.user_id)} style={styles.storyItem}><View style={[styles.storyRing,{borderColor:CREATOR_PRIMARY}]}><CreatorClickProfileAvatar userId={creator.user_id} token={authToken} size={54} name={creator.channel_name || creator.display_name}/></View><Text numberOfLines={1} style={{color:textColor,fontSize:11,marginTop:5,maxWidth:68,textAlign:'center'}}>{creator.channel_name || creator.display_name || 'Creator'}</Text></Pressable>)}
          {!(followingCreators || []).some(item => item.is_following) ? <Pressable onPress={() => {switchRootTab('discover');searchCreators('');}} style={[styles.storyItem,styles.addStory]}><View style={[styles.storyRing,{borderColor:theme.colors.border,backgroundColor:theme.colors.panel}]}><Text style={{fontSize:24,color:CREATOR_PRIMARY}}>＋</Text></View><Text style={{color:mutedColor,fontSize:11,marginTop:5}}>Find creators</Text></Pressable> : null}
        </ScrollView>
        <View style={{flexDirection:'row',justifyContent:'flex-end',marginTop:10}}><Pressable onPress={()=>navigateTo('saved')} style={[styles.secondaryAction,{borderColor:theme.colors.border}]}><Text style={{color:textColor,fontWeight:'700'}}>Saved broadcasts</Text></Pressable></View>
        <View style={[styles.sectionHeading,{marginTop:18}]}><Text style={[styles.sectionTitle,{color:textColor}]}>Latest broadcasts</Text><Text style={{color:mutedColor,fontSize:12}}>{posts.length} updates</Text></View>
        {posts.map(post => <View key={post.id} style={[card,styles.broadcastCard]}>
          <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
            <Pressable onPress={() => openProfile(post.creator_id)}><CreatorClickProfileAvatar userId={post.creator_id} token={authToken} size={44} name={post.display_name || post.name}/></Pressable>
            <Pressable onPress={() => openProfile(post.creator_id)} style={{flex:1,minWidth:0}}>
              <Text numberOfLines={1} style={[styles.cardTitle,{color:textColor}]}>{post.display_name || post.name || 'Creator'}</Text>
              <Text style={{color:mutedColor,fontSize:11,marginTop:2}}>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</Text>
            </Pressable>
            <Pressable onPress={()=>openPostMenu(post)} accessibilityRole="button" accessibilityLabel="Broadcast options" hitSlop={8}><Text style={{color:mutedColor,fontSize:20}}>•••</Text></Pressable>
          </View>
          {post.body ? <Text style={[styles.postBody,{color:textColor}]}>{post.body}</Text> : null}
          <CreatorClickMediaCarousel items={post.media || []} postId={post.id} token={authToken}/>

          <CreatorClicksSocialControls post={post} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={react} onPostUpdated={updated=>{setPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));setDiscoverPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));}} />
        </View>)}
        {!posts.length ? <View style={[card,styles.emptyState]}>
          <Text style={{fontSize:34,marginBottom:8}}>✦</Text>
          <Text style={[styles.sectionTitle,{color:textColor,textAlign:'center'}]}>Your feed starts here</Text>
          <Text style={{color:mutedColor,textAlign:'center',lineHeight:20,marginTop:6}}>Follow creators to see their latest broadcasts in one place.</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8,marginTop:14}}>
            {(followingCreators || []).filter(item => !item.is_following).slice(0,3).map(creator => <View key={creator.user_id} style={[styles.suggestedCreator,{borderColor:theme.colors.border,backgroundColor:theme.colors.panel}]}>
              <CreatorClickProfileAvatar userId={creator.user_id} token={authToken} size={34} name={creator.display_name}/>
              <Text numberOfLines={1} style={{color:textColor,fontWeight:'700',fontSize:12,marginTop:5,maxWidth:88}}>{creator.display_name || 'Creator'}</Text>
              <Pressable onPress={() => follow(creator)} style={{marginTop:5,backgroundColor:CREATOR_PRIMARY,borderRadius:8,paddingHorizontal:10,paddingVertical:5}}><Text style={{color:'#fff',fontSize:11,fontWeight:'700'}}>{creator.is_following?'Following':creator.follow_request_pending?'Requested · Cancel':'Follow'}</Text></Pressable>
            </View>)}
          </View>
          <Pressable onPress={() => {switchRootTab('discover');searchCreators('');}} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:16,paddingHorizontal:24}]}><Text style={styles.primaryText}>Discover Creators</Text></Pressable>
        </View> : null}
      </ScrollView> : null}
      {tab === 'saved' ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Saved broadcasts</Text><View style={{width:34}}/></View>
        <CreatorClicksCommunityManager userId={user?.id} initialSection={communityInitialSection} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} initialSection="saved" savedOnly onOpenPost={openSavedBroadcast}/>
      </ScrollView> : null}
      {tab === 'broadcastDetails' && selectedBroadcast ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Broadcast</Text><View style={{width:34}}/></View>
        <View style={[card,styles.broadcastCard]}>
          <View style={{flexDirection:'row',alignItems:'center',gap:10}}><CreatorClickProfileAvatar userId={selectedBroadcast.creator_id} token={authToken} size={42} name={selectedBroadcast.display_name || selectedBroadcast.name}/><View style={{flex:1}}><Text style={[styles.cardTitle,{color:textColor}]}>{selectedBroadcast.display_name || selectedBroadcast.name || 'Creator'}</Text><Text style={{color:mutedColor,fontSize:11}}>{formatCreatorTimestamp(selectedBroadcast.created_at) + (selectedBroadcast.is_edited ? ' · Edited' : '')}</Text></View></View>
          {selectedBroadcast.body ? <Text style={[styles.postBody,{color:textColor}]}>{selectedBroadcast.body}</Text> : null}
          <CreatorClickMediaCarousel items={selectedBroadcast.media || []} postId={selectedBroadcast.id} token={authToken}/>
          <CreatorClicksSocialControls post={selectedBroadcast} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={(post,reaction)=>{react(post,reaction);setSelectedBroadcast(current=>current&&Number(current.id)===Number(post.id)?{...current,my_reaction:reaction}:current);}} onPostUpdated={updated=>setSelectedBroadcast(updated)}/>
        </View>
      </ScrollView> : null}
      {tab === 'live' ? <ScrollView contentContainerStyle={[styles.content,{flexGrow:1,justifyContent:'center'}]}>
        <View style={[card,styles.emptyState]}>
          <Text style={{fontSize:42,marginBottom:12}}>◉</Text>
          <Text style={[styles.sectionTitle,{color:textColor,textAlign:'center'}]}>Live broadcasting is coming soon</Text>
          <Text style={{color:mutedColor,textAlign:'center',lineHeight:21,marginTop:8}}>We’re preparing live experiences for Creator Clicks. Live streaming is not available yet.</Text>
          <View style={[styles.livePill,{backgroundColor:theme.colors.panel,borderColor:theme.colors.border}]}><Text style={{color:mutedColor,fontWeight:'700',fontSize:12}}>COMING SOON</Text></View>
        </View>
      </ScrollView> : null}
      {tab === 'discover' ? <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={CREATOR_PRIMARY}/>} contentContainerStyle={[styles.content, { paddingTop: 8, paddingHorizontal: 12 }]}><View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 12, minHeight: 46, marginBottom: 12, backgroundColor: theme.colors.panel }}><Text style={{ color: mutedColor, fontSize: 19, marginRight: 8 }}>⌕</Text><TextInput value={discoverSearch} onChangeText={searchCreators} placeholder="Search creators..." placeholderTextColor={mutedColor} returnKeyType="search" accessibilityLabel="Search creators" style={{ flex: 1, minWidth: 0, paddingVertical: 10, color: textColor }} /></View><Text style={[styles.sectionTitle,{color:textColor,marginBottom:8}]}>Explore creators</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingBottom:10}}>{discoverCategories.map(category=><Pressable key={category} onPress={()=>setDiscoverCategory(category)} style={[styles.rangeButton,{flexGrow:0,paddingHorizontal:14,backgroundColor:discoverCategory===category?CREATOR_PRIMARY:theme.colors.panel,borderColor:theme.colors.border}]}><Text style={{color:discoverCategory===category?'#fff':textColor,fontWeight:'700'}}>{category}</Text></Pressable>)}</ScrollView><Text style={{color:mutedColor,fontSize:12,marginBottom:8}}>Featured and suggested channels</Text>{discoverSearchBusy ? <Text style={{ color: mutedColor, paddingVertical: 8 }}>Searching creators…</Text> : null}{filteredCreators.map(creator => <View key={creator.user_id} style={[card, { width: '100%', alignSelf: 'stretch', flexDirection: 'column', alignItems: 'stretch', padding: 14, marginBottom: 10, borderRadius: 14, borderColor: theme.colors.border, backgroundColor: theme.colors.panel }]}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}><Pressable onPress={() => openProfile(creator.user_id)} accessibilityLabel={`Open ${creator.display_name || 'creator'} profile`} style={{ flexShrink: 0 }}><CreatorClickProfileAvatar userId={creator.user_id} token={authToken} size={50} name={creator.channel_name || creator.display_name}/></Pressable><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} ellipsizeMode="tail" style={[styles.cardTitle, { color: textColor, flexShrink: 1 }]}>{creator.display_name || 'Creator'}</Text><Text numberOfLines={1} ellipsizeMode="tail" style={{ color: mutedColor, fontSize: 13, marginTop: 4 }}>{creator.channel_name || creator.bio || creator.category || 'Creator'} · {creator.follower_count ?? 0} followers</Text></View></View><View style={{ flexDirection: 'row', gap: 8, marginTop: 12, width: '100%' }}><Pressable onPress={() => follow(creator)} disabled={busy || Number(creator.user_id) === Number(user?.id)} style={{ flex: 1, minWidth: 0, minHeight: 42, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: CREATOR_PRIMARY, opacity: busy || Number(creator.user_id) === Number(user?.id) ? 0.55 : 1 }}><Text numberOfLines={1} style={{ color: '#fff', fontWeight: '700' }}>{creator.is_following ? 'Unfollow' : creator.follow_request_pending ? 'Requested · Cancel' : 'Follow'}</Text></Pressable><Pressable onPress={() => openProfile(creator.user_id)} style={{ flex: 1, minWidth: 0, minHeight: 42, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: CREATOR_PRIMARY, backgroundColor: 'transparent' }}><Text numberOfLines={1} style={{ color: CREATOR_PRIMARY, fontWeight: '700' }}>View channel</Text></Pressable></View></View>)}{!filteredCreators.length ? <Text style={{ color: mutedColor, padding: 12 }}>{discoverSearch.trim() ? 'No matching creator channels found.' : 'No creator channels in this category yet.'}</Text> : null}
        {discoverHasMore ? <Pressable disabled={discoverSearchBusy} onPress={loadMoreDiscoverCreators} style={[styles.secondaryAction,{borderColor:theme.colors.border,marginBottom:12}]}><Text style={{color:textColor,fontWeight:'700'}}>{discoverSearchBusy?'Loading…':'Load more creators'}</Text></Pressable> : null}
        <Text style={[styles.sectionTitle,{color:textColor,marginTop:14,marginBottom:10}]}>Trending broadcasts</Text>{discoverPosts.map(post => <View key={post.id} style={card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={() => openProfile(post.creator_id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}><CreatorClickProfileAvatar userId={post.creator_id} token={authToken} size={40} name={post.display_name || post.name}/><Text style={[styles.cardTitle, { color: textColor }]}>{post.display_name || post.name || 'Creator'}</Text></Pressable>
            <Pressable disabled={busy} onPress={() => follow(discoverCreators.find(item=>Number(item.user_id)===Number(post.creator_id)) || { user_id: post.creator_id, is_following: false })} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>{discoverCreators.find(item=>Number(item.user_id)===Number(post.creator_id))?.is_following?'Following':discoverCreators.find(item=>Number(item.user_id)===Number(post.creator_id))?.follow_request_pending?'Requested · Cancel':'Follow'}</Text></Pressable>
          </View>
          <Text style={[styles.postBody, { color: textColor }]}>{post.body}</Text>
          {<CreatorClickMediaCarousel items={post.media || []} postId={post.id} token={authToken}/>}

          <CreatorClicksSocialControls post={post} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={react} onPostUpdated={updated=>setDiscoverPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item))} />
        </View>)}
      </ScrollView> : null}
      {tab === 'profile' ? <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={CREATOR_PRIMARY}/>} contentContainerStyle={styles.content}>
        {profile ? <>
          <View style={[card,{padding:0,overflow:'hidden',borderRadius:18}]}>
            <View style={{height:156,backgroundColor:theme.colors.panel,justifyContent:'flex-end'}}>
              {profile.background_path && authReady && authToken && !backgroundImageFailed ? <Image source={{uri:API_BASE_URL+'/v1/creator-clicks/profile-media?kind=background&user_id='+Number(profile.user_id),headers:{Authorization:'Bearer '+authToken}}} onLoad={()=>setBackgroundImageFailed(false)} onError={()=>setBackgroundImageFailed(true)} resizeMode="cover" style={{position:'absolute',width:'100%',height:156}}/> : <View style={{position:'absolute',width:'100%',height:156,backgroundColor:theme.colors.panel}}/>}
              <View style={{alignSelf:'flex-end',margin:12,backgroundColor:'rgba(16,33,61,0.72)',paddingHorizontal:10,paddingVertical:6,borderRadius:9}}><Text style={{color:'#fff',fontSize:11,fontWeight:'700'}}>CREATOR CHANNEL</Text></View>
            </View>
            <View style={{padding:16}}>
              <View style={{flexDirection:'row',alignItems:'flex-end',marginTop:-48,marginBottom:12}}>
                <View style={{padding:3,borderRadius:42,backgroundColor:theme.colors.surface || theme.colors.background,borderWidth:1,borderColor:theme.colors.border}}><CreatorClickProfileAvatar key={profile.channel_avatar_path || 'channel-avatar'} userId={profile.user_id} token={authToken} size={76} name={profile.channel_name || profile.display_name}/></View>
                <View style={{flex:1,alignItems:'flex-end',paddingBottom:5}}>
                  {Number(profile.user_id)===Number(user?.id) ? <Pressable onPress={()=>{setChannelName(profile.channel_name || '');setChannelBio(profile.bio || '');navigateTo('edit');}} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,paddingHorizontal:16}]}><Text style={styles.primaryText}>Edit Profile</Text></Pressable> : <Pressable disabled={busy} onPress={()=>follow({user_id:profile.user_id,is_following:profile.is_following,follow_request_pending:profile.follow_request_pending})} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,paddingHorizontal:16}]}><Text style={styles.primaryText}>{profile.is_following?'Following':profile.follow_request_pending?'Requested · Cancel':'Follow'}</Text></Pressable>}
                </View>
              </View>
              <Text style={[styles.channelName,{color:textColor}]}>{profile.channel_name || profile.display_name}</Text>
              <Text style={{color:mutedColor,fontSize:12,marginTop:3}}>{profile.category || 'Creator'}{profile.badge ? ' · '+profile.badge+' creator' : ''}</Text>
              <Text style={{color:textColor,lineHeight:21,marginTop:10}}>{profile.bio || 'This creator has not added a channel description yet.'}</Text>
              <View style={styles.statsRow}>
                <View style={[styles.statTile,{backgroundColor:theme.colors.panel}]}><Text style={[styles.statValue,{color:textColor}]}>{profile.follower_count ?? 0}</Text><Text style={{color:mutedColor,fontSize:11}}>Followers</Text></View>
                <View style={[styles.statTile,{backgroundColor:theme.colors.panel}]}><Text style={[styles.statValue,{color:textColor}]}>{profile.post_count ?? 0}</Text><Text style={{color:mutedColor,fontSize:11}}>Broadcasts</Text></View>
                <View style={[styles.statTile,{backgroundColor:theme.colors.panel}]}><Text style={[styles.statValue,{color:textColor}]}>{analyticsData ? analyticsData.total_views : '—'}</Text><Text style={{color:mutedColor,fontSize:11}}>Total views</Text></View>
              </View>
              {Number(profile.user_id)===Number(user?.id) ? <View style={{flexDirection:'row',gap:8,marginTop:14}}>
                <Pressable onPress={()=>navigateTo('composer')} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,flex:1}]}><Text style={styles.primaryText}>＋ Create Broadcast</Text></Pressable>
                <Pressable onPress={()=>navigateTo('settings')} style={[styles.secondaryAction,{borderColor:theme.colors.border}]}><Text style={{color:textColor,fontWeight:'700'}}>Settings</Text></Pressable>
              </View> : null}
            </View>
          </View>
          {Number(profile.user_id)===Number(user?.id) ? <CreatorClicksCommunityManager userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onOpenPost={openSavedBroadcast} onCommunityChanged={count=>setProfile(current=>current?{...current,follower_count:count}:current)} /> : null}
          {Number(profile.user_id)===Number(user?.id) ? <Pressable onPress={()=>{navigateTo('dashboard');loadAnalytics(30);}} style={[card,styles.dashboardCard]}>
            <View style={{flex:1}}><Text style={[styles.cardTitle,{color:textColor}]}>Creator Dashboard</Text><Text style={{color:mutedColor,fontSize:12,marginTop:4}}>Channel performance and audience insights</Text></View><Text style={{color:CREATOR_PRIMARY,fontSize:22}}>›</Text>
          </Pressable> : null}
          <View style={styles.profileTabs}>
            {['broadcasts','media','about'].map(value=><Pressable key={value} onPress={()=>setProfileSection(value)} style={[styles.profileTab,{borderBottomColor:profileSection===value?CREATOR_PRIMARY:'transparent'}]}><Text style={{color:profileSection===value?CREATOR_PRIMARY:mutedColor,fontWeight:'700',textTransform:'capitalize'}}>{value}</Text></Pressable>)}
          </View>
          {profileSection==='about' ? <View style={[card,{marginTop:12}]}><Text style={[styles.cardTitle,{color:textColor}]}>About this channel</Text><Text style={{color:mutedColor,marginTop:8,lineHeight:21}}>{profile.bio || 'No channel description has been added.'}</Text><Text style={{color:mutedColor,fontSize:12,marginTop:12}}>Category · {profile.category || 'Creator'}</Text></View> : null}
          {(profileSection==='broadcasts' ? posts : posts.filter(post=>(post.media || []).length>0)).map(post=><View key={post.id} style={[card,styles.broadcastCard]}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:mutedColor,fontSize:11}}>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</Text>{Number(post.creator_id)===Number(user?.id)?<Pressable disabled={busy} onPress={()=>deletePost(post)}><Text style={{color:'#dc2626',fontWeight:'700'}}>Delete</Text></Pressable>:null}</View>
            {post.body ? <Text style={[styles.postBody,{color:textColor}]}>{post.body}</Text>:null}
            {<CreatorClickMediaCarousel items={post.media || []} postId={post.id} token={authToken}/>}

            <CreatorClicksSocialControls post={post} userId={user?.id} colors={{text:textColor,muted:mutedColor,border:theme.colors.border,panel:theme.colors.panel}} onReact={react} onPostUpdated={updated=>setPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item))} />
          </View>)}
          {profileSection!=='about' && !(profileSection==='media'?posts.some(post=>(post.media || []).length>0):posts.length>0) ? <Text style={{color:mutedColor,textAlign:'center',padding:22}}>No {profileSection==='media'?'media':'broadcasts'} published yet.</Text>:null}
          {profileHasMore && profileSection!=='about' ? <Pressable disabled={busy} onPress={loadMoreProfilePosts} style={[styles.secondaryAction,{borderColor:theme.colors.border,alignItems:'center',marginBottom:12}]}><Text style={{color:textColor,fontWeight:'700'}}>Load more broadcasts</Text></Pressable>:null}
          {profile.channel_recovery_incomplete ? <Text style={{color:'#9a3412',marginBottom:8}}>This is a legacy channel. Some older posts, followers or media may have been removed before recovery was introduced.</Text>:null}
        </> : (recovery?.status==='recoverable' ? <View style={[card,{backgroundColor:theme.colors.panel}]}><Text style={[styles.cardTitle,{color:textColor}]}>Your channel is scheduled for permanent deletion</Text><Text style={{color:mutedColor,marginVertical:10}}>You have {recovery.days_remaining ?? 0} days remaining to restore your channel.</Text><Pressable disabled={busy} onPress={restoreChannel} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY}]}><Text style={styles.primaryText}>Restore my channel</Text></Pressable></View> : <View style={card}><Text style={[styles.cardTitle,{color:textColor}]}>Start your creator journey</Text><Text style={{color:mutedColor,marginTop:6}}>Create a channel to publish broadcasts and grow your audience.</Text><TextInput value={channelName} onChangeText={setChannelName} maxLength={100} placeholder="Choose your channel name" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border}]}/><TextInput value={channelBio} onChangeText={setChannelBio} maxLength={300} multiline placeholder="Describe your channel (up to 300 characters)" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border}]}/><Pressable disabled={busy} onPress={createProfile} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:10}]}><Text style={styles.primaryText}>Create my channel</Text></Pressable></View>)}
      </ScrollView> : null}
      {tab === 'edit' && profile ? <ScrollView contentContainerStyle={styles.content}>
        <View style={[card,{padding:18}]}>
          <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Edit Profile</Text><View style={{width:34}}/></View>
          <Text style={{color:mutedColor,fontSize:12,marginBottom:6}}>Channel cover image</Text>
          <View style={{height:130,borderRadius:14,overflow:'hidden',backgroundColor:theme.colors.panel,justifyContent:'center',alignItems:'center'}}>
            {pendingProfileMedia.background ? <Image source={{uri:pendingProfileMedia.background.uri}} style={{width:'100%',height:'100%'}} resizeMode="cover"/> : profile.background_path && authReady && authToken && !backgroundImageFailed ? <Image source={{uri:API_BASE_URL+'/v1/creator-clicks/profile-media?kind=background&user_id='+Number(profile.user_id),headers:{Authorization:'Bearer '+authToken}}} onLoad={()=>setBackgroundImageFailed(false)} onError={()=>setBackgroundImageFailed(true)} style={{width:'100%',height:'100%'}} resizeMode="cover"/> : <Text style={{color:mutedColor}}>No cover image selected</Text>}<Pressable onPress={()=>chooseProfilePicture('background')} style={{position:'absolute',right:10,bottom:10,backgroundColor:'rgba(16,33,61,0.82)',borderRadius:10,paddingHorizontal:10,paddingVertical:7}}><Text style={{color:'#fff',fontWeight:'700'}}>📷 Change cover</Text></Pressable>
          </View>
          <Pressable onPress={()=>chooseProfilePicture('background')} style={[styles.secondaryAction,{borderColor:theme.colors.border,marginTop:8}]}><Text style={{color:textColor,fontWeight:'700'}}>Change Cover Image</Text></Pressable>{profile.background_path && !pendingProfileMedia.background ? <Pressable onPress={()=>removeProfilePicture('background')} style={{marginTop:8}}><Text style={{color:'#dc2626',fontWeight:'700'}}>Remove cover image</Text></Pressable>:null}
          {pendingProfileMedia.background ? <View style={{flexDirection:'row',gap:8,marginTop:8}}><Pressable onPress={()=>cancelProfilePicture('background')} style={[styles.secondaryAction,{borderColor:theme.colors.border,flex:1}]}><Text style={{color:textColor}}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={()=>saveProfilePicture('background')} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,flex:1}]}><Text style={styles.primaryText}>Save Cover</Text></Pressable></View>:null}
          <View style={{flexDirection:'row',alignItems:'center',gap:12,marginTop:18}}>
            <CreatorClickProfileAvatar userId={profile.user_id} token={authToken} size={68} name={profile.channel_name || profile.display_name}/>
            <View style={{flex:1}}><Text style={{color:textColor,fontWeight:'700'}}>Channel profile picture</Text><Pressable onPress={()=>chooseProfilePicture('channel')}><Text style={{color:CREATOR_PRIMARY,marginTop:5,fontWeight:'700'}}>Change profile picture</Text></Pressable>{profile.channel_avatar_path && !pendingProfileMedia.channel ? <Pressable onPress={()=>removeProfilePicture('channel')} style={{marginTop:5}}><Text style={{color:'#dc2626',fontWeight:'700'}}>Remove profile picture</Text></Pressable>:null}</View>
          </View>
          {pendingProfileMedia.channel ? <View style={{flexDirection:'row',gap:8,marginTop:8}}><Pressable onPress={()=>cancelProfilePicture('channel')} style={[styles.secondaryAction,{borderColor:theme.colors.border,flex:1}]}><Text style={{color:textColor}}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={()=>saveProfilePicture('channel')} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,flex:1}]}><Text style={styles.primaryText}>Save Picture</Text></Pressable></View>:null}
          <Text style={{color:textColor,fontWeight:'700',marginTop:20}}>Channel name</Text><TextInput value={channelName} onChangeText={setChannelName} maxLength={100} placeholder={profile.channel_name || 'Channel name'} placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border,minHeight:48}]}/>
          <Text style={{color:textColor,fontWeight:'700'}}>Description</Text><TextInput value={channelBio} onChangeText={setChannelBio} maxLength={300} multiline placeholder="Describe your channel" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border}]}/>
          <Text style={{color:mutedColor,textAlign:'right',fontSize:11}}>{Array.from(channelBio).length}/300</Text>
          <Pressable disabled={busy} onPress={saveChannelProfile} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:14}]}><Text style={styles.primaryText}>Save Changes</Text></Pressable>
        </View>
      </ScrollView> : null}
      {tab === 'dashboard' && profile ? <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>loadAnalytics(dashboardRange)} tintColor={CREATOR_PRIMARY}/>} contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Creator Dashboard</Text><View style={{width:34}}/></View>
        <View style={styles.rangeRow}>{['7','30','90'].map(value=><Pressable key={value} disabled={analyticsLoading} onPress={()=>loadAnalytics(value)} style={[styles.rangeButton,{backgroundColor:dashboardRange===value?CREATOR_PRIMARY:theme.colors.panel,borderColor:theme.colors.border,opacity:analyticsLoading?0.6:1}]}><Text style={{color:dashboardRange===value?'#fff':textColor,fontWeight:'700'}}>{value} days</Text></Pressable>)}</View>
        {analyticsError ? <Text style={styles.error}>{analyticsError}</Text> : null}
        {analyticsLoading ? <ActivityIndicator color={CREATOR_PRIMARY} style={{marginVertical:14}}/> : null}
        <View style={styles.dashboardGrid}>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>Total followers</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData?.total_followers ?? profile.follower_count ?? 0}</Text></View>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>Total views</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData ? analyticsData.total_views : '—'}</Text></View>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>Engagement rate</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData?.engagement_rate == null ? '—' : analyticsData.engagement_rate+'%'}</Text></View>
          <View style={[card,styles.dashboardMetric]}><Text style={{color:mutedColor,fontSize:12}}>New followers · {dashboardRange}d</Text><Text style={[styles.dashboardValue,{color:textColor}]}>{analyticsData ? analyticsData.follower_growth : '—'}</Text></View>
        </View>
        {analyticsData ? <View style={[card,{padding:16}]}><Text style={[styles.cardTitle,{color:textColor}]}>Performance · last {dashboardRange} days</Text><Text style={{color:mutedColor,marginTop:8}}>{analyticsData.period_views} views · {analyticsData.period_reactions} reactions</Text></View> : null}
        <View style={[card,{padding:16}]}><Text style={[styles.cardTitle,{color:textColor}]}>Recent broadcast performance</Text>
          {analyticsData?.recent_broadcasts?.length ? analyticsData.recent_broadcasts.map(item=><View key={item.id} style={{paddingVertical:10,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:theme.colors.border}}><Text numberOfLines={2} style={{color:textColor,fontWeight:'700'}}>{item.body || (item.content_type==='video'?'Video broadcast':'Image broadcast')}</Text><Text style={{color:mutedColor,fontSize:12,marginTop:4}}>{item.view_count} views · {item.reaction_count} reactions</Text></View>) : <Text style={{color:mutedColor,marginTop:8}}>{analyticsData ? 'No broadcasts in this period.' : 'Performance data will appear when analytics are loaded.'}</Text>}
        </View>
        <View style={[card,{padding:16}]}><Text style={[styles.cardTitle,{color:textColor}]}>Audience insights</Text><Text style={{color:mutedColor,lineHeight:20,marginTop:8}}>Audience demographics and detailed audience insights are not available yet. No audience characteristics are inferred or displayed.</Text></View>
      </ScrollView> : null}
      {tab === 'settings' && profile ? <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Channel Settings</Text><View style={{width:34}}/></View>
        <View style={card}><Text style={[styles.cardTitle,{color:textColor}]}>Channel preferences</Text><Text style={{color:mutedColor,marginTop:6}}>Manage your Creator Clicks channel profile and content.</Text><Pressable onPress={()=>{setChannelName(profile.channel_name || '');setChannelBio(profile.bio || '');navigateTo('edit');}} style={[styles.secondaryAction,{borderColor:theme.colors.border,marginTop:14}]}><Text style={{color:textColor,fontWeight:'700'}}>Edit Profile</Text></Pressable></View>
        <View style={[card,{borderColor:'#ef4444'}]}><Text style={{color:'#dc2626',fontWeight:'800'}}>Danger Zone</Text><Text style={{color:mutedColor,marginVertical:8}}>Deleting your channel hides it immediately. It can be restored for 30 days before permanent cleanup.</Text><Pressable disabled={busy} onPress={deleteChannel} style={[styles.secondaryAction,{borderColor:'#ef4444'}]}><Text style={{color:'#dc2626',fontWeight:'800'}}>Delete Channel</Text></Pressable></View>
      </ScrollView> : null}
      {tab === 'composer' && profile ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={[card,{padding:16}]}>
          <View style={styles.subHeader}><Pressable onPress={goBack}><Text style={{color:CREATOR_PRIMARY,fontWeight:'700'}}>‹ Back</Text></Pressable><Text style={[styles.cardTitle,{color:textColor}]}>Create Broadcast</Text><View style={{width:34}}/></View>
          <TextInput multiline value={body} onChangeText={setBody} maxLength={300} placeholder="What would you like to share with your audience?" placeholderTextColor={mutedColor} style={[styles.input,{color:textColor,borderColor:theme.colors.border,minHeight:120}]}/>
          <Text style={{color:mutedColor,textAlign:'right',fontSize:11}}>{Array.from(body).length}/300 characters</Text>
          <View style={styles.reactions}>{['text','image','video'].map(type=><Pressable key={type} onPress={()=>{setMediaType(type);setAssets([]);if(type!=='text')pickMedia(type);}} style={[styles.reaction,{borderColor:mediaType===type?CREATOR_PRIMARY:theme.colors.border}]}><Text style={{color:textColor}}>{type==='text'?'Text':type==='image'?'Add images':'Add videos'}</Text></Pressable>)}</View>
          {assets.map((asset,index)=><View key={asset.uri || index} style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:10}}>{mediaType==='image'?<Image source={{uri:asset.uri}} style={{width:76,height:76,borderRadius:10}} resizeMode="cover"/>:<CreatorClickVideo uri={asset.uri} token="" preview/>}<Text numberOfLines={1} style={{color:mutedColor,flex:1}}>{asset.fileName || 'Selected media'}</Text><Pressable onPress={()=>setAssets(current=>current.filter((_,i)=>i!==index))}><Text style={{color:'#dc2626'}}>Remove</Text></Pressable></View>)}
          <Text style={{color:mutedColor,fontSize:11,marginTop:10}}>{mediaType==='image'?'Up to 5 images · 10 MB each':mediaType==='video'?'Up to 3 videos · maximum 60 seconds each':'Text broadcast'} · 24-hour feed visibility</Text>
          <View style={{marginTop:12,padding:12,borderRadius:12,backgroundColor:theme.colors.panel,borderWidth:1,borderColor:theme.colors.border}}>
            <Text style={{color:textColor,fontWeight:'800',marginBottom:8}}>Post audience and interaction permissions</Text>
            <Pressable disabled={busy} onPress={()=>setPublishAudience(value=>value==='public'?'followers':value==='followers'?'private':'public')} style={{paddingVertical:9,borderBottomWidth:0.5,borderBottomColor:theme.colors.border}}><Text style={{color:textColor}}>Audience: {publishAudience==='public'?'Public':publishAudience==='followers'?'Followers':'Private · only me'} · Change</Text></Pressable>
            {Object.entries(publishPolicies).map(([key,value])=><Pressable key={key} disabled={busy} onPress={()=>setPublishPolicies(current=>({...current,[key]:value==='everyone'?'followers':value==='followers'?'disabled':'everyone'}))} style={{paddingVertical:9,borderBottomWidth:0.5,borderBottomColor:theme.colors.border}}><Text style={{color:textColor}}>{key.replace('_policy','').replace(/^./,s=>s.toUpperCase())}: {value==='everyone'?'Everyone who can view':value==='followers'?'Followers only':'Disabled'} · Change</Text></Pressable>)}
          </View>
          <Pressable disabled={busy || (mediaType==='text'?!body.trim():!assets.length)} onPress={publish} style={[styles.primary,{backgroundColor:CREATOR_PRIMARY,marginTop:14}]}><Text style={styles.primaryText}>{busy?'Publishing…':'Publish Broadcast'}</Text></Pressable>
          <Text style={{color:mutedColor,fontSize:11,marginTop:10}}>Draft saving and link attachments are not available yet.</Text>
        </View>
      </ScrollView> : null}
      <Text style={[styles.footer, { color: mutedColor }]}>Creator Clicks is separate from Chats and Moments. Live Streaming is not available yet.</Text>
      <Modal visible={!!editingPost} transparent animationType="fade" onRequestClose={()=>setEditingPost(null)}><View style={{flex:1,backgroundColor:'rgba(0,0,0,0.55)',justifyContent:'center',padding:22}}><View style={{backgroundColor:theme.colors.panel,borderRadius:16,padding:18}}><Text style={{fontSize:18,fontWeight:'800',color:textColor,marginBottom:12}}>Edit broadcast</Text><TextInput value={editBody} onChangeText={setEditBody} multiline maxLength={300} placeholder="Write a caption" placeholderTextColor={mutedColor} style={{minHeight:110,textAlignVertical:'top',borderWidth:1,borderColor:theme.colors.border,borderRadius:10,padding:12,color:textColor}}/><Text style={{fontSize:11,color:mutedColor,textAlign:'right',marginTop:5}}>{editBody.length}/300</Text><View style={{flexDirection:'row',justifyContent:'flex-end',gap:10,marginTop:16}}><Pressable onPress={()=>setEditingPost(null)} style={{padding:11}}><Text style={{color:textColor,fontWeight:'700'}}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={saveEditedPost} style={{backgroundColor:CREATOR_PRIMARY,borderRadius:9,paddingHorizontal:16,paddingVertical:11,opacity:busy?0.6:1}}><Text style={{color:'#fff',fontWeight:'800'}}>{busy?'Saving…':'Save changes'}</Text></Pressable></View></View></View></Modal>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { minHeight: 62, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,120,237,0.08)' },
  back: { fontSize: 16, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '800' },
  tabs: { paddingHorizontal: 14, paddingVertical: 8, gap: 8, alignItems: 'center' },
  tab: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 999, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  tabLabel: { fontSize: 13, lineHeight: 19, includeFontPadding: false, fontWeight: '700', textAlign: 'center' },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  storyRail: { gap: 12, paddingVertical: 2, paddingRight: 8 },
  storyItem: { width: 68, alignItems: 'center' },
  storyRing: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, padding: 2, alignItems: 'center', justifyContent: 'center' },
  addStory: { opacity: 0.9 },
  broadcastCard: { padding: 14, borderRadius: 16, shadowColor: '#10213D', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: {width:0,height:4}, elevation: 2 },
  broadcastActions: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, paddingHorizontal: 18, borderRadius: 18 },
  suggestedCreator: { borderWidth: 1, borderRadius: 12, padding: 10, alignItems: 'center', minWidth: 104 },
  livePill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginTop: 18 },

  comingSoon: { opacity: 0.65 },
  content: { padding: 12, paddingTop: 8, paddingBottom: 28 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  channelName: {fontSize:23,fontWeight:'900',letterSpacing:-0.4},
  statsRow: {flexDirection:'row',gap:8,marginTop:16},
  statTile: {flex:1,minWidth:0,borderRadius:12,padding:10,alignItems:'center'},
  statValue: {fontSize:19,fontWeight:'900'},
  secondaryAction: {borderWidth:1,borderRadius:11,paddingHorizontal:14,paddingVertical:11,alignItems:'center',justifyContent:'center'},
  dashboardCard: {flexDirection:'row',alignItems:'center',marginTop:12},
  profileTabs: {flexDirection:'row',borderBottomWidth:1,borderBottomColor:'#94a3b8',marginTop:16},
  profileTab: {flex:1,alignItems:'center',paddingVertical:12,borderBottomWidth:2},
  subHeader: {flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:16},
  rangeRow: {flexDirection:'row',gap:8,marginBottom:12},
  dashboardGrid: {flexDirection:'row',flexWrap:'wrap',gap:8},
  dashboardMetric: {width:'48%',flexGrow:1,padding:14},
  rangeButton: {flex:1,borderWidth:1,borderRadius:10,paddingVertical:10,alignItems:'center'},
  dashboardValue: {fontSize:26,fontWeight:'900',marginTop:5},
  input: { minHeight: 90, borderWidth: 1, borderRadius: 10, padding: 12, textAlignVertical: 'top', marginVertical: 10 },
  primary: { padding: 12, borderRadius: 10, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  postBody: { fontSize: 15, lineHeight: 22, marginVertical: 10 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reaction: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 6 },
  creatorRow: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  smallButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  error: { color: '#b91c1c', backgroundColor: '#fef2f2', margin: 12, padding: 10, borderRadius: 8 },
  footer: { padding: 12, fontSize: 11, textAlign: 'center' },
});
>>>>>>> END CONFLICT — manually reconcile both versions
