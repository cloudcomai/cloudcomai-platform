import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { ApiRoute } from '@cloudcomai/api-client';
import { API_BASE_URL, platformApi, sessionManager, uploadMobileFile } from '../services/platform';
import { resolveChatTheme } from '../services/chatTheme';

const reactions = ['👍','❤️','😂','🔥','👏','😍','😮','😢'];

function CreatorClickVideo({ uri, token, preview = false }) {
  const player = useVideoPlayer({ uri, headers: token ? { Authorization: 'Bearer ' + token } : {} }, instance => { instance.loop = false; });
  return <VideoView player={player} style={{ width: preview ? 160 : '100%', height: preview ? 100 : 240, borderRadius: 10, marginVertical: 8 }} nativeControls contentFit="contain" />;
}

function CreatorClickMedia({ item, postId, token }) {
  const uri = API_BASE_URL + '/v1/creator-clicks/media?post_id=' + Number(postId) + '&file=' + encodeURIComponent(item.filename);
  if (item.type === 'video') return <CreatorClickVideo uri={uri} token={token} />;
  return <Image source={{ uri, headers: token ? { Authorization: 'Bearer ' + token } : {} }} resizeMode="contain" style={{ width: '100%', height: 260, borderRadius: 10, marginVertical: 8 }} />;
}

