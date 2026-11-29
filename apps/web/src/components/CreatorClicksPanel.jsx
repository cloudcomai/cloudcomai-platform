import React, { useCallback, useEffect, useState } from 'react';
import { platformApi, fetchApiBlob } from '../services/platform';

const reactions = ['👍','❤️','😂','🔥','👏','😮','😢'];

function formatCreatorTimestamp(value) {
  if (!value) return '';
  const raw = String(value);
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}
const buttonStyle = { border: '1px solid #d7deeb', borderRadius: 10, padding: '9px 13px', background: '#fff', color: '#172033', cursor: 'pointer', fontWeight: 650 };
const cardStyle = { border: '1px solid #e2e8f0', borderRadius: 14, padding: 16, background: '#fff', marginBottom: 12 };

function CreatorClickAvatar({ userId, kind = 'channel', size = 42 }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    fetchApiBlob('v1/creator-clicks/profile-media', { user_id: userId, kind })
      .then(blob => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } })
      .catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [userId, kind]);
  return url
    ? <img src={url} alt={kind === 'channel' ? 'Channel picture' : 'Creator picture'} style={{ width: size, height: size, borderRadius: kind === 'channel' ? 10 : '50%', objectFit: 'cover', flexShrink: 0 }} />
    : <div aria-hidden="true" style={{ width: size, height: size, borderRadius: kind === 'channel' ? 10 : '50%', background: '#eaf0ff', display: 'grid', placeItems: 'center', color: '#3157d5', fontWeight: 800, flexShrink: 0 }}>C</div>;
}

