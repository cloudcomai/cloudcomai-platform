import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const GUIDES = [
  { id: 'message-delete', module: 'Chat', title: 'Message deletion window', reason: 'A message can be deleted for everyone only within the configured 8-hour window. After that, you can delete your copy for yourself; other participants may still see the message.', action: 'Use Delete for me when the everyone-delete window has expired.', duration: '8 hours from sending' },
  { id: 'public-links', module: 'Public Chats', title: 'Links and contact details', reason: 'Public Chat rooms restrict website links, email addresses and similar contact details to help reduce spam and unsafe promotions.', action: 'Remove the link or contact detail and send the remaining message.' },
  { id: 'group-permissions', module: 'Groups', title: 'Group permissions', reason: 'Some group actions are reserved for the owner or administrators. Your available actions depend on your role in that group.', action: 'Ask the group owner or an administrator if you need the action completed.' },
  { id: 'moments-expiry', module: 'Moments', title: 'Moment expiry', reason: 'Moments expire automatically according to the configured Moments expiry rules.', action: 'Create a new Moment if the previous one has expired.', duration: '36 hours' },
  { id: 'creator-video', module: 'Creator Clicks', title: 'Video upload limits', reason: 'Creator Clicks validates video duration and the number of videos allowed in a post before publication.', action: 'Trim the video to the current limit and keep the post within the allowed media count.' },
  { id: 'live-coming-soon', module: 'Creator Clicks', title: 'Live streaming is not available yet', reason: 'Live Streaming is a planned Creator Clicks capability and is not currently available.', action: 'You can continue using Following, Discover and My Channel.' },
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
      {embedded ? <View style={[styles.card,{backgroundColor:theme.colors.background,borderColor:theme.colors.border}]}>
        <Text style={[styles.heading,{color:theme.colors.text}]}>📘  Help & Restrictions</Text>
        <Text style={[styles.sub,{color:theme.colors.secondary}]}>Learn why features have limits and what you can do next.</Text>
        {GUIDES.map(item => <View key={item.id} style={[styles.guide,{borderTopColor:theme.colors.border}]}><Text style={[styles.title,{color:theme.colors.text}]}>{item.module}: {item.title}</Text><Text style={[styles.body,{color:theme.colors.secondary}]}>{item.reason}</Text>{item.duration ? <Text style={[styles.sub,{color:theme.colors.secondary}]}>Duration: {item.duration}</Text> : null}<Text style={[styles.body,{color:theme.colors.text}]}>What you can do: {item.action}</Text></View>)}
      </View> : null}
      <Modal visible={Boolean(visible && notice)} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={styles.backdrop}><View style={styles.dialog}>
          <Text style={styles.heading}>CloudComAI guidance</Text>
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
  card:{borderWidth:1,borderRadius:12,padding:14,marginTop:12},heading:{fontSize:16,fontWeight:'800',marginBottom:6},sub:{fontSize:12,lineHeight:18},guide:{borderTopWidth:1,paddingTop:10,marginTop:10,gap:4},title:{fontSize:14,fontWeight:'800'},body:{fontSize:13,lineHeight:19},backdrop:{flex:1,backgroundColor:'rgba(15,23,42,.58)',justifyContent:'center',padding:20},dialog:{backgroundColor:'#fff',borderRadius:16,padding:20,gap:12},timer:{fontWeight:'800',color:'#3157d5'},button:{minHeight:44,borderRadius:10,backgroundColor:'#3157d5',alignItems:'center',justifyContent:'center'},buttonText:{color:'#fff',fontWeight:'800'}
});
export const SMART_GUIDANCE_CATALOG = GUIDES;
