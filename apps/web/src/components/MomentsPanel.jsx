import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { API_BASE_URL, platformApi, sessionManager } from '../services/platform';
import { optimizeImageForUpload } from '../utils/mediaOptimization';

const MAX_TEXT = 500;
const MAX_VIDEO_SECONDS = 60;

function mediaUrl(id) {
  const url = new URL(ApiRoute.STORY_MEDIA, `${API_BASE_URL}/`);
  url.searchParams.set('story_id', String(id));
  return url.toString();
}

function MomentAvatar({ userId, name }) {
  const [source, setSource] = useState('');
  useEffect(() => {
    let active = true; let objectUrl = '';
    const load = async () => {
      try {
        const token = await sessionManager.getToken();
        const url = new URL(ApiRoute.MEDIA, `${API_BASE_URL}/`);
        url.searchParams.set('type', 'user'); url.searchParams.set('id', String(userId));
        const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!response.ok) return;
        const blob = await response.blob(); if (!blob.size) return;
        objectUrl = URL.createObjectURL(blob); if (active) setSource(objectUrl);
      } catch {}
    };
    if (Number(userId) > 0) load();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [userId]);
  return <span className="moment-avatar">{source ? <img src={source} alt="" /> : String(name || 'U').slice(0, 1).toUpperCase()}</span>;
}

