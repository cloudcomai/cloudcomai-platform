import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import {
  ActivityIndicator,
  Appearance,
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  Switch,
  useWindowDimensions,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
} from 'react-native';
import { createPollingMessageTransport, createReadTracker, formatMessageTimestamp, mergeMessageBatch } from '@cloudcomai/chat-core';
import MomentsScreen from './src/components/MomentsScreen';
import CreatorClicksScreen from './src/components/CreatorClicksScreen';
import { extractFirstEmojiGrapheme } from './src/utils/momentReaction';

const chatFontColorCache = new Map();
const isDarkThemeColor = value => {
  const match = String(value || '').match(/^#([0-9a-f]{6})$/i);
  if (!match) return Appearance.getColorScheme() === 'dark';
  const number = parseInt(match[1], 16);
  const r = (number >> 16) & 255, g = (number >> 8) & 255, b = number & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 120;
};
const CHAT_FONT_COLORS = [
  { key: 'default', label: 'Default', light: '#172033', dark: '#f1f5f9' },
  { key: 'blue', label: 'Blue', light: '#1d4ed8', dark: '#93c5fd' },
  { key: 'green', label: 'Green', light: '#047857', dark: '#6ee7b7' },
  { key: 'purple', label: 'Purple', light: '#6d28d9', dark: '#c4b5fd' },
  { key: 'pink', label: 'Pink', light: '#be185d', dark: '#f9a8d4' },
  { key: 'orange', label: 'Orange', light: '#c2410c', dark: '#fdba74' },
  { key: 'red', label: 'Red', light: '#b91c1c', dark: '#fca5a5' },
  { key: 'teal', label: 'Teal', light: '#0f766e', dark: '#5eead4' },
];
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as ScreenCapture from 'expo-screen-capture';
import MediaMessage from './src/components/MediaMessage';
import PollEditModal from './src/components/PollEditModal';
import MediaComposer from './src/components/MediaComposer';
import PrivacySettings from './src/components/PrivacySettings';
import AccountTools from './src/components/AccountTools';
import ContactAvatar from './src/components/ContactAvatar';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { apiClient, mediaUrl, platformApi, sessionManager, subscribeToSessionExpiration, getRememberedDeviceToken, saveRememberedDeviceToken, clearRememberedDeviceToken } from './src/services/platform';
import { useAttachmentUpload } from './src/hooks/useAttachmentUpload';
import { isAppLockEnabled, verifyAppLockPin } from './src/services/appLock';
import { isAppLockResumeSuppressed, withAppLockExternalActivity } from './src/utils/appLockActivity';
import { getLastNotificationResponse, getNotificationPreferences, rememberDeviceToken, forgetDeviceToken, setApplicationBadge, requestNotificationPermission, setNotificationPreferences, subscribeToNotificationResponses } from './src/services/notifications';
import { useMessagingStore } from './src/hooks/useMessagingStore';
import MobileMenu from './src/components/MobileMenu';
import { ContactsList, NotificationsList } from './src/components/MobileDashboardLists';
import PublicChatsList from './src/components/PublicChatsList';
import GroupManagement from './src/components/GroupManagement';
import PublicChatManagement from './src/components/PublicChatManagement';
import UserProfileModal from './src/components/UserProfileModal';
import ChatThemeSettings from './src/components/ChatThemeSettings';
import { getChatThemeSettings, resolveChatTheme } from './src/services/chatTheme';
import { readableMessageColor } from './src/services/chatThemeDefinitions';

const homeChatCache = new Map();

const normalizeChats = (items, isGroup) => (items || []).map(chat => ({
  ...chat,
  id: Number(chat.id),
  isGroup,
}));

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpPurpose, setOtpPurpose] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [userId, setUserId] = useState('');
  const [userIdTouched, setUserIdTouched] = useState(false);
  const userIdFormatValid = /^[A-Za-z0-9]{4,20}$/.test(userId);
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const persistAuthenticatedSession = async data => {
    if (!data?.token || !data?.user) throw new Error('Invalid authentication response.');
    const session = { token: data.token, user: data.user };
    if (data.device_token) await saveRememberedDeviceToken(data.device_token);
    await sessionManager.setSession(session);
    onAuthenticated(session);
  };

  const login = async () => {
    if (!identifier.trim() || !password || busy) return;
    setBusy(true);
    setError('');
    try {
      const deviceToken = await getRememberedDeviceToken();
      const { data } = await platformApi.login(identifier.trim(), password, { deviceToken });
      if (data?.mfa_required) { setOtpChallenge(data.challenge_id); setOtpPurpose('first_login'); setOtpCode(''); setMode('verify'); setSuccess(data.message || 'Enter the verification code sent to your registered contacts.'); return; }
      await persistAuthenticatedSession(data);
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const register = async () => {
    if (busy) return;
    if (!name.trim()) { setError('Full name is required.'); return; }
    if (userId.trim() && !/^[A-Za-z0-9]{4,20}$/.test(userId.trim())) { setError('CloudComAI User ID must be 4–20 characters and contain only letters and numbers.'); return; }
    if (!email.trim() && !mobile.trim() && !userId.trim()) { setError('Email, mobile number or CloudComAI User ID is required.'); return; }
    if (!dob.trim()) { setError('Date of birth is required in YYYY-MM-DD format.'); return; }
    if (password.length < 8) { setError('Password must contain at least 8 characters.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }

    setBusy(true);
    setError('');
    try {
      const { data } = await platformApi.register({
        name: name.trim(),
        user_id: userId.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        mobile: mobile.trim(),
        dob: dob.trim(),
        gender,
        password,
      });
      if (data?.mfa_required) { setOtpChallenge(data.challenge_id); setOtpPurpose('registration'); setOtpCode(''); setMode('verify'); setSuccess(data.message || 'Enter the verification code sent to your registered contacts.'); return; }
      await persistAuthenticatedSession(data);
    } catch (registerError) {
      setError(registerError.message || 'Unable to create your account.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    if (!otpChallenge || !/^\d{6}$/.test(otpCode) || busy) { setError('Enter the six-digit verification code.'); return; }
    setBusy(true); setError('');
    try {
      const { data } = await platformApi.verifyOtp(otpChallenge, otpCode, otpPurpose);
      await persistAuthenticatedSession(data);
    } catch (verifyError) { setError(verifyError.message || 'Unable to verify the code.'); }
    finally { setBusy(false); }
  };

  const forgotPassword = async () => {
    if (busy) return;
    if (!identifier.trim()) { setError('Enter your registered email, mobile number or User ID.'); return; }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await platformApi.forgotPassword(identifier.trim());
      setSuccess(data?.message || 'If your account has an email address, reset instructions will be sent. Check your inbox and spam folder.');
    } catch (recoveryError) {
      setError(recoveryError.message || 'Unable to request a password reset. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const changeMode = nextMode => {
    if (busy) return;
    setMode(nextMode);
    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  return (
    <SafeAreaView style={styles.loginPage} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#eef2ff" />
      <KeyboardAvoidingView
        style={styles.authKeyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        enabled
      >
        <ScrollView
          contentContainerStyle={styles.authScroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.loginCard}>
            <Image source={require('./assets/splash-logo.png')} style={styles.authLogo} resizeMode="contain" />
            <Text style={styles.title}>{mode === 'login' ? 'Welcome back' : mode === 'forgot' ? 'Reset your password' : mode === 'verify' ? 'Verify your account' : 'Create your account'}</Text>
            <Text style={styles.subtitle}>
              {mode === 'login'
                ? 'Sign in once and CloudComAI will keep you signed in securely on this device.'
                : mode === 'forgot' ? 'We’ll email a reset link to your registered address. Open it in your browser, choose a new password, then return here to sign in.'
                : mode === 'verify' ? 'Enter the six-digit code sent to your registered email and mobile number.' : 'Create your CloudComAI account to start secure conversations.'}
            </Text>

            {mode === 'verify' ? (
              <TextInput style={styles.input} value={otpCode} onChangeText={value => setOtpCode(value.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'} textContentType="oneTimeCode" maxLength={6} placeholder="Six-digit verification code" placeholderTextColor="#7f8aa3" accessibilityLabel="Six-digit verification code" onSubmitEditing={verifyOtp} />
            ) : mode === 'login' ? (
              <>
                <TextInput style={styles.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} placeholder="Email, phone or username" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="Password" placeholderTextColor="#7f8aa3" onSubmitEditing={login} />
                <Pressable style={styles.showPasswordRow} onPress={() => setShowPassword(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: showPassword }} accessibilityLabel="Show password">
                  <View style={[styles.showPasswordCheckbox, showPassword && styles.showPasswordCheckboxChecked]}>{showPassword ? <Text style={styles.showPasswordCheckmark}>✓</Text> : null}</View>
                  <Text style={styles.showPasswordText}>Show password</Text>
                </Pressable>
                <View style={styles.rememberRow}>
                  <Text style={styles.rememberCheck}>✓</Text>
                  <Text style={styles.rememberText}>Keep me signed in on this device</Text>
                </View>
              </>
            ) : mode === 'forgot' ? (
              <TextInput style={styles.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} editable={!busy} placeholder="Registered email, mobile or User ID" placeholderTextColor="#7f8aa3" accessibilityLabel="Registered email, mobile or User ID" onSubmitEditing={forgotPassword} />
            ) : (
              <>
                <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={userId} onChangeText={value => { setUserId(value); setUserIdTouched(true); }} autoCapitalize="none" autoCorrect={false} maxLength={20} placeholder="CloudComAI User ID (e.g. test1234)" placeholderTextColor="#7f8aa3" accessibilityLabel="CloudComAI User ID, 4 to 20 letters and numbers" />
                <Text style={styles.userIdHint}>Use 4–20 letters and numbers only, e.g. test1234.</Text>
                {userIdTouched && userId.length > 0 && !userIdFormatValid ? <Text style={styles.error} accessibilityLiveRegion="polite">User ID must be 4–20 characters and contain letters and numbers only.</Text> : null}
                <TextInput style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="Email address" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={mobile} onChangeText={setMobile} keyboardType="phone-pad" placeholder="Mobile number" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={dob} onChangeText={setDob} autoCapitalize="none" placeholder="Date of birth (YYYY-MM-DD)" placeholderTextColor="#7f8aa3" />
                <View style={styles.genderRow}>
                  {['Male', 'Female'].map(value => (
                    <Pressable key={value} style={[styles.genderButton, gender === value && styles.genderButtonActive]} onPress={() => setGender(value)}>
                      <Text style={[styles.genderButtonText, gender === value && styles.genderButtonTextActive]}>{value}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="Password (minimum 8 characters)" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showPassword} placeholder="Confirm password" placeholderTextColor="#7f8aa3" onSubmitEditing={register} />
                <Pressable style={styles.showPasswordRow} onPress={() => setShowPassword(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: showPassword }} accessibilityLabel="Show password">
                  <View style={[styles.showPasswordCheckbox, showPassword && styles.showPasswordCheckboxChecked]}>{showPassword ? <Text style={styles.showPasswordCheckmark}>✓</Text> : null}</View>
                  <Text style={styles.showPasswordText}>Show password</Text>
                </Pressable>
              </>
            )}

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {success ? <Text style={styles.success} accessibilityLiveRegion="polite">{success}</Text> : null}
            <Pressable style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]} onPress={mode === 'login' ? login : mode === 'forgot' ? forgotPassword : mode === 'verify' ? verifyOtp : register} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Send reset instructions' : mode === 'verify' ? 'Verify code' : 'Register'}</Text>}
            </Pressable>

            {mode === 'verify' && <Pressable style={styles.authSwitchRow} disabled={busy} onPress={() => { setMode(otpPurpose === 'registration' ? 'register' : 'login'); setOtpChallenge(null); setOtpCode(''); setError(''); setSuccess(''); }}><Text style={styles.authSwitchLink}>Back</Text></Pressable>}
            {mode === 'login' && <Pressable style={styles.authSwitchRow} disabled={busy} onPress={() => changeMode('forgot')}><Text style={styles.authSwitchLink}>Forgot password?</Text></Pressable>}

            {mode !== 'verify' && <View style={styles.authSwitchRow}>
              <Text style={styles.authSwitchText}>{mode === 'login' ? "Don't have an account?" : 'Already have an account?'}</Text>
              <Pressable disabled={busy} onPress={() => changeMode(mode === 'login' ? 'register' : 'login')}>
                <Text style={styles.authSwitchLink}>{mode === 'login' ? 'Register' : 'Sign in'}</Text>
              </Pressable>
            </View>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const parseEditTimestamp = value => {
  const raw = String(value || '').trim();
  if (!raw) return NaN;
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  return Date.parse(/[zZ]|[+-]\\d{2}:?\\d{2}$/.test(normalized) ? normalized : `${normalized}Z`);
};

function ChatDetail({ chat, user, onBack, onDeleted, messaging, localMessages, localMessageError, deliveredMessage, themeSettings, privacySettings, initialMessageId = null, onInitialMessageHandled }) {
  const { width: windowWidth } = useWindowDimensions();
  const headerAvatarSize = windowWidth < 360 ? 32 : 36;
  const [messages, setMessages] = useState([]);
  const [composer, setComposer] = useState('');
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionCandidates, setMentionCandidates] = useState([]);
  const [mentionUsers, setMentionUsers] = useState([]);
  const [mentionRecipientsLoading, setMentionRecipientsLoading] = useState(false);
  const [mentionRecipientsLoadFailed, setMentionRecipientsLoadFailed] = useState(false);
  const mentionChatEnabled = Boolean(chat?.isGroup || chat?.type === 'group' || chat?.type === 'public' || chat?.isPublic);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const sendInProgress = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const cursorRef = useRef(0);
  const oldestMessageIdRef = useRef(0);
  const hasMoreOlderRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const olderLoadThreshold = 450;
  const listRef = useRef(null);
  const composerInputRef = useRef(null);
  const keyboardVisibleRef = useRef(false);
  const [visibleMessageIds, setVisibleMessageIds] = useState(() => new Set());
  const onMessageViewabilityChanged = useRef(({ viewableItems }) => {
    setVisibleMessageIds(new Set(viewableItems.map(({ item }) => Number(item.id))));
  }).current;
  const messageViewabilityConfig = useRef({ itemVisiblePercentThreshold: 10, minimumViewTime: 250 }).current;
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => { keyboardVisibleRef.current = true; });
    const hide = Keyboard.addListener('keyboardDidHide', () => { keyboardVisibleRef.current = false; });
    return () => { show.remove(); hide.remove(); };
  }, []);
  const atBottomRef = useRef(true);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const privacy = privacySettings || { media_auto_download: false };
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [pollEditMessage, setPollEditMessage] = useState(null);
  const [groupManagementOpen, setGroupManagementOpen] = useState(false);
  const [groupName, setGroupName] = useState(chat.name || 'Group');
  const [groupOwnerId, setGroupOwnerId] = useState(chat.owner_id);
  const [muted, setMuted] = useState(Boolean(chat.notifications_muted));
  const [fontColor, setFontColor] = useState('default');
  const [fontColorOpen, setFontColorOpen] = useState(false);
  const [fontColorSaving, setFontColorSaving] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [publicManageOpen, setPublicManageOpen] = useState(false);
  const [attachmentDraft, setAttachmentDraft] = useState(null);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [pollMenuVisible, setPollMenuVisible] = useState(false);
  const [momentsOpen, setMomentsOpen] = useState(false);
  const [momentsTargetStoryId, setMomentsTargetStoryId] = useState(null);
  const [momentsTargetReactionEmoji, setMomentsTargetReactionEmoji] = useState('');
  const searchActive = searchOpen && query.trim().length > 0;
  const baseTheme = resolveChatTheme(themeSettings, Appearance.getColorScheme());
  const customAccent = themeSettings?.accentColor || baseTheme.colors.accent;
  const theme = { ...baseTheme, colors: { ...baseTheme.colors, accent: customAccent, outgoing: themeSettings?.accentColor || baseTheme.colors.outgoing } };
  const selectedFontColor = CHAT_FONT_COLORS.find(option => option.key === fontColor) || CHAT_FONT_COLORS[0];
  const isDarkChatTheme = isDarkThemeColor(theme.colors.background);
  const fontColorValue = isDarkChatTheme ? selectedFontColor.dark : selectedFontColor.light;
  const saveFontColor = async key => {
    const previous = fontColor;
    setFontColor(key);
    setFontColorSaving(true);
    try {
      await apiClient.request(ApiRoute.CHAT_FONT_COLOR, { method: 'PUT', body: { font_color: key } });
      chatFontColorCache.set(String(user?.id || ''), key);
      setFontColorOpen(false);
    } catch (saveError) {
      setFontColor(previous);
      Alert.alert('Unable to save message color', saveError.message || 'Please try again.');
    } finally { setFontColorSaving(false); }
  };
  useEffect(() => {
    let cancelled = false;
    const cacheKey = String(user?.id || '');
    if (chatFontColorCache.has(cacheKey)) { setFontColor(chatFontColorCache.get(cacheKey)); return () => { cancelled = true; }; }
    apiClient.request(ApiRoute.CHAT_FONT_COLOR, { method: 'GET' })
      .then(({ data }) => { if (!cancelled) { const value = data?.font_color || 'default'; setFontColor(value); chatFontColorCache.set(cacheKey, value); } })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id]);
  const openPollComposer = () => { if (chat.isGroup && !chat.blocked) setPollMenuVisible(true); };

  useEffect(() => { setComposer(messaging?.snapshot().drafts[String(chat.id)] || ''); }, [messaging, chat.id]);
  useEffect(() => { if (Number(deliveredMessage?.chat_id) === Number(chat.id)) setMessages(current => mergeMessageBatch(current, [deliveredMessage]).messages); }, [deliveredMessage, chat.id]);
  const messagingRef = useRef(messaging); messagingRef.current = messaging;
  const changeComposer = value => {
    const next = typeof value === 'function' ? value(composer) : value;
    setComposer(next);
    if (!editing && messaging) messaging.saveDraft(chat.id, next).catch(e => setError(e.message));
  };
  const handleComposerInput = value => {
    changeComposer(value);
    setMentionUsers(current => current.filter(item => String(value).includes('@' + item.username)));
    const match = String(value).match(/@([a-zA-Z0-9_.-]*)$/);
    setMentionQuery(mentionChatEnabled && match ? match[1] : null);
  };
  const chooseMention = candidate => {
    const username = String(candidate.username || candidate.id);
    const next = String(composer).replace(/@([a-zA-Z0-9_.-]*)$/, '@' + username + ' ');
    changeComposer(next);
    setMentionUsers(current => current.some(item => Number(item.id) === Number(candidate.id)) ? current : [...current, { id: Number(candidate.id), username, name: candidate.name || '' }]);
    setMentionQuery(null);
    setMentionCandidates([]);
  };
  useEffect(() => {
    if (!mentionChatEnabled || mentionQuery === null) { setMentionCandidates([]); return undefined; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await platformApi.searchMentionCandidates(Number(chat.id), mentionQuery);
        if (!cancelled) setMentionCandidates(data?.candidates || []);
      } catch { if (!cancelled) setMentionCandidates([]); }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [mentionChatEnabled, mentionQuery, chat.id]);
  useEffect(() => {
    let cancelled = false;
    if (!editing?.id || !mentionChatEnabled) { setMentionUsers([]); setMentionRecipientsLoading(false); setMentionRecipientsLoadFailed(false); return undefined; }
    setMentionRecipientsLoading(true); setMentionRecipientsLoadFailed(false);
    platformApi.listMessageMentions(Number(editing.id)).then(({ data }) => {
      if (!cancelled) setMentionUsers((data?.mention_recipients || []).map(item => ({ id: Number(item.id), username: String(item.username || item.id), name: item.name || '' })));
    }).catch(() => { if (!cancelled) { setMentionUsers([]); setMentionRecipientsLoadFailed(true); } })
      .finally(() => { if (!cancelled) setMentionRecipientsLoading(false); });
    return () => { cancelled = true; };
  }, [editing?.id, mentionChatEnabled]);
  const pendingMessageScrollRef = useRef(null);
  const highlightMessage = id => {
    setHighlightedMessageId(id);
    setTimeout(() => setHighlightedMessageId(current => current === id ? null : current), 2200);
  };
  const scrollToMessage = (messageId, list = messages) => {
    const id = Number(messageId);
    const index = list.findIndex(item => Number(item.id) === id);
    if (index < 0) return false;
    if (list === messages) {
      requestAnimationFrame(() => listRef.current?.scrollToIndex?.({ index, animated: true, viewPosition: 0.5 }));
    } else {
      // The FlatList still has the previous data until React commits setMessages.
      // Defer the jump until the updated message array has rendered.
      pendingMessageScrollRef.current = id;
    }
    highlightMessage(id);
    return true;
  };
  useEffect(() => {
    const id = pendingMessageScrollRef.current;
    if (!id) return;
    const index = messages.findIndex(item => Number(item.id) === Number(id));
    if (index < 0) return;
    pendingMessageScrollRef.current = null;
    requestAnimationFrame(() => listRef.current?.scrollToIndex?.({ index, animated: true, viewPosition: 0.5 }));
  }, [messages]);
  const navigateToMessage = async messageId => {
    const id = Number(messageId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      setError('This mention does not contain a valid message reference. You can return to Mentions and try another item.');
      return false;
    }
    if (scrollToMessage(id)) return true;
    setLoading(true);
    setError('');
    try {
      const { data } = await platformApi.getMessageContext(Number(chat.id), id);
      const contextMessages = Array.isArray(data?.messages) ? data.messages : [];
      const merged = mergeMessageBatch(messages, contextMessages).messages;
      if (!merged.some(item => Number(item.id) === id)) {
        throw new Error('The original message is unavailable, deleted, expired, or no longer visible to your account.');
      }
      pendingMessageScrollRef.current = id;
      setMessages(merged);
      highlightMessage(id);
      return true;
    } catch (e) {
      setError(e?.message || 'Unable to open this mention. Return to Mentions and try again.');
      return false;
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!initialMessageId) return;
    let active = true;
    (async () => {
      try {
        await navigateToMessage(initialMessageId);
      } finally {
        if (active) onInitialMessageHandled?.();
      }
    })();
    return () => { active = false; };
  }, [initialMessageId, chat.id]);
  const toggleSaved = async item => {
    try { if (item.saved) await platformApi.unsaveMessage(item.id); else await platformApi.saveMessage(item.id); setMessages(current => current.map(message => Number(message.id) === Number(item.id) ? { ...message, saved: !item.saved } : message)); }
    catch (e) { setError(e.message); }
  };
  const readTracker = useRef(null);
  useEffect(() => {
    const tracker = createReadTracker({ send: through => platformApi.updateChatNotificationState(chat.id, { mark_read: true, last_read_message_id: through }), onRead: result => setApplicationBadge(result.data.unread_count) });
    readTracker.current = tracker;
    return () => tracker.dispose();
  }, [chat.id]);
  const markVisibleRead = () => {
    if (AppState.currentState !== 'active' || groupManagementOpen || profileOpen || searchActive || !atBottomRef.current) return;
    readTracker.current?.mark(messages.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0));
  };
  useEffect(() => {
    const frame = requestAnimationFrame(markVisibleRead);
    const timer = setInterval(markVisibleRead, 15000);
    const subscription = AppState.addEventListener('change', markVisibleRead);
    return () => { cancelAnimationFrame(frame); clearInterval(timer); subscription.remove(); };
  }, [messages, searchActive, groupManagementOpen, profileOpen]);

  useEffect(() => {
    // Keep native capture protection enabled for the lifetime of this chat screen.
    // On Android, expo-screen-capture applies FLAG_SECURE so screenshots and recordings
    // are blocked/redacted by the OS. iOS cannot block user-initiated screenshots.
    const captureProtectionKey = `chat-${chat.id}`;
    ScreenCapture.preventScreenCaptureAsync(captureProtectionKey).catch(() => {});
    return () => {
      ScreenCapture.allowScreenCaptureAsync(captureProtectionKey).catch(() => {});
    };
  }, [chat.id]);

  useEffect(() => {
    // Android 13 and older require broad gallery access for detection; do not request it solely for this feature.
    if (Platform.OS !== 'ios' && !(Platform.OS === 'android' && Number(Platform.Version) >= 34)) return undefined;
    let lastCapture = 0;
    const subscription = ScreenCapture.addScreenshotListener(async () => {
      if (AppState.currentState !== 'active' || chat.blocked || Date.now() - lastCapture < 10000) return;
      lastCapture = Date.now();
      try {
        const { data } = await platformApi.reportScreenshot(chat.id);
        Alert.alert('Screenshot detected', data.notified_users ? 'Chat participants with screenshot alerts enabled have been notified.' : 'Screenshot detected in this conversation.');
      } catch { Alert.alert('Screenshot detected', 'Unable to notify participants.'); }
    });
    return () => subscription.remove();
  }, [chat.id, chat.blocked]);

  useEffect(() => {
    if (!searchActive) return undefined;
    let active = true;
    const controller = new AbortController();
    setSearchStatus('Searching…');
    const timer = setTimeout(async () => {
      try {
        const { data } = await platformApi.searchMessages(chat.id, query.trim(), { signal: controller.signal });
        if (active) { setResults(data.messages || []); setSearchStatus(`${data.messages?.length || 0} results (up to 100)`); }
      } catch (error) { if (active) { setResults([]); setSearchStatus(error.message); } }
    }, 300);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [chat.id, query, searchActive, messages]);

  const loadOlderMessages = useCallback(async () => {
    const beforeId = oldestMessageIdRef.current;
    if (!beforeId || !hasMoreOlderRef.current || loadingOlderRef.current || searchActive) return;
    loadingOlderRef.current = true;
    try {
      const { data } = await platformApi.listMessages(chat.id, 0, { query: { before_id: beforeId } });
      const older = Array.isArray(data.messages) ? data.messages : [];
      if (older.length) {
        setMessages(current => mergeMessageBatch(current, older).messages);
        oldestMessageIdRef.current = Number(data.oldest_message_id || older[0]?.id || beforeId);
      }
      hasMoreOlderRef.current = Boolean(data.has_more_older);
    } catch (olderError) {
      setError(olderError.message || 'Unable to load older messages.');
    } finally {
      loadingOlderRef.current = false;
    }
  }, [chat.id, searchActive]);

  useEffect(() => {
    cursorRef.current = 0;
    oldestMessageIdRef.current = 0;
    hasMoreOlderRef.current = false;
    loadingOlderRef.current = false;
    setMessages([]);
    let syncedAt = '';
    let syncFromId = 1;
    const shownAlerts = new Set();
    const transport = createPollingMessageTransport({
      intervalMs: Number(process.env.EXPO_PUBLIC_MESSAGE_POLL_INTERVAL_MS || 5000),
      getCursor: () => cursorRef.current,
      fetchMessages: async (afterId, options) => {
        const { data } = await platformApi.listMessages(chat.id, afterId, { ...options, query: { sync_from_id: syncFromId, updated_after: syncedAt } });
        if (!afterId && data.messages?.length) {
          syncFromId = Number(data.messages[0].id);
          oldestMessageIdRef.current = Number(data.oldest_message_id || data.messages[0].id);
          hasMoreOlderRef.current = Boolean(data.has_more_older);
        }
        syncedAt = data.synced_at || syncedAt;
        return data;
      },
      onMessages: incoming => {
        messagingRef.current?.acknowledge(incoming.messages || []).catch(e => setError(e.message));
        setLoading(false);
        for (const item of incoming.screenshot_alerts || []) {
          if (!shownAlerts.has(item.id)) { shownAlerts.add(item.id); Alert.alert('Screenshot alert', item.body); }
        }
        setMessages(current => {
          const result = mergeMessageBatch(current, incoming);
          cursorRef.current = (incoming.messages || incoming).reduce((max, item) => Math.max(max, Number(item.id || 0)), cursorRef.current);
          return result.changed ? result.messages : current;
        });
      },
      onError: syncError => { setLoading(false); setError(syncError.message || 'Unable to synchronize messages.'); },
    });
    const handleAppState = nextState => {
      if (nextState === 'active') transport.start();
      else transport.stop();
    };
    const subscription = AppState.addEventListener('change', handleAppState);
    transport.start();
    return () => { subscription.remove(); transport.stop(); };
  }, [chat.id]);

  const onMediaMessage = message => {
    if (!message) return;
    setMessages(current => {
      const result = mergeMessageBatch(current, [message]);
      return result.messages;
    });
  };
  const {
    uploading,
    attachmentProgress,
    attachmentError,
    setAttachmentError,
    uploadAttachment,
    sendAttachment,
    cancelUpload,
  } = useAttachmentUpload({
    chatId: chat.id,
    blocked: chat.blocked,
    replyToMessageId: replyTo?.id,
    onMessage: onMediaMessage,
    onReplyConsumed: () => setReplyTo(null),
  });
  const canEditPoll = message => {
    if (Number(message?.sender_id) !== Number(user.id) || message?.type !== 'poll' || Number(message?.edit_count || 0) >= 2) return false;
    const createdAt = parseEditTimestamp(message?.created_at || message?.timestamp || message?.time || '');
    return Number.isFinite(createdAt) && createdAt <= Date.now() && (Date.now() - createdAt) <= 3 * 60 * 60 * 1000;
  };

  const openPollEdit = message => setPollEditMessage(message);
  const closePollEdit = () => setPollEditMessage(null);
  const handlePollUpdated = updated => {
    setMessages(current => current.map(message => Number(message.id) === Number(updated?.id) ? { ...message, ...updated } : message));
    setResults(current => current.map(message => Number(message.id) === Number(updated?.id) ? { ...message, ...updated } : message));
  };

  const canEditMessage = message => {
    if (Number(message?.sender_id) !== Number(user.id) || message?.type !== 'text' || Number(message?.edit_count || 0) >= 2) return false;
    const createdAt = parseEditTimestamp(message?.created_at || message?.timestamp || message?.time || '');
    return Number.isFinite(createdAt) && createdAt <= Date.now() && (Date.now() - createdAt) <= 3 * 60 * 60 * 1000;
  };

  const deleteMessage = message => {
    const remove = async scope => {
      try {
        await platformApi.deleteMessage(message.id, scope);
        setMessages(current => mergeMessageBatch(current, [], [message.id]).messages);
        setResults(current => current.filter(item => Number(item.id) !== Number(message.id)));
      } catch (error) { Alert.alert('Unable to delete message', error.message); }
    };
    Alert.alert('Delete message?', 'Delete for me removes it only from your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete for me', onPress: () => remove('self') },
      ...(Number(message.sender_id) === Number(user.id) ? [{ text: 'Delete for everyone', style: 'destructive', onPress: () => remove('everyone') }] : []),
    ]);
  };

  const sendMessage = async () => {
    const body = composer.trim();
    if (!body || sendInProgress.current || chat.blocked || (editing && mentionChatEnabled && mentionRecipientsLoading)) return;
    sendInProgress.current = true; setSending(true);
    setError('');
    try {
      if (editing) {
        if (!canEditMessage(editing)) {
          setEditing(null);
          throw new Error('This message can no longer be edited. Messages can be edited only within 3 hours and up to 2 times.');
        }
        const response = await platformApi.editMessage(editing.id, body, { mentionUserIds: mentionRecipientsLoadFailed ? null : mentionUsers.map(item => Number(item.id)) });
        const updated = response?.data?.message;
        setMessages(current => current.map(item => Number(item.id) === Number(editing.id) ? { ...item, body, edit_count: Number(updated?.edit_count ?? Number(item.edit_count || 0) + 1), edited: true, edited_at: updated?.edited_at || new Date().toISOString() } : item));
        setEditing(null);
      } else {
        if (!messaging) throw new Error('Local messages are still loading. Please try again.');
        await messaging.enqueue({ chat_id: chat.id, body, reply_to_message_id: replyTo?.id || null, mention_user_ids: mentionUsers.map(item => Number(item.id)) });
        messaging.flush().catch(e => setError(e.message));
        setReplyTo(null);
      }
      setComposer(editing ? (messaging?.snapshot().drafts[String(chat.id)] || '') : '');
      setMentionUsers([]); setMentionQuery(null); setMentionCandidates([]);
      requestAnimationFrame(() => {
        composerInputRef.current?.focus?.();
        requestAnimationFrame(() => listRef.current?.scrollToEnd?.({ animated: true }));
      });
    } catch (sendError) {
      setError(sendError.message || (editing ? 'Unable to edit message.' : 'Unable to send message.'));
    } finally {
      sendInProgress.current = false; setSending(false);
    }
  };


  const validateAttachment = asset => {
    const size = Number(asset?.fileSize ?? asset?.size ?? 0);
    if (!asset?.uri) throw new Error('The selected file is unavailable. Please choose it again.');
    if (!Number.isFinite(size) || size <= 0) throw new Error('The selected file is empty or its size could not be determined.');
    if (size > 25 * 1024 * 1024) throw new Error('Attachments must be 25 MB or smaller.');
    return asset;
  };

  const pickImage = async useCamera => {
    if (uploading || chat.blocked) return;
    setAttachmentMenuOpen(false);
    setError('');
    try {
      const picked = await withAppLockExternalActivity(async () => {
        const permission = useCamera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error(useCamera ? 'Camera permission is required to take a photo.' : 'Photo library permission is required to choose a photo.');
        const options = {
          mediaTypes: ['images'],
          quality: 0.82,
          ...(Platform.OS === 'ios' && ImagePicker.UIImagePickerPreferredAssetRepresentationMode
            ? { preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible }
            : {}),
        };
        return useCamera
          ? ImagePicker.launchCameraAsync(options)
          : ImagePicker.launchImageLibraryAsync(options);
      });
      if (!picked.canceled && picked.assets?.[0]) await uploadAttachment(validateAttachment(picked.assets[0]), setAttachmentDraft);
    } catch (pickerError) {
      setError(pickerError.message || 'Unable to select an image.');
    }
  };

  const pickDocument = async () => {
    if (uploading || chat.blocked) return;
    setAttachmentMenuOpen(false);
    setError('');
    try {
      const picked = await withAppLockExternalActivity(() => DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf', 'text/plain', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        copyToCacheDirectory: true,
      }));
      if (!picked.canceled && picked.assets?.[0]) {
        const documentAsset = validateAttachment(picked.assets[0]);
        await uploadAttachment({ ...documentAsset, multipartPartMode: 'native' }, setAttachmentDraft);
      }
    } catch (pickerError) {
      setError(pickerError.message || 'Unable to open the document picker.');
    }
  };

  const openAttachmentPicker = () => {
    if (uploading || chat.blocked) return;
    setAttachmentMenuOpen(true);
  };

  const confirmDelete = () => {
    if (chat.isGroup || chat.isPublic || deleting) return;
    Alert.alert(
      'Delete chat?',
      `Your full history with ${chat.name || 'this user'} will be removed from your account. The other user keeps their copy. New messages will start a fresh history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            setError('');
            try {
              await platformApi.deleteChat(chat.id);
              onDeleted();
            } catch (deleteError) {
              setError(deleteError.message || 'Unable to delete chat.');
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={[styles.appPage, { backgroundColor: theme.colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      {themeSettings?.wallpaperUri ? <Image pointerEvents="none" source={{ uri: themeSettings.wallpaperUri }} style={[StyleSheet.absoluteFillObject, { opacity: Math.max(0.2, Math.min(1, 1 - Number(themeSettings.wallpaperOpacity ?? 0.35))) }]} /> : null}
      <KeyboardAvoidingView
        style={styles.chatKeyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
      <View style={[styles.header, { backgroundColor: theme.colors.header }]}>
        <Pressable onPress={onBack}><Text style={styles.back}>‹ Chats</Text></Pressable>
        <View style={styles.chatHeaderIdentityRow}>
          {!chat.isGroup && !chat.isPublic && chat.other_user_id ? (
            <ContactAvatar
              key={String(chat.other_user_id)}
              userId={chat.other_user_id}
              name={chat.name || 'CloudComAI user'}
              username={chat.other_user_username || chat.username}
              imageUri={chat.other_user_photo_url || chat.photo_url || mediaUrl('user', chat.other_user_id, chat.other_user_image_version || chat.image_version || '')}
              size={headerAvatarSize}
            />
          ) : null}
          <Pressable
            style={styles.chatHeaderIdentity}
            disabled={chat.isGroup || chat.isPublic || !chat.other_user_id}
            onPress={() => setProfileOpen(true)}
            accessibilityRole={chat.isGroup || chat.isPublic ? undefined : 'button'}
            accessibilityLabel={chat.isGroup || chat.isPublic ? undefined : `View ${chat.name || 'user'} profile`}
          >
            <Text style={styles.headerTitle} numberOfLines={1}>{chat.isGroup ? groupName : (chat.name || 'Conversation')}</Text>
            {!chat.isGroup && !chat.isPublic && chat.other_user_id ? <Text style={styles.headerProfileHint}>View profile</Text> : null}
          </Pressable>
        </View>
        <View style={styles.chatHeaderActions}>
          <Pressable onPress={async () => { const next = !muted; try { await platformApi.updateChatNotificationState(chat.id, { muted: next }); setMuted(next); } catch (e) { setError(e.message || 'Unable to update mute setting.'); } }}><Text style={styles.headerActionText}>{muted ? '🔕' : '🔔'}</Text></Pressable>
          {chat.isGroup ? <Pressable onPress={() => setGroupManagementOpen(true)}><Text style={styles.deleteChat}>Manage</Text></Pressable> : chat.isPublic ? <Pressable onPress={() => setPublicManageOpen(true)}><Text style={styles.deleteChat}>Manage</Text></Pressable> : <Pressable onPress={confirmDelete} disabled={deleting}><Text style={styles.deleteChat}>{deleting ? 'Deleting' : 'Delete'}</Text></Pressable>}
        </View>
      </View>
      <View style={styles.searchRow}><Pressable onPress={() => { setSearchOpen(value => !value); setQuery(''); }}><Text style={styles.searchLink}>{searchOpen ? 'Close search' : 'Search messages'}</Text></Pressable>{chat.blocked && <Text style={styles.error}>Contact blocked</Text>}</View>
      {searchOpen && <View style={styles.searchBox}><TextInput style={styles.input} value={query} onChangeText={setQuery} maxLength={120} autoFocus onFocus={() => { keyboardVisibleRef.current = true; }} placeholder="Search messages and filenames" />{searchActive && <Text>{searchStatus}</Text>}</View>}
      {error ? <Text style={styles.listError}>{error}</Text> : null}
      <View style={styles.messageArea}>
      {loading ? <ActivityIndicator style={styles.loader} color="#3157d5" /> : (
        <FlatList
          ref={listRef}
          onViewableItemsChanged={onMessageViewabilityChanged}
          viewabilityConfig={messageViewabilityConfig}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            requestAnimationFrame(() => listRef.current?.scrollToOffset?.({ offset: Math.max(0, averageItemLength * index), animated: true }));
          }}
          extraData={visibleMessageIds}
          data={searchActive ? results : messages}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.messageList}
          scrollIndicatorInsets={{ bottom: 8 }}
          onLayout={() => { if (keyboardVisibleRef.current) return; if (atBottomRef.current && !searchActive) requestAnimationFrame(() => { if (!keyboardVisibleRef.current) listRef.current?.scrollToEnd?.({ animated: false }); }); }}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScroll={event => {
            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
            if (contentOffset.y < olderLoadThreshold && !searchActive) loadOlderMessages();
            const distanceFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
            const atBottom = distanceFromBottom < 100;
            atBottomRef.current = atBottom;
            setShowScrollToBottom(!searchActive && distanceFromBottom > 160);
            markVisibleRead();
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => { if (keyboardVisibleRef.current) return; if (atBottomRef.current && !searchActive) requestAnimationFrame(() => { if (!keyboardVisibleRef.current) listRef.current?.scrollToEnd?.({ animated: false }); }); }}
          ListEmptyComponent={<Text style={styles.emptyText}>No messages yet. Start the conversation.</Text>}
          renderItem={({ item }) => {
            const mine = Number(item.sender_id) === Number(user.id);
            const bubbleColor = mine ? theme.colors.outgoing : theme.colors.incoming;
            const chosenSenderColor = CHAT_FONT_COLORS.find(option => option.key === item.sender_font_color) || CHAT_FONT_COLORS[0];
            const messageColors = { ...theme.colors, text: readableMessageColor(bubbleColor, chosenSenderColor.key === 'default' ? theme.colors.text : (isDarkChatTheme || mine ? chosenSenderColor.dark : chosenSenderColor.light)), secondary: readableMessageColor(bubbleColor, theme.colors.secondary) };
            const selected = Number(selectedMessage?.id) === Number(item.id);
            const momentMatch = String(item.body || '').match(/\[moment:(\d+)\]/);
            if (item.type === 'moderation') return <View style={[styles.moderationMessage, highlightedMessageId === Number(item.id) && styles.highlightedMessage]}><Text style={styles.moderationTitle}>Community moderation</Text><Text style={styles.moderationText}>{item.body}</Text><Text style={styles.moderationTime}>{formatMessageTimestamp(item.created_at || item.timestamp || item.time)}</Text></View>;
            return <Pressable onPress={() => setSelectedMessage(current => Number(current?.id) === Number(item.id) ? null : item)} onLongPress={() => setSelectedMessage(item)} style={[styles.messageBubble, mine && styles.myMessage, { backgroundColor: mine ? theme.colors.outgoing : theme.colors.incoming, borderColor: theme.colors.border }, selected && styles.selectedMessage, highlightedMessageId === Number(item.id) && styles.highlightedMessage]}>
              {(chat.isGroup || chat.isPublic) && <Text style={[styles.sender, { color: messageColors.text }]}>{mine ? 'You' : (item.sender_name || 'Member')}</Text>}
              {item.reply_to_text ? <Pressable onPress={() => navigateToMessage(item.reply_to_message_id)} accessibilityRole='button' accessibilityLabel='Jump to original message'><View style={[styles.replyPreview, { backgroundColor: theme.colors.background, borderLeftColor: theme.colors.accent }]}><Text style={[styles.replySender, { color: theme.colors.text }]}>{item.reply_to_sender_name || 'Member'}</Text><Text numberOfLines={2} style={[styles.replyText, { color: theme.colors.text }]}>{item.reply_to_text}</Text></View></Pressable> : null}
              {momentMatch ? <Pressable onPress={() => { const replyText = String(item.body || '').replace(/^Replied to your status:\s*/i, '').replace(/\s*\[moment:\d+\]\s*$/, ''); setMomentsTargetStoryId(Number(momentMatch[1])); setMomentsTargetReactionEmoji(extractFirstEmojiGrapheme(replyText)); setMomentsOpen(true); }} accessibilityRole="button" accessibilityLabel="Open the Moment this message replied to" style={{ paddingVertical: 5 }}><Text style={{ color: theme.colors.accent, fontWeight: '700', fontSize: 12 }}>View original Moment ↗</Text></Pressable> : null}
              <MediaMessage
                message={item.body && /\[moment:\d+\]/.test(item.body) ? { ...item, body: item.body.replace(/\s*\[moment:\d+\]/, '') } : item}
                autoDownload={privacy.media_auto_download}
                colors={messageColors}
                textScale={Number(themeSettings?.textScale || 1)}
                isVisible={visibleMessageIds.has(Number(item.id)) && !groupManagementOpen && !profileOpen}
                showActions={selected}
                onReply={() => { setReplyTo(item); if (editing) setComposer(messaging?.snapshot().drafts[String(chat.id)] || ''); setEditing(null); setSelectedMessage(null); }}
                onSave={() => toggleSaved(item)}
                onDelete={() => { setSelectedMessage(null); deleteMessage(item); }}
                canEdit={item.type === 'poll' ? canEditPoll(item) : canEditMessage(item)}
                onEdit={() => { setEditing(item); setReplyTo(null); setComposer(item.body || item.text || ''); setSelectedMessage(null); }}
                onEditPoll={() => openPollEdit(item)}
                onPollUpdated={handlePollUpdated}
              />
              <Text style={[styles.messageTime, { color: messageColors.secondary, fontSize: 10 * Number(themeSettings?.textScale || 1) }]}>{formatMessageTimestamp(item.created_at || item.timestamp || item.time)}{Number(item.edit_count) > 0 ? ' · Edited' : ''}</Text>

            </Pressable>;
          }}
        />
      )}
      {showScrollToBottom && !searchActive ? <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scroll to latest message"
        style={[styles.scrollToBottomButton, { backgroundColor: theme.colors.composer, borderColor: theme.colors.border }]}
        onPress={() => {
          listRef.current?.scrollToEnd?.({ animated: true });
          atBottomRef.current = true;
          setShowScrollToBottom(false);
          requestAnimationFrame(markVisibleRead);
        }}
      ><Text style={[styles.scrollToBottomIcon, { color: theme.colors.iconPrimary || theme.colors.accent }]}>↓</Text></Pressable> : null}
      </View>
      {(replyTo || editing) ? <View style={[styles.contextBar, { backgroundColor: theme.colors.composer, borderTopColor: theme.colors.border }]}><View style={styles.contextBarText}><Text style={styles.contextBarLabel}>{editing ? 'Editing message' : 'Replying to'}</Text><Text numberOfLines={1} style={styles.contextBarValue}>{(editing || replyTo)?.body || (editing || replyTo)?.text || 'Message'}</Text></View><Pressable onPress={() => { if (editing) setComposer(messaging?.snapshot().drafts[String(chat.id)] || ''); setReplyTo(null); setEditing(null); }}><Text style={styles.contextBarClose}>×</Text></Pressable></View> : null}
      {localMessageError ? <Text style={styles.listError}>{localMessageError}</Text> : null}
      {localMessages?.outbox?.some(item => item.payload.chat_id === Number(chat.id)) ? <ScrollView style={{ maxHeight: 130, flexGrow: 0 }} accessibilityLabel="Pending messages">
        {localMessages.outbox.filter(item => item.payload.chat_id === Number(chat.id)).map(item => <View key={item.id} style={{ padding: 8, backgroundColor: '#eef2ff' }}><Text numberOfLines={2}>{item.payload.body}</Text><Text style={styles.preview}>{item.status === 'sending' ? 'Sending…' : item.status === 'failed' ? item.error : 'Queued · sends when connected'}</Text>{item.status !== 'sending' && <View style={styles.messageActions}><Pressable onPress={() => messaging.retry(item.id).then(() => messaging.flush()).catch(e => setError(e.message))}><Text style={[styles.messageActionText, { color: theme.colors.text }]}>Retry</Text></Pressable><Pressable onPress={() => messaging.remove(item.id).catch(e => setError(e.message))}><Text style={[styles.messageActionText, { color: theme.colors.text }]}>Discard</Text></Pressable></View>}</View>)}
      </ScrollView> : null}
            <PollEditModal visible={Boolean(pollEditMessage)} poll={pollEditMessage?.poll} pollId={Number(pollEditMessage?.poll_id || pollEditMessage?.poll?.id || 0)} onClose={closePollEdit} onUpdated={handlePollUpdated} />
      {chat.isPublic ? <PublicChatManagement themeSettings={themeSettings} visible={publicManageOpen} chat={chat} user={user} onClose={() => setPublicManageOpen(false)} onLeave={async () => { try { await platformApi.leavePublicChat(Number(chat.id)); setPublicManageOpen(false); onBack(); } catch (e) { setError(e.message || 'Unable to leave public chat room.'); } }} /> : null}
{attachmentMenuOpen ? <Modal visible transparent animationType='fade' onRequestClose={() => setAttachmentMenuOpen(false)}><Pressable accessibilityRole="button" accessibilityLabel="Close attachment menu backdrop" style={styles.attachmentMenuOverlay} onPress={() => setAttachmentMenuOpen(false)}><Pressable style={styles.attachmentMenuCard} onPress={event => event.stopPropagation()}><View style={styles.attachmentMenuHeader}><Text style={styles.attachmentTitle}>Add attachment</Text><Pressable accessibilityRole="button" accessibilityLabel="Close attachment menu" hitSlop={8} onPress={() => setAttachmentMenuOpen(false)} style={styles.attachmentMenuClose}><Text style={styles.attachmentMenuCloseText}>×</Text></Pressable></View><Text style={styles.attachmentMenuHint}>Choose where the attachment should come from.</Text><View style={styles.attachmentMenuActions}><Pressable style={styles.attachmentMenuOption} onPress={() => pickImage(true)}><Text style={styles.attachmentMenuOptionText}>CAMERA</Text></Pressable><Pressable style={styles.attachmentMenuOption} onPress={() => pickImage(false)}><Text style={styles.attachmentMenuOptionText}>PHOTO LIBRARY</Text></Pressable><Pressable style={styles.attachmentMenuOption} onPress={pickDocument}><Text style={styles.attachmentMenuOptionText}>DOCUMENT</Text></Pressable></View></Pressable></Pressable></Modal> : null}
      <MediaComposer chat={chat} onMessage={onMediaMessage} onCreatePoll={openPollComposer} />
      {attachmentDraft ? <Modal visible transparent animationType='slide' onRequestClose={() => { if(uploading) cancelUpload(); else setAttachmentDraft(null); }} ><View style={styles.overlay}><View style={styles.attachmentCard}><Text style={styles.attachmentTitle}>Preview attachment</Text>{String(attachmentDraft.mimeType||'').startsWith('image/') ? <Image source={{uri:attachmentDraft.uri}} style={styles.attachmentPreview} resizeMode='contain'/> : <View style={styles.documentPreview}><Text style={styles.documentIcon}>📄</Text><Text style={styles.documentName} numberOfLines={2}>{attachmentDraft.name || 'Selected file'}</Text><Text style={styles.documentSize}>{Number(attachmentDraft.fileSize ?? attachmentDraft.size ?? 0) ? Math.round(Number(attachmentDraft.fileSize ?? attachmentDraft.size)/1024)+' KB' : 'File selected'}</Text></View>}{uploading?<View style={styles.attachmentSending}><ActivityIndicator color="#3157d5" /><Text style={styles.attachmentProgress}>Sending attachment… Please wait.</Text></View>:null}{attachmentError?<View style={styles.attachmentError}><Text style={styles.attachmentErrorText}>{attachmentError}</Text><Pressable onPress={() => sendAttachment(attachmentDraft, () => { setAttachmentDraft(null); setAttachmentError(''); })} disabled={uploading}><Text style={styles.retry}>Retry</Text></Pressable></View>:null}<View style={styles.attachmentActions}><Pressable onPress={() => sendAttachment(attachmentDraft, () => { setAttachmentDraft(null); setAttachmentError(''); })} disabled={uploading} style={styles.attachmentSend}><Text style={styles.attachmentSendText}>{uploading?'Sending…':'Send'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={uploading ? 'Cancel attachment upload' : 'Cancel attachment'} accessibilityState={{ disabled: false }} hitSlop={8} onPress={() => { if(uploading){ cancelUpload(); } else { setAttachmentDraft(null); setAttachmentError(''); } }}><Text style={[styles.cancelText, uploading && styles.cancelTextActive]}>Cancel</Text></Pressable></View></View></View></Modal> : null}
      {mentionChatEnabled && mentionQuery !== null && mentionCandidates.length > 0 ? <View style={[styles.mentionSuggestions,{backgroundColor:theme.colors.background,borderColor:theme.colors.border}]}>{mentionCandidates.map(candidate=><Pressable key={candidate.id} accessibilityRole="button" onPress={()=>chooseMention(candidate)} style={[styles.mentionSuggestion,{borderBottomColor:theme.colors.border}]}><Text style={[styles.mentionSuggestionName,{color:theme.colors.text}]}>@{candidate.username || candidate.id}</Text><Text style={[styles.mentionSuggestionMeta,{color:theme.colors.secondary}]}>{candidate.name || 'Chat member'}</Text></Pressable>)}</View> : null}
      <View style={[styles.composer, { backgroundColor: theme.colors.composer, borderTopColor: theme.colors.border }]}><Pressable style={styles.attachButton} onPress={openAttachmentPicker} disabled={uploading || chat.blocked} accessibilityLabel="Add photo or document"><Text style={styles.attachText}>{uploading ? '…' : '＋'}</Text></Pressable>{(chat.type === 'private' || (!chat.isGroup && !chat.isPublic && !chat.type)) ? <Pressable accessibilityRole="button" accessibilityLabel="Choose message font color" onPress={() => setFontColorOpen(true)} style={[styles.emojiToggle, { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border }]}><Text style={{ color: fontColorValue, fontSize: 20, fontWeight: '800' }}>A</Text></Pressable> : null}<TextInput ref={composerInputRef} style={[styles.composerInput, { color: fontColor === 'default' ? theme.colors.text : fontColorValue, borderColor: theme.colors.border, fontSize: 15 * Number(themeSettings?.textScale || 1) }]} value={composer} onChangeText={handleComposerInput} editable={!sending && !chat.blocked} placeholder="Type a message..." placeholderTextColor="#7f8aa3" multiline onFocus={() => { keyboardVisibleRef.current = true; }} onSubmitEditing={sendMessage} /><Pressable style={[styles.sendButton, { backgroundColor: theme.colors.accent }, sending && styles.disabled]} onPress={sendMessage} disabled={sending || chat.blocked || Boolean(editing && mentionChatEnabled && mentionRecipientsLoading)}><Text style={styles.sendText}>Send</Text></Pressable></View>
      </KeyboardAvoidingView>
      {momentsOpen ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]}>
          <MomentsScreen themeSettings={themeSettings} initialStoryId={momentsTargetStoryId} initialReactionEmoji={momentsTargetReactionEmoji} onBack={() => { setMomentsOpen(false); setMomentsTargetStoryId(null); setMomentsTargetReactionEmoji(''); }} />
        </View>
      ) : null}
      <Modal visible={fontColorOpen && (chat.type === 'private' || (!chat.isGroup && !chat.isPublic && !chat.type))} transparent animationType="fade" onRequestClose={() => setFontColorOpen(false)}>
        <Pressable onPress={() => setFontColorOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.42)', justifyContent: 'flex-end', padding: 18 }}>
          <Pressable onPress={event => event.stopPropagation()} style={{ backgroundColor: theme.colors.composer, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 18, padding: 18 }}>
            <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '800', marginBottom: 5 }}>Choose message font color</Text>
            <Text style={{ color: theme.colors.secondary, fontSize: 12, marginBottom: 14 }}>Your selected color is used in all chats.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
              {CHAT_FONT_COLORS.map(option => <Pressable key={option.key} accessibilityRole="button" accessibilityLabel={option.label} disabled={fontColorSaving} onPress={() => saveFontColor(option.key)} style={{ width: '22%', alignItems: 'center', gap: 5 }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: option.key === 'default' ? theme.colors.background : (isDarkChatTheme ? option.dark : option.light), borderWidth: fontColor === option.key ? 3 : 1, borderColor: fontColor === option.key ? theme.colors.accent : theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>{fontColor === option.key ? <Text style={{ color: option.key === 'default' ? theme.colors.text : '#fff', fontWeight: '900' }}>✓</Text> : null}</View><Text style={{ color: theme.colors.text, fontSize: 11 }}>{option.label}</Text></Pressable>)}
            </View>
            <Pressable onPress={() => setFontColorOpen(false)} style={{ marginTop: 16, padding: 11, borderRadius: 10, backgroundColor: theme.colors.background, alignItems: 'center' }}><Text style={{ color: theme.colors.text, fontWeight: '700' }}>Close</Text></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      {chat.isGroup ? <GroupManagement
        visible={groupManagementOpen}
        group={{ ...chat, name: groupName, owner_id: groupOwnerId }}
        user={user}
        onClose={() => setGroupManagementOpen(false)}
        onGroupUpdated={updated => { setGroupName(updated.name || groupName); if (updated.owner_id) setGroupOwnerId(updated.owner_id); }}
        onGroupDeleted={onDeleted}
      /> : null}
      <UserProfileModal
        visible={profileOpen}
        userId={chat.other_user_id}
        fallbackName={chat.name}
        onClose={() => setProfileOpen(false)}
      />
      {chat.isGroup ? <MobileMenu
        themeSettings={themeSettings}
        visible={pollMenuVisible}
        initialScreen="poll"
        initialPollChatId={chat.id}
        user={user}
        onClose={() => setPollMenuVisible(false)}
      /> : null}
    </SafeAreaView>
  );
}

function NotificationSettings({ preferences, onBack, onChange, onPrivacy, onAppearance, onAccountTool, initialSection = 'notifications' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = async changes => { if (busy) return; setBusy(true); setError(''); try { await onChange(changes); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const items = [['enabled', 'Push notifications'], ['message', 'Messages'], ['group', 'Groups'], ['attachment', 'Attachments'], ['system', 'System']];
  return (
    <SafeAreaView style={styles.appPage} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={onBack}><Text style={styles.back}>‹ Back</Text></Pressable>
        <Text style={styles.headerTitle}>Settings</Text><View style={{ width: 54 }} />
      </View>
      <ScrollView contentContainerStyle={styles.settingsCard}>
        {initialSection === 'account' ? <Text style={styles.settingsIntro}>Account tools</Text> : null}
        <Pressable onPress={onAppearance} style={styles.settingRow}><Text style={styles.settingLabel}>Appearance & Chat Theme</Text><Text>›</Text></Pressable>
        {[['saved_messages', 'Saved messages'], ['sessions', 'Devices & sessions']].map(([id, label]) => <Pressable key={id} onPress={() => onAccountTool(id)} style={styles.settingRow}><Text style={styles.settingLabel}>{label}</Text><Text>›</Text></Pressable>)}
        <Pressable onPress={onPrivacy} style={styles.settingRow}><Text style={styles.settingLabel}>Privacy & Account</Text><Text>›</Text></Pressable>
        <Text style={styles.settingsIntro}>Choose push notifications for your account on every device.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {items.map(([key, label]) => <View key={key} style={styles.settingRow}>
          <Text style={styles.settingLabel}>{label}</Text>
          <Switch disabled={busy} value={Boolean(preferences?.[key])} onValueChange={value => update({ [key]: value })} />
        </View>)}
      </ScrollView>
    </SafeAreaView>
  );
}

function ChatsScreen({ session, privacySettings, onLogout, onSettings, initialChatId, onInitialChatConsumed, onProfileUpdated, messaging, localMessages, localMessageError, deliveredMessage, themeSettings, pendingMentionMessageId, setPendingMentionMessageId }) {
  const appTheme = resolveChatTheme(themeSettings);
  const [section, setSection] = useState('all');
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedChat, setSelectedChat] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [menuInitialScreen, setMenuInitialScreen] = useState('menu');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [momentsOpen, setMomentsOpen] = useState(false);
  const [creatorClicksOpen, setCreatorClicksOpen] = useState(false);
  const [momentsTargetStoryId, setMomentsTargetStoryId] = useState(null);
  const lastBackPressRef = useRef(0);
  const [failedAvatarIds, setFailedAvatarIds] = useState(() => new Set());
  const chatPageRef = useRef(1);
  const chatHasMoreRef = useRef(true);
  const chatLoadingMoreRef = useRef(false);

  const loadChats = useCallback(async (refresh = false, silent = false, requestedPage = null) => {
    if (section === 'contacts' || section === 'notifications' || section === 'public') {
      setLoading(false); setRefreshing(false); return;
    }
    const page = requestedPage || (refresh || silent ? 1 : chatPageRef.current);
    if (page > 1 && (chatLoadingMoreRef.current || !chatHasMoreRef.current)) return;
    if (page > 1) chatLoadingMoreRef.current = true;
    const cacheKey = `${session?.user?.id || 'anonymous'}:${section}`;
    const cached = homeChatCache.get(cacheKey);
    if (page === 1 && cached && Array.isArray(cached.chats)) {
      setChats(cached.chats);
      chatPageRef.current = Math.max(1, Number(cached.page) || 1);
      chatHasMoreRef.current = Boolean(cached.hasMore);
      setLoading(false);
    }
    if (!silent) refresh ? setRefreshing(true) : setLoading(!(cached && Array.isArray(cached.chats)));
    setError('');
    try {
      const types = section === 'all' ? ['private', 'group'] : [section === 'groups' ? 'group' : 'private'];
      const pageLimit = section === 'all' ? 10 : 20;
      const results = await Promise.all(types.map(type => apiClient.get(ApiRoute.CHATS, { query: { type, page, limit: pageLimit } })));
      const incoming = results.flatMap((result, index) => normalizeChats(result.data.chats, types[index] === 'group'));
      const hasMore = results.some(result => Boolean(result.data.pagination?.has_more));
      const sortChats = items => items.sort((a, b) => String(b.last_message_at || b.created_at || '').localeCompare(String(a.last_message_at || a.created_at || '')));
      const mergeChats = (...lists) => {
        const byId = new Map();
        lists.flat().forEach(chat => byId.set(`${chat.isGroup ? 'g' : 'p'}:${chat.id}`, chat));
        return sortChats(Array.from(byId.values()));
      };
      if (page === 1) {
        const preserveLoadedPages = cached && Number(cached.page) > 1;
        const nextChats = preserveLoadedPages ? mergeChats(incoming, cached.chats || []) : mergeChats(incoming);
        const restoredPage = preserveLoadedPages ? Number(cached.page) : 1;
        setChats(nextChats);
        chatPageRef.current = restoredPage;
        homeChatCache.set(cacheKey, { chats: nextChats, page: restoredPage, hasMore: hasMore || (preserveLoadedPages && Boolean(cached.hasMore)) });
      } else {
        const nextChats = mergeChats(cached?.chats || [], incoming);
        setChats(nextChats);
        chatPageRef.current = page;
        homeChatCache.set(cacheKey, { chats: nextChats, page, hasMore });
      }
      chatHasMoreRef.current = hasMore || (page === 1 && Number(cached?.page) > 1 && Boolean(cached?.hasMore));
    } catch (loadError) {
      setError(loadError.message || 'Unable to load chats.');
    } finally {
      setLoading(false); setRefreshing(false); chatLoadingMoreRef.current = false;
    }
  }, [section, session?.user?.id]);
  useEffect(() => {
    const timer = setInterval(() => { if (!selectedChat && AppState.currentState === 'active') loadChats(false, true); }, 15000);
    return () => clearInterval(timer);
  }, [loadChats, selectedChat]);

  useEffect(() => { chatPageRef.current = 1; chatHasMoreRef.current = true; loadChats(); }, [section, loadChats]);

  useEffect(() => {
    if (!initialChatId) return;
    const openInitial = async () => {
      const local = chats.find(item => Number(item.id) === Number(initialChatId));
      if (local) { setSelectedChat(local); onInitialChatConsumed?.(); return; }
      try {
        const [{ data: privateData }, { data: groupData }, { data: publicData }] = await Promise.all([
          platformApi.listChats('private'),
          platformApi.listChats('group'),
          platformApi.listChats('public'),
        ]);
        const target = [
          ...normalizeChats(privateData.chats, false),
          ...normalizeChats(groupData.chats, true),
          ...(publicData.chats || []).map(chat => ({ ...chat, id: Number(chat.id), isPublic: true, isGroup: false })),
        ].find(item => Number(item.id) === Number(initialChatId));
        if (target) { setSelectedChat(target); onInitialChatConsumed?.(); }
      } catch {}
    };
    openInitial();
  }, [chats, initialChatId]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedChat) {
        setSelectedChat(null);
        return true;
      }
      if (section !== 'all') {
        setSection('all');
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        BackHandler.exitApp();
        return true;
      }
      lastBackPressRef.current = now;
      ToastAndroid.show('Press back again to exit CloudComAI', ToastAndroid.SHORT);
      return true;
    });
    return () => subscription.remove();
  }, [selectedChat, section]);

  const openMenu = initialScreen => {
    setMenuInitialScreen(initialScreen || 'menu');
    setMenuVisible(true);
  };
  const openChatFromNotification = async (chatId, messageId = null) => {
    try {
      const [{ data: privateData }, { data: groupData }, { data: publicData }] = await Promise.all([
        platformApi.listChats('private'),
        platformApi.listChats('group'),
        platformApi.listChats('public'),
      ]);
      const target = [
        ...normalizeChats(privateData.chats, false),
        ...normalizeChats(groupData.chats, true),
        ...(publicData.chats || []).map(chat => ({ ...chat, id: Number(chat.id), isPublic: true, isGroup: false })),
      ].find(item => Number(item.id) === Number(chatId));
      if (!target) {
        throw new Error('This chat is no longer available to your account. Return to Mentions and refresh the list.');
      }
      setPendingMentionMessageId(Number(messageId) || null);
      setSection(target.isPublic ? 'public' : target.isGroup ? 'groups' : 'private');
      setSelectedChat(target);
    } catch (e) {
      setError(e.message || 'Unable to open notification chat.');
      throw e;
    }
  };

  if (selectedChat) return <ChatDetail initialMessageId={pendingMentionMessageId} onInitialMessageHandled={() => setPendingMentionMessageId(null)} privacySettings={privacySettings} messaging={messaging} localMessages={localMessages} localMessageError={localMessageError} deliveredMessage={deliveredMessage} key={selectedChat.id} chat={selectedChat} user={session.user} themeSettings={themeSettings} onBack={() => { setSelectedChat(null); loadChats(false, true); }} onDeleted={() => { setSelectedChat(null); loadChats(true); }} />;

  const filteredChats = searchText.trim()
    ? chats.filter(item => `${item.name || ''} ${item.preview || ''}`.toLowerCase().includes(searchText.trim().toLowerCase()))
    : chats;
  const navItems = [['all','Chats','💬'],['public','Public','🌐'],['contacts','Contacts','👥'],['notifications','Alerts','🔔'],['groups','Groups','👪']];
  const topTabs = [['all','All Chats'],['private','Private'],['groups','Groups'],['public','Public Chats'],['contacts','Contacts']];

  return (
    <SafeAreaView style={[styles.mobileHome,{backgroundColor:appTheme.colors.background}]} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={appTheme.colors.background} />
      <View style={[styles.mobileTopBar,{backgroundColor:appTheme.colors.background,borderBottomColor:appTheme.colors.border}]}>
        <Pressable style={styles.topIconButton} onPress={() => openMenu('menu')}><Text style={[styles.topIconText,{color:appTheme.colors.text}]}>☰</Text></Pressable>
        <View style={styles.mobileBrand}><Image source={require('./assets/app-icon.png')} style={styles.mobileBrandIcon} resizeMode="contain" /><Text style={[styles.mobileBrandText,{color:appTheme.colors.text}]}>CloudComAI</Text></View>
        <View style={styles.mobileTopActions}>
          <Pressable style={styles.topIconButton} onPress={() => { setSearchOpen(value => !value); setSearchText(''); }}><Text style={styles.topIconText}>⌕</Text></Pressable>
        </View>
      </View>
      {searchOpen ? <View style={styles.mobileSearchWrap}><TextInput style={styles.mobileSearchInput} value={searchText} onChangeText={setSearchText} autoFocus placeholder="Search conversations" placeholderTextColor="#8a94a6" /></View> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.horizontalStrip,{backgroundColor:appTheme.colors.background}]} contentContainerStyle={styles.quickActions}>
        <Pressable style={styles.quickAction} onPress={() => openMenu('private')} accessibilityLabel="New private chat"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>＋</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>New Chat</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => openMenu('group')} accessibilityLabel="Create group"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>👪</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>New Group</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => setMomentsOpen(true)} accessibilityLabel="Open Moments"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>◉</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Moments</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => setSection('contacts')} accessibilityLabel="Open contacts"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>👥</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Contacts</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={onSettings} accessibilityLabel="Open settings"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>⚙</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Settings</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => setCreatorClicksOpen(true)} accessibilityLabel="Open Creator Clicks"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>✦</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Creator Clicks</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => openMenu('poll')} accessibilityLabel="Create poll"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>▥</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Polls</Text></Pressable>
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.categoryStrip,{backgroundColor:appTheme.colors.background}]} contentContainerStyle={styles.categoryTabs}>
        {topTabs.map(([value,label]) => <Pressable key={value} style={[styles.categoryTab, section === value && styles.categoryTabActive, section === value && {backgroundColor:appTheme.colors.panel}]} onPress={() => { setSection(value); setSearchText(''); }}><Text style={[styles.categoryTabText,{color:appTheme.colors.text},section === value && styles.categoryTabTextActive]}>{label}</Text></Pressable>)}
      </ScrollView>

      <View style={[styles.mobileContent,{backgroundColor:appTheme.colors.background}]}>
        {section === 'contacts' ? <ContactsList themeSettings={themeSettings} onOpenChat={chat => { setSection('private'); setSelectedChat(chat); }} />
          : section === 'notifications' ? <NotificationsList themeSettings={themeSettings} onOpenChat={openChatFromNotification} />
          : section === 'public' ? <PublicChatsList onOpenChat={chat => { setSection('public'); setSelectedChat(chat); }} />
          : <>
            {error ? <Text style={styles.listError}>{error}</Text> : null}
            {loading ? <ActivityIndicator style={styles.loader} color="#3157d5" /> : <FlatList
              data={filteredChats}
              onEndReached={() => loadChats(false, true, chatPageRef.current + 1)}
              onEndReachedThreshold={0.4}
              keyExtractor={item => `${item.isGroup ? 'g' : 'p'}-${item.id}`}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadChats(true)} />}
              contentContainerStyle={filteredChats.length ? styles.mobileChatList : styles.emptyList}
              ListEmptyComponent={<Text style={styles.emptyText}>No conversations found.</Text>}
              renderItem={({ item }) => {
                const imageId = item.isGroup ? item.id : (item.other_user_id || item.id);
                const title = item.name || 'Conversation';
                const presenceStatus = !item.isGroup && !item.isPublic && item.other_user_id ? (item.presence_status || (item.online ? 'ONLINE' : 'OFFLINE')) : 'OFFLINE';
                return <Pressable onPress={() => setSelectedChat(item)} style={[styles.mobileChatRow,{backgroundColor:appTheme.colors.surface || appTheme.colors.background,borderColor:appTheme.colors.border}]}>
                  <ContactAvatar userId={imageId} name={title} imageUri={mediaUrl(item.isGroup ? 'group' : 'user', imageId, item.image_version)} size={50} presenceStatus={presenceStatus} />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import {
  ActivityIndicator,
  Appearance,
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  Switch,
  useWindowDimensions,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
} from 'react-native';
import { createPollingMessageTransport, createReadTracker, formatMessageTimestamp, mergeMessageBatch } from '@cloudcomai/chat-core';
import MomentsScreen from './src/components/MomentsScreen';
import CreatorClicksScreen from './src/components/CreatorClicksScreen';
import { extractFirstEmojiGrapheme } from './src/utils/momentReaction';

const chatFontColorCache = new Map();
const isDarkThemeColor = value => {
  const match = String(value || '').match(/^#([0-9a-f]{6})$/i);
  if (!match) return Appearance.getColorScheme() === 'dark';
  const number = parseInt(match[1], 16);
  const r = (number >> 16) & 255, g = (number >> 8) & 255, b = number & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 120;
};
const CHAT_FONT_COLORS = [
  { key: 'default', label: 'Default', light: '#172033', dark: '#f1f5f9' },
  { key: 'blue', label: 'Blue', light: '#1d4ed8', dark: '#93c5fd' },
  { key: 'green', label: 'Green', light: '#047857', dark: '#6ee7b7' },
  { key: 'purple', label: 'Purple', light: '#6d28d9', dark: '#c4b5fd' },
  { key: 'pink', label: 'Pink', light: '#be185d', dark: '#f9a8d4' },
  { key: 'orange', label: 'Orange', light: '#c2410c', dark: '#fdba74' },
  { key: 'red', label: 'Red', light: '#b91c1c', dark: '#fca5a5' },
  { key: 'teal', label: 'Teal', light: '#0f766e', dark: '#5eead4' },
];
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as ScreenCapture from 'expo-screen-capture';
import MediaMessage from './src/components/MediaMessage';
import PollEditModal from './src/components/PollEditModal';
import MediaComposer from './src/components/MediaComposer';
import PrivacySettings from './src/components/PrivacySettings';
import AccountTools from './src/components/AccountTools';
import ContactAvatar from './src/components/ContactAvatar';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { apiClient, mediaUrl, platformApi, sessionManager, subscribeToSessionExpiration, getRememberedDeviceToken, saveRememberedDeviceToken, clearRememberedDeviceToken } from './src/services/platform';
import { useAttachmentUpload } from './src/hooks/useAttachmentUpload';
import { isAppLockEnabled, verifyAppLockPin } from './src/services/appLock';
import { isAppLockResumeSuppressed, withAppLockExternalActivity } from './src/utils/appLockActivity';
import { getLastNotificationResponse, getNotificationPreferences, rememberDeviceToken, forgetDeviceToken, setApplicationBadge, requestNotificationPermission, setNotificationPreferences, subscribeToNotificationResponses } from './src/services/notifications';
import { useMessagingStore } from './src/hooks/useMessagingStore';
import MobileMenu from './src/components/MobileMenu';
import { ContactsList, NotificationsList } from './src/components/MobileDashboardLists';
import PublicChatsList from './src/components/PublicChatsList';
import GroupManagement from './src/components/GroupManagement';
import PublicChatManagement from './src/components/PublicChatManagement';
import UserProfileModal from './src/components/UserProfileModal';
import ChatThemeSettings from './src/components/ChatThemeSettings';
import { getChatThemeSettings, resolveChatTheme } from './src/services/chatTheme';
import { readableMessageColor } from './src/services/chatThemeDefinitions';

const homeChatCache = new Map();

const normalizeChats = (items, isGroup) => (items || []).map(chat => ({
  ...chat,
  id: Number(chat.id),
  isGroup,
}));

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpPurpose, setOtpPurpose] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [userId, setUserId] = useState('');
  const [userIdTouched, setUserIdTouched] = useState(false);
  const userIdFormatValid = /^[A-Za-z0-9]{4,20}$/.test(userId);
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const persistAuthenticatedSession = async data => {
    if (!data?.token || !data?.user) throw new Error('Invalid authentication response.');
    const session = { token: data.token, user: data.user };
    if (data.device_token) await saveRememberedDeviceToken(data.device_token);
    await sessionManager.setSession(session);
    onAuthenticated(session);
  };

  const login = async () => {
    if (!identifier.trim() || !password || busy) return;
    setBusy(true);
    setError('');
    try {
      const deviceToken = await getRememberedDeviceToken();
      const { data } = await platformApi.login(identifier.trim(), password, { deviceToken });
      if (data?.mfa_required) { setOtpChallenge(data.challenge_id); setOtpPurpose('first_login'); setOtpCode(''); setMode('verify'); setSuccess(data.message || 'Enter the verification code sent to your registered contacts.'); return; }
      await persistAuthenticatedSession(data);
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const register = async () => {
    if (busy) return;
    if (!name.trim()) { setError('Full name is required.'); return; }
    if (userId.trim() && !/^[A-Za-z0-9]{4,20}$/.test(userId.trim())) { setError('CloudComAI User ID must be 4–20 characters and contain only letters and numbers.'); return; }
    if (!email.trim() && !mobile.trim() && !userId.trim()) { setError('Email, mobile number or CloudComAI User ID is required.'); return; }
    if (!dob.trim()) { setError('Date of birth is required in YYYY-MM-DD format.'); return; }
    if (password.length < 8) { setError('Password must contain at least 8 characters.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }

    setBusy(true);
    setError('');
    try {
      const { data } = await platformApi.register({
        name: name.trim(),
        user_id: userId.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        mobile: mobile.trim(),
        dob: dob.trim(),
        gender,
        password,
      });
      if (data?.mfa_required) { setOtpChallenge(data.challenge_id); setOtpPurpose('registration'); setOtpCode(''); setMode('verify'); setSuccess(data.message || 'Enter the verification code sent to your registered contacts.'); return; }
      await persistAuthenticatedSession(data);
    } catch (registerError) {
      setError(registerError.message || 'Unable to create your account.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    if (!otpChallenge || !/^\d{6}$/.test(otpCode) || busy) { setError('Enter the six-digit verification code.'); return; }
    setBusy(true); setError('');
    try {
      const { data } = await platformApi.verifyOtp(otpChallenge, otpCode, otpPurpose);
      await persistAuthenticatedSession(data);
    } catch (verifyError) { setError(verifyError.message || 'Unable to verify the code.'); }
    finally { setBusy(false); }
  };

  const forgotPassword = async () => {
    if (busy) return;
    if (!identifier.trim()) { setError('Enter your registered email, mobile number or User ID.'); return; }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await platformApi.forgotPassword(identifier.trim());
      setSuccess(data?.message || 'If your account has an email address, reset instructions will be sent. Check your inbox and spam folder.');
    } catch (recoveryError) {
      setError(recoveryError.message || 'Unable to request a password reset. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const changeMode = nextMode => {
    if (busy) return;
    setMode(nextMode);
    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  return (
    <SafeAreaView style={styles.loginPage} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#eef2ff" />
      <KeyboardAvoidingView
        style={styles.authKeyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        enabled
      >
        <ScrollView
          contentContainerStyle={styles.authScroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.loginCard}>
            <Image source={require('./assets/splash-logo.png')} style={styles.authLogo} resizeMode="contain" />
            <Text style={styles.title}>{mode === 'login' ? 'Welcome back' : mode === 'forgot' ? 'Reset your password' : mode === 'verify' ? 'Verify your account' : 'Create your account'}</Text>
            <Text style={styles.subtitle}>
              {mode === 'login'
                ? 'Sign in once and CloudComAI will keep you signed in securely on this device.'
                : mode === 'forgot' ? 'We’ll email a reset link to your registered address. Open it in your browser, choose a new password, then return here to sign in.'
                : mode === 'verify' ? 'Enter the six-digit code sent to your registered email and mobile number.' : 'Create your CloudComAI account to start secure conversations.'}
            </Text>

            {mode === 'verify' ? (
              <TextInput style={styles.input} value={otpCode} onChangeText={value => setOtpCode(value.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'} textContentType="oneTimeCode" maxLength={6} placeholder="Six-digit verification code" placeholderTextColor="#7f8aa3" accessibilityLabel="Six-digit verification code" onSubmitEditing={verifyOtp} />
            ) : mode === 'login' ? (
              <>
                <TextInput style={styles.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} placeholder="Email, phone or username" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="Password" placeholderTextColor="#7f8aa3" onSubmitEditing={login} />
                <Pressable style={styles.showPasswordRow} onPress={() => setShowPassword(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: showPassword }} accessibilityLabel="Show password">
                  <View style={[styles.showPasswordCheckbox, showPassword && styles.showPasswordCheckboxChecked]}>{showPassword ? <Text style={styles.showPasswordCheckmark}>✓</Text> : null}</View>
                  <Text style={styles.showPasswordText}>Show password</Text>
                </Pressable>
                <View style={styles.rememberRow}>
                  <Text style={styles.rememberCheck}>✓</Text>
                  <Text style={styles.rememberText}>Keep me signed in on this device</Text>
                </View>
              </>
            ) : mode === 'forgot' ? (
              <TextInput style={styles.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} editable={!busy} placeholder="Registered email, mobile or User ID" placeholderTextColor="#7f8aa3" accessibilityLabel="Registered email, mobile or User ID" onSubmitEditing={forgotPassword} />
            ) : (
              <>
                <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={userId} onChangeText={value => { setUserId(value); setUserIdTouched(true); }} autoCapitalize="none" autoCorrect={false} maxLength={20} placeholder="CloudComAI User ID (e.g. test1234)" placeholderTextColor="#7f8aa3" accessibilityLabel="CloudComAI User ID, 4 to 20 letters and numbers" />
                <Text style={styles.userIdHint}>Use 4–20 letters and numbers only, e.g. test1234.</Text>
                {userIdTouched && userId.length > 0 && !userIdFormatValid ? <Text style={styles.error} accessibilityLiveRegion="polite">User ID must be 4–20 characters and contain letters and numbers only.</Text> : null}
                <TextInput style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="Email address" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={mobile} onChangeText={setMobile} keyboardType="phone-pad" placeholder="Mobile number" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={dob} onChangeText={setDob} autoCapitalize="none" placeholder="Date of birth (YYYY-MM-DD)" placeholderTextColor="#7f8aa3" />
                <View style={styles.genderRow}>
                  {['Male', 'Female'].map(value => (
                    <Pressable key={value} style={[styles.genderButton, gender === value && styles.genderButtonActive]} onPress={() => setGender(value)}>
                      <Text style={[styles.genderButtonText, gender === value && styles.genderButtonTextActive]}>{value}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="Password (minimum 8 characters)" placeholderTextColor="#7f8aa3" />
                <TextInput style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showPassword} placeholder="Confirm password" placeholderTextColor="#7f8aa3" onSubmitEditing={register} />
                <Pressable style={styles.showPasswordRow} onPress={() => setShowPassword(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: showPassword }} accessibilityLabel="Show password">
                  <View style={[styles.showPasswordCheckbox, showPassword && styles.showPasswordCheckboxChecked]}>{showPassword ? <Text style={styles.showPasswordCheckmark}>✓</Text> : null}</View>
                  <Text style={styles.showPasswordText}>Show password</Text>
                </Pressable>
              </>
            )}

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {success ? <Text style={styles.success} accessibilityLiveRegion="polite">{success}</Text> : null}
            <Pressable style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]} onPress={mode === 'login' ? login : mode === 'forgot' ? forgotPassword : mode === 'verify' ? verifyOtp : register} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Send reset instructions' : mode === 'verify' ? 'Verify code' : 'Register'}</Text>}
            </Pressable>

            {mode === 'verify' && <Pressable style={styles.authSwitchRow} disabled={busy} onPress={() => { setMode(otpPurpose === 'registration' ? 'register' : 'login'); setOtpChallenge(null); setOtpCode(''); setError(''); setSuccess(''); }}><Text style={styles.authSwitchLink}>Back</Text></Pressable>}
            {mode === 'login' && <Pressable style={styles.authSwitchRow} disabled={busy} onPress={() => changeMode('forgot')}><Text style={styles.authSwitchLink}>Forgot password?</Text></Pressable>}

            {mode !== 'verify' && <View style={styles.authSwitchRow}>
              <Text style={styles.authSwitchText}>{mode === 'login' ? "Don't have an account?" : 'Already have an account?'}</Text>
              <Pressable disabled={busy} onPress={() => changeMode(mode === 'login' ? 'register' : 'login')}>
                <Text style={styles.authSwitchLink}>{mode === 'login' ? 'Register' : 'Sign in'}</Text>
              </Pressable>
            </View>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const parseEditTimestamp = value => {
  const raw = String(value || '').trim();
  if (!raw) return NaN;
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  return Date.parse(/[zZ]|[+-]\\d{2}:?\\d{2}$/.test(normalized) ? normalized : `${normalized}Z`);
};

function ChatDetail({ chat, user, onBack, onDeleted, messaging, localMessages, localMessageError, deliveredMessage, themeSettings, privacySettings, initialMessageId = null, onInitialMessageHandled }) {
  const { width: windowWidth } = useWindowDimensions();
  const headerAvatarSize = windowWidth < 360 ? 32 : 36;
  const [messages, setMessages] = useState([]);
  const [composer, setComposer] = useState('');
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionCandidates, setMentionCandidates] = useState([]);
  const [mentionUsers, setMentionUsers] = useState([]);
  const [mentionRecipientsLoading, setMentionRecipientsLoading] = useState(false);
  const [mentionRecipientsLoadFailed, setMentionRecipientsLoadFailed] = useState(false);
  const mentionChatEnabled = Boolean(chat?.isGroup || chat?.type === 'group' || chat?.type === 'public' || chat?.isPublic);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const sendInProgress = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const cursorRef = useRef(0);
  const oldestMessageIdRef = useRef(0);
  const hasMoreOlderRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const olderLoadThreshold = 450;
  const listRef = useRef(null);
  const composerInputRef = useRef(null);
  const keyboardVisibleRef = useRef(false);
  const [visibleMessageIds, setVisibleMessageIds] = useState(() => new Set());
  const onMessageViewabilityChanged = useRef(({ viewableItems }) => {
    setVisibleMessageIds(new Set(viewableItems.map(({ item }) => Number(item.id))));
  }).current;
  const messageViewabilityConfig = useRef({ itemVisiblePercentThreshold: 10, minimumViewTime: 250 }).current;
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => { keyboardVisibleRef.current = true; });
    const hide = Keyboard.addListener('keyboardDidHide', () => { keyboardVisibleRef.current = false; });
    return () => { show.remove(); hide.remove(); };
  }, []);
  const atBottomRef = useRef(true);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const privacy = privacySettings || { media_auto_download: false };
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [pollEditMessage, setPollEditMessage] = useState(null);
  const [groupManagementOpen, setGroupManagementOpen] = useState(false);
  const [groupName, setGroupName] = useState(chat.name || 'Group');
  const [groupOwnerId, setGroupOwnerId] = useState(chat.owner_id);
  const [muted, setMuted] = useState(Boolean(chat.notifications_muted));
  const [fontColor, setFontColor] = useState('default');
  const [fontColorOpen, setFontColorOpen] = useState(false);
  const [fontColorSaving, setFontColorSaving] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [publicManageOpen, setPublicManageOpen] = useState(false);
  const [attachmentDraft, setAttachmentDraft] = useState(null);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [pollMenuVisible, setPollMenuVisible] = useState(false);
  const [momentsOpen, setMomentsOpen] = useState(false);
  const [momentsTargetStoryId, setMomentsTargetStoryId] = useState(null);
  const [momentsTargetReactionEmoji, setMomentsTargetReactionEmoji] = useState('');
  const searchActive = searchOpen && query.trim().length > 0;
  const baseTheme = resolveChatTheme(themeSettings, Appearance.getColorScheme());
  const customAccent = themeSettings?.accentColor || baseTheme.colors.accent;
  const theme = { ...baseTheme, colors: { ...baseTheme.colors, accent: customAccent, outgoing: themeSettings?.accentColor || baseTheme.colors.outgoing } };
  const selectedFontColor = CHAT_FONT_COLORS.find(option => option.key === fontColor) || CHAT_FONT_COLORS[0];
  const isDarkChatTheme = isDarkThemeColor(theme.colors.background);
  const fontColorValue = isDarkChatTheme ? selectedFontColor.dark : selectedFontColor.light;
  const saveFontColor = async key => {
    const previous = fontColor;
    setFontColor(key);
    setFontColorSaving(true);
    try {
      await apiClient.request(ApiRoute.CHAT_FONT_COLOR, { method: 'PUT', body: { font_color: key } });
      chatFontColorCache.set(String(user?.id || ''), key);
      setFontColorOpen(false);
    } catch (saveError) {
      setFontColor(previous);
      Alert.alert('Unable to save message color', saveError.message || 'Please try again.');
    } finally { setFontColorSaving(false); }
  };
  useEffect(() => {
    let cancelled = false;
    const cacheKey = String(user?.id || '');
    if (chatFontColorCache.has(cacheKey)) { setFontColor(chatFontColorCache.get(cacheKey)); return () => { cancelled = true; }; }
    apiClient.request(ApiRoute.CHAT_FONT_COLOR, { method: 'GET' })
      .then(({ data }) => { if (!cancelled) { const value = data?.font_color || 'default'; setFontColor(value); chatFontColorCache.set(cacheKey, value); } })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id]);
  const openPollComposer = () => { if (chat.isGroup && !chat.blocked) setPollMenuVisible(true); };

  useEffect(() => { setComposer(messaging?.snapshot().drafts[String(chat.id)] || ''); }, [messaging, chat.id]);
  useEffect(() => { if (Number(deliveredMessage?.chat_id) === Number(chat.id)) setMessages(current => mergeMessageBatch(current, [deliveredMessage]).messages); }, [deliveredMessage, chat.id]);
  const messagingRef = useRef(messaging); messagingRef.current = messaging;
  const changeComposer = value => {
    const next = typeof value === 'function' ? value(composer) : value;
    setComposer(next);
    if (!editing && messaging) messaging.saveDraft(chat.id, next).catch(e => setError(e.message));
  };
  const handleComposerInput = value => {
    changeComposer(value);
    setMentionUsers(current => current.filter(item => String(value).includes('@' + item.username)));
    const match = String(value).match(/@([a-zA-Z0-9_.-]*)$/);
    setMentionQuery(mentionChatEnabled && match ? match[1] : null);
  };
  const chooseMention = candidate => {
    const username = String(candidate.username || candidate.id);
    const next = String(composer).replace(/@([a-zA-Z0-9_.-]*)$/, '@' + username + ' ');
    changeComposer(next);
    setMentionUsers(current => current.some(item => Number(item.id) === Number(candidate.id)) ? current : [...current, { id: Number(candidate.id), username, name: candidate.name || '' }]);
    setMentionQuery(null);
    setMentionCandidates([]);
  };
  useEffect(() => {
    if (!mentionChatEnabled || mentionQuery === null) { setMentionCandidates([]); return undefined; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await platformApi.searchMentionCandidates(Number(chat.id), mentionQuery);
        if (!cancelled) setMentionCandidates(data?.candidates || []);
      } catch { if (!cancelled) setMentionCandidates([]); }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [mentionChatEnabled, mentionQuery, chat.id]);
  useEffect(() => {
    let cancelled = false;
    if (!editing?.id || !mentionChatEnabled) { setMentionUsers([]); setMentionRecipientsLoading(false); setMentionRecipientsLoadFailed(false); return undefined; }
    setMentionRecipientsLoading(true); setMentionRecipientsLoadFailed(false);
    platformApi.listMessageMentions(Number(editing.id)).then(({ data }) => {
      if (!cancelled) setMentionUsers((data?.mention_recipients || []).map(item => ({ id: Number(item.id), username: String(item.username || item.id), name: item.name || '' })));
    }).catch(() => { if (!cancelled) { setMentionUsers([]); setMentionRecipientsLoadFailed(true); } })
      .finally(() => { if (!cancelled) setMentionRecipientsLoading(false); });
    return () => { cancelled = true; };
  }, [editing?.id, mentionChatEnabled]);
  const pendingMessageScrollRef = useRef(null);
  const highlightMessage = id => {
    setHighlightedMessageId(id);
    setTimeout(() => setHighlightedMessageId(current => current === id ? null : current), 2200);
  };
  const scrollToMessage = (messageId, list = messages) => {
    const id = Number(messageId);
    const index = list.findIndex(item => Number(item.id) === id);
    if (index < 0) return false;
    if (list === messages) {
      requestAnimationFrame(() => listRef.current?.scrollToIndex?.({ index, animated: true, viewPosition: 0.5 }));
    } else {
      // The FlatList still has the previous data until React commits setMessages.
      // Defer the jump until the updated message array has rendered.
      pendingMessageScrollRef.current = id;
    }
    highlightMessage(id);
    return true;
  };
  useEffect(() => {
    const id = pendingMessageScrollRef.current;
    if (!id) return;
    const index = messages.findIndex(item => Number(item.id) === Number(id));
    if (index < 0) return;
    pendingMessageScrollRef.current = null;
    requestAnimationFrame(() => listRef.current?.scrollToIndex?.({ index, animated: true, viewPosition: 0.5 }));
  }, [messages]);
  const navigateToMessage = async messageId => {
    const id = Number(messageId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      setError('This mention does not contain a valid message reference. You can return to Mentions and try another item.');
      return false;
    }
    if (scrollToMessage(id)) return true;
    setLoading(true);
    setError('');
    try {
      const { data } = await platformApi.getMessageContext(Number(chat.id), id);
      const contextMessages = Array.isArray(data?.messages) ? data.messages : [];
      const merged = mergeMessageBatch(messages, contextMessages).messages;
      if (!merged.some(item => Number(item.id) === id)) {
        throw new Error('The original message is unavailable, deleted, expired, or no longer visible to your account.');
      }
      pendingMessageScrollRef.current = id;
      setMessages(merged);
      highlightMessage(id);
      return true;
    } catch (e) {
      setError(e?.message || 'Unable to open this mention. Return to Mentions and try again.');
      return false;
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!initialMessageId) return;
    let active = true;
    (async () => {
      try {
        await navigateToMessage(initialMessageId);
      } finally {
        if (active) onInitialMessageHandled?.();
      }
    })();
    return () => { active = false; };
  }, [initialMessageId, chat.id]);
  const toggleSaved = async item => {
    try { if (item.saved) await platformApi.unsaveMessage(item.id); else await platformApi.saveMessage(item.id); setMessages(current => current.map(message => Number(message.id) === Number(item.id) ? { ...message, saved: !item.saved } : message)); }
    catch (e) { setError(e.message); }
  };
  const readTracker = useRef(null);
  useEffect(() => {
    const tracker = createReadTracker({ send: through => platformApi.updateChatNotificationState(chat.id, { mark_read: true, last_read_message_id: through }), onRead: result => setApplicationBadge(result.data.unread_count) });
    readTracker.current = tracker;
    return () => tracker.dispose();
  }, [chat.id]);
  const markVisibleRead = () => {
    if (AppState.currentState !== 'active' || groupManagementOpen || profileOpen || searchActive || !atBottomRef.current) return;
    readTracker.current?.mark(messages.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0));
  };
  useEffect(() => {
    const frame = requestAnimationFrame(markVisibleRead);
    const timer = setInterval(markVisibleRead, 15000);
    const subscription = AppState.addEventListener('change', markVisibleRead);
    return () => { cancelAnimationFrame(frame); clearInterval(timer); subscription.remove(); };
  }, [messages, searchActive, groupManagementOpen, profileOpen]);

  useEffect(() => {
    // Keep native capture protection enabled for the lifetime of this chat screen.
    // On Android, expo-screen-capture applies FLAG_SECURE so screenshots and recordings
    // are blocked/redacted by the OS. iOS cannot block user-initiated screenshots.
    const captureProtectionKey = `chat-${chat.id}`;
    ScreenCapture.preventScreenCaptureAsync(captureProtectionKey).catch(() => {});
    return () => {
      ScreenCapture.allowScreenCaptureAsync(captureProtectionKey).catch(() => {});
    };
  }, [chat.id]);

  useEffect(() => {
    // Android 13 and older require broad gallery access for detection; do not request it solely for this feature.
    if (Platform.OS !== 'ios' && !(Platform.OS === 'android' && Number(Platform.Version) >= 34)) return undefined;
    let lastCapture = 0;
    const subscription = ScreenCapture.addScreenshotListener(async () => {
      if (AppState.currentState !== 'active' || chat.blocked || Date.now() - lastCapture < 10000) return;
      lastCapture = Date.now();
      try {
        const { data } = await platformApi.reportScreenshot(chat.id);
        Alert.alert('Screenshot detected', data.notified_users ? 'Chat participants with screenshot alerts enabled have been notified.' : 'Screenshot detected in this conversation.');
      } catch { Alert.alert('Screenshot detected', 'Unable to notify participants.'); }
    });
    return () => subscription.remove();
  }, [chat.id, chat.blocked]);

  useEffect(() => {
    if (!searchActive) return undefined;
    let active = true;
    const controller = new AbortController();
    setSearchStatus('Searching…');
    const timer = setTimeout(async () => {
      try {
        const { data } = await platformApi.searchMessages(chat.id, query.trim(), { signal: controller.signal });
        if (active) { setResults(data.messages || []); setSearchStatus(`${data.messages?.length || 0} results (up to 100)`); }
      } catch (error) { if (active) { setResults([]); setSearchStatus(error.message); } }
    }, 300);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [chat.id, query, searchActive, messages]);

  const loadOlderMessages = useCallback(async () => {
    const beforeId = oldestMessageIdRef.current;
    if (!beforeId || !hasMoreOlderRef.current || loadingOlderRef.current || searchActive) return;
    loadingOlderRef.current = true;
    try {
      const { data } = await platformApi.listMessages(chat.id, 0, { query: { before_id: beforeId } });
      const older = Array.isArray(data.messages) ? data.messages : [];
      if (older.length) {
        setMessages(current => mergeMessageBatch(current, older).messages);
        oldestMessageIdRef.current = Number(data.oldest_message_id || older[0]?.id || beforeId);
      }
      hasMoreOlderRef.current = Boolean(data.has_more_older);
    } catch (olderError) {
      setError(olderError.message || 'Unable to load older messages.');
    } finally {
      loadingOlderRef.current = false;
    }
  }, [chat.id, searchActive]);

  useEffect(() => {
    cursorRef.current = 0;
    oldestMessageIdRef.current = 0;
    hasMoreOlderRef.current = false;
    loadingOlderRef.current = false;
    setMessages([]);
    let syncedAt = '';
    let syncFromId = 1;
    const shownAlerts = new Set();
    const transport = createPollingMessageTransport({
      intervalMs: Number(process.env.EXPO_PUBLIC_MESSAGE_POLL_INTERVAL_MS || 5000),
      getCursor: () => cursorRef.current,
      fetchMessages: async (afterId, options) => {
        const { data } = await platformApi.listMessages(chat.id, afterId, { ...options, query: { sync_from_id: syncFromId, updated_after: syncedAt } });
        if (!afterId && data.messages?.length) {
          syncFromId = Number(data.messages[0].id);
          oldestMessageIdRef.current = Number(data.oldest_message_id || data.messages[0].id);
          hasMoreOlderRef.current = Boolean(data.has_more_older);
        }
        syncedAt = data.synced_at || syncedAt;
        return data;
      },
      onMessages: incoming => {
        messagingRef.current?.acknowledge(incoming.messages || []).catch(e => setError(e.message));
        setLoading(false);
        for (const item of incoming.screenshot_alerts || []) {
          if (!shownAlerts.has(item.id)) { shownAlerts.add(item.id); Alert.alert('Screenshot alert', item.body); }
        }
        setMessages(current => {
          const result = mergeMessageBatch(current, incoming);
          cursorRef.current = (incoming.messages || incoming).reduce((max, item) => Math.max(max, Number(item.id || 0)), cursorRef.current);
          return result.changed ? result.messages : current;
        });
      },
      onError: syncError => { setLoading(false); setError(syncError.message || 'Unable to synchronize messages.'); },
    });
    const handleAppState = nextState => {
      if (nextState === 'active') transport.start();
      else transport.stop();
    };
    const subscription = AppState.addEventListener('change', handleAppState);
    transport.start();
    return () => { subscription.remove(); transport.stop(); };
  }, [chat.id]);

  const onMediaMessage = message => {
    if (!message) return;
    setMessages(current => {
      const result = mergeMessageBatch(current, [message]);
      return result.messages;
    });
  };
  const {
    uploading,
    attachmentProgress,
    attachmentError,
    setAttachmentError,
    uploadAttachment,
    sendAttachment,
    cancelUpload,
  } = useAttachmentUpload({
    chatId: chat.id,
    blocked: chat.blocked,
    replyToMessageId: replyTo?.id,
    onMessage: onMediaMessage,
    onReplyConsumed: () => setReplyTo(null),
  });
  const canEditPoll = message => {
    if (Number(message?.sender_id) !== Number(user.id) || message?.type !== 'poll' || Number(message?.edit_count || 0) >= 2) return false;
    const createdAt = parseEditTimestamp(message?.created_at || message?.timestamp || message?.time || '');
    return Number.isFinite(createdAt) && createdAt <= Date.now() && (Date.now() - createdAt) <= 3 * 60 * 60 * 1000;
  };

  const openPollEdit = message => setPollEditMessage(message);
  const closePollEdit = () => setPollEditMessage(null);
  const handlePollUpdated = updated => {
    setMessages(current => current.map(message => Number(message.id) === Number(updated?.id) ? { ...message, ...updated } : message));
    setResults(current => current.map(message => Number(message.id) === Number(updated?.id) ? { ...message, ...updated } : message));
  };

  const canEditMessage = message => {
    if (Number(message?.sender_id) !== Number(user.id) || message?.type !== 'text' || Number(message?.edit_count || 0) >= 2) return false;
    const createdAt = parseEditTimestamp(message?.created_at || message?.timestamp || message?.time || '');
    return Number.isFinite(createdAt) && createdAt <= Date.now() && (Date.now() - createdAt) <= 3 * 60 * 60 * 1000;
  };

  const deleteMessage = message => {
    const remove = async scope => {
      try {
        await platformApi.deleteMessage(message.id, scope);
        setMessages(current => mergeMessageBatch(current, [], [message.id]).messages);
        setResults(current => current.filter(item => Number(item.id) !== Number(message.id)));
      } catch (error) { Alert.alert('Unable to delete message', error.message); }
    };
    Alert.alert('Delete message?', 'Delete for me removes it only from your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete for me', onPress: () => remove('self') },
      ...(Number(message.sender_id) === Number(user.id) ? [{ text: 'Delete for everyone', style: 'destructive', onPress: () => remove('everyone') }] : []),
    ]);
  };

  const sendMessage = async () => {
    const body = composer.trim();
    if (!body || sendInProgress.current || chat.blocked || (editing && mentionChatEnabled && mentionRecipientsLoading)) return;
    sendInProgress.current = true; setSending(true);
    setError('');
    try {
      if (editing) {
        if (!canEditMessage(editing)) {
          setEditing(null);
          throw new Error('This message can no longer be edited. Messages can be edited only within 3 hours and up to 2 times.');
        }
        const response = await platformApi.editMessage(editing.id, body, { mentionUserIds: mentionRecipientsLoadFailed ? null : mentionUsers.map(item => Number(item.id)) });
        const updated = response?.data?.message;
        setMessages(current => current.map(item => Number(item.id) === Number(editing.id) ? { ...item, body, edit_count: Number(updated?.edit_count ?? Number(item.edit_count || 0) + 1), edited: true, edited_at: updated?.edited_at || new Date().toISOString() } : item));
        setEditing(null);
      } else {
        if (!messaging) throw new Error('Local messages are still loading. Please try again.');
        await messaging.enqueue({ chat_id: chat.id, body, reply_to_message_id: replyTo?.id || null, mention_user_ids: mentionUsers.map(item => Number(item.id)) });
        messaging.flush().catch(e => setError(e.message));
        setReplyTo(null);
      }
      setComposer(editing ? (messaging?.snapshot().drafts[String(chat.id)] || '') : '');
      setMentionUsers([]); setMentionQuery(null); setMentionCandidates([]);
      requestAnimationFrame(() => {
        composerInputRef.current?.focus?.();
        requestAnimationFrame(() => listRef.current?.scrollToEnd?.({ animated: true }));
      });
    } catch (sendError) {
      setError(sendError.message || (editing ? 'Unable to edit message.' : 'Unable to send message.'));
    } finally {
      sendInProgress.current = false; setSending(false);
    }
  };


  const validateAttachment = asset => {
    const size = Number(asset?.fileSize ?? asset?.size ?? 0);
    if (!asset?.uri) throw new Error('The selected file is unavailable. Please choose it again.');
    if (!Number.isFinite(size) || size <= 0) throw new Error('The selected file is empty or its size could not be determined.');
    if (size > 25 * 1024 * 1024) throw new Error('Attachments must be 25 MB or smaller.');
    return asset;
  };

  const pickImage = async useCamera => {
    if (uploading || chat.blocked) return;
    setAttachmentMenuOpen(false);
    setError('');
    try {
      const picked = await withAppLockExternalActivity(async () => {
        const permission = useCamera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error(useCamera ? 'Camera permission is required to take a photo.' : 'Photo library permission is required to choose a photo.');
        const options = {
          mediaTypes: ['images'],
          quality: 0.82,
          ...(Platform.OS === 'ios' && ImagePicker.UIImagePickerPreferredAssetRepresentationMode
            ? { preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible }
            : {}),
        };
        return useCamera
          ? ImagePicker.launchCameraAsync(options)
          : ImagePicker.launchImageLibraryAsync(options);
      });
      if (!picked.canceled && picked.assets?.[0]) await uploadAttachment(validateAttachment(picked.assets[0]), setAttachmentDraft);
    } catch (pickerError) {
      setError(pickerError.message || 'Unable to select an image.');
    }
  };

  const pickDocument = async () => {
    if (uploading || chat.blocked) return;
    setAttachmentMenuOpen(false);
    setError('');
    try {
      const picked = await withAppLockExternalActivity(() => DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf', 'text/plain', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        copyToCacheDirectory: true,
      }));
      if (!picked.canceled && picked.assets?.[0]) {
        const documentAsset = validateAttachment(picked.assets[0]);
        await uploadAttachment({ ...documentAsset, multipartPartMode: 'native' }, setAttachmentDraft);
      }
    } catch (pickerError) {
      setError(pickerError.message || 'Unable to open the document picker.');
    }
  };

  const openAttachmentPicker = () => {
    if (uploading || chat.blocked) return;
    setAttachmentMenuOpen(true);
  };

  const confirmDelete = () => {
    if (chat.isGroup || chat.isPublic || deleting) return;
    Alert.alert(
      'Delete chat?',
      `Your full history with ${chat.name || 'this user'} will be removed from your account. The other user keeps their copy. New messages will start a fresh history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            setError('');
            try {
              await platformApi.deleteChat(chat.id);
              onDeleted();
            } catch (deleteError) {
              setError(deleteError.message || 'Unable to delete chat.');
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={[styles.appPage, { backgroundColor: theme.colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      {themeSettings?.wallpaperUri ? <Image pointerEvents="none" source={{ uri: themeSettings.wallpaperUri }} style={[StyleSheet.absoluteFillObject, { opacity: Math.max(0.2, Math.min(1, 1 - Number(themeSettings.wallpaperOpacity ?? 0.35))) }]} /> : null}
      <KeyboardAvoidingView
        style={styles.chatKeyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
      <View style={[styles.header, { backgroundColor: theme.colors.header }]}>
        <Pressable onPress={onBack}><Text style={styles.back}>‹ Chats</Text></Pressable>
        <View style={styles.chatHeaderIdentityRow}>
          {!chat.isGroup && !chat.isPublic && chat.other_user_id ? (
            <ContactAvatar
              key={String(chat.other_user_id)}
              userId={chat.other_user_id}
              name={chat.name || 'CloudComAI user'}
              username={chat.other_user_username || chat.username}
              imageUri={chat.other_user_photo_url || chat.photo_url || mediaUrl('user', chat.other_user_id, chat.other_user_image_version || chat.image_version || '')}
              size={headerAvatarSize}
            />
          ) : null}
          <Pressable
            style={styles.chatHeaderIdentity}
            disabled={chat.isGroup || chat.isPublic || !chat.other_user_id}
            onPress={() => setProfileOpen(true)}
            accessibilityRole={chat.isGroup || chat.isPublic ? undefined : 'button'}
            accessibilityLabel={chat.isGroup || chat.isPublic ? undefined : `View ${chat.name || 'user'} profile`}
          >
            <Text style={styles.headerTitle} numberOfLines={1}>{chat.isGroup ? groupName : (chat.name || 'Conversation')}</Text>
            {!chat.isGroup && !chat.isPublic && chat.other_user_id ? <Text style={styles.headerProfileHint}>View profile</Text> : null}
          </Pressable>
        </View>
        <View style={styles.chatHeaderActions}>
          <Pressable onPress={async () => { const next = !muted; try { await platformApi.updateChatNotificationState(chat.id, { muted: next }); setMuted(next); } catch (e) { setError(e.message || 'Unable to update mute setting.'); } }}><Text style={styles.headerActionText}>{muted ? '🔕' : '🔔'}</Text></Pressable>
          {chat.isGroup ? <Pressable onPress={() => setGroupManagementOpen(true)}><Text style={styles.deleteChat}>Manage</Text></Pressable> : chat.isPublic ? <Pressable onPress={() => setPublicManageOpen(true)}><Text style={styles.deleteChat}>Manage</Text></Pressable> : <Pressable onPress={confirmDelete} disabled={deleting}><Text style={styles.deleteChat}>{deleting ? 'Deleting' : 'Delete'}</Text></Pressable>}
        </View>
      </View>
      <View style={styles.searchRow}><Pressable onPress={() => { setSearchOpen(value => !value); setQuery(''); }}><Text style={styles.searchLink}>{searchOpen ? 'Close search' : 'Search messages'}</Text></Pressable>{chat.blocked && <Text style={styles.error}>Contact blocked</Text>}</View>
      {searchOpen && <View style={styles.searchBox}><TextInput style={styles.input} value={query} onChangeText={setQuery} maxLength={120} autoFocus onFocus={() => { keyboardVisibleRef.current = true; }} placeholder="Search messages and filenames" />{searchActive && <Text>{searchStatus}</Text>}</View>}
      {error ? <Text style={styles.listError}>{error}</Text> : null}
      <View style={styles.messageArea}>
      {loading ? <ActivityIndicator style={styles.loader} color="#3157d5" /> : (
        <FlatList
          ref={listRef}
          onViewableItemsChanged={onMessageViewabilityChanged}
          viewabilityConfig={messageViewabilityConfig}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            requestAnimationFrame(() => listRef.current?.scrollToOffset?.({ offset: Math.max(0, averageItemLength * index), animated: true }));
          }}
          extraData={visibleMessageIds}
          data={searchActive ? results : messages}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.messageList}
          scrollIndicatorInsets={{ bottom: 8 }}
          onLayout={() => { if (keyboardVisibleRef.current) return; if (atBottomRef.current && !searchActive) requestAnimationFrame(() => { if (!keyboardVisibleRef.current) listRef.current?.scrollToEnd?.({ animated: false }); }); }}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScroll={event => {
            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
            if (contentOffset.y < olderLoadThreshold && !searchActive) loadOlderMessages();
            const distanceFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
            const atBottom = distanceFromBottom < 100;
            atBottomRef.current = atBottom;
            setShowScrollToBottom(!searchActive && distanceFromBottom > 160);
            markVisibleRead();
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => { if (keyboardVisibleRef.current) return; if (atBottomRef.current && !searchActive) requestAnimationFrame(() => { if (!keyboardVisibleRef.current) listRef.current?.scrollToEnd?.({ animated: false }); }); }}
          ListEmptyComponent={<Text style={styles.emptyText}>No messages yet. Start the conversation.</Text>}
          renderItem={({ item }) => {
            const mine = Number(item.sender_id) === Number(user.id);
            const bubbleColor = mine ? theme.colors.outgoing : theme.colors.incoming;
            const chosenSenderColor = CHAT_FONT_COLORS.find(option => option.key === item.sender_font_color) || CHAT_FONT_COLORS[0];
            const messageColors = { ...theme.colors, text: readableMessageColor(bubbleColor, chosenSenderColor.key === 'default' ? theme.colors.text : (isDarkChatTheme || mine ? chosenSenderColor.dark : chosenSenderColor.light)), secondary: readableMessageColor(bubbleColor, theme.colors.secondary) };
            const selected = Number(selectedMessage?.id) === Number(item.id);
            const momentMatch = String(item.body || '').match(/\[moment:(\d+)\]/);
            if (item.type === 'moderation') return <View style={[styles.moderationMessage, highlightedMessageId === Number(item.id) && styles.highlightedMessage]}><Text style={styles.moderationTitle}>Community moderation</Text><Text style={styles.moderationText}>{item.body}</Text><Text style={styles.moderationTime}>{formatMessageTimestamp(item.created_at || item.timestamp || item.time)}</Text></View>;
            return <Pressable onPress={() => setSelectedMessage(current => Number(current?.id) === Number(item.id) ? null : item)} onLongPress={() => setSelectedMessage(item)} style={[styles.messageBubble, mine && styles.myMessage, { backgroundColor: mine ? theme.colors.outgoing : theme.colors.incoming, borderColor: theme.colors.border }, selected && styles.selectedMessage, highlightedMessageId === Number(item.id) && styles.highlightedMessage]}>
              {(chat.isGroup || chat.isPublic) && <Text style={[styles.sender, { color: messageColors.text }]}>{mine ? 'You' : (item.sender_name || 'Member')}</Text>}
              {item.reply_to_text ? <Pressable onPress={() => navigateToMessage(item.reply_to_message_id)} accessibilityRole='button' accessibilityLabel='Jump to original message'><View style={[styles.replyPreview, { backgroundColor: theme.colors.background, borderLeftColor: theme.colors.accent }]}><Text style={[styles.replySender, { color: theme.colors.text }]}>{item.reply_to_sender_name || 'Member'}</Text><Text numberOfLines={2} style={[styles.replyText, { color: theme.colors.text }]}>{item.reply_to_text}</Text></View></Pressable> : null}
              {momentMatch ? <Pressable onPress={() => { const replyText = String(item.body || '').replace(/^Replied to your status:\s*/i, '').replace(/\s*\[moment:\d+\]\s*$/, ''); setMomentsTargetStoryId(Number(momentMatch[1])); setMomentsTargetReactionEmoji(extractFirstEmojiGrapheme(replyText)); setMomentsOpen(true); }} accessibilityRole="button" accessibilityLabel="Open the Moment this message replied to" style={{ paddingVertical: 5 }}><Text style={{ color: theme.colors.accent, fontWeight: '700', fontSize: 12 }}>View original Moment ↗</Text></Pressable> : null}
              <MediaMessage
                message={item.body && /\[moment:\d+\]/.test(item.body) ? { ...item, body: item.body.replace(/\s*\[moment:\d+\]/, '') } : item}
                autoDownload={privacy.media_auto_download}
                colors={messageColors}
                textScale={Number(themeSettings?.textScale || 1)}
                isVisible={visibleMessageIds.has(Number(item.id)) && !groupManagementOpen && !profileOpen}
                showActions={selected}
                onReply={() => { setReplyTo(item); if (editing) setComposer(messaging?.snapshot().drafts[String(chat.id)] || ''); setEditing(null); setSelectedMessage(null); }}
                onSave={() => toggleSaved(item)}
                onDelete={() => { setSelectedMessage(null); deleteMessage(item); }}
                canEdit={item.type === 'poll' ? canEditPoll(item) : canEditMessage(item)}
                onEdit={() => { setEditing(item); setReplyTo(null); setComposer(item.body || item.text || ''); setSelectedMessage(null); }}
                onEditPoll={() => openPollEdit(item)}
                onPollUpdated={handlePollUpdated}
              />
              <Text style={[styles.messageTime, { color: messageColors.secondary, fontSize: 10 * Number(themeSettings?.textScale || 1) }]}>{formatMessageTimestamp(item.created_at || item.timestamp || item.time)}{Number(item.edit_count) > 0 ? ' · Edited' : ''}</Text>

            </Pressable>;
          }}
        />
      )}
      {showScrollToBottom && !searchActive ? <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scroll to latest message"
        style={[styles.scrollToBottomButton, { backgroundColor: theme.colors.composer, borderColor: theme.colors.border }]}
        onPress={() => {
          listRef.current?.scrollToEnd?.({ animated: true });
          atBottomRef.current = true;
          setShowScrollToBottom(false);
          requestAnimationFrame(markVisibleRead);
        }}
      ><Text style={[styles.scrollToBottomIcon, { color: theme.colors.iconPrimary || theme.colors.accent }]}>↓</Text></Pressable> : null}
      </View>
      {(replyTo || editing) ? <View style={[styles.contextBar, { backgroundColor: theme.colors.composer, borderTopColor: theme.colors.border }]}><View style={styles.contextBarText}><Text style={styles.contextBarLabel}>{editing ? 'Editing message' : 'Replying to'}</Text><Text numberOfLines={1} style={styles.contextBarValue}>{(editing || replyTo)?.body || (editing || replyTo)?.text || 'Message'}</Text></View><Pressable onPress={() => { if (editing) setComposer(messaging?.snapshot().drafts[String(chat.id)] || ''); setReplyTo(null); setEditing(null); }}><Text style={styles.contextBarClose}>×</Text></Pressable></View> : null}
      {localMessageError ? <Text style={styles.listError}>{localMessageError}</Text> : null}
      {localMessages?.outbox?.some(item => item.payload.chat_id === Number(chat.id)) ? <ScrollView style={{ maxHeight: 130, flexGrow: 0 }} accessibilityLabel="Pending messages">
        {localMessages.outbox.filter(item => item.payload.chat_id === Number(chat.id)).map(item => <View key={item.id} style={{ padding: 8, backgroundColor: '#eef2ff' }}><Text numberOfLines={2}>{item.payload.body}</Text><Text style={styles.preview}>{item.status === 'sending' ? 'Sending…' : item.status === 'failed' ? item.error : 'Queued · sends when connected'}</Text>{item.status !== 'sending' && <View style={styles.messageActions}><Pressable onPress={() => messaging.retry(item.id).then(() => messaging.flush()).catch(e => setError(e.message))}><Text style={[styles.messageActionText, { color: theme.colors.text }]}>Retry</Text></Pressable><Pressable onPress={() => messaging.remove(item.id).catch(e => setError(e.message))}><Text style={[styles.messageActionText, { color: theme.colors.text }]}>Discard</Text></Pressable></View>}</View>)}
      </ScrollView> : null}
            <PollEditModal visible={Boolean(pollEditMessage)} poll={pollEditMessage?.poll} pollId={Number(pollEditMessage?.poll_id || pollEditMessage?.poll?.id || 0)} onClose={closePollEdit} onUpdated={handlePollUpdated} />
      {chat.isPublic ? <PublicChatManagement themeSettings={themeSettings} visible={publicManageOpen} chat={chat} user={user} onClose={() => setPublicManageOpen(false)} onLeave={async () => { try { await platformApi.leavePublicChat(Number(chat.id)); setPublicManageOpen(false); onBack(); } catch (e) { setError(e.message || 'Unable to leave public chat room.'); } }} /> : null}
{attachmentMenuOpen ? <Modal visible transparent animationType='fade' onRequestClose={() => setAttachmentMenuOpen(false)}><Pressable accessibilityRole="button" accessibilityLabel="Close attachment menu backdrop" style={styles.attachmentMenuOverlay} onPress={() => setAttachmentMenuOpen(false)}><Pressable style={styles.attachmentMenuCard} onPress={event => event.stopPropagation()}><View style={styles.attachmentMenuHeader}><Text style={styles.attachmentTitle}>Add attachment</Text><Pressable accessibilityRole="button" accessibilityLabel="Close attachment menu" hitSlop={8} onPress={() => setAttachmentMenuOpen(false)} style={styles.attachmentMenuClose}><Text style={styles.attachmentMenuCloseText}>×</Text></Pressable></View><Text style={styles.attachmentMenuHint}>Choose where the attachment should come from.</Text><View style={styles.attachmentMenuActions}><Pressable style={styles.attachmentMenuOption} onPress={() => pickImage(true)}><Text style={styles.attachmentMenuOptionText}>CAMERA</Text></Pressable><Pressable style={styles.attachmentMenuOption} onPress={() => pickImage(false)}><Text style={styles.attachmentMenuOptionText}>PHOTO LIBRARY</Text></Pressable><Pressable style={styles.attachmentMenuOption} onPress={pickDocument}><Text style={styles.attachmentMenuOptionText}>DOCUMENT</Text></Pressable></View></Pressable></Pressable></Modal> : null}
      <MediaComposer chat={chat} onMessage={onMediaMessage} onCreatePoll={openPollComposer} />
      {attachmentDraft ? <Modal visible transparent animationType='slide' onRequestClose={() => { if(uploading) cancelUpload(); else setAttachmentDraft(null); }} ><View style={styles.overlay}><View style={styles.attachmentCard}><Text style={styles.attachmentTitle}>Preview attachment</Text>{String(attachmentDraft.mimeType||'').startsWith('image/') ? <Image source={{uri:attachmentDraft.uri}} style={styles.attachmentPreview} resizeMode='contain'/> : <View style={styles.documentPreview}><Text style={styles.documentIcon}>📄</Text><Text style={styles.documentName} numberOfLines={2}>{attachmentDraft.name || 'Selected file'}</Text><Text style={styles.documentSize}>{Number(attachmentDraft.fileSize ?? attachmentDraft.size ?? 0) ? Math.round(Number(attachmentDraft.fileSize ?? attachmentDraft.size)/1024)+' KB' : 'File selected'}</Text></View>}{uploading?<View style={styles.attachmentSending}><ActivityIndicator color="#3157d5" /><Text style={styles.attachmentProgress}>Sending attachment… Please wait.</Text></View>:null}{attachmentError?<View style={styles.attachmentError}><Text style={styles.attachmentErrorText}>{attachmentError}</Text><Pressable onPress={() => sendAttachment(attachmentDraft, () => { setAttachmentDraft(null); setAttachmentError(''); })} disabled={uploading}><Text style={styles.retry}>Retry</Text></Pressable></View>:null}<View style={styles.attachmentActions}><Pressable onPress={() => sendAttachment(attachmentDraft, () => { setAttachmentDraft(null); setAttachmentError(''); })} disabled={uploading} style={styles.attachmentSend}><Text style={styles.attachmentSendText}>{uploading?'Sending…':'Send'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={uploading ? 'Cancel attachment upload' : 'Cancel attachment'} accessibilityState={{ disabled: false }} hitSlop={8} onPress={() => { if(uploading){ cancelUpload(); } else { setAttachmentDraft(null); setAttachmentError(''); } }}><Text style={[styles.cancelText, uploading && styles.cancelTextActive]}>Cancel</Text></Pressable></View></View></View></Modal> : null}
      {mentionChatEnabled && mentionQuery !== null && mentionCandidates.length > 0 ? <View style={[styles.mentionSuggestions,{backgroundColor:theme.colors.background,borderColor:theme.colors.border}]}>{mentionCandidates.map(candidate=><Pressable key={candidate.id} accessibilityRole="button" onPress={()=>chooseMention(candidate)} style={[styles.mentionSuggestion,{borderBottomColor:theme.colors.border}]}><Text style={[styles.mentionSuggestionName,{color:theme.colors.text}]}>@{candidate.username || candidate.id}</Text><Text style={[styles.mentionSuggestionMeta,{color:theme.colors.secondary}]}>{candidate.name || 'Chat member'}</Text></Pressable>)}</View> : null}
      <View style={[styles.composer, { backgroundColor: theme.colors.composer, borderTopColor: theme.colors.border }]}><Pressable style={styles.attachButton} onPress={openAttachmentPicker} disabled={uploading || chat.blocked} accessibilityLabel="Add photo or document"><Text style={styles.attachText}>{uploading ? '…' : '＋'}</Text></Pressable>{(chat.type === 'private' || (!chat.isGroup && !chat.isPublic && !chat.type)) ? <Pressable accessibilityRole="button" accessibilityLabel="Choose message font color" onPress={() => setFontColorOpen(true)} style={[styles.emojiToggle, { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border }]}><Text style={{ color: fontColorValue, fontSize: 20, fontWeight: '800' }}>A</Text></Pressable> : null}<TextInput ref={composerInputRef} style={[styles.composerInput, { color: fontColor === 'default' ? theme.colors.text : fontColorValue, borderColor: theme.colors.border, fontSize: 15 * Number(themeSettings?.textScale || 1) }]} value={composer} onChangeText={handleComposerInput} editable={!sending && !chat.blocked} placeholder="Type a message..." placeholderTextColor="#7f8aa3" multiline onFocus={() => { keyboardVisibleRef.current = true; }} onSubmitEditing={sendMessage} /><Pressable style={[styles.sendButton, { backgroundColor: theme.colors.accent }, sending && styles.disabled]} onPress={sendMessage} disabled={sending || chat.blocked || Boolean(editing && mentionChatEnabled && mentionRecipientsLoading)}><Text style={styles.sendText}>Send</Text></Pressable></View>
      </KeyboardAvoidingView>
      {momentsOpen ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]}>
          <MomentsScreen themeSettings={themeSettings} initialStoryId={momentsTargetStoryId} initialReactionEmoji={momentsTargetReactionEmoji} onBack={() => { setMomentsOpen(false); setMomentsTargetStoryId(null); setMomentsTargetReactionEmoji(''); }} />
        </View>
      ) : null}
      <Modal visible={fontColorOpen && (chat.type === 'private' || (!chat.isGroup && !chat.isPublic && !chat.type))} transparent animationType="fade" onRequestClose={() => setFontColorOpen(false)}>
        <Pressable onPress={() => setFontColorOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.42)', justifyContent: 'flex-end', padding: 18 }}>
          <Pressable onPress={event => event.stopPropagation()} style={{ backgroundColor: theme.colors.composer, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 18, padding: 18 }}>
            <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '800', marginBottom: 5 }}>Choose message font color</Text>
            <Text style={{ color: theme.colors.secondary, fontSize: 12, marginBottom: 14 }}>Your selected color is used in all chats.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
              {CHAT_FONT_COLORS.map(option => <Pressable key={option.key} accessibilityRole="button" accessibilityLabel={option.label} disabled={fontColorSaving} onPress={() => saveFontColor(option.key)} style={{ width: '22%', alignItems: 'center', gap: 5 }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: option.key === 'default' ? theme.colors.background : (isDarkChatTheme ? option.dark : option.light), borderWidth: fontColor === option.key ? 3 : 1, borderColor: fontColor === option.key ? theme.colors.accent : theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>{fontColor === option.key ? <Text style={{ color: option.key === 'default' ? theme.colors.text : '#fff', fontWeight: '900' }}>✓</Text> : null}</View><Text style={{ color: theme.colors.text, fontSize: 11 }}>{option.label}</Text></Pressable>)}
            </View>
            <Pressable onPress={() => setFontColorOpen(false)} style={{ marginTop: 16, padding: 11, borderRadius: 10, backgroundColor: theme.colors.background, alignItems: 'center' }}><Text style={{ color: theme.colors.text, fontWeight: '700' }}>Close</Text></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      {chat.isGroup ? <GroupManagement
        visible={groupManagementOpen}
        group={{ ...chat, name: groupName, owner_id: groupOwnerId }}
        user={user}
        onClose={() => setGroupManagementOpen(false)}
        onGroupUpdated={updated => { setGroupName(updated.name || groupName); if (updated.owner_id) setGroupOwnerId(updated.owner_id); }}
        onGroupDeleted={onDeleted}
      /> : null}
      <UserProfileModal
        visible={profileOpen}
        userId={chat.other_user_id}
        fallbackName={chat.name}
        onClose={() => setProfileOpen(false)}
      />
      {chat.isGroup ? <MobileMenu
        themeSettings={themeSettings}
        visible={pollMenuVisible}
        initialScreen="poll"
        initialPollChatId={chat.id}
        user={user}
        onClose={() => setPollMenuVisible(false)}
      /> : null}
    </SafeAreaView>
  );
}

function NotificationSettings({ preferences, onBack, onChange, onPrivacy, onAppearance, onAccountTool, initialSection = 'notifications' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = async changes => { if (busy) return; setBusy(true); setError(''); try { await onChange(changes); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const items = [['enabled', 'Push notifications'], ['message', 'Messages'], ['group', 'Groups'], ['attachment', 'Attachments'], ['system', 'System']];
  return (
    <SafeAreaView style={styles.appPage} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={onBack}><Text style={styles.back}>‹ Back</Text></Pressable>
        <Text style={styles.headerTitle}>Settings</Text><View style={{ width: 54 }} />
      </View>
      <ScrollView contentContainerStyle={styles.settingsCard}>
        {initialSection === 'account' ? <Text style={styles.settingsIntro}>Account tools</Text> : null}
        <Pressable onPress={onAppearance} style={styles.settingRow}><Text style={styles.settingLabel}>Appearance & Chat Theme</Text><Text>›</Text></Pressable>
        {[['saved_messages', 'Saved messages'], ['sessions', 'Devices & sessions']].map(([id, label]) => <Pressable key={id} onPress={() => onAccountTool(id)} style={styles.settingRow}><Text style={styles.settingLabel}>{label}</Text><Text>›</Text></Pressable>)}
        <Pressable onPress={onPrivacy} style={styles.settingRow}><Text style={styles.settingLabel}>Privacy & Account</Text><Text>›</Text></Pressable>
        <Text style={styles.settingsIntro}>Choose push notifications for your account on every device.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {items.map(([key, label]) => <View key={key} style={styles.settingRow}>
          <Text style={styles.settingLabel}>{label}</Text>
          <Switch disabled={busy} value={Boolean(preferences?.[key])} onValueChange={value => update({ [key]: value })} />
        </View>)}
      </ScrollView>
    </SafeAreaView>
  );
}

function ChatsScreen({ session, privacySettings, onLogout, onSettings, initialChatId, onInitialChatConsumed, onProfileUpdated, messaging, localMessages, localMessageError, deliveredMessage, themeSettings, pendingMentionMessageId, setPendingMentionMessageId }) {
  const appTheme = resolveChatTheme(themeSettings);
  const [section, setSection] = useState('all');
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedChat, setSelectedChat] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [menuInitialScreen, setMenuInitialScreen] = useState('menu');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [momentsOpen, setMomentsOpen] = useState(false);
  const [creatorClicksOpen, setCreatorClicksOpen] = useState(false);
  const [momentsTargetStoryId, setMomentsTargetStoryId] = useState(null);
  const lastBackPressRef = useRef(0);
  const [failedAvatarIds, setFailedAvatarIds] = useState(() => new Set());
  const chatPageRef = useRef(1);
  const chatHasMoreRef = useRef(true);
  const chatLoadingMoreRef = useRef(false);

  const loadChats = useCallback(async (refresh = false, silent = false, requestedPage = null) => {
    if (section === 'contacts' || section === 'notifications' || section === 'public') {
      setLoading(false); setRefreshing(false); return;
    }
    const page = requestedPage || (refresh || silent ? 1 : chatPageRef.current);
    if (page > 1 && (chatLoadingMoreRef.current || !chatHasMoreRef.current)) return;
    if (page > 1) chatLoadingMoreRef.current = true;
    const cacheKey = `${session?.user?.id || 'anonymous'}:${section}`;
    const cached = homeChatCache.get(cacheKey);
    if (page === 1 && cached && Array.isArray(cached.chats)) {
      setChats(cached.chats);
      chatPageRef.current = Math.max(1, Number(cached.page) || 1);
      chatHasMoreRef.current = Boolean(cached.hasMore);
      setLoading(false);
    }
    if (!silent) refresh ? setRefreshing(true) : setLoading(!(cached && Array.isArray(cached.chats)));
    setError('');
    try {
      const types = section === 'all' ? ['private', 'group'] : [section === 'groups' ? 'group' : 'private'];
      const pageLimit = section === 'all' ? 10 : 20;
      const results = await Promise.all(types.map(type => apiClient.get(ApiRoute.CHATS, { query: { type, page, limit: pageLimit } })));
      const incoming = results.flatMap((result, index) => normalizeChats(result.data.chats, types[index] === 'group'));
      const hasMore = results.some(result => Boolean(result.data.pagination?.has_more));
      const sortChats = items => items.sort((a, b) => String(b.last_message_at || b.created_at || '').localeCompare(String(a.last_message_at || a.created_at || '')));
      const mergeChats = (...lists) => {
        const byId = new Map();
        lists.flat().forEach(chat => byId.set(`${chat.isGroup ? 'g' : 'p'}:${chat.id}`, chat));
        return sortChats(Array.from(byId.values()));
      };
      if (page === 1) {
        const preserveLoadedPages = cached && Number(cached.page) > 1;
        const nextChats = preserveLoadedPages ? mergeChats(incoming, cached.chats || []) : mergeChats(incoming);
        const restoredPage = preserveLoadedPages ? Number(cached.page) : 1;
        setChats(nextChats);
        chatPageRef.current = restoredPage;
        homeChatCache.set(cacheKey, { chats: nextChats, page: restoredPage, hasMore: hasMore || (preserveLoadedPages && Boolean(cached.hasMore)) });
      } else {
        const nextChats = mergeChats(cached?.chats || [], incoming);
        setChats(nextChats);
        chatPageRef.current = page;
        homeChatCache.set(cacheKey, { chats: nextChats, page, hasMore });
      }
      chatHasMoreRef.current = hasMore || (page === 1 && Number(cached?.page) > 1 && Boolean(cached?.hasMore));
    } catch (loadError) {
      setError(loadError.message || 'Unable to load chats.');
    } finally {
      setLoading(false); setRefreshing(false); chatLoadingMoreRef.current = false;
    }
  }, [section, session?.user?.id]);
  useEffect(() => {
    const timer = setInterval(() => { if (!selectedChat && AppState.currentState === 'active') loadChats(false, true); }, 15000);
    return () => clearInterval(timer);
  }, [loadChats, selectedChat]);

  useEffect(() => { chatPageRef.current = 1; chatHasMoreRef.current = true; loadChats(); }, [section, loadChats]);

  useEffect(() => {
    if (!initialChatId) return;
    const openInitial = async () => {
      const local = chats.find(item => Number(item.id) === Number(initialChatId));
      if (local) { setSelectedChat(local); onInitialChatConsumed?.(); return; }
      try {
        const [{ data: privateData }, { data: groupData }, { data: publicData }] = await Promise.all([
          platformApi.listChats('private'),
          platformApi.listChats('group'),
          platformApi.listChats('public'),
        ]);
        const target = [
          ...normalizeChats(privateData.chats, false),
          ...normalizeChats(groupData.chats, true),
          ...(publicData.chats || []).map(chat => ({ ...chat, id: Number(chat.id), isPublic: true, isGroup: false })),
        ].find(item => Number(item.id) === Number(initialChatId));
        if (target) { setSelectedChat(target); onInitialChatConsumed?.(); }
      } catch {}
    };
    openInitial();
  }, [chats, initialChatId]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedChat) {
        setSelectedChat(null);
        return true;
      }
      if (section !== 'all') {
        setSection('all');
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        BackHandler.exitApp();
        return true;
      }
      lastBackPressRef.current = now;
      ToastAndroid.show('Press back again to exit CloudComAI', ToastAndroid.SHORT);
      return true;
    });
    return () => subscription.remove();
  }, [selectedChat, section]);

  const openMenu = initialScreen => {
    setMenuInitialScreen(initialScreen || 'menu');
    setMenuVisible(true);
  };
  const openChatFromNotification = async (chatId, messageId = null) => {
    try {
      const [{ data: privateData }, { data: groupData }, { data: publicData }] = await Promise.all([
        platformApi.listChats('private'),
        platformApi.listChats('group'),
        platformApi.listChats('public'),
      ]);
      const target = [
        ...normalizeChats(privateData.chats, false),
        ...normalizeChats(groupData.chats, true),
        ...(publicData.chats || []).map(chat => ({ ...chat, id: Number(chat.id), isPublic: true, isGroup: false })),
      ].find(item => Number(item.id) === Number(chatId));
      if (!target) {
        throw new Error('This chat is no longer available to your account. Return to Mentions and refresh the list.');
      }
      setPendingMentionMessageId(Number(messageId) || null);
      setSection(target.isPublic ? 'public' : target.isGroup ? 'groups' : 'private');
      setSelectedChat(target);
    } catch (e) {
      setError(e.message || 'Unable to open notification chat.');
      throw e;
    }
  };

  if (selectedChat) return <ChatDetail initialMessageId={pendingMentionMessageId} onInitialMessageHandled={() => setPendingMentionMessageId(null)} privacySettings={privacySettings} messaging={messaging} localMessages={localMessages} localMessageError={localMessageError} deliveredMessage={deliveredMessage} key={selectedChat.id} chat={selectedChat} user={session.user} themeSettings={themeSettings} onBack={() => { setSelectedChat(null); loadChats(false, true); }} onDeleted={() => { setSelectedChat(null); loadChats(true); }} />;

  const filteredChats = searchText.trim()
    ? chats.filter(item => `${item.name || ''} ${item.preview || ''}`.toLowerCase().includes(searchText.trim().toLowerCase()))
    : chats;
  const navItems = [['all','Chats','💬'],['public','Public','🌐'],['contacts','Contacts','👥'],['notifications','Alerts','🔔'],['groups','Groups','👪']];
  const topTabs = [['all','All Chats'],['private','Private'],['groups','Groups'],['public','Public Chats'],['contacts','Contacts']];

  return (
    <SafeAreaView style={[styles.mobileHome,{backgroundColor:appTheme.colors.background}]} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={appTheme.colors.background} />
      <View style={[styles.mobileTopBar,{backgroundColor:appTheme.colors.background,borderBottomColor:appTheme.colors.border}]}>
        <Pressable style={styles.topIconButton} onPress={() => openMenu('menu')}><Text style={[styles.topIconText,{color:appTheme.colors.text}]}>☰</Text></Pressable>
        <View style={styles.mobileBrand}><Image source={require('./assets/app-icon.png')} style={styles.mobileBrandIcon} resizeMode="contain" /><Text style={[styles.mobileBrandText,{color:appTheme.colors.text}]}>CloudComAI</Text></View>
        <View style={styles.mobileTopActions}>
          <Pressable style={styles.topIconButton} onPress={() => { setSearchOpen(value => !value); setSearchText(''); }}><Text style={styles.topIconText}>⌕</Text></Pressable>
        </View>
      </View>
      {searchOpen ? <View style={styles.mobileSearchWrap}><TextInput style={styles.mobileSearchInput} value={searchText} onChangeText={setSearchText} autoFocus placeholder="Search conversations" placeholderTextColor="#8a94a6" /></View> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.horizontalStrip,{backgroundColor:appTheme.colors.background}]} contentContainerStyle={styles.quickActions}>
        <Pressable style={styles.quickAction} onPress={() => openMenu('private')} accessibilityLabel="New private chat"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>＋</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>New Chat</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => openMenu('group')} accessibilityLabel="Create group"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>👪</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>New Group</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => setMomentsOpen(true)} accessibilityLabel="Open Moments"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>◉</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Moments</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => setSection('contacts')} accessibilityLabel="Open contacts"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>👥</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Contacts</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={onSettings} accessibilityLabel="Open settings"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>⚙</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Settings</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => setCreatorClicksOpen(true)} accessibilityLabel="Open Creator Clicks"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>✦</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Creator Clicks</Text></Pressable>
        <Pressable style={styles.quickAction} onPress={() => openMenu('poll')} accessibilityLabel="Create poll"><View style={[styles.quickCircle,{backgroundColor:appTheme.colors.background,borderColor:appTheme.colors.accent}]}><Text style={[styles.quickIcon,{color:appTheme.colors.accent}]}>▥</Text></View><Text style={[styles.quickLabel,{color:appTheme.colors.text}]}>Polls</Text></Pressable>
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.categoryStrip,{backgroundColor:appTheme.colors.background}]} contentContainerStyle={styles.categoryTabs}>
        {topTabs.map(([value,label]) => <Pressable key={value} style={[styles.categoryTab, section === value && styles.categoryTabActive, section === value && {backgroundColor:appTheme.colors.panel}]} onPress={() => { setSection(value); setSearchText(''); }}><Text style={[styles.categoryTabText,{color:appTheme.colors.text},section === value && styles.categoryTabTextActive]}>{label}</Text></Pressable>)}
      </ScrollView>

      <View style={[styles.mobileContent,{backgroundColor:appTheme.colors.background}]}>
        {section === 'contacts' ? <ContactsList themeSettings={themeSettings} onOpenChat={chat => { setSection('private'); setSelectedChat(chat); }} />
          : section === 'notifications' ? <NotificationsList themeSettings={themeSettings} onOpenChat={openChatFromNotification} />
          : section === 'public' ? <PublicChatsList onOpenChat={chat => { setSection('public'); setSelectedChat(chat); }} />
          : <>
            {error ? <Text style={styles.listError}>{error}</Text> : null}
            {loading ? <ActivityIndicator style={styles.loader} color="#3157d5" /> : <FlatList
              data={filteredChats}
              onEndReached={() => loadChats(false, true, chatPageRef.current + 1)}
              onEndReachedThreshold={0.4}
              keyExtractor={item => `${item.isGroup ? 'g' : 'p'}-${item.id}`}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadChats(true)} />}
              contentContainerStyle={filteredChats.length ? styles.mobileChatList : styles.emptyList}
              ListEmptyComponent={<Text style={styles.emptyText}>No conversations found.</Text>}
              renderItem={({ item }) => {
                const imageId = item.isGroup ? item.id : (item.other_user_id || item.id);
                const title = item.name || 'Conversation';
                const presenceStatus = !item.isGroup && !item.isPublic && item.other_user_id ? (item.presence_status || (item.online ? 'ONLINE' : 'OFFLINE')) : 'OFFLINE';
                return <Pressable onPress={() => setSelectedChat(item)} style={[styles.mobileChatRow,{backgroundColor:appTheme.colors.surface || appTheme.colors.background,borderColor:appTheme.colors.border}]}>
                  <View style={styles.mobileAvatar}>{failedAvatarIds.has(`${item.isGroup ? 'group' : 'user'}:${imageId}`) ? <View style={styles.mobileAvatarFallback}><Text style={styles.mobileAvatarText}>{title[0]?.toUpperCase() || 'C'}</Text></View> : <Image source={{ uri: mediaUrl(item.isGroup ? 'group' : 'user', imageId, item.image_version) }} style={styles.mobileAvatarImage} onError={() => setFailedAvatarIds(current => { const next = new Set(current); next.add(`${item.isGroup ? 'group' : 'user'}:${imageId}`); return next; })} />}</View>
                  <View style={styles.mobileChatMeta}><Text numberOfLines={1} style={[styles.mobileChatName,{color:appTheme.colors.text}]}>{title}</Text><Text numberOfLines={1} style={[styles.mobilePreview,{color:appTheme.colors.secondary}]}>{localMessages?.drafts?.[String(item.id)] ? `Draft: ${localMessages.drafts[String(item.id)]}` : item.preview || (item.isGroup ? 'Group conversation' : 'Private conversation')}</Text></View>
                  <View style={styles.mobileChatRight}><Text style={[styles.mobileTime,{color:appTheme.colors.secondary}]}>{compactTime(item.last_message_at || item.created_at)}</Text>{Number(item.unread || 0) > 0 ? <View style={[styles.mobileUnread,{backgroundColor:appTheme.colors.accent}]}><Text style={styles.mobileUnreadText}>{Number(item.unread) > 99 ? '99+' : item.unread}</Text></View> : null}</View>
                </Pressable>;
              }}
            />}
          </>}
      </View>

      {section !== 'notifications' && section !== 'contacts' && section !== 'public' ? <Pressable style={[styles.floatingChatButton,{backgroundColor:appTheme.colors.accent}]} onPress={() => openMenu(section === 'groups' ? 'group' : 'private')}><Text style={styles.floatingChatIcon}>💬</Text></Pressable> : null}

      <View style={[styles.bottomNav,{backgroundColor:appTheme.colors.background,borderTopColor:appTheme.colors.border}]}>
        {navItems.map(([value,label,icon]) => {
          const active = (value === 'all' && (section === 'all' || section === 'private')) || section === value;
          return <Pressable key={value} style={styles.bottomNavItem} onPress={() => setSection(value)}><Text style={[styles.bottomNavIcon,{color:active?appTheme.colors.accent:appTheme.colors.text}]}>{icon}</Text><Text style={[styles.bottomNavLabel,{color:active?appTheme.colors.accent:appTheme.colors.text},active&&styles.bottomNavLabelActive]}>{label}</Text></Pressable>;
        })}
      </View>

      <MobileMenu
        themeSettings={themeSettings}
        visible={menuVisible}
        initialScreen={menuInitialScreen}
        user={session.user}
        onClose={() => setMenuVisible(false)}
        onOpenNotificationSettings={onSettings}
        onLogout={onLogout}
        onProfileUpdated={onProfileUpdated}
        onChatCreated={chat => { setMenuVisible(false); setSection('private'); setChats(current => [chat, ...current.filter(item => Number(item.id) !== Number(chat.id) || item.isGroup)]); setSelectedChat(chat); }}
        onGroupCreated={group => { setMenuVisible(false); setSection('groups'); setChats(current => [group, ...current.filter(item => Number(item.id) !== Number(group.id) || !item.isGroup)]); setSelectedChat(group); }}
      />
      {creatorClicksOpen ? <View style={[StyleSheet.absoluteFill, { zIndex: 1100, elevation: 1100 }]}><CreatorClicksScreen user={session.user} themeSettings={themeSettings} onBack={() => setCreatorClicksOpen(false)} /></View> : null}
      {momentsOpen ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]}>
          <MomentsScreen themeSettings={themeSettings} initialStoryId={momentsTargetStoryId} onBack={() => { setMomentsOpen(false); setMomentsTargetStoryId(null); }} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function compactTime(value) {
  if (!value) return '';
  const normalized = String(value).includes('T') ? String(value) : String(value).replace(' ', 'T');
  const date = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
function AppLockScreen({ onUnlocked }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const unlock = async () => {
    if (pin.length < 4) return;
    const ok = await verifyAppLockPin(pin);
    if (ok) {
      setPin('');
      setError('');
      onUnlocked();
    } else {
      setPin('');
      setError('Incorrect PIN.');
    }
  };
  return <SafeAreaView style={styles.loginPage} edges={['top','bottom','left','right']}>
    <View style={styles.appLockCard}>
      <Image source={require('./assets/app-icon.png')} style={styles.appLockIcon} resizeMode="contain" />
      <Text style={styles.title}>CloudComAI locked</Text>
      <Text style={styles.subtitle}>Enter your App Lock PIN to continue.</Text>
      <TextInput
        autoFocus
        style={styles.input}
        value={pin}
        onChangeText={value => setPin(value.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        placeholder="App Lock PIN"
        placeholderTextColor="#7f8aa3"
        onSubmitEditing={unlock}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.primaryButton} onPress={unlock}><Text style={styles.primaryButtonText}>Unlock</Text></Pressable>
    </View>
  </SafeAreaView>;
}

function AppContent() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null);
  const [notificationPreferences, setNotificationPreferencesState] = useState(null);
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState('notifications');
  const [showPrivacySettings, setShowPrivacySettings] = useState(false);
  const [showChatThemeSettings, setShowChatThemeSettings] = useState(false);
  const [accountTool, setAccountTool] = useState(null);
  const [chatThemeSettings, setChatThemeSettings] = useState({ id: 'modern-blue', selected: false });
  const [privacySettings, setPrivacySettings] = useState({ media_auto_download: false });
  const [initialChatId, setInitialChatId] = useState(null);
  const [pendingMentionMessageId, setPendingMentionMessageId] = useState(null);
  const [appLocked, setAppLocked] = useState(false);
  const [deliveredMessage, setDeliveredMessage] = useState(null);
  const { store: messaging, state: localMessages, error: localMessageError } = useMessagingStore(session?.user?.id, setDeliveredMessage);


  useEffect(() => subscribeToSessionExpiration(() => {
    homeChatCache.clear();
    setSession(null);
    setShowNotificationSettings(false);
    setShowPrivacySettings(false);
    setShowChatThemeSettings(false);
    setAccountTool(null); setDeliveredMessage(null);
    setInitialChatId(null);
  }), []);

  useEffect(() => {
    let active = true;
    Promise.all([sessionManager.getSession(), getNotificationPreferences(), isAppLockEnabled(), getChatThemeSettings()]).then(([saved, preferences, lockEnabled, themeSettings]) => {
      if (active) {
        setSession(saved);
        setNotificationPreferencesState(preferences);
        setAppLocked(Boolean(saved && lockEnabled));
        setChatThemeSettings(themeSettings);
        setReady(true);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session) { setPrivacySettings({ media_auto_download: false }); return undefined; }
    let active = true;
    platformApi.getPrivacySettings().then(({ data }) => { if (active) setPrivacySettings(data.settings || {}); }).catch(() => {});
    return () => { active = false; };
  }, [session?.token]);

  useEffect(() => {
    let backgrounded = false;
    const subscription = AppState.addEventListener('change', async nextState => {
      if (nextState !== 'active') {
        backgrounded = true;
        return;
      }
      if (backgrounded && session && !isAppLockResumeSuppressed() && await isAppLockEnabled()) setAppLocked(true);
      backgrounded = false;
    });
    return () => subscription.remove();
  }, [session]);

  useEffect(() => {
    if (Platform.OS !== 'android' || (!showNotificationSettings && !showPrivacySettings && !showChatThemeSettings && !accountTool)) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (accountTool) setAccountTool(null);
      else if (showChatThemeSettings) setShowChatThemeSettings(false);
      else if (showPrivacySettings) setShowPrivacySettings(false);
      else setShowNotificationSettings(false);
      return true;
    });
    return () => subscription.remove();
  }, [showNotificationSettings, showPrivacySettings, showChatThemeSettings, accountTool]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    const syncNotifications = async () => {
      try {
        const { data } = await platformApi.getNotificationPreferences();
        if (!active) return;
        await setNotificationPreferences(data.preferences);
        if (!active) return;
        setNotificationPreferencesState(data.preferences);
      } catch { if (!active) return; }
      const device = await requestNotificationPermission();
      if (!active || await sessionManager.getToken() !== session.token) return;
      if (device?.data) { await rememberDeviceToken(device.data); await platformApi.registerDeviceToken({ token: device.data, platform: Platform.OS.toUpperCase() }, { headers: { Authorization: `Bearer ${session.token}` } }); }
      else await forgetDeviceToken(platformApi);
    };
    syncNotifications().catch(() => {});
    return () => { active = false; };
  }, [session?.token]);

  useEffect(() => {
    const openResponse = response => {
      const chatId = response?.notification?.request?.content?.data?.chat_id;
      if (Number.isSafeInteger(Number(chatId)) && Number(chatId) > 0) { setInitialChatId(Number(chatId)); setAccountTool(null); setShowChatThemeSettings(false); setShowNotificationSettings(false); setShowPrivacySettings(false); }
    };
    getLastNotificationResponse().then(openResponse).catch(() => null);
    const subscription = subscribeToNotificationResponses(openResponse);
    return () => subscription.remove();
  }, []);

  const logout = async () => {
    homeChatCache.clear();
    messaging?.stop();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try { await platformApi.logoutSession(await getRememberedDeviceToken(), { signal: controller.signal }); } catch {}
    finally { clearTimeout(timer); }
    await clearRememberedDeviceToken();
    await setApplicationBadge(0);
    await sessionManager.clearSession();
    setSession(null); setAccountTool(null); setShowNotificationSettings(false); setShowPrivacySettings(false); setInitialChatId(null); setDeliveredMessage(null);
  };
  const acceptRotatedSession = async data => {
    const next = { token: data.token, user: { ...session.user, ...data.user } };
    await sessionManager.setSession(next); setSession(next);
  };

  if (!ready) return <SafeAreaView style={styles.splash} edges={['top', 'bottom', 'left', 'right']}><Image source={require('./assets/splash-logo.png')} style={styles.splashLogo} resizeMode="contain" /><ActivityIndicator color="#3157d5" /><Text style={styles.splashText}>Loading CloudComAI…</Text></SafeAreaView>;
  if (!session) return <AuthScreen onAuthenticated={async nextSession => {
    setSession(nextSession);
    setAppLocked(await isAppLockEnabled());
  }} />;
  if (appLocked) return <AppLockScreen onUnlocked={() => setAppLocked(false)} />;
  if (accountTool) return <AccountTools themeSettings={chatThemeSettings} key={accountTool} mode={accountTool} onBack={() => setAccountTool(null)} onLogout={logout} onSessionRotated={acceptRotatedSession} onOpenChat={id => { setInitialChatId(id); setAccountTool(null); setShowNotificationSettings(false); }} />;
  if (session && !chatThemeSettings?.selected) return <ChatThemeSettings required value={chatThemeSettings} onChange={setChatThemeSettings} />;
  if (showChatThemeSettings) return <ChatThemeSettings value={chatThemeSettings} onChange={setChatThemeSettings} onBack={() => setShowChatThemeSettings(false)} />;
  if (showPrivacySettings) return <PrivacySettings themeSettings={chatThemeSettings} onBack={() => setShowPrivacySettings(false)} />;
  if (showNotificationSettings) return <NotificationSettings initialSection={settingsInitialSection} onAccountTool={setAccountTool} preferences={notificationPreferences} onBack={() => setShowNotificationSettings(false)} onPrivacy={() => setShowPrivacySettings(true)} onAppearance={() => setShowChatThemeSettings(true)} onChange={async changes => { const { data } = await platformApi.updateNotificationPreferences(changes); await setNotificationPreferences(data.preferences); setNotificationPreferencesState(data.preferences); if (data.preferences.enabled) { const device = await requestNotificationPermission(); if (device?.data) { await rememberDeviceToken(device.data); await platformApi.registerDeviceToken({ token: device.data, platform: Platform.OS.toUpperCase() }); } } }} />;
  return <ChatsScreen
    messaging={messaging} localMessages={localMessages} localMessageError={localMessageError} deliveredMessage={deliveredMessage}
    pendingMentionMessageId={pendingMentionMessageId} setPendingMentionMessageId={setPendingMentionMessageId}
    session={session}
    privacySettings={privacySettings}
    onLogout={logout}
    onSettings={section => { setSettingsInitialSection(section || 'notifications'); if (section === 'privacy') setShowPrivacySettings(true); else setShowNotificationSettings(true); }}
    initialChatId={initialChatId}
    themeSettings={chatThemeSettings}
    onInitialChatConsumed={() => setInitialChatId(null)}
    onProfileUpdated={async user => {
      const next = { ...session, user };
      await sessionManager.setSession(next);
      setSession(next);
    }}
  />;
}

