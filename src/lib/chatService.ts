import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  directChatId,
  handleFirestoreError,
  OperationType,
  randomId,
  selfChatId,
} from './firebase';
import {
  decryptBinary,
  decryptJson,
  deriveSharedAesKey,
  encryptBinary,
  encryptJson,
  ensureIdentityKeys,
  generateGroupAesKey,
  loadStoredIdentityKeys,
  normalizePublicJwk,
  unwrapGroupKey,
  wrapGroupKeyForMember,
  type IdentityKeyBundle,
} from './crypto';
import { generateHandle, pickAvatarColor } from './mediaUtils';
import type {
  Chat,
  ChatMember,
  DecryptedMessage,
  DecryptedPayload,
  MessageDoc,
  MessageType,
  StatusFont,
  StatusGradient,
  ThemeOption,
  UserChatPref,
  UserPrivateInfo,
  UserProfile,
  WallpaperOption,
} from '../types/chat';

// In-memory decrypted media & payload caches (eliminates redundant AES-GCM decrypts on every snapshot)
const mediaCache = new Map<string, string>();
const chatKeyCache = new Map<string, CryptoKey>();
const decryptedPayloadCache = new Map<string, DecryptedPayload>();
const lastTypingWriteMs = new Map<string, number>();

export function clearSessionCaches(): void {
  chatKeyCache.clear();
  decryptedPayloadCache.clear();
  lastTypingWriteMs.clear();
  for (const url of mediaCache.values()) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  mediaCache.clear();
}

export async function bootstrapUser(firebaseUser: User): Promise<{
  profile: UserProfile;
  privateInfo: UserPrivateInfo;
  keys: IdentityKeyBundle;
}> {
  const uid = firebaseUser.uid;
  const keys = await ensureIdentityKeys(uid);
  const profileRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  let profile: UserProfile;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const updates = {
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
        publicKeyJwk: normalizePublicJwk(keys.publicKeyJwk),
        keyFingerprint: keys.fingerprint,
      };
      await updateDoc(profileRef, updates);
      profile = {
        ...existing,
        ...updates,
        publicKeyJwk: normalizePublicJwk(keys.publicKeyJwk),
        keyFingerprint: keys.fingerprint,
      };
    } else {
      const displayName = (firebaseUser.displayName || 'Vaarta User').slice(0, 60);
      const newProfile: UserProfile = {
        uid,
        displayName,
        handle: generateHandle(displayName, uid),
        about: 'Available on Vaarta · End-to-end encrypted',
        photoUrl: (firebaseUser.photoURL || '').slice(0, 500),
        avatarColor: pickAvatarColor(uid),
        publicKeyJwk: normalizePublicJwk(keys.publicKeyJwk),
        keyFingerprint: keys.fingerprint,
        isOnline: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, newProfile);
      profile = newProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  let privateInfo: UserPrivateInfo;
  try {
    const privSnap = await getDoc(privateRef);
    if (privSnap.exists()) {
      privateInfo = privSnap.data() as UserPrivateInfo;
    } else {
      privateInfo = {
        uid,
        email: (firebaseUser.email || '').slice(0, 160),
        enterToSend: true,
        readReceipts: true,
        defaultDisappearingHours: 0,
        theme: 'light',
        wallpaper: 'pattern',
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, privateInfo);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/info`);
  }

  // Ensure personal "Notes to Self" encrypted chat exists for instant onboarding & E2EE testing
  await ensureSelfChat(profile, keys);

  return { profile, privateInfo, keys };
}

export async function ensureSelfChat(profile: UserProfile, keys: IdentityKeyBundle): Promise<string> {
  const id = selfChatId(profile.uid);
  const chatRef = doc(db, 'chats', id);
  try {
    const snap = await getDoc(chatRef);
    if (snap.exists()) return id;

    const nowMs = Date.now();
    const batch = writeBatch(db);
    batch.set(chatRef, {
      id,
      type: 'self',
      title: 'Notes to Self',
      description: 'Your private end-to-end encrypted vault for notes, voice memos, links, and media.',
      avatarColor: '#0F766E',
      createdBy: profile.uid,
      memberUids: [profile.uid],
      adminUids: [profile.uid],
      adminsOnlyMessaging: false,
      disappearingHours: 0,
      lastMessagePreview: 'Encrypted notes & media',
      lastMessageSenderUid: profile.uid,
      lastMessageType: 'system',
      lastMessageAtMs: nowMs,
      e2eeVersion: 'ecdh-p256-aes256gcm-v1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'chats', id, 'members', profile.uid), {
      uid: profile.uid,
      chatId: id,
      role: 'admin',
      displayName: profile.displayName,
      avatarColor: profile.avatarColor,
      wrappedKey: '',
      wrappedKeyIv: '',
      keyDistributorUid: profile.uid,
      joinedAt: serverTimestamp(),
    });

    const aesKey = await deriveSharedAesKey(keys.privateKeyJwk, profile.publicKeyJwk);
    const msgId = randomId('msg');
    const enc = await encryptJson(aesKey, {
      systemText:
        'Welcome to your private Vault on Vaarta. Messages, voice notes, photos, and files sent here are end-to-end encrypted with your ECDH P-256 + AES-256-GCM key before leaving your device.',
    } satisfies DecryptedPayload);

    batch.set(doc(db, 'chats', id, 'messages', msgId), {
      id: msgId,
      chatId: id,
      senderUid: profile.uid,
      senderName: profile.displayName,
      type: 'system',
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      mediaId: '',
      mediaSize: 0,
      mediaMime: '',
      durationSec: 0,
      replyToId: '',
      replyToSender: '',
      replyToType: '',
      forwarded: false,
      edited: false,
      deletedForEveryone: false,
      starredBy: [],
      readBy: [profile.uid],
      reactions: {},
      pollOptionCount: 0,
      pollMulti: false,
      pollVotes: {},
      expiresAtMs: 0,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${id}`);
  }
}

