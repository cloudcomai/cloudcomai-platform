import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Share, Text, TextInput, View } from 'react-native';
import { mediaUrl, platformApi } from '../services/platform';

const reactions=['👍','❤️','😂','🔥','👏','😮','😢'];
const cycle={audience:['public','followers','private'],policy:['everyone','followers','disabled']};
const label=value=>value==='public'?'Public':value==='followers'?'Followers only':value==='private'?'Private':value==='everyone'?'Everyone who can view':'Disabled';

function CreatorClicksMemberAvatar({userId,name,size=38}) {
  const [failed,setFailed]=useState(false);
  const uri=mediaUrl('user',Number(userId));
  useEffect(()=>{setFailed(false);},[uri]);
  const initial=Array.from(String(name||'Creator').trim())[0]?.toUpperCase()||'C';
  if(!Number(userId)||failed)return <View style={{width:size,height:size,borderRadius:size/2,backgroundColor:'#e8edf5',alignItems:'center',justifyContent:'center'}}><Text style={{color:'#475569',fontWeight:'800'}}>{initial}</Text></View>;
  return <Image source={{uri,cache:'reload'}} onError={()=>setFailed(true)} style={{width:size,height:size,borderRadius:size/2,backgroundColor:'#e8edf5'}}/>;
}

export function CreatorClicksSocialControls({post,userId,colors,onReact,onPostUpdated}) {
  const [comments,setComments]=useState([]);
  const [canComment,setCanComment]=useState(true);
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState('');
  const [replyingTo,setReplyingTo]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [reactionDetailsOpen,setReactionDetailsOpen]=useState(false);
  const [reactionPickerOpen,setReactionPickerOpen]=useState(false);
  const [reactionToast,setReactionToast]=useState('');
  const [reactionDetails,setReactionDetails]=useState({reactions:[],counts:{},total:0});
  const [reactionDetailsLoading,setReactionDetailsLoading]=useState(false);
  const [editingCommentId,setEditingCommentId]=useState(null);
  const [editDraft,setEditDraft]=useState('');
  const owner=Number(post.creator_id)===Number(userId);
  const settings={audience:post.audience||'public',reaction_policy:post.reaction_policy||'everyone',comment_policy:post.comment_policy||'everyone',share_policy:post.share_policy||'everyone',save_policy:post.save_policy||'everyone'};
  const canReact=settings.reaction_policy!=='disabled'&&(owner||(post.can_reaction!==false&&post.can_react!==false));
  const canSave=settings.save_policy!=='disabled'&&(owner||post.can_save!==false);
  const canShare=settings.share_policy!=='disabled'&&(owner||post.can_share!==false);
  useEffect(()=>{if(!reactionToast)return undefined;const timer=setTimeout(()=>setReactionToast(''),1800);return()=>clearTimeout(timer);},[reactionToast]);
  const chooseReaction=item=>{setReactionPickerOpen(false);Promise.resolve(onReact?.(post,item)).then(()=>setReactionToast('Reaction saved: '+item)).catch(()=>setReactionToast('Reaction could not be saved. Please try again.'));};
    const loadReactionDetails=async()=>{setReactionDetailsLoading(true);try{const r=await platformApi.listCreatorClickReactions(post.id);setReactionDetails(r?.data||{reactions:[],counts:{},total:0});setError('');}catch(e){setError(e.message||'Unable to load reaction details.');}finally{setReactionDetailsLoading(false);}};
  const loadComments=async()=>{try{const r=await platformApi.listCreatorClickComments(post.id);setComments(r?.data?.comments||[]);setCanComment(r?.data?.can_comment!==false);setError('');}catch(e){setError(e.message||'Unable to load comments.');}};
  useEffect(()=>{if(open)loadComments();},[open,post.id]);
  const update=async(key,value)=>{
    const next={...settings,[key]:value};setBusy(true);
    try{await platformApi.updateCreatorClickSettings(post.id,next);onPostUpdated?.({...post,...next});}
    catch(e){setError(e.message||'Unable to update post settings.');}
    finally{setBusy(false);}
  };
  const cycleValue=(key,values)=>values[(values.indexOf(settings[key])+1)%values.length];
  const send=async()=>{if(!draft.trim()||busy)return;setBusy(true);try{await platformApi.createCreatorClickComment(post.id,draft.trim(),replyingTo?.id||null);setDraft('');setReplyingTo(null);await loadComments();}catch(e){setError(e.message||'Unable to comment.');}finally{setBusy(false);}};
  const saveEdit=async(commentId)=>{if(!editDraft.trim()||busy)return;setBusy(true);try{await platformApi.editCreatorClickComment(post.id,commentId,editDraft.trim());setEditingCommentId(null);setEditDraft('');await loadComments();}catch(e){setError(e.message||'Unable to edit comment.');}finally{setBusy(false);}};
  const removeComment=async(comment)=>{Alert.alert('Delete comment?','This comment will be removed.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:async()=>{setBusy(true);try{await platformApi.deleteCreatorClickComment(post.id,comment.id);await loadComments();}catch(e){setError(e.message||'Unable to delete comment.');}finally{setBusy(false);}}}]);};
  const reportComment=async(comment)=>{Alert.alert('Report comment','Choose a reason',[{text:'Spam',onPress:()=>sendReport(comment,'Spam')},{text:'Harassment',onPress:()=>sendReport(comment,'Harassment')},{text:'Other',onPress:()=>sendReport(comment,'Other')},{text:'Cancel',style:'cancel'}]);};
  const sendReport=async(comment,reason)=>{setBusy(true);try{await platformApi.reportCreatorClickComment(post.id,comment.id,reason);setError('Comment reported for moderation.');}catch(e){setError(e.message||'Unable to report comment.');}finally{setBusy(false);}};
  const save=async()=>{setBusy(true);try{await platformApi.saveCreatorClick(post.id);Alert.alert('Saved','Added to your private Saved collection.');}catch(e){setError(e.message||'Unable to save post.');}finally{setBusy(false);}};
  const share=async()=>{setBusy(true);try{const r=await platformApi.shareCreatorClick(post.id);const path=r?.data?.share_url||('https://cloudcomai.com'+(r?.data?.share_path||('/#app/creator-clicks/post/'+post.id)));await Share.share({message:'Creator Clicks post: '+path,url:path});}catch(e){setError(e.message||'Unable to share post.');}finally{setBusy(false);}};
  const pill={borderWidth:1,borderColor:colors.border,borderRadius:9,paddingHorizontal:10,paddingVertical:8,marginRight:6,marginTop:6};
  return <View style={{borderTopWidth:1,borderTopColor:colors.border,marginTop:10,paddingTop:8}}>
    <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center'}}>
      {canReact?<Pressable accessibilityRole="button" accessibilityLabel="Choose a reaction" accessibilityState={{expanded:reactionPickerOpen}} onPress={()=>setReactionPickerOpen(value=>!value)} style={[pill,{backgroundColor:colors.panel}]}><Text style={{color:colors.text,fontWeight:'800'}}>{post.my_reaction||'☺'}  {post.my_reaction?'Change reaction':'React'}</Text></Pressable>:<Text style={{color:colors.muted}}>{settings.reaction_policy==='disabled'?'Reactions disabled':'Followers only can react'}</Text>}
      <Pressable onPress={()=>setOpen(v=>!v)} style={pill}><Text style={{color:colors.text}}>Comments</Text></Pressable>
      <Pressable disabled={busy||!canSave} onPress={save} style={[pill,{opacity:settings.save_policy==='disabled'?0.4:1}]}><Text style={{color:colors.text}}>Save</Text></Pressable>
      <Pressable disabled={busy||!canShare} onPress={share} style={[pill,{opacity:settings.share_policy==='disabled'?0.4:1}]}><Text style={{color:colors.text}}>Share</Text></Pressable>
      <Pressable onPress={()=>{const next=!reactionDetailsOpen;setReactionDetailsOpen(next);if(next)loadReactionDetails();}} style={{paddingVertical:8}}><Text style={{color:colors.text,fontSize:12,fontWeight:'700'}}>{post.reaction_count||0} reactions · {post.view_count||0} views</Text></Pressable>
    </View>
    {reactionPickerOpen&&canReact?<View accessibilityRole="radiogroup" accessibilityLabel="Available reactions" style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8,padding:10,borderRadius:10,backgroundColor:colors.panel}}>{reactions.map(item=><Pressable key={item} accessibilityRole="radio" accessibilityState={{checked:post.my_reaction===item}} accessibilityLabel={'React with '+item} onPress={()=>chooseReaction(item)} style={[pill,{marginTop:0,borderColor:post.my_reaction===item?'#0878ED':colors.border}]}><Text style={{fontSize:20}}>{item}</Text></Pressable>)}</View>:null}
    {reactionToast?<Text accessibilityRole="status" style={{color:'#0878ED',fontSize:12,fontWeight:'700',marginTop:6}}>{reactionToast}</Text>:null}
    {reactionDetailsOpen?<View style={{marginTop:8,padding:10,borderRadius:10,backgroundColor:colors.panel}}>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:colors.text,fontWeight:'800'}}>People who reacted</Text><Pressable onPress={()=>setReactionDetailsOpen(false)}><Text style={{color:colors.muted,fontWeight:'700'}}>Close</Text></Pressable></View>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8}}>{Object.entries(reactionDetails.counts||{}).map(([reaction,count])=><Text key={reaction} style={{color:colors.text,fontSize:12}}>{reaction} {count}</Text>)}</View>
      {reactionDetailsLoading?<Text style={{color:colors.muted,marginTop:10}}>Loading reactions…</Text>:reactionDetails.reactions?.length?reactionDetails.reactions.map(item=><View key={item.user_id} style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:8,borderBottomWidth:0.5,borderBottomColor:colors.border}}><Text>{item.reaction}</Text><View style={{flex:1}}><Text style={{color:colors.text,fontWeight:'700'}}>{item.display_name||'Creator'}</Text>{item.channel_name?<Text style={{color:colors.muted,fontSize:11}}>{item.channel_name}</Text>:null}</View></View>):<Text style={{color:colors.muted,marginTop:10}}>No visible reactions yet.</Text>}
      {reactionDetails.total>reactionDetails.reactions?.length?<Text style={{color:colors.muted,fontSize:11,marginTop:8}}>Showing {reactionDetails.reactions.length} of {reactionDetails.total} reactions.</Text>:null}
    </View>:null}
    {owner?<View style={{marginTop:10,padding:10,borderRadius:10,backgroundColor:colors.panel}}>
      <Text style={{color:colors.text,fontWeight:'800'}}>Post permissions · tap to change</Text>
      {['audience','reaction_policy','comment_policy','share_policy','save_policy'].map(key=><Pressable key={key} disabled={busy} onPress={()=>update(key,cycleValue(key,key==='audience'?cycle.audience:cycle.policy))} style={{paddingVertical:8,borderBottomWidth:0.5,borderBottomColor:colors.border}}><Text style={{color:colors.text}}>{key==='audience'?'Audience':key.replace('_policy','').replace(/^./,s=>s.toUpperCase())}: {label(settings[key])}  ›</Text></Pressable>)}
    </View>:null}
    {open?<View style={{marginTop:8,padding:10,borderRadius:10,backgroundColor:colors.panel}}>
      {comments.map(item=><View key={item.id} style={{paddingVertical:8,paddingLeft:item.parent_comment_id?24:0,borderBottomWidth:0.5,borderBottomColor:colors.border,flexDirection:'row',gap:10}}><CreatorClicksMemberAvatar userId={item.author_id} name={item.name}/><View style={{flex:1,minWidth:0}}>
        <Text style={{color:colors.text,fontWeight:'700'}}>{item.name||'Creator'}</Text>
        {Number(editingCommentId)===Number(item.id)?<View style={{marginTop:6}}><TextInput value={editDraft} onChangeText={setEditDraft} maxLength={1000} style={{borderWidth:1,borderColor:colors.border,borderRadius:8,padding:8,color:colors.text}}/><View style={{flexDirection:'row',gap:12,marginTop:6}}><Pressable disabled={busy} onPress={()=>saveEdit(item.id)}><Text style={{color:'#0878ED',fontWeight:'800'}}>Save edit</Text></Pressable><Pressable onPress={()=>{setEditingCommentId(null);setEditDraft('');}}><Text style={{color:colors.muted}}>Cancel</Text></Pressable></View></View>:<Text style={{color:colors.text,marginTop:2}}>{item.body}</Text>}
        <View style={{flexDirection:'row',gap:14,marginTop:6}}>
          {Number(item.author_id)===Number(userId)?<Pressable onPress={()=>{setEditingCommentId(item.id);setEditDraft(item.body);}}><Text style={{color:'#0878ED',fontSize:12,fontWeight:'700'}}>Edit</Text></Pressable>:null}
          {!item.parent_comment_id && canComment ? <Pressable onPress={()=>setReplyingTo({id:item.id,name:item.name||'Creator'})}><Text style={{color:'#0878ED',fontSize:12,fontWeight:'700'}}>Reply</Text></Pressable>:null}
          {(Number(item.author_id)===Number(userId)||owner)?<Pressable onPress={()=>removeComment(item)}><Text style={{color:'#dc2626',fontSize:12,fontWeight:'700'}}>Delete</Text></Pressable>:null}
          <Pressable onPress={()=>reportComment(item)}><Text style={{color:colors.muted,fontSize:12,fontWeight:'700'}}>Report</Text></Pressable>
        </View>
      </View></View>)}
      {settings.comment_policy!=='disabled'&&canComment?<View style={{marginTop:8}}>{replyingTo?<View style={{flexDirection:'row',justifyContent:'space-between',marginBottom:6}}><Text style={{color:colors.muted,fontSize:12}}>Replying to {replyingTo.name}</Text><Pressable onPress={()=>setReplyingTo(null)}><Text style={{color:'#0878ED',fontSize:12,fontWeight:'700'}}>Cancel</Text></Pressable></View>:null}<View style={{flexDirection:'row',alignItems:'center',gap:8}}><TextInput value={draft} onChangeText={setDraft} maxLength={1000} placeholder={replyingTo?'Write a reply...':'Write a comment...'} placeholderTextColor={colors.muted} style={{flex:1,minWidth:0,borderWidth:1,borderColor:colors.border,borderRadius:9,padding:9,color:colors.text}}/><Pressable disabled={busy||!draft.trim()} onPress={send} style={{backgroundColor:'#0878ED',borderRadius:9,padding:10}}><Text style={{color:'#fff',fontWeight:'800'}}>Send</Text></Pressable></View></View>:<Text style={{color:colors.muted}}>{settings.comment_policy==='disabled'?'Comments are disabled.':'Only approved followers can comment.'}</Text>}
    </View>:null}
    {error?<Text style={{color:'#b91c1c',fontSize:12,marginTop:6}}>{error}</Text>:null}
  </View>;
}