function CreatorClickMedia({ item, postId }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setUrl('');
    setFailed(false);
    fetchApiBlob('v1/creator-clicks/media', { post_id: postId, file: item.filename })
      .then(blob => {
        if (!active || !blob) throw new Error('The media response was empty.');
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [postId, item.filename, attempt]);
  if (failed) return <div role="alert" style={{ padding: 14, margin: '8px 0', borderRadius: 10, background: '#fff7ed', color: '#9a3412' }}>This media could not be loaded. Check your connection or access permissions and try again. <button type="button" style={buttonStyle} onClick={() => setAttempt(value => value + 1)}>Retry</button></div>;
  if (!url) return <p role="status" style={{ color: '#64748b', padding: 12 }}>Loading media…</p>;
  return item.type === 'video'
    ? <video src={url} controls playsInline onError={() => setFailed(true)} style={{ width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 10 }} />
    : <img src={url} alt="Creator post" onError={() => setFailed(true)} style={{ display: 'block', width: '100%', maxHeight: 480, objectFit: 'contain', borderRadius: 10 }} />;
}

export default function CreatorClicksPanel({ user, close }) {
  const [tab, setTab] = useState('feed');
  const [posts, setPosts] = useState([]);
  const [profileCursor, setProfileCursor] = useState(0);
  const [profileHasMore, setProfileHasMore] = useState(false);
  const [creators, setCreators] = useState([]);
  const [discoverPosts, setDiscoverPosts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverSearchBusy, setDiscoverSearchBusy] = useState(false);
  const [body, setBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const [channelBio, setChannelBio] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [selectedMedia, setSelectedMedia] = useState([]);
  const [mediaPreviews, setMediaPreviews] = useState([]);
  const [channelAvatarUrl, setChannelAvatarUrl] = useState('');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState('');
  const [pendingProfileMedia, setPendingProfileMedia] = useState({});
  const [profileMediaErrors, setProfileMediaErrors] = useState({});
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
      setRecovery(own?.data?.recovery || null);
    } catch (e) {
      try {
        const [feed, directory, discover] = await Promise.all([platformApi.listCreatorClicksFeed(), platformApi.listCreatorDirectory(), platformApi.listCreatorClicksDiscoverFeed()]);
        setPosts(feed?.data?.posts || []);
        setCreators(directory?.data?.creators || []);
        setDiscoverPosts(discover?.data?.posts || []);
      } catch (inner) { setError(inner?.message || e?.message || 'Unable to load Creator Clicks.'); }
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let active = true;
    let channelObjectUrl = '';
    let backgroundObjectUrl = '';
    const loadPictures = async () => {
      setChannelAvatarUrl('');
      setBackgroundImageUrl('');
      if (!profile?.user_id) return;
      try {
        const blob = await fetchApiBlob('v1/creator-clicks/profile-media', { user_id: profile.user_id, kind: 'channel' });
        if (active && blob) { channelObjectUrl = URL.createObjectURL(blob); setChannelAvatarUrl(channelObjectUrl); }
      } catch { if (active) setChannelAvatarUrl(''); }
      try {
        const blob = await fetchApiBlob('v1/creator-clicks/profile-media', { user_id: profile.user_id, kind: 'background' });
        if (active && blob) { backgroundObjectUrl = URL.createObjectURL(blob); setBackgroundImageUrl(backgroundObjectUrl); }
        else if (active) setBackgroundImageUrl('');
      } catch { if (active) setBackgroundImageUrl(''); }
    };
    void loadPictures();
    return () => { active = false; if (channelObjectUrl) URL.revokeObjectURL(channelObjectUrl); if (backgroundObjectUrl) URL.revokeObjectURL(backgroundObjectUrl); };
  }, [profile?.user_id, profile?.avatar_path, profile?.channel_avatar_path, profile?.background_path]);

  const chooseProfilePicture = (event, kind) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setProfileMediaErrors(current => ({ ...current, [kind]: 'Images must be 5 MB or smaller.' }));
      return;
    }
    setPendingProfileMedia(current => {
      if (current[kind]?.preview) URL.revokeObjectURL(current[kind].preview);
      return { ...current, [kind]: { file, preview: URL.createObjectURL(file) } };
    });
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
  };

  const cancelProfilePicture = kind => {
    setPendingProfileMedia(current => {
      if (current[kind]?.preview) URL.revokeObjectURL(current[kind].preview);
      const next = { ...current };
      delete next[kind];
      return next;
    });
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
  };

  const saveProfilePicture = async kind => {
    const pending = pendingProfileMedia[kind];
    if (!pending || busy) return;
    setBusy(true);
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
    try {
      const form = new FormData();
      form.append('kind', kind);
      form.append('file', pending.file);
      const uploaded = await platformApi.uploadCreatorClicksProfilePicture(form);
      cancelProfilePicture(kind);
      const field = kind === 'channel' ? 'channel_avatar_path' : 'background_path';
      if (uploaded?.data?.filename) setProfile(current => current ? { ...current, [field]: uploaded.data.filename } : current);
      try {
        const result = await platformApi.getCreatorClicksProfile(Number(user?.id));
        setProfile(result?.data?.profile || null);
      } catch { /* Upload already succeeded; retain the saved filename and refresh on next navigation. */ }
    } catch (e) {
      cancelProfilePicture(kind);
      setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to save this image. Your previous image is unchanged.' }));
    } finally { setBusy(false); }
  };

  const removeProfilePicture = async kind => {
    if (busy || Number(profile?.user_id) !== Number(user?.id)) return;
    if (!window.confirm(kind === 'background' ? 'Remove the channel background picture?' : 'Remove the channel profile picture?')) return;
    setBusy(true);
    setProfileMediaErrors(current => ({ ...current, [kind]: '' }));
    try {
      await platformApi.removeCreatorClicksProfilePicture(Number(user.id), kind);
      const field = kind === 'channel' ? 'channel_avatar_path' : 'background_path';
      setProfile(current => current ? { ...current, [field]: null } : current);
      try {
        const result = await platformApi.getCreatorClicksProfile(Number(user.id));
        setProfile(result?.data?.profile || null);
      } catch { /* Removal succeeded; local state already reflects the empty slot. */ }
    } catch (e) {
      setProfileMediaErrors(current => ({ ...current, [kind]: e.message || 'Unable to remove this image.' }));
    } finally { setBusy(false); }
  };


  useEffect(() => {
    const urls = selectedMedia.map(file => URL.createObjectURL(file));
    setMediaPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [selectedMedia]);

  const chooseMedia = event => {
    const files = Array.from(event.target.files || []);
    if (mediaType === 'image') {
      if (files.length > 5) { setError('Choose no more than 5 images per post.'); event.target.value = ''; return; }
      if (files.some(file => file.size > 10 * 1024 * 1024)) { setError('Each image must be 10 MB or smaller.'); event.target.value = ''; return; }
    } else if (mediaType === 'video' && files.length > 1) {
      setError('Choose one video per post.'); event.target.value = ''; return;
    }
    setError('');
    setSelectedMedia(files);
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

  const publish = async event => {
    event?.preventDefault?.();
    if ((mediaType === 'text' && !body.trim()) || busy) return;
    setBusy(true); setError('');
    try {
      if (mediaType === 'text') {
        await platformApi.publishCreatorClick(body.trim());
      } else {
        if (!selectedMedia.length) throw new Error('Choose media before publishing.');
        if (mediaType === 'video' && selectedMedia.length !== 1) throw new Error('Choose one video per post.');
        const uploaded = [];
        for (const file of selectedMedia) {
          const form = new FormData();
          form.append('file', file);
          const response = await platformApi.uploadCreatorClicksMedia(form);
          const media = response?.data || {};
          if (!media.filename || !media.type) throw new Error('The media upload did not return a valid file.');
          uploaded.push(media);
        }
        await platformApi.publishCreatorClickMedia({ content_type: mediaType, body: body.trim(), media: uploaded });
      }
      setBody('');
      setSelectedMedia([]);
      setMediaType('text');
      await load();
      await openCreator(Number(user?.id));
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to publish this broadcast.'); }
    finally { setBusy(false); }
  };

  const toggleFollow = async creator => {
    setBusy(true); setError('');
    try {
      if (creator.is_following) await platformApi.unfollowCreator(creator.user_id);
      else await platformApi.followCreator(creator.user_id);
      await load();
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

  const openCreator = async creatorId => {
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(creatorId);
      setProfile(result?.data?.profile || null);
      setRecovery(Number(creatorId) === Number(user?.id) ? (result?.data?.recovery || null) : null);
      const channelPosts = result?.data?.posts || [];
      setPosts(channelPosts);
      setProfileCursor(channelPosts.length ? Number(channelPosts[channelPosts.length - 1].id) : 0);
      setProfileHasMore(channelPosts.length >= 20);
      setTab('profile');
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

  const restoreChannel = async () => {
    if (busy || recovery?.status !== 'recoverable') return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.restoreCreatorClicksChannel();
      setProfile(result?.data?.profile || null);
      setRecovery(null);
      await load();
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to restore your Creator Clicks channel.'); }
    finally { setBusy(false); }
  };

  const searchCreators = async value => {
    setDiscoverSearch(value);
    setDiscoverSearchBusy(true);
    try {
      const result = await platformApi.listCreatorDirectory(value.trim());
      setCreators(result?.data?.creators || []);
      setError('');
    } catch (e) { setError(e.message || 'Unable to search creators.'); }
    finally { setDiscoverSearchBusy(false); }
  };

  const deletePost = async post => {
    if (Number(post.creator_id) !== Number(user?.id)) return;
    if (!window.confirm('Delete this post? Only this selected post will be deleted. Your Creator Clicks channel and other posts will remain.')) return;
    setBusy(true); setError('');
    try {
      await platformApi.deleteCreatorClick(post.id);
      setPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
      if (Number(profile?.user_id) === Number(user?.id)) {
        const refreshed = await platformApi.getCreatorClicksProfile(Number(user.id));
        setProfile(refreshed?.data?.profile || null);
        setPosts(refreshed?.data?.posts || []);
      }
    } catch (e) { setError(e.message || 'Unable to delete this post.'); }
    finally { setBusy(false); }
  };

  const deleteChannel = async () => {
    if (Number(profile?.user_id) !== Number(user?.id)) return;
    const channelName = profile?.channel_name || profile?.display_name || 'my channel';
    if (!window.confirm('Delete the entire Creator Clicks channel "' + channelName + '"? Your channel will be hidden immediately and can be restored within 30 days. After that, its posts and followers will be permanently deleted. Your CloudComAI account, Chats, contacts and Moments will remain.')) return;
    const typed = window.prompt('Type the channel name to confirm deletion: ' + channelName);
    if (typed !== channelName) return;
    setBusy(true); setError('');
    try {
      const deleted = await platformApi.deleteCreatorClicksChannel();
      setRecovery({ status: 'recoverable', expires_at: deleted?.data?.expires_at, days_remaining: 30 });
      setProfile(null);
      setPosts([]);
      setProfileCursor(0);
      setProfileHasMore(false);
      await load();
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to delete your Creator Clicks channel.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="modal-content-card creator-clicks-panel" role="dialog" aria-modal="true" aria-label="Creator Clicks" style={{ width: 'min(900px, 96vw)', maxHeight: '90vh', overflow: 'auto', padding: 16, boxSizing: 'border-box' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
        <div><p style={{ margin: '0 0 4px', color: '#64748b', fontWeight: 700, fontSize: 12, letterSpacing: 1 }}>CLOUDCOMAI</p><h2 style={{ fontSize: 22, fontWeight: 800, color: '#172033', margin: 0 }}>Creator Clicks</h2><p style={{ margin: '5px 0 0', color: '#64748b' }}>Discover creators and follow their broadcasts.</p></div>
        <button type="button" style={buttonStyle} onClick={close} aria-label="Close Creator Clicks">✕</button>
      </header>
      <div style={{ display: 'flex', flexWrap: 'nowrap', overflowX: 'auto', gap: 8, marginBottom: 10, paddingBottom: 4 }}>
        {['feed','discover','profile'].map(value => <button key={value} type="button" style={{ ...buttonStyle, borderRadius: 999, padding: '9px 15px', whiteSpace: 'nowrap', flex: '0 0 auto', background: tab === value ? '#3157d5' : '#fff', color: tab === value ? '#fff' : '#172033', borderColor: tab === value ? '#3157d5' : '#d7deeb' }} onClick={() => { setTab(value); if (value === 'feed') load(); if (value === 'discover') searchCreators(discoverSearch); if (value === 'profile') openCreator(Number(user?.id)); }}>{value === 'feed' ? 'Following feed' : value === 'discover' ? 'Discover' : 'My channel'}</button>)}
        <span style={{ flex: 1 }} />
        <button type="button" disabled style={{ ...buttonStyle, borderRadius: 999, opacity: .7, cursor: 'not-allowed' }}>Live Stream · Coming Soon</button>
      </div>
      {error ? <p role="alert" style={{ color: '#b91c1c', background: '#fef2f2', padding: 10, borderRadius: 8 }}>{error}</p> : null}
      {tab === 'feed' && <>
        {posts.length ? posts.map(post => <article key={post.id} style={cardStyle}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><button type="button" onClick={() => openCreator(post.creator_id)} style={{ display: 'flex', alignItems: 'center', gap: 9, border: 0, padding: 0, background: 'transparent', fontWeight: 750, cursor: 'pointer' }}><CreatorClickAvatar userId={post.creator_id} /><span>{post.display_name || post.name || 'Creator'}</span></button><small style={{ color: '#64748b' }}>{formatCreatorTimestamp(post.created_at)}</small></div><p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{post.body}</p>{(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} />)}<div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{reactions.map(item => <button key={item} type="button" style={{ ...buttonStyle, padding: '5px 9px', background: post.my_reaction === item ? '#eaf0ff' : '#fff', borderColor: post.my_reaction === item ? '#3157d5' : '#d7deeb' }} onClick={() => react(post, item)}>{item}</button>)}<small style={{ alignSelf: 'center', color: '#64748b' }}>{post.reaction_count || 0} reactions · {post.view_count || 0} views</small></div></article>) : <p style={{ color: '#64748b' }}>No broadcasts yet. Follow a creator or publish your first update.</p>}
      </>}
      {tab === 'discover' && <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 9, margin: 0, padding: '0 12px', minHeight: 46, border: '1px solid #cbd5e1', borderRadius: 12, boxSizing: 'border-box', background: '#fff' }}><span aria-hidden="true" style={{ color: '#64748b', fontSize: 19, lineHeight: 1 }}>⌕</span><input value={discoverSearch} onChange={event => searchCreators(event.target.value)} placeholder="Search creators..." aria-label="Search creators" style={{ flex: 1, minWidth: 0, width: '100%', border: 0, outline: 0, padding: '10px 0', background: 'transparent', color: '#172033', boxSizing: 'border-box' }} /></label>
        {discoverSearchBusy ? <p role="status" style={{ color: '#64748b', margin: 0 }}>Searching creators…</p> : null}
        {creators.length ? <div aria-label="Creator results" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, maxHeight: 'min(55vh, 620px)', overflowY: 'auto', paddingRight: 4 }}>{creators.map(creator => <article key={creator.user_id} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12, padding: 14, margin: 0, minWidth: 0, boxSizing: 'border-box', borderColor: '#e2e8f0', boxShadow: '0 1px 2px rgba(15,23,42,.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <button type="button" onClick={() => openCreator(creator.user_id)} aria-label={`Open ${creator.display_name || 'creator'} profile`} style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', flex: '0 0 50px' }}><CreatorClickAvatar userId={creator.user_id} kind="profile" size={50} /></button>
            <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
              <button type="button" onClick={() => openCreator(creator.user_id)} style={{ display: 'block', width: '100%', maxWidth: '100%', border: 0, padding: 0, background: 'transparent', fontWeight: 750, cursor: 'pointer', textAlign: 'left', color: '#172033', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><strong>{creator.display_name || 'Creator'}</strong></button>
              <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 13, lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{creator.channel_name || creator.bio || creator.category || 'Creator'} · {creator.follower_count ?? 0} followers</p>
              <p style={{ margin: '2px 0 0', color: '#94a3b8', fontSize: 11, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>ID: {creator.cloudcomai_id || creator.user_id}</p>
            </div>
          </div>
          <div style={{ display: 'flex', width: '100%', gap: 8, minWidth: 0 }}>
            <button type="button" disabled={busy || Number(creator.user_id) === Number(user?.id)} onClick={() => toggleFollow(creator)} style={{ ...buttonStyle, flex: 1, minWidth: 0, minHeight: 42, padding: '10px 8px', background: '#3157d5', color: '#fff', border: '1px solid #3157d5', borderRadius: 10, fontWeight: 700 }}>{creator.is_following ? 'Unfollow' : 'Follow'}</button>
            <button type="button" onClick={() => openCreator(creator.user_id)} style={{ ...buttonStyle, flex: 1, minWidth: 0, minHeight: 42, padding: '10px 8px', background: '#fff', color: '#3157d5', border: '1px solid #3157d5', borderRadius: 10, fontWeight: 700 }}>View channel</button>
          </div>
        </article>)}</div> : <p style={{ color: '#64748b', margin: 0, padding: '8px 2px' }}>{discoverSearch.trim() ? 'No matching creator channels found.' : 'No discoverable creator channels are available yet.'}</p>}
        {discoverPosts.map(post => <article key={post.id} style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <button type="button" onClick={() => openCreator(post.creator_id)} style={{ display: 'flex', alignItems: 'center', gap: 9, border: 0, padding: 0, background: 'transparent', cursor: 'pointer', fontWeight: 750 }}><CreatorClickAvatar userId={post.creator_id} /><strong>{post.display_name || post.name || 'Creator'}</strong></button>
            <span style={{ flex: 1 }} />
            <button type="button" style={buttonStyle} disabled={busy} onClick={() => toggleFollow({ user_id: post.creator_id, is_following: false })}>Follow</button>
          </div>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{post.body}</p>
          {(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} />)}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{reactions.map(item => <button key={item} type="button" style={{ ...buttonStyle, padding: '5px 9px', background: post.my_reaction === item ? '#eaf0ff' : '#fff', borderColor: post.my_reaction === item ? '#3157d5' : '#d7deeb' }} onClick={() => react(post, item)}>{item}</button>)}<small style={{ alignSelf: 'center', color: '#64748b' }}>{post.reaction_count || 0} reactions · {post.view_count || 0} views</small></div>
        </article>)}
      </div>}
      {tab === 'profile' && <>
        <div style={cardStyle}>
          {profile ? <><div>
          <div aria-label="Channel background picture" style={{ width: '100%', height: 164, borderRadius: 14, overflow: 'hidden', display: 'flex', alignItems: 'flex-end', padding: 14, boxSizing: 'border-box', backgroundColor: '#e8edf5', backgroundImage: pendingProfileMedia.background?.preview || backgroundImageUrl ? 'url("' + (pendingProfileMedia.background?.preview || backgroundImageUrl) + '")' : 'linear-gradient(120deg,#e8edf5,#dbeafe)', backgroundSize: 'cover', backgroundPosition: 'center' }}>
            {!pendingProfileMedia.background && !backgroundImageUrl ? <span style={{ color: '#475569', fontWeight: 700 }}>Channel background picture · not set</span> : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
            {pendingProfileMedia.channel?.preview || channelAvatarUrl
              ? <img src={pendingProfileMedia.channel?.preview || channelAvatarUrl} alt="Channel profile picture" style={{ width: 76, height: 76, borderRadius: '50%', objectFit: 'cover', border: '3px solid white' }} />
              : <div aria-label="No channel profile picture" style={{ width: 76, height: 76, borderRadius: '50%', background: '#eaf0ff', display: 'grid', placeItems: 'center', color: '#3157d5', fontWeight: 800 }}>Add photo</div>}
            <div style={{ flex: 1, minWidth: 190 }}>
              <strong>Profile Picture</strong>
              <p style={{ margin: '3px 0', color: '#64748b', fontSize: 13 }}>Square or circular channel avatar</p>
              {Number(profile.user_id) === Number(user?.id) ? <label style={{ ...buttonStyle, display: 'inline-block' }}> {profile.channel_avatar_path ? 'Change' : 'Upload Profile Picture'} <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => chooseProfilePicture(event, 'channel')} /></label> : null}
              {pendingProfileMedia.channel ? <span style={{ display: 'inline-flex', gap: 6, marginLeft: 8 }}><button type="button" style={buttonStyle} disabled={busy} onClick={() => cancelProfilePicture('channel')}>Cancel</button><button type="button" style={{ ...buttonStyle, background: '#3157d5', color: '#fff' }} disabled={busy} onClick={() => saveProfilePicture('channel')}>Save</button></span> : null}
              {profile.channel_avatar_path && !pendingProfileMedia.channel && Number(profile.user_id) === Number(user?.id) ? <button type="button" style={{ ...buttonStyle, marginLeft: 8 }} disabled={busy} onClick={() => removeProfilePicture('channel')}>Remove</button> : null}
              {profileMediaErrors.channel ? <p role="alert" style={{ color: '#b91c1c', margin: '5px 0' }}>{profileMediaErrors.channel}</p> : null}
            </div>
          </div>
          <div style={{ marginTop: 14, padding: 12, border: '1px solid #e2e8f0', borderRadius: 12 }}>
            <strong>Background Picture</strong>
            <p style={{ margin: '3px 0 8px', color: '#64748b', fontSize: 13 }}>Wide channel header or cover image</p>
            {Number(profile.user_id) === Number(user?.id) ? <label style={{ ...buttonStyle, display: 'inline-block' }}>{profile.background_path ? 'Change Background Picture' : 'Upload Background Picture'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => chooseProfilePicture(event, 'background')} /></label> : null}
            {pendingProfileMedia.background ? <span style={{ display: 'inline-flex', gap: 6, marginLeft: 8 }}><button type="button" style={buttonStyle} disabled={busy} onClick={() => cancelProfilePicture('background')}>Cancel</button><button type="button" style={{ ...buttonStyle, background: '#3157d5', color: '#fff' }} disabled={busy} onClick={() => saveProfilePicture('background')}>Save</button></span> : null}
            {profile.background_path && !pendingProfileMedia.background && Number(profile.user_id) === Number(user?.id) ? <button type="button" style={{ ...buttonStyle, marginLeft: 8 }} disabled={busy} onClick={() => removeProfilePicture('background')}>Remove</button> : null}
            {profileMediaErrors.background ? <p role="alert" style={{ color: '#b91c1c', margin: '5px 0' }}>{profileMediaErrors.background}</p> : null}
          </div>
        </div>{profile.channel_recovery_incomplete ? <p role="note" style={{ color: '#9a3412' }}>This is a legacy channel. Some posts, followers or media may have been permanently removed before recovery was introduced.</p> : null}<h3 style={{ marginTop: 12 }}>{profile.channel_name || profile.display_name}</h3><p>{profile.bio || 'Welcome to my Creator Clicks channel.'}</p><div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: '8px 0 12px', padding: '10px 14px', borderRadius: 12, background: '#eaf0ff', color: '#172033' }}><strong style={{ fontSize: 22 }}>{profile.follower_count}</strong><span style={{ fontWeight: 700 }}>followers</span><span style={{ color: '#64748b' }}>· {profile.post_count} broadcasts</span></div><p style={{ color: '#64748b' }}> {profile.badge ? '· ' + profile.badge + ' creator milestone' : ''}</p>{Number(profile.user_id) === Number(user?.id) ? <><button type="button" style={buttonStyle} onClick={() => openCreator(Number(user?.id))}>Refresh channel</button><button type="button" style={{ ...buttonStyle, marginLeft: 8, borderColor: '#b91c1c', color: '#b91c1c' }} disabled={busy} onClick={deleteChannel}>Delete Channel</button></> : null}</> : (recovery?.status === 'recoverable' ? <div role="status" style={{ padding: 16, borderRadius: 12, background: '#fff7ed', marginBottom: 12 }}><h3 style={{ marginTop: 0 }}>Your channel is scheduled for permanent deletion</h3><p>You have {recovery.days_remaining ?? 0} days remaining to restore your channel.</p>{recovery.legacy_data_incomplete ? <p role="note">Some content from this previously deleted channel may already have been permanently removed before the recovery feature was introduced and cannot be restored.</p> : null}<p>Recovery deadline: {recovery.expires_at ? new Date(recovery.expires_at.replace(' ', 'T') + 'Z').toLocaleString() : 'Unavailable'}</p><button type="button" style={{ ...buttonStyle, background: '#3157d5', color: '#fff' }} disabled={busy} onClick={restoreChannel}>Restore my channel</button></div> : <><p>You have not created your Creator Clicks channel yet.</p><input id="creator-clicks-channel-name" value={channelName} onChange={event => setChannelName(event.target.value)} maxLength={100} placeholder="Choose your channel name" style={{ display: 'block', width: '100%', margin: '10px 0', padding: 12, border: '1px solid #cbd5e1', borderRadius: 10, boxSizing: 'border-box' }} /><textarea value={channelBio} onChange={event => setChannelBio(event.target.value)} maxLength={300} placeholder="Describe your channel (up to 300 characters)" rows={3} style={{ display: 'block', width: '100%', margin: '10px 0', padding: 12, border: '1px solid #cbd5e1', borderRadius: 10, boxSizing: 'border-box' }} /><button type="button" style={{ ...buttonStyle, background: '#3157d5', color: '#fff' }} disabled={busy} onClick={createProfile}>Create my channel</button></>)}
        </div>
        {profile && Number(profile.user_id) === Number(user?.id) ? <form onSubmit={publish} style={cardStyle}>
          <strong>Publish a broadcast</strong>
          <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={300} placeholder="Share an update with your followers…" rows={3} style={{ display: 'block', width: '100%', margin: '10px 0', padding: 12, border: '1px solid #cbd5e1', borderRadius: 10, resize: 'vertical', boxSizing: 'border-box' }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {['text','image','video'].map(type => <button key={type} type="button" style={{ ...buttonStyle, background: mediaType === type ? '#eaf0ff' : '#fff' }} onClick={() => { setMediaType(type); setSelectedMedia([]); }}>{type === 'text' ? 'Text' : type === 'image' ? 'Images' : 'Video'}</button>)}
          </div>
          {mediaType !== 'text' ? <>
            <input type="file" accept={mediaType === 'image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/quicktime,video/webm'} multiple={mediaType === 'image'} onChange={chooseMedia} />
            {mediaPreviews.map((url, index) => <div key={url} style={{ display: 'inline-flex', flexDirection: 'column', gap: 4, margin: '8px 8px 8px 0' }}>
              {mediaType === 'image' ? <img src={url} alt={'Selected image ' + (index + 1)} style={{ width: 104, height: 88, objectFit: 'cover', borderRadius: 8 }} /> : <video src={url} controls playsInline style={{ width: 220, maxHeight: 140, borderRadius: 8 }} />}
              <button type="button" style={{ ...buttonStyle, padding: '4px 8px' }} onClick={() => setSelectedMedia(current => current.filter((_, i) => i !== index))}>Remove</button>
            </div>)}
            <small style={{ display: 'block', color: '#64748b' }}>{mediaType === 'image' ? 'Up to 5 images · 10 MB each' : 'One video · maximum 160 seconds'}</small>
          </> : null}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><small style={{ color: '#64748b' }}>{[...body].length}/300 characters · Posts expire after 90 days</small><button type="submit" style={{ ...buttonStyle, background: '#3157d5', color: '#fff' }} disabled={busy || (mediaType === 'text' ? !body.trim() : !selectedMedia.length)}>Publish</button></div>
        </form> : null}
        {posts.length ? posts.map(post => <article key={post.id} style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <small style={{ color: '#64748b' }}>{post.created_at}</small>
            {Number(post.creator_id) === Number(user?.id) ? <button type="button" style={{ ...buttonStyle, color: '#b91c1c', borderColor: '#fecaca' }} disabled={busy} onClick={() => deletePost(post)}>Delete Post</button> : null}
          </div>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{post.body}</p>
          {(post.media || []).map(item => <CreatorClickMedia key={item.filename} item={item} postId={post.id} />)}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{reactions.map(item => <button key={item} type="button" style={{ ...buttonStyle, padding: '5px 9px', background: post.my_reaction === item ? '#eaf0ff' : '#fff', borderColor: post.my_reaction === item ? '#3157d5' : '#d7deeb' }} onClick={() => react(post, item)}>{item}</button>)}<small style={{ alignSelf: 'center', color: '#64748b' }}>{post.reaction_count || 0} reactions · {post.view_count || 0} views</small></div>
        </article>) : null}
        {profileHasMore ? <button type="button" style={buttonStyle} disabled={busy} onClick={loadMoreProfilePosts}>Load more posts</button> : null}
      </>}
      <footer style={{ marginTop: 16, color: '#64748b', fontSize: 12 }}>Creator Clicks is separate from Chats and Moments. Live Streaming is not available yet.</footer>
    </section>
  );
}