function momentTime(value) {
  if (!value) return 'Time unavailable';
  const date = new Date(String(value).replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
}
function MomentSelectedPreview({ file }) {
  const [source, setSource] = useState('');
  useEffect(() => { const url = URL.createObjectURL(file); setSource(url); return () => URL.revokeObjectURL(url); }, [file]);
  return file.type.startsWith('video/') ? <video src={source} controls muted playsInline /> : <img src={source} alt={file.name} />;
}
export default function MomentsPanel({ close, onOpenChat }) {
  const [stories, setStories] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [hiddenIds, setHiddenIds] = useState([]);
  const [audience, setAudience] = useState('contacts');
  const [groupIds, setGroupIds] = useState([]);
  const [kind, setKind] = useState('text');
  const [text, setText] = useState('');
  const [asset, setAsset] = useState(null);
  const [assets, setAssets] = useState([]);
  const [search, setSearch] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [activeStory, setActiveStory] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [storyResponse, contactResponse, groupResponse, privacyResponse] = await Promise.all([
        platformApi.listStories(), platformApi.listContacts(1, 500),
        platformApi.listGroups(), platformApi.getStoryPrivacy(),
      ]);
      setStories(storyResponse?.data?.stories || []);
      setContacts((contactResponse?.data?.contacts || []).filter(item => Number(item.registered_user_id || item.id) > 0));
      setGroups(groupResponse?.data?.groups || []);
      setHiddenIds((privacyResponse?.data?.hidden_user_ids || []).map(Number));
    } catch (e) { setError(e.message || 'Unable to load Moments.'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const [mediaSource, setMediaSource] = useState('');
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    setMediaSource('');
    if (!activeStory || !['photo', 'video'].includes(activeStory.type)) return undefined;
    const loadMedia = async () => {
      try {
        const token = await sessionManager.getToken();
        const response = await fetch(mediaUrl(activeStory.id), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!response.ok) throw new Error('Unable to load this Moment media.');
        const blob = await response.blob();
        if (!blob.size) throw new Error('Moment media is empty.');
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setMediaSource(objectUrl);
      } catch (e) { if (!cancelled) setError(e.message || 'Unable to load Moment media.'); }
    };
    loadMedia();
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [activeStory?.id, activeStory?.type]);
  useEffect(() => {
    if (!activeStory || activeStory.is_owner) return undefined;
    let active = true;
    platformApi.viewStory(activeStory.id).then(response => {
      if (!active) return;
      const count = Number(response?.data?.count ?? activeStory.view_count ?? 0);
      setStories(current => current.map(item => Number(item.id) === Number(activeStory.id) ? { ...item, watched: true, view_count: count } : item));
    }).catch(() => {});
    return () => { active = false; };
  }, [activeStory?.id, activeStory?.is_owner]);


  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter(person => !q || `${person.display_name || ''} ${person.registered_name || ''} ${person.registered_user_id_text || ''}`.toLowerCase().includes(q));
  }, [contacts, search]);
  const momentGroups = useMemo(() => {
    const grouped = new Map();
    (stories || []).forEach(story => {
      const key = String(story.user_id || (story.is_owner ? 'owner' : story.id));
      if (!grouped.has(key)) grouped.set(key, { key, userId: story.user_id, name: story.name || (story.is_owner ? 'You' : 'Contact'), username: story.username || '', isOwner: Boolean(story.is_owner), items: [] });
      grouped.get(key).items.push(story);
    });
    return Array.from(grouped.values()).map(group => {
      const items = [...group.items].sort((a, b) => new Date(String(a.created_at).replace(' ', 'T') + 'Z') - new Date(String(b.created_at).replace(' ', 'T') + 'Z'));
      return { ...group, items, watched: !group.isOwner && items.length > 0 && items.every(item => Boolean(item.watched)), latest: items[items.length - 1] };
    }).sort((a, b) => new Date(String(b.latest?.created_at || '').replace(' ', 'T') + 'Z') - new Date(String(a.latest?.created_at || '').replace(' ', 'T') + 'Z'));
  }, [stories]);
  const ownMomentGroups = useMemo(() => momentGroups.filter(group => group.isOwner), [momentGroups]);
  const newMomentGroups = useMemo(() => momentGroups.filter(group => !group.isOwner && !group.watched), [momentGroups]);
  const viewedMomentGroups = useMemo(() => momentGroups.filter(group => !group.isOwner && group.watched), [momentGroups]);
  const orderedMoments = useMemo(() => momentGroups.flatMap(group => group.items), [momentGroups]);
  const openMomentGroup = group => setActiveStory(group.items.find(item => !item.watched) || group.items[0] || null);
  const advanceMoment = useCallback(() => {
    if (!activeStory) return;
    const index = orderedMoments.findIndex(item => Number(item.id) === Number(activeStory.id));
    setActiveStory(orderedMoments[index + 1] || null);
  }, [activeStory, orderedMoments]);
  const moveMoment = direction => {
    if (!activeStory) return;
    const index = orderedMoments.findIndex(item => Number(item.id) === Number(activeStory.id));
    const next = orderedMoments[index + direction];
    if (next) setActiveStory(next);
  };
  useEffect(() => {
    if (!activeStory || activeStory.type === 'video') return undefined;
    const timer = setTimeout(advanceMoment, 7000);
    return () => clearTimeout(timer);
  }, [activeStory?.id, activeStory?.type, advanceMoment]);

  const chooseFile = async event => {
    const incoming = Array.from(event.target.files || []);
    if (!incoming.length) return;
    const existingKeys = new Set(assets.map(file => file.name + ':' + file.size + ':' + file.lastModified));
    const files = [...assets, ...incoming.filter(file => !existingKeys.has(file.name + ':' + file.size + ':' + file.lastModified))];
    if (files.length > 10) { const message = 'Choose no more than 10 media files per Moment.'; setError(message); window.alert(message); event.target.value = ''; return; }
    let totalBytes = 0;
    for (const file of files) {
      const video = file.type.startsWith('video/');
      if (!video && !file.type.startsWith('image/')) { setError('Choose image or video files only.'); event.target.value = ''; return; }
      totalBytes += file.size;
      if (video) {
        const objectUrl = URL.createObjectURL(file);
        try {
          const duration = await new Promise((resolve, reject) => {
            const element = document.createElement('video'); element.preload = 'metadata';
            element.onloadedmetadata = () => resolve(Number(element.duration));
            element.onerror = () => reject(new Error('A selected video duration could not be verified.'));
            element.src = objectUrl;
          });
          if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_SECONDS) throw new Error('Each video must be verified and 60 seconds or shorter.');
        } catch (e) { setError(e.message || 'Unable to verify video duration.'); window.alert(e.message || 'Unable to verify video duration.'); event.target.value = ''; return; }
        finally { URL.revokeObjectURL(objectUrl); }
      }
    }
    if (totalBytes > 150 * 1024 * 1024) { const message = 'The combined media size must not exceed 150 MB.'; setError(message); window.alert(message); event.target.value = ''; return; }
    setAssets(files);
    setAsset(files[0]);
    setKind(files.length > 1 ? 'mixed' : files[0].type.startsWith('video/') ? 'video' : 'photo');
    setError('');
  };

  const removeSelectedFile = index => {
    const next = assets.filter((file, itemIndex) => itemIndex !== index);
    setAssets(next); setAsset(next[0] || null);
    setKind(next.length > 1 ? 'mixed' : next.length ? (next[0].type.startsWith('video/') ? 'video' : 'photo') : 'text');
  };
  const publish = async () => {
    if (busy) return;
    if (kind === 'text' && !text.trim()) { setError('Write something before publishing.'); return; }
    if (kind === 'text' && [...text].length > MAX_TEXT) { setError('Text Moments are limited to 500 characters.'); return; }
    if (kind !== 'text' && !assets.length && !asset) { setError('Choose a photo or video first.'); return; }
    if (audience === 'groups' && !groupIds.length) { setError('Select at least one group.'); return; }
    setBusy(true); setError('');
    try {
      await platformApi.updateStoryPrivacy(hiddenIds);
      if (kind === 'text') {
        await platformApi.createStory({ type: 'text', content: text.trim(), audience, group_ids: audience === 'groups' ? groupIds : [] });
      } else {
        const selected = assets.length ? assets : [asset];
        for (const selectedAsset of selected) {
          const isVideo = selectedAsset.type.startsWith('video/');
          const token = await sessionManager.getToken();
          const form = new FormData();
          const uploadAsset = isVideo ? selectedAsset : await optimizeImageForUpload(selectedAsset);
          form.append('file', uploadAsset);
          if (isVideo) {
            const duration = await new Promise(resolve => {
              const element = document.createElement('video'); element.preload = 'metadata';
              element.onloadedmetadata = () => { URL.revokeObjectURL(element.src); resolve(Math.ceil(element.duration)); };
              element.onerror = () => resolve(0);
              element.src = URL.createObjectURL(selectedAsset);
            });
            if (!duration || duration > MAX_VIDEO_SECONDS) throw new Error('Videos must be 60 seconds or shorter.');
            form.append('duration_seconds', String(duration));
          }
          form.append('original_filename', uploadAsset.name || selectedAsset.name);
          const response = await fetch(new URL(ApiRoute.STORY_MEDIA_UPLOAD, `${API_BASE_URL}/`), {
            method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form,
          });
          const uploaded = await response.json();
          if (!response.ok) throw new Error(uploaded?.error || uploaded?.message || 'Media upload failed.');
          if (!uploaded?.filename) throw new Error('The media upload did not return a valid file.');
          await platformApi.createStory({ type: isVideo ? 'video' : 'photo', content: { media_filename: uploaded.filename, caption: text.trim() }, audience, group_ids: audience === 'groups' ? groupIds : [] });
        }
      }
      setText(''); setAsset(null); setAssets([]); setKind('text'); setGroupIds([]);
      await load();
    } catch (e) { setError(e.message || 'Unable to publish this Moment.'); }
    finally { setBusy(false); }
  };

  const sendReply = async () => {
    if (!activeStory || activeStory.is_owner || !reply.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const result = await platformApi.replyToStory(Number(activeStory.id), reply.trim());
      setReply('');
      if (result?.data?.chat_id) await onOpenChat?.(Number(result.data.chat_id));
    } catch (e) { setError(e.message || 'Unable to send your reply.'); }
    finally { setBusy(false); }
  };

  const removeStory = async story => {
    if (!window.confirm('Delete this Moment for everyone?')) return;
    try { await platformApi.deleteStory(story.id); setStories(current => current.filter(item => Number(item.id) !== Number(story.id))); setActiveStory(null); }
    catch (e) { setError(e.message || 'Unable to delete this Moment.'); }
  };

  const savePrivacy = async () => {
    setBusy(true);
    try { await platformApi.updateStoryPrivacy(hiddenIds); setPrivacyOpen(false); }
    catch (e) { setError(e.message || 'Unable to save Moments privacy.'); }
    finally { setBusy(false); }
  };

  return <section className="moments-workspace" aria-label="Moments">
    <header className="moments-header"><div><span className="moments-eyebrow">SHARE UPDATES</span><h2>Moments</h2><p>Photos, videos and short updates that disappear after 36 hours.</p></div><div className="moments-header-actions"><button onClick={() => setPrivacyOpen(value => !value)}>Privacy</button><button className="moments-close" onClick={close} aria-label="Close Moments">×</button></div></header>
    {error && <p className="moments-error" role="alert">{error}</p>}
    <div className="moments-layout">
      <div className="moments-compose-card">
        <h3>Create a Moment</h3>
        <div className="moments-type-tabs">{['text','photo','video'].map(value => <button key={value} className={kind===value?'active':''} onClick={() => {setKind(value);setAsset(null);setAssets([]);}}>{value==='text'?'Text':value==='photo'?'Photo':'Video'}</button>)}</div>
        {kind==='text' ? <textarea maxLength={MAX_TEXT} value={text} onChange={e=>setText(e.target.value)} placeholder="What would you like to share?" /> : <label className="moments-file-picker"><input type="file" accept="image/*,video/*" multiple onChange={chooseFile}/><span>{assets.length ? `${assets.length} media file(s) selected` : 'Choose photos and/or videos'}</span><small>Up to 10 photos and/or videos · 150 MB combined · 60 seconds maximum per video</small><div className="moments-selected-media">{assets.map((file,index)=><div className="moments-selected-item" key={`${file.name}-${file.size}-${file.lastModified}`}><MomentSelectedPreview file={file}/><span>{file.name} · {(file.size/1048576).toFixed(1)} MB</span><button type="button" onClick={()=>removeSelectedFile(index)}>Remove</button></div>)}</div><small>Choose more media to add to this selection.</small></label>}
        {kind==='text' ? <small className="moments-counter">{[...text].length}/500</small> : <><textarea maxLength={MAX_TEXT} value={text} onChange={e=>setText(e.target.value)} placeholder="Add a caption (optional)"/><small className="moments-counter">{[...text].length}/500</small></>}
        <div className="moments-audience"><label>Audience</label><select value={audience} onChange={e=>setAudience(e.target.value)}><option value="contacts">All Contacts</option><option value="groups">Selected Groups</option></select></div>
        {audience==='groups' && <div className="moments-group-options">{groups.map(group=><label key={group.id}><input type="checkbox" checked={groupIds.includes(Number(group.id))} onChange={e=>setGroupIds(current=>e.target.checked?[...current,Number(group.id)]:current.filter(id=>id!==Number(group.id)))}/>{group.name}</label>)}</div>}
        <button className="moments-publish" disabled={busy} onClick={publish}>{busy?'Publishing…':'Publish Moment'}</button>
      </div>
      <div className="moments-feed-card"><div className="moments-feed-heading"><h3>Moments</h3><button onClick={load}>Refresh</button></div>
        {stories.length===0?<div className="moments-empty"><span>◌</span><strong>No Moments yet</strong><p>When your contacts share updates, they’ll appear here.</p></div>:<>
          {ownMomentGroups.length>0&&<section className="moments-list-section"><h3>My Moments</h3>{ownMomentGroups.map(group=><article className="moment-row" key={group.key}><button className="moment-open" onClick={()=>openMomentGroup(group)}><MomentAvatar userId={group.userId} name={group.name}/><span className="moment-meta"><strong>Your Moment</strong><small>{group.items.length} active Moment{group.items.length===1?'':'s'} · {momentTime(group.latest?.created_at)}</small></span></button></article>)}</section>}
          <section className="moments-list-section"><h3>New Moments</h3>{newMomentGroups.length?newMomentGroups.map(group=><article className="moment-row" key={group.key}><button className="moment-open" onClick={()=>openMomentGroup(group)}><MomentAvatar userId={group.userId} name={group.name}/><span className="moment-meta"><strong>{group.name}</strong><small>{group.username?'@'+group.username+' · ':''}{group.items.length} new Moment{group.items.length===1?'':'s'} · {momentTime(group.latest?.created_at)}</small></span></button></article>):<p className="moments-empty-copy">No new Moments right now.</p>}</section>
          <section className="moments-list-section"><h3>Viewed Moments</h3>{viewedMomentGroups.length?viewedMomentGroups.map(group=><article className="moment-row viewed" key={group.key}><button className="moment-open" onClick={()=>openMomentGroup(group)}><MomentAvatar userId={group.userId} name={group.name}/><span className="moment-meta"><strong>{group.name}</strong><small>{group.username?'@'+group.username+' · ':''}{group.items.length} Moment{group.items.length===1?'':'s'} · Viewed · {momentTime(group.latest?.created_at)}</small></span></button></article>):<p className="moments-empty-copy">Viewed contacts will appear here.</p>}</section>
        </>}
      </div>
      {activeStory && <div className="moment-viewer-overlay" role="dialog" aria-modal="true" aria-label="Moment viewer">
        <div className="moment-viewer-top"><MomentAvatar userId={activeStory.user_id} name={activeStory.name}/><div><strong>{activeStory.name||'Moment'}</strong><small>{activeStory.username?'@'+activeStory.username+' · ':''}{momentTime(activeStory.created_at)}</small></div><button onClick={()=>setActiveStory(null)} aria-label="Close Moments viewer">×</button></div>
        <div className="moment-viewer-content"><button className="moment-viewer-left" aria-label="Previous Moment" onClick={()=>moveMoment(-1)}/><div className="moment-viewer-media">{activeStory.type==='photo'?(mediaSource?<img src={mediaSource} alt="Moment"/>:<p>Loading photo…</p>):activeStory.type==='video'?(mediaSource?<video src={mediaSource} controls playsInline autoPlay muted onEnded={advanceMoment}/>:<p>Loading video…</p>):<p className="moment-viewer-text">{activeStory.content||activeStory.caption}</p>}</div><button className="moment-viewer-right" aria-label="Next Moment" onClick={advanceMoment}/></div>
        {activeStory.is_owner&&<button className="moment-delete" onClick={()=>removeStory(activeStory)}>Delete Moment</button>}
        {!activeStory.is_owner&&<div className="moment-reply"><input value={reply} onChange={e=>setReply(e.target.value)} placeholder="Send a reply…"/><button disabled={busy||!reply.trim()} onClick={sendReply}>Send</button></div>}
      </div>}
      </div>
    {privacyOpen && <div className="moments-privacy"><div className="moments-privacy-head"><strong>Hide Moments from</strong><button onClick={()=>setPrivacyOpen(false)}>×</button></div><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search your contacts"/><div className="moments-contact-list">{filteredContacts.map(person=>{const id=Number(person.registered_user_id||person.id);return <label key={id}><input type="checkbox" checked={hiddenIds.includes(id)} onChange={e=>setHiddenIds(current=>e.target.checked?[...current,id]:current.filter(value=>value!==id))}/><span>{person.display_name||person.registered_name||person.name||'Contact'}</span></label>;})}</div><button className="moments-publish" disabled={busy} onClick={savePrivacy}>Save privacy</button></div>}
  </section>;
}
