import React, { useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { optimizeImageForUpload } from '../utils/mediaOptimization';
import { CHAT_ATTACHMENT_POLICY, validateAttachmentBatch } from '../utils/attachmentPolicy';

const MAX_FILE_SIZE = CHAT_ATTACHMENT_POLICY.maxFileBytes;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp']);
const ALLOWED_EXTENSIONS = new Set(['jpg','jpeg','png','webp','gif','mp4','mov','webm','3gp']);
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,video/3gpp';

export default function AttachmentControls({ selectedChat, apiBridge, onUploaded }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const openPicker = () => {
    if (!selectedChat || busy) return;
    inputRef.current?.click();
  };

  const upload = async event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!files.length || !selectedChat || !apiBridge) return;
    const batch = validateAttachmentBatch(files);
    if (!batch.accepted.length) {
      alert('No attachments fit the permitted file size, count and total batch limits. Select smaller files or fewer attachments.');
      return;
    }
    if (batch.excluded.length) {
      const excludedSize = batch.excluded.reduce((sum, item) => sum + Number(item.file?.size || 0), 0);
      alert('Attachment size/count limit exceeded. ' + batch.accepted.length + ' accepted; ' + batch.excluded.length + ' excluded (' + (excludedSize / 1048576).toFixed(2) + ' MB). The accepted files will be sent now. Select the excluded files in your next message.');
    }
    const acceptedFiles = batch.accepted;
    for (const file of acceptedFiles) {
      if (file.size <= 0) { alert(`${file.name || 'A selected file'} is empty.`); return; }
      if (file.size > MAX_FILE_SIZE) { alert('Each image or video must be 25 MB or smaller.'); return; }
      const extension = String(file.name || '').split('.').pop().toLowerCase();
      if (!ALLOWED_TYPES.has(file.type) && !(file.type === '' && ALLOWED_EXTENSIONS.has(extension))) {
        alert('Only images and videos can be attached to a media message.');
        return;
      }
    }

    setBusy(true);

    try {
      const form = new FormData();
      form.append('chat_id', String(selectedChat.id));
      for (const file of acceptedFiles) {
        const uploadFile = file.type.startsWith('image/') ? await optimizeImageForUpload(file) : file;
        form.append('files[]', uploadFile, uploadFile.name || file.name);
      }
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
        title={busy ? 'Uploading media...' : 'Attach images or videos'}
        aria-label={busy ? 'Uploading media' : 'Attach images or videos'}
      >
        {busy ? '…' : '📎'}
      </button>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        onChange={upload}
        disabled={!selectedChat || selectedChat.blocked || busy}
        style={{ display: 'none' }}
      />
    </div>
  );
}
