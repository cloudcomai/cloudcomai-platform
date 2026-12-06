import React, { useEffect, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { fetchApiBlob } from '../services/platform';

export default function AttachmentActions({ attachment, message, user, apiBridge, onForward }) {
  const [status, setStatus] = useState(attachment?.download_status || '');
  const [requestId, setRequestId] = useState(attachment?.download_request_id || null);
  const [requestType, setRequestType] = useState(attachment?.download_request_type || 'DOWNLOAD');
  const [busy, setBusy] = useState(false);

  const isSender = Number(message?.sender_id) === Number(user?.id) || Number(message?.user_id) === Number(user?.id) || message?.mine === true;
  const policy = attachment?.download_policy || 'APPROVAL_REQUIRED';
  const groupDownloadBlocked = attachment?.group_download_blocked === true;
  const groupForwardBlocked = attachment?.group_forward_blocked === true;

  useEffect(() => {
    setStatus(attachment?.download_status || '');
    setRequestId(attachment?.download_request_id || null);
    setRequestType(attachment?.download_request_type || 'DOWNLOAD');
  }, [attachment?.download_status, attachment?.download_request_id, attachment?.download_request_type, attachment?.id]);

  useEffect(() => {
    if (!isSender || !attachment?.id || !apiBridge) return;
    let cancelled = false;
    const loadPendingRequest = async () => {
      try {
        const result = await apiBridge(ApiRoute.ATTACHMENT_REQUESTS, { method: 'GET', query: { chat_id: message?.chat_id || '' } });
        const request = (result?.requests || []).find(item => Number(item.attachment_id) === Number(attachment.id));
        if (!cancelled && request) {
          setRequestId(Number(request.request_id));
          setStatus(request.status);
        }
      } catch (err) {
        console.error('Unable to load attachment download request:', err);
      }
    };
    loadPendingRequest();
    return () => { cancelled = true; };
  }, [apiBridge, attachment?.id, isSender, message?.chat_id]);

  const download = async () => {
    setBusy(true);
    try {
      const blob = await fetchApiBlob(ApiRoute.ATTACHMENT, { id: attachment.id });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.name || 'attachment';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Unable to download attachment.');
    } finally {
      setBusy(false);
    }
  };

  const requestAccess = async requestType => {
    setRequestType(requestType);
    setBusy(true);
    try {
      const result = await apiBridge(ApiRoute.REQUEST_ATTACHMENT_DOWNLOAD, { method: 'POST', body: JSON.stringify({ attachment_id: Number(attachment.id), request_type: requestType }) });
      const nextStatus = result?.status || 'PENDING';
      if (nextStatus === 'APPROVED') {
        if (requestType === 'DOWNLOAD') await download();
        else onForward?.();
        return;
      }
      setStatus(nextStatus);
    } catch (err) {
      alert(err.message || 'Unable to request download.');
    } finally {
      setBusy(false);
    }
  };

  // A pending request is revalidated against the server. This lets an already-open
  // recipient chat recover as soon as the sender enables Trusted User, without
  // changing chat transport, message state, or the sender's approval controls.
  useEffect(() => {
    if (isSender || status !== 'PENDING' || !attachment?.id || !apiBridge) return undefined;
    let cancelled = false;
    const refreshAccess = async () => {
      try {
        const result = await apiBridge(ApiRoute.REQUEST_ATTACHMENT_DOWNLOAD, {
          method: 'POST',
          body: JSON.stringify({ attachment_id: Number(attachment.id), request_type: requestType || 'DOWNLOAD' })
        });
        if (!cancelled && result?.status === 'APPROVED') {
          setStatus('APPROVED');
          setRequestId(null);
        }
      } catch (err) {
        // Keep the pending state on transient failures; the next refresh can retry.
      }
    };
    refreshAccess();
    const timer = window.setInterval(refreshAccess, 10000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [apiBridge, attachment?.id, isSender, requestType, status]);

  const respond = async nextStatus => {
    if (!requestId) return;
    setBusy(true);
    try {
      const result = await apiBridge(ApiRoute.RESPOND_ATTACHMENT_DOWNLOAD, { method: 'POST', body: JSON.stringify({ request_id: Number(requestId), status: nextStatus }) });
      setStatus(result?.status || nextStatus);
      setRequestId(null);
    } catch (err) {
      alert(err.message || 'Unable to update download request.');
    } finally {
      setBusy(false);
    }
  };

  if (!attachment?.id) return null;
  if (isSender && requestId && status === 'PENDING') return <span style={{ display: 'inline-flex', gap: '5px' }}><button type="button" className="composer-addon-btn" onClick={() => respond('APPROVED')} disabled={busy}>Approve</button><button type="button" className="composer-addon-btn" onClick={() => respond('DENIED')} disabled={busy}>Deny</button></span>;
  if (isSender) return groupDownloadBlocked ? null : <button type="button" className="composer-addon-btn" onClick={download} disabled={busy}>Download</button>;
  // Re-check every recipient action with the API so revoked trust cannot be
  // mistaken for a cached local approval. Server-side group denials still win.
  if (status === 'APPROVED' || policy === 'ALLOW' || attachment?.sender_trusted === true || Number(attachment?.sender_trusted) === 1) return <span style={{ display: 'inline-flex', gap: '5px' }}>{!groupDownloadBlocked ? <button type="button" className="composer-addon-btn" onClick={() => requestAccess('DOWNLOAD')} disabled={busy}>Download</button> : null}{!groupForwardBlocked ? <button type="button" className="composer-addon-btn" onClick={() => requestAccess('FORWARD')} disabled={busy || !onForward}>Forward</button> : null}</span>;
  if (policy === 'VIEW_ONLY') return <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>View only</span>;
  if (status === 'PENDING') return <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Access request pending</span>;
  return <span style={{ display: 'inline-flex', gap: '5px' }}>{!groupDownloadBlocked ? <button type="button" className="composer-addon-btn" onClick={() => requestAccess('DOWNLOAD')} disabled={busy}>Download</button> : null}{!groupForwardBlocked ? <button type="button" className="composer-addon-btn" onClick={() => requestAccess('FORWARD')} disabled={busy || !onForward}>Forward</button> : null}</span>;
}