export async function updateOnlineStatus(uid: string, isOnline: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update
  }
}

export async function updateUserProfile(
  uid: string,
  fields: Partial<Pick<UserProfile, 'displayName' | 'about' | 'handle' | 'avatarColor'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePrivatePreferences(
  uid: string,
  fields: Partial<{
    enterToSend: boolean;
    readReceipts: boolean;
    defaultDisappearingHours: number;
    theme: ThemeOption;
    wallpaper: WallpaperOption;
  }>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function publishPublicKey(uid: string, keys: IdentityKeyBundle): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      publicKeyJwk: normalizePublicJwk(keys.publicKeyJwk),
      keyFingerprint: keys.fingerprint,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateChatPref(
  uid: string,
  chatId: string,
  current: UserChatPref | undefined,
  patch: Partial<Pick<UserChatPref, 'pinned' | 'muted' | 'archived' | 'markedUnread' | 'lastReadAtMs'>>
): Promise<void> {
  const ref = doc(db, 'users', uid, 'chatPrefs', chatId);
  try {
    if (current) {
      await updateDoc(ref, { ...patch, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        uid,
        chatId,
        pinned: false,
        muted: false,
        archived: false,
        markedUnread: false,
        lastReadAtMs: Date.now(),
        ...patch,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/chatPrefs/${chatId}`);
  }
}

export async function getDirectoryUsers(maxCount = 50): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('isOnline', 'in', [true, false]),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function getOrCreateDirectChat(
  me: UserProfile,
  peer: UserProfile
): Promise<string> {
  if (me.uid === peer.uid) return selfChatId(me.uid);
  const id = directChatId(me.uid, peer.uid);
  const ref = doc(db, 'chats', id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return id;
    const nowMs = Date.now();
    const batch = writeBatch(db);
    batch.set(ref, {
      id,
      type: 'direct',
      title: '',
      description: '',
      avatarColor: peer.avatarColor,
      createdBy: me.uid,
      memberUids: [me.uid, peer.uid],
      adminUids: [me.uid, peer.uid],
      adminsOnlyMessaging: false,
      disappearingHours: 0,
      lastMessagePreview: 'End-to-end encrypted chat started',
      lastMessageSenderUid: me.uid,
      lastMessageType: 'system',
      lastMessageAtMs: nowMs,
      e2eeVersion: 'ecdh-p256-aes256gcm-v1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'chats', id, 'members', me.uid), {
      uid: me.uid,
      chatId: id,
      role: 'admin',
      displayName: me.displayName,
      avatarColor: me.avatarColor,
      wrappedKey: '',
      wrappedKeyIv: '',
      keyDistributorUid: me.uid,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'chats', id, 'members', peer.uid), {
      uid: peer.uid,
      chatId: id,
      role: 'admin',
      displayName: peer.displayName,
      avatarColor: peer.avatarColor,
      wrappedKey: '',
      wrappedKeyIv: '',
      keyDistributorUid: me.uid,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${id}`);
  }
}

export async function createGroupChat(
  me: UserProfile,
  title: string,
  description: string,
  avatarColor: string,
  selectedPeers: UserProfile[],
  disappearingHours = 0
): Promise<string> {
  const keys = loadStoredIdentityKeys(me.uid);
  if (!keys) throw new Error('Encryption keys not initialized.');
  const id = randomId('grp');
  const members = [me, ...selectedPeers.filter((p) => p.uid !== me.uid)].slice(0, 20);
  const memberUids = members.map((m) => m.uid);
  const groupKey = await generateGroupAesKey();
  const nowMs = Date.now();
  const safeDisappearing = [0, 24, 168, 2160].includes(disappearingHours) ? disappearingHours : 0;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'chats', id), {
      id,
      type: 'group',
      title: title.trim().slice(0, 80),
      description: description.trim().slice(0, 240),
      avatarColor,
      createdBy: me.uid,
      memberUids,
      adminUids: [me.uid],
      adminsOnlyMessaging: false,
      disappearingHours: safeDisappearing,
      lastMessagePreview: 'Encrypted group created',
      lastMessageSenderUid: me.uid,
      lastMessageType: 'system',
      lastMessageAtMs: nowMs,
      e2eeVersion: 'ecdh-p256-aes256gcm-v1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const m of members) {
      const wrapped = await wrapGroupKeyForMember(groupKey, keys.privateKeyJwk, m.publicKeyJwk);
      batch.set(doc(db, 'chats', id, 'members', m.uid), {
        uid: m.uid,
        chatId: id,
        role: m.uid === me.uid ? 'admin' : 'member',
        displayName: m.displayName.slice(0, 60),
        avatarColor: m.avatarColor,
        wrappedKey: wrapped.wrappedKey,
        wrappedKeyIv: wrapped.wrappedKeyIv,
        keyDistributorUid: me.uid,
        joinedAt: serverTimestamp(),
      });
    }

    const msgId = randomId('msg');
    const enc = await encryptJson(groupKey, {
      systemText: `${me.displayName} created the encrypted group "${title.trim()}".`,
    } satisfies DecryptedPayload);
    batch.set(doc(db, 'chats', id, 'messages', msgId), {
      id: msgId,
      chatId: id,
      senderUid: me.uid,
      senderName: me.displayName,
      type: 'system',
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      mediaId: '',
      mediaSize: 0,
      mediaMime: '',
      durationSec: 0,
      replyToId: '',
      replyToSender: '',
      replyToType: '',
      forwarded: false,
      edited: false,
      deletedForEveryone: false,
      starredBy: [],
      readBy: [me.uid],
      reactions: {},
      pollOptionCount: 0,
      pollMulti: false,
      pollVotes: {},
      expiresAtMs: 0,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    chatKeyCache.set(id, groupKey);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${id}`);
  }
}

export async function resolveChatAesKey(
  chat: Chat,
  myUid: string,
  usersByUid: Map<string, UserProfile>,
  members: ChatMember[]
): Promise<CryptoKey | null> {
  const cached = chatKeyCache.get(chat.id);
  if (cached) return cached;

  const keys = loadStoredIdentityKeys(myUid);
  if (!keys) return null;

  try {
    if (chat.type === 'self') {
      const myProfile = usersByUid.get(myUid);
      if (!myProfile) return null;
      const derived = await deriveSharedAesKey(keys.privateKeyJwk, myProfile.publicKeyJwk);
      chatKeyCache.set(chat.id, derived);
      return derived;
    }
    if (chat.type === 'direct') {
      const peerUid = chat.memberUids.find((u) => u !== myUid) || myUid;
      let peerProfile = usersByUid.get(peerUid);
      if (!peerProfile) {
        const snap = await getDoc(doc(db, 'users', peerUid));
        if (snap.exists()) peerProfile = snap.data() as UserProfile;
      }
      if (!peerProfile?.publicKeyJwk?.x) return null;
      const derived = await deriveSharedAesKey(keys.privateKeyJwk, peerProfile.publicKeyJwk);
      chatKeyCache.set(chat.id, derived);
      return derived;
    }
    // Group chat: unwrap my wrapped group key
    const myMember = members.find((m) => m.uid === myUid);
    if (!myMember?.wrappedKey || !myMember?.wrappedKeyIv || !myMember?.keyDistributorUid) {
      return null;
    }
    let distributor = usersByUid.get(myMember.keyDistributorUid);
    if (!distributor) {
      const snap = await getDoc(doc(db, 'users', myMember.keyDistributorUid));
      if (snap.exists()) distributor = snap.data() as UserProfile;
    }
    if (!distributor?.publicKeyJwk?.x) return null;
    const unwrapped = await unwrapGroupKey(
      myMember.wrappedKey,
      myMember.wrappedKeyIv,
      keys.privateKeyJwk,
      distributor.publicKeyJwk
    );
    chatKeyCache.set(chat.id, unwrapped);
    return unwrapped;
  } catch (err) {
    console.warn('Could not derive chat key:', err);
    return null;
  }
}

export async function decryptMessageDoc(
  msg: MessageDoc,
  aesKey: CryptoKey | null
): Promise<DecryptedMessage> {
  if (msg.deletedForEveryone) {
    return { ...msg, payload: { text: 'This message was deleted' } };
  }
  if (!aesKey || !msg.ciphertext || !msg.iv) {
    return { ...msg, payload: null, decryptFailed: true };
  }
  const cacheKey = `${msg.id}:${msg.iv}:${msg.ciphertext.slice(0, 24)}:${msg.ciphertext.length}`;
  const cached = decryptedPayloadCache.get(cacheKey);
  if (cached) {
    return { ...msg, payload: cached };
  }
  try {
    const payload = await decryptJson<DecryptedPayload>(aesKey, msg.ciphertext, msg.iv);
    if (decryptedPayloadCache.size > 600) {
      const firstKey = decryptedPayloadCache.keys().next().value;
      if (firstKey) decryptedPayloadCache.delete(firstKey);
    }
    decryptedPayloadCache.set(cacheKey, payload);
    return { ...msg, payload };
  } catch {
    return { ...msg, payload: null, decryptFailed: true };
  }
}

export async function loadDecryptedMediaUrl(
  chatId: string,
  mediaId: string,
  aesKey: CryptoKey | null
): Promise<string | null> {
  if (!mediaId || !aesKey) return null;
  const cacheKey = `${chatId}:${mediaId}`;
  const cached = mediaCache.get(cacheKey);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'chats', chatId, 'media', mediaId));
    if (!snap.exists()) return null;
    const data = snap.data() as { mimeType: string; ciphertext: string; iv: string };
    const plainB64 = await decryptBinary(aesKey, data.ciphertext, data.iv);
    const dataUrl = `data:${data.mimeType};base64,${plainB64}`;
    mediaCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (error) {
    console.warn('Failed to decrypt media:', error);
    return null;
  }
}

function previewLabelForType(type: MessageType): string {
  switch (type) {
    case 'voice':
      return 'Voice note';
    case 'image':
      return 'Photo';
    case 'file':
      return 'Document';
    case 'location':
      return 'Location pin';
    case 'contact':
      return 'Contact card';
    case 'poll':
      return 'Poll';
    case 'system':
      return 'Encrypted update';
    default:
      return 'Encrypted message';
  }
}

export async function sendEncryptedMessage(params: {
  chat: Chat;
  sender: UserProfile;
  aesKey: CryptoKey;
  type: MessageType;
  payload: DecryptedPayload;
  mediaBase64?: string;
  mediaMime?: string;
  durationSec?: number;
  replyTo?: DecryptedMessage | null;
  forwarded?: boolean;
  pollOptionCount?: number;
  pollMulti?: boolean;
}): Promise<string> {
  const {
    chat,
    sender,
    aesKey,
    type,
    payload,
    mediaBase64,
    mediaMime = '',
    durationSec = 0,
    replyTo,
    forwarded = false,
    pollOptionCount = 0,
    pollMulti = false,
  } = params;

  const msgId = randomId('msg');
  const nowMs = Date.now();
  let mediaId = '';
  let mediaSize = 0;

  try {
    const batch = writeBatch(db);
    if (mediaBase64 && mediaBase64.length > 0) {
      mediaId = randomId('med');
      const encMedia = await encryptBinary(aesKey, mediaBase64);
      if (encMedia.ciphertext.length > 640000) {
        throw new Error('Encrypted media exceeds size limit. Please choose a smaller file or shorter recording.');
      }
      mediaSize = encMedia.ciphertext.length;
      batch.set(doc(db, 'chats', chat.id, 'media', mediaId), {
        id: mediaId,
        chatId: chat.id,
        senderUid: sender.uid,
        mimeType: (mediaMime || 'application/octet-stream').slice(0, 120),
        ciphertext: encMedia.ciphertext,
        iv: encMedia.iv,
        createdAt: serverTimestamp(),
      });
    }

    const enrichedPayload: DecryptedPayload = {
      ...payload,
      replySnippet: replyTo
        ? (
            replyTo.payload?.text ||
            replyTo.payload?.caption ||
            replyTo.payload?.pollQuestion ||
            replyTo.payload?.fileName ||
            previewLabelForType(replyTo.type)
          ).slice(0, 100)
        : undefined,
    };

    const enc = await encryptJson(aesKey, enrichedPayload);
    const expiresAtMs =
      chat.disappearingHours > 0 ? nowMs + chat.disappearingHours * 3600 * 1000 : 0;

    batch.set(doc(db, 'chats', chat.id, 'messages', msgId), {
      id: msgId,
      chatId: chat.id,
      senderUid: sender.uid,
      senderName: sender.displayName.slice(0, 60),
      type,
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      mediaId,
      mediaSize,
      mediaMime: mediaMime.slice(0, 120),
      durationSec: Math.min(600, Math.max(0, Math.round(durationSec))),
      replyToId: replyTo ? replyTo.id : '',
      replyToSender: replyTo ? replyTo.senderName.slice(0, 60) : '',
      replyToType: replyTo ? replyTo.type : '',
      forwarded,
      edited: false,
      deletedForEveryone: false,
      starredBy: [],
      readBy: [sender.uid],
      reactions: {},
      pollOptionCount: Math.min(6, Math.max(0, pollOptionCount)),
      pollMulti,
      pollVotes: {},
      expiresAtMs,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Zero plaintext in chat summary preview!
    batch.update(doc(db, 'chats', chat.id), {
      lastMessagePreview: previewLabelForType(type),
      lastMessageSenderUid: sender.uid,
      lastMessageType: type,
      lastMessageAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chat.id}/messages/${msgId}`);
  }
}

export async function editEncryptedMessage(
  chatId: string,
  msg: DecryptedMessage,
  aesKey: CryptoKey,
  newText: string
): Promise<void> {
  const updatedPayload: DecryptedPayload = {
    ...(msg.payload || {}),
    text: newText,
  };
  const enc = await encryptJson(aesKey, updatedPayload);
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', msg.id), {
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${msg.id}`);
  }
}

export async function deleteMessageForEveryone(
  chatId: string,
  msgId: string,
  aesKey: CryptoKey
): Promise<void> {
  const enc = await encryptJson(aesKey, { text: '' });
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', msgId), {
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      deletedForEveryone: true,
      mediaId: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${msgId}`);
  }
}

export async function toggleReaction(
  chatId: string,
  msg: MessageDoc,
  uid: string,
  emoji: string
): Promise<void> {
  const next = { ...(msg.reactions || {}) };
  if (next[uid] === emoji) {
    delete next[uid];
  } else {
    next[uid] = emoji;
  }
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', msg.id), {
      reactions: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${msg.id}`);
  }
}

export async function toggleStarMessage(
  chatId: string,
  msg: MessageDoc,
  uid: string
): Promise<void> {
  const current = msg.starredBy || [];
  const next = current.includes(uid) ? current.filter((u) => u !== uid) : [...current, uid].slice(0, 20);
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', msg.id), {
      starredBy: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${msg.id}`);
  }
}