export default function App() {
  useEffect(() => {
    // Apply capture protection for the entire mobile app, not only while a chat is open.
    // Android uses FLAG_SECURE to block screenshots and screen recordings. iOS has
    // platform limitations and cannot reliably prevent user-initiated screenshots/recordings.
    const appCaptureProtectionKey = 'cloudcomai-app-wide-capture-protection';
    ScreenCapture.preventScreenCaptureAsync(appCaptureProtectionKey).catch(() => {});
    return () => {
      ScreenCapture.allowScreenCaptureAsync(appCaptureProtectionKey).catch(() => {});
    };
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppContent />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({mentionSuggestions:{maxHeight:180,borderTopWidth:1,borderLeftWidth:1,borderRightWidth:1},mentionSuggestion:{minHeight:46,paddingHorizontal:14,paddingVertical:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1},mentionSuggestionName:{fontWeight:'800',fontSize:14},mentionSuggestionMeta:{fontSize:12,marginLeft:10,flexShrink:1},
  success: { marginBottom: 12, color: '#166534', lineHeight: 20 },
  searchRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 10 }, contextBar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: '#dfe4ee', backgroundColor: '#f8faff' }, contextBarText: { flex: 1, minWidth: 0 }, contextBarLabel: { color: '#3157d5', fontWeight: '800', fontSize: 11 }, contextBarValue: { color: '#475569', fontSize: 12, marginTop: 2 }, contextBarClose: { color: '#64748b', fontSize: 24, paddingHorizontal: 8 }, replyPreview: { padding: 8, marginBottom: 8, borderLeftWidth: 3, borderLeftColor: '#3157d5', borderRadius: 6, backgroundColor: '#f8faff' }, replySender: { color: '#3157d5', fontSize: 10, fontWeight: '800' }, replyText: { color: '#64748b', fontSize: 11, marginTop: 2 }, messageActions: { flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'space-around', alignItems: 'stretch', gap: 2, marginTop: 8, paddingHorizontal: 4, paddingVertical: 7, borderWidth: 1, borderRadius: 16, elevation: 3, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }, messageActionButton: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 1 }, messageActionIcon: { color: '#1677c8', fontSize: 22, fontWeight: '800', lineHeight: 24 }, messageActionLabel: { marginTop: 2, color: '#172033', fontSize: 9, fontWeight: '700' }, messageActionText: { color: '#3157d5', fontSize: 11, fontWeight: '700' }, selectedMessage: { borderWidth: 1.5, borderColor: '#3157d5' }, highlightedMessage: { borderWidth: 2, borderColor: '#f59e0b' }, attachmentCard: { width: '94%', maxHeight: '82%', padding: 18, borderRadius: 18, backgroundColor: '#fff' }, attachmentMenuOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, backgroundColor: '#0008' }, attachmentMenuCard: { width: '100%', maxWidth: 420, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, borderRadius: 3, backgroundColor: '#fff', elevation: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12 }, attachmentMenuHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }, attachmentMenuClose: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }, attachmentMenuCloseText: { color: '#374151', fontSize: 25, lineHeight: 27 }, attachmentMenuHint: { marginTop: -4, marginBottom: 22, color: '#172033', fontSize: 16, lineHeight: 20 }, attachmentMenuActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, attachmentMenuOption: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' }, attachmentMenuOptionText: { color: '#008577', fontSize: 13, fontWeight: '700', textAlign: 'center' }, attachmentMenuCancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }, attachmentTitle: { fontSize: 18, fontWeight: '800', color: '#172033', marginBottom: 12 }, attachmentPreview: { width: '100%', height: 300, borderRadius: 12, backgroundColor: '#f3f4f6' }, documentPreview: { minHeight: 180, alignItems: 'center', justifyContent: 'center', padding: 20, borderRadius: 12, backgroundColor: '#f8faff' }, documentIcon: { fontSize: 50 }, documentName: { marginTop: 10, fontSize: 15, fontWeight: '800', color: '#172033', textAlign: 'center' }, documentSize: { marginTop: 5, color: '#68748a', fontSize: 11 }, attachmentSending: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }, attachmentProgress: { color: '#3157d5', fontWeight: '700' }, attachmentError: { marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: '#fff1f2', flexDirection: 'row', justifyContent: 'space-between' }, attachmentErrorText: { flex: 1, color: '#b91c1c' }, attachmentActions: { marginTop: 14, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 18 }, attachmentSend: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: 10, backgroundColor: '#3157d5' }, attachmentSendText: { color: '#fff', fontWeight: '800' }, cancelText: { color: '#68748a', fontWeight: '700', paddingVertical: 11, paddingHorizontal: 4 }, cancelTextActive: { color: '#3157d5', fontWeight: '800' }, messageDeleteAction: { color: '#b91c1c' }, moderationMessage: { alignSelf: 'center', maxWidth: '90%', marginVertical: 8, padding: 12, borderRadius: 12, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa' }, moderationTitle: { color: '#9a3412', fontSize: 11, fontWeight: '800', textAlign: 'center' }, moderationText: { marginTop: 4, color: '#7c2d12', fontSize: 12, lineHeight: 17, textAlign: 'center' }, moderationTime: { marginTop: 5, color: '#a16207', fontSize: 9, textAlign: 'center' }, searchLink: { color: '#3157d5', fontWeight: '600' }, searchBox: { paddingHorizontal: 14, paddingBottom: 8 }, messageDelete: { alignSelf: 'flex-end', color: '#68748a', fontSize: 11, paddingTop: 8 }, sender: { color: '#68748a', fontSize: 11, fontWeight: '700', marginBottom: 5 },
  headerActions: { flexDirection: 'row', gap: 12, alignItems: 'center', flexShrink: 0 }, headerIdentity: { flex: 1, minWidth: 0, paddingRight: 12 }, chatHeaderIdentityRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 }, chatHeaderIdentity: { flex: 1, minWidth: 0, alignItems: 'flex-start', paddingHorizontal: 0 }, headerProfileHint: { marginTop: 2, color: '#dbe4ff', fontSize: 10, fontWeight: '600' }, settingsCard: { margin: 16, padding: 18, borderRadius: 16, backgroundColor: '#fff' }, settingsIntro: { color: '#68748a', marginBottom: 8 }, settingRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#edf0f5' }, settingLabel: { flex: 1, flexShrink: 1, paddingRight: 8, color: '#172033', fontSize: 15, fontWeight: '600' },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#f5f7fb' }, splashLogo: { width: 180, height: 72, marginBottom: 8 }, splashText: { color: '#526078' },
  loginPage: { flex: 1, backgroundColor: '#eef2ff' }, appLockCard: { margin: 24, padding: 24, borderRadius: 20, backgroundColor: '#fff', alignSelf: 'stretch', marginTop: '45%' }, appLockIcon: { width: 58, height: 58, alignSelf: 'center' }, authKeyboard: { flex: 1 }, authScroll: { flexGrow: 1, justifyContent: 'center', padding: 24 }, loginCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, shadowColor: '#111827', shadowOpacity: 0.12, shadowRadius: 20, elevation: 4 }, authLogo: { width: 176, height: 60, alignSelf: 'center', marginBottom: 4 },
  logo: { width: 56, height: 56, alignSelf: 'center', borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#3157d5' }, logoText: { color: '#fff', fontSize: 28, fontWeight: '800' }, title: { marginTop: 14, textAlign: 'center', fontSize: 27, fontWeight: '800', color: '#172033' }, subtitle: { marginTop: 6, marginBottom: 22, textAlign: 'center', color: '#68748a' },
  input: { minHeight: 50, marginBottom: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: '#d8deea', borderRadius: 12, color: '#172033', backgroundColor: '#fbfcff' },
  userIdHint: { marginTop: -7, marginBottom: 12, color: '#68748a', fontSize: 12, lineHeight: 17 }, showPasswordRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 9, marginTop: -2, marginBottom: 14, minHeight: 28 }, showPasswordCheckbox: { width: 20, height: 20, borderWidth: 1.5, borderColor: '#9aa6ba', borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }, showPasswordCheckboxChecked: { borderColor: '#3157d5', backgroundColor: '#3157d5' }, showPasswordCheckmark: { color: '#fff', fontSize: 14, lineHeight: 17, fontWeight: '900' }, showPasswordText: { color: '#68748a', fontSize: 13 }, rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -2, marginBottom: 14 }, rememberCheck: { width: 22, height: 22, textAlign: 'center', textAlignVertical: 'center', borderRadius: 6, overflow: 'hidden', color: '#fff', backgroundColor: '#3157d5', fontWeight: '800' }, rememberText: { flex: 1, color: '#68748a', fontSize: 12 }, genderRow: { flexDirection: 'row', gap: 10, marginBottom: 12 }, genderButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d8deea', borderRadius: 12, backgroundColor: '#fbfcff' }, genderButtonActive: { borderColor: '#3157d5', backgroundColor: '#eef2ff' }, genderButtonText: { color: '#68748a', fontWeight: '700' }, genderButtonTextActive: { color: '#3157d5' }, authSwitchRow: { marginTop: 18, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }, authSwitchText: { color: '#68748a', fontSize: 13 }, authSwitchLink: { color: '#3157d5', fontWeight: '800', fontSize: 13 }, error: { marginBottom: 12, color: '#dc2626' }, primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#3157d5' }, primaryButtonText: { color: '#fff', fontWeight: '700', fontSize: 16 }, pressed: { opacity: 0.85 }, disabled: { opacity: 0.65 },
  mobileHome: { flex: 1, backgroundColor: '#fff' },
  mobileTopBar: { minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#edf0f5', backgroundColor: '#fff' },
  topIconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  topIconText: { color: '#172033', fontSize: 24, fontWeight: '700' },
  mobileBrand: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 4 },
  mobileBrandIcon: { width: 34, height: 34, marginRight: 8 },
  mobileBrandText: { color: '#172033', fontSize: 21, fontWeight: '900' },
  mobileTopActions: { flexDirection: 'row', gap: 2 },
  mobileSearchWrap: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#fff' },
  mobileSearchInput: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#f2f5fa', color: '#172033' },
  horizontalStrip: { flexGrow: 0, flexShrink: 0, height: 112, backgroundColor: '#fff' },
  quickActions: { height: 112, paddingHorizontal: 12, paddingVertical: 12, gap: 14, alignItems: 'flex-start', borderBottomWidth: 1, borderBottomColor: '#edf0f5' },
  quickAction: { width: 68, alignItems: 'center' },
  quickCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#dbe4ff', backgroundColor: '#f8faff' },
  quickIcon: { fontSize: 21, color: '#3157d5', fontWeight: '800' },
  quickLabel: { marginTop: 5, color: '#4b5563', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  categoryStrip: { flexGrow: 0, flexShrink: 0, height: 54, backgroundColor: '#fff' },
  categoryTabs: { height: 54, paddingHorizontal: 10, alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#edf0f5' },
  categoryTab: { minHeight: 38, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  categoryTabActive: { backgroundColor: '#eef2ff' },
  categoryTabText: { color: '#596579', fontSize: 12, fontWeight: '700' },
  categoryTabTextActive: { color: '#3157d5' },
  mobileContent: { flex: 1, backgroundColor: '#fff' },
  mobileChatList: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 96 },
  mobileChatRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginBottom: 8, borderWidth: 1, borderRadius: 16, overflow: 'hidden', borderColor: '#edf0f5', backgroundColor: '#fff' },
  mobileAvatar: { width: 50, height: 50, borderRadius: 25, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#eef2ff' },
  mobileAvatarImage: { ...StyleSheet.absoluteFillObject, width: 50, height: 50, zIndex: 2 },
  mobileAvatarFallback: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  mobileAvatarText: { color: '#3157d5', fontSize: 18, fontWeight: '800' },
  mobileChatMeta: { flex: 1, minWidth: 0, marginLeft: 12 },
  mobileChatName: { color: '#111827', fontSize: 16, fontWeight: '800' },
  mobilePreview: { marginTop: 4, color: '#667085', fontSize: 13 },
  mobileChatRight: { minWidth: 58, alignItems: 'flex-end', justifyContent: 'center', marginLeft: 8 },
  mobileTime: { color: '#667085', fontSize: 10 },
  mobileUnread: { minWidth: 23, height: 23, paddingHorizontal: 6, marginTop: 7, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#3157d5' },
  mobileUnreadText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  floatingChatButton: { position: 'absolute', right: 20, bottom: 88, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#3157d5', elevation: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8 },
  floatingChatIcon: { fontSize: 24 },
  bottomNav: { minHeight: 68, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#e5e7eb', backgroundColor: '#fff' },
  bottomNavItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  bottomNavIcon: { color: '#4b5563', fontSize: 18, fontWeight: '700' },
  bottomNavIconActive: { color: '#3157d5' },
  bottomNavLabel: { marginTop: 3, color: '#4b5563', fontSize: 10, fontWeight: '600' },
  bottomNavLabelActive: { color: '#3157d5', fontWeight: '800' },
    appPage: { flex: 1, backgroundColor: '#f5f7fb' }, chatKeyboard: { flex: 1 }, header: { paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#3157d5' }, headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800', flexShrink: 1 }, headerUser: { marginTop: 2, color: '#dbe4ff', fontSize: 12 }, logout: { color: '#fff', fontWeight: '700' }, back: { color: '#fff', fontWeight: '700', width: 54 }, deleteChat: { color: '#fee2e2', fontWeight: '700', textAlign: 'right', minWidth: 54 }, tabs: { flexDirection: 'row', padding: 8, margin: 14, borderRadius: 12, backgroundColor: '#e5eaf4' }, tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 9 }, activeTab: { backgroundColor: '#fff' }, tabText: { color: '#69758b', fontWeight: '700' }, activeTabText: { color: '#3157d5' },
  scrollToBottomButton: { position: 'absolute', right: 14, bottom: 12, width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }, scrollToBottomIcon: { fontSize: 22, fontWeight: '800', lineHeight: 24 }, chatHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 8 }, headerActionText: { fontSize: 18 }, loader: { marginTop: 50 }, messageArea: { flex: 1, minHeight: 0 }, list: { paddingHorizontal: 14, paddingBottom: 24 }, emptyList: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' }, emptyText: { color: '#718096', textAlign: 'center', padding: 18 }, listError: { marginHorizontal: 16, marginBottom: 8, padding: 10, borderRadius: 8, color: '#b91c1c', backgroundColor: '#fee2e2' }, chatRow: { minHeight: 76, marginBottom: 9, padding: 12, flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: '#fff' }, avatar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#dfe6ff', overflow: 'hidden' }, avatarImage: { ...StyleSheet.absoluteFillObject, width: 48, height: 48, zIndex: 2 }, avatarFallback: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#3157d5', fontSize: 18, fontWeight: '800' }, chatMeta: { flex: 1, marginHorizontal: 12 }, chatName: { color: '#172033', fontWeight: '700', fontSize: 15 }, preview: { marginTop: 5, color: '#778196', fontSize: 12 }, unread: { minWidth: 24, height: 24, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#3157d5' }, unreadText: { color: '#fff', fontSize: 11, fontWeight: '700' }, messageList: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 18, justifyContent: 'flex-end' }, messageBubble: { alignSelf: 'flex-start', maxWidth: '82%', marginBottom: 9, padding: 11, borderRadius: 14, backgroundColor: '#fff' }, myMessage: { alignSelf: 'flex-end', backgroundColor: '#dfe6ff' }, messageImage: { width: 220, height: 220, maxWidth: '100%', borderRadius: 10, marginBottom: 8, backgroundColor: '#e5eaf4' }, attachmentLabel: { color: '#3157d5', fontSize: 14, fontWeight: '600' }, messageText: { color: '#172033', fontSize: 15 }, messageTime: { alignSelf: 'flex-end', marginTop: 4, color: '#778196', fontSize: 10 }, emojiStrip: { flexGrow: 0, maxHeight: 54, borderTopWidth: 1, borderTopColor: '#edf0f5', backgroundColor: '#fff' }, emojiStripContent: { paddingHorizontal: 8, alignItems: 'center', gap: 4 }, emojiButton: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' }, emojiText: { fontSize: 26 }, composer: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 10, minHeight: 64, borderTopWidth: 1, borderTopColor: '#dfe4ee', backgroundColor: '#fff' }, emojiToggle: { minHeight: 46, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f3f4f6', flexShrink: 0 }, emojiToggleText: { fontSize: 24 }, attachButton: { minHeight: 46, width: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#e5eaf4', flexShrink: 0 }, attachText: { color: '#3157d5', fontSize: 22 }, composerInput: { flex: 1, minWidth: 0, maxHeight: 100, minHeight: 44, paddingHorizontal: 13, paddingVertical: 11, borderWidth: 1, borderColor: '#d8deea', borderRadius: 12, color: '#172033' }, sendButton: { minHeight: 46, minWidth: 56, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#3157d5', flexShrink: 0 }, sendText: { color: '#fff', fontWeight: '700' },
});
