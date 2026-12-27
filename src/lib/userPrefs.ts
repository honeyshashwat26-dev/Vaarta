import type { DecryptedMessage, QuickReplyTemplate, UserClientPrefs } from '../types/chat';

export const DEFAULT_QUICK_REPLIES: QuickReplyTemplate[] = [
  { shortcut: '/brb', text: 'Be right back in a few minutes!' },
  { shortcut: '/thanks', text: 'Thanks a lot, appreciate it!' },
  { shortcut: '/call', text: 'Free for a quick voice call?' },
  { shortcut: '/busy', text: 'In a meeting right now — will reply soon.' },
];

export const BUILTIN_STICKERS: { emoji: string; label: string; bg: string }[] = [
  { emoji: '🔥', label: 'On Fire', bg: 'from-orange-500 to-rose-600' },
  { emoji: '🎉', label: 'Congrats', bg: 'from-amber-400 to-pink-500' },
  { emoji: '🙏', label: 'Namaste', bg: 'from-teal-600 to-emerald-700' },
  { emoji: '❤️', label: 'Love it', bg: 'from-rose-500 to-red-600' },
  { emoji: '😂', label: 'LOL', bg: 'from-yellow-400 to-amber-500' },
  { emoji: '🚀', label: 'Let’s Go', bg: 'from-indigo-600 to-sky-600' },
  { emoji: '☕', label: 'Chai Break', bg: 'from-amber-700 to-stone-700' },
  { emoji: '💯', label: '100%', bg: 'from-teal-700 to-slate-800' },
  { emoji: '😎', label: 'Chill', bg: 'from-sky-600 to-indigo-700' },
  { emoji: '🤝', label: 'Deal', bg: 'from-emerald-600 to-teal-700' },
  { emoji: '😴', label: 'Sleepy', bg: 'from-slate-700 to-indigo-900' },
  { emoji: '✨', label: 'Magic', bg: 'from-violet-600 to-fuchsia-600' },
];

export const DEFAULT_USER_CLIENT_PREFS: UserClientPrefs = {
  appLockPin: '',
  autoLockMinutes: 5,
  lockedChatIds: [],
  blockedUids: [],
  mutedStatusUids: [],
  chatFolders: [],
  chatWallpapers: {},
  quickReplies: DEFAULT_QUICK_REPLIES,
  fontSize: 'md',
  density: 'comfortable',
  highContrast: false,
  reducedMotion: false,
  quietHoursEnabled: false,
  quietStart: '23:00',
  quietEnd: '07:00',
  desktopNotifications: false,
  customNotifyTone: 'default',
  statusMood: '',
  statusMoodExpiresAtMs: 0,
  privacyLastSeen: 'everyone',
  privacyPhoto: 'everyone',
  privacyAbout: 'everyone',
  pinnedMessageByChat: {},
  draftsByChat: {},
  scheduledMessages: [],
  reminders: [],
  statusArchive: [],
  viewedOnceIds: [],
  eventRsvps: {},
  checklistState: {},
};

function storageKey(uid: string): string {
  return `vaarta_client_prefs_${uid}`;
}

export function loadUserClientPrefs(uid: string): UserClientPrefs {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return DEFAULT_USER_CLIENT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserClientPrefs>;
    return {
      ...DEFAULT_USER_CLIENT_PREFS,
      ...parsed,
      quickReplies: parsed.quickReplies?.length ? parsed.quickReplies : DEFAULT_QUICK_REPLIES,
    };
  } catch {
    return DEFAULT_USER_CLIENT_PREFS;
  }
}

export function saveUserClientPrefs(uid: string, prefs: UserClientPrefs): void {
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function isQuietHoursNow(prefs: UserClientPrefs): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const now = new Date();
  const curr = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = (prefs.quietStart || '23:00').split(':').map(Number);
  const [eh, em] = (prefs.quietEnd || '07:00').split(':').map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start <= end) return curr >= start && curr < end;
  return curr >= start || curr < end;
}

export function shouldPlayNotificationSound(prefs: UserClientPrefs): boolean {
  if (prefs.customNotifyTone === 'mute') return false;
  return !isQuietHoursNow(prefs);
}

export function sendDesktopNotification(title: string, body: string): void {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;
  try {
    new Notification(title, { body: body.slice(0, 140) });
  } catch {
    // Ignore unsupported environments
  }
}

export function exportChatAsText(title: string, messages: DecryptedMessage[]): void {
  const lines = messages.map((m) => {
    const time = new Date(m.createdAtMs).toLocaleString();
    const content = m.deletedForEveryone
      ? '[Deleted]'
      : m.payload?.text ||
        m.payload?.caption ||
        m.payload?.pollQuestion ||
        m.payload?.event?.title ||
        m.payload?.checklist?.title ||
        m.payload?.fileName ||
        `[${m.type}]`;
    return `[${time}] ${m.senderName}: ${content}`;
  });
  const blob = new Blob([`Vaarta Encrypted Chat Export — ${title}\n\n${lines.join('\n')}`], {
    type: 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vaarta-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportChatAsJson(title: string, messages: DecryptedMessage[]): void {
  const safe = messages.map((m) => ({
    id: m.id,
    senderName: m.senderName,
    type: m.type,
    timestamp: new Date(m.createdAtMs).toISOString(),
    payload: m.payload,
  }));
  const blob = new Blob([JSON.stringify({ chat: title, exportedAt: new Date().toISOString(), messages: safe }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vaarta-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