export default function CreatorClicksScreen({ user, themeSettings, onBack }) {
  const theme = resolveChatTheme(themeSettings);
  const [tab, setTab] = useState('feed');
  const [posts, setPosts] = useState([]);
  const [creators, setCreators] = useState([]);
  const [discoverPosts, setDiscoverPosts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [body, setBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const [channelBio, setChannelBio] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [assets, setAssets] = useState([]);
  const [authToken, setAuthToken] = useState('');
  const [pendingProfilePicture, setPendingProfilePicture] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
      setCreators(directory?.data?.creators || []);
      setDiscoverPosts(discover?.data?.posts || []);
      setProfile(own?.data?.profile || null);
    } catch (e) {
      try {
        const [feed, directory, discover] = await Promise.all([platformApi.listCreatorClicksFeed(), platformApi.listCreatorDirectory(), platformApi.listCreatorClicksDiscoverFeed()]);
        setPosts(feed?.data?.posts || []);
        setCreators(directory?.data?.creators || []);
        setDiscoverPosts(discover?.data?.posts || []);
      } catch (inner) { setError(inner?.message || e?.message || 'Unable to load Creator Clicks.'); }
    }
  }, [user?.id]);

  useEffect(() => { load(); sessionManager.getToken().then(value => setAuthToken(value || '')).catch(() => {}); }, [load]);

  const chooseProfilePicture = async kind => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.9 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (Number(asset.fileSize || asset.size || 0) > 5 * 1024 * 1024) throw new Error('Creator profile pictures must be 5 MB or smaller.');
      setPendingProfilePicture({ asset, kind });
      setError('');
    } catch (e) { setError(e.message || 'Unable to select the creator picture.'); }
  };

  const saveProfilePicture = async () => {
    if (!pendingProfilePicture || busy) return;
    const { asset, kind } = pendingProfilePicture;
    setBusy(true); setError('');
    try {
      await uploadMobileFile(ApiRoute.CREATOR_CLICKS_PROFILE_UPLOAD, { ...asset, size: asset.fileSize || asset.size }, {
        fieldName: 'file',
        fallbackName: 'creator-profile.jpg',
        fallbackMime: 'image/jpeg',
        maxBytes: 5 * 1024 * 1024,
        multipartPartMode: 'expo-file',
        parameters: { kind },
      });
      setPendingProfilePicture(null);
      await openProfile(Number(user?.id));
    } catch (e) { setError(e.message || 'Unable to update the creator picture.'); }
    finally { setBusy(false); }
  };

  const pickMedia = async nextType => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: nextType === 'image' ? ['images'] : ['videos'],
        allowsMultipleSelection: nextType === 'image',
        selectionLimit: nextType === 'image' ? 5 : 1,
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.length) return;
      if (nextType === 'image') {
        if (result.assets.length > 5) throw new Error('Choose no more than 5 images per post.');
        if (result.assets.some(item => Number(item.fileSize || item.size || 0) > 10 * 1024 * 1024)) throw new Error('Each image must be 10 MB or smaller.');
      } else {
        const duration = Number(result.assets[0].duration || 0) / 1000;
        if (!duration || duration > 160) throw new Error('Videos must be 160 seconds or shorter.');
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
        await platformApi.publishCreatorClick(body.trim());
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
        await platformApi.publishCreatorClickMedia({ content_type: mediaType, body: body.trim(), media: uploaded });
      }
      setBody('');
      setAssets([]);
      setMediaType('text');
      await load();
      await openProfile(Number(user?.id));
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to publish this broadcast.'); }
    finally { setBusy(false); }
  };

  const follow = async creator => {
    setBusy(true); setError('');
    try {
      if (creator.is_following) await platformApi.unfollowCreator(creator.user_id);
      else await platformApi.followCreator(creator.user_id);
      await load();
    } catch (e) { setError(e.message || 'Unable to update your follow.'); }
    finally { setBusy(false); }
  };

  const react = async (post, reaction) => {
    try { await platformApi.reactToCreatorClick(post.id, reaction); await load(); }
    catch (e) { setError(e.message || 'Unable to save reaction.'); }
  };

  const openProfile = async creatorId => {
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(creatorId);
      setProfile(result?.data?.profile || null);
      setPosts(result?.data?.posts || []);
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to open creator profile.'); }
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

  const deleteChannel = () => {
    if (Number(profile?.user_id) !== Number(user?.id)) return;
    const channelName = profile?.channel_name || profile?.display_name || 'your channel';
    Alert.alert('Delete Creator Clicks channel?', 'This permanently removes "' + channelName + '" and its posts and followers. Your CloudComAI account, login, chats, contacts and Moments will remain unchanged.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Channel', style: 'destructive', onPress: async () => {
        setBusy(true); setError('');
        try {
          await platformApi.deleteCreatorClicksChannel();
          setProfile(null);
          setPosts([]);
          await load();
          setTab('profile');
        } catch (e) { setError(e.message || 'Unable to delete your Creator Clicks channel.'); }
        finally { setBusy(false); }
      } },
    ]);
  };

  const card = [styles.card, { backgroundColor: theme.colors.surface || theme.colors.panel || theme.colors.background, borderColor: theme.colors.border }];
  const textColor = theme.colors.text;
  const mutedColor = theme.colors.secondary || '#64748b';

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: theme.colors.background }]} edges={['top','bottom','left','right']}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to chats"><Text style={[styles.back, { color: theme.colors.accent }]}>‹ Back</Text></Pressable>
        <Text style={[styles.heading, { color: textColor }]}>Creator Clicks</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {['feed','discover','profile'].map(value => <Pressable key={value} onPress={() => { setTab(value); if (value !== 'profile') load(); if (value === 'profile') openProfile(Number(user?.id)); }} style={[styles.tab, { borderColor: tab === value ? theme.colors.accent : theme.colors.border, backgroundColor: tab === value ? theme.colors.panel : 'transparent' }]}><Text style={{ color: textColor, fontWeight: '700' }}>{value === 'feed' ? 'Following feed' : value === 'discover' ? 'Discover' : 'My channel'}</Text></Pressable>)}
        <View style={[styles.tab, styles.comingSoon]}><Text style={{ color: mutedColor, fontWeight: '700' }}>Live Streaming · Coming Soon</Text></View>
      </ScrollView>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {busy ? <ActivityIndicator color={theme.colors.accent} style={{ marginVertical: 10 }} /> : null}
      {tab === 'feed' ? <ScrollView contentContainerStyle={styles.content}>
        {posts.map(post => <View key={post.id} style={card}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Image source={{ uri: API_BASE_URL + '/v1/creator-clicks/profile-media?kind=creator&user_id=' + Number(post.creator_id), headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} }} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.panel }} /><Text style={[styles.cardTitle, { color: textColor }]}>{post.display_name || post.name || 'Creator'}</Text></View><Text style={[styles.postBody, { color: textColor }]}>{post.body}</Text>{(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} token={authToken} />)}<View style={styles.reactions}>{reactions.map(item => <Pressable key={item} onPress={() => react(post, item)} style={[styles.reaction, { borderColor: theme.colors.border }]}><Text>{item}</Text></Pressable>)}</View><Text style={{ color: mutedColor, marginTop: 8 }}>{post.reaction_count || 0} reactions · {post.view_count || 0} views</Text></View>)}
        {!posts.length ? <Text style={{ color: mutedColor, padding: 16 }}>No broadcasts yet. Discover and follow creators.</Text> : null}
      </ScrollView> : null}
      {tab === 'discover' ? <ScrollView contentContainerStyle={styles.content}>{creators.map(creator => <View key={creator.user_id} style={[card, styles.creatorRow]}><Image source={{ uri: API_BASE_URL + '/v1/creator-clicks/profile-media?kind=creator&user_id=' + Number(creator.user_id), headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.panel }} /><View style={{ flex: 1 }}><Text style={[styles.cardTitle, { color: textColor }]}>{creator.display_name}</Text><Text style={{ color: mutedColor }}>{creator.bio || creator.category} · {creator.follower_count} followers</Text></View><Pressable onPress={() => follow(creator)} disabled={busy || Number(creator.user_id) === Number(user?.id)} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>{creator.is_following ? 'Following' : 'Follow'}</Text></Pressable><Pressable disabled={!creator.is_following && Number(creator.user_id) !== Number(user?.id)} onPress={() => openProfile(creator.user_id)} style={[styles.smallButton, { borderColor: theme.colors.border, opacity: creator.is_following || Number(creator.user_id) === Number(user?.id) ? 1 : 0.55 }]}><Text style={{ color: textColor }}>{creator.is_following || Number(creator.user_id) === Number(user?.id) ? "View" : "Follow to view"}</Text></Pressable></View>)}{!creators.length && !discoverPosts.length ? <Text style={{ color: mutedColor, padding: 16 }}>No creator channels are available yet.</Text> : null}
        {discoverPosts.map(post => <View key={post.id} style={card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={{ uri: API_BASE_URL + '/v1/creator-clicks/profile-media?kind=creator&user_id=' + Number(post.creator_id), headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} }} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.panel }} />
            <Text style={[styles.cardTitle, { color: textColor, flex: 1 }]}>{post.display_name || post.name || 'Creator'}</Text>
            <Pressable disabled={busy} onPress={() => follow({ user_id: post.creator_id, is_following: false })} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>Follow</Text></Pressable>
          </View>
          <Text style={[styles.postBody, { color: textColor }]}>{post.body}</Text>
          {(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} token={authToken} />)}
          <Text style={{ color: mutedColor }}>{post.reaction_count || 0} reactions · {post.view_count || 0} views</Text>
        </View>)}
      </ScrollView> : null}
      {tab === 'profile' ? <ScrollView contentContainerStyle={styles.content}>
        <View style={card}>
          {profile ? <><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <Image source={{ uri: API_BASE_URL + '/v1/creator-clicks/profile-media?kind=creator&user_id=' + Number(profile.user_id), headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} }} style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.colors.panel }} />
            <Image source={{ uri: API_BASE_URL + '/v1/creator-clicks/profile-media?kind=channel&user_id=' + Number(profile.user_id), headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} }} style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: theme.colors.panel }} />
            {Number(profile.user_id) === Number(user?.id) ? <View style={{ flex: 1, gap: 8 }}>
              <Pressable onPress={() => chooseProfilePicture('creator')} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>Update creator picture</Text></Pressable>
              <Pressable onPress={() => chooseProfilePicture('channel')} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>Update channel picture</Text></Pressable>
            </View> : null}
          </View>{pendingProfilePicture ? <View style={[styles.card, { borderColor: theme.colors.border, marginBottom: 12 }]}>
            <Text style={{ color: textColor, fontWeight: '700', marginBottom: 8 }}>Preview {pendingProfilePicture.kind} picture</Text>
            <Image source={{ uri: pendingProfilePicture.asset.uri }} resizeMode="cover" style={{ width: 88, height: 88, borderRadius: pendingProfilePicture.kind === 'creator' ? 44 : 12, marginBottom: 8 }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable disabled={busy} onPress={() => setPendingProfilePicture(null)} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>Cancel</Text></Pressable>
              <Pressable disabled={busy} onPress={saveProfilePicture} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>Save picture</Text></Pressable>
            </View>
          </View> : null}<Text style={[styles.cardTitle, { color: textColor }]}>{profile.channel_name || profile.display_name}</Text><Text style={{ color: textColor, marginVertical: 8 }}>{profile.bio || 'Welcome to my Creator Clicks channel.'}</Text><Text style={{ color: mutedColor }}>{profile.follower_count} followers · {profile.post_count} broadcasts {profile.badge ? '· ' + profile.badge + ' milestone' : ''}</Text>{Number(profile.user_id) === Number(user?.id) ? <Pressable disabled={busy} onPress={deleteChannel} style={[styles.smallButton, { borderColor: '#dc2626', marginTop: 12 }]}><Text style={{ color: '#dc2626', fontWeight: '700' }}>Delete Channel</Text></Pressable> : null}</> : <><Text style={{ color: textColor }}>You have not created your Creator Clicks channel yet.</Text><TextInput value={channelName} onChangeText={setChannelName} maxLength={100} placeholder="Choose your channel name" placeholderTextColor={mutedColor} style={[styles.input, { color: textColor, borderColor: theme.colors.border }]} /><TextInput value={channelBio} onChangeText={setChannelBio} maxLength={300} multiline placeholder="Describe your channel (up to 300 characters)" placeholderTextColor={mutedColor} style={[styles.input, { color: textColor, borderColor: theme.colors.border }]} /><Pressable disabled={busy} onPress={createProfile} style={[styles.primary, { backgroundColor: theme.colors.accent, marginTop: 12 }]}><Text style={styles.primaryText}>Create my channel</Text></Pressable></>}
        </View>
        {profile ? <View style={card}>
          <Text style={[styles.cardTitle, { color: textColor }]}>Publish a broadcast</Text>
          <View style={styles.reactions}>
            {['text','image','video'].map(type => <Pressable key={type} onPress={() => { setMediaType(type); setAssets([]); if (type !== 'text') pickMedia(type); }} style={[styles.reaction, { borderColor: mediaType === type ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: textColor }}>{type === 'text' ? 'Text' : type === 'image' ? 'Images' : 'Video'}</Text></Pressable>)}
          </View>
          <TextInput multiline value={body} onChangeText={setBody} maxLength={300} placeholder="Add a caption or description…" placeholderTextColor={mutedColor} style={[styles.input, { color: textColor, borderColor: theme.colors.border }]} />
          {mediaType !== 'text' ? <View style={{ marginBottom: 10 }}>
            <Pressable onPress={() => pickMedia(mediaType)} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: textColor }}>Choose {mediaType === 'image' ? 'images' : 'video'}</Text></Pressable>
            {assets.map((asset, index) => <View key={asset.uri || index} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
              {mediaType === 'image' ? <Image source={{ uri: asset.uri }} resizeMode="cover" style={{ width: 88, height: 88, borderRadius: 8 }} /> : <CreatorClickVideo uri={asset.uri} token="" preview />}
              <Text numberOfLines={1} style={{ color: mutedColor, flex: 1 }}>{asset.fileName || asset.uri?.split('/').pop() || 'Selected media'}</Text>
              <Pressable onPress={() => setAssets(current => current.filter((_, i) => i !== index))}><Text style={{ color: '#dc2626' }}>Remove</Text></Pressable>
            </View>)}
            <Text style={{ color: mutedColor, fontSize: 12 }}>{mediaType === 'image' ? 'Up to 5 images · 10 MB each' : 'One video · maximum 160 seconds'}</Text>
          </View> : null}
          <Text style={{ color: mutedColor, marginBottom: 10 }}>{Array.from(body).length}/300 characters · 24-hour feed · 90-day history</Text>
          <Pressable disabled={busy || (mediaType === 'text' ? !body.trim() : !assets.length)} onPress={publish} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>Publish</Text></Pressable>
        </View> : null}
        {posts.map(post => <View key={post.id} style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: mutedColor, fontSize: 12 }}>{post.created_at}</Text>
            {Number(post.creator_id) === Number(user?.id) ? <Pressable disabled={busy} onPress={() => deletePost(post)}><Text style={{ color: '#dc2626', fontWeight: '700' }}>Delete Post</Text></Pressable> : null}
          </View>
          <Text style={[styles.postBody, { color: textColor }]}>{post.body}</Text>
          {(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} token={authToken} />)}
          <Text style={{ color: mutedColor }}>{post.reaction_count || 0} reactions · {post.view_count || 0} views</Text>
        </View>)}
      </ScrollView> : null}
      <Text style={[styles.footer, { color: mutedColor }]}>Creator Clicks is separate from Chats and Moments. Live Streaming is not available yet.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  back: { fontSize: 16, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '800' },
  tabs: { paddingHorizontal: 12, paddingVertical: 12, gap: 8, alignItems: 'center' },
  tab: { paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderRadius: 12 },
  comingSoon: { opacity: 0.65 },
  content: { padding: 14, paddingBottom: 28 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  input: { minHeight: 90, borderWidth: 1, borderRadius: 10, padding: 12, textAlignVertical: 'top', marginVertical: 10 },
  primary: { padding: 12, borderRadius: 10, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  postBody: { fontSize: 15, lineHeight: 22, marginVertical: 10 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reaction: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 6 },
  creatorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  error: { color: '#b91c1c', backgroundColor: '#fef2f2', margin: 12, padding: 10, borderRadius: 8 },
  footer: { padding: 12, fontSize: 11, textAlign: 'center' },
});
