import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Archive,
  ArrowLeft,
  BarChart2,
  BellOff,
  Camera,
  CircleDashed,
  Clock,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  Moon,
  Paperclip,
  Phone,
  Pin,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smile,
  Sun,
  User as UserIcon,
  Users,
  Video,
  X,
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
  playTone,
} from './lib/mediaUtils';
import {
  QUICK_EMOJIS,
  type CallSession,
  type Chat,
  type ChatFilter,
  type ChatMember,
  type DecryptedMessage,
  type MessageDoc,
  type NavTab,
  type StatusUpdate,
  type TypingState,
  type UserChatPref,
  type UserPrivateInfo,
  type UserProfile,
} from './types/chat';
import { Avatar } from './components/Avatar';
import { SignInScreen } from './components/SignInScreen';
import { MessageBubble } from './components/MessageBubble';
import { VoiceRecorder } from './components/VoiceRecorder';
import { StatusView } from './components/StatusView';
import { CallsView } from './components/CallsView';
import { SettingsView } from './components/SettingsView';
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
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const prevMsgCountRef = useRef<number>(0);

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
        setAuthReady(true);
        return;
      }
      try {
        const booted = await bootstrapUser(user);
        setMe(booted.profile);
        setPrivateInfo(booted.privateInfo);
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

  // Live users directory listener (for peer names, online dot, public keys)
  useEffect(() => {
    if (!authReady || !me?.uid) return;
    const q = query(collection(db, 'users'), limit(50));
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

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    directoryUsers.forEach((u) => map.set(u.uid, u));
    if (me) map.set(me.uid, me);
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
          playTone('receive');
        }
        window.setTimeout(() => {
          endOfChatRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      }
      prevMsgCountRef.current = dec.length;
    });
    return () => {
      alive = false;
    };
  }, [rawMessages, activeAesKey, me?.uid]);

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
    const q = query(collection(db, 'chats', activeChatId, 'typing'), limit(10));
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
  }, [chats, chatPrefs, chatFilter, chatSearch, usersByUid, me]);

  const displayedMessages = useMemo(() => {
    const q = inChatSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) =>
      (m.payload?.text || m.payload?.caption || m.payload?.fileName || m.payload?.pollQuestion || '')
        .toLowerCase()
        .includes(q)
    );
  }, [messages, inChatSearch]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeChat || !me) return;
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    setTyping(activeChat.id, me, val.trim().length > 0);
    typingTimerRef.current = window.setTimeout(() => {
      setTyping(activeChat.id, me, false);
    }, 3000);
  };

  const handleSendText = async () => {
    const text = draft.trim();
    if (!text || !activeChat || !me || !activeAesKey || sending) return;
    setSending(true);
    setDraft('');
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
          payload: { text },
          replyTo,
        });
        playTone('send');
        setReplyTo(null);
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
    if (file.size > 400000) {
      showToast('Please choose a file under 400 KB for encrypted chat storage.');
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

  const handleSendPoll = async (question: string, options: string[], multi: boolean) => {
    if (!activeChat || !me || !activeAesKey) return;
    await sendEncryptedMessage({
      chat: activeChat,
      sender: me,
      aesKey: activeAesKey,
      type: 'poll',
      payload: { pollQuestion: question, pollOptions: options },
      pollOptionCount: options.length,
      pollMulti: multi,
    });
    playTone('send');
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

  const wallpaperClass = (() => {
    const w = privateInfo?.wallpaper || 'pattern';
    if (w === 'clean') return 'bg-[#F1F5F4] dark:bg-[#0D1619]';
    if (w === 'sage') return 'bg-[#E9F1EF] dark:bg-[#0C1919]';
    if (w === 'dusk') return 'bg-[#ECEEF3] dark:bg-[#0E131D]';
    return 'bg-[#F4F6F6] dark:bg-[#0B1214]';
  })();

  const unreadTotal = chats.filter((c) => !chatPrefs.get(c.id)?.archived && isUnreadChat(c)).length;
  const activePeer = activeChat ? resolveChatPeer(activeChat) : undefined;
  const canSendInActive =
    !activeChat?.adminsOnlyMessaging || (me ? activeChat.adminUids.includes(me.uid) : false);

  if (!authReady) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#F4F6F6] dark:bg-[#0B1214] gap-3">
        <Loader2 className="w-6 h-6 text-teal-700 dark:text-teal-400 animate-spin" />
        <p className="text-xs text-slate-500 dark:text-slate-400">Initializing encryption...</p>
      </div>
    );
  }

  if (!firebaseUser || !me || !privateInfo) {
    return <SignInScreen onSignIn={handleSignIn} loading={signInLoading} error={signInError} />;
  }

  const showMobileDetail = Boolean(activeChatId && navTab === 'chats');

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-[#F4F6F6] dark:bg-[#0B1214] text-slate-900 dark:text-slate-100">
      {/* ─── Desktop Icon Rail ─────────────────────────────────────────── */}
      <nav
        aria-label="Primary navigation"
        className="hidden lg:flex flex-col items-center justify-between w-16 shrink-0 bg-white dark:bg-[#0F171A] border-r border-slate-200 dark:border-slate-800 py-4"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => setNavTab('chats')}
            className="w-10 h-10 rounded-xl bg-teal-700 text-white font-display font-bold text-base flex items-center justify-center mb-3"
            title="Vaarta"
          >
            V
          </button>

          {(
            [
              { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
              { id: 'status', label: 'Status', icon: CircleDashed, badge: 0 },
              { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
            ] as const
          ).map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              onClick={() => setNavTab(id)}
              title={label}
              aria-label={label}
              className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                navTab === id
                  ? 'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-5 h-5" />
              {badge > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-teal-700 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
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

      {/* ─── Left Panel (Chats / Status / Calls / Settings) ───────────── */}
      <aside
        className={`${
          showMobileDetail ? 'hidden lg:flex' : 'flex'
        } flex-col w-full lg:w-[340px] xl:w-[370px] shrink-0 h-full bg-white dark:bg-[#111A1D] border-r border-slate-200 dark:border-slate-800 ${
          !showMobileDetail ? 'pb-16 lg:pb-0' : ''
        }`}
      >
        {navTab === 'status' ? (
          <StatusView me={me} statuses={statuses} onReplyToStatus={handleReplyToStatus} />
        ) : navTab === 'calls' ? (
          <CallsView
            me={me}
            calls={calls}
            usersByUid={usersByUid}
            onStartCall={(peer, type, isSelfTest) =>
              setOutgoingCall({ peer, chatId: activeChatId || '', type, isSelfTest })
            }
          />
        ) : navTab === 'settings' ? (
          <SettingsView
            me={me}
            privateInfo={privateInfo}
            onProfileUpdated={setMe}
            onPrefsUpdated={setPrivateInfo}
            onSignOut={handleSignOut}
            onToast={showToast}
          />
        ) : (
          <div className="h-full flex flex-col">
            {/* Chats header */}
            <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Vaarta
                </h1>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setNewGroupOpen(true)}
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="New group"
                    aria-label="New group"
                  >
                    <Users className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setNewChatOpen(true)}
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center bg-teal-700 hover:bg-teal-800 text-white transition-colors"
                    title="New chat"
                    aria-label="New chat"
                  >
                    <MessageSquarePlus className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              {/* Filter segmented controls */}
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
                    onClick={() => setChatFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      chatFilter === tab.id
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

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
                    <button
                      key={chat.id}
                      onClick={() => {
                        setActiveChatId(chat.id);
                        setInfoOpen(false);
                        setReplyTo(null);
                        setEditingMsg(null);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-colors ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/55'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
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
                          <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                            {title}
                          </span>
                          <span
                            className={`font-mono text-[10px] tabular-nums shrink-0 ${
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
                          <div className="flex items-center gap-1 shrink-0 text-slate-400">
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
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                End-to-end encrypted
              </span>
              <span>By Shaswat Kumar</span>
            </div>
          </div>
        )}
      </aside>

      {/* ─── Main Conversation Panel ──────────────────────────────────── */}
      <main
        className={`${
          showMobileDetail ? 'flex' : 'hidden lg:flex'
        } flex-1 min-w-0 h-full flex-col relative ${wallpaperClass}`}
      >
        {!activeChat ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-teal-700 text-white font-display font-bold text-2xl flex items-center justify-center shadow-sm">
              V
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Vaarta Web &amp; Mobile
            </h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
              Select a conversation to start sending end-to-end encrypted messages, voice notes, photos, files, polls, and peer-to-peer voice or video calls.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setNewChatOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors"
              >
                Start a chat
              </button>
              <button
                onClick={copyInviteLink}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              >
                Share invite link
              </button>
            </div>
            <p className="mt-10 text-xs text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>ECDH P-256 + AES-256-GCM · Created by Shaswat Kumar</span>
            </p>
          </div>
        ) : (
          <>
            {/* Wallpaper layer for pattern mode */}
            {privateInfo.wallpaper === 'pattern' && (
              <img
                src="/src/assets/images/vaarta_chat_texture_1798399205631.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55 dark:opacity-[0.04]"
              />
            )}

            {/* Chat top header */}
            <header className="relative z-20 px-3 sm:px-5 py-2.5 bg-white/95 dark:bg-[#111A1D]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 min-h-[60px]">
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
                    <p className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {resolveChatTitle(activeChat)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                      {typingUsers.length > 0 ? (
                        <span className="text-teal-700 dark:text-teal-400 font-medium">
                          {typingUsers[0].displayName} is typing...
                        </span>
                      ) : activeChat.type === 'self' ? (
                        <span>Private encrypted vault</span>
                      ) : activeChat.type === 'group' ? (
                        <span>{activeChat.memberUids.length} members · encrypted</span>
                      ) : activePeer?.isOnline ? (
                        <span>Online · encrypted</span>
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
                      setOutgoingCall({ peer: activePeer, chatId: activeChat.id, type: 'voice' });
                    } else {
                      setOutgoingCall({ peer: me, chatId: activeChat.id, type: 'voice', isSelfTest: true });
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
                      setOutgoingCall({ peer: activePeer, chatId: activeChat.id, type: 'video' });
                    } else {
                      setOutgoingCall({ peer: me, chatId: activeChat.id, type: 'video', isSelfTest: true });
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

            {/* Messages scroll canvas */}
            <div className="relative z-10 flex-1 overflow-y-auto vaarta-scroll py-4">
              {displayedMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center px-6 text-center">
                  <div className="px-4 py-2.5 rounded-2xl bg-white/85 dark:bg-[#142024]/90 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 max-w-sm flex items-start gap-2">
                    <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span>
                      Messages and media in this chat are end-to-end encrypted. Say hello or try recording a voice note.
                    </span>
                  </div>
                </div>
              ) : (
                displayedMessages.map((msg, idx) => {
                  const prev = displayedMessages[idx - 1];
                  const showDate =
                    !prev ||
                    new Date(prev.createdAtMs).toDateString() !==
                      new Date(msg.createdAtMs).toDateString();
                  return (
                    <div key={msg.id}>
                      {showDate && (
                        <div className="flex justify-center my-3">
                          <span className="px-3 py-1 rounded-full bg-white/85 dark:bg-[#162328]/90 border border-slate-200/70 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {formatDateDivider(msg.createdAtMs)}
                          </span>
                        </div>
                      )}
                      <MessageBubble
                        msg={msg}
                        isOwn={msg.senderUid === me.uid}
                        myUid={me.uid}
                        isGroup={activeChat.type === 'group'}
                        aesKey={activeAesKey}
                        readReceiptsEnabled={privateInfo.readReceipts}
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

            {/* Composer */}
            <div className="relative z-20 px-3 sm:px-4 py-2.5 pb-safe bg-white/95 dark:bg-[#111A1D]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800">
              {/* Reply or Edit banner */}
              {(replyTo || editingMsg) && (
                <div className="mb-2 px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/70 flex items-center justify-between gap-2 text-xs">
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
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Emoji popover */}
              {emojiOpen && (
                <div className="mb-2 p-2.5 rounded-2xl bg-white dark:bg-[#162226] border border-slate-200 dark:border-slate-700 shadow-xl grid grid-cols-8 sm:grid-cols-10 gap-1 animate-settle">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      onClick={() => setDraft((d) => `${d}${em}`)}
                      className="text-xl p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {/* Attachment menu popover */}
              {attachOpen && (
                <div className="mb-2 p-2 rounded-2xl bg-white dark:bg-[#162226] border border-slate-200 dark:border-slate-700 shadow-xl grid grid-cols-3 sm:grid-cols-6 gap-1.5 animate-settle">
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
                      setCameraOpen(true);
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <Camera className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                    Camera
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <FileText className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                    Document
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen(false);
                      setPollOpen(true);
                    }}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <BarChart2 className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                    Poll
                  </button>
                  <button
                    onClick={handleShareLocation}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <MapPin className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                    Location
                  </button>
                  <button
                    onClick={handleShareMyContact}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <UserIcon className="w-5 h-5 text-rose-700 dark:text-rose-400" />
                    Contact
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
                  Only admins can send messages in this group.
                </div>
              ) : recordingVoice ? (
                <VoiceRecorder
                  onCancel={() => setRecordingVoice(false)}
                  onSend={handleSendVoice}
                />
              ) : (
                <div className="flex items-end gap-2">
                  <button
                    onClick={() => {
                      setEmojiOpen((o) => !o);
                      setAttachOpen(false);
                    }}
                    className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    aria-label="Emoji picker"
                  >
                    <Smile className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => {
                      setAttachOpen((o) => !o);
                      setEmojiOpen(false);
                    }}
                    className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    aria-label="Attach media"
                  >
                    <Paperclip className="w-5 h-5" />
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
                    placeholder="Write an encrypted message..."
                    className="flex-1 max-h-32 min-h-[42px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800/85 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none"
                  />

                  {draft.trim() ? (
                    <button
                      onClick={handleSendText}
                      disabled={sending}
                      className="min-w-[42px] min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors"
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setRecordingVoice(true)}
                      className="min-w-[42px] min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white flex items-center justify-center shrink-0 transition-colors"
                      aria-label="Record voice note"
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* ─── Info Drawer ──────────────────────────────────────────────── */}
      {infoOpen && activeChat && (
        <div className="fixed inset-0 z-40 lg:static lg:inset-auto flex justify-end bg-black/30 lg:bg-transparent">
          <ChatInfoDrawer
            chat={activeChat}
            me={me}
            peer={activePeer}
            members={activeMembers}
            allUsers={directoryUsers}
            messages={messages}
            chatPref={chatPrefs.get(activeChat.id)}
            aesKey={activeAesKey}
            onClose={() => setInfoOpen(false)}
            onOpenSafetyNumber={(p) => setSafetyPeer(p)}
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
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 dark:bg-[#0F171A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center"
        >
          {(
            [
              { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
              { id: 'status', label: 'Status', icon: CircleDashed, badge: 0 },
              { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
              { id: 'settings', label: 'Settings', icon: Settings, badge: 0 },
            ] as const
          ).map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              onClick={() => setNavTab(id)}
              className={`relative flex flex-col items-center justify-center h-full gap-0.5 text-[10px] font-medium ${
                navTab === id
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
              {badge > 0 && (
                <span className="absolute top-1.5 right-[28%] min-w-[16px] h-4 px-1 rounded-full bg-teal-700 text-white text-[9px] flex items-center justify-center tabular-nums">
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
            setNewGroupOpen(true);
          }}
          onCopyInvite={copyInviteLink}
        />
      )}

      {newGroupOpen && (
        <NewGroupModal
          me={me}
          users={directoryUsers}
          onClose={() => setNewGroupOpen(false)}
          onCreate={async (title, desc, color, members) => {
            const id = await createGroupChat(me, title, desc, color, members);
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
          onCapture={async ({ base64, mimeType, caption }) => {
            if (!activeChat || !activeAesKey) return;
            await sendEncryptedMessage({
              chat: activeChat,
              sender: me,
              aesKey: activeAesKey,
              type: 'image',
              payload: { caption },
              mediaBase64: base64,
              mediaMime: mimeType,
            });
            playTone('send');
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
          className="fixed inset-0 z-50 bg-slate-950/92 flex flex-col items-center justify-center p-6"
          onClick={() => setLightbox(null)}
        >
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.caption || 'Photo'}
            className="max-h-[82vh] max-w-full rounded-2xl object-contain"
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

      {/* Toast feedback */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg animate-slide-up">
          {toast}
        </div>
      )}
    </div>
  );
}
