import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Upload,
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
  type UserPrivateInfo,
  type UserProfile,
  type WallpaperOption,
} from '../types/chat';
import { Avatar } from './Avatar';

interface SettingsViewProps {
  me: UserProfile;
  privateInfo: UserPrivateInfo;
  onProfileUpdated: (profile: UserProfile) => void;
  onPrefsUpdated: (prefs: UserPrivateInfo) => void;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}

export function SettingsView({
  me,
  privateInfo,
  onProfileUpdated,
  onPrefsUpdated,
  onSignOut,
  onToast,
}: SettingsViewProps) {
  const [name, setName] = useState(me.displayName);
  const [about, setAbout] = useState(me.about);
  const [color, setColor] = useState(me.avatarColor);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [backupPass, setBackupPass] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [showKeyTools, setShowKeyTools] = useState(false);

  const handleSaveProfile = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const next = {
        displayName: name.trim().slice(0, 60),
        about: about.trim().slice(0, 160),
        avatarColor: color,
      };
      await updateUserProfile(me.uid, next);
      onProfileUpdated({ ...me, ...next });
      onToast('Profile saved');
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
    <div className="h-full flex flex-col bg-white dark:bg-[#111A1D]">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Settings
        </h2>
        <button
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>

      <div className="flex-1 overflow-y-auto vaarta-scroll p-5 space-y-6">
        {/* Profile */}
        <section className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={name || me.displayName} color={color} photoUrl={me.photoUrl} size="lg" />
            <div className="min-w-0">
              <p className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 truncate">
                {me.displayName}
              </p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                @{me.handle}
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                {privateInfo.email}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Display name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 60))}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                About
              </label>
              <input
                value={about}
                onChange={(e) => setAbout(e.target.value.slice(0, 160))}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100"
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
                    className={`w-6 h-6 rounded-full ${
                      color === hex ? 'ring-2 ring-teal-600 ring-offset-2 dark:ring-offset-[#111A1D]' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>
            <button
              onClick={handleSaveProfile}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors"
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
