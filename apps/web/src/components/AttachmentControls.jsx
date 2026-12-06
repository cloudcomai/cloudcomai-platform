import React, { useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { optimizeImageForUpload } from '../utils/mediaOptimization';

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp', 'application/pdf', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']);
const ALLOWED_EXTENSIONS = new Set(['jpg','jpeg','png','webp','gif','mp4','mov','webm','3gp','pdf','txt','doc','docx','xls','xlsx','ppt','pptx']);
const ACCEPT = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/3gpp',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
].join(',');

export default function AttachmentControls({ selectedChat, apiBridge, onUploaded }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const openPicker = () => {
    if (!selectedChat || busy) return;
    inputRef.current?.click();
  };

  const upload = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file || !selectedChat || !apiBridge) return;

    if (file.size <= 0) {
      alert('The selected file is empty.');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      alert('File size cannot exceed 25 MB.');
      return;
    }

    const extension = String(file.name || '').split('.').pop().toLowerCase();
    if (!ALLOWED_TYPES.has(file.type) && !(file.type === '' && ALLOWED_EXTENSIONS.has(extension))) {
      alert('Unsupported file type. Choose an image, supported video, PDF, TXT, Word, Excel or PowerPoint file.');
      return;
    }

    setBusy(true);

    try {
      const form = new FormData();
      form.append('chat_id', String(selectedChat.id));
      const uploadFile = file.type.startsWith('image/') ? await optimizeImageForUpload(file) : file;
      form.append('file', uploadFile);
      // Attachments are protected by sender approval by default. The approval
      // action is handled inside the message bubble, not in the composer.
      form.append('download_policy', 'APPROVAL_REQUIRED');

      const result = await apiBridge(ApiRoute.UPLOAD_ATTACHMENT, {
        method: 'POST',
        body: form
      });

      if (!result?.message) {
        throw new Error('Attachment upload completed without a message response.');
      }

      onUploaded?.(result.message);
    } catch (err) {
      alert(err?.message || 'Unable to upload attachment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="attachment-control-group">
      <button
        type="button"
        className="composer-addon-btn attachment-picker-btn"
        onClick={openPicker}
        disabled={!selectedChat || selectedChat.blocked || busy}
        title={busy ? 'Uploading attachment...' : 'Attach image, video or document'}
        aria-label={busy ? 'Uploading attachment' : 'Attach image, video or document'}
      >
        {busy ? '…' : '📎'}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        onChange={upload}
        disabled={!selectedChat || selectedChat.blocked || busy}
        style={{ display: 'none' }}
      />
    </div>
  );
}
