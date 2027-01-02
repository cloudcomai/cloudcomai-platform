import React, { useEffect, useState } from 'react';
import { platformApi } from '../services/platform';

const reactions = ['👍','❤️','😂','🔥','👏','😮','😢'];
const selectStyle = { border: '1px solid var(--cc-border)', borderRadius: 8, padding: '7px 9px', background: 'var(--cc-surface)', color: 'var(--cc-text)', maxWidth: '100%' };

export default function CreatorClicksPostControls({ post, userId, onReact, onPostUpdated }) {
  const [comments, setComments] = useState([]);
  const [canComment, setCanComment] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reactionDetailsOpen, setReactionDetailsOpen] = useState(false);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [reactionToast, setReactionToast] = useState('');
  const [reactionDetails, setReactionDetails] = useState({ reactions: [], counts: {}, total: 0 });
  const [reactionDetailsLoading, setReactionDetailsLoading] = useState(false);
  const owner = Number(post.creator_id) === Number(userId);
  const audience = post.audience || 'public';
  const policies = {
    reaction_policy: post.reaction_policy || 'everyone',
    comment_policy: post.comment_policy || 'everyone',
    share_policy: post.share_policy || 'everyone',
    save_policy: post.save_policy || 'everyone',
  };
  const canReact = policies.reaction_policy !== 'disabled' && (owner || post.can_reaction !== false);
  const canSave = policies.save_policy !== 'disabled' && (owner || post.can_save !== false);
  const canShare = policies.share_policy !== 'disabled' && (owner || post.can_share !== false);

  useEffect(() => { if (!reactionToast) return undefined; const timer = window.setTimeout(() => setReactionToast(''), 1800); return () => window.clearTimeout(timer); }, [reactionToast]);

  const chooseReaction = reaction => {
    setReactionPickerOpen(false);
    Promise.resolve(onReact?.(post, reaction)).then(() => setReactionToast('Reaction saved: ' + reaction)).catch(() => setReactionToast('Reaction could not be saved. Please try again.'));
  };

  const loadReactionDetails = async () => {
    setReactionDetailsLoading(true);
    try {
      const result = await platformApi.listCreatorClickReactions(post.id);
      setReactionDetails(result?.data || { reactions: [], counts: {}, total: 0 });
      setError('');
    } catch (e) { setError(e.message || 'Unable to load reaction details.'); }
    finally { setReactionDetailsLoading(false); }
  };

  const loadComments = async () => {
    try {
      const result = await platformApi.listCreatorClickComments(post.id);
      setComments(result?.data?.comments || []);
      setCanComment(result?.data?.can_comment !== false);
      setError('');
    } catch (e) { setError(e.message || 'Comments are unavailable.'); }
  };

  useEffect(() => { if (commentsOpen) loadComments(); }, [commentsOpen, post.id]);

  const updateSetting = async (key, value) => {
    const next = { audience, ...policies, [key]: value };
    setBusy(true);
    try {
      await platformApi.updateCreatorClickSettings(post.id, next);
      onPostUpdated?.({ ...post, ...next });
      setError('');
    } catch (e) { setError(e.message || 'Unable to update post permissions.'); }
    finally { setBusy(false); }
  };

  const submitComment = async () => {
    if (!draft.trim() || busy) return;
    setBusy(true);
    try {
      await platformApi.createCreatorClickComment(post.id, draft.trim(), replyingTo?.id || null);
      setDraft('');
      setReplyingTo(null);
      await loadComments();
    } catch (e) { setError(e.message || 'Unable to add comment.'); }
    finally { setBusy(false); }
  };

  const editComment = async comment => {
    const body = window.prompt('Edit your comment', comment.body || '');
    if (body == null || !body.trim()) return;
    setBusy(true);
    try { await platformApi.editCreatorClickComment(post.id, comment.id, body.trim()); await loadComments(); }
    catch (e) { setError(e.message || 'Unable to edit comment.'); }
    finally { setBusy(false); }
  };

  const reportComment = async comment => {
    const reason = window.prompt('Why are you reporting this comment?');
    if (!reason?.trim()) return;
    setBusy(true);
    try { await platformApi.reportCreatorClickComment(post.id, comment.id, reason.trim()); setError('Comment reported for moderation.'); }
    catch (e) { setError(e.message || 'Unable to report comment.'); }
    finally { setBusy(false); }
  };

  const removeComment = async comment => {
    if (!window.confirm('Delete this comment?')) return;
    setBusy(true);
    try { await platformApi.deleteCreatorClickComment(post.id, comment.id); await loadComments(); }
    catch (e) { setError(e.message || 'Unable to delete comment.'); }
    finally { setBusy(false); }
  };

  const save = async () => {
    setBusy(true);
    try { await platformApi.saveCreatorClick(post.id); setError('Post saved to your private collection.'); }
    catch (e) { setError(e.message || 'Unable to save this post.'); }
    finally { setBusy(false); }
  };

  const share = async () => {
    setBusy(true);
    try {
      const result = await platformApi.shareCreatorClick(post.id);
      const link = window.location.origin + (result?.data?.share_path || '/creator-clicks?post_id=' + post.id);
      if (navigator.share) await navigator.share({ title: 'Creator Clicks post', url: link });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(link); setError('Post link copied.'); }
      else window.prompt('Copy this Creator Clicks link', link);
    } catch (e) { if (e?.name !== 'AbortError') setError(e.message || 'Unable to share this post.'); }
    finally { setBusy(false); }
  };

  return <div className="cc-post-social-controls">
    <div className="cc-broadcast-actions">
      {canReact ? <button type="button" className={'cc-reaction-picker-trigger' + (reactionPickerOpen ? ' is-open' : '')} aria-expanded={reactionPickerOpen} aria-label="Choose a reaction" onClick={() => setReactionPickerOpen(value => !value)}>{post.my_reaction || '☺'} <span>{post.my_reaction ? 'Change reaction' : 'React'}</span></button> : <span>{policies.reaction_policy === 'disabled' ? 'Reactions disabled' : 'Followers only can react'}</span>}
      <button type="button" onClick={() => setCommentsOpen(value => !value)}>Comments</button>
      <button type="button" onClick={save} disabled={busy || !canSave}>Save</button>
      <button type="button" onClick={share} disabled={busy || !canShare}>Share</button>
      <button type="button" aria-expanded={reactionDetailsOpen} onClick={() => { const next = !reactionDetailsOpen; setReactionDetailsOpen(next); if (next) loadReactionDetails(); }}>{post.reaction_count || 0} reactions</button>
      <span>{post.view_count || 0} views</span>
    </div>
    {reactionPickerOpen && canReact ? <div className="cc-reaction-picker" role="group" aria-label="Available reactions">{reactions.map(reaction => <button key={reaction} type="button" aria-label={'React with ' + reaction} aria-pressed={post.my_reaction === reaction} className={post.my_reaction === reaction ? 'selected' : ''} onClick={() => chooseReaction(reaction)}>{reaction}</button>)}</div> : null}
    {reactionToast ? <span className="cc-reaction-toast" role="status">{reactionToast}</span> : null}
    {reactionDetailsOpen ? <div className="cc-reaction-details" aria-live="polite">
      <div className="cc-reaction-details-heading"><strong>People who reacted</strong><button type="button" onClick={() => setReactionDetailsOpen(false)}>Close</button></div>
      <div className="cc-reaction-counts">{Object.entries(reactionDetails.counts || {}).map(([reaction,count]) => <span key={reaction}>{reaction} {count}</span>)}</div>
      {reactionDetailsLoading ? <p className="cc-muted">Loading reactions…</p> : reactionDetails.reactions?.length ? reactionDetails.reactions.map(item => <div className="cc-reaction-person" key={item.user_id}><span>{item.reaction}</span><span><strong>{item.display_name || 'Creator'}</strong>{item.channel_name ? <small>{item.channel_name}</small> : null}</span></div>) : <p className="cc-muted">No visible reactions yet.</p>}
      {reactionDetails.total > reactionDetails.reactions?.length ? <p className="cc-muted">Showing {reactionDetails.reactions.length} of {reactionDetails.total} reactions.</p> : null}
    </div> : null}
    {owner ? <div className="cc-post-permission-controls">
      <label>Audience <select style={selectStyle} value={audience} disabled={busy} onChange={e => updateSetting('audience', e.target.value)}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option></select></label>
      {Object.entries(policies).map(([key, value]) => <label key={key}>{key.replace('_policy','').replace(/^./,s=>s.toUpperCase())} <select style={selectStyle} value={value} disabled={busy} onChange={e => updateSetting(key,e.target.value)}><option value="everyone">Everyone who can view</option><option value="followers">Followers only</option><option value="disabled">Disabled</option></select></label>)}
    </div> : null}
    {commentsOpen ? <div className="cc-comment-panel">
      {comments.map(comment => <div className={'cc-comment-row ' + (comment.parent_comment_id ? 'cc-comment-reply' : '')} key={comment.id}><p><strong>{comment.name || 'User'}:</strong> {comment.body}</p><span>{!comment.parent_comment_id && canComment ? <button type="button" onClick={()=>setReplyingTo({id:comment.id,name:comment.name || 'creator'})}>Reply</button> : null}{Number(comment.author_id)===Number(userId)?<button type="button" onClick={()=>editComment(comment)}>Edit</button>:null}{(Number(comment.author_id) === Number(userId) || owner) ? <button type="button" onClick={() => removeComment(comment)}>Delete</button> : null}<button type="button" onClick={()=>reportComment(comment)}>Report</button></span></div>)}
      {policies.comment_policy !== 'disabled' && canComment ? <div className="cc-comment-compose">{replyingTo ? <div className="cc-replying-context"><span>Replying to {replyingTo.name}</span><button type="button" onClick={()=>setReplyingTo(null)}>Cancel reply</button></div> : null}<div className="cc-comment-compose-row"><input value={draft} maxLength={1000} onChange={e => setDraft(e.target.value)} placeholder={replyingTo ? 'Write a reply...' : 'Write a comment...'} /><button type="button" disabled={busy || !draft.trim()} onClick={submitComment}>Send</button></div></div> : <p>{policies.comment_policy === 'disabled' ? 'Comments are disabled for this post.' : 'Only approved followers can comment on this post.'}</p>}
    </div> : null}
    {error ? <p className="cc-muted" role="status">{error}</p> : null}
  </div>;
}
