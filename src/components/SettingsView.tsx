import { useState } from 'react';
import {
  AtSign,
  Ban,
  Bell,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Upload,
  Zap,
} from 'lucide-react';
import {
  ensureIdentityKeys,
  exportEncryptedKeyBackup,
  importEncryptedKeyBackup,
  loadStoredIdentityKeys,
  saveStoredIdentityKeys,
} from '../lib/crypto';
import {
  publishPublicKey,
  updatePrivatePreferences,
  updateUserProfile,
} from '../lib/chatService';
import {
  AVATAR_PALETTE,
  type ThemeOption,
  type UserClientPrefs,
  type UserPrivateInfo,
  type UserProfile,
  type WallpaperOption,
} from '../types/chat';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallControls';

interface SettingsViewProps {
  me: UserProfile;
  privateInfo: UserPrivateInfo;
  clientPrefs?: UserClientPrefs;
  users?: UserProfile[];
  reservedHandles?: string[];
  isAdmin?: boolean;
  profileLocked?: boolean;
  onProfileUpdated: (profile: UserProfile) => void;
  onPrefsUpdated: (prefs: UserPrivateInfo) => void;
  onUpdateClientPrefs?: (patch: Partial<UserClientPrefs>) => void;
  onOpenQuickReplies?: () => void;
  onOpenReminders?: () => void;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}

