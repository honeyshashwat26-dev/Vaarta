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

export type NoteCategory = 'general' | 'link' | 'idea' | 'shopping' | 'important';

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
  pollAnonymous?: boolean;
  pollCorrectIndex?: number;
  replySnippet?: string;
  systemText?: string;
  silent?: boolean;
  viewOnce?: boolean;
  noteCategory?: NoteCategory;
  sticker?: { emoji: string; label: string; bg: string };
  event?: { title: string; dateTime: string; place?: string };
  checklist?: { title: string; items: string[] };
  splitBill?: { title: string; total: number; currency: string; participants: string[] };
  moodTag?: string;
}

export interface DecryptedMessage extends MessageDoc {
  payload: DecryptedPayload | null;
  decryptFailed?: boolean;
}

export interface ScheduledMessageItem {
  id: string;
  chatId: string;
  text: string;
  sendAtMs: number;
  silent?: boolean;
}

export interface ReminderItem {
  id: string;
  text: string;
  dueAtMs: number;
  done: boolean;
  chatId?: string;
}

export interface ChatFolder {
  id: string;
  label: string;
  chatIds: string[];
}

export interface QuickReplyTemplate {
  shortcut: string;
  text: string;
}

export interface ArchivedStatusItem {
  id: string;
  text: string;
  caption: string;
  bgGradient: string;
  createdAtMs: number;
}

export interface PinnedMessageMeta {
  id: string;
  snippet: string;
  senderName: string;
}

