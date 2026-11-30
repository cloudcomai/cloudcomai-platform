import React, { useEffect, useState } from 'react';
import { platformApi } from '../services/platform';

export default function CreatorClicksCommunityManager({ userId, onOpenPost }) {
  const [tab,setTab]=useState('followers');
  const [followers,setFollowers]=useState([]);
  const [requests,setRequests]=useState([]);
  const [saved,setSaved]=useState([]);
  const [policy,setPolicy]=useState('instant');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  const load=async()=>{
    try{
      const [f,r,s,p]=await Promise.all([
        platformApi.getCreatorClicksFollowers(Number(userId)),
        platformApi.getCreatorClicksFollowRequests(),
        platformApi.listSavedCreatorClicks(),
        platformApi.getCreatorClicksProfile(Number(userId)),
      ]);
      setFollowers(f?.data?.followers||[]);
      setRequests(r?.data?.requests||[]);
      setSaved(s?.data?.posts||[]);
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
      <button type="button" className={tab==='requests'?'active':''} onClick={()=>setTab('requests')}>Requests ({requests.length})</button>
      <button type="button" className={tab==='saved'?'active':''} onClick={()=>setTab('saved')}>Saved ({saved.length})</button>
    </div>
    {error?<p role="alert" className="cc-alert">{error}</p>:null}
    {tab==='followers'?followers.length?followers.map(item=><div className="cc-community-row" key={item.user_id}><div><strong>{item.name||item.cloudcomai_id||'CloudComAI user'}</strong><small>{item.cloudcomai_id?'@'+item.cloudcomai_id:''}</small></div><button type="button" className="cc-text-link cc-danger-link" disabled={busy} onClick={()=>remove(item.user_id)}>Remove follower</button></div>):<p className="cc-muted">Your approved followers will appear here.</p>:null}
    {tab==='requests'?requests.length?requests.map(item=><div className="cc-community-row" key={item.id}><div><strong>{item.name||item.cloudcomai_id||'CloudComAI user'}</strong><small>Requested {item.created_at||''}</small></div><span><button type="button" className="cc-primary-button" disabled={busy} onClick={()=>decide(item.id,'approve')}>Approve</button> <button type="button" className="cc-secondary-button" disabled={busy} onClick={()=>decide(item.id,'reject')}>Reject</button></span></div>):<p className="cc-muted">No pending follow requests.</p>:null}
    {tab==='saved'?saved.length?saved.map(item=><div className="cc-community-row" key={item.id}><div><strong>{item.display_name||item.name||'Creator'}</strong><small>{item.body||'Media post'}{item.available===false?' · No longer available':''}</small></div><span>{item.available!==false?<button type="button" className="cc-secondary-button" onClick={()=>onOpenPost?.(item.id)}>Open post</button>:null} <button type="button" className="cc-secondary-button" onClick={()=>platformApi.unsaveCreatorClick(item.id).then(load).catch(e=>setError(e.message))}>Remove saved</button></span></div>):<p className="cc-muted">Your private saved posts will appear here.</p>:null}
  </section>;
}