export async function markMessagesRead(
  chatId: string,
  messages: MessageDoc[],
  uid: string
): Promise<void> {
  const unread = messages.filter((m) => m.senderUid !== uid && !(m.readBy || []).includes(uid)).slice(0, 15);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const m of unread) {
      batch.update(doc(db, 'chats', chatId, 'messages', m.id), {
        readBy: [...(m.readBy || []), uid].slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Non-blocking read receipt
  }
}

export async function voteInPoll(
  chatId: string,
  msg: MessageDoc,
  uid: string,
  optionIdx: number
): Promise<void> {
  const votes = { ...(msg.pollVotes || {}) };
  const mine = [...(votes[uid] || [])];
  if (msg.pollMulti) {
    const pos = mine.indexOf(optionIdx);
    if (pos >= 0) mine.splice(pos, 1);
    else mine.push(optionIdx);
    votes[uid] = mine;
  } else {
    votes[uid] = mine[0] === optionIdx ? [] : [optionIdx];
  }
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', msg.id), {
      pollVotes: votes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${msg.id}`);
  }
}

export async function setTyping(
  chatId: string,
  user: UserProfile,
  isTyping: boolean
): Promise<void> {
  const key = `${chatId}:${user.uid}`;
  const now = Date.now();
  if (isTyping && now - (lastTypingWriteMs.get(key) || 0) < 2200) {
    return;
  }
  if (isTyping) lastTypingWriteMs.set(key, now);
  else lastTypingWriteMs.delete(key);
  try {
    await setDoc(doc(db, 'chats', chatId, 'typing', user.uid), {
      uid: user.uid,
      displayName: user.displayName.slice(0, 60),
      isTyping,
      updatedAtMs: now,
    });
  } catch {
    // Ignore transient typing state errors
  }
}

export async function updateGroupSettings(
  chatId: string,
  patch: Partial<Pick<Chat, 'title' | 'description' | 'avatarColor' | 'adminsOnlyMessaging' | 'disappearingHours' | 'memberUids' | 'adminUids'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function addMemberToGroup(
  chat: Chat,
  me: UserProfile,
  peer: UserProfile,
  aesKey: CryptoKey
): Promise<void> {
  if (chat.memberUids.includes(peer.uid) || chat.memberUids.length >= 20) return;
  const keys = loadStoredIdentityKeys(me.uid);
  if (!keys) throw new Error('Keys unavailable.');
  const wrapped = await wrapGroupKeyForMember(aesKey, keys.privateKeyJwk, peer.publicKeyJwk);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chats', chat.id), {
      memberUids: [...chat.memberUids, peer.uid],
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'chats', chat.id, 'members', peer.uid), {
      uid: peer.uid,
      chatId: chat.id,
      role: 'member',
      displayName: peer.displayName.slice(0, 60),
      avatarColor: peer.avatarColor,
      wrappedKey: wrapped.wrappedKey,
      wrappedKeyIv: wrapped.wrappedKeyIv,
      keyDistributorUid: me.uid,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chat.id}/members/${peer.uid}`);
  }
}

