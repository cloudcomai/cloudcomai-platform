import React, { useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { Mic, Images, Clapperboard, Video, FileText, MapPin, X } from 'lucide-react';
import { optimizeImageForUpload } from '../utils/mediaOptimization';
import { isSupportedAttachmentFile, validateAttachmentBatch } from '../utils/attachmentPolicy';

const ACCEPT_MEDIA = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,video/3gpp';
const ACCEPT_DOCUMENTS = '.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx';

export default function AttachmentControls({
  selectedChat, apiBridge, onUploaded, onVoice, onRecordVideo, onLocation
}) {
  const mediaInputRef = useRef(null);
  const documentInputRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState([]);
  const [busy, setBusy] = useState(false);
  const [selectionKind, setSelectionKind] = useState('media');

  const choose = kind => {
    if (!selectedChat || busy) return;
    setMenuOpen(false);
    if (kind === 'voice') { onVoice?.(); return; }
    if (kind === 'record') { onRecordVideo?.(); return; }
    if (kind === 'location') { onLocation?.(); return; }
    if (kind === 'documents') { setSelectionKind('documents'); documentInputRef.current?.click(); }
    else { setSelectionKind(kind); mediaInputRef.current?.click(); }
  };

  const selectFiles = event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    const unsupported = files.filter(file => !isSupportedAttachmentFile(file, selectionKind) || file.size <= 0);
    if (unsupported.length) {
      alert('One or more selected files are not supported. Choose supported photos, videos or documents.');
      return;
    }
    const totalBytes = files.reduce((sum, file) => sum + Number(file.size || 0), 0);
    if (files.length > 10 || totalBytes > 60 * 1024 * 1024) {
      alert(`Attachment size limit: choose up to 10 files and no more than 60 MB total. Your selection is ${(totalBytes / 1048576).toFixed(2)} MB.`);
      return;
    }
    const batch = validateAttachmentBatch(files);
    if (batch.excluded.length || batch.accepted.length !== files.length) {
      alert('The selected files exceed the attachment limits. Choose up to 10 files and no more than 60 MB total.');
      return;
    }
    setDraft(batch.accepted);
  };

  const send = async () => {
    if (!draft.length || !selectedChat || !apiBridge || busy) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('chat_id', String(selectedChat.id));
      for (const file of draft) {
        const uploadFile = file.type.startsWith('image/') ? await optimizeImageForUpload(file) : file;
        form.append('files[]', uploadFile, uploadFile.name || file.name);
      }
      form.append('download_policy', 'APPROVAL_REQUIRED');
      const result = await apiBridge(ApiRoute.UPLOAD_ATTACHMENT, { method: 'POST', body: form });
      if (!result?.message) throw new Error('Attachment upload completed without a message response.');
      onUploaded?.(result.message);
      setDraft([]);
    } catch (error) {
      alert(error?.message || 'Unable to upload attachments. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="attachment-control-group">
      <button type="button" className="composer-addon-btn attachment-picker-btn"
        onClick={() => setMenuOpen(value => !value)} disabled={!selectedChat || selectedChat.blocked || busy}
        title="Add attachment" aria-label="Add attachment">＋</button>
      {menuOpen && <div onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'grid', placeItems: 'center', padding: 20, background: 'rgba(15,23,42,.38)' }}>
        <section role="dialog" aria-modal="true" aria-labelledby="attachment-dialog-title" onClick={event => event.stopPropagation()} style={{ width: 'min(100%, 420px)', padding: 22, borderRadius: 18, background: '#fff', boxShadow: '0 20px 60px rgba(15,23,42,.18)' }}>
          <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div><h2 id="attachment-dialog-title" style={{ margin: 0, color: '#172033', fontSize: 19, fontWeight: 750 }}>Add attachment</h2><p style={{ margin: '7px 0 20px', color: '#68748a', fontSize: 13 }}>Choose where the attachment should come from.</p></div>
            <button type="button" aria-label="Close attachment menu" onClick={() => setMenuOpen(false)} style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', border: 0, borderRadius: 10, background: '#f5f7fb', color: '#475569', cursor: 'pointer' }}><X size={19} strokeWidth={1.8} /></button>
          </header>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            {[[Mic,'Voice','voice'],[Images,'Photo gallery','photos'],[Clapperboard,'Video clip','videos'],[Video,'Record video','record'],[FileText,'Document or file','documents'],[MapPin,'Location','location']].map(([Icon,label,kind]) => <button key={kind} type="button" aria-label={label} title={label} onClick={() => choose(kind)} style={{ minHeight: 82, display: 'grid', placeItems: 'center', border: '1px solid #edf0f5', borderRadius: 14, background: '#fff', color: '#3157d5', cursor: 'pointer' }}><span style={{ width: 46, height: 46, display: 'grid', placeItems: 'center', borderRadius: 24, background: '#f3f6ff' }}><Icon size={23} strokeWidth={1.7} /></span></button>)}
          </div>
        </section>
      </div>}
      <input ref={mediaInputRef} type="file" multiple accept={ACCEPT_MEDIA}
        onChange={selectFiles} disabled={!selectedChat || selectedChat.blocked || busy} style={{ display: 'none' }} />
      <input ref={documentInputRef} type="file" multiple accept={ACCEPT_DOCUMENTS}
        onChange={selectFiles} disabled={!selectedChat || selectedChat.blocked || busy} style={{ display: 'none' }} />
      {draft.length > 0 && <div className="attachment-preview" role="dialog" aria-label="Review attachments">
        <strong>Review attachments ({draft.length}) · {(draft.reduce((sum, file) => sum + Number(file.size || 0), 0) / 1048576).toFixed(2)} MB / 60 MB</strong>
        <ul>{draft.map((file, index) => <li key={file.name + file.size + index}>{file.name} · {(file.size / 1048576).toFixed(2)} MB</li>)}</ul>
        <button type="button" onClick={() => setDraft([])} disabled={busy}>Cancel</button>
        <button type="button" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
      </div>}
    </div>
  );
}
