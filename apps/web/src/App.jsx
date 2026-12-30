import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ApiRoute } from '@cloudcomai/api-client';
import { createPollingMessageTransport, mergeMessageBatch } from '@cloudcomai/chat-core';
import './styles.css';
import { APP_BRAND } from './brand.js';
import Sidebar from './components/Sidebar';
import ChatDirectory from './components/ChatDirectory';
import ChatCanvas from './components/ChatCanvas';
import Auth from './components/Auth';
import HomePage from './components/HomePage';
import TermsModal from './components/TermsModal';
import PrivacyPolicyModal from './components/PrivacyPolicyModal';
import { screenFromLocation as resolveScreenFromLocation } from './utils/webRoutes.js';
import GroupMembershipModal from './components/GroupMembershipModal';
import PublicChatManagePanel from './components/PublicChatManagePanel';
import GroupCreationModal from './components/GroupCreationModal';
import GroupEditModal from './components/GroupEditModal';
import ProfileEditModal from './components/ProfileEditModal';
import SettingsPanel from './components/SettingsPanel';
import ThemePicker from './components/ThemePicker';
import { applyAppTheme, DEFAULT_APP_THEME_ID, getStoredAppTheme, saveAppTheme } from './services/appTheme';
import { applyDesktopTheme, getStoredDesktopTheme, saveDesktopTheme } from './services/desktopTheme';
import AccountToolsPanel from './components/AccountToolsPanel';
import GoogleContactsPanel from './components/GoogleContactsPanel';
import InterestsScreen from './components/InterestsScreen';
import { useMessagingStore } from './hooks/useMessagingStore';
import { getPublicChatContentViolation } from '@cloudcomai/chat-core';
import NotificationPanel from './components/NotificationPanel';
import PollModal from './components/PollModal';
import InvitationPage from './components/InvitationPage';
import PrivacyAccountPanel from './components/PrivacyAccountPanel';
import WebAppLockGate from './components/WebAppLockGate';
import { PublicChatsPanel, PublicChatManagementPanel } from './components/WebCommunityPanels';
import MomentsPanel from './components/MomentsPanel';
import CreatorClicksPanel from './components/CreatorClicksPanel';
import SmartGuidanceCenter from './components/SmartGuidanceCenter';
import { inviteUrlFromResponse } from './utils/shareLink';
import { passwordResetLink, privatePasswordResetUrl } from './utils/passwordRecovery';
import {
    clearWebSession,
    requestApi as api,
    loadWebSession,
    platformApi,
    saveWebSession,
    getRememberedDeviceToken,
    clearRememberedDeviceToken
} from './services/platform';

const groupTypes = ['Family Group', 'Friend Group', 'Fan Group', 'Study Group', 'College Group', 'Class Group', 'Department Group', 'Project Group', 'Club Group', 'Alumni Group', 'Workplace Group', 'Neighborhood Group', 'Event Group', 'Staff Group'];
const interests = ['Private Chats', 'Public Chat Rooms', ...groupTypes, 'Communities', 'Local Groups', 'Jobs and Internships', 'Business and Finance', 'Technology', 'Sports', 'Music', 'Movies', 'Education', 'Gaming', 'Travel', 'Career Guidance'];
const defaultInterests = ['Private Chats', 'Family Group', 'Study Group', 'Technology'];
const messagePollInterval = Number(import.meta.env.VITE_MESSAGE_POLL_INTERVAL_MS || 5000);
const pendingInviteStorageKey = 'cloudcomai.pendingInvite';
const defaultPrivacySettings = { hide_online_status: false, media_auto_download: false, screenshot_alerts: true };