export async function toggleMemberAdmin(
  chat: Chat,
  targetUid: string,
  makeAdmin: boolean
): Promise<void> {
  const nextAdmins = makeAdmin
    ? Array.from(new Set([...chat.adminUids, targetUid]))
    : chat.adminUids.filter((u) => u !== targetUid);
  if (nextAdmins.length === 0) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chats', chat.id), {
      adminUids: nextAdmins,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'chats', chat.id, 'members', targetUid), {
      role: makeAdmin ? 'admin' : 'member',
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function removeMemberFromGroup(chat: Chat, targetUid: string): Promise<void> {
  const nextMembers = chat.memberUids.filter((u) => u !== targetUid);
  const nextAdmins = chat.adminUids.filter((u) => u !== targetUid);
  if (nextMembers.length === 0) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chats', chat.id), {
      memberUids: nextMembers,
      adminUids: nextAdmins.length > 0 ? nextAdmins : [nextMembers[0]],
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'chats', chat.id, 'members', targetUid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chat.id}/members/${targetUid}`);
  }
}

export async function leaveGroupChat(chat: Chat, myUid: string): Promise<void> {
  const nextMembers = chat.memberUids.filter((u) => u !== myUid);
  const nextAdmins = chat.adminUids.filter((u) => u !== myUid);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chats', chat.id), {
      memberUids: nextMembers,
      adminUids: nextAdmins,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'chats', chat.id, 'members', myUid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function deleteChat(chatId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}`);
  }
}

