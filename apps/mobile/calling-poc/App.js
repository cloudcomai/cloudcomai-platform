import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet, Text, Pressable, TextInput, View, ScrollView } from 'react-native';
import { mediaDevices, RTCView, RTCPeerConnection, RTCSessionDescription } from 'react-native-webrtc';
import { makeCallIdempotencyKey, secureCallRequest } from './secureCallingApi';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];
const waitForIceGathering = (pc) => new Promise((resolve, reject) => {
  if (pc.iceGatheringState === 'complete') return resolve();
  const timeout = setTimeout(() => reject(new Error('ICE gathering timed out.')), 25000);
  const listener = () => {
    if (pc.iceGatheringState === 'complete') {
      clearTimeout(timeout);
      pc.removeEventListener('icegatheringstatechange', listener);
      resolve();
    }
  };
  pc.addEventListener('icegatheringstatechange', listener);
});

export default function App() {
  const [baseUrl, setBaseUrl] = useState('');
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [callId, setCallId] = useState(null);
  const [role, setRole] = useState('');
  const [afterSequence, setAfterSequence] = useState(0);
  const [status, setStatus] = useState('Not connected');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const callRef = useRef(null);
  const roleRef = useRef('');

  useEffect(() => () => {
    pcRef.current?.close();
    localRef.current?.getTracks?.().forEach(track => track.stop());
  }, []);

  const api = (action, payload, key) => secureCallRequest({ baseUrl, token, action, payload, idempotencyKey: key });
  const ensureMedia = async () => {
    if (localRef.current) return localRef.current;
    const stream = await mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user', width: 640, height: 480, frameRate: 24 } });
    localRef.current = stream; setLocalStream(stream); return stream;
  };
  const ensurePeer = async () => {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.ontrack = event => { if (event.streams?.[0]) setRemoteStream(event.streams[0]); };
    pc.onconnectionstatechange = () => setStatus(pc.connectionState || 'connecting');
    const stream = await ensureMedia();
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pcRef.current = pc; return pc;
  };

  const startSecureCall = async () => {
    setBusy(true); setError('');
    try {
      if (!chatId.trim() || !recipientId.trim()) throw new Error('Enter the private chat ID and recipient user ID.');
      const result = await api('start', { chat_id: Number(chatId), recipient_id: Number(recipientId), type: 'video' }, makeCallIdempotencyKey());
      const id = result.call?.call_id;
      if (!id) throw new Error('The calling API did not return a call ID.');
      callRef.current = id; setCallId(id); setRole('caller'); roleRef.current = 'caller'; setAfterSequence(0);
      const pc = await ensurePeer();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);
      await api('signal', { call_id: id, event_type: 'offer', payload: { description: pc.localDescription } });
      setStatus('Call started — waiting for recipient to accept');
    } catch (e) { setError(e?.message || 'Could not start secure call'); }
    finally { setBusy(false); }
  };

  const findAndAcceptIncoming = async () => {
    setBusy(true); setError('');
    try {
      const result = await api('incoming', {});
      const incoming = result.calls?.[0];
      if (!incoming?.call_id) throw new Error('No incoming test call was found.');
      callRef.current = incoming.call_id; setCallId(incoming.call_id); setRole('recipient'); roleRef.current = 'recipient'; setAfterSequence(0);
      await api('accept', { call_id: incoming.call_id });
      setStatus('Call accepted — retrieving secure offer');
      await processSignalingEvents(incoming.call_id, 'recipient', 0);
    } catch (e) { setError(e?.message || 'Could not accept incoming call'); }
    finally { setBusy(false); }
  };

  const processSignalingEvents = async (id = callRef.current, currentRole = roleRef.current, currentSequence = afterSequence) => {
    if (!id || !currentRole) throw new Error('Start or accept a call first.');
    const result = await api('events', { call_id: id, after_sequence: currentSequence });
    let sequence = currentSequence;
    for (const event of (result.events || [])) {
      sequence = Math.max(sequence, Number(event.sequence) || sequence);
      const description = event.payload?.description;
      if (!description?.sdp) continue;
      const pc = await ensurePeer();
      if (currentRole === 'recipient' && event.event_type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(description));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForIceGathering(pc);
        await api('signal', { call_id: id, event_type: 'answer', payload: { description: pc.localDescription } });
        setStatus('Answer sent securely — connecting');
      } else if (currentRole === 'caller' && event.event_type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(description));
        setStatus('Secure answer applied — connecting');
      }
    }
    setAfterSequence(sequence);
    if (!result.events?.length) setStatus('No new signaling events — waiting');
  };

  const refreshSignaling = async () => {
    setBusy(true); setError('');
    try { await processSignalingEvents(); }
    catch (e) { setError(e?.message || 'Could not retrieve signaling events'); }
    finally { setBusy(false); }
  };

  const endCall = async () => {
    setBusy(true); setError('');
    try {
      if (callRef.current) await api('end', { call_id: callRef.current, reason: 'normal' });
    } catch (e) { setError(e?.message || 'Server could not end the call'); }
    finally {
      pcRef.current?.close(); pcRef.current = null;
      localRef.current?.getTracks?.().forEach(track => track.stop()); localRef.current = null;
      callRef.current = null; roleRef.current = '';
      setLocalStream(null); setRemoteStream(null); setCallId(null); setRole(''); setAfterSequence(0);
      setStatus('Call ended and local media released'); setBusy(false);
    }
  };

  const disabled = busy || !baseUrl.trim() || !token.trim();
  return (
    <SafeAreaView style={styles.page}>
      <StatusBar barStyle="light-content" backgroundColor="#17112d" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>CloudComAI</Text>
        <Text style={styles.heading}>Android secure-signaling POC</Text>
        <Text style={styles.note}>Test-only authenticated signaling through the secure calling API. Use a dedicated staging/test API with the additive calling migration applied and calling feature flags enabled there only. Never enter production credentials here.</Text>
        <TextInput value={baseUrl} onChangeText={setBaseUrl} autoCapitalize="none" placeholder="HTTPS staging API base URL (e.g. https://staging.example.com/apiapp/api)" placeholderTextColor="#a99fbd" style={styles.inputSingle} />
        <TextInput value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" placeholder="Test account bearer token" placeholderTextColor="#a99fbd" style={styles.inputSingle} />
        <TextInput value={chatId} onChangeText={setChatId} keyboardType="number-pad" placeholder="Existing private chat ID" placeholderTextColor="#a99fbd" style={styles.inputSingle} />
        <TextInput value={recipientId} onChangeText={setRecipientId} keyboardType="number-pad" placeholder="Recipient user ID (caller only)" placeholderTextColor="#a99fbd" style={styles.inputSingle} />
        <View style={styles.videos}>
          <View style={styles.videoBox}>{localStream ? <RTCView streamURL={localStream.toURL()} style={styles.video} objectFit="cover" /> : <Text style={styles.placeholder}>Your camera</Text>}<Text style={styles.videoLabel}>You</Text></View>
          <View style={styles.videoBox}>{remoteStream ? <RTCView streamURL={remoteStream.toURL()} style={styles.video} objectFit="cover" /> : <Text style={styles.placeholder}>Other phone</Text>}<Text style={styles.videoLabel}>Other phone</Text></View>
        </View>
        <Text style={styles.status}>Connection: {status}</Text>
        <Pressable disabled={disabled || !!callId} onPress={startSecureCall} style={styles.button}><Text style={styles.buttonText}>Start secure video call (caller)</Text></Pressable>
        <Pressable disabled={disabled || !!callId} onPress={findAndAcceptIncoming} style={styles.buttonSecondary}><Text style={styles.buttonText}>Check and accept incoming call (recipient)</Text></Pressable>
        <Pressable disabled={disabled || !callId} onPress={refreshSignaling} style={styles.buttonSecondary}><Text style={styles.buttonText}>Refresh secure signaling</Text></Pressable>
        <Text style={styles.meta}>Call ID: {callId || '—'}  |  Role: {role || '—'}</Text>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable disabled={busy || !callId} onPress={endCall} style={styles.endButton}><Text style={styles.buttonText}>End call and release media</Text></Pressable>
        <Text style={styles.footer}>This build does not use push notifications or TURN. Secure API signaling requires a staging backend, test users, a migrated test database and test-only feature flags. Polling is user-triggered in this POC. SDP/ICE payloads are exchanged through the authenticated API.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#17112d' }, content: { padding: 18, paddingBottom: 36 },
  brand: { color: '#c4b5fd', fontSize: 18, fontWeight: '800', marginBottom: 10 },
  heading: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 8 },
  note: { color: '#d6d0e8', fontSize: 12, lineHeight: 18, marginBottom: 14 },
  inputSingle: { color: '#fff', backgroundColor: '#29213e', borderRadius: 9, padding: 12, marginBottom: 9 },
  videos: { flexDirection: 'row', gap: 10, marginTop: 10 },
  videoBox: { flex: 1, height: 190, backgroundColor: '#29213e', borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  video: { width: '100%', height: '100%' }, placeholder: { color: '#c4b5fd', fontSize: 12 },
  videoLabel: { position: 'absolute', bottom: 7, left: 7, color: '#fff', backgroundColor: '#17112dcc', padding: 5, borderRadius: 5 },
  status: { color: '#a7f3d0', marginTop: 14, fontWeight: '700' }, meta: { color: '#a99fbd', marginTop: 10, fontSize: 11 },
  button: { backgroundColor: '#7c3aed', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 12 },
  buttonSecondary: { backgroundColor: '#4c3b68', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 9 },
  endButton: { backgroundColor: '#991b1b', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  buttonText: { color: '#fff', fontWeight: '700', textAlign: 'center' },
  error: { color: '#fca5a5', marginTop: 12 }, footer: { color: '#a99fbd', fontSize: 11, lineHeight: 17, marginTop: 16 }
});
