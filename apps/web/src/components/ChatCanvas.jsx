import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { parseSharedLocation, createReadTracker, parseMessageTimestamp } from '@cloudcomai/chat-core';
import { Users, BarChart3, Search, MoreHorizontal, Reply, Edit3, Plus, X, Send, Link2, Trash2, Pin, Share2, Copy, Palette, Phone, Video } from 'lucide-react';
import { formatMessageTime } from '../utils/messageTime';
import { mediaUrl } from '../services/platform';
import { copyText, shareOrCopyLink } from '../utils/shareLink';
import { resolvePollOptions } from '../utils/pollOptions';
import AttachmentControls from './AttachmentControls';
import AttachmentActions from './AttachmentActions';
import AttachmentPreview from './AttachmentPreview';
import MediaMessageControls from './MediaMessageControls';
import { ForwardMessageDialog, MessageReadStatusDialog, UserProfileDialog, ProfileImageDialog } from './WebMobileParity';
import EmojiPicker from './EmojiPicker';

const pollCardStyle = { background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '16px', minWidth: 0, width: 'min(360px, 100%)', maxWidth: '100%', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', marginBottom: '4px' };
const pollHeaderStyle = { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' };
const pollTitleStyle = { fontSize: '14px', fontWeight: '700', color: 'var(--text-main)', margin: 0 };
const pollOptionsStyle = { display: 'flex', flexDirection: 'column', gap: '8px' };
const pollOptionStyle = { position: 'relative', background: 'var(--bg-directory)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', cursor: 'pointer', overflow: 'hidden', textAlign: 'left', width: '100%' };
const pollFooterStyle = { marginTop: '10px', display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-light)' };
const senderNameStyle = { fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '5px', paddingLeft: '3px' };
const replyPreviewStyle = { borderLeft: '3px solid var(--primary-color)', background: 'var(--bg-directory)', borderRadius: '7px', padding: '7px 9px', marginBottom: '8px', fontSize: '11px', lineHeight: '1.35', color: 'var(--text-muted)', maxWidth: '100%' };
const replySenderStyle = { fontWeight: '700', color: 'var(--text-main)', marginBottom: '2px' };
const attachmentMessageStyle = { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0, width: 'min(300px, 100%)', maxWidth: '100%' };
const attachmentActionRowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', minHeight: '28px' };
const attachmentMetaStyle = { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 };
const attachmentIconStyle = { fontSize: '24px', flex: '0 0 auto' };
const attachmentNameStyle = { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
const attachmentDetailsStyle = { fontSize: '11px', color: 'var(--text-muted)' };

export default function ChatCanvas({ selectedChat, messages, user, onLoadOlderMessages, setModal, replyTo, setReplyTo, editing, setEditing, composer, setComposer, onSendMessage, apiBridge, onDeleteChat, onDeleteGroup, onGroupInvite, onAttachmentUploaded, onDeleteMessage, mediaAutoDownload = false, onRead, pendingMessages = [], localMessageError, onRetryPending, onDiscardPending, onToggleSaved, sending = false, onComposerChange = setComposer, onCancelContext, onBeginEdit, onBeginReply, onEditPoll, active = true, focusMessageId = null, onFocusMessageHandled, onLoadMessageContext, fontColor = 'default', onFontColorChange, backgroundSettings = {}, onBackgroundSettingsChange }) {
  const historyRef = useRef(null);
  const attachmentActionsRef = useRef({});
  const selectionPressTimerRef = useRef(null);
  const suppressSelectionClickRef = useRef(false);
  const pendingOlderScrollHeightRef = useRef(0);
  const olderLoadThreshold = 450;
  const shouldAutoScrollRef = useRef(true);
  const [groupActionMessage, setGroupActionMessage] = useState('');
  const [groupInviteUrl, setGroupInviteUrl] = useState('');
  const [preparingInvite, setPreparingInvite] = useState(false);
  const [pollVoteState, setPollVoteState] = useState({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedMessageId, setSelectedMessageId] = useState(null);
  const [bulkSelectionMode, setBulkSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState([]);
  const [chatMuted, setChatMuted] = useState(Boolean(selectedChat?.notifications_muted));
  const [backgroundPickerOpen, setBackgroundPickerOpen] = useState(false);
  const chatBackgroundScope = selectedChat?.type === 'group' || selectedChat?.type === 'public' || selectedChat?.isGroup || selectedChat?.isPublic ? 'group' : 'private';
  const chatBackgroundOverride = selectedChat?.id ? backgroundSettings?.chats?.[String(selectedChat.id)] : null;
  const [chatBackground, setChatBackground] = useState(null);
  useEffect(() => {
    setBackgroundPickerOpen(false);
    setChatBackground(chatBackgroundOverride || backgroundSettings?.[chatBackgroundScope] || backgroundSettings?.all || null);
  }, [selectedChat?.id, chatBackgroundScope, chatBackgroundOverride, backgroundSettings]);
  const saveChatBackground = async value => {
    if (!selectedChat?.id || typeof onBackgroundSettingsChange !== 'function') return;
    const chats = { ...(backgroundSettings?.chats || {}) };
    if (value) chats[String(selectedChat.id)] = value; else delete chats[String(selectedChat.id)];
    const next = { ...backgroundSettings, chats };
    try {
      const saved = await onBackgroundSettingsChange(next);
      setChatBackground(value || next[chatBackgroundScope] || next.all || null);
      setBackgroundPickerOpen(false);
    } catch (error) { alert(error?.message || 'Unable to save this chat background. Please try again.'); }
  };
  const chatBackgroundStyle = chatBackground?.type === 'solid' ? { backgroundColor: chatBackground.color } : chatBackground?.type === 'gradient' ? { backgroundImage: 'linear-gradient(180deg, ' + chatBackground.colors.join(', ') + ')' } : chatBackground?.type === 'image' ? { backgroundImage: 'url("' + (chatBackground.dataUrl || chatBackground.uri) + '")', backgroundPosition: 'center', backgroundSize: 'cover', backgroundRepeat: 'no-repeat' } : {};
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [fontColorOpen, setFontColorOpen] = useState(false);
  const [fontColorSaving, setFontColorSaving] = useState(false);
  const [forwardTarget, setForwardTarget] = useState(null);
  const [readStatusTarget, setReadStatusTarget] = useState(null);
  const [profileUserId, setProfileUserId] = useState(null);
  const [profileImageOpen, setProfileImageOpen] = useState(false);
  const [chatAvatarFailed, setChatAvatarFailed] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionCandidates, setMentionCandidates] = useState([]);
  const [mentionUsers, setMentionUsers] = useState([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionRecipientsLoading, setMentionRecipientsLoading] = useState(false);
  const [mentionRecipientsLoadFailed, setMentionRecipientsLoadFailed] = useState(false);
  const mentionChatEnabled = selectedChat?.type === 'group' || selectedChat?.type === 'public' || Boolean(selectedChat?.isGroup || selectedChat?.isPublic);
  const publicRoomJoined = !(selectedChat?.type === 'public' || selectedChat?.isPublic) || Boolean(selectedChat?.joined || selectedChat?.is_member || selectedChat?.is_joined);
  const searchActive = searchOpen && searchQuery.trim().length > 0;
  const visibleMessages = searchActive ? searchResults : messages;
  const fontColorOptions = [{ key: 'default', label: 'Default', light: 'var(--text-main)', dark: 'var(--text-main)' }, { key: 'blue', label: 'Blue', light: '#1d4ed8', dark: '#93c5fd' }, { key: 'green', label: 'Green', light: '#047857', dark: '#6ee7b7' }, { key: 'purple', label: 'Purple', light: '#6d28d9', dark: '#c4b5fd' }, { key: 'pink', label: 'Pink', light: '#be185d', dark: '#f9a8d4' }, { key: 'orange', label: 'Orange', light: '#c2410c', dark: '#fdba74' }, { key: 'red', label: 'Red', light: '#b91c1c', dark: '#fca5a5' }, { key: 'teal', label: 'Teal', light: '#0f766e', dark: '#5eead4' }];
  const selectedFontColor = fontColorOptions.find(option => option.key === fontColor) || fontColorOptions[0];
  const isDarkTheme = document.documentElement.dataset.appTheme === 'midnight' || document.documentElement.getAttribute('data-theme') === 'dark' || document.documentElement.classList.contains('dark');

  useEffect(() => {
    setChatMuted(Boolean(selectedChat?.notifications_muted));
    setSearchOpen(false); setSearchQuery(''); setSearchResults([]); setDeleteTarget(null); setSelectedMessageId(null); setMentionQuery(null); setMentionCandidates([]); setMentionUsers([]);
    shouldAutoScrollRef.current = true;
  }, [selectedChat?.id]);

  useEffect(() => {
    if (!mentionChatEnabled || mentionQuery === null || !selectedChat?.id) { setMentionCandidates([]); setMentionLoading(false); return undefined; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setMentionLoading(true);
      try {
        const result = await apiBridge(ApiRoute.MENTIONS, { method: 'GET', query: { action: 'candidates', chat_id: Number(selectedChat.id), q: mentionQuery } });
        if (!cancelled) setMentionCandidates(result.candidates || []);
      } catch { if (!cancelled) setMentionCandidates([]); }
      finally { if (!cancelled) setMentionLoading(false); }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [mentionChatEnabled, mentionQuery, selectedChat?.id, apiBridge]);

  useEffect(() => {
    let cancelled = false;
    if (!editing?.id || !mentionChatEnabled) { setMentionUsers([]); setMentionRecipientsLoading(false); setMentionRecipientsLoadFailed(false); return undefined; }
    setMentionRecipientsLoading(true);
    setMentionRecipientsLoadFailed(false);
    apiBridge(ApiRoute.MENTIONS, { method: 'GET', query: { action: 'message', message_id: Number(editing.id) } })
      .then(result => { if (!cancelled) setMentionUsers((result.mention_recipients || []).map(item => ({ id: Number(item.id), username: String(item.username || item.id), name: item.name || '' }))); })
      .catch(() => { if (!cancelled) { setMentionUsers([]); setMentionRecipientsLoadFailed(true); } })
      .finally(() => { if (!cancelled) setMentionRecipientsLoading(false); });
    return () => { cancelled = true; };
  }, [editing?.id, mentionChatEnabled, apiBridge]);

  const handleComposerInput = value => {
    onComposerChange(value);
    setMentionUsers(current => current.filter(item => value.includes('@' + item.username)));
    const match = String(value).match(/@([a-zA-Z0-9_.-]*)$/);
    setMentionQuery(mentionChatEnabled && match ? match[1] : null);
  };
  const chooseMention = candidate => {
    const username = String(candidate.username || candidate.id);
    const next = String(composer).replace(/@([a-zA-Z0-9_.-]*)$/, '@' + username + ' ');
    onComposerChange(next);
    setMentionUsers(current => current.some(item => Number(item.id) === Number(candidate.id)) ? current : [...current, { id: Number(candidate.id), username, name: candidate.name || '' }]);
    setMentionQuery(null);
    setMentionCandidates([]);
  };
  const submitWithMentions = async () => {
    if (editing && mentionChatEnabled && mentionRecipientsLoading) return;
    const recipients = editing && mentionChatEnabled && mentionRecipientsLoadFailed ? null : mentionUsers.map(item => Number(item.id));
    const sent = await onSendMessage(recipients);
    if (sent === false) return;
    setMentionUsers([]);
    setMentionQuery(null);
    setMentionCandidates([]);
  };

  const focusLoadRequestedRef = useRef(null);
  useEffect(() => {
    const targetId = Number(focusMessageId || 0);
    if (!targetId || !selectedChat?.id) return;
    if (messages.some(item => Number(item.id) === targetId)) {
      setSelectedMessageId(targetId);
      requestAnimationFrame(() => document.getElementById('message-' + targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      focusLoadRequestedRef.current = null;
      onFocusMessageHandled?.();
      return;
    }
    if (focusLoadRequestedRef.current !== targetId && onLoadMessageContext) {
      focusLoadRequestedRef.current = targetId;
      Promise.resolve(onLoadMessageContext(targetId)).catch(() => onFocusMessageHandled?.());
    }
  }, [focusMessageId, selectedChat?.id, messages, onFocusMessageHandled, onLoadMessageContext]);

  const readTracker = useRef(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  useEffect(() => {
    const tracker = createReadTracker({
      send: through => apiBridge('v1/notifications/chat-state', { method: 'POST', body: JSON.stringify({ chat_id: selectedChat.id, mark_read: true, last_read_message_id: through }) }),
      onRead: result => onReadRef.current?.(result),
    });
    readTracker.current = tracker;
    return () => tracker.dispose();
  }, [selectedChat?.id, apiBridge]);
  const markVisibleRead = () => {
    if (!active || deleteTarget || !selectedChat?.id || document.visibilityState === 'hidden' || searchActive || !shouldAutoScrollRef.current) return;
    readTracker.current?.mark(messages.filter(item => Number(item.chat_id) === Number(selectedChat.id)).reduce((max, item) => Math.max(max, Number(item.id) || 0), 0));
  };
  useEffect(() => {
    const frame = requestAnimationFrame(markVisibleRead);
    const timer = setInterval(markVisibleRead, 15000);
    document.addEventListener('visibilitychange', markVisibleRead);
    return () => { cancelAnimationFrame(frame); clearInterval(timer); document.removeEventListener('visibilitychange', markVisibleRead); };
  }, [selectedChat?.id, messages, searchActive, active, deleteTarget]);

  useEffect(() => {
    if (!searchActive || !selectedChat) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    setSearchStatus('Searching…');
    const timer = setTimeout(async () => {
      try {
        const result = await apiBridge(ApiRoute.MESSAGES, { method: 'GET', query: { chat_id: selectedChat.id, q: searchQuery.trim() }, signal: controller.signal });
        if (!cancelled) { setSearchResults(result.messages || []); setSearchStatus(`${result.messages?.length || 0} results (up to 100)`); }
      } catch (error) { if (!cancelled) { setSearchResults([]); setSearchStatus(error.message || 'Search failed.'); } }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [selectedChat?.id, searchQuery, searchActive, messages]);

  const selectedBulkMessages = visibleMessages.filter(message => selectedMessageIds.includes(Number(message.id)));
  const canDeleteMessageForEveryone = message => {
    const createdAt = parseMessageTimestamp(message?.created_at || message?.timestamp || message?.time);
    return Number(message?.sender_id) === Number(user?.id) && createdAt instanceof Date && !Number.isNaN(createdAt.getTime()) && createdAt.getTime() <= Date.now() && Date.now() - createdAt.getTime() <= 8 * 60 * 60 * 1000;
  };
  const canDeleteAllSelectedForEveryone = selectedBulkMessages.length > 0 && selectedBulkMessages.every(canDeleteMessageForEveryone);
  const clearBulkSelection = () => { setBulkSelectionMode(false); setSelectedMessageIds([]); setSelectedMessageId(null); };
  const toggleBulkMessage = messageId => setSelectedMessageIds(current => current.includes(Number(messageId)) ? current.filter(id => id !== Number(messageId)) : [...current, Number(messageId)]);
  const beginLongPressSelection = messageId => {
    if (bulkSelectionMode) return;
    selectionPressTimerRef.current = setTimeout(() => {
      suppressSelectionClickRef.current = true;
      setSelectedMessageId(null);
      setBulkSelectionMode(true);
      setSelectedMessageIds([Number(messageId)]);
    }, 450);
  };
  const cancelLongPressSelection = () => {
    if (selectionPressTimerRef.current) clearTimeout(selectionPressTimerRef.current);
    selectionPressTimerRef.current = null;
  };
  useEffect(() => () => cancelLongPressSelection(), []);
  const deleteSelectedMessages = async scope => {
    if (!selectedBulkMessages.length || deleting) return;
    if (scope === 'everyone' && !canDeleteAllSelectedForEveryone) {
      alert('Delete for everyone is available only when every selected message was sent by you within 8 hours. You can still delete all selected messages for yourself.');
      return;
    }
    const label = scope === 'everyone' ? 'for everyone' : 'only from your account';
    if (!window.confirm(`Delete ${selectedBulkMessages.length} selected message(s) ${label}?`)) return;
    setDeleting(true);
    try {
      for (const message of selectedBulkMessages) {
        await onDeleteMessage(message, scope);
        if (scope === 'self') setSearchResults(current => current.filter(item => Number(item.id) !== Number(message.id)));
        if (Number(replyTo?.id) === Number(message.id)) setReplyTo(null);
        if (Number(editing?.id) === Number(message.id)) onCancelContext();
      }
      clearBulkSelection();
    } catch (error) { alert(error.message || 'Unable to delete selected messages.'); }
    finally { setDeleting(false); }
  };

  const deleteMessage = async scope => {
    if (!deleteTarget || deleting) return;
    const createdAt = parseMessageTimestamp(deleteTarget.created_at || deleteTarget.timestamp || deleteTarget.time);
    const canDeleteForEveryone = Number(deleteTarget.sender_id) === Number(user?.id) && createdAt instanceof Date && !Number.isNaN(createdAt.getTime()) && createdAt.getTime() <= Date.now() && Date.now() - createdAt.getTime() <= 8 * 60 * 60 * 1000;
    if (scope === 'everyone' && !canDeleteForEveryone) { alert('Delete for everyone is available only within 8 hours. You can still delete this message for yourself.'); return; }
    if (scope === 'everyone' && !window.confirm('Delete this message for everyone? The recipient will see “Text has been deleted by sender.”')) return;
    setDeleting(true);
    try {
      await onDeleteMessage(deleteTarget, scope);
      setSearchResults(current => current.filter(item => Number(item.id) !== Number(deleteTarget.id)));
      if (Number(replyTo?.id) === Number(deleteTarget.id)) setReplyTo(null);
      if (Number(editing?.id) === Number(deleteTarget.id)) { onCancelContext(); }
      setDeleteTarget(null);
    } catch (error) { alert(error.message || 'Unable to delete message.'); }
    finally { setDeleting(false); }
  };

  useLayoutEffect(() => {
    const viewport = historyRef.current;
    const previousHeight = pendingOlderScrollHeightRef.current;
    if (!viewport || !previousHeight) return;
    pendingOlderScrollHeightRef.current = 0;
    requestAnimationFrame(() => {
      viewport.scrollTop += viewport.scrollHeight - previousHeight;
    });
  }, [messages.length]); 

  useEffect(() => {
    const viewport = historyRef.current;
    if (!viewport || searchActive || !shouldAutoScrollRef.current) return;
    requestAnimationFrame(() => { viewport.scrollTop = viewport.scrollHeight; });
  }, [selectedChat?.id, messages.length]);

  useEffect(() => { setGroupActionMessage(''); setGroupInviteUrl(''); setPollVoteState({}); }, [selectedChat?.id]);
  useEffect(() => { clearBulkSelection(); }, [selectedChat?.id]);

  const handleHistoryScroll = () => {
    const viewport = historyRef.current;
    if (!viewport) return;
    if (!searchActive && viewport.scrollTop < olderLoadThreshold) {
      const previousHeight = viewport.scrollHeight;
      const result = onLoadOlderMessages?.();
      if (result && typeof result.then === 'function') {
        result.then(started => {
          if (started) pendingOlderScrollHeightRef.current = previousHeight;
        }).catch(() => {});
      }
    }
    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 100;
    markVisibleRead();
  };

  const handleCastVote = async (pollId, optionId, sourceOptions) => {
    if (!apiBridge || !pollId || !optionId) return;
    try {
      const response = await apiBridge(ApiRoute.POLLS, { method: 'POST', query: { action: 'vote' }, body: JSON.stringify({ poll_id: Number(pollId), option_id: Number(optionId) }) });
      if (response?.options) setPollVoteState(prev => ({ ...prev, [pollId]: { options: response.options, sourceOptions } }));
    } catch (err) { alert(err.message || 'Failed to submit vote.'); }
  };

  const isGroup = selectedChat?.type === 'group' || selectedChat?.isGroup;
  const privateUserId = Number(selectedChat?.other_user_id || selectedChat?.user_id || selectedChat?.participant_id || selectedChat?.id);
  const chatAvatarUrl = selectedChat?.image_url || (isGroup && selectedChat?.id ? mediaUrl('group', selectedChat.id) : (!isGroup && selectedChat?.type !== 'public' && !selectedChat?.isPublic ? mediaUrl('user', privateUserId) : ''));
  const chatAvatarSrc = chatAvatarUrl
    ? `${chatAvatarUrl}${chatAvatarUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(String(selectedChat?.image_version || ''))}`
    : '';
  useEffect(() => { setChatAvatarFailed(false); }, [selectedChat?.id, selectedChat?.image_url, selectedChat?.image_version]);
  const isPublicChat = selectedChat?.type === 'public' || selectedChat?.isPublic;
  const isPollChat = selectedChat?.type === 'group';
  const canEditPoll = msg => {
    if (Number(msg?.sender_id) !== Number(user?.id) || msg?.type !== 'poll' || Number(msg?.edit_count || 0) >= 2) return false;
    const createdAt = parseMessageTimestamp(msg?.created_at || msg?.timestamp || msg?.time);
    return createdAt instanceof Date && !Number.isNaN(createdAt.getTime()) && (Date.now() - createdAt.getTime()) >= 0 && (Date.now() - createdAt.getTime()) <= 3 * 60 * 60 * 1000;
  };
  const isGroupOwner = isGroup && Number(selectedChat?.owner_id) === Number(user?.id);

  const prepareGroupInvite = async () => {
    if (!onGroupInvite || preparingInvite) return;
    setPreparingInvite(true);
    setGroupActionMessage('');
    try {
      const response = await onGroupInvite(selectedChat);
      if (!response?.invite_url) throw new Error('The server did not return an invitation link.');
      setGroupInviteUrl(response.invite_url);
      setGroupActionMessage('Invitation ready. Share it or copy the link below.');
    } catch (error) {
      setGroupActionMessage(error.message || 'Unable to generate group link');
    } finally {
      setPreparingInvite(false);
    }
  };

  const shareInvite = async () => {
    try {
      const result = await shareOrCopyLink({
        title: `Join ${selectedChat.name} on CloudComAI`,
        text: `You are invited to join ${selectedChat.name} on CloudComAI.`,
        url: groupInviteUrl,
      });
      if (result !== 'cancelled') setGroupActionMessage(result === 'shared' ? 'Invitation shared.' : 'Invitation link copied.');
    } catch (error) { setGroupActionMessage(error.message || 'Unable to share invitation.'); }
  };

  const copyInvite = async () => {
    try { await copyText(groupInviteUrl); setGroupActionMessage('Invitation link copied.'); }
    catch (error) { setGroupActionMessage(error.message || 'Unable to copy invitation.'); }
  };

  return (
    <main className="chat-interaction-canvas">
      <header className="canvas-header-nav">
        {selectedChat ? (
          <div className="active-interlocutor-card">
            <button type="button" className="avatar-frame small private-header-avatar-button" aria-label="View profile picture" onClick={() => !isGroup && selectedChat?.type !== 'public' && !selectedChat?.isPublic && setProfileImageOpen(true)} disabled={isGroup || selectedChat?.type === 'public' || selectedChat?.isPublic}>
              {chatAvatarSrc && !chatAvatarFailed ? <img src={chatAvatarSrc} alt={selectedChat.name || 'Profile'} onError={() => setChatAvatarFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : <div className="avatar-placeholder">{selectedChat.name ? selectedChat.name.trim().charAt(0).toUpperCase() : isGroup ? 'G' : '?'}</div>}
            </button>
            <div className="interlocutor-details"><button type="button" className="profile-heading-button" onClick={() => !isGroup && setProfileUserId(Number(selectedChat.other_user_id || selectedChat.user_id || selectedChat.id))}><h4>{selectedChat.name}</h4></button><p className="presence-subtext">{isGroup ? 'Group' : isPublicChat ? 'Live' : selectedChat.online ? 'Online' : 'Offline'}</p></div>
          </div>
        ) : <div className="active-interlocutor-card"><h4>Select a conversation to begin</h4></div>}

        <div className="canvas-action-utilities">
          {selectedChat?.type === 'private' && !isGroup && !isPublicChat && <>
            <button type="button" className="action-utility-btn" style={{ opacity: 0.58 }} aria-label="Voice calling coming soon" title="Voice calling is coming soon" onClick={() => window.alert('Voice calling is coming soon.')}><Phone size={18} /><span>Voice</span></button>
            <button type="button" className="action-utility-btn" style={{ opacity: 0.58 }} aria-label="Video calling coming soon" title="Video calling is coming soon" onClick={() => window.alert('Video calling is coming soon.')}><Video size={18} /><span>Video</span></button>
          </>}
          {isPollChat && <button className="action-utility-btn" onClick={() => setModal('poll')}><BarChart3 size={18}/><span>New Poll</span></button>}
          {/* Location sharing is temporarily hidden until its functionality is completed. */}

          {isGroup ? <>
            <button className="action-utility-btn" style={{ color: '#10b981' }} onClick={() => setModal('add_member')}><Plus size={16}/><span>Add Member</span></button>
            <button className="action-utility-btn" onClick={() => setModal('manage_members')}><Users size={16}/><span>Manage</span></button>
            {isGroupOwner && <>
              <button className="action-utility-btn" onClick={() => setModal('edit_group')}><Edit3 size={16}/><span>Edit Group</span></button>
              <button className="action-utility-btn" onClick={prepareGroupInvite} disabled={preparingInvite}><Link2 size={16}/><span>{preparingInvite ? 'Preparing...' : 'Invite People'}</span></button>
              <button className="action-utility-btn text-red" style={{ color: '#ef4444' }} onClick={() => onDeleteGroup(selectedChat)}><Trash2 size={18}/><span>Delete Group</span></button>
            </>}
          </> : isPublicChat ? <>
            <button className="action-utility-btn" onClick={() => setModal('manage_public_chat')} aria-label="Manage public chat"><Users size={18}/><span>Manage</span></button>
          </> : <>
            <button className="action-utility-btn" onClick={() => setModal('group')}><Users size={18}/><span>New Group</span></button>
            {selectedChat && <button className="action-utility-btn" style={{ color: '#ef4444' }} onClick={() => onDeleteChat(selectedChat)}><Trash2 size={18}/><span>Delete Chat</span></button>}
          </>}

          {selectedChat && <button type="button" className="action-utility-btn" onClick={() => setBackgroundPickerOpen(value => !value)} aria-expanded={backgroundPickerOpen}><Palette size={17}/><span>Background</span></button>}
          {selectedChat && <button className="action-utility-btn" onClick={async () => { const next = !chatMuted; try { await apiBridge('v1/notifications/chat-state', { method: 'POST', body: JSON.stringify({ chat_id: selectedChat.id, muted: next }) }); setChatMuted(next); } catch (error) { alert(error.message || 'Unable to update mute setting.'); } }}><span>{chatMuted ? '🔕 Unmute' : '🔔 Mute'}</span></button>}
          <div className="vertical-divider" /><button className="icon-utility-only" disabled={!selectedChat} aria-label="Search messages" title="Search messages" onClick={() => setSearchOpen(value => !value)}><Search size={18}/></button>
        </div>
      </header>
      {backgroundPickerOpen && selectedChat && <div className="chat-search-bar chat-background-picker" role="region" aria-label="Chat background choices">
        <strong>Chat background</strong>
        {[['#F7FAFC','Cloud'],['#FFF1F2','Blush'],['#F3EEFF','Lavender'],['#E6FFFB','Mint'],['#0B1220','Midnight']].map(([color,label]) => <button type="button" key={label} onClick={() => saveChatBackground({type:'solid',color})} aria-label={label + ' background'} style={{width:30,height:30,minWidth:30,padding:0,borderRadius:8,border:'2px solid var(--border-color)',background:color}} />)}
        {[['#080B25','#25106A','#1649A8'],['#052C3B','#087C83','#3B2A91'],['#45204F','#B54D62','#F4A261']].map((colors,index) => <button type="button" key={index} onClick={() => saveChatBackground({type:'gradient',colors})} aria-label={'Gradient background ' + (index+1)} style={{width:42,height:30,minWidth:42,padding:0,borderRadius:8,border:'2px solid var(--border-color)',background:'linear-gradient(135deg,'+colors.join(',')+')'}} />)}
        <label className="action-utility-btn" style={{cursor:'pointer'}}>Photo<input type="file" accept="image/*" aria-label="Choose chat background photo" hidden onChange={event => { const file=event.target.files?.[0]; if(!file)return; if(file.size>2*1024*1024){alert('Choose an image smaller than 2 MB.');event.target.value='';return;} const reader=new FileReader(); reader.onload=()=>saveChatBackground({type:'image',dataUrl:String(reader.result||'')}); reader.onerror=()=>alert('Unable to read this image.'); reader.readAsDataURL(file); }} /></label>
        <button type="button" onClick={() => saveChatBackground(null)}>Reset</button>
      </div>}

      {searchOpen && <div className="chat-search-bar"><Search size={18} /><input autoFocus aria-label="Search this conversation" placeholder="Search messages and filenames…" maxLength={120} value={searchQuery} onChange={event => setSearchQuery(event.target.value)} /><span role="status">{searchActive ? searchStatus : 'Search this conversation'}</span><button aria-label="Close search" onClick={() => { setSearchOpen(false); setSearchQuery(''); }}><X size={18} /></button></div>}

      {(groupActionMessage || groupInviteUrl) && <div className="group-invite-bar">
        {groupActionMessage && <span>{groupActionMessage}</span>}
        {groupInviteUrl && <>
          <input value={groupInviteUrl} readOnly aria-label="Group invitation link" />
          <button type="button" onClick={shareInvite}><Share2 size={15} /> Share</button>
          <button type="button" onClick={copyInvite}><Copy size={15} /> Copy</button>
        </>}
      </div>}

      <div className="message-history-viewport" ref={historyRef} onScroll={handleHistoryScroll} style={chatBackgroundStyle}>
        {bulkSelectionMode && <div className="message-bulk-toolbar" role="region" aria-label="Selected messages actions">
          <span>{selectedMessageIds.length} selected</span>
          <button type="button" disabled={deleting || !selectedMessageIds.length} onClick={() => deleteSelectedMessages('self')}>Delete for me</button>
          {canDeleteAllSelectedForEveryone && <button type="button" disabled={deleting} onClick={() => deleteSelectedMessages('everyone')}>Delete for everyone</button>}
          {selectedBulkMessages.length === 1 && selectedBulkMessages[0]?.type === 'text' && <button type="button" onClick={async () => { try { await copyText(String(selectedBulkMessages[0].body || '')); clearBulkSelection(); } catch (error) { alert(error.message || 'Unable to copy message.'); } }}>Copy</button>}
          <button type="button" disabled={deleting} onClick={clearBulkSelection}>Cancel</button>
        </div>}
        {selectedChat?.blocked && <div className="chat-status-note">Messaging is unavailable for this blocked contact. Manage your blocked contacts in Privacy &amp; Account.</div>}

        {visibleMessages.map(msg => {
          const isMine = msg.sender_id == user?.id || msg.user_id == user?.id || msg.mine === true;
          const isPoll = msg.type === 'poll';
          const attachmentItems = Array.isArray(msg.attachments) && msg.attachments.length ? msg.attachments : (msg.attachment ? [msg.attachment] : []);
          const isAttachment = attachmentItems.length > 0;
          const location = msg.type === 'location' ? parseSharedLocation(msg.body) : null;
          const messageContent = msg.body || msg.text || ''; const senderColor = fontColorOptions.find(option => option.key === msg.sender_font_color) || fontColorOptions[0]; const renderedMessageContent = String(messageContent).split(/(@[a-zA-Z0-9_.-]+)/g).map((part, index) => /^@[a-zA-Z0-9_.-]+$/.test(part) ? <span key={index} className="message-mention-token">{part}</span> : part);
          const poll = msg.poll;
          const visibleOptions = resolvePollOptions(poll?.options, pollVoteState[msg.poll_id || poll?.id]);
          const messageTime = formatMessageTime(msg.created_at || msg.timestamp || msg.time);
          const senderLabel = isGroup ? (isMine ? 'You' : (msg.sender_name || 'Member')) : null;
          const attachmentIsImage = isAttachment && attachmentItems.every(item => String(item.mime_type || '').startsWith('image/'));

          const selected = bulkSelectionMode ? selectedMessageIds.includes(Number(msg.id)) : Number(selectedMessageId) === Number(msg.id);
          return <div id={`message-${msg.id}`} key={msg.id} className={`message-bubble-wrapper ${isMine ? 'outgoing-align' : 'incoming-align'} ${selected ? 'message-selected' : ''}`}
            onPointerDown={event => { if (!event.target.closest('button, a, input, textarea, [role="button"]')) beginLongPressSelection(msg.id); }}
            onPointerUp={cancelLongPressSelection}
            onPointerCancel={cancelLongPressSelection}
            onPointerLeave={cancelLongPressSelection}
            onContextMenu={event => { event.preventDefault(); cancelLongPressSelection(); if (!bulkSelectionMode) { setSelectedMessageId(null); setBulkSelectionMode(true); setSelectedMessageIds([Number(msg.id)]); } }}
            onClick={() => {
              if (suppressSelectionClickRef.current) { suppressSelectionClickRef.current = false; return; }
              if (bulkSelectionMode) toggleBulkMessage(msg.id);
              else setSelectedMessageId(current => Number(current) === Number(msg.id) ? null : msg.id);
            }}>
            {bulkSelectionMode && <label className="message-selection-checkbox" onClick={event => event.stopPropagation()}><input type="checkbox" aria-label={selected ? 'Deselect message' : 'Select message'} checked={selected} onChange={() => toggleBulkMessage(msg.id)} /></label>}
            {isPoll ? <div className="poll-bubble-card" style={pollCardStyle}>
              {senderLabel && <div style={senderNameStyle}>{senderLabel}</div>}
              <div style={pollHeaderStyle}><span style={{ fontSize: '18px' }}>📊</span><h4 style={pollTitleStyle}>{poll?.question || 'Poll'}</h4></div>
              <div style={pollOptionsStyle}>{visibleOptions.map(option => <button key={option.id} type="button" disabled={Boolean(poll?.expires_at && parseMessageTimestamp(poll.expires_at) <= new Date())} onClick={() => handleCastVote(msg.poll_id || poll?.id, option.id, poll?.options)} style={pollOptionStyle}><div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}><span>{option.text}</span><strong>{option.votes || 0}</strong></div>{option.selected && <div style={{ marginTop: '4px', fontSize: '10px', color: 'var(--primary-color)' }}>Your vote</div>}</button>)}</div>
              <div className="bubble-meta-footer" style={pollFooterStyle}><span>{poll?.expires_at ? `Expires ${parseMessageTimestamp(poll.expires_at).toLocaleString()}` : 'Poll'}</span><span>{messageTime}</span></div>
              <button onClick={() => onToggleSaved(msg).catch(e => alert(e.message))}>{msg.saved ? 'Unsave' : 'Save'}</button>{canEditPoll(msg) && <button onClick={() => onEditPoll?.(msg)} title="Edit poll" aria-label="Edit poll"><Edit3 size={14} /> Edit</button>}<button className="message-delete-btn" onClick={() => setDeleteTarget(msg)} aria-label="Delete message"><Trash2 size={14} /> Delete</button><button onClick={() => { setBulkSelectionMode(true); setSelectedMessageIds([Number(msg.id)]); }} title="Select multiple messages" aria-label="Select multiple messages">Select</button>
            </div> : <div className={`message-data-bubble ${isMine ? 'primary-accent' : 'neutral-fallback'}`}>
              {senderLabel && <div style={senderNameStyle}>{senderLabel}</div>}
              {msg.reply_to_message_id && msg.reply_to_text && <div style={replyPreviewStyle}>
                <div style={replySenderStyle}><Reply size={11} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{msg.reply_to_sender_name || 'Member'}</div>
                <div>{msg.reply_to_text}</div>
              </div>}
              {msg.reply_to_text && !msg.reply_to_message_id && <div style={replyPreviewStyle}>
                <div style={replySenderStyle}><Reply size={11} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{msg.reply_to_sender_name || 'Member'}</div>
                <div>{msg.reply_to_text}</div>
              </div>}
              {isAttachment ? <div style={attachmentMessageStyle}>
                {attachmentItems.map((attachment, index) => <div key={attachment.id || index} style={attachmentMessageStyle}>
                  <div style={attachmentActionRowStyle}>
                    <AttachmentActions attachment={attachment} message={msg} user={user} apiBridge={apiBridge} onForward={() => setForwardTarget(msg)} />
                  </div>
                  <AttachmentPreview attachment={attachment} messageType={msg.type} autoDownload={mediaAutoDownload} />
                  <div style={attachmentMetaStyle}>
                    {!String(attachment.mime_type || '').startsWith('image/') && <span style={attachmentIconStyle}>📎</span>}
                    <div style={{ minWidth: 0 }}>
                      <div style={attachmentNameStyle}>{attachment.name}</div>
                      <div style={attachmentDetailsStyle}>
                        {Math.ceil(Number(attachment.file_size || 0) / 1024)} KB · {attachment.download_policy === 'VIEW_ONLY' ? 'View only' : attachment.download_policy === 'ALLOW' ? 'Download allowed' : 'Approval required'}
                      </div>
                    </div>
                  </div>
                </div>)}
              </div> : location ? <a className="shared-location-card" href={location.url} target="_blank" rel="noopener noreferrer"><strong>📍 {location.label}</strong><span>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</span><span>Open in maps ↗</span></a> : <p className="bubble-text-content" style={{ color: senderColor.key === 'default' ? undefined : (isDarkTheme || isMine ? senderColor.dark : senderColor.light) }}>{msg.type === 'location' ? 'Location unavailable' : renderedMessageContent}</p>}
              <div className="bubble-meta-footer"><span className="bubble-time">{messageTime}</span>{msg.edited && <span className="edited-flag">· Edited</span>}</div>
              {selected && <div className="bubble-action-triggers selected-actions" onClick={event => event.stopPropagation()}><button onClick={() => onToggleSaved(msg).catch(e => alert(e.message))}>{msg.saved ? 'Unsave' : 'Save'}</button><button onClick={() => { onBeginReply(msg); setSelectedMessageId(null); }} title="Reply" aria-label="Reply"><Reply size={12} /> Reply</button><button onClick={() => { setForwardTarget(msg); setSelectedMessageId(null); }} title="Forward" aria-label="Forward message">Forward</button>{isMine && <button onClick={() => { setReadStatusTarget(msg); setSelectedMessageId(null); }} title="Message info" aria-label="Message info">Info</button>}{isMine && msg.type === 'text' && Number(msg.edit_count || 0) < 2 && (() => { const createdAt = Date.parse(msg.created_at || msg.timestamp || msg.time || ''); return Number.isFinite(createdAt) && createdAt <= Date.now() && (Date.now() - createdAt) <= 3 * 60 * 60 * 1000; })() && <button onClick={() => { onBeginEdit(msg); setSelectedMessageId(null); }} title="Edit" aria-label="Edit message"><Edit3 size={12} /> Edit</button>}<button onClick={() => { setDeleteTarget(msg); setSelectedMessageId(null); }} title="Delete" aria-label="Delete message"><Trash2 size={12} /> Delete</button>{msg.type === 'text' && <button onClick={async () => { try { await copyText(String(msg.body || '')); setSelectedMessageId(null); } catch (error) { alert(error.message || 'Unable to copy message.'); } }} title="Copy text message" aria-label="Copy text message"><Copy size={12} /> Copy</button>}<button onClick={() => { setBulkSelectionMode(true); setSelectedMessageIds([Number(msg.id)]); setSelectedMessageId(null); }} title="Select multiple messages" aria-label="Select multiple messages">Select</button></div>}
            </div>}
          </div>;
        })}
      </div>

      {localMessageError && <p role="alert" className="privacy-error">{localMessageError}</p>}
      {pendingMessages.length > 0 && <div className="pending-message-list" aria-label="Pending messages">{pendingMessages.map(item => <div key={item.id} className="pending-message">
        <p>{item.payload.body}</p><small>{item.status === 'sending' ? 'Sending…' : item.status === 'failed' ? item.error : 'Queued · sends when connected'}</small>
        {item.status !== 'sending' && <div><button onClick={() => onRetryPending(item.id).catch(e => alert(e.message))}>Retry</button><button onClick={() => onDiscardPending(item.id).catch(e => alert(e.message))}>Discard</button></div>}
      </div>)}</div>}
      <div className="canvas-bottom-action-tray">
        <div className="shortcut-action-grid">
          {/* Status, Stories, and Live Location shortcuts are temporarily hidden until their functionality is completed. */}
          {isPollChat && <button className="shortcut-action-card yellow-theme" onClick={() => setModal('poll')}><div className="shortcut-icon-circle"><BarChart3 size={18}/></div><div className="shortcut-meta"><h5>Polls</h5><p>Create polls</p></div></button>}
        </div>

        {replyTo || editing ? <div className="context-bar"><div>{editing ? 'Editing Message' : 'Replying to'}: <strong>{(editing || replyTo).body || (editing || replyTo).text}</strong>{editing && mentionChatEnabled && mentionRecipientsLoading ? <small> Loading current mentions…</small> : null}{editing && mentionChatEnabled && mentionRecipientsLoadFailed ? <small> Existing mention recipients could not be loaded; saving preserves them.</small> : null}</div><button onClick={() => { onCancelContext(); }}><X size={16}/></button></div> : null}
        {emojiOpen && <EmojiPicker onSelect={emoji => onComposerChange(value => `${value}${emoji}`)} onDelete={() => onComposerChange(value => Array.from(String(value || '')).slice(0, -1).join(''))} onClose={() => setEmojiOpen(false)} />}
        {mentionChatEnabled && mentionQuery !== null && (mentionLoading || mentionCandidates.length > 0) && <div className="mention-suggestions" role="listbox" aria-label="Mention a chat member">
          {mentionLoading && <div className="mention-suggestion-empty">Searching members…</div>}
          {!mentionLoading && mentionCandidates.map(candidate => <button type="button" role="option" key={candidate.id} className="mention-suggestion" onClick={() => chooseMention(candidate)}><strong>@{candidate.username || candidate.id}</strong><span>{candidate.name || 'Chat member'}</span></button>)}
          {!mentionLoading && !mentionCandidates.length && <div className="mention-suggestion-empty">No eligible members found.</div>}
        </div>}
        <div className="message-input-composer-bar">
          <button type="button" className="emoji-toggle-btn" onClick={() => setEmojiOpen(value => !value)} aria-label="Choose emoji">☺</button>
          {selectedChat?.type === 'private' && <div className="chat-font-color-control" style={{ position: 'relative' }}>
            <button type="button" className="emoji-toggle-btn" onClick={() => setFontColorOpen(value => !value)} aria-label="Choose message font color" title={`Message color: ${selectedFontColor.label}`}><Palette size={17} /></button>
            {fontColorOpen && <div className="chat-font-color-menu" role="dialog" aria-label="Choose message font color" style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, zIndex: 30, width: 220, padding: 12, borderRadius: 12, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', boxShadow: '0 8px 28px rgba(0,0,0,.18)' }}><strong style={{ display: 'block', fontSize: 12, marginBottom: 9 }}>Message font color</strong><div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>{fontColorOptions.map(option => <button key={option.key} type="button" disabled={fontColorSaving} title={option.label} aria-label={option.label} onClick={async () => { setFontColorSaving(true); try { await onFontColorChange?.(option.key); setFontColorOpen(false); } catch (error) { alert(error.message || 'Unable to save message color.'); } finally { setFontColorSaving(false); } }} style={{ width: 34, height: 34, borderRadius: '50%', border: fontColor === option.key ? '3px solid var(--primary-color)' : '1px solid var(--border-color)', background: option.key === 'default' ? 'var(--bg-directory)' : (isDarkTheme ? option.dark : option.light), color: option.key === 'default' ? 'var(--text-main)' : '#fff', cursor: 'pointer' }}><span aria-hidden="true">{fontColor === option.key ? '✓' : ''}</span></button>)}</div><small style={{ display: 'block', color: 'var(--text-muted)', marginTop: 8 }}>Your choice applies to all chats.</small></div>}
          </div>}
          <AttachmentControls selectedChat={selectedChat} apiBridge={apiBridge} onUploaded={onAttachmentUploaded} onVoice={() => attachmentActionsRef.current.onVoice?.()} onRecordVideo={() => attachmentActionsRef.current.onRecordVideo?.()} onLocation={() => attachmentActionsRef.current.onLocation?.()} /><MediaMessageControls key={selectedChat?.id} selectedChat={selectedChat} apiBridge={apiBridge} onUploaded={onAttachmentUploaded} onActionsReady={actions => { attachmentActionsRef.current = actions; }} />
          <input type="text" aria-label="Message" placeholder={selectedChat ? 'Type a message...' : 'Select a conversation to start messaging'} value={composer} onChange={e => handleComposerInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && !e.repeat && !selectedChat?.blocked && submitWithMentions()} disabled={sending || !selectedChat || selectedChat.blocked || !publicRoomJoined} className="composer-text-input" style={{ color: fontColor === 'default' ? undefined : (isDarkTheme ? selectedFontColor.dark : selectedFontColor.light) }} />
          <button className="voice-mic-submit-btn" onClick={submitWithMentions} disabled={sending || !selectedChat || selectedChat.blocked || !publicRoomJoined || (Boolean(editing && mentionChatEnabled && mentionRecipientsLoading))} aria-label="Send message"><Send size={18} /></button>
        </div>
      </div>
      {forwardTarget && <ForwardMessageDialog message={forwardTarget} onClose={() => setForwardTarget(null)} />}
      {readStatusTarget && <MessageReadStatusDialog message={readStatusTarget} onClose={() => setReadStatusTarget(null)} />}
      {profileUserId && <UserProfileDialog userId={profileUserId} currentUserId={user?.id} onClose={() => setProfileUserId(null)} />}
      {profileImageOpen && selectedChat && <ProfileImageDialog imageUrl={chatAvatarSrc || mediaUrl('user', privateUserId)} name={selectedChat.name || 'User'} onClose={() => setProfileImageOpen(false)} />}
      {deleteTarget && <div className="modal-overlay"><div className="modal-content-card message-delete-dialog" role="dialog" aria-modal="true" aria-label="Delete message"><h3>Delete message?</h3><p>Delete for me removes it only from your account. {Number(deleteTarget.sender_id) === Number(user?.id) ? 'Delete for everyone is available only within 8 hours of sending.' : 'You can delete this message only for yourself.'}</p><button disabled={deleting} onClick={() => deleteMessage('self')}>Delete for me</button>{Number(deleteTarget.sender_id) === Number(user?.id) && (() => { const createdAt = parseMessageTimestamp(deleteTarget.created_at || deleteTarget.timestamp || deleteTarget.time); const eligible = createdAt instanceof Date && !Number.isNaN(createdAt.getTime()) && createdAt.getTime() <= Date.now() && Date.now() - createdAt.getTime() <= 8 * 60 * 60 * 1000; return eligible ? <button className="danger" disabled={deleting} onClick={() => deleteMessage('everyone')}>Delete for everyone</button> : <p role="note">The 8-hour window has expired. Delete for me is still available.</p>; })()}<button disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</button></div></div>}
    </main>
  );
}
