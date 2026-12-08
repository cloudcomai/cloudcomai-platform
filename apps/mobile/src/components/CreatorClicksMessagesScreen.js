import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { API_BASE_URL, platformApi, sessionManager } from '../services/platform';

function MessageAvatar({ peer, token, size = 42, colors }) {
  const [failed, setFailed] = useState(false);
  const kind = peer?.avatar_kind || 'creator';
  const uri = API_BASE_URL + '/v1/creator-clicks/profile-media?kind=' + kind + '&user_id=' + Number(peer?.peer_id || peer?.user_id || 0);
  const label = peer?.display_name || peer?.name || 'Creator';
  return peer?.peer_id || peer?.user_id
    ? (!failed && token
      ? <Image source={{ uri, headers: { Authorization: 'Bearer ' + token } }} onError={() => setFailed(true)} style={{ width:size,height:size,borderRadius:size/2,backgroundColor:colors.panel }} />
      : <View style={{ width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',backgroundColor:'#e8efff' }}><Text style={{ color:'#2458b8',fontWeight:'900',fontSize:size*.38 }}>{label.trim().charAt(0).toUpperCase() || 'C'}</Text></View>)
    : <View style={{ width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',backgroundColor:'#e8efff' }}><Text style={{ color:'#2458b8',fontWeight:'900' }}>C</Text></View>;
}

export default function CreatorClicksMessagesScreen({ user, colors }) {
  const [token, setToken] = useState('');
  const [threads, setThreads] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadInbox = useCallback(async () => {
    try {
      const result = await platformApi.listCreatorClicksMessagesInbox();
      setThreads(result?.data?.threads || []);
    } catch (e) { setError(e?.message || 'Unable to load Creator Clicks messages.'); }
    finally { setLoading(false); }
  }, []);

  const loadCandidates = useCallback(async () => {
    const [following, followers] = await Promise.all([
      platformApi.listCreatorClicksFollowingCreators().catch(() => ({ data:{creators:[]} })),
      platformApi.getCreatorClicksFollowers(Number(user?.id)).catch(() => ({ data:{followers:[]} })),
    ]);
    const map = new Map();
    for (const item of [...(following?.data?.creators || []), ...(followers?.data?.followers || [])]) {
      const id = Number(item.user_id);
      if (!id || id === Number(user?.id)) continue;
      map.set(id, { peer_id:id, user_id:id, name:item.name || item.display_name || item.channel_name || 'Creator', display_name:item.channel_name || item.display_name || item.name || 'Creator', avatar_kind:item.channel_avatar_path ? 'channel' : 'creator' });
    }
    setCandidates([...map.values()]);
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

  useEffect(() => {
    let active = true;
    sessionManager.getToken().then(value => { if (active) setToken(value || ''); }).catch(() => {});
    loadInbox();
    loadCandidates();
    return () => { active = false; };
  }, [loadInbox, loadCandidates]);

  useEffect(() => {
    if (!selected?.thread_id) return undefined;
    const timer = setInterval(async () => {
      try {
        const result = await platformApi.listCreatorClicksMessages(selected.thread_id);
        setMessages(result?.data?.messages || []);
        await platformApi.markCreatorClicksMessagesRead(selected.thread_id).catch(() => {});
      } catch { /* Keep the active inbox open during transient network failures. */ }
    }, 6000);
    return () => clearInterval(timer);
  }, [selected?.thread_id]);

  const visibleCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter(item => !q || String(item.display_name).toLowerCase().includes(q));
  }, [candidates, search]);

  const startConversation = async peer => {
    setError('');
    try {
      const result = await platformApi.startCreatorClicksMessage(peer.peer_id);
      const thread = { ...peer, ...(result?.data?.peer || {}), thread_id:result?.data?.thread_id, unread_count:0 };
      await loadInbox();
      await openThread(thread);
      setSearch('');
    } catch (e) { setError(e?.message || 'You can message creators and their approved followers only.'); }
  };

  const send = async () => {
    if (!selected?.thread_id || !draft.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      const result = await platformApi.sendCreatorClicksMessage(selected.thread_id, draft.trim());
      if (result?.data?.message) setMessages(items => [...items, result.data.message]);
      setDraft('');
      await loadInbox();
    } catch (e) { setError(e?.message || 'Unable to send this Creator Clicks message.'); }
    finally { setSending(false); }
  };

  const text = colors?.text || '#17213a';
  const muted = colors?.muted || '#64748b';
  const border = colors?.border || '#e2e8f0';
  const panel = colors?.panel || '#fff';

  return <View style={{ flex:1, minHeight:0 }}>
    <View style={{ paddingHorizontal:14,paddingTop:10,paddingBottom:8 }}>
      <Text style={{ color:text,fontSize:19,fontWeight:'900' }}>Messages</Text>
      <Text style={{ color:muted,fontSize:11,marginTop:3 }}>Private Creator Clicks conversations · separate from Chat</Text>
      <TextInput value={search} onChangeText={setSearch} placeholder="Find a followed creator or follower" placeholderTextColor={muted} style={{ marginTop:10,minHeight:42,borderWidth:1,borderColor:border,borderRadius:11,paddingHorizontal:12,color:text,backgroundColor:panel }} />
      {search.trim() ? <ScrollView style={{ maxHeight:130,marginTop:5 }} keyboardShouldPersistTaps="handled">{visibleCandidates.map(peer=><Pressable key={peer.peer_id} onPress={()=>startConversation(peer)} style={{ flexDirection:'row',alignItems:'center',gap:10,padding:8,borderBottomWidth:0.5,borderBottomColor:border }}><MessageAvatar peer={peer} token={token} size={32} colors={{panel}}/><Text style={{ color:text,fontWeight:'700',fontSize:13 }}>{peer.display_name}</Text></Pressable>)}{!visibleCandidates.length?<Text style={{color:muted,padding:8,fontSize:12}}>No matching people in your Creator Clicks network.</Text>:null}</ScrollView>:null}
    </View>
    {!selected ? <ScrollView contentContainerStyle={{padding:12,paddingBottom:24}}>
      {loading ? <ActivityIndicator color="#0878ed" style={{margin:20}}/> : threads.map(thread=><Pressable key={thread.thread_id} onPress={()=>openThread(thread)} style={{ flexDirection:'row',alignItems:'center',gap:11,padding:12,borderWidth:1,borderColor:border,borderRadius:13,backgroundColor:panel,marginBottom:8 }}>
        <MessageAvatar peer={thread} token={token} size={46} colors={{panel}}/>
        <View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={{color:text,fontWeight:'800',fontSize:13}}>{thread.display_name || thread.name}</Text><Text numberOfLines={1} style={{color:muted,fontSize:11,marginTop:4}}>{thread.last_message || 'Start a conversation'}</Text></View>
        {Number(thread.unread_count)>0?<View style={{minWidth:20,height:20,borderRadius:10,backgroundColor:'#0878ed',alignItems:'center',justifyContent:'center',paddingHorizontal:5}}><Text style={{color:'#fff',fontSize:10,fontWeight:'800'}}>{thread.unread_count}</Text></View>:null}
      </Pressable>)}
      {!loading && !threads.length?<View style={{padding:20,alignItems:'center'}}><Text style={{color:text,fontWeight:'800'}}>Your Creator Clicks inbox is empty</Text><Text style={{color:muted,fontSize:12,textAlign:'center',lineHeight:19,marginTop:7}}>Search for a creator you follow or a follower to start a private conversation.</Text></View>:null}
      <Pressable onPress={()=>{loadInbox();loadCandidates();}} style={{padding:12,alignItems:'center'}}><Text style={{color:'#0878ed',fontWeight:'800'}}>Refresh inbox</Text></Pressable>
    </ScrollView> : <>
      <View style={{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderTopWidth:1,borderBottomWidth:1,borderColor:border,backgroundColor:panel}}>
        <Pressable onPress={()=>setSelected(null)}><Text style={{color:'#0878ed',fontSize:22,fontWeight:'800'}}>‹</Text></Pressable>
        <MessageAvatar peer={selected} token={token} size={38} colors={{panel}}/>
        <View style={{flex:1}}><Text style={{color:text,fontWeight:'800',fontSize:14}}>{selected.display_name || selected.name || 'Creator'}</Text><Text style={{color:muted,fontSize:10}}>Creator Clicks private messages</Text></View>
      </View>
      <ScrollView style={{flex:1}} contentContainerStyle={{padding:12,gap:8}} keyboardShouldPersistTaps="handled">
        {messages.map(message=><View key={message.id} style={{alignSelf:message.is_mine?'flex-end':'flex-start',maxWidth:'84%',padding:10,borderRadius:13,backgroundColor:message.is_mine?'#0878ed':panel,borderWidth:message.is_mine?0:1,borderColor:border}}>
          <Text style={{color:message.is_mine?'#fff':text,fontSize:13,lineHeight:19}}>{message.body}</Text>
          <Text style={{color:message.is_mine?'#eaf3ff':muted,fontSize:9,textAlign:'right',marginTop:4}}>{new Date(String(message.created_at).replace(' ','T')+'Z').toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}{message.is_mine && message.read_at?' · Read':''}</Text>
        </View>)}
        {!messages.length?<Text style={{alignSelf:'center',marginTop:24,color:muted,fontSize:12}}>Start the conversation with a message.</Text>:null}
      </ScrollView>
      <View style={{flexDirection:'row',alignItems:'center',gap:8,padding:10,borderTopWidth:1,borderColor:border,backgroundColor:panel}}>
        <TextInput value={draft} onChangeText={setDraft} maxLength={2000} multiline placeholder="Write a message…" placeholderTextColor={muted} style={{flex:1,minHeight:42,maxHeight:100,borderWidth:1,borderColor:border,borderRadius:11,paddingHorizontal:11,paddingVertical:9,color:text}}/>
        <Pressable disabled={sending || !draft.trim()} onPress={send} style={{minWidth:54,minHeight:42,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'#0878ed',opacity:sending || !draft.trim()?0.5:1}}><Text style={{color:'#fff',fontWeight:'800'}}>{sending?'…':'Send'}</Text></Pressable>
      </View>
    </>}
    {error?<Text style={{color:'#b91c1c',backgroundColor:'#fef2f2',padding:9,fontSize:11}}>{error}</Text>:null}
  </View>;
}
