<<<<<<< PR #271 — feature/combined-creator-clicks-navigation-safety
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Bell, Camera, ChevronRight, Compass, Eye, Home, Image as ImageIcon, Menu, Moon, Plus, Radio, RefreshCw, Search, Settings, Share2, Sparkles, Sun, UserRound, Users, Video, X } from 'lucide-react';
import './CreatorClicksWorkspace.css';
import { platformApi, fetchApiBlob } from '../services/platform';
import CreatorClicksPostControls from './CreatorClicksPostControls';
import CreatorClicksCommunityManager from './CreatorClicksCommunityManager';
import { optimizeImageForUpload } from '../utils/mediaOptimization';

const reactions = ['👍','❤️','😂','🔥','👏','😮','😢'];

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
const buttonStyle = { border: '1px solid var(--cc-border)', borderRadius: 10, padding: '9px 13px', background: 'var(--cc-surface)', color: 'var(--cc-text)', cursor: 'pointer', fontWeight: 650 };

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
    ? <img src={url} alt={kind === 'channel' ? 'Channel picture' : 'Creator picture'} loading="lazy" decoding="async" style={{ width: size, height: size, borderRadius: kind === 'channel' ? 10 : '50%', objectFit: 'cover', flexShrink: 0 }} />
    : <div aria-hidden="true" style={{ width: size, height: size, borderRadius: kind === 'channel' ? 10 : '50%', background: '#eaf0ff', display: 'grid', placeItems: 'center', color: '#3157d5', fontWeight: 800, flexShrink: 0 }}>C</div>;
}

function CreatorClickCover({ userId, category }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true; let objectUrl = '';
    fetchApiBlob('v1/creator-clicks/profile-media', { user_id: userId, kind: 'background' })
      .then(blob => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } })
      .catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [userId]);
  return <div className="cc-feature-cover" style={url ? { backgroundImage: 'url("' + url + '")' } : undefined}><span>{category || 'CREATOR'}</span></div>;
}

