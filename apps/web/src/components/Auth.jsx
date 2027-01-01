import React, { useRef, useState } from 'react';
import TermsModal from './TermsModal';
import PrivacyPolicyModal from './PrivacyPolicyModal';
import BrandLogo from './BrandLogo';
import { Camera } from 'lucide-react';
import { isPasswordResetToken } from '../utils/passwordRecovery';
import { getRememberedDeviceToken } from '../services/platform';
import { APP_BRAND } from '../brand.js';

export default function Auth({ onAuth, authApi, initialMode = 'login', resetToken = '', initialMessage = '', onPasswordReset, onNavigateHome, onModeChange }) {
  const [mode, setMode] = useState(initialMode);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', mobile: '', user_id: '', password: '', dob: '', gender: 'Male' });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(initialMessage);
  const [loading, setLoading] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState('');
  const [otpPurpose, setOtpPurpose] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const fileRef = useRef(null);

  const chooseAvatar = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Please choose an image file.');
    if (file.size > 2 * 1024 * 1024) return setError('Profile image must be 2 MB or smaller.');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setError('');
  };

  const submit = async e => {
    e.preventDefault();
    if (loading) return;
    if (mode === 'register' && !acceptedTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy.');
      return;
    }
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      let response;
      if (mode === 'register') {
        const result = await authApi.register({
          name: form.name,
          email: form.email,
          mobile: form.mobile,
          user_id: form.user_id,
          password: form.password,
          dob: form.dob,
          gender: form.gender
        });
        response = result.data;
        if (response?.mfa_required) { setOtpChallenge(response.challenge_id); setOtpPurpose('registration'); setOtpCode(''); setMode('verify'); setSuccess(response.message || 'Enter the verification code sent to your registered contacts.'); return; }
        if (!response?.user || !response?.token) throw new Error('Invalid response received from server');

        let nextUser = response.user;
        if (avatarFile) {
          const formData = new FormData();
          formData.append('type', 'user');
          formData.append('id', String(response.user.id));
          formData.append('image', avatarFile);
          const uploadResult = await authApi.uploadMedia(formData, {
            headers: { Authorization: `Bearer ${response.token}` }
          });
          const upload = uploadResult.data;
          nextUser = { ...nextUser, image_url: upload.image_url, image_version: upload.updated_at };
        }
        await onAuth(nextUser, response.token, response.device_token);
      } else if (mode === 'forgot') {
        if (!form.email.trim()) throw new Error('Enter your registered email, mobile number or User ID.');
        response = (await authApi.forgotPassword(form.email.trim())).data;
        setSuccess(response?.message || 'If the account exists, password reset instructions have been sent.');
      } else if (mode === 'verify') {
        if (!otpChallenge || !/^[0-9]{6}$/.test(otpCode)) throw new Error('Enter the six-digit verification code.');
        response = (await authApi.verifyOtp(otpChallenge, otpCode, otpPurpose)).data;
        if (!response?.user || !response?.token) throw new Error('Invalid response received from server');
        let nextUser = response.user;
        if (avatarFile && otpPurpose === 'registration') {
          const formData = new FormData(); formData.append('type', 'user'); formData.append('id', String(response.user.id)); formData.append('image', avatarFile);
          const uploadResult = await authApi.uploadMedia(formData, { headers: { Authorization: `Bearer ${response.token}` } });
          const upload = uploadResult.data; nextUser = { ...nextUser, image_url: upload.image_url, image_version: upload.updated_at };
        }
        await onAuth(nextUser, response.token);
      } else if (mode === 'reset') {
        if (!isPasswordResetToken(resetToken)) throw new Error('This reset link is missing or invalid. Request a new link below.');
        if ([...form.password].length < 8) throw new Error('Password must be at least 8 characters.');
        if (new TextEncoder().encode(form.password).length > 72) throw new Error('Password is too long. Use at most 72 bytes (72 plain English characters).');
        if (form.password !== confirmPassword) throw new Error('Passwords do not match.');
        response = (await authApi.resetPassword(resetToken, form.password)).data;
        setConfirmPassword('');
        setForm(prev => ({ ...prev, password: '' }));
        if (onPasswordReset) await onPasswordReset();
        else {
          setMode('login');
          setSuccess('Password updated. Sign in with your new password.');
        }
      } else {
        response = (await authApi.login(form.email, form.password, { deviceToken: getRememberedDeviceToken() })).data;
        if (response?.mfa_required) { setOtpChallenge(response.challenge_id); setOtpPurpose('first_login'); setOtpCode(''); setMode('verify'); setSuccess(response.message || 'Enter the verification code sent to your registered contacts.'); return; }
        if (!response?.user || !response?.token) throw new Error('Invalid response received from server');
        await onAuth(response.user, response.token);
      }
    } catch (err) {
      const message = err?.code === 'NETWORK_ERROR'
        ? 'Unable to connect to the server. Please try again.'
        : mode === 'reset' && err?.status === 400
          ? (/expired/i.test(err.message || '')
            ? 'This password reset link has expired. Please request a new one.'
            : 'This reset link is invalid or has already been used.')
          : err?.status >= 500
            ? 'The server could not update your password right now. Please try again.'
            : err.message || 'Unable to complete your request. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = nextMode => {
    if (loading) return;
    setError('');
    setSuccess('');
    setAvatarFile(null);
    setAvatarPreview('');
    setConfirmPassword('');
    setForm(prev => ({ ...prev, password: '' }));
    setMode(nextMode);
    onModeChange?.(nextMode);
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        {onNavigateHome && <button type="button" className="auth-home-link" disabled={loading} onClick={onNavigateHome}>← Back to home</button>}
        <div className="brand center auth-brand">
          <BrandLogo variant="dark" className="auth-brand-image" />
        </div>
        <h1>{mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : mode === 'verify' ? 'Verify your account' : 'Choose a new password'}</h1>
        {mode === 'forgot' && <p>We’ll send a link to your account’s registered email address. Open it in your browser to choose a new password, then sign in on web or mobile.</p>}
        {mode === 'reset' && <p>Reset links expire after 30 minutes. Choose a password with at least 8 characters.</p>}
        {mode === 'verify' && <p>Enter the six-digit code sent to your registered email and mobile number.</p>}
        {mode === 'reset' && !isPasswordResetToken(resetToken) && <div className="error" role="alert">This reset link is missing or invalid. Request a new link below.</div>}

        <form onSubmit={submit}>
          <fieldset disabled={loading} style={{ border: 0, padding: 0, margin: 0, display: 'contents' }}>
          {mode === 'verify' && <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="Six-digit verification code" value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}/>}
          {mode === 'register' && <>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0 4px' }}>
              <button type="button" onClick={() => fileRef.current?.click()} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} aria-label="Choose profile image (optional)">
                <div className="avatar-frame" style={{ width: 82, height: 82, position: 'relative' }}>
                  {avatarPreview ? <img src={avatarPreview} alt="Profile preview" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : <div className="avatar-placeholder" style={{ fontSize: 28 }}>{form.name?.[0] || 'U'}</div>}
                  <span style={{ position: 'absolute', right: -2, bottom: -2, background: 'var(--primary-color)', color: '#fff', width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center' }}><Camera size={15}/></span>
                </div>
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={chooseAvatar} />
            </div>
            <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-light)', marginBottom: '12px' }}>Profile image (optional, max 2 MB)</div>
            <input required placeholder="Full name" value={form.name} onChange={e => setForm({...form, name:e.target.value})}/>
            <input placeholder={`${APP_BRAND.name} User ID`} value={form.user_id} onChange={e => setForm({...form, user_id:e.target.value})}/>
            <input type="date" required value={form.dob} onChange={e => setForm({...form, dob:e.target.value})}/>
            <select value={form.gender} onChange={e => setForm({...form, gender:e.target.value})}><option value="Male">Male</option><option value="Female">Female</option></select>
            <input required placeholder="Mobile number" value={form.mobile} onChange={e => setForm({...form, mobile:e.target.value})}/>
          </>}

          {mode !== 'reset' && mode !== 'verify' && <input required placeholder={mode === 'forgot' ? 'Registered email, mobile or User ID' : 'Email, mobile or User ID'} value={form.email} onChange={e => setForm({...form, email:e.target.value})}/>} 
          {(mode === 'login' || mode === 'register') && <input required type="password" placeholder="Password" value={form.password} onChange={e => setForm({...form, password:e.target.value})}/>} 
          {mode === 'reset' && <>
            <input required type="password" autoComplete="new-password" minLength="8" placeholder="New password" aria-label="New password" value={form.password} onChange={e => setForm({...form, password:e.target.value})}/>
            <input required type="password" autoComplete="new-password" minLength="8" placeholder="Confirm new password" aria-label="Confirm new password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}/>
          </>}

          {mode === 'register' && <div className="terms-checkbox"><label>
            <input type="checkbox" checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)}/>
            <span>I agree to <button type="button" className="terms-link" onClick={() => setShowTerms(true)}>Terms & Conditions</button> and <button type="button" className="terms-link" onClick={() => setShowPrivacy(true)}>Privacy Policy</button></span>
          </label></div>}

          {error && <div className="error" role="alert">{error}</div>}
          {success && <div className="success" role="status">{success}</div>}
          <button type="submit" className="primary wide" disabled={loading || (mode === 'reset' && !isPasswordResetToken(resetToken))}>{loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : mode === 'register' ? 'Register' : mode === 'forgot' ? 'Send Reset Instructions' : mode === 'verify' ? 'Verify Code' : 'Update Password'}</button>
          </fieldset>
        </form>

        {mode === 'login' && <button type="button" className="link" onClick={() => switchMode('forgot')}>Forgot Password?</button>}
        {mode === 'forgot' && <button type="button" className="link" onClick={() => switchMode('login')}>Back to Sign In</button>}
        {mode === 'reset' && <button type="button" className="link" onClick={() => switchMode('login')}>Back to Sign In</button>}
        {mode === 'reset' && <button type="button" className="link" onClick={() => switchMode('forgot')}>Request a new reset link</button>}
        {mode === 'verify' && <button type="button" className="link" onClick={() => { setMode(otpPurpose === 'registration' ? 'register' : 'login'); setOtpChallenge(''); setOtpCode(''); setSuccess(''); setError(''); }}>Back</button>}
        {mode !== 'forgot' && mode !== 'reset' && mode !== 'verify' && <button type="button" className="link" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? "Don't have an account? Register" : 'Already have an account? Sign In'}</button>}

        {showTerms && <TermsModal onClose={() => setShowTerms(false)}/>} 
        {showPrivacy && <PrivacyPolicyModal onClose={() => setShowPrivacy(false)}/>} 
      </div>
    </div>
  );
}