export function CreatorClicksCommunityManager({userId,colors,onOpenPost,onOpenCreator,initialSection='followers',savedOnly=false,onCommunityChanged}) {
  const [section,setSection]=useState('followers');
  const [followers,setFollowers]=useState([]);
  const [following,setFollowing]=useState([]);
  const [requests,setRequests]=useState([]);
  const [saved,setSaved]=useState([]);
  const [policy,setPolicy]=useState('instant');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const load=async()=>{try{const [f,followingResult,r,s,p]=await Promise.all([platformApi.getCreatorClicksFollowers(Number(userId)),platformApi.listCreatorClicksFollowingCreators(),platformApi.getCreatorClicksFollowRequests(),platformApi.listSavedCreatorClicks(),platformApi.getCreatorClicksProfile(Number(userId)).catch(()=>null)]);const nextFollowers=f?.data?.followers||[];setFollowers(nextFollowers);setFollowing(followingResult?.data?.creators||[]);setRequests(r?.data?.requests||[]);setSaved(s?.data?.posts||[]);setPolicy(p?.data?.profile?.follow_policy||'instant');onCommunityChanged?.(nextFollowers.length);setError('');}catch(e){setError(e.message||'Unable to load creator community.');}};
  useEffect(()=>{setSection(initialSection);load();},[userId,initialSection]);
  const decide=async(id,decision)=>{setBusy(true);try{await platformApi.decideCreatorClicksFollowRequest(id,decision);await load();}catch(e){setError(e.message||'Unable to update request.');}finally{setBusy(false);}};
  const remove=async(id)=>{Alert.alert('Remove follower?','They will lose access to followers-only posts.',[{text:'Cancel',style:'cancel'},{text:'Remove',style:'destructive',onPress:async()=>{setBusy(true);try{await platformApi.removeCreatorClicksFollower(id);await load();}catch(e){setError(e.message||'Unable to remove follower.');}finally{setBusy(false);}}}]);};
  const tabs=savedOnly?[['saved','Saved ('+saved.length+')']]:[['followers','Followers ('+followers.length+')'],['following','Following ('+following.length+')'],['requests','Requests ('+requests.length+')'],['saved','Saved ('+saved.length+')']];
  const row={padding:10,borderBottomWidth:0.5,borderBottomColor:colors.border};
  return <View style={{padding:12,borderWidth:1,borderColor:colors.border,borderRadius:12,marginBottom:12}}>
    <Text style={{fontSize:16,fontWeight:'900',color:colors.text}}>{savedOnly?'Saved broadcasts':'Community management'}</Text>
    <Text style={{color:colors.muted,marginTop:4}}>{savedOnly?'Your saved broadcasts are private to your account.':'Manage followers, requests and private saved posts.'}</Text>
    {!savedOnly?<Pressable disabled={busy} onPress={()=>{const next=policy==='instant'?'approval':'instant';setPolicy(next);platformApi.updateCreatorClicksFollowPolicy(next).catch(e=>{setPolicy(policy);setError(e.message||'Unable to update follow policy.');});}} style={row}><Text style={{color:colors.text,fontWeight:'700'}}>Follow policy: {policy==='instant'?'Instant follow':'Approval required'} · Change</Text></Pressable>:null}
    {!savedOnly?<View style={{flexDirection:'row',flexWrap:'wrap',marginVertical:8}}>{tabs.map(([id,title])=><Pressable key={id} onPress={()=>setSection(id)} style={{padding:8,marginRight:6,borderRadius:8,backgroundColor:section===id?'#0878ED':colors.panel}}><Text style={{color:section===id?'#fff':colors.text,fontWeight:'700',fontSize:12}}>{title}</Text></Pressable>)}</View>:null}
    {error?<Text style={{color:'#b91c1c',marginBottom:6}}>{error}</Text>:null}
    {section==='followers'?followers.length?followers.map(item=><View key={item.user_id} style={[row,{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10}]}><Pressable accessibilityRole="button" accessibilityLabel={'Open '+(item.name||'follower')+' profile'} onPress={()=>onOpenCreator?.(item.user_id)} style={{flexDirection:'row',alignItems:'center',gap:10,flex:1,minWidth:0}}><CreatorClicksMemberAvatar userId={item.user_id} name={item.name}/><Text numberOfLines={1} style={{color:colors.text,flex:1}}>{item.name||'Creator'}</Text></Pressable><Pressable disabled={busy} onPress={()=>remove(item.user_id)}><Text style={{color:'#dc2626',fontWeight:'700'}}>Remove</Text></Pressable></View>):<Text style={{color:colors.muted}}>No followers yet.</Text>:null}
    {section==='following'?following.length?following.map(item=><View key={item.user_id} style={[row,{flexDirection:'row',alignItems:'center',gap:10}]}><Pressable onPress={()=>onOpenCreator?.(item.user_id)} style={{flexDirection:'row',alignItems:'center',gap:10,flex:1}}><CreatorClicksMemberAvatar userId={item.user_id} name={item.channel_name||item.display_name||item.name}/><Text numberOfLines={1} style={{color:colors.text,flex:1,fontWeight:'700'}}>{item.channel_name||item.display_name||item.name||'Creator'}</Text></Pressable><Pressable onPress={()=>onOpenCreator?.(item.user_id)}><Text style={{color:'#0878ED',fontWeight:'700'}}>View channel</Text></Pressable></View>):<Text style={{color:colors.muted}}>You are not following any creators yet.</Text>:null}
    {section==='requests'?requests.length?requests.map(item=><View key={item.id} style={[row,{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}]}><CreatorClicksMemberAvatar userId={item.user_id} name={item.name}/><Text style={{color:colors.text,flex:1}}>{item.name||'Creator'}</Text><Pressable disabled={busy} onPress={()=>decide(item.id,'approve')}><Text style={{color:'#0878ED',fontWeight:'800'}}>Approve</Text></Pressable><Pressable disabled={busy} onPress={()=>decide(item.id,'reject')}><Text style={{color:'#dc2626',fontWeight:'800'}}>Reject</Text></Pressable></View>):<Text style={{color:colors.muted}}>No pending requests.</Text>:null}
    {section==='saved'?saved.length?saved.map(item=><View key={item.id} style={[row,{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}]}><CreatorClicksMemberAvatar userId={item.creator_id} name={item.display_name || item.name}/><Text numberOfLines={2} style={{color:colors.text,flex:1}}>{item.body||item.display_name||'Saved post'}{item.available===false?' · Unavailable':''}</Text><View style={{flexDirection:'row',gap:10}}>{item.available!==false?<Pressable onPress={()=>onOpenPost?.(item.id)}><Text style={{color:'#0878ED',fontWeight:'700'}}>Open</Text></Pressable>:null}<Pressable onPress={()=>platformApi.unsaveCreatorClick(item.id).then(load).catch(e=>setError(e.message))}><Text style={{color:'#dc2626',fontWeight:'700'}}>Remove</Text></Pressable></View></View>):<Text style={{color:colors.muted}}>No saved posts.</Text>:null}</View>;
}
