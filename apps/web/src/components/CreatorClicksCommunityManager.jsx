import React, { useEffect, useState } from 'react';
import { fetchApiBlob, platformApi } from '../services/platform';
import { APP_BRAND } from '../brand.js';

function CreatorClicksMemberAvatar({ userId, name }) {
  const [url,setUrl]=useState('');
  useEffect(()=>{let active=true;let objectUrl='';fetchApiBlob('v1/creator-clicks/profile-media',{user_id:Number(userId),kind:'creator'}).then(blob=>{if(active&&blob){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(()=>{});return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[userId]);
  const initial=Array.from(String(name||'Creator').trim())[0]?.toUpperCase()||'C';
  return url?<img src={url} alt="Follower profile" loading="lazy" style={{width:38,height:38,borderRadius:'50%',objectFit:'cover',flexShrink:0}}/>:<span aria-hidden="true" className="cc-member-avatar-fallback">{initial}</span>;
}

export default function CreatorClicksCommunityManager({ userId, onOpenPost, onOpenCreator }) {
  const [tab,setTab]=useState('followers');
  const [followers,setFollowers]=useState([]);
  const [following,setFollowing]=useState([]);
  const [requests,setRequests]=useState([]);
  const [saved,setSaved]=useState([]);
  const [policy,setPolicy]=useState('instant');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  const load=async()=>{
    try{
      const [f,followingResult,r,s,p]=await Promise.all([
        platformApi.getCreatorClicksFollowers(Number(userId)),
        platformApi.listCreatorClicksFollowingCreators(),
        platformApi.getCreatorClicksFollowRequests(),
        platformApi.listSavedCreatorClicks(),
        platformApi.getCreatorClicksProfile(Number(userId)),
      ]);
      setFollowers(f?.data?.followers||[]);
      setFollowing(followingResult?.data?.creators||[]);
      setRequests(s?.data?.requests||[]);
      setSaved(p?.data?.posts||[]);
      setPolicy(p?.data?.profile?.follow_policy||'instant');
      setError('');
    }catch(e){setError(e.message||'Unable to load creator community.');}
  };
  useEffect(()=>{load();},[userId]);

  const decide=async(id,decision)=>{
    setBusy(true);
    try{await platformApi.decideCreatorClicksFollowRequest(id,decision);await load();}
    catch(e){setError(e.message||'Unable to update follow request.');}
    finally{setBusy(false);}
  };
  const remove=async(id)=>{
    if(!window.confirm('Remove this follower? They will lose access to followers-only posts.'))return;
    setBusy(true);
    try{await platformApi.removeCreatorClicksFollower(id);await load();}
    catch(e){setError(e.message||'Unable to remove follower.');}
    finally{setBusy(false);}
  };
  const updatePolicy=async(value)=>{
    setBusy(true);
    try{await platformApi.updateCreatorClicksFollowPolicy(value);setPolicy(value);}
    catch(e){setError(e.message||'Unable to update follow policy.');}
    finally{setBusy(false);}
  };

  return <section className="cc-community-manager">
    <div className="cc-section-heading"><div><h2>Community management</h2><p>Manage followers, follow requests and your private saved posts</p></div></div>
    <label className="cc-follow-policy">Who can follow your channel <select value={policy} disabled={busy} onChange={e=>updatePolicy(e.target.value)}><option value="instant">Instant follow</option><option value="approval">Approval required</option></select></label>
    <div className="cc-community-tabs">
      <button type="button" className={tab==='followers'?'active':''} onClick={()=>setTab('followers')}>Followers ({followers.length})</button>
      <button type="button" className={tab==='following'?'active':''} onClick={()=>setTab('following')}>Following ({following.length})</button>
      <button type="button" className={tab==='requests'?'active':''} onClick={()=>setTab('requests')}>Requests ({requests.length})</button>
      <button type="button" className={tab==='saved'?'active':''} onClick={()=>setTab('saved')}>Saved ({saved.length})</button>
    </div>
    {error?<p role="alert" className="cc-alert">{error}</p>:null}
    {tab==='followers'?followers.length?followers.map(item=><div className="cc-community-row" key={item.user_id}><button type="button" className="cc-community-member" onClick={()=>onOpenCreator?.(item.user_id)} aria-label={'Open '+(item.name||'follower')+' profile'}><CreatorClicksMemberAvatar userId={item.user_id} name={item.name}/><strong>{item.name||`${APP_BRAND.name} user`}</strong></button><button type="button" className="cc-text-link cc-danger-link" disabled={busy} onClick={()=>remove(item.user_id)}>Remove follower</button></div>):<p className="cc-muted">Your approved followers will appear here.</p>:null}
    {tab==='following'?following.length?following.map(item=><div className="cc-community-row" key={item.user_id}><button type="button" className="cc-community-member" onClick={()=>onOpenCreator?.(item.user_id)} aria-label={'Open '+(item.channel_name||item.display_name||item.name||'creator')+' profile'}><CreatorClicksMemberAvatar userId={item.user_id} name={item.channel_name||item.display_name||item.name}/><strong>{item.channel_name||item.display_name||item.name||'Creator'}</strong></button><button type="button" className="cc-text-link" onClick={()=>onOpenCreator?.(item.user_id)}>View channel</button></div>):<p className="cc-muted">You are not following any creators yet.</p>:null}
    {tab==='requests'?requests.length?requests.map(item=><div className="cc-community-row" key={item.id}><div><strong>{item.name||`${APP_BRAND.name} user`}</strong><small>Requested {item.created_at||''}</small></div><span><button type="button" className="cc-primary-button" disabled={busy} onClick={()=>decide(item.id,'approve')}>Approve</button> <button type="button" className="cc-secondary-button" disabled={busy} onClick={()=>decide(item.id,'reject')}>Reject</button></span></div>):<p className="cc-muted">No pending follow requests.</p>:null}
    {tab==='saved'?saved.length?saved.map(item=><div className="cc-community-row" key={item.id}><div><strong>{item.display_name||item.name||'Creator'}</strong><small>{item.body||'Media post'}{item.available===false?' · No longer available':''}</small></div><span>{item.available!==false?<button type="button" className="cc-secondary-button" onClick={()=>onOpenPost?.(item.id)}>Open post</button>:null} <button type="button" className="cc-secondary-button" onClick={()=>platformApi.unsaveCreatorClick(item.id).then(load).catch(e=>setError(e.message))}>Remove saved</button></span></div>):<p className="cc-muted">Your private saved posts will appear here.</p>:null}
  </section>;
}