export interface UserClientPrefs {
  appLockPin: string;
  autoLockMinutes: number;
  lockedChatIds: string[];
  blockedUids: string[];
  mutedStatusUids: string[];
  chatFolders: ChatFolder[];
  chatWallpapers: Record<string, WallpaperOption>;
  quickReplies: QuickReplyTemplate[];
  fontSize: 'sm' | 'md' | 'lg';
  density: 'compact' | 'comfortable';
  highContrast: boolean;
  reducedMotion: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  desktopNotifications: boolean;
  customNotifyTone: 'default' | 'soft' | 'chime' | 'mute';
  statusMood: string;
  statusMoodExpiresAtMs: number;
  privacyLastSeen: 'everyone' | 'contacts' | 'nobody';
  privacyPhoto: 'everyone' | 'contacts' | 'nobody';
  privacyAbout: 'everyone' | 'contacts' | 'nobody';
  pinnedMessageByChat: Record<string, PinnedMessageMeta>;
  draftsByChat: Record<string, string>;
  scheduledMessages: ScheduledMessageItem[];
  reminders: ReminderItem[];
  statusArchive: ArchivedStatusItem[];
  viewedOnceIds: string[];
  eventRsvps: Record<string, Record<string, 'going' | 'maybe' | 'no'>>;
  checklistState: Record<string, Record<number, boolean>>;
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

export type NavTab = 'chats' | 'contacts' | 'status' | 'calls' | 'settings' | 'admin';
export type ChatFilter = 'all' | 'unread' | 'groups' | 'starred' | 'archived';

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

export interface AdminRecord {
  uid: string;
  displayName: string;
  role: AdminRole;
  assignedBy: string;
  createdAt: unknown;
}

export interface SuspensionRecord {
  uid: string;
  displayName: string;
  reason: string;
  active: boolean;
  expiresAtMs: number;
  suspendedBy: string;
  createdAt: unknown;
}

export interface VerifiedUser {
  uid: string;
  displayName: string;
  verified: boolean;
  verifiedBy: string;
  createdAt: unknown;
}

export interface ShadowLimitRecord {
  uid: string;
  displayName: string;
  reason: string;
  active: boolean;
  limitedBy: string;
  createdAt: unknown;
}

export interface BanAppeal {
  id: string;
  userUid: string;
  userName: string;
  reason: string;
  status: 'open' | 'approved' | 'denied';
  resolutionNote: string;
  createdAtMs: number;
  createdAt: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'security';
  active: boolean;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
  createdAt: unknown;
}

export type BadgeColor = 'teal' | 'indigo' | 'amber' | 'rose' | 'emerald' | 'slate';

export interface UserBadge {
  uid: string;
  label: string;
  color: BadgeColor;
  assignedBy: string;
  createdAt: unknown;
}

export interface ConfigHistoryEntry {
  id: string;
  actorUid: string;
  actorName: string;
  summary: string;
  snapshot: Omit<PlatformConfig, 'updatedBy' | 'updatedAt'>;
  createdAtMs: number;
  createdAt: unknown;
}

export type EventTheme = 'none' | 'diwali' | 'new_year' | 'launch';
export type SystemStatusLevel = 'operational' | 'degraded_calls' | 'upgrade';

export interface PlatformConfig {
  maintenanceMode: boolean;
  allowStatusPosting: boolean;
  allowGroupCreation: boolean;
  allowCalls: boolean;
  panicLockdown: boolean;
  maxGroupMembers: number;
  signupMode: 'open' | 'invite_only';
  allowlistEmails: string[];
  blocklistEmails: string[];
  maxMediaSizeKb: number;
  maxVoiceDurationSec: number;
  defaultDisappearingHours: number;
  reservedHandles: string[];
  // Cool admin rights
  betaUids: string[];
  betaOnlyPolls: boolean;
  betaOnlyCamera: boolean;
  betaOnlyLocation: boolean;
  eventTheme: EventTheme;
  eventBannerText: string;
  featuredStatusId: string;
  autoModEnabled: boolean;
  autoModReportThreshold: number;
  leaderboardEnabled: boolean;
  welcomeTitle: string;
  welcomeMessage: string;
  systemStatus: SystemStatusLevel;
  systemStatusNote: string;
  changelogText: string;
  updatedBy: string;
  updatedAt: unknown;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  maintenanceMode: false,
  allowStatusPosting: true,
  allowGroupCreation: true,
  allowCalls: true,
  panicLockdown: false,
  maxGroupMembers: 20,
  signupMode: 'open',
  allowlistEmails: [],
  blocklistEmails: [],
  maxMediaSizeKb: 400,
  maxVoiceDurationSec: 45,
  defaultDisappearingHours: 0,
  reservedHandles: [
    'admin',
    'administrator',
    'support',
    'vaarta',
    'superadmin',
    'official',
    'mod',
    'moderator',
    'system',
    'security',
    'root',
    'help',
    'staff',
    'team',
    'founder',
    'shaswat',
    'centralhead',
  ],
  betaUids: [],
  betaOnlyPolls: false,
  betaOnlyCamera: false,
  betaOnlyLocation: false,
  eventTheme: 'none',
  eventBannerText: '',
  featuredStatusId: '',
  autoModEnabled: true,
  autoModReportThreshold: 3,
  leaderboardEnabled: true,
  welcomeTitle: 'Welcome to Vaarta',
  welcomeMessage: 'Send end-to-end encrypted messages, voice notes, photos, polls, and calls safely with friends and teams.',
  systemStatus: 'operational',
  systemStatusNote: 'All messaging, status, and calling services are running normally.',
  changelogText: 'Central Head Admin Console, Beta Lab, Event Drops, Spotlight Stories, and Config Time Machine are now live.',
  updatedBy: '',
  updatedAt: null,
};

export type UserTier = 'free' | 'pro' | 'vip' | 'team';
export type TrustTier = 'new' | 'trusted' | 'flagged';

export interface AdminPermissions {
  canSuspend: boolean;
  canEditConfig: boolean;
  canManageBadges: boolean;
  canClearReports: boolean;
  readOnlyAuditor: boolean;
}

export interface FeatureKillSwitches {
  stickers: boolean;
  doodles: boolean;
  viewOnce: boolean;
  location: boolean;
  polls: boolean;
  voice: boolean;
  files: boolean;
  qrInvites: boolean;
  screenShare: boolean;
  events: boolean;
}

export interface InviteCodeItem {
  code: string;
  maxUses: number;
  uses: number;
  expiresAtMs: number;
  createdBy: string;
  createdAtMs: number;
}

export interface OfficialNoticeItem {
  id: string;
  targetUid: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'strike';
  createdAtMs: number;
}

export interface IncidentItem {
  id: string;
  title: string;
  status: 'investigating' | 'identified' | 'resolved';
  note: string;
  updatedAtMs: number;
}

export interface AutomationRule {
  id: string;
  label: string;
  trigger: 'reports_3_hr' | 'trusted_domain' | 'status_burst_10';
  action: 'shadow_limit' | 'auto_verify_pro' | 'cooldown_2h';
  enabled: boolean;
}

export interface BroadcastChannelItem {
  id: string;
  title: string;
  description: string;
  posts: { id: string; text: string; createdAtMs: number }[];
}

export interface WorkspaceTenant {
  id: string;
  name: string;
  mode: 'public' | 'college' | 'company';
  accentColor: string;
}

export interface CommunityPollState {
  id: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  active: boolean;
  createdAtMs: number;
}

export interface SuperAdminControl {
  // 1. Command & Security Authority
  permissionsByUid: Record<string, AdminPermissions>;
  forceSignOutByUid: Record<string, number>;
  requireTwoStepPin: boolean;
  centralHeadPinHash: string;
  allowedDomains: string[];
  blockedDomains: string[];
  autoVerifyDomains: string[];
  disposableDomains: string[];
  impersonationGuard: boolean;
  scheduledWindow: {
    enabled: boolean;
    mode: 'maintenance' | 'event' | 'invite_only';
    startMs: number;
    endMs: number;
    bannerText: string;
  };
  // 2. Kill-Switches & Blast-Radius
  killSwitches: FeatureKillSwitches;
  globalReadOnly: boolean;
  configFrozen: boolean;
  adminPanelLocked: boolean;
  deadManBackupEmail: string;
  deadManDays: number;
  lastHeadActiveMs: number;
  geoWindowEnabled: boolean;
  allowedUtcStartHour: number;
  allowedUtcEndHour: number;
  // 3. Anti-Raid & Automation
  antiRaidEnabled: boolean;
  antiRaidSignupLimit: number;
  antiRaidWindowMin: number;
  automationRules: AutomationRule[];
  rateLimits: {
    newMsgPerMin: number;
    stdMsgPerMin: number;
    vipMsgPerMin: number;
    newGroupsPerHr: number;
    stdStatusPerDay: number;
  };
  escalatingAutoSentence: boolean;
  // 4. Moderation, Strikes & Iron-Fist Enforcement
  strikesByUid: Record<string, number>;
  lastOffenseMsByUid: Record<string, number>;
  trustOverrideByUid: Record<string, TrustTier>;
  slowModeSecByUid: Record<string, number>;
  textOnlyUids: string[];
  detentionByUid: Record<string, { message: string; seconds: number; requiredPhrase: string }>;
  probationTagByUid: Record<string, string>;
  profileLockedUids: string[];
  quarantinedUids: string[];
  mediaBlackoutUids: string[];
  statusFrozenUntilByUid: Record<string, number>;
  appealBlacklistedUids: string[];
  frozenGroupIds: string[];
  reportMetaById: Record<string, { assigneeUid: string; note: string; assignedAtMs: number }>;
  // 5. Growth, Plans, Branding & Community
  tierByUid: Record<string, UserTier>;
  tierQuotas: {
    freeMaxKb: number;
    proMaxKb: number;
    vipMaxKb: number;
    freeMaxGroup: number;
    proMaxGroup: number;
    vipMaxGroup: number;
  };
  boostPassByUid: Record<string, { label: string; expiresAtMs: number }>;
  inviteCodes: InviteCodeItem[];
  officialNotices: OfficialNoticeItem[];
  accentColor: string;
  announcementBarColor: string;
  communityPoll: CommunityPollState | null;
  broadcastChannels: BroadcastChannelItem[];
  // 6. Operations, Experiments, Audit & Workspaces
  abRollouts: { stickersPct: number; doodlesPct: number; pollsPct: number; newUiPct: number };
  minAppVersion: string;
  forceUpdateMsg: string;
  incidents: IncidentItem[];
  workspaces: WorkspaceTenant[];
  activeWorkspaceId: string;
  vetoHistory: { id: string; targetAction: string; actorName: string; revertedAtMs: number }[];
  auditSealHash: string;
}

export const DEFAULT_SUPER_ADMIN_CONTROL: SuperAdminControl = {
  permissionsByUid: {},
  forceSignOutByUid: {},
  requireTwoStepPin: false,
  centralHeadPinHash: '',
  allowedDomains: [],
  blockedDomains: [],
  autoVerifyDomains: [],
  disposableDomains: ['tempmail.com', 'mailinator.com', '10minutemail.com', 'guerrillamail.com'],
  impersonationGuard: true,
  scheduledWindow: { enabled: false, mode: 'maintenance', startMs: 0, endMs: 0, bannerText: '' },
  killSwitches: {
    stickers: true,
    doodles: true,
    viewOnce: true,
    location: true,
    polls: true,
    voice: true,
    files: true,
    qrInvites: true,
    screenShare: true,
    events: true,
  },
  globalReadOnly: false,
  configFrozen: false,
  adminPanelLocked: false,
  deadManBackupEmail: '',
  deadManDays: 90,
  lastHeadActiveMs: 0,
  geoWindowEnabled: false,
  allowedUtcStartHour: 0,
  allowedUtcEndHour: 24,
  antiRaidEnabled: true,
  antiRaidSignupLimit: 20,
  antiRaidWindowMin: 5,
  automationRules: [
    { id: 'r1', label: '3+ reports in 1h → Auto shadow-limit', trigger: 'reports_3_hr', action: 'shadow_limit', enabled: true },
    { id: 'r2', label: 'Trusted domain → Auto-verify + Pro', trigger: 'trusted_domain', action: 'auto_verify_pro', enabled: false },
    { id: 'r3', label: '10+ statuses/day → 2h cooldown', trigger: 'status_burst_10', action: 'cooldown_2h', enabled: false },
  ],
  rateLimits: {
    newMsgPerMin: 20,
    stdMsgPerMin: 60,
    vipMsgPerMin: 180,
    newGroupsPerHr: 3,
    stdStatusPerDay: 15,
  },
  escalatingAutoSentence: true,
  strikesByUid: {},
  lastOffenseMsByUid: {},
  trustOverrideByUid: {},
  slowModeSecByUid: {},
  textOnlyUids: [],
  detentionByUid: {},
  probationTagByUid: {},
  profileLockedUids: [],
  quarantinedUids: [],
  mediaBlackoutUids: [],
  statusFrozenUntilByUid: {},
  appealBlacklistedUids: [],
  frozenGroupIds: [],
  reportMetaById: {},
  tierByUid: {},
  tierQuotas: {
    freeMaxKb: 400,
    proMaxKb: 400,
    vipMaxKb: 400,
    freeMaxGroup: 10,
    proMaxGroup: 15,
    vipMaxGroup: 20,
  },
  boostPassByUid: {},
  inviteCodes: [],
  officialNotices: [],
  accentColor: '#0F766E',
  announcementBarColor: '#0F766E',
  communityPoll: null,
  broadcastChannels: [
    {
      id: 'official',
      title: 'Vaarta Official',
      description: 'Official announcements and product drops from the Central Head.',
      posts: [],
    },
  ],
  abRollouts: { stickersPct: 100, doodlesPct: 100, pollsPct: 100, newUiPct: 100 },
  minAppVersion: '1.0.0',
  forceUpdateMsg: 'A critical security update is ready. Please reload Vaarta to continue.',
  incidents: [],
  workspaces: [{ id: 'public', name: 'Public Vaarta', mode: 'public', accentColor: '#0F766E' }],
  activeWorkspaceId: 'public',
  vetoHistory: [],
  auditSealHash: '',
};

export interface AbuseReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: 'user' | 'status' | 'group';
  targetId: string;
  targetLabel: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote: string;
  createdAtMs: number;
  createdAt: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetLabel: string;
  details: string;
  createdAtMs: number;
  createdAt: unknown;
}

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
