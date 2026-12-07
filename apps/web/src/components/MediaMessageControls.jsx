import React, { useEffect, useRef, useState } from 'react';
import { Square } from 'lucide-react';
import { ApiRoute } from '@cloudcomai/api-client';
import { makeVoiceFile } from '../utils/voiceAudio';

export default function MediaMessageControls({ selectedChat, apiBridge, onUploaded, onActionsReady }) {
  const [recording, setRecording] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [draft, setDraft] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState('');
  const videoRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const timers = useRef([]);
  const active = useRef(true);
  const disabled = !selectedChat || selectedChat.blocked || Boolean(busy) || Boolean(recording) || Boolean(draft);

  const release = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  };
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (recorderRef.current) { recorderRef.current.onstop = null; if (recorderRef.current.state !== 'inactive') recorderRef.current.stop(); }
      release();
    };
  }, []);
  useEffect(() => {
    if (videoRef.current && recording === 'video') videoRef.current.srcObject = streamRef.current;
  }, [recording]);
  useEffect(() => {
    if (!draft) { setPreviewUrl(''); return undefined; }
    const url = URL.createObjectURL(draft.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [draft]);

  const stop = () => { if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); };
  const cancel = () => {
    if (recorderRef.current) { recorderRef.current.onstop = null; stop(); }
    release(); setRecording(''); setDraft(null); setSeconds(0);
  };
  const record = async type => {
    if (disabled) return;
    const MediaRecorderCtor = window.MediaRecorder;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorderCtor !== 'function') { alert('Recording requires a supported browser and HTTPS. You can also choose a video file.'); return; }
    setBusy('permission');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' ? { width: { ideal: 1280, max: 1920 }, height: { ideal: 720, max: 1080 }, frameRate: { ideal: 30, max: 30 } } : false });
      if (!active.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      const candidates = type === 'voice' ? ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus'] : ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mimeType = candidates.find(value => typeof MediaRecorderCtor.isTypeSupported === 'function' && MediaRecorderCtor.isTypeSupported(value));
      const recorderOptions = { ...(mimeType ? { mimeType } : {}), ...(type === 'video' ? { videoBitsPerSecond: 2800000, audioBitsPerSecond: 128000 } : {}) };
      const recorder = mimeType ? new MediaRecorderCtor(stream, recorderOptions) : new MediaRecorderCtor(stream);
      recorderRef.current = recorder;
      const chunks = [];
      let total = 0;
      recorder.ondataavailable = event => {
        if (event.data?.size) { chunks.push(event.data); total += event.data.size; }
        if (total > 24 * 1024 * 1024) stop();
      };
      recorder.onerror = () => { cancel(); alert('Recording failed. Please try again.'); };
      recorder.onstop = async () => {
        release();
        if (!active.current) return;
        setRecording('');
        const actualMime = recorder.mimeType || mimeType || (type === 'voice' ? 'audio/webm' : 'video/webm');
        const extension = actualMime.includes('mp4') ? (type === 'voice' ? 'm4a' : 'mp4') : 'webm';
        setBusy('processing');
        try {
          const blob = new Blob(chunks, { type: actualMime });
          const file = type === 'voice' ? await makeVoiceFile(blob) : new File([blob], `${type}-${Date.now()}.${extension}`, { type: actualMime });
          if (active.current) setDraft({ type, file });
        } catch (error) { if (active.current) alert(error.message || 'Unable to prepare the recording.'); }
        finally { if (active.current) setBusy(''); }
      };
      recorder.start(250);
      setRecording(type); setSeconds(0);
      const start = Date.now();
      timers.current = [setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 250), setTimeout(stop, (type === 'voice' ? 30 : 60) * 1000)];
    } catch (error) {
      release();
      alert(error.name === 'NotAllowedError' ? 'Allow microphone/camera access to record a message.' : 'Unable to start recording on this device.');
    } finally { if (active.current) setBusy(''); }
  };
  const send = async () => {
    if (!draft || busy) return;
    if (!draft.file.size || draft.file.size > 25 * 1024 * 1024) { alert('Media must be between 1 byte and 25 MB.'); return; }
    setBusy('upload');
    try {
      const form = new FormData();
      form.append('chat_id', String(selectedChat.id)); form.append('file', draft.file);
      form.append('message_type', draft.type); form.append('download_policy', 'APPROVAL_REQUIRED');
      const result = await apiBridge(ApiRoute.UPLOAD_ATTACHMENT, { method: 'POST', body: form });
      if (active.current) { onUploaded?.(result.message); setDraft(null); }
    } catch (error) { if (active.current) alert(error.message || 'Unable to send media.'); }
    finally { if (active.current) setBusy(''); }
  };
  useEffect(() => { onActionsReady?.({ onVoice: () => record('voice'), onRecordVideo: () => record('video'), onLocation: shareLocation }); });

  const shareLocation = () => {
    if (disabled) return;
    if (!navigator.geolocation) { alert('Location is unavailable in this browser.'); return; }
    setBusy('location');
    navigator.geolocation.getCurrentPosition(async position => {
      if (!active.current) return;
      try {
        const result = await apiBridge(ApiRoute.MESSAGES, { method: 'POST', body: { chat_id: Number(selectedChat.id), type: 'location', latitude: position.coords.latitude, longitude: position.coords.longitude, label: 'Current location' } });
        if (active.current) onUploaded?.(result.message);
      } catch (error) { if (active.current) alert(error.message || 'Unable to share location.'); }
      finally { if (active.current) setBusy(''); }
    }, error => { if (active.current) { setBusy(''); alert(error.code === 1 ? 'Allow location access to share your location.' : 'Unable to find your location.'); } }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  };

  return <div className="media-message-controls">
    {(recording || draft) && <div className="modal-overlay"><div className="modal-content-card media-recording-dialog" role="dialog" aria-modal="true" aria-label="Media message">
      <h3>{recording ? `Recording ${recording === 'voice' ? 'voice' : 'video'} · ${seconds}s` : 'Preview your message'}</h3>
      {recording === 'video' && <video ref={videoRef} autoPlay muted playsInline />}
      {draft && previewUrl && (draft.type === 'voice' ? <audio src={previewUrl} controls /> : <video src={previewUrl} controls playsInline />)}
      {recording ? <button onClick={stop}><Square size={16} /> Stop recording</button> : <button onClick={send} disabled={Boolean(busy)}>{busy ? 'Sending…' : 'Send message'}</button>}
      <button onClick={cancel} disabled={Boolean(busy)}>Cancel</button>
    </div></div>}
  </div>;
}