function CreatorClickMedia({ item, postId }) {
  const [url, setUrl] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    setUrl('');
    setFailed(false);
    fetchApiBlob('v1/creator-clicks/media', { post_id: postId, file: item.filename }, { signal: controller.signal })
      .then(blob => {
        if (!active || !blob || !blob.size || !String(blob.type || '').toLowerCase().startsWith('image/')) {
          throw new Error('The media response was empty or was not an image.');
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { clearTimeout(timeout); });
    return () => { active = false; controller.abort(); clearTimeout(timeout); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [postId, item.filename, attempt]);
  if (failed) return <div role="alert" style={{ padding: 14, margin: '8px 0', borderRadius: 10, background: '#fff7ed', color: '#9a3412' }}>This media could not be loaded. Check your connection or access permissions and try again. <button type="button" style={buttonStyle} onClick={() => setAttempt(value => value + 1)}>Retry</button></div>;
  if (!url) return <p role="status" style={{ color: '#64748b', padding: 12 }}>Loading media…</p>;
  return item.type === 'video'
    ? <video src={url} controls playsInline onError={() => setFailed(true)} style={{ width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 10 }} />
    : <><button type="button" className="cc-media-image-trigger" onClick={() => { setViewerZoom(1); setViewerOpen(true); }} aria-label="Open image fullscreen"><img src={url} alt="Creator post" onError={() => setFailed(true)} style={{ display: 'block', width: '100%', maxHeight: 480, objectFit: 'contain', borderRadius: 10 }} /></button>{viewerOpen ? <div className="cc-image-viewer" role="dialog" aria-modal="true" aria-label="Fullscreen image viewer" onClick={() => setViewerOpen(false)}><button type="button" className="cc-image-viewer-close" onClick={() => setViewerOpen(false)} aria-label="Close image viewer">×</button><div className="cc-image-viewer-tools"><button type="button" onClick={event=>{event.stopPropagation();setViewerZoom(value=>Math.max(1,value/1.5));}}>−</button><span>{Math.round(viewerZoom*100)}%</span><button type="button" onClick={event=>{event.stopPropagation();setViewerZoom(value=>Math.min(4,value*1.5));}}>+</button><button type="button" onClick={event=>{event.stopPropagation();setViewerZoom(1);}}>Reset</button></div><img src={url} alt="Fullscreen creator post" onClick={event=>event.stopPropagation()} onDoubleClick={event=>{event.stopPropagation();setViewerZoom(value=>value>1?1:2);}} onWheel={event=>{event.stopPropagation();setViewerZoom(value=>Math.max(1,Math.min(4,value+(event.deltaY<0?0.2:-0.2))));}} style={{maxWidth:'95vw',maxHeight:'90vh',objectFit:'contain',transform:`scale(${viewerZoom})`,transition:'transform 120ms ease',cursor:viewerZoom>1?'zoom-out':'zoom-in'}}/></div> : null}</>;
}


function CreatorClickMediaCarousel({ items = [], postId }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef(null);
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) return null;
  const current = Math.min(index, safeItems.length - 1);
  const move = delta => setIndex(value => Math.max(0, Math.min(safeItems.length - 1, value + delta)));
  return <div className="cc-media-carousel" aria-label={`Post media ${current + 1} of ${safeItems.length}`}
    onTouchStart={event => { touchStart.current = event.touches?.[0]?.clientX ?? null; }}
    onTouchEnd={event => { if (touchStart.current == null) return; const delta = (event.changedTouches?.[0]?.clientX ?? touchStart.current) - touchStart.current; if (Math.abs(delta) > 45) move(delta < 0 ? 1 : -1); touchStart.current = null; }}>
    <CreatorClickMedia key={safeItems[current].filename} item={safeItems[current]} postId={postId}/>
    {safeItems.length > 1 ? <div className="cc-media-carousel-controls"><button type="button" aria-label="Previous media" disabled={current === 0} onClick={() => move(-1)}>‹</button><span>{current + 1} / {safeItems.length}</span><button type="button" aria-label="Next media" disabled={current === safeItems.length - 1} onClick={() => move(1)}>›</button></div> : null}
    {safeItems.length > 1 ? <div className="cc-media-carousel-dots">{safeItems.map((item, i) => <button key={item.filename} type="button" aria-label={`Show media ${i + 1}`} aria-current={i === current ? 'true' : undefined} onClick={() => setIndex(i)}/>)}</div> : null}
  </div>;
}

export default function CreatorClicksPanel({ user, close, onNotifications, notificationUnreadCount = 0 }) {
  const [, setTimestampTick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setTimestampTick(value => value + 1), 60000); return () => window.clearInterval(timer); }, []);
  const [tab, setTab] = useState('feed');
  const [posts, setPosts] = useState([]);
  const [channelPosts, setChannelPosts] = useState([]);
  const [profileCursor, setProfileCursor] = useState(0);
  const [profileHasMore, setProfileHasMore] = useState(false);
  const [followingCreators, setFollowingCreators] = useState([]);
  const [discoverCreators, setDiscoverCreators] = useState([]);
  const [discoverPage, setDiscoverPage] = useState(0);
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const discoverRequestRef = useRef(0);
  const tabHistoryRef = useRef([]);
  const [discoverPosts, setDiscoverPosts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [blockedCreators, setBlockedCreators] = useState([]);
  const [recovery, setRecovery] = useState(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverSearchBusy, setDiscoverSearchBusy] = useState(false);
  const [body, setBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const [channelBio, setChannelBio] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [publishAudience, setPublishAudience] = useState('public');
  const [publishPolicies, setPublishPolicies] = useState({ reaction_policy: 'everyone', comment_policy: 'everyone', share_policy: 'everyone', save_policy: 'everyone' });
  const [selectedMedia, setSelectedMedia] = useState([]);
  const [mediaPreviews, setMediaPreviews] = useState([]);
  const [channelAvatarUrl, setChannelAvatarUrl] = useState('');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState('');
  const [pendingProfileMedia, setPendingProfileMedia] = useState({});
  const [profileMediaErrors, setProfileMediaErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [workspaceTheme, setWorkspaceTheme] = useState(() => { try { return window.localStorage.getItem('cloudcomai.creatorClicks.theme') || 'light'; } catch { return 'light'; } });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [analytics, setAnalytics] = useState(null);
  const [analyticsRange, setAnalyticsRange] = useState(30);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [sharedPost, setSharedPost] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [feed, directory, following, discover, own] = await Promise.all([
        platformApi.listCreatorClicksFeed(),
        platformApi.listCreatorDirectory(),
        platformApi.listCreatorClicksFollowingCreators(),
        platformApi.listCreatorClicksDiscoverFeed(),
        platformApi.getCreatorClicksProfile(Number(user?.id)),
      ]);
      const visiblePosts = [...(feed?.data?.posts || []), ...(discover?.data?.posts || [])];
      visiblePosts.forEach(post => { if (Number(post.creator_id) !== Number(user?.id)) platformApi.viewCreatorClick(post.id).catch(() => {}); });
      setPosts(feed?.data?.posts || []);
      setFollowingCreators(following?.data?.creators || []);
      setDiscoverCreators(directory?.data?.creators || []);
      setDiscoverHasMore((directory?.data?.creators || []).length === 100);
      setDiscoverPosts(discover?.data?.posts || []);
      setProfile(own?.data?.profile || null);
      const ownChannelPosts = Array.isArray(own?.data?.posts) ? own.data.posts : [];
      setChannelPosts(ownChannelPosts);
      setProfileCursor(ownChannelPosts.length ? Number(ownChannelPosts[ownChannelPosts.length - 1].id) : 0);
      setProfileHasMore(ownChannelPosts.length >= 20);
      setRecovery(own?.data?.recovery || null);
    } catch (e) {
      try {
        const [feed, directory, following, discover] = await Promise.all([platformApi.listCreatorClicksFeed(), platformApi.listCreatorDirectory(), platformApi.listCreatorClicksFollowingCreators(), platformApi.listCreatorClicksDiscoverFeed()]);
        setPosts(feed?.data?.posts || []);
        setFollowingCreators(directory?.data?.creators || []);
        setDiscoverCreators(directory?.data?.creators || []);
        setDiscoverHasMore((directory?.data?.creators || []).length === 100);
        setDiscoverPosts(discover?.data?.posts || []);
      } catch (inner) { setError(inner?.message || e?.message || 'Unable to load Creator Clicks.'); }
    } finally { setInitialLoading(false); }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const match = window.location.hash.match(/^#app\/creator-clicks\/post\/(\d+)/i);
    if (!match) return undefined;
    let active = true;
    platformApi.getCreatorClicksPost(Number(match[1]))
      .then(result => { if (active) { setSharedPost(result?.data?.post || null); setTab('feed'); } })
      .catch(e => { if (active) setError(e.message || 'This Creator Clicks post is unavailable or its audience no longer permits access.'); });
    return () => { active = false; };
  }, [user?.id]);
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
      form.append('file', await optimizeImageForUpload(pending.file));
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

  const chooseMedia = async event => {
    const files = Array.from(event.target.files || []);
    if (mediaType === 'image') {
      if (files.length > 5) { setError('Choose no more than 5 images per post.'); event.target.value = ''; return; }
      if (files.some(file => file.size > 10 * 1024 * 1024)) { setError('Each image must be 10 MB or smaller.'); event.target.value = ''; return; }
    } else if (mediaType === 'video') {
      if (files.length > 3) { setError('Choose no more than 3 videos per post.'); event.target.value = ''; return; }
      try {
        for (const file of files) {
          const objectUrl = URL.createObjectURL(file);
          try {
            const duration = await new Promise((resolve, reject) => {
              const video = document.createElement('video');
              video.preload = 'metadata';
              video.onloadedmetadata = () => resolve(Number(video.duration));
              video.onerror = () => reject(new Error('The selected video duration could not be read. Please choose another MP4 or MOV file.'));
              video.src = objectUrl;
            });
            if (!Number.isFinite(duration) || duration <= 0) throw new Error('The selected video duration could not be verified.');
            if (duration > 60) throw new Error('Each video must be 60 seconds or shorter.');
          } finally { URL.revokeObjectURL(objectUrl); }
        }
      } catch (error) { setError(error.message || 'Unable to verify video duration.'); event.target.value = ''; return; }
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

  const editPost = async post => {
    if (Number(post.creator_id) !== Number(user?.id) || busy) return;
    const caption = window.prompt('Edit post caption', post.body || '');
    if (caption === null) return;
    setBusy(true); setError('');
    try {
      await platformApi.updateCreatorClickPost(post.id, { body: caption.trim(), content_type: post.content_type || 'text', media: post.media || [], audience: post.audience || 'public', reaction_policy: post.reaction_policy || 'everyone', comment_policy: post.comment_policy || 'everyone', share_policy: post.share_policy || 'everyone', save_policy: post.save_policy || 'everyone' });
      await load();
      if (Number(profile?.user_id) === Number(user?.id)) await openCreator(Number(user.id));
    } catch (e) { setError(e.message || 'Unable to edit this post.'); }
    finally { setBusy(false); }
  };

  const publish = async event => {
    event?.preventDefault?.();
    if ((mediaType === 'text' && !body.trim()) || busy) return;
    setBusy(true); setError('');
    try {
      if (mediaType === 'text') {
        await platformApi.publishCreatorClick(body.trim(), {}, { audience: publishAudience, ...publishPolicies });
      } else {
        if (!selectedMedia.length) throw new Error('Choose media before publishing.');
        if (mediaType === 'video' && (selectedMedia.length < 1 || selectedMedia.length > 3)) throw new Error('Choose between 1 and 3 videos per post.');
        const uploaded = [];
        for (const file of selectedMedia) {
          const form = new FormData();
          const uploadFile = mediaType === 'image' ? await optimizeImageForUpload(file) : file;
          form.append('file', uploadFile);
          const response = await platformApi.uploadCreatorClicksMedia(form);
          const media = response?.data || {};
          if (!media.filename || !media.type) throw new Error('The media upload did not return a valid file.');
          uploaded.push(media);
        }
        await platformApi.publishCreatorClickMedia({ content_type: mediaType, body: body.trim(), media: uploaded, audience: publishAudience, ...publishPolicies });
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

  const loadBlockedCreators = useCallback(async () => {
    try { const result = await platformApi.listBlockedCreatorClicksUsers(); setBlockedCreators(result?.data?.creators || []); }
    catch (e) { setError(e.message || 'Unable to load blocked creators.'); }
  }, []);

  const blockCreator = async creator => {
    const creatorId = Number(creator?.user_id || creator);
    if (!creatorId || creatorId === Number(user?.id) || !window.confirm('Block this creator? They will no longer be able to view your Creator Clicks channel, broadcasts or channel media. Your follow relationship will be removed.')) return;
    setBusy(true); setError('');
    try {
      await platformApi.blockCreatorClicksUser(creatorId);
      setPosts(items => items.filter(item => Number(item.creator_id) !== creatorId));
      setDiscoverPosts(items => items.filter(item => Number(item.creator_id) !== creatorId));
      setFollowingCreators(items => items.filter(item => Number(item.user_id) !== creatorId));
      setDiscoverCreators(items => items.filter(item => Number(item.user_id) !== creatorId));
      if (Number(profile?.user_id) === creatorId) { setProfile(null); setChannelPosts([]); setTab('feed'); }
      await loadBlockedCreators();
      await load();
    } catch (e) { setError(e.message || 'Unable to block this creator.'); }
    finally { setBusy(false); }
  };

  const unblockCreator = async creator => {
    const creatorId = Number(creator?.user_id || creator);
    setBusy(true); setError('');
    try { await platformApi.unblockCreatorClicksUser(creatorId); await loadBlockedCreators(); await load(); }
    catch (e) { setError(e.message || 'Unable to unblock this creator.'); }
    finally { setBusy(false); }
  };

  useEffect(() => { if (tab === 'settings') loadBlockedCreators(); }, [tab, loadBlockedCreators]);

  const toggleFollow = async creator => {
    setBusy(true); setError('');
    try {
      if (creator.is_following) await platformApi.unfollowCreator(creator.user_id);
      else if (creator.follow_request_pending) await platformApi.cancelCreatorClicksFollowRequest(creator.user_id);
      else await platformApi.followCreator(creator.user_id);
      await load();
      if (tab === 'profile') await openCreator(creator.user_id);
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
    if (tab !== 'profile') tabHistoryRef.current.push(tab);
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(creatorId);
      setProfile(result?.data?.profile || null);
      setRecovery(Number(creatorId) === Number(user?.id) ? (result?.data?.recovery || null) : null);
      const nextChannelPosts = Array.isArray(result?.data?.posts) ? result.data.posts : [];
      setChannelPosts(nextChannelPosts);
      setProfileCursor(nextChannelPosts.length ? Number(nextChannelPosts[nextChannelPosts.length - 1].id) : 0);
      setProfileHasMore(nextChannelPosts.length >= 20);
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
      setChannelPosts(current => [...current, ...nextPosts]);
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

  const deletePost = async post => {
    if (Number(post.creator_id) !== Number(user?.id)) return;
    if (!window.confirm('Delete this post? Only this selected post will be deleted. Your Creator Clicks channel and other posts will remain.')) return;
    setBusy(true); setError('');
    try {
      await platformApi.deleteCreatorClick(post.id);
      setPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
      setChannelPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
      if (Number(profile?.user_id) === Number(user?.id)) {
        const refreshed = await platformApi.getCreatorClicksProfile(Number(user.id));
        setProfile(refreshed?.data?.profile || null);
        setChannelPosts(Array.isArray(refreshed?.data?.posts) ? refreshed.data.posts : []);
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
      setChannelPosts([]);
      setProfileCursor(0);
      setProfileHasMore(false);
      await load();
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to delete your Creator Clicks channel.'); }
    finally { setBusy(false); }
  };

  const loadAnalytics = useCallback(async (days = analyticsRange) => {
    setAnalyticsLoading(true); setAnalyticsError('');
    try { const result = await platformApi.getCreatorClicksAnalytics(Number(days)); setAnalytics(result?.data || null); }
    catch (e) { setAnalyticsError(e.message || 'Analytics are temporarily unavailable.'); }
    finally { setAnalyticsLoading(false); }
  }, [analyticsRange]);

  useEffect(() => { try { window.localStorage.setItem('cloudcomai.creatorClicks.theme', workspaceTheme); } catch { /* Storage may be unavailable. */ } }, [workspaceTheme]);
  useEffect(() => {
    const previous = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const onKeyDown = event => { if (event.key === 'Escape') { if (accountMenuOpen) setAccountMenuOpen(false); else if (mobileMenuOpen) setMobileMenuOpen(false); else close(); } };
    window.addEventListener('keydown', onKeyDown);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKeyDown); };
  }, [close, accountMenuOpen, mobileMenuOpen]);
  useEffect(() => { if (tab === 'studio') loadAnalytics(analyticsRange); }, [tab, analyticsRange, loadAnalytics]);

  const followedCreators = useMemo(() => followingCreators.filter(item => item.is_following), [followingCreators]);
  const feedItems = useMemo(() => tab === 'feed' ? [...posts, ...discoverPosts].filter((item, index, all) => all.findIndex(other => Number(other.id) === Number(item.id)) === index).sort((a,b) => new Date(b.created_at) - new Date(a.created_at)) : posts, [tab, posts, discoverPosts]);
  const categories = useMemo(() => ['All', ...new Set(discoverCreators.map(item => item.category).filter(Boolean))], [discoverCreators]);
  const visibleCreators = useMemo(() => selectedCategory === 'All' ? discoverCreators : discoverCreators.filter(item => item.category === selectedCategory), [discoverCreators, selectedCategory]);
  const startEditProfile = () => { setChannelName(profile?.channel_name || profile?.display_name || ''); setChannelBio(profile?.bio || ''); setTab('edit'); };
  const saveChannelDetails = async event => {
    event?.preventDefault?.(); if (busy || !profile || Number(profile.user_id) !== Number(user?.id)) return;
    setBusy(true); setError('');
    try { const result = await platformApi.saveCreatorClicksProfile({ display_name: profile.display_name || user?.name || 'Creator', channel_name: channelName.trim(), bio: channelBio.trim(), category: profile.category || 'Creator' }); setProfile(result?.data?.profile || null); await load(); setTab('profile'); }
    catch (e) { setError(e.message || 'Unable to save channel details.'); } finally { setBusy(false); }
  };
  const navItems = [
    { id: 'feed', label: 'Home', icon: Home }, { id: 'followers', label: 'Followers', icon: Users },
    { id: 'broadcasts', label: 'Broadcasts', icon: Radio }, { id: 'profile', label: 'My Channels', icon: UserRound },
    { id: 'live', label: 'Live Streaming', icon: Video }, { id: 'discover', label: 'Users', icon: Compass },
  ];
  const navigate = next => {
    if (next !== tab && next !== 'profile' && next !== 'broadcasts') tabHistoryRef.current.push(tab);
    setTab(next); setMobileMenuOpen(false);
    if (next === 'feed') load();
    if (next === 'discover') searchCreators(discoverSearch);
    if (next === 'profile') openCreator(Number(user?.id));
    if (next === 'broadcasts') openCreator(Number(user?.id)).then(() => setTab('broadcasts'));
  };
  const goBack = () => {
    const previous = tabHistoryRef.current.pop();
    if (previous) { setTab(previous); setMobileMenuOpen(false); return; }
    close();
  };
  const creatorInitial = (user?.name || 'C').trim().charAt(0).toUpperCase();

  return (
    <div className={'cc-workspace ' + (workspaceTheme === 'dark' ? 'cc-dark' : '')} data-theme={workspaceTheme}>
      <header className="cc-topbar">
        <button type="button" className="cc-workspace-back" onClick={goBack} aria-label="Go back"><ArrowLeft size={17}/><span>Back</span></button><div className="cc-brand-lockup"><span className="cc-brand-mark"><Sparkles size={19}/></span><span><strong>CloudComAI</strong><small>CREATOR CLICKS</small></span></div>
        <label className="cc-global-search"><Search size={18}/><input value={discoverSearch} onFocus={() => { if (tab !== 'discover') navigate('discover'); }} onChange={event => searchCreators(event.target.value)} placeholder="Search creators..." aria-label="Search creators"/></label>
        <div className="cc-top-actions">
          <button type="button" className="cc-icon-button" onClick={() => setWorkspaceTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={workspaceTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>{workspaceTheme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <button type="button" className="cc-icon-button cc-notification-button" onClick={onNotifications} aria-label={notificationUnreadCount ? 'Notifications, ' + notificationUnreadCount + ' unread' : 'Notifications'}><Bell size={18}/>{notificationUnreadCount > 0 ? <span>{notificationUnreadCount > 99 ? '99+' : notificationUnreadCount}</span> : null}</button>
          <div className="cc-account-wrap"><button type="button" className="cc-account-button" onClick={() => setAccountMenuOpen(value => !value)} aria-expanded={accountMenuOpen}><span className="cc-account-avatar">{creatorInitial}</span><span className="cc-account-name">{user?.name || 'Account'}</span><ChevronRight size={15}/></button>
            {accountMenuOpen ? <div className="cc-account-menu"><button type="button" onClick={() => { setAccountMenuOpen(false); close(); }}>Return to Messenger</button><button type="button" onClick={() => { setAccountMenuOpen(false); setTab('settings'); }}>Creator settings</button></div> : null}</div>
          <button type="button" className="cc-return-button" onClick={close}><ArrowLeft size={16}/> Return to Messenger</button>
          <button type="button" className="cc-icon-button cc-mobile-menu-toggle" onClick={() => setMobileMenuOpen(value => !value)} aria-label="Open creator navigation">{mobileMenuOpen ? '×' : <Menu size={19}/>}</button>
        </div>
      </header>
      <div className="cc-workspace-body">
        <aside className="cc-sidebar" aria-label="Creator Clicks navigation"><div className="cc-sidebar-label">WORKSPACE</div>
          {navItems.map(item => { const Icon = item.icon; return <button type="button" key={item.id} className={'cc-nav-item ' + (tab === item.id || (item.id === 'profile' && tab === 'edit') ? 'active' : '')} onClick={() => navigate(item.id)}><Icon size={18}/><span>{item.label}</span></button>; })}
          <div className="cc-sidebar-bottom"><div className="cc-sidebar-tip"><Sparkles size={17}/><strong>Build your audience</strong><p>Publish consistently and connect with your community.</p><button type="button" onClick={() => { setComposerOpen(true); setTab('profile'); }}>Create a post <Plus size={14}/></button></div><button type="button" className="cc-sidebar-messenger" onClick={close}><ArrowLeft size={16}/> Back to Messenger</button></div>
        </aside>
        {mobileMenuOpen ? <div className="cc-mobile-drawer"><div className="cc-mobile-drawer-head"><strong>Creator workspace</strong><button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation"><X size={18}/></button></div>{navItems.map(item => { const Icon = item.icon; return <button type="button" key={item.id} className={'cc-nav-item ' + (tab === item.id ? 'active' : '')} onClick={() => navigate(item.id)}><Icon size={18}/>{item.label}</button>; })}<button type="button" className="cc-nav-item" onClick={() => setWorkspaceTheme(value => value === 'dark' ? 'light' : 'dark')}>{workspaceTheme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}Switch to {workspaceTheme === 'dark' ? 'light' : 'dark'} theme</button><button type="button" className="cc-nav-item" onClick={close}><ArrowLeft size={18}/>Return to Messenger</button></div> : null}
        <main className="cc-main-scroll">
          <div className="cc-page-heading"><div><p className="cc-eyebrow">YOUR CREATOR SPACE</p><h1>{({feed:'Home',followers:'Followers',broadcasts:'Broadcasts',discover:'Users',profile:'My Channels',edit:'Edit Channel',studio:'Creator Studio',live:'Live Streaming',settings:'Channel Settings'})[tab] || 'Creator Clicks'}</h1><p>{({feed:'Fresh broadcasts from the creators you follow.',followers:'Manage the people who follow your channel.',broadcasts:'Review and manage your published broadcasts.',discover:'Find creators and explore their channels.',profile:'Your channel, your community, your content.',edit:'Update your channel identity and visual presence.',studio:'Understand your channel performance and manage content.',live:'A new way to connect with your audience is on the horizon.',settings:'Manage your channel and its account-level actions.'})[tab]}</p></div>
            <div className="cc-heading-actions"><button type="button" className="cc-secondary-button" onClick={() => { load(); if (tab === 'studio') loadAnalytics(analyticsRange); }} disabled={busy}><RefreshCw size={16}/> Refresh</button>{profile && Number(profile.user_id) === Number(user?.id) && ['feed','profile','studio'].includes(tab) ? <button type="button" className="cc-primary-button" onClick={() => { setTab('profile'); setComposerOpen(true); }}><Plus size={16}/> Create Post</button> : null}</div>
          </div>
          {error ? <div className="cc-alert" role="alert">{error}</div> : null}

          {(tab === 'feed' || tab === 'following') ? <div className="cc-feed-layout"><section className="cc-feed-column">
            {tab === 'feed' ? <div className="cc-welcome-banner"><div><span className="cc-banner-kicker">CREATOR COMMUNITY</span><h2>Your next favourite creator is one discovery away.</h2><p>Explore fresh perspectives and updates from the channels you follow.</p><button type="button" onClick={() => navigate('discover')}>Explore creators <ChevronRight size={16}/></button></div><div className="cc-banner-art"><span className="cc-orbit cc-orbit-one"/><span className="cc-orbit cc-orbit-two"/><Sparkles size={44}/></div></div> : null}
            <section className="cc-following-strip"><div className="cc-section-heading"><div><h2>Following</h2><p>Creators you have connected with</p></div><button type="button" onClick={() => navigate('discover')}>Discover more <ChevronRight size={15}/></button></div>
              {followedCreators.length ? <div className="cc-following-avatars">{followedCreators.map(creator => <button type="button" key={creator.user_id} onClick={() => openCreator(creator.user_id)} title={creator.display_name || 'Creator'}><CreatorClickAvatar userId={creator.user_id} kind="creator" size={54}/><span>{creator.display_name || creator.channel_name || 'Creator'}</span></button>)}</div> : <div className="cc-inline-empty"><Users size={22}/><span>You are not following any creators yet.</span><button type="button" onClick={() => navigate('discover')}>Discover creators</button></div>}</section>
            <div className="cc-section-heading cc-feed-heading"><div><h2>{tab === 'following' ? 'Following feed' : 'Latest broadcasts'}</h2><p>Updates from your creator network</p></div><span className="cc-live-count">{posts.length} posts</span></div>
            {sharedPost ? <article className="cc-broadcast-card"><div className="cc-broadcast-head"><button type="button" className="cc-creator-identity" onClick={()=>openCreator(sharedPost.creator_id)}><CreatorClickAvatar userId={sharedPost.creator_id} size={44}/><span><strong>{sharedPost.display_name || sharedPost.name || 'Creator'}</strong><small>Shared Creator Clicks post · {formatCreatorTimestamp(sharedPost.created_at) + (sharedPost.is_edited ? ' · Edited' : '')}</small></span></button><button type="button" className="cc-text-link" onClick={()=>setSharedPost(null)}>Close shared post</button></div>{sharedPost.body?<p className="cc-broadcast-copy">{sharedPost.body}</p>:null}<CreatorClickMediaCarousel items={sharedPost.media || []} postId={sharedPost.id}/><CreatorClicksPostControls post={sharedPost} userId={user?.id} onReact={react} onPostUpdated={setSharedPost}/></article> : null}
            {initialLoading && !feedItems.length ? <div className="cc-loading-state" role="status">Loading your creator feed…</div> : feedItems.length ? feedItems.map(post => <article key={post.id} className="cc-broadcast-card"><div className="cc-broadcast-head"><button type="button" className="cc-creator-identity" onClick={() => openCreator(post.creator_id)}><CreatorClickAvatar userId={post.creator_id} size={44}/><span><strong>{post.display_name || post.name || 'Creator'}</strong><small>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</small></span></button><span className="cc-post-kind">BROADCAST</span></div>{post.body ? <p className="cc-broadcast-copy">{post.body}</p> : null}<CreatorClickMediaCarousel items={post.media || []} postId={post.id}/><CreatorClicksPostControls post={post} userId={user?.id} onReact={react} onPostUpdated={updated=>{setPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));setDiscoverPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));}} /></article>) : <div className="cc-empty-state"><div className="cc-empty-icon"><Sparkles size={28}/></div><h3>Your feed is ready for its first story</h3><p>Follow creators to see their latest broadcasts here. Discover channels that match your interests.</p><button type="button" className="cc-primary-button" onClick={() => navigate('discover')}>Discover Creators <ChevronRight size={16}/></button></div>}
          </section><aside className="cc-feed-aside"><div className="cc-side-card"><span className="cc-card-kicker">DISCOVER</span><h3>Find your community</h3><p>Explore creators across topics and interests.</p><button type="button" className="cc-secondary-button" onClick={() => navigate('discover')}>Browse creators <ChevronRight size={15}/></button></div><div className="cc-side-card cc-side-card-soft"><span className="cc-card-kicker">YOUR CHANNEL</span><h3>{profile?.channel_name || 'Create your channel'}</h3><p>{profile ? (profile.follower_count || 0) + ' people follow your updates.' : 'Start sharing updates with your audience.'}</p><button type="button" className="cc-primary-button" onClick={() => navigate('profile')}>{profile ? 'Open My Channel' : 'Create channel'} <ChevronRight size={15}/></button></div></aside></div> : null}

          {tab === 'discover' ? <div className="cc-discover-page"><div className="cc-discover-hero"><div><span className="cc-banner-kicker">DISCOVER SOMETHING NEW</span><h2>Ideas travel further when communities connect.</h2><p>Meet creators, explore new perspectives and follow the channels that inspire you.</p></div><div className="cc-discover-hero-art"><Compass size={52}/><span/></div></div>
            <label className="cc-discover-search"><Search size={19}/><input value={discoverSearch} onChange={event => searchCreators(event.target.value)} placeholder="Search creators..." aria-label="Search creators"/>{discoverSearch ? <button type="button" onClick={() => searchCreators('')} aria-label="Clear search"><X size={16}/></button> : null}</label>
            {discoverSearchBusy ? <p role="status" className="cc-muted">Searching creators…</p> : null}<div className="cc-category-row" aria-label="Creator categories">{categories.map(category => <button type="button" key={category} className={selectedCategory === category ? 'active' : ''} onClick={() => setSelectedCategory(category)}>{category}</button>)}</div>
            <section className="cc-discover-section"><div className="cc-section-heading"><div><h2>Featured creators</h2><p>Channels to get you started</p></div></div>{visibleCreators.length ? <div className="cc-creator-grid">{visibleCreators.slice(0,3).map(creator => <article className="cc-featured-creator" key={creator.user_id}><CreatorClickCover userId={creator.user_id} category={creator.category}/><div className="cc-feature-body"><CreatorClickAvatar userId={creator.user_id} kind="creator" size={58}/><h3>{creator.display_name || creator.channel_name || 'Creator'}</h3><p>{creator.bio || creator.channel_name || 'Creator on CloudComAI'}</p><small>{creator.follower_count ?? 0} followers</small><div><button type="button" className="cc-primary-button" disabled={busy || Number(creator.user_id) === Number(user?.id)} onClick={() => toggleFollow(creator)}>{creator.is_following ? 'Unfollow' : creator.follow_request_pending ? 'Requested · Cancel' : 'Follow'}</button><button type="button" className="cc-secondary-button" onClick={() => openCreator(creator.user_id)}>View Channel</button></div></div></article>)}</div> : <div className="cc-empty-state compact"><h3>{discoverSearch ? 'No matching creator channels found' : 'No creator channels to feature yet'}</h3><p>When creators publish channels, they will appear here.</p></div>}</section>
            <section className="cc-discover-section"><div className="cc-section-heading"><div><h2>Trending broadcasts</h2><p>Recent public creator updates</p></div></div>{discoverPosts.length ? <div className="cc-trending-grid">{discoverPosts.slice(0,6).map(post => <article className="cc-trending-card" key={post.id}><div className="cc-broadcast-head"><button type="button" className="cc-creator-identity" onClick={() => openCreator(post.creator_id)}><CreatorClickAvatar userId={post.creator_id} size={38}/><span><strong>{post.display_name || post.name || 'Creator'}</strong><small>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</small></span></button><span className="cc-trending-tag">RECENT</span></div><p>{post.body || 'Media broadcast'}</p><div className="cc-trending-stats"><span>{post.reaction_count || 0} reactions</span><span>{post.view_count || 0} views</span></div><button type="button" className="cc-text-link" onClick={() => openCreator(post.creator_id)}>View channel <ChevronRight size={14}/></button></article>)}</div> : <p className="cc-muted">Broadcast discovery will appear as creators publish content.</p>}</section>
            <section className="cc-discover-section"><div className="cc-section-heading"><div><h2>All creators</h2><p>Explore the complete creator directory</p></div><span className="cc-live-count">{visibleCreators.length} channels</span></div>{visibleCreators.length ? <div className="cc-directory-grid">{visibleCreators.map(creator => <article className="cc-directory-card" key={creator.user_id}><CreatorClickAvatar userId={creator.user_id} kind="creator" size={50}/><div><strong>{creator.display_name || creator.channel_name || 'Creator'}</strong><p>{creator.bio || creator.category || 'Creator channel'}</p><small>{creator.follower_count ?? 0} followers</small></div><div className="cc-directory-actions"><button type="button" className="cc-secondary-button" onClick={() => openCreator(creator.user_id)}>View Channel</button><button type="button" className="cc-primary-button" disabled={busy || Number(creator.user_id) === Number(user?.id)} onClick={() => toggleFollow(creator)}>{creator.is_following ? 'Unfollow' : 'Follow'}</button></div></article>)}</div> : null}{discoverHasMore ? <div className="cc-discover-pagination"><span>{discoverCreators.length} creators loaded</span><button type="button" className="cc-secondary-button" disabled={discoverSearchBusy} onClick={loadMoreDiscoverCreators}>{discoverSearchBusy ? 'Loading…' : 'Load more creators'}</button></div> : null}</section>
          </div> : null}

          {tab === 'followers' ? <div className="cc-followers-page"><CreatorClicksCommunityManager userId={user?.id} onOpenPost={async postId=>{try{const result=await platformApi.getCreatorClicksPost(postId);setSharedPost(result?.data?.post||null);setTab('feed');}catch(e){setError(e.message||'This saved post is no longer available.');}}} /></div> : null}

          {(tab === 'profile' || tab === 'broadcasts') ? <div className="cc-channel-page">{profile ? <>
            <section className="cc-channel-hero"><div className="cc-channel-cover" style={{backgroundImage:backgroundImageUrl ? 'url("' + backgroundImageUrl + '")' : undefined}}>{!backgroundImageUrl ? <span>YOUR CREATOR SPACE</span> : null}</div><div className="cc-channel-identity">{channelAvatarUrl ? <img src={channelAvatarUrl} alt="Channel profile" style={{width:104,height:104,borderRadius:'50%',objectFit:'cover',border:'4px solid var(--cc-surface)'}}/> : <CreatorClickAvatar userId={profile.user_id} kind="channel" size={104}/>}<div className="cc-channel-title"><h2>{profile.channel_name || profile.display_name}</h2><p>{profile.bio ? 'Creator channel' : 'CloudComAI creator'}</p><span>{profile.bio || 'Welcome to my Creator Clicks channel.'}</span></div><div className="cc-channel-actions">{Number(profile.user_id) === Number(user?.id) ? <><button type="button" className="cc-secondary-button" onClick={startEditProfile}><Camera size={15}/> Edit Channel</button><button type="button" className="cc-secondary-button" disabled title="Channel sharing links are not supported by the current backend"><Share2 size={15}/> Share · Coming soon</button><button type="button" className="cc-primary-button" onClick={() => setComposerOpen(value => !value)}><Plus size={16}/> Create Post</button></> : <><button type="button" className="cc-primary-button" disabled={busy} onClick={async () => { await toggleFollow({user_id:profile.user_id,is_following:!!profile.is_following,follow_request_pending:!!profile.follow_request_pending}); await openCreator(profile.user_id); }}>{profile.is_following?'Following':profile.follow_request_pending?'Requested · Cancel':'Follow'}</button><button type="button" className="cc-danger-button" disabled={busy} onClick={()=>blockCreator(profile.user_id)}>Block</button></>}</div></div><div className="cc-channel-stats"><div><strong>{profile.follower_count ?? 0}</strong><span>Followers</span></div><div><strong>{profile.post_count ?? 0}</strong><span>Posts</span></div><div><strong>{Number(profile.user_id) === Number(user?.id) ? (analytics?.total_views ?? '—') : '—'}</strong><span>Content views</span></div></div></section>
            {Number(profile.user_id) === Number(user?.id) ? <CreatorClicksCommunityManager userId={user?.id} onOpenPost={async postId=>{try{const result=await platformApi.getCreatorClicksPost(postId);setSharedPost(result?.data?.post||null);setTab('feed');}catch(e){setError(e.message||'This saved post is no longer available.');}}} /> : null}
            {composerOpen && Number(profile.user_id) === Number(user?.id) ? <form onSubmit={publish} className="cc-composer-card"><div className="cc-section-heading"><div><h2>Publish a broadcast</h2><p>Share an update with your followers</p></div><button type="button" className="cc-icon-button" onClick={() => setComposerOpen(false)} aria-label="Close composer"><X size={17}/></button></div><div className="cc-post-publish-settings"><label>Who can view this post <select value={publishAudience} onChange={event=>setPublishAudience(event.target.value)}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private · only me</option></select></label>{Object.entries(publishPolicies).map(([key,value])=><label key={key}>{key.replace('_policy','').replace(/^./,s=>s.toUpperCase())} <select value={value} onChange={event=>setPublishPolicies(current=>({...current,[key]:event.target.value}))}><option value="everyone">Everyone who can view</option><option value="followers">Followers only</option><option value="disabled">Disabled</option></select></label>)}</div><textarea value={body} onChange={event => setBody(event.target.value)} maxLength={300} placeholder="What would you like to share?" rows={4}/><div className="cc-composer-tools">{['text','image','video'].map(type=><button type="button" key={type} className={mediaType===type?'active':''} onClick={()=>{setMediaType(type);setSelectedMedia([]);}}>{type==='text'?<Sparkles size={16}/>:type==='image'?<ImageIcon size={16}/>:<Video size={16}/>} {type}</button>)}<span>{[...body].length}/300</span></div>{mediaType!=='text' ? <div className="cc-media-picker"><input type="file" accept={mediaType==='image'?'image/jpeg,image/png,image/webp':'video/mp4,video/quicktime,video/webm'} multiple={mediaType==='image'||mediaType==='video'} onChange={chooseMedia}/><div className="cc-media-previews">{mediaPreviews.map((url,index)=><div key={url}>{mediaType==='image'?<img src={url} alt={'Selected media '+(index+1)}/>:<video src={url} controls/>}<button type="button" onClick={()=>setSelectedMedia(current=>current.filter((_,i)=>i!==index))}>Remove</button></div>)}</div><small>{mediaType==='image'?'Up to 5 images · 10 MB each':'Up to 3 videos · maximum 60 seconds each'}</small></div> : null}<div className="cc-composer-footer"><span>Posts expire after 90 days</span><button type="submit" className="cc-primary-button" disabled={busy || (mediaType==='text'?!body.trim():!selectedMedia.length)}>{busy?'Publishing…':'Publish Post'}</button></div></form> : null}
            <div className="cc-channel-tabs"><button type="button" className="active">Posts</button><button type="button" disabled>Media · Coming soon</button><button type="button" disabled>About · Coming soon</button></div>
            {channelPosts.length ? channelPosts.map(post=><article className="cc-broadcast-card" key={post.id}><div className="cc-broadcast-head"><div className="cc-creator-identity"><CreatorClickAvatar userId={post.creator_id} size={40}/><span><strong>{post.display_name || profile.channel_name}</strong><small>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</small></span></div>{Number(post.creator_id)===Number(user?.id)?<span className="cc-post-owner-actions"><button type="button" className="cc-text-link" disabled={busy} onClick={()=>editPost(post)}>Edit Post</button><button type="button" className="cc-text-link cc-danger-link" onClick={()=>deletePost(post)}>Delete Post</button></span>:null}</div>{post.body?<p className="cc-broadcast-copy">{post.body}</p>:null}<CreatorClickMediaCarousel items={post.media || []} postId={post.id}/><CreatorClicksPostControls post={post} userId={user?.id} onReact={react} onPostUpdated={updated=>setChannelPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item))} /></article>) : <div className="cc-empty-state compact"><h3>No posts published yet</h3><p>Your channel updates will appear here.</p>{Number(profile.user_id)===Number(user?.id)?<button type="button" className="cc-primary-button" onClick={()=>setComposerOpen(true)}><Plus size={16}/> Create your first post</button>:null}</div>}
            {profileHasMore ? <button type="button" className="cc-secondary-button" disabled={busy} onClick={loadMoreProfilePosts}>Load more posts</button> : null}
          </> : recovery?.status === 'recoverable' ? <div className="cc-empty-state"><h2>Your channel is scheduled for permanent deletion</h2><p>You have {recovery.days_remaining ?? 0} days remaining to restore your channel. {recovery.legacy_data_incomplete ? 'Some legacy content may not be recoverable.' : ''}</p><button type="button" className="cc-primary-button" disabled={busy} onClick={restoreChannel}>Restore my channel</button></div> : <div className="cc-create-channel-card"><Sparkles size={28}/><h2>Start your creator journey</h2><p>Create a channel to publish broadcasts and build your audience.</p><input value={channelName} onChange={event=>setChannelName(event.target.value)} maxLength={100} placeholder="Channel name"/><textarea value={channelBio} onChange={event=>setChannelBio(event.target.value)} maxLength={300} rows={3} placeholder="Tell people what your channel is about"/><button type="button" className="cc-primary-button" disabled={busy} onClick={createProfile}>Create my channel</button></div>}</div> : null}

          {tab === 'edit' ? <div className="cc-edit-layout">{profile ? <form className="cc-edit-card" onSubmit={saveChannelDetails}><div className="cc-section-heading"><div><h2>Edit channel profile</h2><p>Keep your channel identity current</p></div><button type="button" className="cc-secondary-button" onClick={()=>setTab('profile')}>Cancel</button></div><label>Channel name<input value={channelName} onChange={event=>setChannelName(event.target.value)} maxLength={100}/></label><label>Channel description<textarea value={channelBio} onChange={event=>setChannelBio(event.target.value)} maxLength={300} rows={4}/></label><div className="cc-edit-media-grid"><div><h3>Profile picture</h3><CreatorClickAvatar userId={profile.user_id} kind="channel" size={76}/><label className="cc-upload-button"><Camera size={15}/> Upload Profile Picture<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>chooseProfilePicture(event,'channel')}/></label>{profile.channel_avatar_path ? <button type="button" className="cc-text-link cc-danger-link" onClick={()=>removeProfilePicture('channel')}>Remove profile picture</button> : null}{pendingProfileMedia.channel ? <img className="cc-edit-preview" src={pendingProfileMedia.channel.preview} alt="Profile image preview"/> : null}{profileMediaErrors.channel ? <p role="alert">{profileMediaErrors.channel}</p> : null}{pendingProfileMedia.channel ? <div className="cc-edit-actions"><button type="button" className="cc-secondary-button" onClick={()=>cancelProfilePicture('channel')}>Cancel image</button><button type="button" className="cc-primary-button" disabled={busy} onClick={()=>saveProfilePicture('channel')}>{busy ? 'Uploading…' : 'Save image'}</button></div> : null}</div><div><h3>Channel cover</h3><div className="cc-edit-cover-preview" style={{backgroundImage:pendingProfileMedia.background?.preview ? 'url("' + pendingProfileMedia.background.preview + '")' : backgroundImageUrl ? 'url("' + backgroundImageUrl + '")' : undefined}}>{!pendingProfileMedia.background && !backgroundImageUrl ? 'No cover image yet' : null}</div><label className="cc-upload-button"><Camera size={15}/> Upload Background Picture<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>chooseProfilePicture(event,'background')}/></label>{profile.background_path ? <button type="button" className="cc-text-link cc-danger-link" onClick={()=>removeProfilePicture('background')}>Remove cover image</button> : null}{pendingProfileMedia.background ? <div className="cc-edit-actions"><button type="button" className="cc-secondary-button" onClick={()=>cancelProfilePicture('background')}>Cancel image</button><button type="button" className="cc-primary-button" disabled={busy} onClick={()=>saveProfilePicture('background')}>Save image</button></div> : null}{profileMediaErrors.background ? <p role="alert">{profileMediaErrors.background}</p> : null}</div></div><div className="cc-edit-footer"><button type="submit" className="cc-primary-button" disabled={busy}>{busy?'Saving…':'Save channel details'}</button></div></form> : <div className="cc-empty-state"><h3>Create your channel first</h3><button type="button" className="cc-primary-button" onClick={()=>setTab('profile')}>Open My Channel</button></div>}</div> : null}

          {tab === 'studio' ? <div className="cc-studio-page"><div className="cc-studio-range"><div><h2>Channel performance</h2><p>Based on recorded Creator Clicks activity</p></div><div>{[7,30,90].map(days=><button type="button" key={days} className={analyticsRange===days?'active':''} onClick={()=>setAnalyticsRange(days)}>{days} days</button>)}</div></div>{analyticsError ? <div className="cc-alert" role="alert">{analyticsError}</div> : null}{analyticsLoading ? <div className="cc-loading-state" role="status">Loading channel analytics…</div> : null}<div className="cc-stats-grid"><div className="cc-stat-card"><span>Total followers</span><strong>{analytics?.total_followers ?? profile?.follower_count ?? '—'}</strong><small>Current channel followers</small></div><div className="cc-stat-card"><span>Total posts</span><strong>{profile?.post_count ?? '—'}</strong><small>Published broadcasts</small></div><div className="cc-stat-card"><span>Content views</span><strong>{analytics?.total_views ?? '—'}</strong><small>Recorded post views</small></div><div className="cc-stat-card"><span>Engagement</span><strong>{analytics?.engagement_rate == null ? '—' : String(analytics.engagement_rate) + '%'}</strong><small>Reactions divided by views</small></div><div className="cc-stat-card"><span>New followers</span><strong>{analytics?.follower_growth ?? '—'}</strong><small>Selected period</small></div><div className="cc-stat-card"><span>Period views</span><strong>{analytics?.period_views ?? '—'}</strong><small>Selected period</small></div></div><section className="cc-studio-section"><div className="cc-section-heading"><div><h2>Recent activity</h2><p>Performance of your latest broadcasts</p></div></div>{analytics?.recent_broadcasts?.length ? analytics.recent_broadcasts.map(item=><div className="cc-activity-row" key={item.id}><div><strong>{item.body || (item.content_type==='video'?'Video broadcast':'Media broadcast')}</strong><small>{formatCreatorTimestamp(item.created_at)}</small></div><span><Eye size={15}/> {item.view_count} views</span><span>{item.reaction_count} reactions</span></div>) : <div className="cc-empty-state compact"><p>{analytics ? 'No recent broadcasts in this period.' : 'Analytics will appear here when recorded channel data is available.'}</p></div>}</section><div className="cc-studio-shortcuts"><button type="button" onClick={()=>navigate('profile')}><UserRound size={18}/> Channel customization <ChevronRight size={15}/></button><button type="button" onClick={()=>navigate('settings')}><Settings size={18}/> Channel settings <ChevronRight size={15}/></button></div><section className="cc-studio-section"><h2>Audience insights</h2><p className="cc-muted">Detailed audience demographics are not available from the current backend. No audience characteristics are estimated or fabricated.</p></section></div> : null}

          {tab === 'live' ? <div className="cc-live-page"><div className="cc-live-visual"><div className="cc-live-glow"/><Radio size={52}/><span>COMING SOON</span></div><button type="button" disabled style={{ ...buttonStyle, opacity:.7, cursor:"not-allowed" }}>Live Stream · Coming Soon</button><h2>Live Streaming is on the horizon</h2><p>We are preparing a dedicated live experience for CloudComAI creators. Streaming, scheduled sessions, live chat and stream notifications are not available yet.</p><div className="cc-live-feature-grid"><div><Radio size={20}/><strong>Scheduled streams</strong><span>Plan upcoming broadcasts</span></div><div><Eye size={20}/><strong>Live discovery</strong><span>Find creators when they go live</span></div><div><Users size={20}/><strong>Live community</strong><span>Interact with viewers in real time</span></div></div></div> : null}

          {tab === 'settings' ? <div className="cc-settings-layout"><section className="cc-settings-card"><h2>Channel settings</h2><p>Manage the channel identity and its lifecycle.</p><button type="button" className="cc-secondary-button" onClick={startEditProfile}>Edit channel profile <ChevronRight size={15}/></button><section className="cc-studio-section"><div className="cc-section-heading"><div><h2>Blocked creators</h2><p>Blocked accounts cannot view your channel or broadcasts.</p></div><button type="button" className="cc-secondary-button" onClick={loadBlockedCreators}>Refresh</button></div>{blockedCreators.length ? blockedCreators.map(item=><div className="cc-activity-row" key={item.user_id}><div><strong>{item.channel_name || item.display_name || item.name || 'Creator'}</strong><small>Blocked {formatCreatorTimestamp(item.created_at)}</small></div><button type="button" className="cc-secondary-button" disabled={busy} onClick={()=>unblockCreator(item)}>Unblock</button></div>) : <p className="cc-muted">You have not blocked any creators.</p>}</section><div className="cc-danger-zone"><span>DANGER ZONE</span><h3>Delete Creator Clicks channel</h3><p>Your channel will be hidden immediately and can be restored within 30 days. After that, its posts and followers will be permanently deleted. Your CloudComAI account, Chats, contacts and Moments remain unchanged.</p><button type="button" className="cc-danger-button" disabled={busy || !profile || Number(profile.user_id)!==Number(user?.id)} onClick={deleteChannel}>Delete Channel</button></div></section></div> : null}
          <footer className="cc-workspace-footer">Creator Clicks is a separate CloudComAI creator space. Chats and Moments remain unchanged.</footer>
        </main>
      </div>
      <nav className="cc-mobile-bottom-nav" aria-label="Creator workspace quick navigation">{[{id:'feed',label:'Home',icon:Home},{id:'discover',label:'Discover',icon:Compass},{id:'studio',label:'Studio',icon:BarChart3},{id:'profile',label:'Channel',icon:UserRound}].map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={tab===item.id?'active':''} onClick={()=>navigate(item.id)}><Icon size={19}/><span>{item.label}</span></button>;})}</nav>
    </div>
  );
}
======= PR #274 — fix/creator-clicks-media-reliability
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Bell, Camera, ChevronRight, Compass, Eye, Home, Image as ImageIcon, Menu, Moon, Plus, Radio, RefreshCw, Search, Settings, Share2, Sparkles, Sun, UserRound, Users, Video, X } from 'lucide-react';
import './CreatorClicksWorkspace.css';
import { platformApi, fetchApiBlob } from '../services/platform';
import CreatorClicksPostControls from './CreatorClicksPostControls';
import CreatorClicksCommunityManager from './CreatorClicksCommunityManager';
import { optimizeImageForUpload } from '../utils/mediaOptimization';

