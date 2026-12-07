import React, { useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { optimizeImageForUpload } from '../utils/mediaOptimization';
import { CHAT_ATTACHMENT_POLICY, validateAttachmentBatch } from '../utils/attachmentPolicy';

const ALLOWED_TYPES = new Set([
  'image/jpeg','image/png','image/webp','image/gif',
  'video/mp4','video/quicktime','video/webm','video/3gpp',
  'application/pdf','text/plain','text/csv','application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'
]);
const ACCEPT_MEDIA = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,video/3gpp';
const ALLOWED_EXTENSIONS = new Set(['jpg','jpeg','png','webp','gif','mp4','mov','webm','3gp','pdf','txt','csv','doc','docx','xls','xlsx','ppt','pptx']);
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
    const batch = validateAttachmentBatch(files);
    const valid = batch.accepted.filter(file => {
      const ext = String(file.name || '').split('.').pop().toLowerCase();
      const imageFile = file.type.startsWith('image/') || ['jpg','jpeg','png','webp','gif'].includes(ext);
      const videoFile = file.type.startsWith('video/') || ['mp4','mov','webm','3gp'].includes(ext);
      const mediaMatch = selectionKind === 'photos' ? imageFile : selectionKind === 'videos' ? videoFile : true;
      const allowed = mediaMatch && (ALLOWED_TYPES.has(file.type) ||
        (!file.type && ALLOWED_EXTENSIONS.has(ext)));
      return allowed && file.size > 0;
    });
    const rejected = files.length - valid.length;
    if (!valid.length) {
      alert('No selected files are supported or within the attachment limits.');
      return;
    }
    if (rejected) {
      alert(valid.length + ' accepted; ' + rejected + ' excluded. Send this batch first, then select the remaining files.');
    }
    setDraft(valid);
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
      {menuOpen && <div className="attachment-menu" role="menu" aria-label="Add attachment">
        <button type="button" role="menuitem" onClick={() => choose('voice')}>Voice</button>
        <button type="button" role="menuitem" onClick={() => choose('photos')}>Photos</button>
        <button type="button" role="menuitem" onClick={() => choose('videos')}>Videos</button>
        <button type="button" role="menuitem" onClick={() => choose('record')}>Record Video</button>
        <button type="button" role="menuitem" onClick={() => choose('documents')}>Documents/Files</button>
        <button type="button" role="menuitem" onClick={() => choose('location')}>Location</button>
      </div>}
      <input ref={mediaInputRef} type="file" multiple accept={ACCEPT_MEDIA}
        onChange={selectFiles} disabled={!selectedChat || selectedChat.blocked || busy} style={{ display: 'none' }} />
      <input ref={documentInputRef} type="file" multiple accept={ACCEPT_DOCUMENTS}
        onChange={selectFiles} disabled={!selectedChat || selectedChat.blocked || busy} style={{ display: 'none' }} />
      {draft.length > 0 && <div className="attachment-preview" role="dialog" aria-label="Review attachments">
        <strong>Review attachments ({draft.length})</strong>
        <ul>{draft.map((file, index) => <li key={file.name + file.size + index}>{file.name} · {(file.size / 1048576).toFixed(2)} MB</li>)}</ul>
        <button type="button" onClick={() => setDraft([])} disabled={busy}>Cancel</button>
        <button type="button" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
      </div>}
    </div>
  );
}