// ─── Status / Story Updates ─────────────────────────────────────────────
export async function postStatusUpdate(params: {
  author: UserProfile;
  type: 'text' | 'image';
  text?: string;
  bgGradient?: StatusGradient;
  fontStyle?: StatusFont;
  imageDataUrl?: string;
  caption?: string;
  privacy: 'all' | 'only_me';
}): Promise<void> {
  const id = randomId('st');
  const nowMs = Date.now();
  try {
    await setDoc(doc(db, 'statuses', id), {
      id,
      authorUid: params.author.uid,
      authorName: params.author.displayName.slice(0, 60),
      authorAvatarColor: params.author.avatarColor,
      type: params.type,
      text: (params.text || '').slice(0, 320),
      bgGradient: params.bgGradient || 'teal',
      fontStyle: params.fontStyle || 'display',
      imageDataUrl: (params.imageDataUrl || '').slice(0, 450000),
      caption: (params.caption || '').slice(0, 180),
      privacy: params.privacy,
      viewedBy: [params.author.uid],
      expiresAtMs: nowMs + 24 * 3600 * 1000,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `statuses/${id}`);
  }
}

export async function markStatusViewed(statusId: string, currentViewed: string[], uid: string): Promise<void> {
  if (currentViewed.includes(uid)) return;
  try {
    await updateDoc(doc(db, 'statuses', statusId), {
      viewedBy: [...currentViewed, uid].slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking view receipt
  }
}

export async function deleteStatusUpdate(statusId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'statuses', statusId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `statuses/${statusId}`);
  }
}

export async function loadMediaMessagesForChat(
  chatId: string
): Promise<MessageDoc[]> {
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      where('chatId', '==', chatId),
      orderBy('createdAtMs', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MessageDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `chats/${chatId}/messages`);
  }
}