const reactions = ['👍','❤️','😂','🔥','👏','😮','😢'];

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
const buttonStyle = { border: '1px solid var(--cc-border)', borderRadius: 10, padding: '9px 13px', background: 'var(--cc-surface)', color: 'var(--cc-text)', cursor: 'pointer', fontWeight: 650 };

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
    ? <img src={url} alt={kind === 'channel' ? 'Channel picture' : 'Creator picture'} loading="lazy" decoding="async" style={{ width: size, height: size, borderRadius: kind === 'channel' ? 10 : '50%', objectFit: 'cover', flexShrink: 0 }} />
    : <div aria-hidden="true" style={{ width: size, height: size, borderRadius: kind === 'channel' ? 10 : '50%', background: '#eaf0ff', display: 'grid', placeItems: 'center', color: '#3157d5', fontWeight: 800, flexShrink: 0 }}>C</div>;
}

function CreatorClickCover({ userId, category }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true; let objectUrl = '';
    fetchApiBlob('v1/creator-clicks/profile-media', { user_id: userId, kind: 'background' })
      .then(blob => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } })
      .catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [userId]);
  return <div className="cc-feature-cover" style={url ? { backgroundImage: 'url("' + url + '")' } : undefined}><span>{category || 'CREATOR'}</span></div>;
}

