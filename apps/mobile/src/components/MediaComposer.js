import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { platformApi, uploadAttachmentAsset, uploadAttachmentAssets, cancelActiveAttachmentUpload } from '../services/platform';
import { withAppLockExternalActivity } from '../utils/appLockActivity';
import { AudioPreview, VideoPreview } from './MediaMessage';
import { CHAT_ATTACHMENT_POLICY, validateAttachmentBatch } from '../utils/attachmentPolicy';
import { IMAGE_UPLOAD_QUALITY } from '../utils/media';

const getLocalAssetSize = asset => {
  const reported = Number(asset?.fileSize ?? asset?.size ?? 0);
  if (Number.isFinite(reported) && reported > 0) return reported;
  try {
    const localFile = new File(String(asset?.uri || ''));
    return Number(localFile.size || 0);
  } catch {
    return 0;
  }
};

export default function MediaComposer({ chat, onMessage, onCreatePoll, onActionsReady }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const [busy, setBusy] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [draft, setDraft] = useState(null);
  const cancelRequested = useRef(false);
  const active = useRef(true);
  const stopping = useRef(false);
  const recordingUri = useRef(null);
  const disabled = Boolean(chat.blocked || busy || state.isRecording || draft);
  const removeRecording = () => { if (recordingUri.current) { try { const file = new File(recordingUri.current); if (file.exists) file.delete(); } catch {} recordingUri.current = null; } };
  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    try { await recorder.stop(); await setAudioModeAsync({ allowsRecording: false }); if (active.current && recorder.uri) { recordingUri.current = recorder.uri; setDraft({ uri: recorder.uri, name: `voice-${Date.now()}.m4a`, mimeType: 'audio/mp4', type: 'voice' }); } }
    catch (error) { if (active.current) Alert.alert('Recording failed', error.message); }
    finally { stopping.current = false; }
  };
  useEffect(() => { if (state.isRecording && state.durationMillis >= 30000) stop(); }, [state.isRecording, state.durationMillis]);
  useEffect(() => { active.current = true; const subscription = AppState.addEventListener('change', next => { if (next !== 'active' && recorder.isRecording) stop(); }); return () => { active.current = false; subscription.remove(); removeRecording(); setAudioModeAsync({ allowsRecording: false }).catch(() => {}); }; }, [recorder]);

  const recordVoice = async () => {
    if (disabled) return;
    setBusy('permission');
    setUploadError('');
    try { const permission = await AudioModule.requestRecordingPermissionsAsync(); if (!permission.granted) throw new Error('Allow microphone access to record voice messages.'); if (!active.current) return; await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }); await recorder.prepareToRecordAsync(); if (active.current) recorder.record(); }
    catch (error) { if (active.current) Alert.alert('Microphone unavailable', error.message); }
    finally { if (active.current) setBusy(''); }
  };

  const chooseMedia = async (mediaKind = 'images') => {
    if (disabled) return;
    setBusy('media');
    setUploadError('');
    try {
      const result = await withAppLockExternalActivity(() => ImagePicker.launchImageLibraryAsync({
        mediaTypes: mediaKind === 'images' ? ['images'] : ['videos'],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        videoMaxDuration: 60,
        quality: IMAGE_UPLOAD_QUALITY,
      }));
      if (!active.current || result.canceled || !result.assets?.length) return;
      const selected = result.assets.slice(0, 10).map((asset, index) => {
        const uri = String(asset.uri || '');
        const extension = uri.split('.').pop()?.split('?')[0] || (asset.type === 'video' ? 'mp4' : 'jpg');
        const isVideo = asset.type === 'video' || String(asset.mimeType || '').startsWith('video/');
        const mimeType = asset.mimeType || (isVideo ? (extension === 'mov' ? 'video/quicktime' : 'video/mp4') : (extension === 'png' ? 'image/png' : 'image/jpeg'));
        return {
          uri,
          name: asset.fileName || `media-${Date.now()}-${index + 1}.${extension}`,
          mimeType,
          type: isVideo ? 'video' : 'image',
          fileSize: getLocalAssetSize(asset),
          width: Number(asset.width || 0),
          height: Number(asset.height || 0),
          durationSeconds: Number(asset.duration || 0) > 0 ? Number(asset.duration) / 1000 : 0,
        };
      });
      for (const asset of selected) {
        if (!asset.fileSize || asset.fileSize <= 0) throw new Error('A selected media file has an unknown or empty size.');
        if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|quicktime|webm|3gpp)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|vnd\.ms-(excel|powerpoint))|text\/(plain|csv))$/i.test(asset.mimeType)) throw new Error('This file type is not supported for chat attachments.');
      }
      const totalBytes = selected.reduce((sum, asset) => sum + Number(asset.fileSize || 0), 0);
      if (selected.some(asset => !asset.fileSize || asset.fileSize <= 0)) throw new Error('A selected media file has an unknown or empty size. Please choose it again.');
      if (selected.some(asset => asset.fileSize > CHAT_ATTACHMENT_POLICY.maxFileBytes)) throw new Error('An attachment cannot exceed 60 MB. Choose a smaller file.');
      if (totalBytes > CHAT_ATTACHMENT_POLICY.maxBatchBytes) throw new Error(`You selected ${(totalBytes / 1048576).toFixed(2)} MB. Select no more than 60 MB total across all files at a time.`);
      const batch = validateAttachmentBatch(selected);
      if (batch.excluded.length || batch.accepted.length !== selected.length) throw new Error('Select up to 10 supported files with a maximum of 60 MB total.');
      setDraft(batch.accepted);
    } catch (error) {
      if (active.current) Alert.alert(error.message?.includes('60 MB') ? 'Attachment size limit' : 'Media unavailable', error.message || 'Unable to select media.');
    } finally {
      if (active.current) setBusy('');
    }
  };

  const chooseDocuments = async () => {
    if (disabled) return;
    setBusy('documents');
    setUploadError('');
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf','text/plain','text/csv','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'], multiple: true, copyToCacheDirectory: true });
      if (!active.current || result.canceled || !result.assets?.length) return;
      const selected = result.assets.slice(0, CHAT_ATTACHMENT_POLICY.maxFiles).map(asset => { const extension = String(asset.name || '').split('.').pop().toLowerCase(); const mimeByExtension = { pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }; return { uri: asset.uri, name: asset.name || `document-${Date.now()}`, mimeType: asset.mimeType && asset.mimeType !== 'application/octet-stream' ? asset.mimeType : (mimeByExtension[extension] || 'application/octet-stream'), type: 'document', fileSize: Number(asset.size || 0) }; });
      if (selected.some(asset => !asset.fileSize || asset.fileSize <= 0)) throw new Error('A selected document has an unknown or empty size. Please choose it again.');
      const totalBytes = selected.reduce((sum, asset) => sum + asset.fileSize, 0);
      if (selected.some(asset => asset.fileSize > CHAT_ATTACHMENT_POLICY.maxFileBytes)) throw new Error('Each attachment must be 25 MB or smaller. Choose a smaller file.');
      if (totalBytes > CHAT_ATTACHMENT_POLICY.maxBatchBytes) throw new Error(`You selected ${(totalBytes / 1048576).toFixed(2)} MB. Select no more than 50 MB total across all files at a time.`);
      const batch = validateAttachmentBatch(selected);
      if (batch.excluded.length || batch.accepted.length !== selected.length) throw new Error('Select up to 10 supported files with a maximum of 25 MB per file and 50 MB total.');
      setDraft(batch.accepted);
    } catch (error) { if (active.current) Alert.alert(error.message?.includes('50 MB') || error.message?.includes('25 MB') ? 'Attachment size limit' : 'Documents unavailable', error.message || 'Unable to select documents.'); }
    finally { if (active.current) setBusy(''); }
  };

  const chooseVideo = async camera => {
    if (disabled) return;
    setBusy('video');
    setUploadError('');
    try {
      const result = await withAppLockExternalActivity(async () => {
        if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow camera access to record video.');
        const options = {
          mediaTypes: ['videos'],
          videoMaxDuration: 60,
          ...(Platform.OS === 'ios' && ImagePicker.UIImagePickerControllerQualityType
            ? { videoQuality: ImagePicker.UIImagePickerControllerQualityType.High }
            : {}),
        };
        return camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options);
      });
      if (!active.current || result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const fileSize = getLocalAssetSize(asset);
      if (!fileSize) throw new Error('The recorded or selected video size could not be read. Please record it again or choose another video.');
      if (fileSize > CHAT_ATTACHMENT_POLICY.maxFileBytes) throw new Error('Videos cannot exceed 60 MB. Choose a shorter or lower-quality video.');
      const extension = asset.uri.split('.').pop()?.split('?')[0] || 'mp4';
      setDraft({ uri: asset.uri, name: asset.fileName || `video-${Date.now()}.${extension}`, mimeType: asset.mimeType || (extension === 'mov' ? 'video/quicktime' : 'video/mp4'), type: 'video', width: Number(asset.width || 0), height: Number(asset.height || 0), durationSeconds: Number(asset.duration || 0) > 0 ? Number(asset.duration) / 1000 : 0, fileSize });
    } catch (error) { if (active.current) Alert.alert('Video unavailable', error.message); }
    finally { if (active.current) setBusy(''); }
  };

  const send = async () => {
    if (!draft || busy) return;
    setBusy('upload');
    cancelRequested.current = false;
    setUploadError('');
    setUploadProgress(0);
    try {
      const uploadOptions = {
        chat_id: chat.id,
        download_policy: 'APPROVAL_REQUIRED',
        onProgress: setUploadProgress,
        onCancelAvailable: cancel => {
          if (cancelRequested.current && cancel) cancel();
        },
        multipartPartMode: 'native',
      };
      const { data } = Array.isArray(draft)
        ? await uploadAttachmentAssets(draft, uploadOptions)
        : await uploadAttachmentAsset(draft, {
            ...uploadOptions,
            message_type: draft.type,
            video_width: draft.width || undefined,
            video_height: draft.height || undefined,
            video_duration_seconds: draft.durationSeconds || undefined,
          });
      if (active.current) { setUploadProgress(1); onMessage(data.message); setDraft(null); removeRecording(); }
    } catch (error) {
      if (active.current) {
        if (error?.code === 'UPLOAD_CANCELLED') {
          setUploadProgress(0);
          setUploadError('');
          setDraft(null);
          removeRecording();
        } else {
          setUploadError(error?.message || 'The media upload failed. Please try again.');
        }
      }
    } finally { if (active.current) setBusy(''); }
  };

  const shareLocation = async () => {
    if (disabled) return;
    setBusy('location');
    try { if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('Allow location access to share your current location.'); const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); if (!active.current) return; const { data } = await platformApi.shareLocation(chat.id, position.coords.latitude, position.coords.longitude, 'Current location'); if (active.current) onMessage(data.message); }
    catch (error) { if (active.current) Alert.alert('Unable to share location', error.message); }
    finally { if (active.current) setBusy(''); }
  };

  useEffect(() => { onActionsReady?.({ onVoice: recordVoice, onPhotos: () => chooseMedia('images'), onVideos: () => chooseMedia('videos'), onRecordVideo: () => chooseVideo(true), onDocuments: chooseDocuments, onLocation: shareLocation }); });

  return <View>
    <View style={styles.row}>
      {state.isRecording ? <Pressable onPress={stop} style={styles.button}><Text style={styles.link}>Stop · {Math.floor(state.durationMillis / 1000)}s</Text></Pressable> : null}
      {chat.isGroup && onCreatePoll ? <Pressable disabled={disabled} onPress={onCreatePoll} style={styles.button}><Text style={styles.link}>Poll</Text></Pressable> : null}
    </View>
    <Modal visible={Boolean(draft)} transparent animationType="slide" onRequestClose={() => { if (!busy) { setDraft(null); setUploadError(''); removeRecording(); } }}>
      <View style={styles.overlay}><View style={styles.card}><Text style={styles.title}>Preview your message</Text>
        {Array.isArray(draft) ? <><Text style={styles.progressText}>Total selected: {(draft.reduce((sum, asset) => sum + Number(asset.fileSize || 0), 0) / 1048576).toFixed(2)} MB / 60 MB</Text><View style={styles.mediaGrid}>{draft.map((asset, index) => <View key={asset.uri || index} style={styles.mediaTile}>{asset.type === 'video' ? <VideoPreview source={asset.uri} local /> : asset.type === 'image' ? <Image source={{ uri: asset.uri }} style={styles.mediaImage} resizeMode="cover" /> : <View style={styles.documentTile}><Text style={styles.documentGlyph}>📄</Text><Text numberOfLines={2} style={styles.documentName}>{asset.name}</Text></View>}<Text style={styles.mediaName} numberOfLines={1}>{asset.name}</Text></View>)}</View></> : draft && (draft.type === 'voice' ? <AudioPreview source={draft.uri} /> : <VideoPreview source={draft.uri} local />)}
        {busy === 'upload' ? <View style={styles.progressBox}><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round(uploadProgress * 100)}%` }]} /></View><Text style={styles.progressText}>Sending media… {Math.round(uploadProgress * 100)}%</Text></View> : null}
        {uploadError ? <View style={styles.errorBox}><Text style={styles.errorText}>{uploadError}</Text><Pressable onPress={send} disabled={Boolean(busy)} style={styles.retryButton}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
        <View style={styles.row}><Pressable disabled={Boolean(busy)} onPress={send} style={styles.button}><Text style={styles.link}>{busy === 'upload' ? 'Sending…' : 'Send'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={busy === 'upload' ? 'Cancel media upload' : 'Cancel media'} accessibilityState={{ disabled: false }} hitSlop={8} onPress={() => { if (busy === 'upload') { cancelRequested.current = true; cancelActiveAttachmentUpload(); } else { setDraft(null); setUploadError(''); removeRecording(); } }} style={styles.button}><Text style={[styles.link, busy === 'upload' && styles.cancelActive]}>Cancel</Text></Pressable></View>
      </View></View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({ mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, maxHeight: 260, overflow: 'hidden' }, mediaTile: { width: 112, gap: 4 }, documentTile: { width: 112, height: 100, borderRadius: 10, backgroundColor: '#eef2ff', alignItems: 'center', justifyContent: 'center', padding: 8 }, documentGlyph: { fontSize: 28 }, documentName: { color: '#334155', fontSize: 10, textAlign: 'center' }, mediaImage: { width: 112, height: 100, borderRadius: 10, backgroundColor: '#e5e7eb' }, mediaName: { color: '#475569', fontSize: 10 }, row: { flexDirection: 'row', gap: 10, justifyContent: 'center', backgroundColor: '#fff' }, button: { padding: 12 }, link: { color: '#3157d5', fontWeight: '700' }, overlay: { flex: 1, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' }, card: { backgroundColor: '#fff', padding: 24, borderRadius: 18, maxWidth: '95%' }, title: { fontSize: 18, fontWeight: '700', color: '#172033', marginBottom: 12 }, progressBox: { marginTop: 12, width: '100%' }, progressTrack: { height: 7, borderRadius: 4, backgroundColor: '#e5e7eb', overflow: 'hidden' }, progressFill: { height: 7, borderRadius: 4, backgroundColor: '#3157d5' }, progressText: { marginTop: 6, color: '#68748a', fontSize: 12 }, errorBox: { marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: '#fff1f2' }, errorText: { color: '#9f1239', fontSize: 13 }, retryButton: { marginTop: 8, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12 }, retryText: { color: '#3157d5', fontWeight: '700' }, cancelActive: { fontWeight: '900' } });
