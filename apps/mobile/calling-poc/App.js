import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet, Text, Pressable, View } from 'react-native';
import { mediaDevices, RTCView } from 'react-native-webrtc';

export default function App() {
  const [stream, setStream] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const streamRef = useRef(null);

  useEffect(() => () => {
    streamRef.current?.getTracks?.().forEach(track => track.stop());
  }, []);

  const startPreview = async () => {
    if (busy || streamRef.current) return;
    setBusy(true);
    setError('');
    try {
      const nextStream = await mediaDevices.getUserMedia({
        audio: true,
        video: { facingMode: 'user', width: 640, height: 480, frameRate: 24 },
      });
      streamRef.current = nextStream;
      setStream(nextStream);
    } catch (cause) {
      setError(cause?.message || 'Camera or microphone permission was denied.');
    } finally {
      setBusy(false);
    }
  };

  const stopPreview = () => {
    streamRef.current?.getTracks?.().forEach(track => track.stop());
    streamRef.current = null;
    setStream(null);
  };

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar barStyle="light-content" backgroundColor="#17112d" />
      <Text style={styles.brand}>TextTora</Text>
      <Text style={styles.heading}>Android WebRTC compatibility test</Text>
      <Text style={styles.note}>Isolated proof of concept. This app does not connect to TextTora chats or call another user.</Text>
      <View style={styles.preview}>
        {stream ? (
          <RTCView streamURL={stream.toURL()} style={styles.video} objectFit="cover" />
        ) : (
          <Text style={styles.placeholder}>Camera preview is stopped</Text>
        )}
      </View>
      <Pressable accessibilityRole="button" disabled={busy} onPress={stream ? stopPreview : startPreview} style={styles.button}>
        <Text style={styles.buttonText}>{busy ? 'Requesting permissions…' : stream ? 'Stop camera and microphone' : 'Start camera and microphone test'}</Text>
      </Pressable>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Text style={styles.footer}>Test only: no signaling, no TURN server, no call notifications and no production API access.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#17112d', padding: 22, justifyContent: 'center' },
  brand: { color: '#c4b5fd', fontSize: 18, fontWeight: '800', marginBottom: 18 },
  heading: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 10 },
  note: { color: '#d6d0e8', fontSize: 14, lineHeight: 21, marginBottom: 22 },
  preview: { width: '100%', aspectRatio: 3 / 4, maxHeight: 430, borderRadius: 18, overflow: 'hidden', backgroundColor: '#29213e', alignItems: 'center', justifyContent: 'center' },
  video: { width: '100%', height: '100%' },
  placeholder: { color: '#c4b5fd', fontSize: 14 },
  button: { backgroundColor: '#7c3aed', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  error: { color: '#fca5a5', marginTop: 14 },
  footer: { color: '#a99fbd', fontSize: 12, lineHeight: 18, marginTop: 22 }
});
