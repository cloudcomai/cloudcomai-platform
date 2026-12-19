import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet, Text, Pressable, TextInput, View, ScrollView } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { mediaDevices, RTCView, RTCPeerConnection, RTCSessionDescription } from 'react-native-webrtc';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];
const waitForIceGathering = (pc) => new Promise((resolve, reject) => {
  if (pc.iceGatheringState === 'complete') return resolve();
  const timeout = setTimeout(() => reject(new Error('ICE gathering timed out. Try again on a stable network.')), 25000);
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
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [signalText, setSignalText] = useState('');
  const [generatedSignal, setGeneratedSignal] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Not connected');
  const [error, setError] = useState('');
  const pcRef = useRef(null);
  const localRef = useRef(null);

  useEffect(() => () => {
    pcRef.current?.close();
    localRef.current?.getTracks?.().forEach(track => track.stop());
  }, []);

  const ensureMedia = async () => {
    if (localRef.current) return localRef.current;
    const stream = await mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user', width: 640, height: 480, frameRate: 24 } });
    localRef.current = stream;
    setLocalStream(stream);
    return stream;
  };

  const ensurePeer = async () => {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.ontrack = event => {
      const stream = event.streams?.[0];
      if (stream) setRemoteStream(stream);
    };
    pc.onconnectionstatechange = () => setStatus(pc.connectionState || 'connecting');
    const stream = await ensureMedia();
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pcRef.current = pc;
    return pc;
  };

  const makeOffer = async () => {
    setBusy(true); setError(''); setGeneratedSignal('');
    try {
      const pc = await ensurePeer();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);
      const packet = JSON.stringify({ kind: 'offer', description: pc.localDescription });
      setGeneratedSignal(packet);
      setStatus('Offer ready — share it with Phone B');
    } catch (e) { setError(e?.message || 'Could not create offer'); }
    finally { setBusy(false); }
  };

  const acceptOfferAndCreateAnswer = async () => {
    setBusy(true); setError(''); setGeneratedSignal('');
    try {
      const packet = JSON.parse(signalText.trim());
      if (packet.kind !== 'offer' || !packet.description?.sdp) throw new Error('Paste the complete offer from Phone A.');
      const pc = await ensurePeer();
      await pc.setRemoteDescription(new RTCSessionDescription(packet.description));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);
      setGeneratedSignal(JSON.stringify({ kind: 'answer', description: pc.localDescription }));
      setStatus('Answer ready — send it back to Phone A');
    } catch (e) { setError(e?.message || 'Could not accept offer'); }
    finally { setBusy(false); }
  };

  const applyAnswer = async () => {
    setBusy(true); setError('');
    try {
      const packet = JSON.parse(signalText.trim());
      if (packet.kind !== 'answer' || !packet.description?.sdp) throw new Error('Paste the complete answer from Phone B.');
      if (!pcRef.current) throw new Error('Create an offer first on Phone A.');
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(packet.description));
      setStatus('Answer applied — connecting…');
      setSignalText('');
    } catch (e) { setError(e?.message || 'Could not apply answer'); }
    finally { setBusy(false); }
  };

  const copySignal = () => Clipboard.setString(generatedSignal);
  const endCall = () => {
    pcRef.current?.close(); pcRef.current = null;
    localRef.current?.getTracks?.().forEach(track => track.stop());
    localRef.current = null;
    setLocalStream(null); setRemoteStream(null); setGeneratedSignal(''); setSignalText('');
    setStatus('Call ended'); setError('');
  };

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar barStyle="light-content" backgroundColor="#17112d" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>TextTora</Text>
        <Text style={styles.heading}>Android two-device WebRTC test</Text>
        <Text style={styles.note}>Experimental peer-to-peer test. Exchange the generated offer and answer manually between the two phones. No TextTora account, chat, backend, or call notifications are used.</Text>
        <View style={styles.videos}>
          <View style={styles.videoBox}>
            {localStream ? <RTCView streamURL={localStream.toURL()} style={styles.video} objectFit="cover" /> : <Text style={styles.placeholder}>Your camera</Text>}
            <Text style={styles.videoLabel}>You</Text>
          </View>
          <View style={styles.videoBox}>
            {remoteStream ? <RTCView streamURL={remoteStream.toURL()} style={styles.video} objectFit="cover" /> : <Text style={styles.placeholder}>Waiting for other phone</Text>}
            <Text style={styles.videoLabel}>Other phone</Text>
          </View>
        </View>
        <Text style={styles.status}>Connection: {status}</Text>
        <Text style={styles.section}>Phone A — caller</Text>
        <Pressable disabled={busy} onPress={makeOffer} style={styles.button}><Text style={styles.buttonText}>{busy ? 'Working…' : '1. Create offer (Phone A)'}</Text></Pressable>
        <Text style={styles.section}>Phone B — recipient</Text>
        <TextInput value={signalText} onChangeText={setSignalText} multiline autoCapitalize="none" placeholder="Paste offer here on Phone B, or answer here on Phone A" placeholderTextColor="#a99fbd" style={styles.input} />
        <Pressable disabled={busy || !signalText.trim()} onPress={acceptOfferAndCreateAnswer} style={styles.buttonSecondary}><Text style={styles.buttonText}>2. Accept offer and create answer (Phone B)</Text></Pressable>
        <Pressable disabled={busy || !signalText.trim()} onPress={applyAnswer} style={styles.buttonSecondary}><Text style={styles.buttonText}>3. Apply answer (Phone A)</Text></Pressable>
        {generatedSignal ? <><Text style={styles.section}>Generated signaling message</Text><Text selectable style={styles.signal}>{generatedSignal}</Text><Pressable onPress={copySignal} style={styles.button}><Text style={styles.buttonText}>Copy signaling message</Text></Pressable></> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable onPress={endCall} style={styles.endButton}><Text style={styles.buttonText}>End call and release media</Text></Pressable>
        <Text style={styles.footer}>STUN-only experiment. Calls may fail across restrictive networks without TURN. Do not use for private or production calls; signaling is manual and not authenticated.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#17112d' },
  content: { padding: 20, paddingBottom: 36 },
  brand: { color: '#c4b5fd', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  heading: { color: '#fff', fontSize: 23, fontWeight: '800', marginBottom: 8 },
  note: { color: '#d6d0e8', fontSize: 13, lineHeight: 19, marginBottom: 16 },
  videos: { flexDirection: 'row', gap: 10 },
  videoBox: { flex: 1, height: 220, backgroundColor: '#29213e', borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  video: { width: '100%', height: '100%' },
  placeholder: { color: '#c4b5fd', fontSize: 12, textAlign: 'center', padding: 8 },
  videoLabel: { position: 'absolute', bottom: 8, left: 8, color: '#fff', backgroundColor: '#17112dcc', padding: 5, borderRadius: 5 },
  status: { color: '#a7f3d0', marginTop: 14, fontWeight: '700' },
  section: { color: '#c4b5fd', fontWeight: '800', marginTop: 18, marginBottom: 8 },
  input: { minHeight: 100, color: '#fff', backgroundColor: '#29213e', borderRadius: 10, padding: 12, textAlignVertical: 'top' },
  button: { backgroundColor: '#7c3aed', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  buttonSecondary: { backgroundColor: '#4c3b68', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  endButton: { backgroundColor: '#991b1b', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 20 },
  buttonText: { color: '#fff', fontWeight: '700', textAlign: 'center' },
  signal: { color: '#e9d5ff', backgroundColor: '#29213e', padding: 10, borderRadius: 8, fontSize: 10 },
  error: { color: '#fca5a5', marginTop: 12 },
  footer: { color: '#a99fbd', fontSize: 11, lineHeight: 17, marginTop: 18 }
});
