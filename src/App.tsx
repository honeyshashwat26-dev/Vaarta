import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Archive,
  ArrowDown,
  ArrowLeft,
  BadgeCheck,
  BarChart2,
  Bell,
  BellOff,
  BookUser,
  Calendar,
  Camera,
  CheckSquare,
  CircleDashed,
  Clock,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Info,
  Keyboard,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  Moon,
  Palette,
  Paperclip,
  Phone,
  Pin,
  QrCode,
  Receipt,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Smile,
  Sparkles,
  Sticker,
  Sun,
  User as UserIcon,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  bootstrapUser,
  clearSessionCaches,
  createGroupChat,
  decryptMessageDoc,
  deleteMessageForEveryone,
  editEncryptedMessage,
  getDirectoryUsers,
  getOrCreateDirectChat,
  markMessagesRead,
  resolveChatAesKey,
  sendEncryptedMessage,
  setTyping,
  toggleReaction,
  toggleStarMessage,
  updateChatPref,
  updateOnlineStatus,
  updatePrivatePreferences,
  voteInPoll,
} from './lib/chatService';
import {
  compressImageToBase64,
  fileToBase64,
  formatChatListTime,
  formatDateDivider,
  formatDisappearingLabel,
  formatLastSeen,
  playTone,
} from './lib/mediaUtils';
import {
  ensureSuperAdminRecord,
  parseSuperControlDoc,
  saveSuperControl,
  submitBanAppeal,
  SUPER_ADMIN_EMAIL,
} from './lib/adminService';
import {
  DEFAULT_USER_CLIENT_PREFS,
  loadUserClientPrefs,
  saveUserClientPrefs,
  sendDesktopNotification,
  shouldPlayNotificationSound,
} from './lib/userPrefs';
import {
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_SUPER_ADMIN_CONTROL,
  QUICK_EMOJIS,
  type SuperAdminControl,
  type AdminRecord,
  type AdminRole,
  type Announcement,
  type CallSession,
  type Chat,
  type ChatFilter,
  type ChatMember,
  type DecryptedMessage,
  type MessageDoc,
  type NavTab,
  type NoteCategory,
  type PlatformConfig,
  type ShadowLimitRecord,
  type StatusUpdate,
  type SuspensionRecord,
  type TypingState,
  type UserBadge,
  type UserChatPref,
  type UserClientPrefs,
  type UserPrivateInfo,
  type UserProfile,
  type VerifiedUser,
} from './types/chat';
import { Avatar } from './components/Avatar';
import { BadgeTag } from './components/BadgeTag';
import { VaartaLogo } from './components/VaartaLogo';
import { SignInScreen } from './components/SignInScreen';
import { MessageBubble } from './components/MessageBubble';
import { VoiceRecorder } from './components/VoiceRecorder';
import { StatusView } from './components/StatusView';
import { CallsView } from './components/CallsView';
import { ContactsView } from './components/ContactsView';
import { SettingsView } from './components/SettingsView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { ChatInfoDrawer } from './components/ChatInfoDrawer';
import { CallOverlay } from './components/CallOverlay';
import {
  CameraModal,
  ForwardModal,
  NewChatModal,
  NewGroupModal,
  PollModal,
  SafetyNumberModal,
} from './components/ChatModals';
import {
  AppLockScreen,
  ChecklistModal,
  DoodleModal,
  EventModal,
  GlobalSearchModal,
  QrCardModal,
  QuickRepliesModal,
  RemindersModal,
  ScheduleMessageModal,
  ShortcutsModal,
  SplitBillModal,
  StickerModal,
} from './components/CreativeModals';
import {
  AdminCommandPalette,
  DetentionScreen,
  ForceUpdateGate,
} from './components/AdminOverlays';
import { OfflineIndicator } from './components/PWAInstallControls';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [signInLoading, setSignInLoading] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  const [me, setMe] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<UserProfile[]>([]);

  const [navTab, setNavTab] = useState<NavTab>('chats');
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [chatSearch, setChatSearch] = useState('');

  const [chats, setChats] = useState<Chat[]>([]);
  const [chatPrefs, setChatPrefs] = useState<Map<string, UserChatPref>>(new Map());
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeMembers, setActiveMembers] = useState<ChatMember[]>([]);
  const [activeAesKey, setActiveAesKey] = useState<CryptoKey | null>(null);
  const [rawMessages, setRawMessages] = useState<MessageDoc[]>([]);
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingState[]>([]);

  const [statuses, setStatuses] = useState<StatusUpdate[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);

  // Admin & governance state
  const [coAdminRole, setCoAdminRole] = useState<AdminRole | null>(null);
  const [mySuspension, setMySuspension] = useState<SuspensionRecord | null>(null);
  const [myShadowLimit, setMyShadowLimit] = useState<ShadowLimitRecord | null>(null);
  const [verifiedUids, setVerifiedUids] = useState<Set<string>>(new Set());
  const [badgesByUid, setBadgesByUid] = useState<Map<string, UserBadge>>(new Map());
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [superControl, setSuperControl] = useState<SuperAdminControl>(DEFAULT_SUPER_ADMIN_CONTROL);
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [adminPreviewMode, setAdminPreviewMode] = useState<'none' | 'new' | 'beta' | 'shadow' | 'suspended'>('none');
  const [detentionAckKey, setDetentionAckKey] = useState<string | null>(null);
  const [slowModeCooldownUntil, setSlowModeCooldownUntil] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [configLoaded, setConfigLoaded] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealSending, setAppealSending] = useState(false);

  // Composer & interactive UI state
  const [draft, setDraft] = useState('');
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<DecryptedMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<DecryptedMessage | null>(null);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [sending, setSending] = useState(false);

  // Modals
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [forwardMsg, setForwardMsg] = useState<DecryptedMessage | null>(null);
  const [safetyPeer, setSafetyPeer] = useState<UserProfile | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; caption?: string } | null>(null);

  // User client prefs & rich productivity/creative modals
  const [clientPrefs, setClientPrefs] = useState<UserClientPrefs>(DEFAULT_USER_CLIENT_PREFS);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultPromptOpen, setVaultPromptOpen] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [showVaultFilter, setShowVaultFilter] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [silentSend, setSilentSend] = useState(false);
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('general');
  const [noteFilter, setNoteFilter] = useState<NoteCategory | 'all'>('all');
  const [dragActive, setDragActive] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unreadDividerId, setUnreadDividerId] = useState<string | null>(null);
  const [doodleOpen, setDoodleOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [splitBillOpen, setSplitBillOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [qrCardOpen, setQrCardOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);

  // Calls
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [outgoingCall, setOutgoingCall] = useState<{
    peer: UserProfile;
    chatId: string;
    type: 'voice' | 'video';
    isSelfTest?: boolean;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const endOfChatRef = useRef<HTMLDivElement | null>(null);
  const msgCanvasRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const draftPersistTimerRef = useRef<number | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const clientPrefsRef = useRef<UserClientPrefs>(DEFAULT_USER_CLIENT_PREFS);
  const chatsRef = useRef<Chat[]>([]);
  const usersByUidRef = useRef<Map<string, UserProfile>>(new Map());
  const prevMsgCountRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(Date.now());

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2600);
  };

  // Boot Firestore connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        clearSessionCaches();
        setMe(null);
        setPrivateInfo(null);
        setChats([]);
        setActiveChatId(null);
        setMessages([]);
        setCoAdminRole(null);
        setMySuspension(null);
        setMyShadowLimit(null);
        setVerifiedUids(new Set());
        setBadgesByUid(new Map());
        setAnnouncements([]);
        setAuthReady(true);
        return;
      }
      try {
        const booted = await bootstrapUser(user);
        setMe(booted.profile);
        setPrivateInfo(booted.privateInfo);
        const loadedPrefs = loadUserClientPrefs(booted.profile.uid);
        setClientPrefs(loadedPrefs);
        if (loadedPrefs.appLockPin) setIsAppLocked(true);
        const dir = await getDirectoryUsers(50);
        setDirectoryUsers(dir);
      } catch (err) {
        console.error('Bootstrap error:', err);
        setSignInError('Could not initialize your encrypted workspace. Please retry.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const updateClientPrefs = (patch: Partial<UserClientPrefs>) => {
    setClientPrefs((prev) => {
      const next = { ...prev, ...patch };
      clientPrefsRef.current = next;
      if (me?.uid) saveUserClientPrefs(me.uid, next);
      return next;
    });
  };

  useEffect(() => {
    clientPrefsRef.current = clientPrefs;
  }, [clientPrefs]);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  // Slow mode countdown ticker (only runs while actively cooling down)
  useEffect(() => {
    if (slowModeCooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (now >= slowModeCooldownUntil) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [slowModeCooldownUntil]);

  // Keyboard shortcuts (Cmd/Ctrl+K, Cmd/Ctrl+Shift+A, ?, Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      lastActivityRef.current = Date.now();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((o) => !o);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setCmdPaletteOpen((o) => !o);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === '?' && !inInput && !e.metaKey && !e.ctrlKey) {
        setShortcutsOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setCmdPaletteOpen(false);
        setGlobalSearchOpen(false);
        setShortcutsOpen(false);
        setDoodleOpen(false);
        setEventOpen(false);
        setChecklistOpen(false);
        setSplitBillOpen(false);
        setScheduleOpen(false);
        setQuickRepliesOpen(false);
        setStickerOpen(false);
        setQrCardOpen(false);
        setRemindersOpen(false);
        setVaultPromptOpen(false);
      }
    };
    const onMove = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onMove);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onMove);
    };
  }, []);

  // Auto-lock timer when appLockPin is configured
  useEffect(() => {
    if (!clientPrefs.appLockPin || clientPrefs.autoLockMinutes <= 0 || isAppLocked) return;
    const id = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current > clientPrefs.autoLockMinutes * 60_000) {
        setIsAppLocked(true);
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [clientPrefs.appLockPin, clientPrefs.autoLockMinutes, isAppLocked]);

  // Restore draft when switching active chat
  useEffect(() => {
    if (!activeChatId) return;
    setEditingMsg(null);
    setReplyTo(null);
    setNoteFilter('all');
    const savedDraft = clientPrefs.draftsByChat[activeChatId] || '';
    setDraft(savedDraft);
    const pref = chatPrefs.get(activeChatId);
    if (pref?.lastReadAtMs) {
      const firstUnread = messages.find((m) => m.senderUid !== me?.uid && m.createdAtMs > pref.lastReadAtMs);
      setUnreadDividerId(firstUnread?.id || null);
    } else {
      setUnreadDividerId(null);
    }
  }, [activeChatId]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const theme = privateInfo?.theme || 'light';
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  }, [privateInfo?.theme]);

  // Presence lifecycle
  useEffect(() => {
    if (!me?.uid) return;
    const onVis = () => {
      updateOnlineStatus(me.uid, document.visibilityState === 'visible');
    };
    const onUnload = () => {
      updateOnlineStatus(me.uid, false);
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [me?.uid]);

  // Handle ?invite=handle URL parameter to jump directly into a chat
  const inviteHandledRef = useRef(false);
  useEffect(() => {
    if (inviteHandledRef.current || !me || directoryUsers.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const inviteHandle = params.get('invite')?.replace(/^@/, '').toLowerCase();
    if (!inviteHandle) return;
    const target = directoryUsers.find(
      (u) => u.uid !== me.uid && u.handle.toLowerCase() === inviteHandle
    );
    if (target) {
      inviteHandledRef.current = true;
      getOrCreateDirectChat(me, target).then((id) => {
        setActiveChatId(id);
        setNavTab('chats');
        window.history.replaceState({}, '', window.location.pathname);
        showToast(`Opened chat with ${target.displayName}`);
      });
    }
  }, [me, directoryUsers]);

  // Live users directory listener (for peer names, online dot, public keys)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const q = query(
      collection(db, 'users'),
      where('isOnline', 'in', [true, false]),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setDirectoryUsers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Live chats list listener
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const q = query(
      collection(db, 'chats'),
      where('memberUids', 'array-contains', me.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Chat);
        setChats(list);
        // On desktop, auto-select first chat when none selected
        if (!activeChatId && list.length > 0 && window.innerWidth >= 1024) {
          const sorted = [...list].sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0));
          setActiveChatId(sorted[0].id);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'chats');
      }
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Live per-user chat preferences
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const q = query(
      collection(db, 'users', me.uid, 'chatPrefs'),
      where('uid', '==', me.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const map = new Map<string, UserChatPref>();
        snap.docs.forEach((d) => {
          const pref = d.data() as UserChatPref;
          map.set(pref.chatId, pref);
        });
        setChatPrefs(map);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${me.uid}/chatPrefs`);
      }
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Live statuses (public + own)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const publicQ = query(collection(db, 'statuses'), where('privacy', '==', 'all'), limit(40));
    const ownQ = query(collection(db, 'statuses'), where('authorUid', '==', me.uid), limit(20));

    let pubList: StatusUpdate[] = [];
    let ownList: StatusUpdate[] = [];

    const merge = () => {
      const map = new Map<string, StatusUpdate>();
      [...pubList, ...ownList].forEach((s) => map.set(s.id, s));
      const merged = Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      setStatuses(merged);
    };

    const unsubPub = onSnapshot(
      publicQ,
      (snap) => {
        pubList = snap.docs.map((d) => d.data() as StatusUpdate);
        merge();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'statuses')
    );
    const unsubOwn = onSnapshot(
      ownQ,
      (snap) => {
        ownList = snap.docs.map((d) => d.data() as StatusUpdate);
        merge();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'statuses')
    );

    return () => {
      unsubPub();
      unsubOwn();
    };
  }, [authReady, me?.uid]);

  // Live WebRTC call history + incoming call listener
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const q = query(
      collection(db, 'calls'),
      where('participantUids', 'array-contains', me.uid),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CallSession);
        setCalls(list);
        const ringingForMe = list.find(
          (c) =>
            c.calleeUid === me.uid &&
            c.status === 'ringing' &&
            Date.now() - c.startedAtMs < 60000
        );
        if (ringingForMe && !outgoingCall) {
          setIncomingCall(ringingForMe);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );
    return unsub;
  }, [authReady, me?.uid, Boolean(outgoingCall)]);

  const isSuperAdmin = Boolean(
    firebaseUser?.email &&
      firebaseUser.email === SUPER_ADMIN_EMAIL &&
      firebaseUser.emailVerified
  );
  const adminRole: AdminRole | null = isSuperAdmin ? 'super_admin' : coAdminRole;
  const isAdmin = Boolean(adminRole);

  // Co-admin role listener
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const unsub = onSnapshot(
      doc(db, 'admins', me.uid),
      (snap) => {
        if (!snap.exists()) {
          setCoAdminRole(null);
          return;
        }
        const rec = snap.data() as AdminRecord;
        setCoAdminRole(rec.role === 'moderator' ? 'moderator' : 'admin');
      },
      () => setCoAdminRole(null)
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Register Central Head record in /admins so co-admins see them as protected
  useEffect(() => {
    if (!authReady || !me || !isSuperAdmin) return;
    ensureSuperAdminRecord(me);
  }, [authReady, me?.uid, isSuperAdmin]);

  // Suspension listener for current user (Central Head is always exempt, honors timed expiry)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    if (isSuperAdmin) {
      setMySuspension(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'suspensions', me.uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as SuspensionRecord) : null;
        const stillActive =
          data && data.active && (!data.expiresAtMs || data.expiresAtMs === 0 || data.expiresAtMs > Date.now());
        setMySuspension(stillActive ? data : null);
      },
      () => setMySuspension(null)
    );
    return unsub;
  }, [authReady, me?.uid, isSuperAdmin]);

  // Shadow limit listener for current user (Central Head is always exempt)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    if (isSuperAdmin) {
      setMyShadowLimit(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'shadowLimits', me.uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as ShadowLimitRecord) : null;
        setMyShadowLimit(data && data.active ? data : null);
      },
      () => setMyShadowLimit(null)
    );
    return unsub;
  }, [authReady, me?.uid, isSuperAdmin]);

  // Public verified badges listener
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const unsub = onSnapshot(
      query(collection(db, 'verifiedUsers'), where('verified', '==', true), limit(100)),
      (snap) => {
        const set = new Set<string>();
        snap.docs.forEach((d) => {
          const v = d.data() as VerifiedUser;
          if (v.verified) set.add(v.uid);
        });
        setVerifiedUids(set);
      },
      () => {}
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Public custom role badges listener (statically provable via color enum filter)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'userBadges'),
        where('color', 'in', ['teal', 'indigo', 'amber', 'rose', 'emerald', 'slate']),
        limit(100)
      ),
      (snap) => {
        const map = new Map<string, UserBadge>();
        snap.docs.forEach((d) => {
          const b = d.data() as UserBadge;
          map.set(b.uid, b);
        });
        setBadgesByUid(map);
      },
      () => {}
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Platform governance config listener
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const unsub = onSnapshot(
      doc(db, 'config', 'platform'),
      (snap) => {
        if (snap.exists()) {
          setPlatformConfig({ ...DEFAULT_PLATFORM_CONFIG, ...(snap.data() as Partial<PlatformConfig>) });
        } else {
          setPlatformConfig(DEFAULT_PLATFORM_CONFIG);
        }
        setConfigLoaded(true);
      },
      () => setConfigLoaded(true)
    );
    return unsub;
  }, [authReady, me?.uid]);

  // Super Admin Control Matrix listener (single lightweight doc)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const unsub = onSnapshot(
      doc(db, 'config', 'superControl'),
      (snap) => {
        setSuperControl(parseSuperControlDoc(snap.data(), DEFAULT_SUPER_ADMIN_CONTROL));
      },
      () => {}
    );
    return unsub;
  }, [authReady, me?.uid]);

  const patchSuperControl = async (patch: Partial<SuperAdminControl>, summary: string) => {
    if (!me) return;
    const next: SuperAdminControl = { ...superControl, ...patch };
    setSuperControl(next);
    await saveSuperControl(me, next, summary);
  };

  // Global announcements listener (active for all; admins also see archived)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    let activeList: Announcement[] = [];
    let archivedList: Announcement[] = [];

    const merge = () => {
      const map = new Map<string, Announcement>();
      [...activeList, ...archivedList].forEach((a) => map.set(a.id, a));
      setAnnouncements(Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs));
    };

    const unsubActive = onSnapshot(
      query(collection(db, 'announcements'), where('active', '==', true), limit(20)),
      (snap) => {
        activeList = snap.docs.map((d) => d.data() as Announcement);
        merge();
      },
      () => {}
    );

    let unsubArchived: (() => void) | null = null;
    if (isAdmin) {
      unsubArchived = onSnapshot(
        query(collection(db, 'announcements'), where('active', '==', false), limit(20)),
        (snap) => {
          archivedList = snap.docs.map((d) => d.data() as Announcement);
          merge();
        },
        () => {}
      );
    }

    return () => {
      unsubActive();
      if (unsubArchived) unsubArchived();
    };
  }, [authReady, me?.uid, isAdmin]);

  // If admin privileges are revoked while viewing Admin tab, return to Chats
  useEffect(() => {
    if (navTab === 'admin' && !isAdmin) {
      setNavTab('chats');
    }
  }, [navTab, isAdmin]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    directoryUsers.forEach((u) => map.set(u.uid, u));
    if (me) map.set(me.uid, me);
    usersByUidRef.current = map;
    return map;
  }, [directoryUsers, me]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  // Active chat members listener
  useEffect(() => {
    if (!activeChatId || !me?.uid) {
      setActiveMembers([]);
      return;
    }
    const q = query(
      collection(db, 'chats', activeChatId, 'members'),
      where('chatId', '==', activeChatId),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setActiveMembers(snap.docs.map((d) => d.data() as ChatMember));
      },
      () => {}
    );
    return unsub;
  }, [activeChatId, me?.uid]);

  // Resolve E2EE AES-256-GCM key for active chat
  useEffect(() => {
    if (!activeChat || !me?.uid) {
      setActiveAesKey(null);
      return;
    }
    let alive = true;
    resolveChatAesKey(activeChat, me.uid, usersByUid, activeMembers).then((key) => {
      if (alive) setActiveAesKey(key);
    });
    return () => {
      alive = false;
    };
  }, [activeChat?.id, activeChat?.type, me?.uid, usersByUid.size, activeMembers.length]);

  // Active chat messages listener
  useEffect(() => {
    if (!activeChatId || !me?.uid) {
      setRawMessages([]);
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'chats', activeChatId, 'messages'),
      where('chatId', '==', activeChatId),
      orderBy('createdAtMs', 'asc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MessageDoc)
          .filter((m) => !m.expiresAtMs || m.expiresAtMs > Date.now());
        setRawMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `chats/${activeChatId}/messages`);
      }
    );
    return unsub;
  }, [activeChatId, me?.uid]);

  // Decrypt active chat messages whenever key or snapshot changes
  useEffect(() => {
    if (rawMessages.length === 0) {
      setMessages([]);
      return;
    }
    let alive = true;
    Promise.all(rawMessages.map((m) => decryptMessageDoc(m, activeAesKey))).then((dec) => {
      if (!alive) return;
      setMessages(dec);
      if (dec.length > prevMsgCountRef.current) {
        const last = dec[dec.length - 1];
        if (last && last.senderUid !== me?.uid && prevMsgCountRef.current > 0) {
          if (!last.payload?.silent && shouldPlayNotificationSound(clientPrefs)) {
            playTone('receive');
          }
          if (clientPrefs.desktopNotifications && !last.payload?.silent) {
            sendDesktopNotification(last.senderName || 'Vaarta', last.payload?.text || 'New encrypted message');
          }
        }
        window.setTimeout(() => {
          endOfChatRef.current?.scrollIntoView({ behavior: clientPrefs.reducedMotion ? 'auto' : 'smooth' });
        }, 60);
      }
      prevMsgCountRef.current = dec.length;
    });
    return () => {
      alive = false;
    };
  }, [rawMessages, activeAesKey, me?.uid]);

  // Scheduled messages sender (runs every 15s while Vaarta is open, stable refs avoid re-subscribe churn)
  const hasScheduledMsgs = clientPrefs.scheduledMessages.length > 0;
  useEffect(() => {
    if (!me || !hasScheduledMsgs) return;
    const id = window.setInterval(async () => {
      const now = Date.now();
      const prefs = clientPrefsRef.current;
      const due = prefs.scheduledMessages.filter((s) => s.sendAtMs <= now);
      if (due.length === 0) return;
      const remaining = prefs.scheduledMessages.filter((s) => s.sendAtMs > now);
      updateClientPrefs({ scheduledMessages: remaining });
      for (const item of due) {
        const targetChat = chatsRef.current.find((c) => c.id === item.chatId);
        if (!targetChat) continue;
        const key = await resolveChatAesKey(targetChat, me.uid, usersByUidRef.current, []);
        if (!key) continue;
        await sendEncryptedMessage({
          chat: targetChat,
          sender: me,
          aesKey: key,
          type: 'text',
          payload: { text: item.text, silent: item.silent },
        });
      }
      showToast(`Sent ${due.length} scheduled message${due.length > 1 ? 's' : ''}`);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [me?.uid, hasScheduledMsgs]);

  // Mark read receipts when viewing active chat
  useEffect(() => {
    if (!activeChatId || !me?.uid || rawMessages.length === 0) return;
    if (privateInfo?.readReceipts === false) return;
    markMessagesRead(activeChatId, rawMessages, me.uid);
    const pref = chatPrefs.get(activeChatId);
    if (!pref || pref.markedUnread || Date.now() - (pref.lastReadAtMs || 0) > 4000) {
      updateChatPref(me.uid, activeChatId, pref, {
        markedUnread: false,
        lastReadAtMs: Date.now(),
      }).catch(() => {});
    }
  }, [activeChatId, rawMessages.length, me?.uid]);

  // Typing indicators listener
  useEffect(() => {
    if (!activeChatId || !me?.uid) {
      setTypingUsers([]);
      return;
    }
    const q = query(
      collection(db, 'chats', activeChatId, 'typing'),
      where('isTyping', '==', true),
      limit(10)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TypingState)
          .filter((t) => t.uid !== me.uid && t.isTyping && Date.now() - t.updatedAtMs < 6000);
        setTypingUsers(list);
      },
      () => {}
    );
    return unsub;
  }, [activeChatId, me?.uid]);

  const handleSignIn = async () => {
    setSignInLoading(true);
    setSignInError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSignInError(
        err instanceof Error ? err.message : 'Sign in was cancelled or failed. Please try again.'
      );
    } finally {
      setSignInLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (me?.uid) await updateOnlineStatus(me.uid, false);
    clearSessionCaches();
    await signOut(auth);
  };

  // Remote force sign-out enforcement (Central Head is always exempt)
  useEffect(() => {
    if (!me?.uid || isSuperAdmin) return;
    const revokedAt = superControl.forceSignOutByUid[me.uid] || 0;
    if (revokedAt > sessionStartRef.current) {
      handleSignOut();
    }
  }, [superControl.forceSignOutByUid, me?.uid, isSuperAdmin]);

  const resolveChatPeer = (chat: Chat): UserProfile | undefined => {
    if (chat.type !== 'direct' || !me) return undefined;
    const peerUid = chat.memberUids.find((u) => u !== me.uid);
    return peerUid ? usersByUid.get(peerUid) : undefined;
  };

  const resolveChatTitle = (chat: Chat): string => {
    if (chat.type === 'self') return 'Notes to Self';
    if (chat.type === 'group') return chat.title || 'Encrypted Group';
    return resolveChatPeer(chat)?.displayName || 'Contact';
  };

  const isUnreadChat = (chat: Chat): boolean => {
    const pref = chatPrefs.get(chat.id);
    if (pref?.markedUnread) return true;
    if (!me || chat.lastMessageSenderUid === me.uid) return false;
    return (chat.lastMessageAtMs || 0) > (pref?.lastReadAtMs || 0);
  };

  const filteredChats = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    return [...chats]
      .filter((c) => {
        const isLocked = clientPrefs.lockedChatIds.includes(c.id);
        if (showVaultFilter) return isLocked;
        if (isLocked) return false;
        if (selectedFolderId) {
          const folder = clientPrefs.chatFolders.find((f) => f.id === selectedFolderId);
          return folder ? folder.chatIds.includes(c.id) : true;
        }
        const pref = chatPrefs.get(c.id);
        if (chatFilter === 'archived') return Boolean(pref?.archived);
        if (pref?.archived) return false;
        if (chatFilter === 'unread') return isUnreadChat(c);
        if (chatFilter === 'groups') return c.type === 'group';
        if (chatFilter === 'starred') return Boolean(pref?.pinned);
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return resolveChatTitle(c).toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const pinA = chatPrefs.get(a.id)?.pinned ? 1 : 0;
        const pinB = chatPrefs.get(b.id)?.pinned ? 1 : 0;
        if (pinA !== pinB) return pinB - pinA;
        return (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0);
      });
  }, [chats, chatPrefs, chatFilter, chatSearch, usersByUid, me, clientPrefs.lockedChatIds, clientPrefs.chatFolders, showVaultFilter, selectedFolderId]);

  // Signed-in contacts who don't yet have an active DM (or match search) so chatting is 1-click easy
  const suggestedContacts = useMemo(() => {
    if (!me) return [];
    const directPeerUids = new Set(
      chats
        .filter((c) => c.type === 'direct')
        .flatMap((c) => c.memberUids)
        .filter((uid) => uid !== me.uid)
    );
    const q = chatSearch.trim().toLowerCase();
    return directoryUsers
      .filter((u) => u.uid !== me.uid && !clientPrefs.blockedUids.includes(u.uid))
      .filter((u) => isAdmin || !superControl.quarantinedUids.includes(u.uid))
      .filter((u) => (q ? u.displayName.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q) : !directPeerUids.has(u.uid)))
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [directoryUsers, chats, me, chatSearch, clientPrefs.blockedUids, isAdmin, superControl.quarantinedUids]);

  const displayedMessages = useMemo(() => {
    const q = inChatSearch.trim().toLowerCase();
    return messages.filter((m) => {
      if (activeChat?.type === 'self' && noteFilter !== 'all') {
        if ((m.payload?.noteCategory || 'general') !== noteFilter) return false;
      }
      if (!q) return true;
      return (m.payload?.text || m.payload?.caption || m.payload?.fileName || m.payload?.pollQuestion || '')
        .toLowerCase()
        .includes(q);
    });
  }, [messages, inChatSearch, activeChat?.type, noteFilter]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeChat || !me) return;
    const chatId = activeChat.id;
    // Debounce draft persistence so typing stays 60fps with zero per-keystroke localStorage/app churn
    if (draftPersistTimerRef.current) window.clearTimeout(draftPersistTimerRef.current);
    draftPersistTimerRef.current = window.setTimeout(() => {
      const next = {
        ...clientPrefsRef.current,
        draftsByChat: { ...clientPrefsRef.current.draftsByChat, [chatId]: val },
      };
      clientPrefsRef.current = next;
      saveUserClientPrefs(me.uid, next);
    }, 400);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    setTyping(chatId, me, val.trim().length > 0);
    typingTimerRef.current = window.setTimeout(() => {
      setTyping(chatId, me, false);
    }, 3000);
  };

  const handleSendText = async () => {
    const text = draft.trim();
    if (!text || !activeChat || !me || !activeAesKey || sending) return;
    if (mySuspension && !isSuperAdmin) {
      showToast('Your account is currently suspended from sending messages.');
      return;
    }
    if (superControl.globalReadOnly && !isSuperAdmin) {
      showToast('Platform is currently in Read-Only Mode.');
      return;
    }
    if (superControl.frozenGroupIds.includes(activeChat.id) && !isSuperAdmin) {
      showToast('This group is currently frozen by moderation.');
      return;
    }
    const slowSec = !isSuperAdmin ? superControl.slowModeSecByUid[me.uid] || 0 : 0;
    if (slowSec > 0 && Date.now() < slowModeCooldownUntil) {
      showToast(`Slow mode active: wait ${Math.ceil((slowModeCooldownUntil - Date.now()) / 1000)}s`);
      return;
    }
    setSending(true);
    setDraft('');
    if (draftPersistTimerRef.current) window.clearTimeout(draftPersistTimerRef.current);
    const cleared = {
      ...clientPrefsRef.current,
      draftsByChat: { ...clientPrefsRef.current.draftsByChat, [activeChat.id]: '' },
    };
    clientPrefsRef.current = cleared;
    saveUserClientPrefs(me.uid, cleared);
    setTyping(activeChat.id, me, false);
    try {
      if (editingMsg) {
        await editEncryptedMessage(activeChat.id, editingMsg, activeAesKey, text);
        setEditingMsg(null);
      } else {
        await sendEncryptedMessage({
          chat: activeChat,
          sender: me,
          aesKey: activeAesKey,
          type: 'text',
          payload: {
            text,
            ...(silentSend ? { silent: true } : {}),
            ...(activeChat.type === 'self' && noteCategory !== 'general' ? { noteCategory } : {}),
          },
          replyTo,
        });
        if (slowSec > 0) setSlowModeCooldownUntil(Date.now() + slowSec * 1000);
        if (!silentSend && shouldPlayNotificationSound(clientPrefsRef.current)) playTone('send');
        setReplyTo(null);
        setSilentSend(false);
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendVoice = async (audio: {
    base64: string;
    mimeType: string;
    durationSec: number;
    peaks: number[];
  }) => {
    setRecordingVoice(false);
    if (!activeChat || !me || !activeAesKey) return;
    try {
      await sendEncryptedMessage({
        chat: activeChat,
        sender: me,
        aesKey: activeAesKey,
        type: 'voice',
        payload: { peaks: audio.peaks },
        mediaBase64: audio.base64,
        mediaMime: audio.mimeType,
        durationSec: audio.durationSec,
        replyTo,
      });
      playTone('send');
      setReplyTo(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send voice note.');
    }
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file || !activeChat || !me || !activeAesKey) return;
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.78);
      await sendEncryptedMessage({
        chat: activeChat,
        sender: me,
        aesKey: activeAesKey,
        type: 'image',
        payload: { caption: draft.trim() },
        mediaBase64: compressed.base64,
        mediaMime: compressed.mimeType,
        replyTo,
      });
      setDraft('');
      setReplyTo(null);
      playTone('send');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo too large to encrypt.');
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || !activeChat || !me || !activeAesKey) return;
    const maxKb = Math.max(50, Math.min(400, platformConfig.maxMediaSizeKb || 400));
    if (file.size > maxKb * 1000) {
      showToast(`Please choose a file under ${maxKb} KB (platform upload limit).`);
      return;
    }
    try {
      const res = await fileToBase64(file);
      await sendEncryptedMessage({
        chat: activeChat,
        sender: me,
        aesKey: activeAesKey,
        type: 'file',
        payload: { fileName: file.name },
        mediaBase64: res.base64,
        mediaMime: res.mimeType,
        replyTo,
      });
      setReplyTo(null);
      playTone('send');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send file.');
    }
  };

  const handleShareLocation = () => {
    setAttachOpen(false);
    if (!navigator.geolocation || !activeChat || !me || !activeAesKey) {
      showToast('Geolocation is unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await sendEncryptedMessage({
          chat: activeChat,
          sender: me,
          aesKey: activeAesKey,
          type: 'location',
          payload: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            placeLabel: 'Current location',
          },
          replyTo,
        });
        playTone('send');
        setReplyTo(null);
      },
      () => showToast('Location permission denied.')
    );
  };

  const handleShareMyContact = async () => {
    setAttachOpen(false);
    if (!activeChat || !me || !activeAesKey) return;
    await sendEncryptedMessage({
      chat: activeChat,
      sender: me,
      aesKey: activeAesKey,
      type: 'contact',
      payload: {
        contactName: me.displayName,
        contactHandle: me.handle,
        contactUid: me.uid,
      },
    });
    playTone('send');
  };

  const handleSendPoll = async (
    question: string,
    options: string[],
    multi: boolean,
    meta?: { anonymous?: boolean; correctIndex?: number }
  ) => {
    if (!activeChat || !me || !activeAesKey) return;
    await sendEncryptedMessage({
      chat: activeChat,
      sender: me,
      aesKey: activeAesKey,
      type: 'poll',
      payload: {
        pollQuestion: question,
        pollOptions: options,
        ...(meta?.anonymous ? { pollAnonymous: true } : {}),
        ...(typeof meta?.correctIndex === 'number' ? { pollCorrectIndex: meta.correctIndex } : {}),
      },
      pollOptionCount: options.length,
      pollMulti: multi,
    });
    if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
  };

  const handleForwardTo = async (targetChat: Chat) => {
    if (!forwardMsg || !me) return;
    const key = await resolveChatAesKey(targetChat, me.uid, usersByUid, []);
    if (!key) {
      showToast('Encryption key unavailable for that chat.');
      return;
    }
    await sendEncryptedMessage({
      chat: targetChat,
      sender: me,
      aesKey: key,
      type: forwardMsg.type === 'system' ? 'text' : forwardMsg.type,
      payload: forwardMsg.payload || { text: '' },
      forwarded: true,
    });
    showToast(`Forwarded to ${resolveChatTitle(targetChat)}`);
  };

  const handleStartDirectWith = async (peer: UserProfile) => {
    if (!me) return;
    const id = await getOrCreateDirectChat(me, peer);
    setActiveChatId(id);
    setNavTab('chats');
    setNewChatOpen(false);
  };

  const handleReplyToStatus = async (authorUid: string, text: string) => {
    if (!me) return;
    const peer = usersByUid.get(authorUid);
    if (!peer) return;
    const id = await getOrCreateDirectChat(me, peer);
    setActiveChatId(id);
    setNavTab('chats');
    setDraft(`Replying to your status: "${text}"`);
  };

  const toggleThemeQuick = async () => {
    if (!me || !privateInfo) return;
    const nextTheme = privateInfo.theme === 'dark' ? 'light' : 'dark';
    setPrivateInfo({ ...privateInfo, theme: nextTheme });
    await updatePrivatePreferences(me.uid, { theme: nextTheme });
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/?invite=${me?.handle || ''}`;
    navigator.clipboard.writeText(url).catch(() => {});
    showToast('Invite link copied to clipboard');
  };

  const activeWallpaper =
    (activeChatId && clientPrefs.chatWallpapers?.[activeChatId]) || privateInfo?.wallpaper || 'pattern';
  const wallpaperClass = (() => {
    if (activeWallpaper === 'clean') return 'bg-[#F3F2ED] dark:bg-[#0B1416]';
    if (activeWallpaper === 'sage') return 'bg-[#E9F0EC] dark:bg-[#0A1716]';
    if (activeWallpaper === 'dusk') return 'bg-[#EDEFF2] dark:bg-[#0D131B]';
    return 'bg-[#F6F5F1] dark:bg-[#091112]';
  })();

  const unreadTotal = chats.filter((c) => !chatPrefs.get(c.id)?.archived && isUnreadChat(c)).length;
  const activePeer = activeChat ? resolveChatPeer(activeChat) : undefined;
  const isSuspended = (Boolean(mySuspension) && !isSuperAdmin) || adminPreviewMode === 'suspended';
  const isShadowLimited = (Boolean(myShadowLimit) && !isSuperAdmin) || adminPreviewMode === 'shadow';
  const isGlobalReadOnly = superControl.globalReadOnly && !isSuperAdmin;
  const isActiveGroupFrozen = Boolean(activeChat && superControl.frozenGroupIds.includes(activeChat.id) && !isSuperAdmin);
  const isTextOnly = Boolean(me && superControl.textOnlyUids.includes(me.uid) && !isSuperAdmin);
  const isMediaBlackout = Boolean(me && superControl.mediaBlackoutUids.includes(me.uid) && !isSuperAdmin);
  const isAppealBlacklisted = Boolean(me && superControl.appealBlacklistedUids.includes(me.uid) && !isSuperAdmin);
  const myStatusFrozenUntil = me && !isSuperAdmin ? superControl.statusFrozenUntilByUid[me.uid] || 0 : 0;
  const slowRemainingSec = Math.max(0, Math.ceil((slowModeCooldownUntil - nowTick) / 1000));
  const ks = superControl.killSwitches;
  const isBetaUser =
    adminPreviewMode === 'new'
      ? false
      : adminPreviewMode === 'beta'
        ? true
        : isAdmin || (me ? platformConfig.betaUids.includes(me.uid) : false);
  const canUsePolls = (!platformConfig.betaOnlyPolls || isBetaUser) && (isSuperAdmin || ks.polls);
  const canUseCamera = !platformConfig.betaOnlyCamera || isBetaUser;
  const canUseLocation = (!platformConfig.betaOnlyLocation || isBetaUser) && (isSuperAdmin || ks.location);
  const canUseStickers = !isTextOnly && (isSuperAdmin || ks.stickers);
  const canUseDoodles = !isTextOnly && !isMediaBlackout && (isSuperAdmin || ks.doodles);
  const canUseVoice = !isTextOnly && !isMediaBlackout && (isSuperAdmin || ks.voice);
  const canUseFiles = !isTextOnly && !isMediaBlackout && (isSuperAdmin || ks.files);
  const canUseEvents = !isTextOnly && (isSuperAdmin || ks.events);
  const canUseQrInvites = isSuperAdmin || ks.qrInvites;
  const canSendInActive =
    !isSuspended &&
    !isGlobalReadOnly &&
    !isActiveGroupFrozen &&
    (!activeChat?.adminsOnlyMessaging || (me ? activeChat.adminUids.includes(me.uid) : false));
  const canStartCall = !isSuspended && !isGlobalReadOnly && (platformConfig.allowCalls || isAdmin);
  const canCreateGroup = !isSuspended && !isShadowLimited && !isGlobalReadOnly && (platformConfig.allowGroupCreation || isAdmin);
  const statusDisabledReason = isSuspended
    ? `Account suspended: ${mySuspension?.reason || 'Policy violation'}`
    : isGlobalReadOnly
      ? 'Platform is currently in Read-Only Mode.'
      : myStatusFrozenUntil > Date.now()
        ? `Status posting frozen until ${new Date(myStatusFrozenUntil).toLocaleDateString()}.`
        : isShadowLimited
          ? `Status posting limited: ${myShadowLimit?.reason || 'Rate limit applied by moderation'}`
          : !platformConfig.allowStatusPosting && !isAdmin
            ? 'Status posting is temporarily paused by platform admins.'
            : null;
  const activeBannerAnnouncement = announcements.find(
    (a) => a.active && !dismissedAnnIds.includes(a.id)
  );
  const visibleStatuses = useMemo(
    () =>
      isAdmin
        ? statuses
        : statuses.filter((s) => s.authorUid === me?.uid || !superControl.quarantinedUids.includes(s.authorUid)),
    [statuses, isAdmin, me?.uid, superControl.quarantinedUids]
  );
  const activeOfficialNotice = me
    ? superControl.officialNotices.find(
        (n) => (n.targetUid === 'ALL' || n.targetUid === me.uid) && !dismissedAnnIds.includes(`notice-${n.id}`)
      )
    : undefined;

  const attemptStartCall = (peer: UserProfile, chatId: string, type: 'voice' | 'video', isSelfTest?: boolean) => {
    if (isSuspended) {
      showToast('Your account is suspended from placing calls.');
      return;
    }
    if (!canStartCall) {
      showToast('Calling is temporarily paused by platform admins.');
      return;
    }
    setOutgoingCall({ peer, chatId, type, isSelfTest });
  };

  const attemptOpenNewGroup = () => {
    if (isSuspended) {
      showToast('Your account is suspended from creating groups.');
      return;
    }
    if (isShadowLimited) {
      showToast('Your account is temporarily limited from creating new groups.');
      return;
    }
    if (!canCreateGroup) {
      showToast('Group creation is temporarily paused by platform admins.');
      return;
    }
    setNewGroupOpen(true);
  };

  if (!authReady) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#F6F5F1] dark:bg-[#091112] vaarta-hero-mesh gap-4">
        <VaartaLogo size="lg" className="vaarta-float" />
        <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-[#8CA09D]">
          <Loader2 className="w-4 h-4 text-teal-700 dark:text-teal-400 animate-spin" />
          <span>Initializing encrypted workspace...</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !me || !privateInfo) {
    return <SignInScreen onSignIn={handleSignIn} loading={signInLoading} error={signInError} />;
  }

  // Sign-Up & Blocklist access control gate (Central Head & admins are always exempt)
  const myEmailLower = (firebaseUser.email || '').trim().toLowerCase();
  const isBlocklisted = configLoaded && !isAdmin && platformConfig.blocklistEmails.includes(myEmailLower);
  const isNotInvited =
    configLoaded &&
    !isAdmin &&
    platformConfig.signupMode === 'invite_only' &&
    !platformConfig.allowlistEmails.includes(myEmailLower);

  if (isBlocklisted || isNotInvited) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#F4F6F6] dark:bg-[#0B1214] p-6">
        <div className="max-w-sm w-full p-6 rounded-3xl bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {isBlocklisted ? 'Access Blocked' : 'Invite-Only Access'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {isBlocklisted
              ? `The account ${firebaseUser.email} has been blocked by platform admins.`
              : `Vaarta is currently invite-only. Ask the Central Head to add ${firebaseUser.email} to the allowlist.`}
          </p>
          <button
            onClick={handleSignOut}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const showMobileDetail = Boolean(activeChatId && navTab === 'chats');

  return (
    <div
      className={`h-[100dvh] w-full flex overflow-hidden bg-[#F6F5F1] dark:bg-[#091112] text-stone-900 dark:text-[#ECF1EF] ${
        clientPrefs.highContrast ? 'contrast-125' : ''
      } ${clientPrefs.reducedMotion ? 'motion-reduce' : ''}`}
    >
      {/* ─── Desktop Icon Rail ─────────────────────────────────────────── */}
      <nav
        aria-label="Primary navigation"
        className="hidden lg:flex flex-col items-center justify-between w-[68px] shrink-0 bg-[#FCFBF8] dark:bg-[#0C1517] border-r border-stone-200/80 dark:border-white/[0.07] py-4"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => setNavTab('chats')}
            className="mb-3 vaarta-press cursor-pointer"
            title="Vaarta"
            aria-label="Vaarta home"
          >
            <VaartaLogo size="md" />
          </button>

          {(
            [
              { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
              { id: 'contacts', label: 'Contacts', icon: BookUser, badge: 0 },
              { id: 'status', label: 'Status', icon: CircleDashed, badge: 0 },
              { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
            ] as const
          ).map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              onClick={() => setNavTab(id)}
              title={label}
              aria-label={label}
              className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all vaarta-press cursor-pointer ${
                navTab === id
                  ? 'bg-teal-700/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-300 shadow-[inset_0_0_0_1px_rgba(13,107,98,0.18)] dark:shadow-[inset_0_0_0_1px_rgba(45,212,191,0.2)]'
                  : 'text-stone-500 dark:text-[#869A97] hover:bg-stone-200/60 dark:hover:bg-white/[0.06] hover:text-stone-800 dark:hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              {badge > 0 && (
                <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-teal-700 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums shadow-sm">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
          {isAdmin && (
            <button
              onClick={() => setNavTab('admin')}
              title="Admin Console"
              aria-label="Admin Console"
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                navTab === 'admin'
                  ? 'bg-teal-700 text-white'
                  : 'text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60'
              }`}
            >
              <Shield className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          >
            <Keyboard className="w-5 h-5" />
          </button>
          <button
            onClick={() => setRemindersOpen(true)}
            title="Reminders"
            aria-label="Reminders"
            className="relative w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          >
            <Bell className="w-5 h-5" />
            {clientPrefs.reminders.some((r) => !r.done) && (
              <span className="w-2 h-2 rounded-full bg-amber-500 absolute top-2.5 right-2.5" />
            )}
          </button>
          <button
            onClick={toggleThemeQuick}
            title="Toggle light/dark mode"
            aria-label="Toggle theme"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          >
            {privateInfo.theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            onClick={() => setNavTab('settings')}
            title="Settings"
            aria-label="Settings"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
              navTab === 'settings'
                ? 'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
          <button onClick={() => setNavTab('settings')} title={me.displayName} className="mt-1">
            <Avatar name={me.displayName} color={me.avatarColor} photoUrl={me.photoUrl} size="sm" />
          </button>
        </div>
      </nav>

      {/* ─── Left Panel (Chats / Contacts / Status / Calls / Settings / Admin) */}
      <aside
        className={`${
          showMobileDetail ? 'hidden lg:flex' : 'flex'
        } flex-col w-full lg:w-[348px] xl:w-[376px] shrink-0 h-full bg-white dark:bg-[#0F191B] border-r border-stone-200/80 dark:border-white/[0.07] ${
          !showMobileDetail ? 'pb-16 lg:pb-0' : ''
        }`}
      >
        <div key={navTab} className="h-full flex flex-col vaarta-panel-enter">
        {navTab === 'admin' && adminRole ? (
          <AdminConsoleView
            me={me}
            adminRole={adminRole}
            users={directoryUsers}
            statuses={statuses}
            announcements={announcements}
            platformConfig={platformConfig}
            superControl={superControl}
            verifiedUids={verifiedUids}
            badgesByUid={badgesByUid}
            onPatchSuper={patchSuperControl}
            onOpenCommandPalette={() => setCmdPaletteOpen(true)}
            onPreviewMode={setAdminPreviewMode}
            onToast={showToast}
          />
        ) : navTab === 'contacts' ? (
          <ContactsView
            me={me}
            users={directoryUsers}
            statuses={visibleStatuses}
            verifiedUids={verifiedUids}
            badgesByUid={badgesByUid}
            onMessagePeer={handleStartDirectWith}
            onCallPeer={(peer, type) => attemptStartCall(peer, activeChatId || '', type)}
            onOpenNewGroup={attemptOpenNewGroup}
            onCopyInvite={copyInviteLink}
          />
        ) : navTab === 'status' ? (
          <StatusView
            me={me}
            statuses={visibleStatuses}
            disabledPostingReason={statusDisabledReason}
            featuredStatusId={platformConfig.featuredStatusId}
            eventTheme={platformConfig.eventTheme}
            eventBannerText={platformConfig.eventBannerText}
            leaderboardEnabled={platformConfig.leaderboardEnabled}
            verifiedUids={verifiedUids}
            badgesByUid={badgesByUid}
            users={directoryUsers}
            mutedStatusUids={clientPrefs.mutedStatusUids}
            statusArchive={clientPrefs.statusArchive}
            statusMood={
              clientPrefs.statusMood &&
              (!clientPrefs.statusMoodExpiresAtMs || clientPrefs.statusMoodExpiresAtMs > Date.now())
                ? clientPrefs.statusMood
                : ''
            }
            onToggleMuteStatus={(uid) => {
              const muted = clientPrefs.mutedStatusUids.includes(uid);
              updateClientPrefs({
                mutedStatusUids: muted
                  ? clientPrefs.mutedStatusUids.filter((id) => id !== uid)
                  : [...clientPrefs.mutedStatusUids, uid],
              });
              showToast(muted ? 'Status unmuted' : 'Status muted');
            }}
            onArchiveStatus={(st) => {
              const exists = clientPrefs.statusArchive.some((x) => x.id === st.id);
              if (!exists) {
                updateClientPrefs({
                  statusArchive: [
                    {
                      id: st.id,
                      text: st.text,
                      caption: st.caption,
                      bgGradient: st.bgGradient,
                      createdAtMs: st.createdAtMs,
                    },
                    ...clientPrefs.statusArchive,
                  ].slice(0, 20),
                });
              }
              showToast('Saved to status highlights');
            }}
            onReplyToStatus={handleReplyToStatus}
          />
        ) : navTab === 'calls' ? (
          <CallsView
            me={me}
            calls={calls}
            usersByUid={usersByUid}
            onStartCall={(peer, type, isSelfTest) =>
              attemptStartCall(peer, activeChatId || '', type, isSelfTest)
            }
          />
        ) : navTab === 'settings' ? (
          <SettingsView
            me={me}
            privateInfo={privateInfo}
            clientPrefs={clientPrefs}
            users={directoryUsers}
            reservedHandles={platformConfig.reservedHandles}
            isAdmin={isAdmin}
            profileLocked={Boolean(superControl.profileLockedUids.includes(me.uid) && !isSuperAdmin)}
            onProfileUpdated={setMe}
            onPrefsUpdated={setPrivateInfo}
            onUpdateClientPrefs={updateClientPrefs}
            onOpenQuickReplies={() => setQuickRepliesOpen(true)}
            onOpenReminders={() => setRemindersOpen(true)}
            onSignOut={handleSignOut}
            onToast={showToast}
          />
        ) : (
          <div className="h-full flex flex-col">
            {/* Chats header */}
            <div className="px-4 pt-4 pb-3 border-b border-stone-200/75 dark:border-white/[0.07] space-y-3 bg-white/95 dark:bg-[#0F191B]/95">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <VaartaLogo size="sm" className="lg:hidden" />
                  <h1 className="font-display text-[22px] font-bold tracking-tight text-stone-900 dark:text-[#F0F5F4]">
                    Vaarta
                  </h1>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setGlobalSearchOpen(true)}
                    className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-stone-500 dark:text-[#96ABA8] hover:bg-stone-100 dark:hover:bg-white/[0.07] vaarta-press cursor-pointer"
                    title="Quick switcher (Ctrl+K)"
                    aria-label="Quick switcher"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (!canUseQrInvites) {
                        showToast('QR invites are temporarily disabled.');
                        return;
                      }
                      setQrCardOpen(true);
                    }}
                    className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-stone-500 dark:text-[#96ABA8] hover:bg-stone-100 dark:hover:bg-white/[0.07] vaarta-press cursor-pointer ${
                      !canUseQrInvites ? 'opacity-40' : ''
                    }`}
                    title="My QR invite card"
                    aria-label="QR invite card"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    onClick={attemptOpenNewGroup}
                    className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-stone-500 dark:text-[#96ABA8] hover:bg-stone-100 dark:hover:bg-white/[0.07] vaarta-press cursor-pointer"
                    title="New group"
                    aria-label="New group"
                  >
                    <Users className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setNewChatOpen(true)}
                    className="vaarta-brand-btn min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-white transition-all vaarta-press cursor-pointer"
                    title="New chat"
                    aria-label="New chat"
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 dark:text-[#6E8582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Search chats or people..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-stone-100/90 dark:bg-white/[0.05] border border-transparent focus:border-teal-600/35 dark:focus:border-teal-400/35 focus:bg-white dark:focus:bg-[#132023] text-sm text-stone-900 dark:text-[#ECF1EF] placeholder:text-stone-400 dark:placeholder:text-[#6E8582] transition-all"
                />
              </div>

              {/* Filter segmented controls + Vault + Custom folders */}
              <div className="flex items-center gap-1 overflow-x-auto vaarta-scroll pb-0.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unread', label: 'Unread' },
                    { id: 'groups', label: 'Groups' },
                    { id: 'starred', label: 'Pinned' },
                    { id: 'archived', label: 'Archived' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setShowVaultFilter(false);
                      setSelectedFolderId(null);
                      setChatFilter(tab.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      !showVaultFilter && !selectedFolderId && chatFilter === tab.id
                        ? 'bg-stone-900 text-white dark:bg-teal-400/20 dark:text-teal-200 shadow-xs'
                        : 'text-stone-600 dark:text-[#8CA09D] hover:bg-stone-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                {clientPrefs.chatFolders.map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => {
                      setShowVaultFilter(false);
                      setSelectedFolderId(folder.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selectedFolderId === folder.id
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {folder.label}
                  </button>
                ))}
                {clientPrefs.lockedChatIds.length > 0 && (
                  <button
                    onClick={() => {
                      if (clientPrefs.appLockPin && !vaultUnlocked) {
                        setVaultPromptOpen(true);
                      } else {
                        setSelectedFolderId(null);
                        setShowVaultFilter(true);
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      showVaultFilter
                        ? 'bg-amber-600 text-white'
                        : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    Vault
                  </button>
                )}
                <button
                  onClick={() => setNewFolderOpen((o) => !o)}
                  title="Create chat folder"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
              {newFolderOpen && (
                <div className="flex gap-1.5">
                  <input
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value.slice(0, 20))}
                    placeholder="Folder name (e.g. Work)"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                  <button
                    onClick={() => {
                      if (!newFolderName.trim()) return;
                      updateClientPrefs({
                        chatFolders: [
                          ...clientPrefs.chatFolders,
                          {
                            id: `${Date.now()}`,
                            label: newFolderName.trim(),
                            chatIds: activeChatId ? [activeChatId] : [],
                          },
                        ],
                      });
                      setNewFolderName('');
                      setNewFolderOpen(false);
                      showToast('Folder created');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            {platformConfig.eventTheme !== 'none' && (
              <div className="mx-3 mt-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/70 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span className="truncate font-medium">
                  {platformConfig.eventBannerText ||
                    (platformConfig.eventTheme === 'diwali'
                      ? 'Diwali Drop theme is live in Status!'
                      : platformConfig.eventTheme === 'new_year'
                        ? 'New Year celebration drop is live!'
                        : 'Launch Day special event is live!')}
                </span>
              </div>
            )}

            {/* Chat list */}
            <div className="flex-1 overflow-y-auto vaarta-scroll p-2 space-y-0.5">
              {filteredChats.length === 0 ? (
                <div className="py-14 px-5 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No conversations here
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Start a new encrypted chat or create a group.
                  </p>
                  <button
                    onClick={() => setNewChatOpen(true)}
                    className="mt-4 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-medium"
                  >
                    New chat
                  </button>
                </div>
              ) : (
                filteredChats.map((chat) => {
                  const title = resolveChatTitle(chat);
                  const peer = resolveChatPeer(chat);
                  const pref = chatPrefs.get(chat.id);
                  const unread = isUnreadChat(chat);
                  const active = chat.id === activeChatId;
                  return (
                    <div
                      key={chat.id}
                      className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl vaarta-row ${
                        active
                          ? 'bg-gradient-to-r from-teal-500/12 via-teal-500/8 to-transparent dark:from-teal-400/14 dark:via-teal-400/8 dark:to-transparent shadow-[inset_0_0_0_1px_rgba(13,107,98,0.16)] dark:shadow-[inset_0_0_0_1px_rgba(45,212,191,0.16)]'
                          : 'hover:bg-stone-100/80 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        onClick={() => {
                          setActiveChatId(chat.id);
                          setInfoOpen(false);
                          setReplyTo(null);
                          setEditingMsg(null);
                        }}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        <Avatar
                          name={title}
                          color={chat.type === 'direct' && peer ? peer.avatarColor : chat.avatarColor}
                          photoUrl={peer?.photoUrl}
                          size="md"
                          isGroup={chat.type === 'group'}
                          isSelf={chat.type === 'self'}
                          online={Boolean(peer?.isOnline)}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                              <span className="truncate">{title}</span>
                              {chat.type === 'direct' && peer && verifiedUids.has(peer.uid) && (
                                <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              )}
                              {chat.type === 'direct' && peer && (
                                <BadgeTag badge={badgesByUid.get(peer.uid)} />
                              )}
                              {chat.type === 'direct' && peer && superControl.probationTagByUid[peer.uid] && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[9px] font-semibold shrink-0">
                                  {superControl.probationTagByUid[peer.uid]}
                                </span>
                              )}
                            </span>
                            <span
                              className={`font-mono text-[10px] tabular-nums shrink-0 group-hover:hidden ${
                                unread
                                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {formatChatListTime(chat.lastMessageAtMs)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <span className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                              <Lock className="w-3 h-3 shrink-0 opacity-60" />
                              <span className="truncate">{chat.lastMessagePreview}</span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0 text-slate-400 group-hover:hidden">
                              {pref?.muted && <BellOff className="w-3 h-3" />}
                              {pref?.pinned && <Pin className="w-3 h-3" />}
                              {pref?.archived && <Archive className="w-3 h-3" />}
                              {unread && (
                                <span className="w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" />
                              )}
                            </div>
                          </div>
                        </div>
                      </button>

                      {/* Quick hover actions */}
                      <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateChatPref(me.uid, chat.id, pref, { pinned: !pref?.pinned });
                          }}
                          className={`p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700/70 ${
                            pref?.pinned ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
                          }`}
                          title={pref?.pinned ? 'Unpin chat' : 'Pin chat'}
                          aria-label={pref?.pinned ? 'Unpin chat' : 'Pin chat'}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateChatPref(me.uid, chat.id, pref, { muted: !pref?.muted });
                          }}
                          className={`p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700/70 ${
                            pref?.muted ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
                          }`}
                          title={pref?.muted ? 'Unmute chat' : 'Mute chat'}
                          aria-label={pref?.muted ? 'Unmute chat' : 'Mute chat'}
                        >
                          <BellOff className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateChatPref(me.uid, chat.id, pref, { archived: !pref?.archived });
                          }}
                          className={`p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700/70 ${
                            pref?.archived ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
                          }`}
                          title={pref?.archived ? 'Unarchive' : 'Archive'}
                          aria-label={pref?.archived ? 'Unarchive' : 'Archive'}
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              {/* People on Vaarta (1-tap chat with anyone who logged in!) */}
              {chatFilter !== 'archived' && chatFilter !== 'groups' && suggestedContacts.length > 0 && (
                <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-0.5">
                  <div className="px-3 pb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      People on Vaarta
                    </span>
                    <button
                      onClick={() => setNavTab('contacts')}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  {suggestedContacts.slice(0, 8).map((person) => (
                    <button
                      key={person.uid}
                      onClick={() => handleStartDirectWith(person)}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
                    >
                      <Avatar
                        name={person.displayName}
                        color={person.avatarColor}
                        photoUrl={person.photoUrl}
                        size="sm"
                        online={person.isOnline}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                          <span className="truncate">{person.displayName}</span>
                          {verifiedUids.has(person.uid) && (
                            <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          )}
                          <BadgeTag badge={badgesByUid.get(person.uid)} />
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {person.isOnline ? 'Online · Tap to chat' : `@${person.handle} · Tap to chat`}
                        </p>
                      </div>
                      <MessageSquare className="w-4 h-4 text-teal-700/70 dark:text-teal-400/70 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <button
                onClick={() => setChangelogOpen(true)}
                className="inline-flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                title="View live status and changelog"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    platformConfig.systemStatus === 'operational'
                      ? 'bg-emerald-500'
                      : platformConfig.systemStatus === 'degraded_calls'
                        ? 'bg-amber-500'
                        : 'bg-indigo-500'
                  }`}
                />
                <span>
                  {platformConfig.systemStatus === 'operational'
                    ? 'All systems live'
                    : platformConfig.systemStatus === 'degraded_calls'
                      ? 'Calls degraded'
                      : 'Upgrade notice'}
                </span>
              </button>
              <span className="truncate">By Shaswat Kumar</span>
            </div>
          </div>
        )}
        </div>
      </aside>

      {/* ─── Main Conversation Panel ──────────────────────────────────── */}
      <main
        onDragOver={(e) => {
          if (!activeChat) return;
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const file = e.dataTransfer.files?.[0];
          if (!file || !activeChat) return;
          if (file.type.startsWith('image/')) handleImageUpload(file);
          else handleFileUpload(file);
        }}
        className={`${
          showMobileDetail ? 'flex' : 'hidden lg:flex'
        } flex-1 min-w-0 h-full flex-col relative ${wallpaperClass}`}
      >
        {dragActive && (
          <div className="absolute inset-0 z-50 bg-teal-900/60 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
            <div className="px-8 py-6 rounded-3xl border-2 border-dashed border-white text-white text-center space-y-1">
              <ImageIcon className="w-8 h-8 mx-auto" />
              <p className="font-display font-semibold text-base">Drop to send encrypted file or photo</p>
            </div>
          </div>
        )}
        {/* Governance / Announcement / Suspension Banners */}
        {(adminPreviewMode !== 'none' || isGlobalReadOnly || isSuspended || isShadowLimited || platformConfig.panicLockdown || platformConfig.maintenanceMode || platformConfig.systemStatus !== 'operational' || activeOfficialNotice || activeBannerAnnouncement) && (
          <div className="relative z-30 flex flex-col">
            {adminPreviewMode !== 'none' && (
              <div className="px-4 py-1.5 bg-indigo-700 text-white text-xs flex items-center justify-center gap-3">
                <span className="font-medium">
                  Viewing UI as: <strong className="uppercase">{adminPreviewMode}</strong> user (preview only)
                </span>
                <button onClick={() => setAdminPreviewMode('none')} className="underline font-semibold">
                  Exit preview
                </button>
              </div>
            )}
            {isGlobalReadOnly && (
              <div className="px-4 py-1.5 bg-rose-800 text-white text-xs font-medium text-center">
                Global Read-Only Mode: messaging, edits, and new posts are temporarily frozen.
              </div>
            )}
            {activeOfficialNotice && (
              <div className="px-4 py-2 bg-indigo-600 text-white text-xs flex items-center justify-between gap-2">
                <span className="truncate">
                  <strong>{activeOfficialNotice.title}:</strong> {activeOfficialNotice.body}
                </span>
                <button
                  onClick={() => setDismissedAnnIds((p) => [...p, `notice-${activeOfficialNotice.id}`])}
                  className="p-0.5 hover:bg-white/20 rounded shrink-0"
                  aria-label="Dismiss official notice"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {platformConfig.panicLockdown && (
              <div className="px-4 py-2 bg-rose-700 text-white text-xs font-medium text-center">
                Emergency Lockdown Active: New sign-ups, calls, groups, and public statuses are temporarily frozen.
              </div>
            )}
            {isSuspended && (
              <div className="px-4 py-2 bg-rose-600 text-white text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-2 text-center">
                  <span className="font-medium">
                    Your account is suspended: {mySuspension?.reason || 'Policy violation'}
                    {mySuspension?.expiresAtMs && mySuspension.expiresAtMs > 0
                      ? ` (until ${new Date(mySuspension.expiresAtMs).toLocaleString()})`
                      : ''}
                    .
                  </span>
                  {!isAppealBlacklisted && (
                    <button
                      onClick={() => setAppealOpen((o) => !o)}
                      className="underline font-semibold hover:opacity-90"
                    >
                      {appealOpen ? 'Close appeal' : 'Submit appeal'}
                    </button>
                  )}
                </div>
                {appealOpen && (
                  <div className="max-w-md mx-auto flex gap-2">
                    <input
                      value={appealReason}
                      onChange={(e) => setAppealReason(e.target.value.slice(0, 400))}
                      placeholder="Explain why your account should be restored..."
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs"
                    />
                    <button
                      disabled={appealSending || appealReason.trim().length < 3}
                      onClick={async () => {
                        setAppealSending(true);
                        try {
                          await submitBanAppeal(me, appealReason);
                          setAppealReason('');
                          setAppealOpen(false);
                          showToast('Ban appeal submitted for admin review');
                        } catch {
                          showToast('Could not submit appeal right now.');
                        } finally {
                          setAppealSending(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium disabled:opacity-50 shrink-0"
                    >
                      Send
                    </button>
                  </div>
                )}
              </div>
            )}
            {!isSuspended && isShadowLimited && (
              <div className="px-4 py-1.5 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs text-center border-b border-amber-200 dark:border-amber-900">
                Limited mode: creating new groups and posting statuses are temporarily paused. Existing chats remain active.
              </div>
            )}
            {platformConfig.maintenanceMode && !platformConfig.panicLockdown && (
              <div className="px-4 py-1.5 bg-amber-500 text-amber-950 text-xs font-medium text-center">
                Platform maintenance notice: some features may be temporarily limited.
              </div>
            )}
            {platformConfig.systemStatus !== 'operational' && !platformConfig.panicLockdown && (
              <button
                onClick={() => setChangelogOpen(true)}
                className="px-4 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 text-xs text-center border-b border-indigo-200/80 dark:border-indigo-900/70 flex items-center justify-center gap-1.5"
              >
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {platformConfig.systemStatusNote ||
                    (platformConfig.systemStatus === 'degraded_calls'
                      ? 'Voice & video calls may experience degraded quality right now.'
                      : 'A platform upgrade is in progress.')}
                </span>
              </button>
            )}
            {activeBannerAnnouncement && (
              <div
                className={`px-4 py-2 text-xs flex items-center justify-between gap-3 ${
                  activeBannerAnnouncement.severity === 'security'
                    ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-b border-rose-200 dark:border-rose-900'
                    : activeBannerAnnouncement.severity === 'warning'
                      ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border-b border-amber-200 dark:border-amber-900'
                      : 'bg-teal-50 dark:bg-teal-950/70 text-teal-900 dark:text-teal-200 border-b border-teal-200 dark:border-teal-900'
                }`}
              >
                <div className="min-w-0 truncate">
                  <strong className="font-semibold">{activeBannerAnnouncement.title}:</strong>{' '}
                  {activeBannerAnnouncement.body}
                </div>
                <button
                  onClick={() =>
                    setDismissedAnnIds((prev) => [...prev, activeBannerAnnouncement.id])
                  }
                  aria-label="Dismiss announcement"
                  className="p-1 rounded hover:bg-black/10 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {!activeChat ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center vaarta-ambient-canvas vaarta-chat-enter relative overflow-hidden">
            <VaartaLogo size="xl" className="vaarta-float" />
            <h2
              className="mt-6 font-display text-3xl font-bold tracking-tight text-stone-900 dark:text-[#F2F6F5]"
              style={{ textWrap: 'balance' }}
            >
              {platformConfig.welcomeTitle || 'Vaarta Web & Mobile'}
            </h2>
            <p className="mt-2.5 text-sm text-stone-600 dark:text-[#96ABA8] max-w-md leading-relaxed">
              {platformConfig.welcomeMessage ||
                'Select a conversation to start sending end-to-end encrypted messages, voice notes, photos, files, polls, and peer-to-peer voice or video calls.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setNewChatOpen(true)}
                className="vaarta-brand-btn px-6 py-2.5 rounded-xl text-white text-sm font-medium vaarta-glow-hover vaarta-press cursor-pointer"
              >
                Start a chat
              </button>
              <button
                onClick={copyInviteLink}
                className="px-6 py-2.5 rounded-xl border border-stone-300/90 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] text-sm font-medium text-stone-700 dark:text-[#DDE7E5] hover:bg-white dark:hover:bg-white/[0.08] vaarta-glow-hover vaarta-press cursor-pointer"
              >
                Share invite link
              </button>
            </div>
            <div className="mt-12 pt-6 border-t border-stone-300/60 dark:border-white/10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-stone-500 dark:text-[#7E9491]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                Zero-knowledge E2EE
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                P2P Voice &amp; Video
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CircleDashed className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                24-hour Statuses
              </span>
            </div>
            <button
              onClick={() => setChangelogOpen(true)}
              className="mt-6 text-xs text-stone-400 dark:text-[#6E8582] hover:text-teal-700 dark:hover:text-teal-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>ECDH P-256 + AES-256-GCM · Created by Shaswat Kumar</span>
            </button>
          </div>
        ) : (
          <div key={activeChat.id} className="flex-1 min-h-0 flex flex-col relative vaarta-chat-enter">
            {/* Dual-theme architectural wallpaper layer for pattern mode */}
            {activeWallpaper === 'pattern' && (
              <>
                <img
                  src="/src/assets/images/vaarta_chat_texture_1798399205631.jpg"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none dark:hidden absolute inset-0 w-full h-full object-cover opacity-65"
                />
                <img
                  src="/src/assets/images/vaarta_chat_texture_dark_1798449610074.jpg"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none hidden dark:block absolute inset-0 w-full h-full object-cover opacity-90"
                />
              </>
            )}

            {/* Frosted glass chat top header */}
            <header className="relative z-20 px-3 sm:px-5 py-2.5 vaarta-glass bg-white/82 dark:bg-[#0D1719]/82 border-b border-stone-200/75 dark:border-white/[0.07] flex items-center justify-between gap-2 min-h-[64px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  onClick={() => setActiveChatId(null)}
                  className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setInfoOpen((o) => !o)}
                  className="flex items-center gap-3 min-w-0 text-left"
                >
                  <Avatar
                    name={resolveChatTitle(activeChat)}
                    color={activePeer ? activePeer.avatarColor : activeChat.avatarColor}
                    photoUrl={activePeer?.photoUrl}
                    size="sm"
                    isGroup={activeChat.type === 'group'}
                    isSelf={activeChat.type === 'self'}
                    online={Boolean(activePeer?.isOnline)}
                  />
                  <div className="min-w-0">
                    <p className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                      <span className="truncate">{resolveChatTitle(activeChat)}</span>
                      {activeChat.type === 'direct' && activePeer && verifiedUids.has(activePeer.uid) && (
                        <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                      {activeChat.type === 'direct' && activePeer && (
                        <BadgeTag badge={badgesByUid.get(activePeer.uid)} />
                      )}
                      {activeChat.type === 'direct' && activePeer && superControl.probationTagByUid[activePeer.uid] && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[9px] font-semibold shrink-0">
                          {superControl.probationTagByUid[activePeer.uid]}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                      {typingUsers.length > 0 ? (
                        <span className="text-teal-700 dark:text-teal-400 font-medium inline-flex items-center gap-1.5">
                          <span>{typingUsers[0].displayName} is typing</span>
                          <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                            <span className="w-1 h-1 rounded-full bg-teal-600 dark:bg-teal-400 vaarta-typing-dot" />
                            <span className="w-1 h-1 rounded-full bg-teal-600 dark:bg-teal-400 vaarta-typing-dot" style={{ animationDelay: '150ms' }} />
                            <span className="w-1 h-1 rounded-full bg-teal-600 dark:bg-teal-400 vaarta-typing-dot" style={{ animationDelay: '300ms' }} />
                          </span>
                        </span>
                      ) : activeChat.type === 'self' ? (
                        <span>Private encrypted vault</span>
                      ) : activeChat.type === 'group' ? (
                        <span>{activeChat.memberUids.length} members · encrypted</span>
                      ) : activePeer?.isOnline ? (
                        <span className="text-teal-700 dark:text-teal-400">Online · encrypted</span>
                      ) : activePeer ? (
                        <span>{formatLastSeen(activePeer.lastSeen)}</span>
                      ) : (
                        <span>End-to-end encrypted</span>
                      )}
                      {activeChat.disappearingHours > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <Clock className="w-3 h-3 inline" />
                          <span>{formatDisappearingLabel(activeChat.disappearingHours)}</span>
                        </>
                      )}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => {
                    if (activeChat.type === 'direct' && activePeer) {
                      attemptStartCall(activePeer, activeChat.id, 'voice');
                    } else {
                      attemptStartCall(me, activeChat.id, 'voice', true);
                    }
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Voice call"
                  aria-label="Voice call"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    if (activeChat.type === 'direct' && activePeer) {
                      attemptStartCall(activePeer, activeChat.id, 'video');
                    } else {
                      attemptStartCall(me, activeChat.id, 'video', true);
                    }
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Video call"
                  aria-label="Video call"
                >
                  <Video className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setInChatSearchOpen((o) => !o);
                    setInChatSearch('');
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Search messages"
                  aria-label="Search messages"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setInfoOpen((o) => !o)}
                  className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                    infoOpen
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Chat info"
                  aria-label="Chat info"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* In-chat search bar */}
            {inChatSearchOpen && (
              <div className="relative z-20 px-4 py-2 bg-white dark:bg-[#111A1D] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  value={inChatSearch}
                  onChange={(e) => setInChatSearch(e.target.value)}
                  placeholder="Search decrypted messages..."
                  autoFocus
                  className="flex-1 bg-transparent text-sm focus:outline-none"
                />
                <button
                  onClick={() => {
                    setInChatSearchOpen(false);
                    setInChatSearch('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Pinned message banner */}
            {clientPrefs.pinnedMessageByChat[activeChat.id] && (
              <div className="relative z-20 px-4 py-2 bg-amber-50/95 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-900/60 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="font-semibold text-amber-800 dark:text-amber-300 shrink-0">
                    {clientPrefs.pinnedMessageByChat[activeChat.id].senderName}:
                  </span>
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {clientPrefs.pinnedMessageByChat[activeChat.id].snippet}
                  </span>
                </div>
                <button
                  onClick={() => {
                    const next = { ...clientPrefs.pinnedMessageByChat };
                    delete next[activeChat.id];
                    updateClientPrefs({ pinnedMessageByChat: next });
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
                  aria-label="Unpin message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Notes to Self category filter pills */}
            {activeChat.type === 'self' && (
              <div className="relative z-20 px-4 py-1.5 bg-white/90 dark:bg-[#111A1D]/90 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto vaarta-scroll">
                {(['all', 'general', 'idea', 'link', 'shopping', 'important'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setNoteFilter(cat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium capitalize shrink-0 ${
                      noteFilter === cat
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {/* Messages scroll canvas */}
            <div
              ref={msgCanvasRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const next = el.scrollHeight - el.scrollTop - el.clientHeight > 220;
                setShowScrollDown((prev) => (prev === next ? prev : next));
              }}
              className="relative z-10 flex-1 overflow-y-auto vaarta-scroll py-4"
            >
              {displayedMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center px-6 text-center">
                  <div className="px-4 py-3 rounded-2xl bg-white/85 dark:bg-[#142024]/90 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 max-w-sm space-y-1.5">
                    <div className="flex items-center justify-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                      <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                      <span>
                        {activeChat.type === 'self'
                          ? platformConfig.welcomeTitle || 'Welcome to Vaarta'
                          : 'End-to-end encrypted'}
                      </span>
                    </div>
                    <p className="leading-relaxed">
                      {activeChat.type === 'self' && platformConfig.welcomeMessage
                        ? platformConfig.welcomeMessage
                        : 'Messages and media in this chat are end-to-end encrypted. Say hello or try recording a voice note.'}
                    </p>
                  </div>
                </div>
              ) : (
                displayedMessages.map((msg, idx) => {
                  const prev = displayedMessages[idx - 1];
                  const showDate =
                    !prev ||
                    new Date(prev.createdAtMs).toDateString() !==
                      new Date(msg.createdAtMs).toDateString();
                  const isFirstUnread = unreadDividerId === msg.id;
                  return (
                    <div key={msg.id}>
                      {showDate && (
                        <div className="flex justify-center my-4">
                          <span className="vaarta-glass px-3.5 py-1 rounded-full bg-white/80 dark:bg-[#121F22]/85 border border-stone-200/70 dark:border-white/[0.08] text-[11px] font-medium text-stone-500 dark:text-[#90A6A3] shadow-2xs">
                            {formatDateDivider(msg.createdAtMs)}
                          </span>
                        </div>
                      )}
                      {isFirstUnread && (
                        <div className="flex items-center gap-2 px-5 my-2">
                          <div className="flex-1 h-px bg-teal-500/40" />
                          <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                            Unread messages
                          </span>
                          <div className="flex-1 h-px bg-teal-500/40" />
                        </div>
                      )}
                      <MessageBubble
                        msg={msg}
                        isOwn={msg.senderUid === me.uid}
                        myUid={me.uid}
                        isGroup={activeChat.type === 'group'}
                        aesKey={activeAesKey}
                        readReceiptsEnabled={privateInfo.readReceipts}
                        fontSize={clientPrefs.fontSize}
                        density={clientPrefs.density}
                        isViewedOnce={clientPrefs.viewedOnceIds.includes(msg.id)}
                        rsvpMap={clientPrefs.eventRsvps[msg.id]}
                        checklistMap={clientPrefs.checklistState[msg.id]}
                        onMarkViewOnce={(id) =>
                          updateClientPrefs({
                            viewedOnceIds: Array.from(new Set([...clientPrefs.viewedOnceIds, id])),
                          })
                        }
                        onRsvp={(msgId, choice) =>
                          updateClientPrefs({
                            eventRsvps: {
                              ...clientPrefs.eventRsvps,
                              [msgId]: { ...(clientPrefs.eventRsvps[msgId] || {}), [me.uid]: choice },
                            },
                          })
                        }
                        onToggleChecklist={(msgId, itemIdx) => {
                          const curr = clientPrefs.checklistState[msgId] || {};
                          updateClientPrefs({
                            checklistState: {
                              ...clientPrefs.checklistState,
                              [msgId]: { ...curr, [itemIdx]: !curr[itemIdx] },
                            },
                          });
                        }}
                        onPin={(m) => {
                          const snippet = (
                            m.payload?.text ||
                            m.payload?.caption ||
                            m.payload?.pollQuestion ||
                            m.payload?.event?.title ||
                            m.type
                          ).slice(0, 120);
                          updateClientPrefs({
                            pinnedMessageByChat: {
                              ...clientPrefs.pinnedMessageByChat,
                              [activeChat.id]: { id: m.id, snippet, senderName: m.senderName },
                            },
                          });
                          showToast('Message pinned in chat');
                        }}
                        onRemind={(m) => {
                          const text = (
                            m.payload?.text ||
                            m.payload?.caption ||
                            m.payload?.pollQuestion ||
                            'Check message'
                          ).slice(0, 120);
                          updateClientPrefs({
                            reminders: [
                              {
                                id: `${Date.now()}`,
                                text,
                                dueAtMs: Date.now() + 3600_000,
                                done: false,
                                chatId: activeChat.id,
                              },
                              ...clientPrefs.reminders,
                            ],
                          });
                          showToast('Reminder added (in 1 hour)');
                        }}
                        onReply={(m) => {
                          setEditingMsg(null);
                          setReplyTo(m);
                        }}
                        onReact={(m, em) => toggleReaction(activeChat.id, m, me.uid, em)}
                        onStar={(m) => toggleStarMessage(activeChat.id, m, me.uid)}
                        onEdit={(m) => {
                          setReplyTo(null);
                          setEditingMsg(m);
                          setDraft(m.payload?.text || '');
                        }}
                        onDelete={(m) =>
                          activeAesKey && deleteMessageForEveryone(activeChat.id, m.id, activeAesKey)
                        }
                        onForward={(m) => setForwardMsg(m)}
                        onVotePoll={(m, optIdx) => voteInPoll(activeChat.id, m, me.uid, optIdx)}
                        onOpenImage={(url, caption) => setLightbox({ url, caption })}
                        onStartChatWithContact={(uid) => {
                          const p = usersByUid.get(uid);
                          if (p) handleStartDirectWith(p);
                        }}
                      />
                    </div>
                  );
                })
              )}
              <div ref={endOfChatRef} />
            </div>

            {showScrollDown && (
              <button
                onClick={() => endOfChatRef.current?.scrollIntoView({ behavior: clientPrefs.reducedMotion ? 'auto' : 'smooth' })}
                className="absolute right-5 bottom-24 z-30 w-10 h-10 rounded-full bg-white dark:bg-[#172429] border border-slate-200 dark:border-slate-700 shadow-lg flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-50 vaarta-pop vaarta-press"
                aria-label="Jump to latest messages"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            )}

            {/* Floating glass composer dock */}
            <div className="relative z-20 px-2.5 sm:px-4 pt-1.5 pb-2.5 sm:pb-3.5 pb-safe bg-transparent">
              <div className="vaarta-glass bg-white/92 dark:bg-[#111D20]/92 border border-stone-200/80 dark:border-white/[0.09] rounded-2xl shadow-[0_8px_30px_-8px_rgba(9,17,18,0.12)] dark:shadow-[0_12px_36px_-10px_rgba(0,0,0,0.55)] px-2.5 py-2">
              {/* Reply or Edit banner */}
              {(replyTo || editingMsg) && (
                <div className="mb-2 px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/70 flex items-center justify-between gap-2 text-xs animate-settle">
                  <div className="min-w-0">
                    <p className="font-semibold text-teal-800 dark:text-teal-300">
                      {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 truncate">
                      {editingMsg
                        ? editingMsg.payload?.text
                        : replyTo?.payload?.text || replyTo?.payload?.caption || replyTo?.type}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      setDraft('');
                    }}
                    className="p-1 text-slate-400 hover:text-slate-700 vaarta-press"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Emoji popover */}
              {emojiOpen && (
                <div className="mb-2 p-2.5 rounded-2xl bg-white dark:bg-[#162226] border border-slate-200 dark:border-slate-700 shadow-xl grid grid-cols-8 sm:grid-cols-10 gap-1 vaarta-pop origin-bottom-left">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      onClick={() => setDraft((d) => `${d}${em}`)}
                      className="text-xl p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-115 vaarta-press"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {/* Attachment menu popover */}
              {attachOpen && (
                <div className="mb-2 p-2 rounded-2xl bg-white dark:bg-[#162226] border border-slate-200 dark:border-slate-700 shadow-xl grid grid-cols-3 sm:grid-cols-6 gap-1.5 vaarta-pop origin-bottom-left">
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      imageInputRef.current?.click();
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <ImageIcon className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                    Photo
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      if (!canUseCamera) {
                        showToast('Camera capture is currently in Beta early access.');
                        return;
                      }
                      setCameraOpen(true);
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUseCamera ? 'opacity-45' : ''
                    }`}
                  >
                    <Camera className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                    {canUseCamera ? 'Camera' : 'Camera (Beta)'}
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      if (!canUseFiles) {
                        showToast('File uploads are currently restricted.');
                        return;
                      }
                      fileInputRef.current?.click();
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUseFiles ? 'opacity-40' : ''
                    }`}
                  >
                    <FileText className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                    Document
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      if (!canUsePolls) {
                        showToast('Encrypted polls are currently unavailable.');
                        return;
                      }
                      setPollOpen(true);
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUsePolls ? 'opacity-45' : ''
                    }`}
                  >
                    <BarChart2 className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                    {canUsePolls ? 'Poll' : 'Poll (Off)'}
                  </button>
                  <button
                    onClick={() => {
                      if (!canUseLocation) {
                        setAttachOpen(false);
                        showToast('Location sharing is currently unavailable.');
                        return;
                      }
                      handleShareLocation();
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUseLocation ? 'opacity-45' : ''
                    }`}
                  >
                    <MapPin className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                    {canUseLocation ? 'Location' : 'Location (Off)'}
                  </button>
                  <button
                    onClick={handleShareMyContact}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <UserIcon className="w-5 h-5 text-rose-700 dark:text-rose-400" />
                    Contact
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      if (!canUseDoodles) {
                        showToast('Doodles are currently restricted.');
                        return;
                      }
                      setDoodleOpen(true);
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUseDoodles ? 'opacity-40' : ''
                    }`}
                  >
                    <Palette className="w-5 h-5 text-fuchsia-600 dark:text-fuchsia-400" />
                    Doodle
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      if (!canUseStickers) {
                        showToast('Stickers are currently restricted.');
                        return;
                      }
                      setStickerOpen(true);
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUseStickers ? 'opacity-40' : ''
                    }`}
                  >
                    <Sticker className="w-5 h-5 text-pink-600 dark:text-pink-400" />
                    Sticker
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      if (!canUseEvents) {
                        showToast('Events are currently restricted.');
                        return;
                      }
                      setEventOpen(true);
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs ${
                      !canUseEvents ? 'opacity-40' : ''
                    }`}
                  >
                    <Calendar className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                    Event
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      setChecklistOpen(true);
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <CheckSquare className="w-5 h-5 text-lime-600 dark:text-lime-400" />
                    Checklist
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      setSplitBillOpen(true);
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <Receipt className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                    Split Bill
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      setScheduleOpen(true);
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <Clock className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                    Schedule
                  </button>
                </div>
              )}

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleImageUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  handleFileUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {!canSendInActive ? (
                <div className="py-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isGlobalReadOnly
                    ? 'Global Read-Only Mode is active.'
                    : isActiveGroupFrozen
                      ? 'This group is temporarily frozen by moderation.'
                      : isSuspended
                        ? 'Your account is suspended from sending messages.'
                        : 'Only admins can send messages in this group.'}
                </div>
              ) : recordingVoice ? (
                <VoiceRecorder
                  maxDurationSec={platformConfig.maxVoiceDurationSec || 45}
                  onCancel={() => setRecordingVoice(false)}
                  onSend={handleSendVoice}
                />
              ) : (
                <div className="space-y-1.5">
                  {/* Slash quick-reply suggestions */}
                  {draft.startsWith('/') && (
                    <div className="flex items-center gap-1.5 overflow-x-auto vaarta-scroll pb-0.5">
                      {clientPrefs.quickReplies
                        .filter((t) => t.shortcut.startsWith(draft.trim().toLowerCase()))
                        .map((t) => (
                          <button
                            key={t.shortcut}
                            onClick={() => handleDraftChange(t.text)}
                            className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[11px] text-teal-800 dark:text-teal-300 shrink-0"
                          >
                            <span className="font-mono font-semibold">{t.shortcut}</span> · {t.text.slice(0, 28)}
                          </button>
                        ))}
                    </div>
                  )}

                  {/* Note to Self category selector */}
                  {activeChat.type === 'self' && (
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="text-slate-400">Tag:</span>
                      {(['general', 'idea', 'link', 'shopping', 'important'] as const).map((cat) => (
                        <button
                          key={cat}
                          onClick={() => setNoteCategory(cat)}
                          className={`px-2 py-0.5 rounded-full capitalize ${
                            noteCategory === cat
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-end gap-1.5">
                    <button
                      onClick={() => {
                        setEmojiOpen((o) => !o);
                        setAttachOpen(false);
                      }}
                      className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      aria-label="Emoji picker"
                    >
                      <Smile className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => {
                        setAttachOpen((o) => !o);
                        setEmojiOpen(false);
                      }}
                      className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      aria-label="Attach media"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => setQuickRepliesOpen(true)}
                      className="hidden sm:flex min-w-[38px] min-h-[40px] rounded-xl items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      title="Quick reply templates"
                      aria-label="Quick replies"
                    >
                      <Zap className="w-4 h-4" />
                    </button>

                    <textarea
                      value={draft}
                      onChange={(e) => handleDraftChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && privateInfo.enterToSend) {
                          e.preventDefault();
                          handleSendText();
                        }
                      }}
                      rows={1}
                      placeholder="Write a message (*bold*, _italic_, /brb)..."
                      className="flex-1 max-h-32 min-h-[42px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800/85 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none"
                    />

                    {draft.trim() ? (
                      <>
                        <button
                          onClick={() => setSilentSend((s) => !s)}
                          title={silentSend ? 'Silent send ON' : 'Send silently'}
                          className={`min-w-[38px] min-h-[42px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            silentSend
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          aria-label="Toggle silent send"
                        >
                          <BellOff className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleSendText}
                          disabled={sending || slowRemainingSec > 0}
                          className="min-w-[42px] min-h-[42px] px-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors text-xs font-mono"
                          aria-label="Send message"
                        >
                          {slowRemainingSec > 0 ? `${slowRemainingSec}s` : <Send className="w-4 h-4" />}
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => {
                          if (!canUseVoice) {
                            showToast('Voice notes are currently restricted.');
                            return;
                          }
                          setRecordingVoice(true);
                        }}
                        className={`min-w-[42px] min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white flex items-center justify-center shrink-0 transition-colors ${
                          !canUseVoice ? 'opacity-40' : ''
                        }`}
                        aria-label="Record voice note"
                      >
                        <Mic className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ─── Info Drawer ──────────────────────────────────────────────── */}
      {infoOpen && activeChat && (
        <div className="fixed inset-0 z-40 lg:static lg:inset-auto flex justify-end bg-black/30 lg:bg-transparent">
          <ChatInfoDrawer
            chat={activeChat}
            me={me}
            peer={activePeer}
            isPeerVerified={Boolean(activePeer && verifiedUids.has(activePeer.uid))}
            badgesByUid={badgesByUid}
            maxGroupMembers={platformConfig.maxGroupMembers || 20}
            members={activeMembers}
            allUsers={directoryUsers}
            messages={messages}
            chatPref={chatPrefs.get(activeChat.id)}
            clientPrefs={clientPrefs}
            aesKey={activeAesKey}
            onClose={() => setInfoOpen(false)}
            onOpenSafetyNumber={(p) => setSafetyPeer(p)}
            onOpenImage={(url, caption) => setLightbox({ url, caption })}
            onUpdateClientPrefs={updateClientPrefs}
            onOpenQr={() => setQrCardOpen(true)}
            onChatDeletedOrLeft={() => {
              setInfoOpen(false);
              setActiveChatId(null);
            }}
            onToast={showToast}
          />
        </div>
      )}

      {/* ─── Mobile Bottom Tab Bar (visible only on list views) ───────── */}
      {!showMobileDetail && (
        <nav
          aria-label="Mobile navigation"
          className={`lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe vaarta-glass bg-white/88 dark:bg-[#0D1719]/90 border-t border-stone-200/80 dark:border-white/[0.08] grid ${
            isAdmin ? 'grid-cols-6' : 'grid-cols-5'
          } items-center`}
        >
          {(
            [
              { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
              { id: 'contacts', label: 'Contacts', icon: BookUser, badge: 0 },
              { id: 'status', label: 'Status', icon: CircleDashed, badge: 0 },
              { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
              ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin', icon: Shield, badge: 0 }] : []),
              { id: 'settings', label: 'Settings', icon: Settings, badge: 0 },
            ] as const
          ).map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              onClick={() => setNavTab(id)}
              className={`relative flex flex-col items-center justify-center h-full gap-0.5 text-[10px] font-medium transition-colors ${
                navTab === id
                  ? 'text-teal-800 dark:text-teal-300'
                  : 'text-stone-500 dark:text-[#869A97]'
              }`}
            >
              <span
                className={`px-3 py-1 rounded-full transition-colors ${
                  navTab === id ? 'bg-teal-700/12 dark:bg-teal-400/15' : ''
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
              </span>
              <span>{label}</span>
              {badge > 0 && (
                <span className="absolute top-1 right-[24%] min-w-[16px] h-4 px-1 rounded-full bg-teal-700 text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}

      {/* ─── Modals & Overlays ────────────────────────────────────────── */}
      {newChatOpen && (
        <NewChatModal
          me={me}
          users={directoryUsers}
          onClose={() => setNewChatOpen(false)}
          onSelectPeer={handleStartDirectWith}
          onOpenNewGroup={() => {
            setNewChatOpen(false);
            attemptOpenNewGroup();
          }}
          onCopyInvite={copyInviteLink}
        />
      )}

      {newGroupOpen && (
        <NewGroupModal
          me={me}
          users={directoryUsers}
          maxGroupMembers={platformConfig.maxGroupMembers || 20}
          onClose={() => setNewGroupOpen(false)}
          onCreate={async (title, desc, color, members) => {
            const id = await createGroupChat(
              me,
              title,
              desc,
              color,
              members,
              platformConfig.defaultDisappearingHours || 0
            );
            setActiveChatId(id);
            setNavTab('chats');
            showToast('Encrypted group created');
          }}
        />
      )}

      {pollOpen && (
        <PollModal onClose={() => setPollOpen(false)} onSendPoll={handleSendPoll} />
      )}

      {cameraOpen && (
        <CameraModal
          onClose={() => setCameraOpen(false)}
          onCapture={async ({ base64, mimeType, caption, viewOnce }) => {
            if (!activeChat || !activeAesKey) return;
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'image',
              payload: { caption, ...(viewOnce ? { viewOnce: true } : {}) },
              mediaBase64: base64,
              mediaMime: mimeType,
            });
            if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
          }}
        />
      )}

      {forwardMsg && (
        <ForwardModal
          chats={chats}
          resolveTitle={resolveChatTitle}
          onClose={() => setForwardMsg(null)}
          onForwardTo={handleForwardTo}
        />
      )}

      {safetyPeer && (
        <SafetyNumberModal me={me} peer={safetyPeer} onClose={() => setSafetyPeer(null)} />
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/92 flex flex-col items-center justify-center p-6 vaarta-backdrop"
          onClick={() => setLightbox(null)}
        >
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center vaarta-press"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.caption || 'Photo'}
            className="max-h-[82vh] max-w-full rounded-2xl object-contain vaarta-pop"
          />
          {lightbox.caption && (
            <p className="mt-4 text-sm text-white/90 text-center max-w-lg">{lightbox.caption}</p>
          )}
        </div>
      )}

      <CallOverlay
        me={me}
        incomingCall={incomingCall}
        outgoingTarget={outgoingCall}
        onClose={() => {
          setIncomingCall(null);
          setOutgoingCall(null);
        }}
      />

      {/* Live Status & Changelog Modal */}
      {changelogOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 vaarta-backdrop"
          onClick={() => setChangelogOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl vaarta-pop"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                System Status &amp; What&apos;s New
              </h3>
              <button
                onClick={() => setChangelogOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex items-start gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
                  platformConfig.systemStatus === 'operational'
                    ? 'bg-emerald-500'
                    : platformConfig.systemStatus === 'degraded_calls'
                      ? 'bg-amber-500'
                      : 'bg-indigo-500'
                }`}
              />
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {platformConfig.systemStatus === 'operational'
                    ? 'All systems operational'
                    : platformConfig.systemStatus === 'degraded_calls'
                      ? 'Calls service degraded'
                      : 'Scheduled upgrade in progress'}
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {platformConfig.systemStatusNote || 'Messaging, statuses, and calling are operating normally.'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Latest release notes
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {platformConfig.changelogText || 'Vaarta end-to-end encrypted messaging is up to date.'}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Created by Shaswat Kumar</span>
              <button
                onClick={() => setChangelogOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Creative, Productivity & Vault Modals */}
      {doodleOpen && (
        <DoodleModal
          onClose={() => setDoodleOpen(false)}
          onSend={async (dataUrl, caption) => {
            if (!activeChat || !activeAesKey) return;
            const b64 = dataUrl.split(',')[1];
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'image',
              payload: { caption },
              mediaBase64: b64,
              mediaMime: 'image/jpeg',
            });
            if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
          }}
        />
      )}

      {stickerOpen && (
        <StickerModal
          onClose={() => setStickerOpen(false)}
          onSelect={async (sticker) => {
            if (!activeChat || !activeAesKey) return;
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'text',
              payload: { sticker, text: sticker.emoji },
            });
            if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
          }}
        />
      )}

      {eventOpen && (
        <EventModal
          onClose={() => setEventOpen(false)}
          onSend={async (event) => {
            if (!activeChat || !activeAesKey) return;
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'text',
              payload: { event, text: event.title },
            });
            if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
          }}
        />
      )}

      {checklistOpen && (
        <ChecklistModal
          onClose={() => setChecklistOpen(false)}
          onSend={async (checklist) => {
            if (!activeChat || !activeAesKey) return;
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'text',
              payload: { checklist, text: checklist.title },
            });
            if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
          }}
        />
      )}

      {splitBillOpen && (
        <SplitBillModal
          defaultParticipants={
            activeChat?.type === 'group'
              ? activeMembers.map((m) => m.displayName).join(', ')
              : activePeer
                ? `${me.displayName}, ${activePeer.displayName}`
                : me.displayName
          }
          onClose={() => setSplitBillOpen(false)}
          onSend={async (splitBill) => {
            if (!activeChat || !activeAesKey) return;
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'text',
              payload: { splitBill, text: splitBill.title },
            });
            if (shouldPlayNotificationSound(clientPrefs)) playTone('send');
          }}
        />
      )}

      {scheduleOpen && activeChat && (
        <ScheduleMessageModal
          initialText={draft}
          onClose={() => setScheduleOpen(false)}
          onSchedule={(text, sendAtMs, silent) => {
            updateClientPrefs({
              scheduledMessages: [
                ...clientPrefs.scheduledMessages,
                { id: `${Date.now()}`, chatId: activeChat.id, text, sendAtMs, silent },
              ],
            });
            setDraft('');
            showToast(`Scheduled for ${new Date(sendAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
          }}
        />
      )}

      {quickRepliesOpen && (
        <QuickRepliesModal
          templates={clientPrefs.quickReplies}
          onSave={(quickReplies) => updateClientPrefs({ quickReplies })}
          onInsert={activeChat ? (text) => handleDraftChange(text) : undefined}
          onClose={() => setQuickRepliesOpen(false)}
        />
      )}

      {globalSearchOpen && (
        <GlobalSearchModal
          chats={chats}
          users={directoryUsers}
          meUid={me.uid}
          activeMessages={messages}
          onSelectChat={(id) => {
            setActiveChatId(id);
            setNavTab('chats');
          }}
          onClose={() => setGlobalSearchOpen(false)}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {qrCardOpen && (
        <QrCardModal
          title={activeChat?.type === 'group' ? activeChat.title : me.displayName}
          subtitle={activeChat?.type === 'group' ? 'Encrypted group invite card' : `@${me.handle} on Vaarta`}
          inviteValue={
            activeChat?.type === 'group'
              ? `${window.location.origin}/?group=${activeChat.id}`
              : `${window.location.origin}/?invite=${me.handle}`
          }
          onClose={() => setQrCardOpen(false)}
          onToast={showToast}
        />
      )}

      {remindersOpen && (
        <RemindersModal
          reminders={clientPrefs.reminders}
          onChange={(reminders) => updateClientPrefs({ reminders })}
          onClose={() => setRemindersOpen(false)}
        />
      )}

      {vaultPromptOpen && clientPrefs.appLockPin && (
        <AppLockScreen
          expectedPin={clientPrefs.appLockPin}
          title="Unlock Hidden Vault"
          subtitle="Enter your App Lock PIN to view locked chats"
          onUnlock={() => {
            setVaultUnlocked(true);
            setVaultPromptOpen(false);
            setSelectedFolderId(null);
            setShowVaultFilter(true);
          }}
          onCancel={() => setVaultPromptOpen(false)}
        />
      )}

      {isAppLocked && clientPrefs.appLockPin && (
        <AppLockScreen
          expectedPin={clientPrefs.appLockPin}
          onUnlock={() => {
            lastActivityRef.current = Date.now();
            setIsAppLocked(false);
          }}
        />
      )}

      {/* Admin Command Palette (Ctrl/Cmd + Shift + A) */}
      {cmdPaletteOpen && isAdmin && (
        <AdminCommandPalette
          me={me}
          users={directoryUsers}
          superControl={superControl}
          onPatchSuper={patchSuperControl}
          onClose={() => setCmdPaletteOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Forced "Read & Acknowledge" Detention Overlay (Central Head exempt) */}
      {(() => {
        if (isSuperAdmin) return null;
        const det = superControl.detentionByUid[me.uid];
        if (!det) return null;
        const ackStorageKey = `vaarta_detention_ack_${me.uid}_${det.message.slice(0, 24)}`;
        if (detentionAckKey === ackStorageKey) return null;
        try {
          if (localStorage.getItem(ackStorageKey) === '1') return null;
        } catch {
          // ignore storage errors
        }
        return (
          <DetentionScreen
            message={det.message}
            seconds={det.seconds}
            requiredPhrase={det.requiredPhrase}
            onAcknowledge={() => {
              try {
                localStorage.setItem(ackStorageKey, '1');
              } catch {
                // ignore
              }
              setDetentionAckKey(ackStorageKey);
              showToast('Terms acknowledged');
            }}
          />
        );
      })()}

      {/* Force App Update / Minimum Version Gate (Central Head exempt) */}
      {!isSuperAdmin && superControl.minAppVersion && superControl.minAppVersion !== '1.0.0' && (
        <ForceUpdateGate
          minVersion={superControl.minAppVersion}
          message={superControl.forceUpdateMsg || 'A critical update is required. Please reload Vaarta.'}
        />
      )}

      {/* Toast feedback */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 vaarta-glass px-4 py-2 rounded-full bg-stone-900/92 dark:bg-white/95 text-white dark:text-stone-900 text-xs font-medium shadow-xl animate-slide-up">
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