export function SettingsView({
  me,
  privateInfo,
  clientPrefs,
  users = [],
  reservedHandles = [],
  isAdmin = false,
  profileLocked = false,
  onProfileUpdated,
  onPrefsUpdated,
  onUpdateClientPrefs,
  onOpenQuickReplies,
  onOpenReminders,
  onSignOut,
  onToast,
}: SettingsViewProps) {
  const [name, setName] = useState(me.displayName);
  const [handleDraft, setHandleDraft] = useState(me.handle);
  const [about, setAbout] = useState(me.about);
  const [color, setColor] = useState(me.avatarColor);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [backupPass, setBackupPass] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [showKeyTools, setShowKeyTools] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [moodDraft, setMoodDraft] = useState(clientPrefs?.statusMood || '');
  const [moodHours, setMoodHours] = useState(4);

  // Built-in core reserved usernames combined with admin-configured list
  const allReservedHandles = new Set(
    [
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
      ...reservedHandles,
    ].map((h) => h.trim().toLowerCase().replace(/^@/, ''))
  );

  const normalizedHandle = handleDraft
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 28);

  const isHandleChanged = normalizedHandle !== me.handle.toLowerCase();
  const isHandleTooShort = normalizedHandle.length < 3;
  const isHandleReserved = allReservedHandles.has(normalizedHandle);
  const isHandleTaken = users.some(
    (u) => u.uid !== me.uid && u.handle.toLowerCase() === normalizedHandle
  );
  const handleStatus: 'current' | 'invalid' | 'reserved' | 'taken' | 'available' = !isHandleChanged
    ? 'current'
    : isHandleTooShort
      ? 'invalid'
      : isHandleReserved && !isAdmin
        ? 'reserved'
        : isHandleTaken
          ? 'taken'
          : 'available';

  const handleSaveProfile = async () => {
    if (profileLocked && !isAdmin) {
      onToast('Your profile and username are currently locked by moderation.');
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) return;
    if (!isAdmin && allReservedHandles.has(trimmed.toLowerCase())) {
      onToast(`"${trimmed}" is a reserved official name.`);
      return;
    }
    if (isHandleChanged) {
      if (isHandleTooShort) {
        onToast('Username must be at least 3 characters (letters, numbers, _).');
        return;
      }
      if (isHandleReserved && !isAdmin) {
        onToast(`@${normalizedHandle} is reserved for Vaarta official accounts.`);
        return;
      }
      if (isHandleTaken) {
        onToast(`@${normalizedHandle} is already taken. Try another!`);
        return;
      }
    }
    setSaving(true);
    try {
      const next = {
        displayName: trimmed.slice(0, 60),
        handle: isHandleChanged ? normalizedHandle : me.handle,
        about: about.trim().slice(0, 160),
        avatarColor: color,
      };
      await updateUserProfile(me.uid, next);
      onProfileUpdated({ ...me, ...next });
      setHandleDraft(next.handle);
      onToast(isHandleChanged ? `Username updated to @${next.handle}` : 'Profile saved');
    } finally {
      setSaving(false);
    }
  };

  const updatePref = async (patch: Partial<UserPrivateInfo>) => {
    const next = { ...privateInfo, ...patch };
    onPrefsUpdated(next);
    await updatePrivatePreferences(me.uid, {
      enterToSend: next.enterToSend,
      readReceipts: next.readReceipts,
      defaultDisappearingHours: next.defaultDisappearingHours,
      theme: next.theme,
      wallpaper: next.wallpaper,
    });
  };

  const handleExportBackup = async () => {
    if (backupPass.length < 6) {
      onToast('Use a passphrase of at least 6 characters.');
      return;
    }
    const keys = loadStoredIdentityKeys(me.uid);
    if (!keys) return;
    const encrypted = await exportEncryptedKeyBackup(keys, backupPass);
    const blob = new Blob([encrypted], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaarta-key-backup-${me.handle}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupPass('');
    onToast('Encrypted key backup downloaded');
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file || restorePass.length < 6) {
      onToast('Enter your backup passphrase first.');
      return;
    }
    try {
      const text = await file.text();
      const bundle = await importEncryptedKeyBackup(text, restorePass);
      saveStoredIdentityKeys(me.uid, bundle);
      await publishPublicKey(me.uid, bundle);
      onProfileUpdated({
        ...me,
        publicKeyJwk: bundle.publicKeyJwk,
        keyFingerprint: bundle.fingerprint,
      });
      setRestorePass('');
      onToast('Encryption key restored');
    } catch {
      onToast('Could not decrypt backup. Check your passphrase.');
    }
  };

  const handleRotateKeys = async () => {
    const bundle = await ensureIdentityKeys(me.uid, true);
    await publishPublicKey(me.uid, bundle);
    onProfileUpdated({
      ...me,
      publicKeyJwk: bundle.publicKeyJwk,
      keyFingerprint: bundle.fingerprint,
    });
    onToast('New ECDH P-256 identity key generated');
  };

  const copyFingerprint = () => {
    navigator.clipboard.writeText(me.keyFingerprint).catch(() => {});
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#0F191B]">
      <div className="px-5 py-4 border-b border-stone-200/75 dark:border-white/[0.07] flex items-center justify-between">
        <h2 className="font-display text-[20px] font-bold tracking-tight text-stone-900 dark:text-[#F0F5F4]">
          Settings
        </h2>
        <button
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>

      <div className="flex-1 overflow-y-auto vaarta-scroll p-5 space-y-6">
        {/* Profile */}
        <section className="space-y-4">
          <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-gradient-to-br from-stone-50 to-teal-50/40 dark:from-white/[0.04] dark:to-teal-500/[0.05] border border-stone-200/70 dark:border-white/[0.07]">
            <Avatar name={name || me.displayName} color={color} photoUrl={me.photoUrl} size="lg" />
            <div className="min-w-0">
              <p className="font-display font-bold text-base text-stone-900 dark:text-[#F0F5F4] truncate">
                {me.displayName}
              </p>
              <p className="text-xs font-mono text-teal-700 dark:text-teal-300 truncate">
                @{me.handle}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-[#869A97] truncate mt-0.5">
                {privateInfo.email}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {profileLocked && !isAdmin && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Profile &amp; username editing is locked by moderation.</span>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Display name
              </label>
              <input
                value={name}
                disabled={profileLocked && !isAdmin}
                onChange={(e) => setName(e.target.value.slice(0, 60))}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-55 transition-colors"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Custom username
                </label>
                {handleStatus === 'available' && (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 vaarta-pop">
                    <Check className="w-3 h-3" /> Available
                  </span>
                )}
                {handleStatus === 'reserved' && (
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 vaarta-pop">
                    <Lock className="w-3 h-3" /> Reserved name
                  </span>
                )}
                {handleStatus === 'taken' && (
                  <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400 vaarta-pop">
                    Already taken
                  </span>
                )}
                {handleStatus === 'invalid' && (
                  <span className="text-[11px] text-slate-400">
                    Min 3 chars (a-z, 0-9, _)
                  </span>
                )}
              </div>
              <div className="relative">
                <AtSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={normalizedHandle}
                  disabled={profileLocked && !isAdmin}
                  onChange={(e) =>
                    setHandleDraft(
                      e.target.value
                        .toLowerCase()
                        .replace(/^@/, '')
                        .replace(/[^a-z0-9_]/g, '')
                        .slice(0, 28)
                    )
                  }
                  placeholder="your_username"
                  className={`w-full pl-8 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 font-mono text-sm text-slate-900 dark:text-slate-100 disabled:opacity-55 transition-colors border ${
                    handleStatus === 'available'
                      ? 'border-emerald-500/60'
                      : handleStatus === 'reserved' || handleStatus === 'taken'
                        ? 'border-rose-400/70'
                        : 'border-transparent'
                  }`}
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {isHandleReserved && isAdmin
                  ? 'Reserved system handle — claimable by admin.'
                  : 'Used in your invite link. Official names like @admin, @vaarta, and @support are reserved.'}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                About
              </label>
              <input
                value={about}
                disabled={profileLocked && !isAdmin}
                onChange={(e) => setAbout(e.target.value.slice(0, 160))}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-55 transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Avatar color
              </label>
              <div className="flex flex-wrap gap-2">
                {AVATAR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setColor(hex)}
                    className={`w-6 h-6 rounded-full vaarta-press ${
                      color === hex ? 'ring-2 ring-teal-600 ring-offset-2 dark:ring-offset-[#111A1D] scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>
            <button
              onClick={handleSaveProfile}
              disabled={
                saving ||
                (profileLocked && !isAdmin) ||
                handleStatus === 'reserved' ||
                handleStatus === 'taken' ||
                handleStatus === 'invalid'
              }
              className="vaarta-brand-btn px-5 py-2.5 rounded-xl disabled:opacity-45 text-white text-xs font-medium vaarta-press cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </section>

        {/* Appearance */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Appearance
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {(['light', 'dark'] as ThemeOption[]).map((t) => (
              <button
                key={t}
                onClick={() => updatePref({ theme: t })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                  privateInfo.theme === t
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {t === 'light' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {t === 'light' ? 'Light mode' : 'Dark mode'}
              </button>
            ))}
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-2">Chat wallpaper</p>
            <div className="grid grid-cols-4 gap-2">
              {(['pattern', 'clean', 'sage', 'dusk'] as WallpaperOption[]).map((w) => (
                <button
                  key={w}
                  onClick={() => updatePref({ wallpaper: w })}
                  className={`py-2 rounded-lg border text-[11px] font-medium capitalize transition-colors ${
                    privateInfo.wallpaper === w
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Messaging & Privacy */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Chats &amp; Privacy
          </h3>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-sm text-slate-800 dark:text-slate-200">Enter sends message</span>
            <input
              type="checkbox"
              checked={privateInfo.enterToSend}
              onChange={(e) => updatePref({ enterToSend: e.target.checked })}
              className="w-4 h-4 accent-teal-700"
            />
          </label>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-sm text-slate-800 dark:text-slate-200">Read receipts</span>
            <input
              type="checkbox"
              checked={privateInfo.readReceipts}
              onChange={(e) => updatePref({ readReceipts: e.target.checked })}
              className="w-4 h-4 accent-teal-700"
            />
          </label>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-800 dark:text-slate-200">Default disappearing timer</span>
            <select
              value={privateInfo.defaultDisappearingHours}
              onChange={(e) => updatePref({ defaultDisappearingHours: Number(e.target.value) })}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value={0}>Off</option>
              <option value={24}>24 hours</option>
              <option value={168}>7 days</option>
              <option value={2160}>90 days</option>
            </select>
          </div>
        </section>

        {/* Client Personalization, Privacy, Notifications, App Lock */}
        {clientPrefs && onUpdateClientPrefs && (
          <>
            {/* Status Mood with auto-clear */}
            <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Custom status mood
              </h3>
              <div className="flex gap-2">
                <input
                  value={moodDraft}
                  onChange={(e) => setMoodDraft(e.target.value.slice(0, 48))}
                  placeholder="Focusing, Traveling, On Chai..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  value={moodHours}
                  onChange={(e) => setMoodHours(Number(e.target.value))}
                  className="px-2 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
                >
                  <option value={1}>1h</option>
                  <option value={4}>4h</option>
                  <option value={24}>24h</option>
                  <option value={0}>Keep</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    onUpdateClientPrefs({
                      statusMood: moodDraft.trim(),
                      statusMoodExpiresAtMs: moodHours > 0 ? Date.now() + moodHours * 3600_000 : 0,
                    });
                    onToast(moodDraft.trim() ? 'Status mood updated' : 'Status mood cleared');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-medium"
                >
                  Set mood
                </button>
                {clientPrefs.statusMood && (
                  <button
                    onClick={() => {
                      setMoodDraft('');
                      onUpdateClientPrefs({ statusMood: '', statusMoodExpiresAtMs: 0 });
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                  >
                    Clear
                  </button>
                )}
              </div>
            </section>

            {/* Display & Accessibility */}
            <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Display &amp; Accessibility
              </h3>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-700 dark:text-slate-300">Message font size</span>
                <div className="flex gap-1">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      onClick={() => onUpdateClientPrefs({ fontSize: sz })}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] uppercase ${
                        clientPrefs.fontSize === sz
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-700 dark:text-slate-300">Bubble density</span>
                <select
                  value={clientPrefs.density}
                  onChange={(e) => onUpdateClientPrefs({ density: e.target.value as 'compact' | 'comfortable' })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                >
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-slate-800 dark:text-slate-200">High contrast mode</span>
                <input
                  type="checkbox"
                  checked={clientPrefs.highContrast}
                  onChange={(e) => onUpdateClientPrefs({ highContrast: e.target.checked })}
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-slate-800 dark:text-slate-200">Reduce motion</span>
                <input
                  type="checkbox"
                  checked={clientPrefs.reducedMotion}
                  onChange={(e) => onUpdateClientPrefs({ reducedMotion: e.target.checked })}
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
            </section>

            {/* Notifications & Quiet Hours */}
            <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" />
                Notifications &amp; Quiet Hours
              </h3>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-slate-800 dark:text-slate-200">Desktop notifications</span>
                <input
                  type="checkbox"
                  checked={clientPrefs.desktopNotifications}
                  onChange={async (e) => {
                    const enable = e.target.checked;
                    if (enable && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                      await Notification.requestPermission();
                    }
                    onUpdateClientPrefs({ desktopNotifications: enable });
                  }}
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-700 dark:text-slate-300">Notification tone</span>
                <select
                  value={clientPrefs.customNotifyTone}
                  onChange={(e) => onUpdateClientPrefs({ customNotifyTone: e.target.value as UserClientPrefs['customNotifyTone'] })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                >
                  <option value="default">Default</option>
                  <option value="soft">Soft pop</option>
                  <option value="chime">Chime</option>
                  <option value="mute">Muted</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-slate-800 dark:text-slate-200">Quiet Hours (DND)</span>
                <input
                  type="checkbox"
                  checked={clientPrefs.quietHoursEnabled}
                  onChange={(e) => onUpdateClientPrefs({ quietHoursEnabled: e.target.checked })}
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
              {clientPrefs.quietHoursEnabled && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="time"
                    value={clientPrefs.quietStart}
                    onChange={(e) => onUpdateClientPrefs({ quietStart: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="time"
                    value={clientPrefs.quietEnd}
                    onChange={(e) => onUpdateClientPrefs({ quietEnd: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
                </div>
              )}
            </section>

            {/* Granular Privacy & Blocked Users */}
            <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Granular Privacy
              </h3>
              {(
                [
                  ['privacyLastSeen', 'Last seen & online'],
                  ['privacyPhoto', 'Profile photo'],
                  ['privacyAbout', 'About bio'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-slate-300">{label}</span>
                  <select
                    value={clientPrefs[key]}
                    onChange={(e) =>
                      onUpdateClientPrefs({ [key]: e.target.value as 'everyone' | 'contacts' | 'nobody' })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="contacts">Contacts</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </div>
              ))}
              {clientPrefs.blockedUids.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                    <Ban className="w-3 h-3" /> Blocked users ({clientPrefs.blockedUids.length})
                  </p>
                  {clientPrefs.blockedUids.map((uid) => {
                    const u = users.find((x) => x.uid === uid);
                    return (
                      <div key={uid} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900">
                        <span className="truncate">{u?.displayName || uid}</span>
                        <button
                          onClick={() =>
                            onUpdateClientPrefs({ blockedUids: clientPrefs.blockedUids.filter((id) => id !== uid) })
                          }
                          className="text-teal-700 dark:text-teal-400 font-medium"
                        >
                          Unblock
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* App Lock PIN */}
            <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                App Lock PIN &amp; Vault
              </h3>
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={clientPrefs.appLockPin ? 'New 4-6 digit PIN' : 'Set 4-6 digit PIN'}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-mono"
                />
                <button
                  onClick={() => {
                    if (pinDraft.length < 4) {
                      onToast('PIN must be 4–6 digits.');
                      return;
                    }
                    onUpdateClientPrefs({ appLockPin: pinDraft });
                    setPinDraft('');
                    onToast('App Lock PIN saved');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-medium"
                >
                  Save
                </button>
              </div>
              {clientPrefs.appLockPin && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <select
                    value={clientPrefs.autoLockMinutes}
                    onChange={(e) => onUpdateClientPrefs({ autoLockMinutes: Number(e.target.value) })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  >
                    <option value={1}>Auto-lock: 1m</option>
                    <option value={5}>Auto-lock: 5m</option>
                    <option value={15}>Auto-lock: 15m</option>
                    <option value={0}>Auto-lock: Off</option>
                  </select>
                  <button
                    onClick={() => {
                      onUpdateClientPrefs({ appLockPin: '' });
                      onToast('App Lock PIN removed');
                    }}
                    className="text-rose-600 dark:text-rose-400 font-medium"
                  >
                    Remove PIN
                  </button>
                </div>
              )}
            </section>

            {/* Quick productivity shortcuts */}
            {(onOpenQuickReplies || onOpenReminders) && (
              <section className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                {onOpenQuickReplies && (
                  <button
                    onClick={onOpenQuickReplies}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Zap className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    Quick replies
                  </button>
                )}
                {onOpenReminders && (
                  <button
                    onClick={onOpenReminders}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Reminders ({clientPrefs.reminders.filter((r) => !r.done).length})
                  </button>
                )}
              </section>
            )}
          </>
        )}

        {/* E2EE Security Keys */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              End-to-end encryption keys
            </h3>
            <button
              onClick={() => setShowKeyTools((s) => !s)}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              {showKeyTools ? 'Hide backup' : 'Manage backup'}
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
              {me.keyFingerprint}
            </span>
            <button
              onClick={copyFingerprint}
              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 shrink-0"
              aria-label="Copy key fingerprint"
            >
              {copiedKey ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showKeyTools && (
            <div className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Export encrypted key backup (for switching devices)
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={backupPass}
                    onChange={(e) => setBackupPass(e.target.value)}
                    placeholder="Passphrase (min 6 chars)"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                  <button
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Restore backup JSON
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={restorePass}
                    onChange={(e) => setRestorePass(e.target.value)}
                    placeholder="Backup passphrase"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                  <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Restore
                    <input
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(e) => handleImportBackup(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <button
                onClick={handleRotateKeys}
                className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 hover:underline"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate identity key pair
              </button>
            </div>
          )}
        </section>

        {/* Install App */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-xs font-semibold text-stone-500 dark:text-[#8CA09D] flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            Install Vaarta App
          </h3>
          <p className="text-xs text-stone-500 dark:text-[#8CA09D] leading-relaxed">
            Add Vaarta to your Android, iPhone, or desktop home screen for a full-screen standalone experience with offline caching.
          </p>
          <PWAInstallButton variant="full" label="Install Vaarta app" />
        </section>

        {/* Credits */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            <KeyRound className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span>Vaarta Encrypted Messenger</span>
          </div>
          <p>
            Created &amp; credited to{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">Shaswat Kumar</strong>.
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Built for desktop, tablet, and mobile browsers with ECDH P-256 + AES-256-GCM encryption and peer-to-peer WebRTC calling.
          </p>
        </section>
      </div>
    </div>
  );
}
