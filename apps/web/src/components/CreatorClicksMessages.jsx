import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, Send, Search, RefreshCw } from 'lucide-react';
import { platformApi, fetchApiBlob } from '../services/platform';

function CreatorMessageAvatar({ peer, size = 42 }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    fetchApiBlob('v1/creator-clicks/profile-media', { user_id: peer?.peer_id, kind: peer?.avatar_kind || 'creator' })
      .then(blob => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setSrc(objectUrl); } })
      .catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [peer?.peer_id, peer?.avatar_kind]);
  const label = peer?.display_name || peer?.name || 'Creator';
  return src
    ? <img src={src} alt="" width={size} height={size} style={{ width:size,height:size,borderRadius:'50%',objectFit:'cover',flex:'0 0 auto' }}/>
    : <span aria-hidden="true" style={{ width:size,height:size,borderRadius:'50%',display:'grid',placeItems:'center',background:'#e8efff',color:'#2458b8',fontWeight:800,flex:'0 0 auto' }}>{label.trim().charAt(0).toUpperCase() || 'C'}</span>;
}

export default function CreatorClicksMessages({ user }) {
  const [threads, setThreads] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadInbox = useCallback(async (keepSelection = true) => {
    try {
      const result = await platformApi.listCreatorClicksMessagesInbox();
      const items = result?.data?.threads || [];
      setThreads(items);
      if (keepSelection && selected) {
        const current = items.find(item => Number(item.thread_id) === Number(selected.thread_id));
        if (current) setSelected(current);
      }
    } catch (e) { setError(e?.message || 'Unable to load Creator Clicks messages.'); }
    finally { setLoading(false); }
  }, [selected]);

  const loadCandidates = useCallback(async () => {
    const [following, followers] = await Promise.all([
      platformApi.listCreatorClicksFollowingCreators().catch(() => ({ data: { creators: [] } })),
      platformApi.getCreatorClicksFollowers(Number(user?.id)).catch(() => ({ data: { followers: [] } })),
    ]);
    const byId = new Map();
    for (const item of [...(following?.data?.creators || []), ...(followers?.data?.followers || [])]) {
      const id = Number(item.user_id);
      if (!id || id === Number(user?.id)) continue;
      byId.set(id, { peer_id:id, name:item.name || item.display_name || item.channel_name || 'Creator', display_name:item.channel_name || item.display_name || item.name || 'Creator', avatar_kind:item.channel_avatar_path ? 'channel' : 'creator' });
    }
    setCandidates([...byId.values()]);
  }, [user?.id]);

  const openThread = useCallback(async thread => {
    setSelected(thread);
    setError('');
    try {
      const result = await platformApi.listCreatorClicksMessages(thread.thread_id);
      setMessages(result?.data?.messages || []);
      await platformApi.markCreatorClicksMessagesRead(thread.thread_id).catch(() => {});
      setThreads(items => items.map(item => Number(item.thread_id) === Number(thread.thread_id) ? { ...item, unread_count:0 } : item));
    } catch (e) { setError(e?.message || 'Unable to open this conversation.'); }
  }, []);

  useEffect(() => { loadInbox(false); loadCandidates(); }, [loadInbox, loadCandidates]);
  useEffect(() => {
    if (!selected?.thread_id) return undefined;
    const timer = window.setInterval(async () => {
      try {
        const result = await platformApi.listCreatorClicksMessages(selected.thread_id);
        setMessages(result?.data?.messages || []);
        await platformApi.markCreatorClicksMessagesRead(selected.thread_id).catch(() => {});
      } catch { /* Keep the current conversation visible during temporary network failures. */ }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [selected?.thread_id]);

  const visibleCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    return candidates.filter(item => !query || String(item.display_name || item.name).toLowerCase().includes(query));
  }, [candidates, search]);

  const startConversation = async peer => {
    setError('');
    try {
      const result = await platformApi.startCreatorClicksMessage(peer.peer_id);
      const thread = { ...peer, ...(result?.data?.peer || {}), thread_id:result?.data?.thread_id, unread_count:0 };
      await loadInbox(false);
      await openThread(thread);
      setSearch('');
    } catch (e) { setError(e?.message || 'You can message a creator and their approved followers only.'); }
  };

  const send = async event => {
    event?.preventDefault?.();
    if (!selected?.thread_id || !draft.trim() || sending) return;
    setSending(true); setError('');
    const body = draft.trim();
    try {
      const result = await platformApi.sendCreatorClicksMessage(selected.thread_id, body);
      const message = result?.data?.message;
      if (message) setMessages(items => [...items, message]);
      setDraft('');
      await loadInbox();
    } catch (e) { setError(e?.message || 'Unable to send this Creator Clicks message.'); }
    finally { setSending(false); }
  };

  return <section aria-label="Creator Clicks Messages" style={{ maxWidth:1200, margin:'0 auto', minHeight:520, display:'grid', gridTemplateColumns:'minmax(240px,320px) minmax(0,1fr)', border:'1px solid var(--cc-border)', borderRadius:16, overflow:'hidden', background:'var(--cc-surface)' }}>
    <aside style={{ minWidth:0, borderRight:'1px solid var(--cc-border)', display:'flex', flexDirection:'column' }}>
      <div style={{ padding:16, borderBottom:'1px solid var(--cc-border)' }}>
        <div style={{ display:'flex',alignItems:'center',gap:9,fontWeight:800,color:'var(--cc-text)' }}><MessageCircle size={19}/> Messages</div>
        <div style={{ display:'flex',alignItems:'center',gap:7,marginTop:12,padding:'8px 10px',border:'1px solid var(--cc-border)',borderRadius:10,color:'var(--cc-muted)' }}><Search size={15}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Find a followed creator or follower" aria-label="Find a creator or follower" style={{width:'100%',minWidth:0,border:0,outline:0,background:'transparent',color:'var(--cc-text)',fontSize:11}}/></div>
        {search.trim() ? <div style={{maxHeight:150,overflowY:'auto',marginTop:6}}>{visibleCandidates.map(peer=><button key={peer.peer_id} type="button" onClick={()=>startConversation(peer)} style={{width:'100%',display:'flex',alignItems:'center',gap:9,padding:8,border:0,borderRadius:9,background:'transparent',color:'var(--cc-text)',textAlign:'left',cursor:'pointer'}}><CreatorMessageAvatar peer={peer} size={32}/><span style={{fontSize:12,fontWeight:700}}>{peer.display_name}</span></button>)}{!visibleCandidates.length?<small style={{color:'var(--cc-muted)'}}>No matching people in your Creator Clicks network.</small>:null}</div>:null}
      </div>
      <div style={{padding:8,overflowY:'auto',flex:1}}>
        {loading ? <p style={{padding:12,color:'var(--cc-muted)',fontSize:12}}>Loading conversations…</p> : threads.map(thread=><button key={thread.thread_id} type="button" onClick={()=>openThread(thread)} style={{width:'100%',display:'flex',alignItems:'center',gap:10,padding:10,border:0,borderRadius:11,background:Number(selected?.thread_id)===Number(thread.thread_id)?'var(--cc-surface-muted)':'transparent',color:'var(--cc-text)',textAlign:'left',cursor:'pointer'}}>
          <CreatorMessageAvatar peer={thread} size={42}/><span style={{minWidth:0,flex:1}}><strong style={{display:'block',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',fontSize:12}}>{thread.display_name || thread.name}</strong><small style={{display:'block',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',marginTop:4,color:'var(--cc-muted)',fontSize:10}}>{thread.last_message || 'Start a conversation'}</small></span>{Number(thread.unread_count)>0?<span style={{minWidth:19,height:19,padding:'0 5px',display:'grid',placeItems:'center',borderRadius:20,background:'#4f46e5',color:'#fff',fontSize:10,fontWeight:800}}>{thread.unread_count}</span>:null}
        </button>)}
        {!loading && !threads.length ? <div style={{padding:18,color:'var(--cc-muted)',fontSize:12,lineHeight:1.6}}>No messages yet. Search for a creator you follow or a follower to start a private Creator Clicks conversation.</div>:null}
      </div>
      <button type="button" onClick={()=>{loadInbox();loadCandidates();}} style={{display:'flex',alignItems:'center',justifyContent:'center',gap:7,padding:12,border:0,borderTop:'1px solid var(--cc-border)',background:'transparent',color:'var(--cc-indigo)',fontWeight:750,cursor:'pointer'}}><RefreshCw size={14}/> Refresh inbox</button>
    </aside>
    <div style={{minWidth:0,minHeight:520,display:'flex',flexDirection:'column'}}>
      {selected ? <>
        <header style={{display:'flex',alignItems:'center',gap:10,padding:14,borderBottom:'1px solid var(--cc-border)'}}><CreatorMessageAvatar peer={selected} size={40}/><div style={{minWidth:0}}><strong style={{display:'block',color:'var(--cc-text)',fontSize:13}}>{selected.display_name || selected.name || 'Creator'}</strong><small style={{color:'var(--cc-muted)',fontSize:10}}>Creator Clicks private messages</small></div></header>
        <div aria-live="polite" style={{flex:1,minHeight:0,overflowY:'auto',padding:16,display:'flex',flexDirection:'column',gap:9}}>
          {messages.map(message=><div key={message.id} style={{alignSelf:message.is_mine?'flex-end':'flex-start',maxWidth:'78%',padding:'9px 12px',borderRadius:13,background:message.is_mine?'#4f46e5':'var(--cc-surface-muted)',color:message.is_mine?'#fff':'var(--cc-text)',fontSize:12,lineHeight:1.5,overflowWrap:'anywhere'}}>{message.body}<small style={{display:'block',marginTop:4,opacity:.72,fontSize:9,textAlign:'right'}}>{new Date(String(message.created_at).replace(' ','T')+'Z').toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}{message.is_mine && message.read_at ? ' · Read' : ''}</small></div>)}
          {!messages.length?<p style={{alignSelf:'center',margin:'auto',color:'var(--cc-muted)',fontSize:12}}>Start the conversation with a message.</p>:null}
        </div>
        <form onSubmit={send} style={{display:'flex',gap:8,padding:12,borderTop:'1px solid var(--cc-border)'}}><input value={draft} onChange={event=>setDraft(event.target.value)} maxLength={2000} placeholder="Write a Creator Clicks message…" aria-label="Message text" style={{flex:1,minWidth:0,padding:'11px 12px',border:'1px solid var(--cc-border)',borderRadius:10,background:'var(--cc-bg)',color:'var(--cc-text)',fontSize:12}}/><button type="submit" disabled={sending || !draft.trim()} aria-label="Send message" style={{width:42,border:0,borderRadius:10,background:'#4f46e5',color:'#fff',display:'grid',placeItems:'center',cursor:'pointer',opacity:sending||!draft.trim()?.5:1}}><Send size={16}/></button></form>
      </> : <div style={{flex:1,display:'grid',placeItems:'center',padding:24,textAlign:'center',color:'var(--cc-muted)'}}><div><MessageCircle size={38}/><h3 style={{color:'var(--cc-text)',fontSize:17}}>Your Creator Clicks inbox</h3><p style={{fontSize:12,lineHeight:1.6}}>Private conversations between creators and their approved followers. This inbox is separate from CloudComAI Chat.</p></div></div>}
      {error?<div role="alert" style={{padding:'9px 14px',color:'#b42345',background:'#fff1f3',fontSize:11}}>{error}</div>:null}
    </div>
    <style>{'@media(max-width:700px){.cc-message-placeholder{display:none}}'}</style>
  </section>;
}