function CreatorClickMedia({ item, postId }) {
  const [url, setUrl] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    setUrl('');
    setFailed(false);
    fetchApiBlob('v1/creator-clicks/media', { post_id: postId, file: item.filename }, { signal: controller.signal })
      .then(blob => {
        const expectedMediaPrefix = item.type === 'video' ? 'video/' : 'image/';
        if (!active || !blob || !blob.size || !String(blob.type || '').toLowerCase().startsWith(expectedMediaPrefix)) {
          throw new Error(`The media response was empty or was not a valid ${item.type === 'video' ? 'video' : 'image'}.`);
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { clearTimeout(timeout); });
    return () => { active = false; controller.abort(); clearTimeout(timeout); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [postId, item.filename, attempt]);
  if (failed) return <div role="alert" style={{ padding: 14, margin: '8px 0', borderRadius: 10, background: '#fff7ed', color: '#9a3412' }}>This media could not be loaded. Check your connection or access permissions and try again. <button type="button" style={buttonStyle} onClick={() => setAttempt(value => value + 1)}>Retry</button></div>;
  if (!url) return <p role="status" style={{ color: '#64748b', padding: 12 }}>Loading media…</p>;
  return item.type === 'video'
    ? <video src={url} controls playsInline onError={() => setFailed(true)} style={{ width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 10 }} />
    : <><button type="button" className="cc-media-image-trigger" onClick={() => { setViewerZoom(1); setViewerOpen(true); }} aria-label="Open image fullscreen"><img src={url} alt="Creator post" onError={() => setFailed(true)} style={{ display: 'block', width: '100%', maxHeight: 480, objectFit: 'contain', borderRadius: 10 }} /></button>{viewerOpen ? <div className="cc-image-viewer" role="dialog" aria-modal="true" aria-label="Fullscreen image viewer" onClick={() => setViewerOpen(false)}><button type="button" className="cc-image-viewer-close" onClick={() => setViewerOpen(false)} aria-label="Close image viewer">×</button><div className="cc-image-viewer-tools"><button type="button" onClick={event=>{event.stopPropagation();setViewerZoom(value=>Math.max(1,value/1.5));}}>−</button><span>{Math.round(viewerZoom*100)}%</span><button type="button" onClick={event=>{event.stopPropagation();setViewerZoom(value=>Math.min(4,value*1.5));}}>+</button><button type="button" onClick={event=>{event.stopPropagation();setViewerZoom(1);}}>Reset</button></div><img src={url} alt="Fullscreen creator post" onClick={event=>event.stopPropagation()} onDoubleClick={event=>{event.stopPropagation();setViewerZoom(value=>value>1?1:2);}} onWheel={event=>{event.stopPropagation();setViewerZoom(value=>Math.max(1,Math.min(4,value+(event.deltaY<0?0.2:-0.2))));}} style={{maxWidth:'95vw',maxHeight:'90vh',objectFit:'contain',transform:`scale(${viewerZoom})`,transition:'transform 120ms ease',cursor:viewerZoom>1?'zoom-out':'zoom-in'}}/></div> : null}</>;
}


function CreatorClickMediaCarousel({ items = [], postId }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef(null);
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) return null;
  const current = Math.min(index, safeItems.length - 1);
  const move = delta => setIndex(value => Math.max(0, Math.min(safeItems.length - 1, value + delta)));
  return <div className="cc-media-carousel" aria-label={`Post media ${current + 1} of ${safeItems.length}`}
    onTouchStart={event => { touchStart.current = event.touches?.[0]?.clientX ?? null; }}
    onTouchEnd={event => { if (touchStart.current == null) return; const delta = (event.changedTouches?.[0]?.clientX ?? touchStart.current) - touchStart.current; if (Math.abs(delta) > 45) move(delta < 0 ? 1 : -1); touchStart.current = null; }}>
    <CreatorClickMedia key={safeItems[current].filename} item={safeItems[current]} postId={postId}/>
    {safeItems.length > 1 ? <div className="cc-media-carousel-controls"><button type="button" aria-label="Previous media" disabled={current === 0} onClick={() => move(-1)}>‹</button><span>{current + 1} / {safeItems.length}</span><button type="button" aria-label="Next media" disabled={current === safeItems.length - 1} onClick={() => move(1)}>›</button></div> : null}
    {safeItems.length > 1 ? <div className="cc-media-carousel-dots">{safeItems.map((item, i) => <button key={item.filename} type="button" aria-label={`Show media ${i + 1}`} aria-current={i === current ? 'true' : undefined} onClick={() => setIndex(i)}/>)}</div> : null}
  </div>;
}

export default function CreatorClicksPanel({ user, close, onNotifications, notificationUnreadCount = 0 }) {
  const [, setTimestampTick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setTimestampTick(value => value + 1), 60000); return () => window.clearInterval(timer); }, []);
  const [tab, setTab] = useState('feed');
  const [posts, setPosts] = useState([]);
  const [channelPosts, setChannelPosts] = useState([]);
  const [profileCursor, setProfileCursor] = useState(0);
  const [profileHasMore, setProfileHasMore] = useState(false);
  const [followingCreators, setFollowingCreators] = useState([]);
  const [discoverCreators, setDiscoverCreators] = useState([]);
  const [discoverPage, setDiscoverPage] = useState(0);
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const discoverRequestRef = useRef(0);
  const tabHistoryRef = useRef([]);
  const [discoverPosts, setDiscoverPosts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverSearchBusy, setDiscoverSearchBusy] = useState(false);
  const [body, setBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const [channelBio, setChannelBio] = useState('');
  const [mediaType, setMediaType] = useState('text');
  const [publishAudience, setPublishAudience] = useState('public');
  const [publishPolicies, setPublishPolicies] = useState({ reaction_policy: 'everyone', comment_policy: 'everyone', share_policy: 'everyone', save_policy: 'everyone' });
  const [selectedMedia, setSelectedMedia] = useState([]);
  const [mediaPreviews, setMediaPreviews] = useState([]);
  const [channelAvatarUrl, setChannelAvatarUrl] = useState('');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState('');
  const [pendingProfileMedia, setPendingProfileMedia] = useState({});
  const [profileMediaErrors, setProfileMediaErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [workspaceTheme, setWorkspaceTheme] = useState(() => { try { return window.localStorage.getItem('cloudcomai.creatorClicks.theme') || 'light'; } catch { return 'light'; } });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [analytics, setAnalytics] = useState(null);
  const [analyticsRange, setAnalyticsRange] = useState(30);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [sharedPost, setSharedPost] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [feed, directory, following, discover, own] = await Promise.all([
        platformApi.listCreatorClicksFeed(),
        platformApi.listCreatorDirectory(),
        platformApi.listCreatorClicksFollowingCreators(),
        platformApi.listCreatorClicksDiscoverFeed(),
        platformApi.getCreatorClicksProfile(Number(user?.id)),
      ]);
      const visiblePosts = [...(feed?.data?.posts || []), ...(discover?.data?.posts || [])];
      visiblePosts.forEach(post => { if (Number(post.creator_id) !== Number(user?.id)) platformApi.viewCreatorClick(post.id).catch(() => {}); });
      setPosts(feed?.data?.posts || []);
      setFollowingCreators(following?.data?.creators || []);
      setDiscoverCreators(directory?.data?.creators || []);
      setDiscoverHasMore((directory?.data?.creators || []).length === 100);
      setDiscoverPosts(discover?.data?.posts || []);
      setProfile(own?.data?.profile || null);
      const ownChannelPosts = Array.isArray(own?.data?.posts) ? own.data.posts : [];
      setChannelPosts(ownChannelPosts);
      setProfileCursor(ownChannelPosts.length ? Number(ownChannelPosts[ownChannelPosts.length - 1].id) : 0);
      setProfileHasMore(ownChannelPosts.length >= 20);
      setRecovery(own?.data?.recovery || null);
    } catch (e) {
      try {
        const [feed, directory, following, discover] = await Promise.all([platformApi.listCreatorClicksFeed(), platformApi.listCreatorDirectory(), platformApi.listCreatorClicksFollowingCreators(), platformApi.listCreatorClicksDiscoverFeed()]);
        setPosts(feed?.data?.posts || []);
        setFollowingCreators(directory?.data?.creators || []);
        setDiscoverCreators(directory?.data?.creators || []);
        setDiscoverHasMore((directory?.data?.creators || []).length === 100);
        setDiscoverPosts(discover?.data?.posts || []);
      } catch (inner) { setError(inner?.message || e?.message || 'Unable to load Creator Clicks.'); }
    } finally { setInitialLoading(false); }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const match = window.location.hash.match(/^#app\/creator-clicks\/post\/(\d+)/i);
    if (!match) return undefined;
    let active = true;
    platformApi.getCreatorClicksPost(Number(match[1]))
      .then(result => { if (active) { setSharedPost(result?.data?.post || null); setTab('feed'); } })
      .catch(e => { if (active) setError(e.message || 'This Creator Clicks post is unavailable or its audience no longer permits access.'); });
    return () => { active = false; };
  }, [user?.id]);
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
      form.append('file', await optimizeImageForUpload(pending.file));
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

  const chooseMedia = async event => {
    const files = Array.from(event.target.files || []);
    if (mediaType === 'image') {
      if (files.length > 5) { setError('Choose no more than 5 images per post.'); event.target.value = ''; return; }
      if (files.some(file => file.size > 10 * 1024 * 1024)) { setError('Each image must be 10 MB or smaller.'); event.target.value = ''; return; }
    } else if (mediaType === 'video') {
      if (files.length > 3) { setError('Choose no more than 3 videos per post.'); event.target.value = ''; return; }
      if (files.some(file => file.size > 60 * 1024 * 1024)) { setError('Each Creator Clicks video must be 60 MB or smaller on the current hosting configuration.'); event.target.value = ''; return; }
      try {
        for (const file of files) {
          const objectUrl = URL.createObjectURL(file);
          try {
            const duration = await new Promise((resolve, reject) => {
              const video = document.createElement('video');
              video.preload = 'metadata';
              video.onloadedmetadata = () => resolve(Number(video.duration));
              video.onerror = () => reject(new Error('The selected video duration could not be read. Please choose another MP4 or MOV file.'));
              video.src = objectUrl;
            });
            if (!Number.isFinite(duration) || duration <= 0) throw new Error('The selected video duration could not be verified.');
            if (duration > 60) throw new Error('Each video must be 60 seconds or shorter.');
          } finally { URL.revokeObjectURL(objectUrl); }
        }
      } catch (error) { setError(error.message || 'Unable to verify video duration.'); event.target.value = ''; return; }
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

  const editPost = async post => {
    if (Number(post.creator_id) !== Number(user?.id) || busy) return;
    const caption = window.prompt('Edit post caption', post.body || '');
    if (caption === null) return;
    setBusy(true); setError('');
    try {
      await platformApi.updateCreatorClickPost(post.id, { body: caption.trim(), content_type: post.content_type || 'text', media: post.media || [], audience: post.audience || 'public', reaction_policy: post.reaction_policy || 'everyone', comment_policy: post.comment_policy || 'everyone', share_policy: post.share_policy || 'everyone', save_policy: post.save_policy || 'everyone' });
      await load();
      if (Number(profile?.user_id) === Number(user?.id)) await openCreator(Number(user.id));
    } catch (e) { setError(e.message || 'Unable to edit this post.'); }
    finally { setBusy(false); }
  };

  const publish = async event => {
    event?.preventDefault?.();
    if ((mediaType === 'text' && !body.trim()) || busy) return;
    setBusy(true); setError('');
    try {
      if (mediaType === 'text') {
        await platformApi.publishCreatorClick(body.trim(), {}, { audience: publishAudience, ...publishPolicies });
      } else {
        if (!selectedMedia.length) throw new Error('Choose media before publishing.');
        if (mediaType === 'video' && (selectedMedia.length < 1 || selectedMedia.length > 3)) throw new Error('Choose between 1 and 3 videos per post.');
        const uploaded = [];
        for (const file of selectedMedia) {
          const form = new FormData();
          const uploadFile = mediaType === 'image' ? await optimizeImageForUpload(file) : file;
          form.append('file', uploadFile);
          const response = await platformApi.uploadCreatorClicksMedia(form);
          const media = response?.data || {};
          if (!media.filename || !media.type) throw new Error('The media upload did not return a valid file.');
          uploaded.push(media);
        }
        await platformApi.publishCreatorClickMedia({ content_type: mediaType, body: body.trim(), media: uploaded, audience: publishAudience, ...publishPolicies });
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
      else if (creator.follow_request_pending) await platformApi.cancelCreatorClicksFollowRequest(creator.user_id);
      else await platformApi.followCreator(creator.user_id);
      await load();
      if (tab === 'profile') await openCreator(creator.user_id);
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
    if (tab !== 'profile') tabHistoryRef.current.push(tab);
    setBusy(true); setError('');
    try {
      const result = await platformApi.getCreatorClicksProfile(creatorId);
      setProfile(result?.data?.profile || null);
      setRecovery(Number(creatorId) === Number(user?.id) ? (result?.data?.recovery || null) : null);
      const nextChannelPosts = Array.isArray(result?.data?.posts) ? result.data.posts : [];
      setChannelPosts(nextChannelPosts);
      setProfileCursor(nextChannelPosts.length ? Number(nextChannelPosts[nextChannelPosts.length - 1].id) : 0);
      setProfileHasMore(nextChannelPosts.length >= 20);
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
      setChannelPosts(current => [...current, ...nextPosts]);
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

  const deletePost = async post => {
    if (Number(post.creator_id) !== Number(user?.id)) return;
    if (!window.confirm('Delete this post? Only this selected post will be deleted. Your Creator Clicks channel and other posts will remain.')) return;
    setBusy(true); setError('');
    try {
      await platformApi.deleteCreatorClick(post.id);
      setPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
      setChannelPosts(current => current.filter(item => Number(item.id) !== Number(post.id)));
      if (Number(profile?.user_id) === Number(user?.id)) {
        const refreshed = await platformApi.getCreatorClicksProfile(Number(user.id));
        setProfile(refreshed?.data?.profile || null);
        setChannelPosts(Array.isArray(refreshed?.data?.posts) ? refreshed.data.posts : []);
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
      setChannelPosts([]);
      setProfileCursor(0);
      setProfileHasMore(false);
      await load();
      setTab('profile');
    } catch (e) { setError(e.message || 'Unable to delete your Creator Clicks channel.'); }
    finally { setBusy(false); }
  };

  const loadAnalytics = useCallback(async (days = analyticsRange) => {
    setAnalyticsLoading(true); setAnalyticsError('');
    try { const result = await platformApi.getCreatorClicksAnalytics(Number(days)); setAnalytics(result?.data || null); }
    catch (e) { setAnalyticsError(e.message || 'Analytics are temporarily unavailable.'); }
    finally { setAnalyticsLoading(false); }
  }, [analyticsRange]);

  useEffect(() => { try { window.localStorage.setItem('cloudcomai.creatorClicks.theme', workspaceTheme); } catch { /* Storage may be unavailable. */ } }, [workspaceTheme]);
  useEffect(() => {
    const previous = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const onKeyDown = event => { if (event.key === 'Escape') { if (accountMenuOpen) setAccountMenuOpen(false); else if (mobileMenuOpen) setMobileMenuOpen(false); else close(); } };
    window.addEventListener('keydown', onKeyDown);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKeyDown); };
  }, [close, accountMenuOpen, mobileMenuOpen]);
  useEffect(() => { if (tab === 'studio') loadAnalytics(analyticsRange); }, [tab, analyticsRange, loadAnalytics]);

  const followedCreators = useMemo(() => followingCreators.filter(item => item.is_following), [followingCreators]);
  const feedItems = useMemo(() => tab === 'feed' ? [...posts, ...discoverPosts].filter((item, index, all) => all.findIndex(other => Number(other.id) === Number(item.id)) === index).sort((a,b) => new Date(b.created_at) - new Date(a.created_at)) : posts, [tab, posts, discoverPosts]);
  const categories = useMemo(() => ['All', ...new Set(discoverCreators.map(item => item.category).filter(Boolean))], [discoverCreators]);
  const visibleCreators = useMemo(() => selectedCategory === 'All' ? discoverCreators : discoverCreators.filter(item => item.category === selectedCategory), [discoverCreators, selectedCategory]);
  const startEditProfile = () => { setChannelName(profile?.channel_name || profile?.display_name || ''); setChannelBio(profile?.bio || ''); setTab('edit'); };
  const saveChannelDetails = async event => {
    event?.preventDefault?.(); if (busy || !profile || Number(profile.user_id) !== Number(user?.id)) return;
    setBusy(true); setError('');
    try { const result = await platformApi.saveCreatorClicksProfile({ display_name: profile.display_name || user?.name || 'Creator', channel_name: channelName.trim(), bio: channelBio.trim(), category: profile.category || 'Creator' }); setProfile(result?.data?.profile || null); await load(); setTab('profile'); }
    catch (e) { setError(e.message || 'Unable to save channel details.'); } finally { setBusy(false); }
  };
  const navItems = [
    { id: 'feed', label: 'Home Feed', icon: Home }, { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'following', label: 'Following', icon: Users }, { id: 'profile', label: 'My Channel', icon: UserRound },
    { id: 'studio', label: 'Creator Studio', icon: BarChart3 }, { id: 'live', label: 'Live Streaming', icon: Radio },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];
  const navigate = next => {
    if (next !== tab && next !== 'profile') tabHistoryRef.current.push(tab);
    setTab(next); setMobileMenuOpen(false);
    if (next === 'feed' || next === 'following') load();
    if (next === 'discover') searchCreators(discoverSearch);
    if (next === 'profile') openCreator(Number(user?.id));
  };
  const goBack = () => {
    const previous = tabHistoryRef.current.pop();
    if (previous) { setTab(previous); setMobileMenuOpen(false); return; }
    close();
  };
  const creatorInitial = (user?.name || 'C').trim().charAt(0).toUpperCase();

  return (
    <div className={'cc-workspace ' + (workspaceTheme === 'dark' ? 'cc-dark' : '')} data-theme={workspaceTheme}>
      <header className="cc-topbar">
        <button type="button" className="cc-workspace-back" onClick={goBack} aria-label="Go back"><ArrowLeft size={17}/><span>Back</span></button><div className="cc-brand-lockup"><span className="cc-brand-mark"><Sparkles size={19}/></span><span><strong>CloudComAI</strong><small>CREATOR CLICKS</small></span></div>
        <label className="cc-global-search"><Search size={18}/><input value={discoverSearch} onFocus={() => { if (tab !== 'discover') navigate('discover'); }} onChange={event => searchCreators(event.target.value)} placeholder="Search creators..." aria-label="Search creators"/></label>
        <div className="cc-top-actions">
          <button type="button" className="cc-icon-button" onClick={() => setWorkspaceTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={workspaceTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>{workspaceTheme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <button type="button" className="cc-icon-button cc-notification-button" onClick={onNotifications} aria-label={notificationUnreadCount ? 'Notifications, ' + notificationUnreadCount + ' unread' : 'Notifications'}><Bell size={18}/>{notificationUnreadCount > 0 ? <span>{notificationUnreadCount > 99 ? '99+' : notificationUnreadCount}</span> : null}</button>
          <div className="cc-account-wrap"><button type="button" className="cc-account-button" onClick={() => setAccountMenuOpen(value => !value)} aria-expanded={accountMenuOpen}><span className="cc-account-avatar">{creatorInitial}</span><span className="cc-account-name">{user?.name || 'Account'}</span><ChevronRight size={15}/></button>
            {accountMenuOpen ? <div className="cc-account-menu"><button type="button" onClick={() => { setAccountMenuOpen(false); close(); }}>Return to Messenger</button><button type="button" onClick={() => { setAccountMenuOpen(false); setTab('settings'); }}>Creator settings</button></div> : null}</div>
          <button type="button" className="cc-return-button" onClick={close}><ArrowLeft size={16}/> Return to Messenger</button>
          <button type="button" className="cc-icon-button cc-mobile-menu-toggle" onClick={() => setMobileMenuOpen(value => !value)} aria-label="Open creator navigation">{mobileMenuOpen ? '×' : <Menu size={19}/>}</button>
        </div>
      </header>
      <div className="cc-workspace-body">
        <aside className="cc-sidebar" aria-label="Creator Clicks navigation"><div className="cc-sidebar-label">WORKSPACE</div>
          {navItems.map(item => { const Icon = item.icon; return <button type="button" key={item.id} className={'cc-nav-item ' + (tab === item.id || (item.id === 'profile' && tab === 'edit') ? 'active' : '')} onClick={() => navigate(item.id)}><Icon size={18}/><span>{item.label}</span></button>; })}
          <div className="cc-sidebar-bottom"><div className="cc-sidebar-tip"><Sparkles size={17}/><strong>Build your audience</strong><p>Publish consistently and connect with your community.</p><button type="button" onClick={() => { setComposerOpen(true); setTab('profile'); }}>Create a post <Plus size={14}/></button></div><button type="button" className="cc-sidebar-messenger" onClick={close}><ArrowLeft size={16}/> Back to Messenger</button></div>
        </aside>
        {mobileMenuOpen ? <div className="cc-mobile-drawer"><div className="cc-mobile-drawer-head"><strong>Creator workspace</strong><button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation"><X size={18}/></button></div>{navItems.map(item => { const Icon = item.icon; return <button type="button" key={item.id} className={'cc-nav-item ' + (tab === item.id ? 'active' : '')} onClick={() => navigate(item.id)}><Icon size={18}/>{item.label}</button>; })}<button type="button" className="cc-nav-item" onClick={() => setWorkspaceTheme(value => value === 'dark' ? 'light' : 'dark')}>{workspaceTheme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}Switch to {workspaceTheme === 'dark' ? 'light' : 'dark'} theme</button><button type="button" className="cc-nav-item" onClick={close}><ArrowLeft size={18}/>Return to Messenger</button></div> : null}
        <main className="cc-main-scroll">
          <div className="cc-page-heading"><div><p className="cc-eyebrow">YOUR CREATOR SPACE</p><h1>{({feed:'Home Feed',discover:'Discover creators',following:'Following',profile:'My Channel',edit:'Edit Channel',studio:'Creator Studio',live:'Live Streaming',settings:'Channel Settings'})[tab] || 'Creator Clicks'}</h1><p>{({feed:'Fresh broadcasts from the creators you follow.',discover:'Find voices, communities and channels worth following.',following:'Stay close to the creators you care about.',profile:'Your channel, your community, your content.',edit:'Update your channel identity and visual presence.',studio:'Understand your channel performance and manage content.',live:'A new way to connect with your audience is on the horizon.',settings:'Manage your channel and its account-level actions.'})[tab]}</p></div>
            <div className="cc-heading-actions"><button type="button" className="cc-secondary-button" onClick={() => { load(); if (tab === 'studio') loadAnalytics(analyticsRange); }} disabled={busy}><RefreshCw size={16}/> Refresh</button>{profile && Number(profile.user_id) === Number(user?.id) && ['feed','profile','studio'].includes(tab) ? <button type="button" className="cc-primary-button" onClick={() => { setTab('profile'); setComposerOpen(true); }}><Plus size={16}/> Create Post</button> : null}</div>
          </div>
          {error ? <div className="cc-alert" role="alert">{error}</div> : null}

          {(tab === 'feed' || tab === 'following') ? <div className="cc-feed-layout"><section className="cc-feed-column">
            {tab === 'feed' ? <div className="cc-welcome-banner"><div><span className="cc-banner-kicker">CREATOR COMMUNITY</span><h2>Your next favourite creator is one discovery away.</h2><p>Explore fresh perspectives and updates from the channels you follow.</p><button type="button" onClick={() => navigate('discover')}>Explore creators <ChevronRight size={16}/></button></div><div className="cc-banner-art"><span className="cc-orbit cc-orbit-one"/><span className="cc-orbit cc-orbit-two"/><Sparkles size={44}/></div></div> : null}
            <section className="cc-following-strip"><div className="cc-section-heading"><div><h2>Following</h2><p>Creators you have connected with</p></div><button type="button" onClick={() => navigate('discover')}>Discover more <ChevronRight size={15}/></button></div>
              {followedCreators.length ? <div className="cc-following-avatars">{followedCreators.map(creator => <button type="button" key={creator.user_id} onClick={() => openCreator(creator.user_id)} title={creator.display_name || 'Creator'}><CreatorClickAvatar userId={creator.user_id} kind="creator" size={54}/><span>{creator.display_name || creator.channel_name || 'Creator'}</span></button>)}</div> : <div className="cc-inline-empty"><Users size={22}/><span>You are not following any creators yet.</span><button type="button" onClick={() => navigate('discover')}>Discover creators</button></div>}</section>
            <div className="cc-section-heading cc-feed-heading"><div><h2>{tab === 'following' ? 'Following feed' : 'Latest broadcasts'}</h2><p>Updates from your creator network</p></div><span className="cc-live-count">{posts.length} posts</span></div>
            {sharedPost ? <article className="cc-broadcast-card"><div className="cc-broadcast-head"><button type="button" className="cc-creator-identity" onClick={()=>openCreator(sharedPost.creator_id)}><CreatorClickAvatar userId={sharedPost.creator_id} size={44}/><span><strong>{sharedPost.display_name || sharedPost.name || 'Creator'}</strong><small>Shared Creator Clicks post · {formatCreatorTimestamp(sharedPost.created_at) + (sharedPost.is_edited ? ' · Edited' : '')}</small></span></button><button type="button" className="cc-text-link" onClick={()=>setSharedPost(null)}>Close shared post</button></div>{sharedPost.body?<p className="cc-broadcast-copy">{sharedPost.body}</p>:null}<CreatorClickMediaCarousel items={sharedPost.media || []} postId={sharedPost.id}/><CreatorClicksPostControls post={sharedPost} userId={user?.id} onReact={react} onPostUpdated={setSharedPost}/></article> : null}
            {initialLoading && !feedItems.length ? <div className="cc-loading-state" role="status">Loading your creator feed…</div> : feedItems.length ? feedItems.map(post => <article key={post.id} className="cc-broadcast-card"><div className="cc-broadcast-head"><button type="button" className="cc-creator-identity" onClick={() => openCreator(post.creator_id)}><CreatorClickAvatar userId={post.creator_id} size={44}/><span><strong>{post.display_name || post.name || 'Creator'}</strong><small>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</small></span></button><span className="cc-post-kind">BROADCAST</span></div>{post.body ? <p className="cc-broadcast-copy">{post.body}</p> : null}<CreatorClickMediaCarousel items={post.media || []} postId={post.id}/><CreatorClicksPostControls post={post} userId={user?.id} onReact={react} onPostUpdated={updated=>{setPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));setDiscoverPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item));}} /></article>) : <div className="cc-empty-state"><div className="cc-empty-icon"><Sparkles size={28}/></div><h3>Your feed is ready for its first story</h3><p>Follow creators to see their latest broadcasts here. Discover channels that match your interests.</p><button type="button" className="cc-primary-button" onClick={() => navigate('discover')}>Discover Creators <ChevronRight size={16}/></button></div>}
          </section><aside className="cc-feed-aside"><div className="cc-side-card"><span className="cc-card-kicker">DISCOVER</span><h3>Find your community</h3><p>Explore creators across topics and interests.</p><button type="button" className="cc-secondary-button" onClick={() => navigate('discover')}>Browse creators <ChevronRight size={15}/></button></div><div className="cc-side-card cc-side-card-soft"><span className="cc-card-kicker">YOUR CHANNEL</span><h3>{profile?.channel_name || 'Create your channel'}</h3><p>{profile ? (profile.follower_count || 0) + ' people follow your updates.' : 'Start sharing updates with your audience.'}</p><button type="button" className="cc-primary-button" onClick={() => navigate('profile')}>{profile ? 'Open My Channel' : 'Create channel'} <ChevronRight size={15}/></button></div></aside></div> : null}

          {tab === 'discover' ? <div className="cc-discover-page"><div className="cc-discover-hero"><div><span className="cc-banner-kicker">DISCOVER SOMETHING NEW</span><h2>Ideas travel further when communities connect.</h2><p>Meet creators, explore new perspectives and follow the channels that inspire you.</p></div><div className="cc-discover-hero-art"><Compass size={52}/><span/></div></div>
            <label className="cc-discover-search"><Search size={19}/><input value={discoverSearch} onChange={event => searchCreators(event.target.value)} placeholder="Search creators..." aria-label="Search creators"/>{discoverSearch ? <button type="button" onClick={() => searchCreators('')} aria-label="Clear search"><X size={16}/></button> : null}</label>
            {discoverSearchBusy ? <p role="status" className="cc-muted">Searching creators…</p> : null}<div className="cc-category-row" aria-label="Creator categories">{categories.map(category => <button type="button" key={category} className={selectedCategory === category ? 'active' : ''} onClick={() => setSelectedCategory(category)}>{category}</button>)}</div>
            <section className="cc-discover-section"><div className="cc-section-heading"><div><h2>Featured creators</h2><p>Channels to get you started</p></div></div>{visibleCreators.length ? <div className="cc-creator-grid">{visibleCreators.slice(0,3).map(creator => <article className="cc-featured-creator" key={creator.user_id}><CreatorClickCover userId={creator.user_id} category={creator.category}/><div className="cc-feature-body"><CreatorClickAvatar userId={creator.user_id} kind="creator" size={58}/><h3>{creator.display_name || creator.channel_name || 'Creator'}</h3><p>{creator.bio || creator.channel_name || 'Creator on CloudComAI'}</p><small>{creator.follower_count ?? 0} followers</small><div><button type="button" className="cc-primary-button" disabled={busy || Number(creator.user_id) === Number(user?.id)} onClick={() => toggleFollow(creator)}>{creator.is_following ? 'Unfollow' : creator.follow_request_pending ? 'Requested · Cancel' : 'Follow'}</button><button type="button" className="cc-secondary-button" onClick={() => openCreator(creator.user_id)}>View Channel</button></div></div></article>)}</div> : <div className="cc-empty-state compact"><h3>{discoverSearch ? 'No matching creator channels found' : 'No creator channels to feature yet'}</h3><p>When creators publish channels, they will appear here.</p></div>}</section>
            <section className="cc-discover-section"><div className="cc-section-heading"><div><h2>Trending broadcasts</h2><p>Recent public creator updates</p></div></div>{discoverPosts.length ? <div className="cc-trending-grid">{discoverPosts.slice(0,6).map(post => <article className="cc-trending-card" key={post.id}><div className="cc-broadcast-head"><button type="button" className="cc-creator-identity" onClick={() => openCreator(post.creator_id)}><CreatorClickAvatar userId={post.creator_id} size={38}/><span><strong>{post.display_name || post.name || 'Creator'}</strong><small>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</small></span></button><span className="cc-trending-tag">RECENT</span></div><p>{post.body || 'Media broadcast'}</p><div className="cc-trending-stats"><span>{post.reaction_count || 0} reactions</span><span>{post.view_count || 0} views</span></div><button type="button" className="cc-text-link" onClick={() => openCreator(post.creator_id)}>View channel <ChevronRight size={14}/></button></article>)}</div> : <p className="cc-muted">Broadcast discovery will appear as creators publish content.</p>}</section>
            <section className="cc-discover-section"><div className="cc-section-heading"><div><h2>All creators</h2><p>Explore the complete creator directory</p></div><span className="cc-live-count">{visibleCreators.length} channels</span></div>{visibleCreators.length ? <div className="cc-directory-grid">{visibleCreators.map(creator => <article className="cc-directory-card" key={creator.user_id}><CreatorClickAvatar userId={creator.user_id} kind="creator" size={50}/><div><strong>{creator.display_name || creator.channel_name || 'Creator'}</strong><p>{creator.bio || creator.category || 'Creator channel'}</p><small>{creator.follower_count ?? 0} followers</small></div><div className="cc-directory-actions"><button type="button" className="cc-secondary-button" onClick={() => openCreator(creator.user_id)}>View Channel</button><button type="button" className="cc-primary-button" disabled={busy || Number(creator.user_id) === Number(user?.id)} onClick={() => toggleFollow(creator)}>{creator.is_following ? 'Unfollow' : 'Follow'}</button></div></article>)}</div> : null}{discoverHasMore ? <div className="cc-discover-pagination"><span>{discoverCreators.length} creators loaded</span><button type="button" className="cc-secondary-button" disabled={discoverSearchBusy} onClick={loadMoreDiscoverCreators}>{discoverSearchBusy ? 'Loading…' : 'Load more creators'}</button></div> : null}</section>
          </div> : null}

          {tab === 'profile' ? <div className="cc-channel-page">{profile ? <>
            <section className="cc-channel-hero"><div className="cc-channel-cover" style={{backgroundImage:backgroundImageUrl ? 'url("' + backgroundImageUrl + '")' : undefined}}>{!backgroundImageUrl ? <span>YOUR CREATOR SPACE</span> : null}</div><div className="cc-channel-identity">{channelAvatarUrl ? <img src={channelAvatarUrl} alt="Channel profile" style={{width:104,height:104,borderRadius:'50%',objectFit:'cover',border:'4px solid var(--cc-surface)'}}/> : <CreatorClickAvatar userId={profile.user_id} kind="channel" size={104}/>}<div className="cc-channel-title"><h2>{profile.channel_name || profile.display_name}</h2><p>{profile.bio ? 'Creator channel' : 'CloudComAI creator'}</p><span>{profile.bio || 'Welcome to my Creator Clicks channel.'}</span></div><div className="cc-channel-actions">{Number(profile.user_id) === Number(user?.id) ? <><button type="button" className="cc-secondary-button" onClick={startEditProfile}><Camera size={15}/> Edit Channel</button><button type="button" className="cc-secondary-button" disabled title="Channel sharing links are not supported by the current backend"><Share2 size={15}/> Share · Coming soon</button><button type="button" className="cc-primary-button" onClick={() => setComposerOpen(value => !value)}><Plus size={16}/> Create Post</button></> : <button type="button" className="cc-primary-button" disabled={busy} onClick={async () => { await toggleFollow({user_id:profile.user_id,is_following:!!profile.is_following,follow_request_pending:!!profile.follow_request_pending}); await openCreator(profile.user_id); }}>{profile.is_following?'Following':profile.follow_request_pending?'Requested · Cancel':'Follow'}</button>}</div></div><div className="cc-channel-stats"><div><strong>{profile.follower_count ?? 0}</strong><span>Followers</span></div><div><strong>{profile.post_count ?? 0}</strong><span>Posts</span></div><div><strong>{Number(profile.user_id) === Number(user?.id) ? (analytics?.total_views ?? '—') : '—'}</strong><span>Content views</span></div></div></section>
            {Number(profile.user_id) === Number(user?.id) ? <CreatorClicksCommunityManager userId={user?.id} onOpenPost={async postId=>{try{const result=await platformApi.getCreatorClicksPost(postId);setSharedPost(result?.data?.post||null);setTab('feed');}catch(e){setError(e.message||'This saved post is no longer available.');}}} /> : null}
            {composerOpen && Number(profile.user_id) === Number(user?.id) ? <form onSubmit={publish} className="cc-composer-card"><div className="cc-section-heading"><div><h2>Publish a broadcast</h2><p>Share an update with your followers</p></div><button type="button" className="cc-icon-button" onClick={() => setComposerOpen(false)} aria-label="Close composer"><X size={17}/></button></div><div className="cc-post-publish-settings"><label>Who can view this post <select value={publishAudience} onChange={event=>setPublishAudience(event.target.value)}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private · only me</option></select></label>{Object.entries(publishPolicies).map(([key,value])=><label key={key}>{key.replace('_policy','').replace(/^./,s=>s.toUpperCase())} <select value={value} onChange={event=>setPublishPolicies(current=>({...current,[key]:event.target.value}))}><option value="everyone">Everyone who can view</option><option value="followers">Followers only</option><option value="disabled">Disabled</option></select></label>)}</div><textarea value={body} onChange={event => setBody(event.target.value)} maxLength={300} placeholder="What would you like to share?" rows={4}/><div className="cc-composer-tools">{['text','image','video'].map(type=><button type="button" key={type} className={mediaType===type?'active':''} onClick={()=>{setMediaType(type);setSelectedMedia([]);}}>{type==='text'?<Sparkles size={16}/>:type==='image'?<ImageIcon size={16}/>:<Video size={16}/>} {type}</button>)}<span>{[...body].length}/300</span></div>{mediaType!=='text' ? <div className="cc-media-picker"><input type="file" accept={mediaType==='image'?'image/jpeg,image/png,image/webp':'video/mp4,video/quicktime,video/webm'} multiple={mediaType==='image'||mediaType==='video'} onChange={chooseMedia}/><div className="cc-media-previews">{mediaPreviews.map((url,index)=><div key={url}>{mediaType==='image'?<img src={url} alt={'Selected media '+(index+1)}/>:<video src={url} controls/>}<button type="button" onClick={()=>setSelectedMedia(current=>current.filter((_,i)=>i!==index))}>Remove</button></div>)}</div><small>{mediaType==='image'?'Up to 5 images · 10 MB each':'Up to 3 videos · maximum 60 seconds each'}</small></div> : null}<div className="cc-composer-footer"><span>Posts expire after 90 days</span><button type="submit" className="cc-primary-button" disabled={busy || (mediaType==='text'?!body.trim():!selectedMedia.length)}>{busy?'Publishing…':'Publish Post'}</button></div></form> : null}
            <div className="cc-channel-tabs"><button type="button" className="active">Posts</button><button type="button" disabled>Media · Coming soon</button><button type="button" disabled>About · Coming soon</button></div>
            {channelPosts.length ? channelPosts.map(post=><article className="cc-broadcast-card" key={post.id}><div className="cc-broadcast-head"><div className="cc-creator-identity"><CreatorClickAvatar userId={post.creator_id} size={40}/><span><strong>{post.display_name || profile.channel_name}</strong><small>{formatCreatorTimestamp(post.created_at) + (post.is_edited ? ' · Edited' : '')}</small></span></div>{Number(post.creator_id)===Number(user?.id)?<span className="cc-post-owner-actions"><button type="button" className="cc-text-link" disabled={busy} onClick={()=>editPost(post)}>Edit Post</button><button type="button" className="cc-text-link cc-danger-link" onClick={()=>deletePost(post)}>Delete Post</button></span>:null}</div>{post.body?<p className="cc-broadcast-copy">{post.body}</p>:null}<CreatorClickMediaCarousel items={post.media || []} postId={post.id}/><CreatorClicksPostControls post={post} userId={user?.id} onReact={react} onPostUpdated={updated=>setChannelPosts(items=>items.map(item=>Number(item.id)===Number(updated.id)?updated:item))} /></article>) : <div className="cc-empty-state compact"><h3>No posts published yet</h3><p>Your channel updates will appear here.</p>{Number(profile.user_id)===Number(user?.id)?<button type="button" className="cc-primary-button" onClick={()=>setComposerOpen(true)}><Plus size={16}/> Create your first post</button>:null}</div>}
            {profileHasMore ? <button type="button" className="cc-secondary-button" disabled={busy} onClick={loadMoreProfilePosts}>Load more posts</button> : null}
          </> : recovery?.status === 'recoverable' ? <div className="cc-empty-state"><h2>Your channel is scheduled for permanent deletion</h2><p>You have {recovery.days_remaining ?? 0} days remaining to restore your channel. {recovery.legacy_data_incomplete ? 'Some legacy content may not be recoverable.' : ''}</p><button type="button" className="cc-primary-button" disabled={busy} onClick={restoreChannel}>Restore my channel</button></div> : <div className="cc-create-channel-card"><Sparkles size={28}/><h2>Start your creator journey</h2><p>Create a channel to publish broadcasts and build your audience.</p><input value={channelName} onChange={event=>setChannelName(event.target.value)} maxLength={100} placeholder="Channel name"/><textarea value={channelBio} onChange={event=>setChannelBio(event.target.value)} maxLength={300} rows={3} placeholder="Tell people what your channel is about"/><button type="button" className="cc-primary-button" disabled={busy} onClick={createProfile}>Create my channel</button></div>}</div> : null}

          {tab === 'edit' ? <div className="cc-edit-layout">{profile ? <form className="cc-edit-card" onSubmit={saveChannelDetails}><div className="cc-section-heading"><div><h2>Edit channel profile</h2><p>Keep your channel identity current</p></div><button type="button" className="cc-secondary-button" onClick={()=>setTab('profile')}>Cancel</button></div><label>Channel name<input value={channelName} onChange={event=>setChannelName(event.target.value)} maxLength={100}/></label><label>Channel description<textarea value={channelBio} onChange={event=>setChannelBio(event.target.value)} maxLength={300} rows={4}/></label><div className="cc-edit-media-grid"><div><h3>Profile picture</h3><CreatorClickAvatar userId={profile.user_id} kind="channel" size={76}/><label className="cc-upload-button"><Camera size={15}/> Upload Profile Picture<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>chooseProfilePicture(event,'channel')}/></label>{profile.channel_avatar_path ? <button type="button" className="cc-text-link cc-danger-link" onClick={()=>removeProfilePicture('channel')}>Remove profile picture</button> : null}{pendingProfileMedia.channel ? <img className="cc-edit-preview" src={pendingProfileMedia.channel.preview} alt="Profile image preview"/> : null}{profileMediaErrors.channel ? <p role="alert">{profileMediaErrors.channel}</p> : null}{pendingProfileMedia.channel ? <div className="cc-edit-actions"><button type="button" className="cc-secondary-button" onClick={()=>cancelProfilePicture('channel')}>Cancel image</button><button type="button" className="cc-primary-button" disabled={busy} onClick={()=>saveProfilePicture('channel')}>{busy ? 'Uploading…' : 'Save image'}</button></div> : null}</div><div><h3>Channel cover</h3><div className="cc-edit-cover-preview" style={{backgroundImage:pendingProfileMedia.background?.preview ? 'url("' + pendingProfileMedia.background.preview + '")' : backgroundImageUrl ? 'url("' + backgroundImageUrl + '")' : undefined}}>{!pendingProfileMedia.background && !backgroundImageUrl ? 'No cover image yet' : null}</div><label className="cc-upload-button"><Camera size={15}/> Upload Background Picture<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>chooseProfilePicture(event,'background')}/></label>{profile.background_path ? <button type="button" className="cc-text-link cc-danger-link" onClick={()=>removeProfilePicture('background')}>Remove cover image</button> : null}{pendingProfileMedia.background ? <div className="cc-edit-actions"><button type="button" className="cc-secondary-button" onClick={()=>cancelProfilePicture('background')}>Cancel image</button><button type="button" className="cc-primary-button" disabled={busy} onClick={()=>saveProfilePicture('background')}>Save image</button></div> : null}{profileMediaErrors.background ? <p role="alert">{profileMediaErrors.background}</p> : null}</div></div><div className="cc-edit-footer"><button type="submit" className="cc-primary-button" disabled={busy}>{busy?'Saving…':'Save channel details'}</button></div></form> : <div className="cc-empty-state"><h3>Create your channel first</h3><button type="button" className="cc-primary-button" onClick={()=>setTab('profile')}>Open My Channel</button></div>}</div> : null}

          {tab === 'studio' ? <div className="cc-studio-page"><div className="cc-studio-range"><div><h2>Channel performance</h2><p>Based on recorded Creator Clicks activity</p></div><div>{[7,30,90].map(days=><button type="button" key={days} className={analyticsRange===days?'active':''} onClick={()=>setAnalyticsRange(days)}>{days} days</button>)}</div></div>{analyticsError ? <div className="cc-alert" role="alert">{analyticsError}</div> : null}{analyticsLoading ? <div className="cc-loading-state" role="status">Loading channel analytics…</div> : null}<div className="cc-stats-grid"><div className="cc-stat-card"><span>Total followers</span><strong>{analytics?.total_followers ?? profile?.follower_count ?? '—'}</strong><small>Current channel followers</small></div><div className="cc-stat-card"><span>Total posts</span><strong>{profile?.post_count ?? '—'}</strong><small>Published broadcasts</small></div><div className="cc-stat-card"><span>Content views</span><strong>{analytics?.total_views ?? '—'}</strong><small>Recorded post views</small></div><div className="cc-stat-card"><span>Engagement</span><strong>{analytics?.engagement_rate == null ? '—' : String(analytics.engagement_rate) + '%'}</strong><small>Reactions divided by views</small></div><div className="cc-stat-card"><span>New followers</span><strong>{analytics?.follower_growth ?? '—'}</strong><small>Selected period</small></div><div className="cc-stat-card"><span>Period views</span><strong>{analytics?.period_views ?? '—'}</strong><small>Selected period</small></div></div><section className="cc-studio-section"><div className="cc-section-heading"><div><h2>Recent activity</h2><p>Performance of your latest broadcasts</p></div></div>{analytics?.recent_broadcasts?.length ? analytics.recent_broadcasts.map(item=><div className="cc-activity-row" key={item.id}><div><strong>{item.body || (item.content_type==='video'?'Video broadcast':'Media broadcast')}</strong><small>{formatCreatorTimestamp(item.created_at)}</small></div><span><Eye size={15}/> {item.view_count} views</span><span>{item.reaction_count} reactions</span></div>) : <div className="cc-empty-state compact"><p>{analytics ? 'No recent broadcasts in this period.' : 'Analytics will appear here when recorded channel data is available.'}</p></div>}</section><div className="cc-studio-shortcuts"><button type="button" onClick={()=>navigate('profile')}><UserRound size={18}/> Channel customization <ChevronRight size={15}/></button><button type="button" onClick={()=>navigate('settings')}><Settings size={18}/> Channel settings <ChevronRight size={15}/></button></div><section className="cc-studio-section"><h2>Audience insights</h2><p className="cc-muted">Detailed audience demographics are not available from the current backend. No audience characteristics are estimated or fabricated.</p></section></div> : null}

          {tab === 'live' ? <div className="cc-live-page"><div className="cc-live-visual"><div className="cc-live-glow"/><Radio size={52}/><span>COMING SOON</span></div><button type="button" disabled style={{ ...buttonStyle, opacity:.7, cursor:"not-allowed" }}>Live Stream · Coming Soon</button><h2>Live Streaming is on the horizon</h2><p>We are preparing a dedicated live experience for CloudComAI creators. Streaming, scheduled sessions, live chat and stream notifications are not available yet.</p><div className="cc-live-feature-grid"><div><Radio size={20}/><strong>Scheduled streams</strong><span>Plan upcoming broadcasts</span></div><div><Eye size={20}/><strong>Live discovery</strong><span>Find creators when they go live</span></div><div><Users size={20}/><strong>Live community</strong><span>Interact with viewers in real time</span></div></div></div> : null}

          {tab === 'settings' ? <div className="cc-settings-layout"><section className="cc-settings-card"><h2>Channel settings</h2><p>Manage the channel identity and its lifecycle.</p><button type="button" className="cc-secondary-button" onClick={startEditProfile}>Edit channel profile <ChevronRight size={15}/></button><div className="cc-danger-zone"><span>DANGER ZONE</span><h3>Delete Creator Clicks channel</h3><p>Your channel will be hidden immediately and can be restored within 30 days. After that, its posts and followers will be permanently deleted. Your CloudComAI account, Chats, contacts and Moments remain unchanged.</p><button type="button" className="cc-danger-button" disabled={busy || !profile || Number(profile.user_id)!==Number(user?.id)} onClick={deleteChannel}>Delete Channel</button></div></section></div> : null}
          <footer className="cc-workspace-footer">Creator Clicks is a separate CloudComAI creator space. Chats and Moments remain unchanged.</footer>
        </main>
      </div>
      <nav className="cc-mobile-bottom-nav" aria-label="Creator workspace quick navigation">{[{id:'feed',label:'Home',icon:Home},{id:'discover',label:'Discover',icon:Compass},{id:'studio',label:'Studio',icon:BarChart3},{id:'profile',label:'Channel',icon:UserRound}].map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={tab===item.id?'active':''} onClick={()=>navigate(item.id)}><Icon size={19}/><span>{item.label}</span></button>;})}</nav>
    </div>
  );
}
>>>>>>> END CONFLICT — manually reconcile both versions
