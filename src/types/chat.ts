import type { PublicKeyJwk } from '../lib/crypto';

export type MessageType =
  | 'text'
  | 'voice'
  | 'image'
  | 'file'
  | 'location'
  | 'contact'
  | 'poll'
  | 'system';

export type ChatType = 'self' | 'direct' | 'group';
export type WallpaperOption = 'pattern' | 'clean' | 'sage' | 'dusk';
export type ThemeOption = 'light' | 'dark' | 'system';
export type StatusGradient = 'teal' | 'slate' | 'indigo' | 'amber' | 'rose' | 'emerald';
export type StatusFont = 'sans' | 'display' | 'mono';

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  about: string;
  photoUrl: string;
  avatarColor: string;
  publicKeyJwk: PublicKeyJwk;
  keyFingerprint: string;
  isOnline: boolean;
  lastSeen: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  enterToSend: boolean;
  readReceipts: boolean;
  defaultDisappearingHours: number;
  theme: ThemeOption;
  wallpaper: WallpaperOption;
  updatedAt: unknown;
}

export interface UserChatPref {
  uid: string;
  chatId: string;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  markedUnread: boolean;
  lastReadAtMs: number;
  updatedAt: unknown;
}

export interface Chat {
  id: string;
  type: ChatType;
  title: string;
  description: string;
  avatarColor: string;
  createdBy: string;
  memberUids: string[];
  adminUids: string[];
  adminsOnlyMessaging: boolean;
  disappearingHours: number;
  lastMessagePreview: string;
  lastMessageSenderUid: string;
  lastMessageType: MessageType;
  lastMessageAtMs: number;
  e2eeVersion: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ChatMember {
  uid: string;
  chatId: string;
  role: 'admin' | 'member';
  displayName: string;
  avatarColor: string;
  wrappedKey: string;
  wrappedKeyIv: string;
  keyDistributorUid: string;
  joinedAt: unknown;
}

export interface MessageDoc {
  id: string;
  chatId: string;
  senderUid: string;
  senderName: string;
  type: MessageType;
  ciphertext: string;
  iv: string;
  mediaId: string;
  mediaSize: number;
  mediaMime: string;
  durationSec: number;
  replyToId: string;
  replyToSender: string;
  replyToType: string;
  forwarded: boolean;
  edited: boolean;
  deletedForEveryone: boolean;
  starredBy: string[];
  readBy: string[];
  reactions: Record<string, string>;
  pollOptionCount: number;
  pollMulti: boolean;
  pollVotes: Record<string, number[]>;
  expiresAtMs: number;
  createdAtMs: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface DecryptedPayload {
  text?: string;
  caption?: string;
  fileName?: string;
  peaks?: number[];
  lat?: number;
  lng?: number;
  placeLabel?: string;
  contactName?: string;
  contactHandle?: string;
  contactUid?: string;
  pollQuestion?: string;
  pollOptions?: string[];
  replySnippet?: string;
  systemText?: string;
}

export interface DecryptedMessage extends MessageDoc {
  payload: DecryptedPayload | null;
  decryptFailed?: boolean;
}

export interface TypingState {
  uid: string;
  displayName: string;
  isTyping: boolean;
  updatedAtMs: number;
}

export interface StatusUpdate {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatarColor: string;
  type: 'text' | 'image';
  text: string;
  bgGradient: StatusGradient;
  fontStyle: StatusFont;
  imageDataUrl: string;
  caption: string;
  privacy: 'all' | 'only_me';
  viewedBy: string[];
  expiresAtMs: number;
  createdAtMs: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CallSession {
  id: string;
  chatId: string;
  callerUid: string;
  callerName: string;
  callerColor: string;
  calleeUid: string;
  calleeName: string;
  calleeColor: string;
  participantUids: string[];
  type: 'voice' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'declined' | 'missed';
  offerSdp: string;
  answerSdp: string;
  durationSec: number;
  startedAtMs: number;
  endedAtMs: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export type NavTab = 'chats' | 'status' | 'calls' | 'settings';
export type ChatFilter = 'all' | 'unread' | 'groups' | 'starred' | 'archived';

export const AVATAR_PALETTE = [
  '#0F766E',
  '#0D9488',
  '#0369A1',
  '#4338CA',
  '#6D28D9',
  '#BE185D',
  '#B45309',
  '#15803D',
  '#334155',
  '#1E293B',
];

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'];

export const QUICK_EMOJIS = [
  '😀', '😄', '😊', '😍', '🥰', '😂', '🤣', '😅',
  '😉', '😎', '🤔', '🫡', '🥳', '😭', '🙏', '🤝',
  '👍', '👎', '👏', '🙌', '🔥', '✨', '❤️', '💚',
  '💙', '💜', '💯', '🎉', '🚀', '✅', '🔒', '📍',
  '🎤', '📷', '📎', '☕', '🌟', '💡', '⚡', '🎯',
];

export const STATUS_GRADIENTS: Record<StatusGradient, { label: string; className: string }> = {
  teal: { label: 'Teal', className: 'bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900' },
  slate: { label: 'Slate', className: 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950' },
  indigo: { label: 'Indigo', className: 'bg-gradient-to-br from-indigo-700 via-blue-800 to-slate-900' },
  amber: { label: 'Amber', className: 'bg-gradient-to-br from-amber-600 via-orange-700 to-stone-900' },
  rose: { label: 'Rose', className: 'bg-gradient-to-br from-rose-700 via-pink-800 to-slate-900' },
  emerald: { label: 'Emerald', className: 'bg-gradient-to-br from-emerald-700 via-teal-800 to-slate-900' },
};
