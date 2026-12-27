import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, Terminal, X } from 'lucide-react';
import { publishAnnouncement, suspendUser, verifyUser } from '../lib/adminService';
import type { SuperAdminControl, UserProfile } from '../types/chat';

// 1) Admin Command Palette (Ctrl/Cmd + Shift + A)
export function AdminCommandPalette({
  me,
  users,
  superControl,
  onPatchSuper,
  onClose,
  onToast,
}: {
  me: UserProfile;
  users: UserProfile[];
  superControl: SuperAdminControl;
  onPatchSuper: (patch: Partial<SuperAdminControl>, summary: string) => Promise<void>;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [cmd, setCmd] = useState('');

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmd.trim();
    if (!raw) return;
    const parts = raw.split(/\s+/);
    const action = parts[0].toLowerCase();
    const arg = (parts[1] || '').replace(/^@/, '').toLowerCase();
    const target = users.find((u) => u.handle.toLowerCase() === arg || u.displayName.toLowerCase() === arg);

    try {
      if (action === '/readonly') {
        const next = parts[1] !== 'off';
        await onPatchSuper({ globalReadOnly: next }, `Command Palette: Read-Only ${next ? 'ON' : 'OFF'}`);
        onToast(`Global Read-Only ${next ? 'enabled' : 'disabled'}`);
      } else if (action === '/freeze') {
        const next = parts[1] !== 'off';
        await onPatchSuper({ configFrozen: next }, `Command Palette: Config Freeze ${next ? 'ON' : 'OFF'}`);
        onToast(`Config Freeze ${next ? 'enabled' : 'disabled'}`);
      } else if (action === '/lockpanel') {
        const next = parts[1] !== 'off';
        await onPatchSuper({ adminPanelLocked: next }, `Command Palette: Panel Lockdown ${next ? 'ON' : 'OFF'}`);
        onToast(`Co-Admin Panel ${next ? 'LOCKED' : 'UNLOCKED'}`);
      } else if (action === '/announce') {
        const text = raw.replace(/^\/announce\s+/i, '').replace(/^"|"$/g, '');
        if (!text) throw new Error('Usage: /announce Your message');
        await publishAnnouncement(me, 'Official Notice', text, 'info');
        onToast('Announcement broadcast');
      } else if (action === '/verify' && target) {
        await verifyUser(me, target);
        onToast(`Verified @${target.handle}`);
      } else if (action === '/ban' && target) {
        await suspendUser(me, target, 'Banned via Command Palette', false, 0);
        onToast(`Suspended @${target.handle}`);
      } else if (action === '/quarantine' && target) {
        await onPatchSuper(
          { quarantinedUids: Array.from(new Set([...superControl.quarantinedUids, target.uid])) },
          `Quarantined @${target.handle}`
        );
        onToast(`Quarantined @${target.handle}`);
      } else if (action === '/strike' && target) {
        const next = (superControl.strikesByUid[target.uid] || 0) + 1;
        await onPatchSuper({ strikesByUid: { ...superControl.strikesByUid, [target.uid]: next } }, `Strike #${next} on @${target.handle}`);
        onToast(`Strike #${next} issued to @${target.handle}`);
      } else if (action === '/quota' && parts[2]) {
        const t = users.find((u) => u.handle.toLowerCase() === parts[2].replace(/^@/, '').toLowerCase());
        const tier = ['free', 'pro', 'vip', 'team'].includes(parts[1]) ? (parts[1] as 'free' | 'pro' | 'vip' | 'team') : 'pro';
        if (!t) throw new Error('User handle not found.');
        await onPatchSuper({ tierByUid: { ...superControl.tierByUid, [t.uid]: tier } }, `Set @${t.handle} to ${tier}`);
        onToast(`Set @${t.handle} tier → ${tier.toUpperCase()}`);
      } else {
        onToast('Commands: /verify @h, /ban @h, /strike @h, /quarantine @h, /quota pro @h, /readonly on|off, /announce "..."');
        return;
      }
      setCmd('');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Command failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/70 flex items-start justify-center p-4 pt-20" onClick={onClose}>
      <form
        onSubmit={run}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-slate-950 border border-slate-700 text-white shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 flex items-center gap-2.5 border-b border-slate-800">
          <Terminal className="w-4 h-4 text-teal-400 shrink-0" />
          <input
            autoFocus
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            placeholder="/ban @handle · /verify @handle · /readonly on · /announce ..."
            className="flex-1 bg-transparent font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 py-2.5 text-[11px] text-slate-400 font-mono flex flex-wrap gap-x-3 gap-y-1">
          <span>/verify @h</span>
          <span>/strike @h</span>
          <span>/quarantine @h</span>
          <span>/ban @h</span>
          <span>/quota vip @h</span>
          <span>/readonly on|off</span>
          <span>/freeze on|off</span>
          <span>/announce msg</span>
        </div>
      </form>
    </div>
  );
}

// 2) Forced "Read & Acknowledge" Detention Overlay
export function DetentionScreen({
  message,
  seconds,
  requiredPhrase,
  onAcknowledge,
}: {
  message: string;
  seconds: number;
  requiredPhrase: string;
  onAcknowledge: () => void;
}) {
  const [remaining, setRemaining] = useState(seconds);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (remaining <= 0) return;
    const id = window.setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => window.clearInterval(id);
  }, [remaining > 0]);

  const ready = remaining === 0 && typed.trim().toLowerCase() === requiredPhrase.trim().toLowerCase();

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/95 flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#111A1D] border border-amber-300 dark:border-amber-800 p-6 text-center space-y-4 shadow-2xl">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Moderation Notice
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
        <p className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
          {remaining > 0 ? `Please wait ${remaining}s to acknowledge...` : `Type exactly: "${requiredPhrase}"`}
        </p>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={remaining > 0}
          placeholder={requiredPhrase}
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-center disabled:opacity-50"
        />
        <button
          disabled={!ready}
          onClick={onAcknowledge}
          className="w-full py-2.5 rounded-xl bg-teal-700 disabled:opacity-40 text-white text-sm font-medium"
        >
          Acknowledge &amp; Continue
        </button>
      </div>
    </div>
  );
}

// 3) Force App Update / Minimum Version Gate
export function ForceUpdateGate({ message, minVersion }: { message: string; minVersion: string }) {
  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/95 flex items-center justify-center p-4">
      <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center mx-auto">
          <RefreshCw className="w-6 h-6" />
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Update Required (v{minVersion})
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{message}</p>
        <button
          onClick={() => window.location.reload()}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
        >
          Reload Vaarta Now
        </button>
      </div>
    </div>
  );
}
