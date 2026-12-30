import React, { useEffect, useMemo, useState } from 'react';
import { APP_BRAND } from '../utils/brand';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const SECTIONS = [
  { id: 'chats', title: 'Private & Group Chats', intro: 'Messaging, message actions and conversation rules.', guides: [
    { title: 'Delete messages', body: 'Delete for Me hides the selected message from your own chat view. Delete for Everyone is available only to the sender. The current main-branch backend does not yet enforce an 8-hour Delete for Everyone window; do not treat that proposed rule as active until it is implemented and released.' },
    { title: 'Message timestamps and expiry', body: 'Messages retain their original server-created timestamp. Automatic message expiry follows the retention policy configured for that conversation. Expired messages and their associated attachment records are removed by the cleanup process.' },
    { title: 'Copy and forwarding', body: 'Forwarding is a separate message action. The planned single-message, text-only Copy behaviour is not yet confirmed as released; do not assume images, files or other message types can be copied as text.' },
    { title: 'Membership and roles', body: 'You must be an active member of a private or group conversation to use its messaging features. Group actions depend on your role and the permissions granted by the owner or administrators.' },
  ]},
  { id: 'uploads', title: 'Attachments & Uploads', intro: 'File types, size limits and upload behaviour in private and group chats.', guides: [
    { title: 'Chat attachment limits', body: 'Select up to 10 attachments per message. The combined batch must not exceed 60 MiB (60 × 1024 × 1024 bytes). A single file may use the full 60 MiB allowance, provided the combined batch remains within the same limit.' },
    { title: 'Supported file types', body: 'Images: JPEG, PNG, WebP and GIF. Videos: MP4, MOV, WebM and 3GP. Documents: PDF, TXT, CSV, DOC, DOCX, XLS, XLSX, PPT and PPTX. Unsupported or invalid files are rejected.' },
    { title: 'Upload time and timeouts', body: 'Upload duration depends on file size, connection quality, server response and storage performance; no fixed completion time is guaranteed. Mobile upload requests have a 10-minute client timeout. The PHP upload execution and input limits are configured for 300 seconds (5 minutes). These are timeout ceilings, not expected upload durations.' },
    { title: 'Progress, cancellation and compression', body: 'Mobile supports upload progress callbacks and cancellation. The reviewed Web attachment composer shows a sending state but does not provide a guaranteed percentage indicator. JPEG/PNG images are optimized where supported; existing gallery videos are not automatically re-encoded. Resumable/chunked uploads and background upload queues are not currently part of the documented flow.' },
  ]},
  { id: 'voice-video', title: 'Voice & Video', intro: 'Recording and media guidance for chat attachments.', guides: [
    { title: 'Voice messages', body: 'Use the in-app voice recording control and review the recording before sending. A single cross-platform maximum recording duration was not verified in the current source review, so no universal duration is displayed here.' },
    { title: 'Chat videos', body: 'Chat videos are subject to the 60 MiB per-message combined attachment limit and supported video formats. A separate universal chat-video duration limit was not verified in the reviewed chat attachment policy.' },
  ]},
  { id: 'moments', title: 'Moments', intro: 'Temporary photo, video and text updates with audience controls.', guides: [
    { title: 'Media and text limits', body: 'Photos: up to 12 MB each. Videos: up to 50 MB and 90 seconds. Text Moments: up to 500 characters. Media captions: up to 500 characters.' },
    { title: 'Expiry', body: 'Every Moment expires automatically 36 hours after publishing. You can also delete your own Moment before it expires.' },
    { title: 'Audience and privacy', body: 'Moments can be shared with saved contacts or selected groups, subject to the available audience settings. You can hide your Moments from up to 500 eligible saved contacts. Public Moments are not exposed by the current access rules.' },
    { title: 'Replies and views', body: 'Eligible viewers can view Moments and send replies. View counts are recorded for other viewers; viewing your own Moment does not add a view.' },
  ]},
  { id: 'creator', title: 'Creator Clicks', intro: 'Creator channels, broadcasts, discovery and creator controls.', guides: [
    { title: 'Broadcast text and media', body: 'Post text is limited to 300 characters. Image posts allow up to 5 images, each up to 10 MB. Video posts allow up to 3 videos, each up to 60 seconds and 100 MB. Mixed posts allow up to 5 images and 3 videos (8 media items total), subject to the same individual limits.' },
    { title: 'Feed visibility and retention', body: 'A broadcast is visible in the feed for 24 hours and is retained for up to 90 days before automatic cleanup. Feed visibility and post retention are separate periods.' },
    { title: 'Profile images', body: 'Creator Clicks profile and channel images are limited to 5 MB each.' },
    { title: 'Channel deletion and recovery', body: `Deleting a channel hides it immediately. The channel can be restored within 30 days. After the recovery period, the channel content and followers are permanently removed. Your ${APP_BRAND.name} account, chats, contacts and Moments remain.` },
    { title: 'Live streaming', body: 'Creator Clicks Live Streaming is marked Coming Soon and is not currently available.' },
  ]},
  { id: 'public', title: 'Public Chat Rooms', intro: 'Joining, posting and community safety rules.', guides: [
    { title: 'Joining and posting', body: 'You must join a Public Chat Room and remain an active member to send messages. Leaving a room removes your ability to post there until you join again.' },
    { title: 'Links and contact details', body: 'Website links, domain addresses and email addresses are not allowed in Public Chat messages. The server checks message text, including common disguised link and email formats.' },
    { title: 'Room controls', body: 'Room management actions depend on your membership and assigned permissions. Use the room controls to view available join, leave, favorite and management actions.' },
  ]},
  { id: 'groups', title: 'Group Management', intro: 'Membership, roles and shared-file permissions.', guides: [
    { title: 'Roles and permissions', body: 'Group owners and administrators have additional management permissions. Members can use only the actions allowed by their current role.' },
    { title: 'Attachment access', body: 'Group attachment access may be set to Allow, Approval Required or View Only. Download and forwarding permissions can differ by attachment and member.' },
    { title: 'Membership changes', body: 'You must be an active group member to access member-only group features. If an action is unavailable, check your role or contact a group owner or administrator.' },
  ]},
  { id: 'polls', title: 'Polls', intro: 'Group poll expiry, editing and voting.', guides: [
    { title: 'Poll expiry', body: 'The default poll expiry is 30 days when no custom expiry is supplied. Voting closes when the poll expires.' },
    { title: 'Editing a group poll', body: 'The poll creator can edit an eligible group poll within 3 hours of creation, up to 2 times. A poll that has expired or reached the edit limit cannot be edited.' },
  ]},
  { id: 'privacy', title: 'Privacy & Security', intro: 'Account, visibility and safety controls.', guides: [
    { title: 'Blocking and visibility', body: 'Blocking and privacy settings can limit interactions and visibility between accounts. Some content, including Moments, is available only to eligible audiences.' },
    { title: 'Screenshot alerts', body: 'Screenshot alert functionality is available in supported chat flows when enabled. Device and operating-system behaviour can affect screenshot detection; it should not be treated as a guarantee that copying or capturing content is impossible.' },
    { title: 'Devices and sessions', body: 'Review active devices and sessions in account settings. Sign out sessions you no longer recognize or use.' },
  ]},
  { id: 'notifications', title: 'Notifications & Online Status', intro: 'Presence, read status and notification settings.', guides: [
    { title: 'Online presence', body: 'The application sends presence heartbeats while active. The current Mobile implementation uses a 30-second heartbeat interval, so presence indicators may not change at the exact instant a device disconnects.' },
    { title: 'Read receipts and notifications', body: 'Read status and notification delivery depend on conversation state, device permissions and your notification preferences. Muting notifications does not remove messages from the conversation.' },
  ]},
];

