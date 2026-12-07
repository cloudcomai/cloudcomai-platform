import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Clock3, ShieldAlert, X } from 'lucide-react';

const GUIDES = [
  { id: 'message-delete', module: 'Chat', title: 'Message deletion window', reason: 'A message can be deleted for everyone only within the configured 8-hour window. After that, you can delete your copy for yourself; other participants may still see the message.', action: 'Use Delete for me when the everyone-delete window has expired.', duration: '8 hours from sending', category: 'time' },
  { id: 'public-links', module: 'Public Chats', title: 'Links and contact details', reason: 'Public Chat rooms restrict website links, email addresses and similar contact details to help reduce spam and unsafe promotions.', action: 'Remove the link or contact detail and send the remaining message.', category: 'content' },
  { id: 'group-permissions', module: 'Groups', title: 'Group permissions', reason: 'Some group actions are reserved for the owner or administrators. Your available actions depend on your role in that group.', action: 'Ask the group owner or an administrator if you need the action completed.', category: 'permission' },
  { id: 'moments-expiry', module: 'Moments', title: 'Moment expiry', reason: 'Moments are temporary posts and expire automatically according to the audience and expiry rules configured for Moments.', action: 'Create a new Moment if the previous one has expired.', duration: '36 hours', category: 'time' },
  { id: 'creator-video', module: 'Creator Clicks', title: 'Video upload limits', reason: 'Creator Clicks validates video duration and the number of videos allowed in a post before publication.', action: 'Trim the video to the current limit and keep the post within the allowed media count.', category: 'content' },
  { id: 'live-coming-soon', module: 'Creator Clicks', title: 'Live streaming is not available yet', reason: 'Live Streaming is a planned Creator Clicks capability and is not currently available.', action: 'You can continue using Following, Discover and My Channel.', category: 'unavailable' },
];

export function publishSmartGuidance(detail) {
  if (typeof window === 'undefined' || !detail || typeof detail !== 'object') return;
  window.dispatchEvent(new CustomEvent('cloudcomai:smart-guidance', { detail }));
}

export default function SmartGuidanceCenter({ onClose, embedded = false }) {
  const [notice, setNotice] = useState(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const receive = event => setNotice(event.detail || null);
    window.addEventListener('cloudcomai:smart-guidance', receive);
    return () => window.removeEventListener('cloudcomai:smart-guidance', receive);
  }, []);
  useEffect(() => {
    if (!notice?.expiresAt) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [notice?.expiresAt]);
  const remaining = useMemo(() => {
    if (!notice?.expiresAt) return '';
    const milliseconds = Math.max(0, new Date(notice.expiresAt).getTime() - now);
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return 'Restriction period has ended. Try again if the feature is still unavailable.';
    const total = Math.ceil(milliseconds / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours ? `Available in ${hours}h ${minutes}m` : minutes ? `Available in ${minutes}m ${seconds}s` : `Available in ${seconds}s`;
  }, [notice?.expiresAt, now]);

  const closeNotice = () => setNotice(null);
  return (
    <>
      {embedded ? (
        <section aria-label="Help and restrictions" style={{ border: '1px solid var(--border-color)', borderRadius: 12, padding: 14, marginTop: 12, color: 'var(--text-main)' }}>
          <h4 style={{ margin: '0 0 6px', display: 'flex', gap: 8, alignItems: 'center' }}><BookOpen size={18} /> Help & Restrictions</h4>
          <p style={{ margin: '0 0 12px', color: 'var(--text-muted)', fontSize: 13 }}>Understand feature limits, permissions and availability across CloudComAI.</p>
          {GUIDES.map(guide => (
            <details key={guide.id} style={{ borderTop: '1px solid var(--border-color)', padding: '10px 0' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{guide.module}: {guide.title}</summary>
              <p style={{ fontSize: 13, lineHeight: 1.5 }}>{guide.reason}</p>
              {guide.duration && <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Configured duration: {guide.duration}</p>}
              <p style={{ fontSize: 13 }}><strong>What you can do:</strong> {guide.action}</p>
            </details>
          ))}
        </section>
      ) : null}
      {notice && (
        <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeNotice(); }} style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(15,23,42,.55)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="smart-guidance-title" style={{ width: 'min(440px, 100%)', borderRadius: 16, background: 'var(--bg-primary, #fff)', color: 'var(--text-main, #172033)', padding: 20, boxShadow: '0 20px 60px rgba(0,0,0,.25)' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800 }}><ShieldAlert size={19} /> CloudComAI guidance</span>
              <button type="button" onClick={closeNotice} aria-label="Close guidance"><X size={18} /></button>
            </header>
            <h3 id="smart-guidance-title">{notice.title || 'This action is unavailable'}</h3>
            <p style={{ lineHeight: 1.55 }}>{notice.reason || 'This action is currently restricted by the feature rules.'}</p>
            {remaining && <p style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700 }}><Clock3 size={16} />{remaining}</p>}
            {notice.action && <p><strong>What you can do:</strong> {notice.action}</p>}
            {notice.learnMore && <a href={notice.learnMore}>Learn more</a>}
            <button type="button" onClick={closeNotice} style={{ display: 'block', width: '100%', marginTop: 16, minHeight: 42, border: 0, borderRadius: 10, background: 'var(--primary-color, #3157d5)', color: '#fff', fontWeight: 700 }}>Got it</button>
          </section>
        </div>
      )}
    </>
  );
}

export const SMART_GUIDANCE_CATALOG = GUIDES;