const inviteTokenFromLocation = () => {
    const match = window.location.hash.match(/^#invite=([^&]+)/i);
    if (!match) return '';
    try { return decodeURIComponent(match[1]); }
    catch { return ''; }
};

const screenFromLocation = () => resolveScreenFromLocation(window.location, passwordResetLink(window.location.href).present);

const tabFromLocation = () => { const route = window.location.hash.replace(/^#/, '').toLowerCase(); return route.startsWith('app/public') ? 'public' : route.startsWith('app/groups') ? 'groups' : route.startsWith('app/people') ? 'people' : 'chats'; };
const publicRoomIdFromLocation = () => { const match = window.location.hash.match(/^#app\/public\/(\d+)/i); return match ? Number(match[1]) : 0; };
const creatorClicksPostIdFromLocation = () => { const match = window.location.hash.match(/^#app\/creator-clicks\/post\/(\d+)/i); return match ? Number(match[1]) : 0; };

const screenHashes = {
    home: '#top',
    login: '#login',
    register: '#register',
    forgot: '#forgot',
    reset: '#reset',
    app: '#app',
};

const parseEditTimestamp = value => {
    const raw = String(value || '').trim();
    if (!raw) return NaN;
    const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
    return Date.parse(/[zZ]|[+-]\\d{2}:?\\d{2}$/.test(normalized) ? normalized : `${normalized}Z`);
};

const conversationListCache = new Map();

function CloudComAIWebApp() {
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [screen, setScreen] = useState(screenFromLocation);
    const [resetToken, setResetToken] = useState(() => passwordResetLink(window.location.href).token);
    const [authMessage, setAuthMessage] = useState('');
    const [token, setToken] = useState('');
    const [user, setUser] = useState(null);
    const [authReady, setAuthReady] = useState(false);
    const [chats, setChats] = useState([]);
    const [selectedChat, setSelectedChat] = useState(null);
    const [messages, setMessages] = useState([]);
    const [composer, setComposer] = useState('');
    const [sending, setSending] = useState(false);
    const sendInProgress = useRef(false);
    const [replyTo, setReplyTo] = useState(null);
    const [editing, setEditing] = useState(null);
    const [modal, setModal] = useState(() => creatorClicksPostIdFromLocation() ? 'creator_clicks' : null);
    const returnToManageGroupRef = useRef(false);
    const [pollEditTarget, setPollEditTarget] = useState(null);
    const [chatFilter, setChatFilter] = useState('all');
    const [appTheme, setAppTheme] = useState(() => getStoredAppTheme());
    const [desktopTheme, setDesktopTheme] = useState(() => getStoredDesktopTheme());
    const [isDesktopViewport, setIsDesktopViewport] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 1024px)').matches));
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState(() => tabFromLocation());
    const [routeRevision, setRouteRevision] = useState(0);
    useEffect(() => { if (modal === 'manage_members') setActiveTab('groups'); }, [modal]);
    const [topInterests, setTopInterests] = useState(defaultInterests);
    const [pendingInviteToken, setPendingInviteToken] = useState(() => inviteTokenFromLocation() || window.sessionStorage.getItem(pendingInviteStorageKey) || '');
    const [privacySettings, setPrivacySettings] = useState(defaultPrivacySettings);
    const [chatFontColor, setChatFontColor] = useState('default');
    const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
    const [pendingFocusMessageId, setPendingFocusMessageId] = useState(null);
    const chatPageRef = useRef(1);
    const chatHasMoreRef = useRef(true);
    const chatLoadingMoreRef = useRef(false);
    const latestMessageIdRef = useRef(0);
    const oldestMessageIdRef = useRef(0);
    const hasMoreOlderMessagesRef = useRef(false);
    const loadingOlderMessagesRef = useRef(false);
    const activeChatRef = useRef(selectedChat); activeChatRef.current = selectedChat;
    const { store: messaging, state: localMessages, error: localMessageError, setError: setLocalMessageError } = useMessagingStore(user?.id, message => {
        if (Number(activeChatRef.current?.id) === Number(message.chat_id)) setMessages(current => mergeMessageBatch(current, [message]).messages);
    });
    const messagingRef = useRef(messaging); messagingRef.current = messaging;
    useEffect(() => {
        setComposer(messaging?.snapshot().drafts[String(selectedChat?.id)] || '');
        setReplyTo(null); setEditing(null);
    }, [messaging, selectedChat?.id]);
    const updateComposer = value => {
        const next = typeof value === 'function' ? value(composer) : value;
        setComposer(next);
        if (!editing && messaging && selectedChat?.id) messaging.saveDraft(selectedChat.id, next).catch(e => setLocalMessageError(e.message));
    };


    const navigateTo = useCallback((nextScreen, { replace = false, inviteToken = '' } = {}) => {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('reset_token');
        nextUrl.hash = nextScreen === 'invite' && inviteToken
            ? `invite=${encodeURIComponent(inviteToken)}`
            : screenHashes[nextScreen] || screenHashes.home;

        const relativeUrl = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
        window.history[replace ? 'replaceState' : 'pushState']({}, '', relativeUrl);
        setScreen(nextScreen);
        setResetToken('');
        if (nextScreen !== 'login') setAuthMessage('');
        window.scrollTo({ top: 0, behavior: 'auto' });
    }, []);

    useEffect(() => {
        let cancelled = false;
        const initializeAuth = async () => {
            const session = await loadWebSession();
            if (cancelled) return;
            if (session && !passwordResetLink(window.location.href).present) {
                setUser(session.user);
                setToken(session.token);
            }
            setAuthReady(true);
        };
        const handleUnauthorized = () => {
            clearWebSession().catch(error => console.error('Unable to clear the expired session:', error));
            setToken('');
            setUser(null);
            if (!passwordResetLink(window.location.href).present) navigateTo('login', { replace: true });
        };
        const handleLocationChange = () => {
            const recovery = passwordResetLink(window.location.href);
            setResetToken(recovery.token);
            if (recovery.present) {
                setToken('');
                setUser(null);
                window.history.replaceState({}, '', privatePasswordResetUrl(window.location.href));
            }
            const locationInviteToken = inviteTokenFromLocation();
            if (locationInviteToken) {
                setPendingInviteToken(locationInviteToken);
                window.sessionStorage.setItem(pendingInviteStorageKey, locationInviteToken);
            }
            setScreen(screenFromLocation());
            setActiveTab(tabFromLocation());
            setRouteRevision(value => value + 1);
        };
        window.addEventListener('cloudcomai:unauthorized', handleUnauthorized);
        window.addEventListener('hashchange', handleLocationChange);
        window.addEventListener('popstate', handleLocationChange);
        window.history.replaceState({}, '', privatePasswordResetUrl(window.location.href));
        initializeAuth();
        return () => {
            cancelled = true;
            window.removeEventListener('cloudcomai:unauthorized', handleUnauthorized);
            window.removeEventListener('hashchange', handleLocationChange);
            window.removeEventListener('popstate', handleLocationChange);
        };
    }, [navigateTo]);

    useEffect(() => {
        if (!token) return undefined;
        let cancelled = false;
        platformApi.getPreferences()
            .then(({ data }) => {
                if (!cancelled && data.configured && Array.isArray(data.preferences)) setTopInterests(data.preferences);
            })
            .catch(error => console.warn('Unable to load preferences:', error));
        return () => { cancelled = true; };
    }, [token]);

    useEffect(() => {
        if (!token) return undefined;
        let cancelled = false;
        api(ApiRoute.CHAT_FONT_COLOR, { method: 'GET' })
            .then(data => { if (!cancelled) setChatFontColor(data.font_color || 'default'); })
            .catch(error => console.warn('Unable to load chat font color:', error));
        return () => { cancelled = true; };
    }, [token]);

    const updateChatFontColor = async color => {
        const previous = chatFontColor;
        setChatFontColor(color);
        try { await api(ApiRoute.CHAT_FONT_COLOR, { method: 'PUT', body: JSON.stringify({ font_color: color }) }); }
        catch (error) { setChatFontColor(previous); throw error; }
    };

    useEffect(() => {
        if (!token) return undefined;
        let cancelled = false;
        platformApi.getPrivacySettings()
            .then(({ data }) => {
                if (!cancelled) setPrivacySettings(current => ({ ...current, ...(data.settings || {}) }));
            })
            .catch(error => console.warn('Unable to load privacy settings:', error));
        return () => { cancelled = true; };
    }, [token]);

    useEffect(() => {
        if (pendingInviteToken) window.sessionStorage.setItem(pendingInviteStorageKey, pendingInviteToken);
    }, [pendingInviteToken]);

    useEffect(() => {
        const pageTitles = {
            home: `${APP_BRAND.name} — ${APP_BRAND.tagline}`,
            login: `Sign in | ${APP_BRAND.name}`,
            register: `Create an account | ${APP_BRAND.name}`,
            app: `${APP_BRAND.name} Messenger`,
            interests: `Interests | ${APP_BRAND.name}`,
            invite: `Group invitation | ${APP_BRAND.name}`,
            terms: `${APP_BRAND.name} Terms of Service`,
            privacy: `${APP_BRAND.name} Privacy Policy`,
        };
        document.title = pageTitles[screen] || pageTitles.home;
    }, [screen]);

    useEffect(() => { applyAppTheme(appTheme || DEFAULT_APP_THEME_ID); }, [appTheme]);
    useEffect(() => { applyDesktopTheme(desktopTheme); }, [desktopTheme]);
    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const media = window.matchMedia('(min-width: 1024px)');
        const updateViewport = () => setIsDesktopViewport(media.matches);
        updateViewport();
        if (media.addEventListener) media.addEventListener('change', updateViewport);
        else media.addListener(updateViewport);
        return () => {
            if (media.removeEventListener) media.removeEventListener('change', updateViewport);
            else media.removeListener(updateViewport);
        };
    }, []);

    const chooseAppTheme = id => { const saved = saveAppTheme(id); setAppTheme(saved); };
    const chooseDesktopTheme = id => { const saved = saveDesktopTheme(id); setDesktopTheme(saved); };

    const auth = async (u, t, deviceToken) => {
        await saveWebSession({ user: u, token: t, device_token: deviceToken });
        setUser(u);
        setToken(t);
        if (pendingInviteToken) navigateTo('invite', { replace: true, inviteToken: pendingInviteToken });
        else navigateTo('app', { replace: true });
    };

    const logout = async () => {
        conversationListCache.clear();
        messaging?.stop();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try { await platformApi.logoutSession(getRememberedDeviceToken(), { signal: controller.signal }); } catch {}
        finally { clearTimeout(timer); }
        clearRememberedDeviceToken();
        await clearWebSession();
        setToken('');
        setUser(null);
        setChatFontColor('default');
        setModal(null);
        setSelectedChat(null);
        setChats([]);
        setMessages([]);
        latestMessageIdRef.current = 0;
        setTopInterests(defaultInterests);
        setPrivacySettings(defaultPrivacySettings);
        setNotificationUnreadCount(0);
        navigateTo('home', { replace: true });
    };

    const handleTabChange = (tab) => {
        chatPageRef.current = 1;
        chatHasMoreRef.current = true;
        setActiveTab(tab);
        const nextHash = tab === 'public' ? '#app/public' : tab === 'groups' ? '#app/groups' : tab === 'people' ? '#app/people' : '#app/chats';
        window.history.pushState({}, '', `${window.location.pathname}${window.location.search}${nextHash}`);
        setSelectedChat(null);
        setMessages([]);
        latestMessageIdRef.current = 0;
        setSearchQuery('');
        setChatFilter('all');
    };

    const getActiveListPath = useCallback(() => {
        if (activeTab === 'groups') return { route: ApiRoute.CHATS, query: { type: 'group' } };
        if (activeTab === 'people' || activeTab === 'public') return null;
        return { route: ApiRoute.CHATS, query: { type: 'private' } };
    }, [activeTab]);

    const refreshConversationList = useCallback(async ({ page = 1, append = false } = {}) => {
        if (!token || screen !== 'app') return;
        if (append && (chatLoadingMoreRef.current || !chatHasMoreRef.current)) return;
        if (append) chatLoadingMoreRef.current = true;
        try {
            if (activeTab === 'public') {
                const { data } = await platformApi.listPublicChats();
                const rooms = (data.rooms || data.chats || []).map(room => ({ ...room, id: Number(room.id), type: 'public', isPublic: true, isGroup: false }));
                setChats(rooms);
                setSelectedChat(prev => prev?.type === 'public' || prev?.isPublic ? rooms.find(room => room.id === Number(prev.id)) || prev : prev);
                chatPageRef.current = 1; chatHasMoreRef.current = false;
                return;
            }
            const activeListPath = getActiveListPath();
            if (!activeListPath) return;
            const { route, query } = activeListPath;
            const cacheKey = `${user?.id || 'anonymous'}:${activeTab}`;
            const cached = conversationListCache.get(cacheKey);
            if (page === 1 && !append && cached && Array.isArray(cached.chats)) {
                setChats(cached.chats);
                chatPageRef.current = Math.max(1, Number(cached.page) || 1);
                chatHasMoreRef.current = Boolean(cached.hasMore);
            }
            const data = await api(route, { method: 'GET', query: { ...query, page, limit: 20 } });
            if (data.chats) {
                const mapped = data.chats.map(chat => ({ ...chat, id: Number(chat.id), isGroup: chat.type === 'group' }));
                const sortChats = items => items.sort((a, b) => String(b.last_message_at || b.created_at || '').localeCompare(String(a.last_message_at || a.created_at || '')));
                const mergeChats = (...lists) => {
                    const byId = new Map();
                    lists.flat().forEach(chat => byId.set(`${chat.isGroup ? 'g' : 'p'}:${chat.id}`, chat));
                    return sortChats(Array.from(byId.values()));
                };
                const hasMore = Boolean(data.pagination?.has_more);
                let nextChats;
                if (append) {
                    nextChats = mergeChats(cached?.chats || [], mapped);
                } else if (page === 1 && cached && Number(cached.page) > 1) {
                    nextChats = mergeChats(mapped, cached.chats || []);
                } else {
                    nextChats = mergeChats(mapped);
                }
                setChats(nextChats);
                const restoredPage = append ? page : (page === 1 && cached && Number(cached.page) > 1 ? Number(cached.page) : page);
                const nextHasMore = hasMore || (!append && restoredPage > 1 && Boolean(cached?.hasMore));
                conversationListCache.set(cacheKey, { chats: nextChats, page: restoredPage, hasMore: nextHasMore });
                setSelectedChat(prev => {
                    if (!prev) return prev;
                    const refreshed = nextChats.find(chat => chat.id === Number(prev.id));
                    return refreshed ? { ...prev, ...refreshed } : prev;
                });
                chatPageRef.current = restoredPage;
                chatHasMoreRef.current = nextHasMore;
            }
        } catch (err) {
            console.error('Unable to refresh conversation list:', err);
        } finally {
            chatLoadingMoreRef.current = false;
        }
    }, [activeTab, getActiveListPath, screen, token, user?.id]);

    useEffect(() => {
        chatPageRef.current = 1;
        chatHasMoreRef.current = true;
        if (!token || screen !== 'app') return undefined;
        let cancelled = false;
        const run = async () => { if (!cancelled) await refreshConversationList(); };
        run();
        const intervalId = window.setInterval(run, 15000);
        return () => { cancelled = true; window.clearInterval(intervalId); };
    }, [refreshConversationList]);

    useEffect(() => {
        if (!token || screen !== 'app') {
            setNotificationUnreadCount(0);
            return undefined;
        }

        let cancelled = false;
        const refreshNotificationCount = async () => {
            try {
                const data = await api(ApiRoute.NOTIFICATIONS || 'v1/notifications', { method: 'GET', query: { limit: 1 } });
                if (!cancelled) setNotificationUnreadCount(Number(data.unread_count || 0));
            } catch (err) {
                console.warn('Unable to refresh notification count:', err);
            }
        };

        refreshNotificationCount();
        const intervalId = window.setInterval(refreshNotificationCount, 15000);
        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
        };
    }, [token, screen, routeRevision]);

    useEffect(() => {
        if (!token || screen !== 'app') return undefined;
        let stopped = false;
        const sendHeartbeat = async () => {
            try { if (!stopped) await api(ApiRoute.HEARTBEAT, { method: 'POST' }); }
            catch (err) { console.warn('Presence heartbeat failed:', err); }
        };
        sendHeartbeat();
        const intervalId = window.setInterval(sendHeartbeat, 30000);
        return () => { stopped = true; window.clearInterval(intervalId); };
    }, [token, screen]);

    const loadOlderMessages = useCallback(async () => {
        const beforeId = oldestMessageIdRef.current;
        if (!selectedChat || !beforeId || !hasMoreOlderMessagesRef.current || loadingOlderMessagesRef.current) return false;
        loadingOlderMessagesRef.current = true;
        try {
            const data = await api(ApiRoute.MESSAGES, { method: 'GET', query: { chat_id: selectedChat.id, before_id: beforeId } });
            const older = Array.isArray(data.messages) ? data.messages : [];
            if (older.length) {
                setMessages(current => mergeMessageBatch(current, older).messages);
                oldestMessageIdRef.current = Number(data.oldest_message_id || older[0]?.id || beforeId);
            }
            hasMoreOlderMessagesRef.current = Boolean(data.has_more_older);
        } catch (error) {
            console.error('Unable to load older messages:', error);
        } finally {
            loadingOlderMessagesRef.current = false;
        }
        return true;
    }, [selectedChat?.id]);

    useEffect(() => {
        if (!token || !selectedChat || screen !== 'app' || selectedChat.isContact) return undefined;
        latestMessageIdRef.current = 0;
        oldestMessageIdRef.current = 0;
        hasMoreOlderMessagesRef.current = false;
        loadingOlderMessagesRef.current = false;
        setMessages([]);
        let syncFromId = 1;
        let syncedAt = '';
        const shownScreenshotAlerts = new Set();
        const transport = createPollingMessageTransport({
            intervalMs: messagePollInterval,
            getCursor: () => latestMessageIdRef.current,
            fetchMessages: async (afterId, options) => {
                const { data } = await platformApi.listMessages(selectedChat.id, afterId, { ...options, query: { sync_from_id: syncFromId, updated_after: syncedAt } });
                if (!afterId && data.messages?.length) {
                    syncFromId = Number(data.messages[0].id);
                    oldestMessageIdRef.current = Number(data.oldest_message_id || data.messages[0].id);
                    hasMoreOlderMessagesRef.current = Boolean(data.has_more_older);
                }
                syncedAt = data.synced_at || syncedAt;
                return data;
            },
            onMessages: incoming => {
                messagingRef.current?.acknowledge(incoming.messages || []).catch(e => setLocalMessageError(e.message));
                for (const item of incoming.screenshot_alerts || []) {
                    if (!shownScreenshotAlerts.has(item.id)) { shownScreenshotAlerts.add(item.id); window.alert(`Screenshot alert: ${item.body}`); }
                }
                setMessages(current => {
                    const result = mergeMessageBatch(current, incoming);
                    latestMessageIdRef.current = (incoming.messages || incoming).reduce((max, item) => Math.max(max, Number(item.id || 0)), latestMessageIdRef.current);
                    return result.changed ? result.messages : current;
                });
            },
            onError: err => console.error('Unable to synchronize messages:', err),
        });
        transport.start();
        return () => transport.stop();
    }, [selectedChat?.id, selectedChat?.isContact, token, screen]);

    const canEditMessage = message => {
        if (Number(message?.sender_id) !== Number(user?.id) || message?.type !== 'text' || Number(message?.edit_count || 0) >= 2) return false;
        const createdAt = parseEditTimestamp(message?.created_at || message?.timestamp || message?.time || '');
        return Number.isFinite(createdAt) && createdAt <= Date.now() && (Date.now() - createdAt) <= 3 * 60 * 60 * 1000;
    };

    const handleSendMessage = async (mentionUserIds = []) => {
        if (!composer.trim() || !selectedChat || selectedChat.blocked || sendInProgress.current) return false;
        if ((selectedChat.type === 'public' || selectedChat.isPublic)  ) {
            const violation = getPublicChatContentViolation(composer);
            if (violation) { alert(violation); return false; }
        }
        if ((selectedChat.type === 'public' || selectedChat.isPublic) && !(selectedChat.joined || selectedChat.is_member || selectedChat.is_joined)) {
            setSelectedChat(null);
            setMessages([]);
            setComposer('');
            return false;
        }
        sendInProgress.current = true; setSending(true);
        const chatId = selectedChat.id;
        try {
            if (editing) {
                if (!canEditMessage(editing)) {
                    setEditing(null);
                    throw new Error('This message can no longer be edited. Messages can be edited only within 3 hours and up to 2 times.');
                }
                const response = await platformApi.editMessage(editing.id, composer, { mentionUserIds });
                const updated = response?.data?.message;
                setMessages(prev => prev.map(m => Number(m.id) === Number(editing.id) ? { ...m, body: composer, edit_count: Number(updated?.edit_count ?? Number(m.edit_count || 0) + 1), edited: true, edited_at: updated?.edited_at || new Date().toISOString() } : m));
                if (Number(activeChatRef.current?.id) === Number(chatId)) { setEditing(null); setComposer(messaging?.snapshot().drafts[String(chatId)] || ''); }
            } else {
                if (!messaging) throw new Error('Local messages are still loading. Please try again.');
                await messaging.enqueue({ chat_id: selectedChat.id, body: composer, reply_to_message_id: replyTo?.id || null, mention_user_ids: mentionUserIds });
                if (Number(activeChatRef.current?.id) === Number(chatId)) { setComposer(''); setReplyTo(null); }
                messaging.flush().catch(e => setLocalMessageError(e.message));
            }
            return true;
        } catch (err) { alert(err.message); return false; }
        finally { sendInProgress.current = false; setSending(false); }
    };

    const handleAttachmentUploaded = useCallback(message => {
        if (!message) return;
        setMessages(prev => {
            const messageId = Number(message.id || 0);
            if (messageId && prev.some(item => Number(item.id) === messageId)) return prev;
            return [...prev, message];
        });
        refreshConversationList();
    }, [refreshConversationList]);

    const handleDeleteMessage = useCallback(async (message, scope) => {
        if (!message?.id) return;
        await platformApi.deleteMessage(message.id, scope);
        if (scope === 'everyone') {
            const replaceDeleted = current => current.map(item => Number(item.id) === Number(message.id)
                ? { ...item, body: 'Text has been deleted by sender', deleted_for_everyone: true, attachments: [], attachment: null }
                : item);
            setMessages(replaceDeleted);
        } else {
            setMessages(current => mergeMessageBatch(current, [], [message.id]).messages);
        }
    }, []);

    const handlePrivacySettingsChanged = useCallback(nextSettings => {
        setPrivacySettings(current => ({ ...current, ...nextSettings }));
        refreshConversationList();
    }, [refreshConversationList]);

    const handleSelectConversationRow = async (selectedRowItem) => {
        if (!selectedRowItem) return;
        if (!selectedRowItem.isContact) {
            const isPublic = selectedRowItem.type === 'public' || selectedRowItem.isPublic;
            if (isPublic) {
                setActiveTab('public');
                const isJoined = Boolean(selectedRowItem.joined || selectedRowItem.is_member || selectedRowItem.is_joined);
                if (!isJoined) {
                    setSelectedChat(null);
                    setMessages([]);
                    setComposer('');
                    latestMessageIdRef.current = 0;
                    return;
                }
            }
            setSelectedChat(selectedRowItem);
            return;
        }
        try {
            const response = await api(ApiRoute.CHATS, { method: 'POST', body: JSON.stringify({ type: 'private', target_user_id: selectedRowItem.id }) });
            if (response.chat) {
                const chat = { ...response.chat, id: Number(response.chat.id), isGroup: false };
                setActiveTab('chats');
                setChats(prev => [chat, ...prev.filter(c => c.id !== chat.id)]);
                setSelectedChat(chat);
            }
        } catch (err) { alert(err.message || 'Failed to establish a private chat.'); }
    };

    const handleGroupCreated = (newChat) => {
        setActiveTab('groups');
        setChats(prev => [newChat, ...prev.filter(c => c.id !== newChat.id)]);
        setSelectedChat(newChat);
    };

    const handleDeleteGroup = async (group) => {
        if (!group?.id) return;
        const confirmed = window.confirm(`Delete group \"${group.name}\"? This will remove the group for all members.`);
        if (!confirmed) return;
        try {
            await api(ApiRoute.GROUPS, { method: 'DELETE', query: { id: group.id } });
            setChats(prev => prev.filter(chat => chat.id !== group.id));
            setSelectedChat(null);
            setMessages([]);
            latestMessageIdRef.current = 0;
        } catch (err) { alert(err.message || 'Unable to delete group.'); }
    };

    const handleDeleteChat = async chat => {
        if (!chat?.id) return;
        const confirmed = window.confirm(`Delete your chat with \"${chat.name}\"? Your full message history and attachments will be removed from your account. ${chat.name} will keep their copy. New messages will start a fresh history.`);
        if (!confirmed) return;
        try {
            await platformApi.deleteChat(chat.id);
            setChats(current => current.filter(item => item.id !== chat.id));
            setSelectedChat(null);
            setMessages([]);
            latestMessageIdRef.current = 0;
        } catch (error) { alert(error.message || 'Unable to delete chat.'); }
    };

    const handleGroupInvite = async group => {
        if (!group?.id) return null;
        const response = await api(ApiRoute.GROUPS, { method: 'POST', query: { action: 'invite', id: group.id } });
        return { ...response, invite_url: inviteUrlFromResponse(response) };
    };

    const savePreferences = async selectedInterests => {
        const { data } = await platformApi.updatePreferences(selectedInterests);
        setTopInterests(data.preferences || selectedInterests);
        setModal(null);
        navigateTo('app', { replace: true });
    };

    const rememberInviteAndNavigate = nextScreen => {
        if (pendingInviteToken) window.sessionStorage.setItem(pendingInviteStorageKey, pendingInviteToken);
        navigateTo(nextScreen);
    };

    const leaveInvitation = () => {
        setPendingInviteToken('');
        window.sessionStorage.removeItem(pendingInviteStorageKey);
        navigateTo('home', { replace: true });
    };

    const handleInvitationJoined = async result => {
        const joinedGroup = result?.group;
        if (!joinedGroup) throw new Error('The group could not be opened.');
        const chat = { ...joinedGroup, id: Number(joinedGroup.id), type: 'group', isGroup: true };
        setPendingInviteToken('');
        window.sessionStorage.removeItem(pendingInviteStorageKey);
        setActiveTab('groups');
        setChats(current => [chat, ...current.filter(item => item.id !== chat.id)]);
        setSelectedChat(chat);
        setMessages([]);
        latestMessageIdRef.current = 0;
        navigateTo('app', { replace: true });
    };

    const handleUserUpdated = nextUser => {
        const updatedUser = { ...user, ...nextUser };
        setUser(updatedUser);
        saveWebSession({ user: updatedUser, token }).catch(error => {
            console.error('Unable to update stored session:', error);
        });
    };

    const loadMessageContext = useCallback(async messageId => {
        const chatId = Number(activeChatRef.current?.id || 0);
        if (!chatId || !Number(messageId)) return;
        const result = await platformApi.getMessageContext(chatId, Number(messageId));
        if (Number(activeChatRef.current?.id) !== chatId) return;
        setMessages(current => mergeMessageBatch(current, result.data.messages || []).messages);
    }, []);

    const openExistingChat = async (id, messageId = null, updateUrl = true) => {
        const [privateResult, groupResult, publicResult] = await Promise.all([
            platformApi.listChats('private'), platformApi.listChats('group'), platformApi.listPublicChats()
        ]);
        const publicItems = publicResult.data.rooms || publicResult.data.chats || [];
        const chat = [
            ...(privateResult.data.chats || []), ...(groupResult.data.chats || []),
            ...publicItems.map(item => ({ ...item, type: 'public', isPublic: true }))
        ].find(item => Number(item.id) === Number(id));
        if (!chat) throw new Error('This conversation is no longer available.');
        setPendingFocusMessageId(Number(messageId) || null);
        const isPublic = chat.type === 'public' || chat.isPublic;
        const isJoinedPublicRoom = Boolean(chat.joined || chat.is_member || chat.is_joined);
        if (isPublic && !isJoinedPublicRoom) {
            setActiveTab('public');
            setSelectedChat(null);
            setMessages([]);
            setComposer('');
            latestMessageIdRef.current = 0;
            return false;
        }
        const nextTab = isPublic ? 'public' : chat.type === 'group' ? 'groups' : 'chats';
        setActiveTab(nextTab);
        if (updateUrl) window.history.pushState({}, '', `${window.location.pathname}${window.location.search}#app/${nextTab}/${Number(id)}`);
        setSelectedChat({ ...chat, id: Number(id), isGroup: chat.type === 'group', isPublic });
    };
    useEffect(() => {
        if (!token || screen !== 'app') return;
        const roomId = publicRoomIdFromLocation();
        if (roomId && Number(selectedChat?.id) !== roomId) {
            openExistingChat(roomId, null, false).catch(error => console.warn('Unable to restore Public Chat room from URL:', error));
        } else if (!roomId) {
            const nextTab = tabFromLocation();
            setActiveTab(nextTab);
            if (nextTab === 'public') setSelectedChat(null);
        }
    }, [token, screen]);

    const acceptRotatedSession = async data => {
        await saveWebSession({ token: data.token, user: { ...user, ...data.user } });
        setToken(data.token); setUser(current => ({ ...current, ...data.user }));
    };
    const cancelComposerContext = () => {
        if (editing) setComposer(messaging?.snapshot().drafts[String(selectedChat?.id)] || '');
        setReplyTo(null); setEditing(null);
    };

    const handleGroupUpdated = nextGroup => {
        setChats(prev => prev.map(chat => chat.id === Number(nextGroup.id) ? { ...chat, ...nextGroup } : chat));
        setSelectedChat(prev => prev && prev.id === Number(nextGroup.id) ? { ...prev, ...nextGroup } : prev);
    };

    const handleJoinPublicRoomFromDirectory = async room => {
        const roomId = Number(room?.id);
        if (!roomId) throw new Error('A valid public chat room is required.');
        await platformApi.joinPublicChat(roomId);
        await refreshConversationList();
        await openExistingChat(roomId);
    };

    const handleLeavePublicRoomFromDirectory = async room => {
        const roomId = Number(room?.id);
        if (!roomId) throw new Error('A valid public chat room is required.');
        await platformApi.leavePublicChat(roomId);
        await refreshConversationList();
        if (Number(activeChatRef.current?.id) === roomId) {
            setSelectedChat(null);
            setMessages([]);
            setComposer('');
            setReplyTo(null);
            setEditing(null);
            setPendingFocusMessageId(null);
        }
    };

    const handleLeavePublicChat = async room => {
        const roomId = Number(room?.id || selectedChat?.id);
        if (!roomId) throw new Error('A valid public chat room is required.');
        await platformApi.leavePublicChat(roomId);
        setModal(null);
        setChats(current => current.filter(chat => Number(chat.id) !== roomId));
        if (Number(activeChatRef.current?.id) === roomId) {
            setSelectedChat(null);
            setMessages([]);
            setComposer('');
            setReplyTo(null);
            setEditing(null);
            setPendingFocusMessageId(null);
        }
    };

    const filteredChats = chats.filter(c => {
        const chatName = c.name || '';
        const matchesSearch = chatName.toLowerCase().includes(searchQuery.toLowerCase());
        if (chatFilter === 'unread') return matchesSearch && c.unread > 0;
        return matchesSearch;
    });

    if (screen === 'terms') return <TermsModal standalone />;
    if (screen === 'privacy') return <PrivacyPolicyModal standalone />;

    if (token && !appTheme && !isDesktopViewport) return <div className="theme-onboarding"><ThemePicker required value={DEFAULT_APP_THEME_ID} onChange={chooseAppTheme} /></div>;

    if (!authReady) return <div className="auth-page"><div className="auth-card">Loading {APP_BRAND.name}...</div></div>;
    if (screen === 'home') {
        return (
            <HomePage
                user={user}
                onLogin={() => navigateTo('login')}
                onRegister={() => navigateTo('register')}
                onOpenApp={() => navigateTo('app')}
                onLogout={logout}
            />
        );
    }
    if (screen === 'invite' && pendingInviteToken) {
        return (
            <InvitationPage
                inviteToken={pendingInviteToken}
                user={user}
                invitationApi={platformApi}
                onLogin={() => rememberInviteAndNavigate('login')}
                onRegister={() => rememberInviteAndNavigate('register')}
                onJoin={handleInvitationJoined}
                onHome={leaveInvitation}
            />
        );
    }
    if (['login', 'register', 'forgot', 'reset'].includes(screen) || !token) {
        return (
            <Auth
                key={screen}
                onAuth={auth}
                authApi={platformApi}
                initialMode={['register', 'forgot', 'reset'].includes(screen) ? screen : 'login'}
                resetToken={resetToken}
                initialMessage={authMessage}
                onPasswordReset={async () => {
                    await clearWebSession();
                    setToken('');
                    setUser(null);
                    setAuthMessage('Password updated. Sign in with your new password.');
                    navigateTo('login', { replace: true });
                }}
                onNavigateHome={pendingInviteToken ? leaveInvitation : () => navigateTo('home')}
                onModeChange={nextMode => navigateTo(nextMode, { replace: true })}
            />
        );
    }
    if (screen === 'interests') return <InterestsScreen interests={interests} topInterests={topInterests} saveAndContinue={savePreferences} cancel={() => navigateTo('app', { replace: true })} />;

    return (
        <div className={`app-container ${isSidebarOpen ? 'sidebar-expanded' : 'sidebar-collapsed'} ${modal === 'manage_members' ? 'group-management-active' : ''}`}>
            <WebAppLockGate userId={user?.id} />
            <SmartGuidanceCenter />
            <Sidebar user={user} setModal={setModal} notificationUnreadCount={notificationUnreadCount} onLogout={logout} isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} activeTab={activeTab} onTabChange={handleTabChange} setScreen={setScreen} />

            <ChatDirectory onLoadMore={() => refreshConversationList({ page: chatPageRef.current + 1, append: true })} onJoinPublicChat={handleJoinPublicRoomFromDirectory} onLeavePublicChat={handleLeavePublicRoomFromDirectory} searchQuery={searchQuery} setSearchQuery={setSearchQuery} chatFilter={chatFilter} setChatFilter={setChatFilter} filteredChats={filteredChats} selectedChat={selectedChat} setSelectedChat={handleSelectConversationRow} isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} setModal={setModal} activeTab={activeTab} topInterests={topInterests} onEditPreferences={() => setScreen('interests')} />

            <ChatCanvas fontColor={chatFontColor} onFontColorChange={updateChatFontColor} onLoadMessageContext={loadMessageContext} focusMessageId={pendingFocusMessageId} onFocusMessageHandled={() => setPendingFocusMessageId(null)} onLoadOlderMessages={loadOlderMessages} active={!modal} sending={sending} onComposerChange={updateComposer} onCancelContext={cancelComposerContext} onBeginEdit={message => { setEditing(message); setReplyTo(null); setComposer(message.body || message.text || ''); }} onBeginReply={message => { cancelComposerContext(); setReplyTo(message); }} onEditPoll={message => { setPollEditTarget(message); setModal('poll'); }} pendingMessages={localMessages.outbox.filter(item => Number(item.payload.chat_id) === Number(selectedChat?.id))} localMessageError={localMessageError} onRetryPending={async id => { await messaging.retry(id); await messaging.flush(); }} onDiscardPending={id => messaging.remove(id)} onToggleSaved={async message => { if (message.saved) await platformApi.unsaveMessage(message.id); else await platformApi.saveMessage(message.id); setMessages(current => current.map(item => item.id === message.id ? { ...item, saved: !message.saved } : item)); }} onRead={result => { setNotificationUnreadCount(Number(result.unread_count || 0)); setChats(current => current.map(chat => Number(chat.id) === Number(result.chat_id) ? { ...chat, unread: Number(result.unread_messages_count || 0) } : chat)); }} selectedChat={selectedChat} messages={messages} user={user} setModal={setModal} replyTo={replyTo} setReplyTo={setReplyTo} editing={editing} setEditing={setEditing} composer={composer} setComposer={setComposer} onSendMessage={handleSendMessage} apiBridge={api} onDeleteChat={handleDeleteChat} onDeleteGroup={handleDeleteGroup} onGroupInvite={handleGroupInvite} onAttachmentUploaded={handleAttachmentUploaded} onDeleteMessage={handleDeleteMessage} mediaAutoDownload={privacySettings.media_auto_download} backgroundSettings={privacySettings.chat_backgrounds || {}} onBackgroundSettingsChange={async chat_backgrounds => { const response = await platformApi.updatePrivacySettings({ chat_backgrounds }); setPrivacySettings(current => ({ ...current, ...(response.data.settings || {}), chat_backgrounds: response.data.settings?.chat_backgrounds || chat_backgrounds })); return response.data.settings?.chat_backgrounds || chat_backgrounds; }} />

            {modal === 'manage_members' ? <GroupMembershipModal type="manage_members" user={user} onGroupUpdated={handleGroupUpdated} selectedChat={selectedChat} apiBridge={api} close={() => setModal(null)} onActionComplete={() => setModal(null)} onEditGroup={() => { returnToManageGroupRef.current = true; setModal('edit_group'); }} onOpenNotifications={() => { returnToManageGroupRef.current = true; setModal('notifications'); }} />
            : modal === 'creator_clicks' ? <CreatorClicksPanel user={user} close={() => setModal(null)} onNotifications={() => setModal('notifications')} notificationUnreadCount={notificationUnreadCount} />
            : modal && (
                <div className={`modal-backdrop ${modal === "manage_public_chat" ? "public-chat-manage-backdrop" : ""}`}>
                    {modal === 'manage_public_chat' ? <PublicChatManagePanel selectedChat={selectedChat} user={user} close={() => setModal(null)} />
                    : modal === 'add_member' ? <GroupMembershipModal type="add_member" user={user} onGroupUpdated={handleGroupUpdated} selectedChat={selectedChat} apiBridge={api} close={() => setModal(null)} onActionComplete={() => setModal(null)} />
                    : modal === 'group' ? <GroupCreationModal groupTypes={groupTypes} apiBridge={api} close={() => setModal(null)} onGroupCreated={handleGroupCreated} />
                    : modal === 'edit_group' ? <GroupEditModal group={selectedChat} user={user} groupTypes={groupTypes} apiBridge={api} close={() => { const returnToManage = returnToManageGroupRef.current; returnToManageGroupRef.current = false; setModal(returnToManage ? 'manage_members' : null); }} onGroupUpdated={handleGroupUpdated} />
                    : modal === 'profile' ? <ProfileEditModal user={user} apiBridge={api} close={() => setModal(null)} onUserUpdated={handleUserUpdated} />
                    : modal === 'settings' ? <SettingsPanel user={user} setModal={setModal} onLogout={logout} close={() => setModal(null)} setScreen={nextScreen => { setModal(null); setScreen(nextScreen); }} appTheme={appTheme} onThemeChange={chooseAppTheme} desktopTheme={desktopTheme} onDesktopThemeChange={chooseDesktopTheme} apiBridge={api} />
                    : modal === 'notifications' ? <NotificationPanel onOpenChat={openExistingChat} apiBridge={api} close={() => { const returnToManage = returnToManageGroupRef.current; returnToManageGroupRef.current = false; setModal(returnToManage ? 'manage_members' : null); }} onUnreadChange={setNotificationUnreadCount} />
                    : modal === 'manage_public_chat' ? <PublicChatManagementPanel chat={selectedChat} user={user} close={() => setModal(null)} onLeave={handleLeavePublicChat} />
                    : modal === 'public_chats' ? <PublicChatsPanel close={() => setModal(null)} onOpenChat={async id => { await openExistingChat(id); setModal(null); }} />
                    : modal === 'moments' ? <MomentsPanel close={() => setModal(null)} onOpenChat={openExistingChat} />
                    : modal === 'saved_messages' || modal === 'sessions' ? <AccountToolsPanel key={modal} mode={modal} close={() => setModal(null)} onOpenChat={openExistingChat} onSessionRotated={acceptRotatedSession} onLogout={logout} onUnsave={id => setMessages(current => current.map(item => Number(item.id) === Number(id) ? { ...item, saved: false } : item))} />
                    : modal === 'google_contacts' ? <GoogleContactsPanel apiBridge={api} close={() => setModal(null)} />
                    : modal === 'privacy_account' ? <PrivacyAccountPanel privacyApi={platformApi} userId={user?.id} close={() => setModal(null)} onSettingsChanged={handlePrivacySettingsChanged} />
                    : modal === 'poll' ? <PollModal selectedChat={selectedChat} apiBridge={api} initialPoll={pollEditTarget} close={() => { setPollEditTarget(null); setModal(null); }} onPollUpdated={updated => setMessages(prev => prev.map(message => Number(message.id) === Number(updated?.id) ? { ...message, ...updated } : message))} onPollCreated={pollMessageObject => setMessages(prev => {
                        const messageId = Number(pollMessageObject?.id || 0);
                        if (messageId) latestMessageIdRef.current = Math.max(latestMessageIdRef.current, messageId);
                        if (!messageId || !prev.some(message => Number(message.id) === messageId)) return [...prev, pollMessageObject];
                        return prev;
                    })} />
                    : <div className="modal-content-card"><h3>Feature Panel ({modal.replace('_', ' ')})</h3><button className="primary" onClick={() => setModal(null)}>Dismiss</button></div>}
                </div>
            )}
        </div>
    );
}

function App() {
    return <CloudComAIWebApp />;
}

export default App;