export function publishSmartGuidance(detail) {
  if (!detail || typeof detail !== 'object') return;
  listeners.forEach(listener => listener(detail));
}
const listeners = new Set();
export function subscribeSmartGuidance(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export default function SmartGuidanceCenter({ theme, visible = true, onClose, embedded = false }) {
  const [notice, setNotice] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState('chats');
  const colors = theme?.colors || { background: '#ffffff', border: '#e2e8f0', text: '#172033', secondary: '#64748b', accent: '#3157d5' };
  useEffect(() => subscribeSmartGuidance(setNotice), []);
  useEffect(() => {
    if (!notice?.expiresAt) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [notice?.expiresAt]);
  const remaining = useMemo(() => {
    if (!notice?.expiresAt) return '';
    const milliseconds = Math.max(0, new Date(notice.expiresAt).getTime() - now);
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return 'Restriction period has ended. Try again if the feature is still unavailable.';
    const total = Math.ceil(milliseconds / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours ? `Available in ${hours}h ${minutes}m` : minutes ? `Available in ${minutes}m ${seconds}s` : `Available in ${seconds}s`;
  }, [notice?.expiresAt, now]);
  return (
    <>
      {embedded ? (
        <View style={[styles.card, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Text style={[styles.heading, { color: colors.text }]}>Help & Restrictions</Text>
          <Text style={[styles.sub, { color: colors.secondary }]}>Feature limits, permissions, expiry rules and troubleshooting guidance.</Text>
          {SECTIONS.map(section => (
            <View key={section.id} style={[styles.section, { borderTopColor: colors.border }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === section.id }} onPress={() => setExpanded(current => current === section.id ? '' : section.id)} style={styles.sectionHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
                  <Text style={[styles.sub, { color: colors.secondary }]}>{section.intro}</Text>
                </View>
                <Text style={[styles.chevron, { color: colors.secondary }]}>{expanded === section.id ? '−' : '+'}</Text>
              </Pressable>
              {expanded === section.id ? section.guides.map((guide, index) => (
                <View key={guide.title} style={[styles.guide, index === 0 ? null : { borderTopColor: colors.border }]}>
                  <Text style={[styles.title, { color: colors.text }]}>{guide.title}</Text>
                  <Text style={[styles.body, { color: colors.secondary }]}>{guide.body}</Text>
                </View>
              )) : null}
            </View>
          ))}
        </View>
      ) : null}
      <Modal visible={Boolean(visible && notice)} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={styles.backdrop}><View style={styles.dialog}>
          <Text style={styles.heading}>{APP_BRAND.name} guidance</Text>
          <Text style={styles.title}>{notice?.title || 'This action is unavailable'}</Text>
          <Text style={styles.body}>{notice?.reason || 'This action is currently restricted by the feature rules.'}</Text>
          {remaining ? <Text style={styles.timer}>◷  {remaining}</Text> : null}
          {notice?.action ? <Text style={styles.body}>What you can do: {notice.action}</Text> : null}
          <Pressable style={styles.button} onPress={() => { setNotice(null); onClose?.(); }}><Text style={styles.buttonText}>Got it</Text></Pressable>
        </View></View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 12 },
  heading: { fontSize: 17, fontWeight: '800', marginBottom: 6 },
  sub: { fontSize: 12, lineHeight: 18 },
  section: { borderTopWidth: 1, paddingTop: 10, marginTop: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
  chevron: { fontSize: 22, fontWeight: '500', paddingHorizontal: 4 },
  guide: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 9, marginTop: 9, gap: 4 },
  title: { fontSize: 13, fontWeight: '800' },
  body: { fontSize: 12, lineHeight: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,.58)', justifyContent: 'center', padding: 20 },
  dialog: { backgroundColor: '#fff', borderRadius: 16, padding: 20, gap: 12 },
  timer: { fontWeight: '800', color: '#3157d5' },
  button: { minHeight: 44, borderRadius: 10, backgroundColor: '#3157d5', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontWeight: '800' },
});
export const SMART_GUIDANCE_CATALOG = SECTIONS;
