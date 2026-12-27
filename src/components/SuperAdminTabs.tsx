import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Flame,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  Radio,
  ShieldAlert,
  Skull,
  Snowflake,
  Timer,
  Trash2,
  UserX,
  Zap,
} from 'lucide-react';
import {
  adminDeleteGroup,
  adminDeleteStatus,
  adminUpdateGroup,
  computeAuditSealHash,
  exportComplianceJson,
  revokeCoAdmin,
  sha256Hex,
  suspendUser,
  verifyUser,
} from '../lib/adminService';
import type {
  AdminPermissions,
  AdminRecord,
  AuditLog,
  BadgeColor,
  Chat,
  FeatureKillSwitches,
  PlatformConfig,
  StatusUpdate,
  SuperAdminControl,
  TrustTier,
  UserProfile,
  UserTier,
} from '../types/chat';

interface TabCommonProps {
  me: UserProfile;
  isSuperAdmin: boolean;
  users: UserProfile[];
  groups: Chat[];
  statuses: StatusUpdate[];
  admins: AdminRecord[];
  auditLogs: AuditLog[];
  platformConfig: PlatformConfig;
  superControl: SuperAdminControl;
  onPatchSuper: (patch: Partial<SuperAdminControl>, summary: string) => Promise<void>;
  onPatchPlatform: (patch: Partial<Omit<PlatformConfig, 'updatedBy' | 'updatedAt'>>, summary: string) => Promise<void>;
  onPreviewMode?: (mode: 'none' | 'new' | 'beta' | 'shadow' | 'suspended') => void;
  onToast: (msg: string) => void;
}

const DEFAULT_PERMS: AdminPermissions = {
  canSuspend: true,
  canEditConfig: false,
  canManageBadges: true,
  canClearReports: true,
  readOnlyAuditor: false,
};

// ─── 1. Command & Security Authority Tab ──────────────────────────────────────
export function SuperSecurityTab({
  isSuperAdmin,
  admins,
  superControl,
  onPatchSuper,
  onToast,
}: TabCommonProps) {
  const [pinInput, setPinInput] = useState('');
  const [allowedText, setAllowedText] = useState(superControl.allowedDomains.join(', '));
  const [blockedText, setBlockedText] = useState(superControl.blockedDomains.join(', '));
  const [autoVerifyText, setAutoVerifyText] = useState(superControl.autoVerifyDomains.join(', '));
  const [disposableText, setDisposableText] = useState(superControl.disposableDomains.join(', '));
  const [deadManEmail, setDeadManEmail] = useState(superControl.deadManBackupEmail);
  const [schedBanner, setSchedBanner] = useState(superControl.scheduledWindow.bannerText);

  const coAdmins = admins.filter((a) => a.role !== 'super_admin');

  const splitDomains = (s: string) =>
    Array.from(new Set(s.split(',').map((x) => x.trim().toLowerCase().replace(/^@/, '')).filter(Boolean))).slice(0, 60);

  return (
    <div className="space-y-4">
      {/* Emergency Switches */}
      <div className="p-3 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 space-y-2.5">
        <p className="text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4" /> Blast-Radius Kill Controls
        </p>
        <label className="flex items-center justify-between text-xs gap-2 cursor-pointer">
          <span>Global Read-Only Mode (freeze all writes)</span>
          <input
            type="checkbox"
            checked={superControl.globalReadOnly}
            onChange={() =>
              onPatchSuper({ globalReadOnly: !superControl.globalReadOnly }, `Global Read-Only ${!superControl.globalReadOnly ? 'ON' : 'OFF'}`)
            }
            className="w-4 h-4 accent-rose-600"
          />
        </label>
        {isSuperAdmin && (
          <>
            <label className="flex items-center justify-between text-xs gap-2 cursor-pointer">
              <span>Config Freeze (Central Head only)</span>
              <input
                type="checkbox"
                checked={superControl.configFrozen}
                onChange={() =>
                  onPatchSuper({ configFrozen: !superControl.configFrozen }, `Config Freeze ${!superControl.configFrozen ? 'ON' : 'OFF'}`)
                }
                className="w-4 h-4 accent-rose-600"
              />
            </label>
            <label className="flex items-center justify-between text-xs gap-2 cursor-pointer">
              <span>Co-Admin Mutiny Lockdown (freeze panel)</span>
              <input
                type="checkbox"
                checked={superControl.adminPanelLocked}
                onChange={() =>
                  onPatchSuper({ adminPanelLocked: !superControl.adminPanelLocked }, `Admin Panel Lockdown ${!superControl.adminPanelLocked ? 'ON' : 'OFF'}`)
                }
                className="w-4 h-4 accent-rose-600"
              />
            </label>
            <label className="flex items-center justify-between text-xs gap-2 cursor-pointer">
              <span>2-Step Central Head PIN for dangerous actions</span>
              <input
                type="checkbox"
                checked={superControl.requireTwoStepPin}
                onChange={() =>
                  onPatchSuper({ requireTwoStepPin: !superControl.requireTwoStepPin }, 'Toggled 2-step PIN requirement')
                }
                className="w-4 h-4 accent-teal-700"
              />
            </label>
          </>
        )}
      </div>

      {/* Central Head PIN Setup */}
      {isSuperAdmin && (
        <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-teal-600" /> Central Head Security PIN
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder={superControl.centralHeadPinHash ? 'Reset 4-6 digit PIN' : 'Set 4-6 digit PIN'}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono"
            />
            <button
              onClick={async () => {
                if (pinInput.length < 4) {
                  onToast('PIN must be 4-6 digits.');
                  return;
                }
                const hash = await sha256Hex(pinInput);
                await onPatchSuper({ centralHeadPinHash: hash, requireTwoStepPin: true }, 'Updated Central Head 2-step PIN');
                setPinInput('');
              }}
              className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium"
            >
              Save
            </button>
          </div>
          <p className="text-[10px] text-slate-400">Stored as SHA-256 hash — never plaintext.</p>
        </div>
      )}

      {/* Granular Admin Permission Matrix */}
      {isSuperAdmin && (
        <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
          <p className="text-xs font-semibold">Granular Co-Admin Permissions ({coAdmins.length})</p>
          {coAdmins.length === 0 ? (
            <p className="text-[11px] text-slate-400">Promote a user in the Users tab to configure granular rights.</p>
          ) : (
            coAdmins.map((a) => {
              const perms = superControl.permissionsByUid[a.uid] || DEFAULT_PERMS;
              return (
                <div key={a.uid} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 space-y-1.5">
                  <p className="text-xs font-semibold">{a.displayName} <span className="text-[10px] text-slate-400 font-normal">({a.role})</span></p>
                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    {(
                      [
                        ['canSuspend', 'Suspend'],
                        ['canEditConfig', 'Edit config'],
                        ['canManageBadges', 'Badges'],
                        ['canClearReports', 'Clear reports'],
                        ['readOnlyAuditor', 'Read-only'],
                      ] as const
                    ).map(([k, label]) => (
                      <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={perms[k]}
                          onChange={() =>
                            onPatchSuper(
                              {
                                permissionsByUid: {
                                  ...superControl.permissionsByUid,
                                  [a.uid]: { ...perms, [k]: !perms[k] },
                                },
                              },
                              `Updated permissions for ${a.displayName}`
                            )
                          }
                          className="accent-teal-700"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Domain & Email Rule Engine */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
        <p className="text-xs font-semibold">Domain &amp; Email Rule Engine</p>
        <div className="space-y-2 text-[11px]">
          <label className="block space-y-1">
            <span className="text-slate-500">Allowed domains (empty = all allowed)</span>
            <input value={allowedText} onChange={(e) => setAllowedText(e.target.value)} placeholder="college.edu, company.com" className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800" />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Scorched-Earth blocked domains</span>
            <input value={blockedText} onChange={(e) => setBlockedText(e.target.value)} placeholder="spam.xyz, fake.net" className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800" />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Auto-Verify &amp; Pro domains</span>
            <input value={autoVerifyText} onChange={(e) => setAutoVerifyText(e.target.value)} placeholder="team.org" className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800" />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Disposable email blocklist</span>
            <input value={disposableText} onChange={(e) => setDisposableText(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800" />
          </label>
          <label className="flex items-center justify-between cursor-pointer pt-1">
            <span>Impersonation name guard</span>
            <input
              type="checkbox"
              checked={superControl.impersonationGuard}
              onChange={() => onPatchSuper({ impersonationGuard: !superControl.impersonationGuard }, 'Toggled impersonation guard')}
              className="accent-teal-700"
            />
          </label>
          <button
            onClick={() =>
              onPatchSuper(
                {
                  allowedDomains: splitDomains(allowedText),
                  blockedDomains: splitDomains(blockedText),
                  autoVerifyDomains: splitDomains(autoVerifyText),
                  disposableDomains: splitDomains(disposableText),
                },
                'Updated domain rules'
              )
            }
            className="w-full py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium"
          >
            Save domain rules
          </button>
        </div>
      </div>

      {/* Scheduled Window + Geo Window + Succession Key */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
        <p className="font-semibold">Scheduled Window &amp; Geo Access</p>
        <label className="flex items-center justify-between cursor-pointer">
          <span>Enable scheduled banner/window</span>
          <input
            type="checkbox"
            checked={superControl.scheduledWindow.enabled}
            onChange={() =>
              onPatchSuper(
                { scheduledWindow: { ...superControl.scheduledWindow, enabled: !superControl.scheduledWindow.enabled, bannerText: schedBanner } },
                'Toggled scheduled window'
              )
            }
            className="accent-teal-700"
          />
        </label>
        <div className="flex gap-2">
          <select
            value={superControl.scheduledWindow.mode}
            onChange={(e) =>
              onPatchSuper(
                { scheduledWindow: { ...superControl.scheduledWindow, mode: e.target.value as 'maintenance' | 'event' | 'invite_only' } },
                'Changed scheduled mode'
              )
            }
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
          >
            <option value="maintenance">Maintenance</option>
            <option value="event">Event Drop</option>
            <option value="invite_only">Invite-Only</option>
          </select>
          <input
            value={schedBanner}
            onChange={(e) => setSchedBanner(e.target.value.slice(0, 120))}
            placeholder="Countdown banner text..."
            className="flex-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
          />
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={superControl.geoWindowEnabled}
              onChange={() => onPatchSuper({ geoWindowEnabled: !superControl.geoWindowEnabled }, 'Toggled UTC access window')}
              className="accent-teal-700"
            />
            UTC Hours
          </label>
          <div className="flex items-center gap-1 text-[11px]">
            <input
              type="number"
              min={0}
              max={23}
              value={superControl.allowedUtcStartHour}
              onChange={(e) => onPatchSuper({ allowedUtcStartHour: Number(e.target.value) }, 'Updated UTC start hour')}
              className="w-12 px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800"
            />
            <span>to</span>
            <input
              type="number"
              min={1}
              max={24}
              value={superControl.allowedUtcEndHour}
              onChange={(e) => onPatchSuper({ allowedUtcEndHour: Number(e.target.value) }, 'Updated UTC end hour')}
              className="w-12 px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </div>
        {isSuperAdmin && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <span className="text-[11px] text-slate-500">Dead-Man&apos;s Switch Succession Email</span>
            <div className="flex gap-2">
              <input
                value={deadManEmail}
                onChange={(e) => setDeadManEmail(e.target.value)}
                placeholder="backup-owner@gmail.com"
                className="flex-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
              />
              <button
                onClick={() => onPatchSuper({ deadManBackupEmail: deadManEmail.trim().toLowerCase(), lastHeadActiveMs: Date.now() }, 'Updated succession key email')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px]"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 2. Kill-Switches, Anti-Raid & Automation Tab ─────────────────────────────
export function SuperKillSwitchTab({ superControl, onPatchSuper }: TabCommonProps) {
  const [minVer, setMinVer] = useState(superControl.minAppVersion);
  const [updateMsg, setUpdateMsg] = useState(superControl.forceUpdateMsg);

  const featureList: { key: keyof FeatureKillSwitches; label: string }[] = [
    { key: 'stickers', label: 'Stickers' },
    { key: 'doodles', label: 'Doodle Pad' },
    { key: 'viewOnce', label: 'View-Once Photos' },
    { key: 'location', label: 'Location Pins' },
    { key: 'polls', label: 'Polls & Quizzes' },
    { key: 'voice', label: 'Voice Notes' },
    { key: 'files', label: 'File Uploads' },
    { key: 'qrInvites', label: 'QR Invites' },
    { key: 'screenShare', label: 'Screen Share' },
    { key: 'events', label: 'Events & Checklists' },
  ];

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
        <p className="text-xs font-semibold flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-500" /> Granular Feature Kill-Switch Matrix
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {featureList.map(({ key, label }) => {
            const on = superControl.killSwitches[key];
            return (
              <button
                key={key}
                onClick={() =>
                  onPatchSuper(
                    { killSwitches: { ...superControl.killSwitches, [key]: !on } },
                    `${label} ${!on ? 'ENABLED' : 'KILLED'}`
                  )
                }
                className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium flex items-center justify-between ${
                  on
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span className="truncate">{label}</span>
                <span>{on ? 'ON' : 'OFF'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Anti-Raid Shield & Escalation */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
        <p className="font-semibold">Anti-Raid Shield &amp; Auto-Escalation</p>
        <label className="flex items-center justify-between cursor-pointer">
          <span>Velocity circuit breaker (auto invite-only)</span>
          <input
            type="checkbox"
            checked={superControl.antiRaidEnabled}
            onChange={() => onPatchSuper({ antiRaidEnabled: !superControl.antiRaidEnabled }, 'Toggled Anti-Raid Shield')}
            className="accent-teal-700"
          />
        </label>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span>Threshold: sign-ups / min</span>
          <div className="flex gap-1.5">
            <input
              type="number"
              min={3}
              max={200}
              value={superControl.antiRaidSignupLimit}
              onChange={(e) => onPatchSuper({ antiRaidSignupLimit: Number(e.target.value) }, 'Updated anti-raid threshold')}
              className="w-14 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800"
            />
            <span className="py-1">/</span>
            <input
              type="number"
              min={1}
              max={60}
              value={superControl.antiRaidWindowMin}
              onChange={(e) => onPatchSuper({ antiRaidWindowMin: Number(e.target.value) }, 'Updated anti-raid window')}
              className="w-12 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </div>
        <label className="flex items-center justify-between cursor-pointer pt-1">
          <span>Escalating Auto-Sentence (1h→6h→24h→7d→Perm)</span>
          <input
            type="checkbox"
            checked={superControl.escalatingAutoSentence}
            onChange={() => onPatchSuper({ escalatingAutoSentence: !superControl.escalatingAutoSentence }, 'Toggled auto-escalation')}
            className="accent-rose-600"
          />
        </label>
      </div>

      {/* IFTTT Automation Rules */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
        <p className="font-semibold">IFTTT Automation Rules</p>
        {superControl.automationRules.map((rule) => (
          <label key={rule.id} className="flex items-center justify-between gap-2 text-[11px] cursor-pointer">
            <span>{rule.label}</span>
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={() =>
                onPatchSuper(
                  {
                    automationRules: superControl.automationRules.map((r) =>
                      r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                    ),
                  },
                  `Rule "${rule.label}" ${!rule.enabled ? 'ON' : 'OFF'}`
                )
              }
              className="accent-teal-700"
            />
          </label>
        ))}
      </div>

      {/* Global Rate-Limit Tuner */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
        <p className="font-semibold">Rate-Limit Tuner &amp; A/B Rollouts</p>
        {(
          [
            ['newMsgPerMin', 'New user msg/min', 5, 100],
            ['stdMsgPerMin', 'Standard msg/min', 10, 300],
            ['vipMsgPerMin', 'VIP/Pro msg/min', 30, 600],
            ['newGroupsPerHr', 'New groups/hour', 1, 20],
            ['stdStatusPerDay', 'Statuses/day', 1, 50],
          ] as const
        ).map(([k, label, min, max]) => (
          <label key={k} className="flex items-center justify-between gap-2 text-[11px]">
            <span>{label}</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={min}
                max={max}
                value={superControl.rateLimits[k]}
                onChange={(e) =>
                  onPatchSuper(
                    { rateLimits: { ...superControl.rateLimits, [k]: Number(e.target.value) } },
                    `Set ${label} = ${e.target.value}`
                  )
                }
                className="w-24 accent-teal-700"
              />
              <span className="font-mono w-7 text-right tabular-nums">{superControl.rateLimits[k]}</span>
            </div>
          </label>
        ))}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-[11px]">
          {(['stickersPct', 'doodlesPct', 'pollsPct', 'newUiPct'] as const).map((k) => (
            <label key={k} className="space-y-0.5">
              <span className="text-slate-500 capitalize">{k.replace('Pct', '')}: {superControl.abRollouts[k]}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={superControl.abRollouts[k]}
                onChange={(e) =>
                  onPatchSuper({ abRollouts: { ...superControl.abRollouts, [k]: Number(e.target.value) } }, `Rollout ${k} = ${e.target.value}%`)
                }
                className="w-full accent-indigo-600"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Minimum Version / Force Update Gate */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
        <p className="font-semibold">Force App Update / Version Gate</p>
        <div className="flex gap-2">
          <input
            value={minVer}
            onChange={(e) => setMinVer(e.target.value.slice(0, 12))}
            placeholder="1.0.0"
            className="w-24 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[11px]"
          />
          <input
            value={updateMsg}
            onChange={(e) => setUpdateMsg(e.target.value.slice(0, 160))}
            placeholder="Upgrade message..."
            className="flex-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
          />
        </div>
        <button
          onClick={() => onPatchSuper({ minAppVersion: minVer.trim() || '1.0.0', forceUpdateMsg: updateMsg.trim() }, `Set min app version to ${minVer}`)}
          className="w-full py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-medium"
        >
          Save version gate (current app: 1.0.0)
        </button>
      </div>
    </div>
  );
}

// ─── 3. Growth, Plans, Invite Codes, Polls & Branding Tab ────────────────────
export function SuperGrowthTab({ me, users, superControl, onPatchSuper, onToast }: TabCommonProps) {
  const [inviteUses, setInviteUses] = useState(5);
  const [noticeTarget, setNoticeTarget] = useState(users[0]?.uid || '');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeSev, setNoticeSev] = useState<'info' | 'warning' | 'strike'>('info');
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('Voice rooms, Custom themes, AI summary');
  const [channelPost, setChannelPost] = useState('');
  const [wsName, setWsName] = useState('');

  const createInvite = async () => {
    const code = `VR-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    await onPatchSuper(
      {
        inviteCodes: [
          { code, maxUses: inviteUses, uses: 0, expiresAtMs: Date.now() + 7 * 86400_000, createdBy: me.displayName, createdAtMs: Date.now() },
          ...superControl.inviteCodes,
        ].slice(0, 30),
      },
      `Generated invite code ${code}`
    );
    navigator.clipboard.writeText(code).catch(() => {});
    onToast(`Invite code ${code} copied!`);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Live Branding Colors */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold">Live Accent &amp; Branding Override</p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px]">Brand accent</span>
          <div className="flex items-center gap-1.5">
            {['#0F766E', '#2563EB', '#7C3AED', '#E11D48', '#D97706', '#0F172A'].map((c) => (
              <button
                key={c}
                onClick={() => onPatchSuper({ accentColor: c }, `Changed brand accent to ${c}`)}
                style={{ backgroundColor: c }}
                className={`w-5 h-5 rounded-full ${superControl.accentColor === c ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white' : ''}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Invite Codes */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-semibold">One-Time Invite Codes ({superControl.inviteCodes.length})</p>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={100}
              value={inviteUses}
              onChange={(e) => setInviteUses(Number(e.target.value))}
              className="w-12 px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[11px]"
            />
            <button onClick={createInvite} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px]">
              <Plus className="w-3 h-3" /> Generate
            </button>
          </div>
        </div>
        <div className="space-y-1 max-h-28 overflow-y-auto vaarta-scroll">
          {superControl.inviteCodes.map((ic) => (
            <div key={ic.code} className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 font-mono text-[11px]">
              <span>{ic.code} · {ic.uses}/{ic.maxUses}</span>
              <div className="flex gap-1">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(ic.code).catch(() => {});
                    onToast(`Copied ${ic.code}`);
                  }}
                  className="p-1 text-slate-400 hover:text-teal-600"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  onClick={() =>
                    onPatchSuper({ inviteCodes: superControl.inviteCodes.filter((x) => x.code !== ic.code) }, `Revoked invite ${ic.code}`)
                  }
                  className="p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Official Direct Notice (Inbox) */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold flex items-center gap-1.5">
          <Megaphone className="w-3.5 h-3.5 text-teal-600" /> Direct Official Notice
        </p>
        <div className="flex gap-1.5">
          <select
            value={noticeTarget}
            onChange={(e) => setNoticeTarget(e.target.value)}
            className="flex-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
          >
            <option value="ALL">All Users</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>{u.displayName}</option>
            ))}
          </select>
          <select
            value={noticeSev}
            onChange={(e) => setNoticeSev(e.target.value as 'info' | 'warning' | 'strike')}
            className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
          >
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="strike">Strike</option>
          </select>
        </div>
        <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value.slice(0, 60))} placeholder="Notice title..." className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
        <input value={noticeBody} onChange={(e) => setNoticeBody(e.target.value.slice(0, 220))} placeholder="Official message..." className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
        <button
          disabled={!noticeTitle.trim() || !noticeBody.trim()}
          onClick={async () => {
            await onPatchSuper(
              {
                officialNotices: [
                  { id: `${Date.now()}`, targetUid: noticeTarget || 'ALL', title: noticeTitle.trim(), body: noticeBody.trim(), severity: noticeSev, createdAtMs: Date.now() },
                  ...superControl.officialNotices,
                ].slice(0, 40),
              },
              `Sent official notice "${noticeTitle.trim()}"`
            );
            setNoticeTitle('');
            setNoticeBody('');
          }}
          className="w-full py-1.5 rounded-lg bg-teal-700 disabled:opacity-40 text-white text-[11px] font-medium"
        >
          Send signed notice
        </button>
      </div>

      {/* Community Poll Campaign */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold">Community Poll Campaign</p>
        <input value={pollQ} onChange={(e) => setPollQ(e.target.value.slice(0, 120))} placeholder="Question for all users..." className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
        <input value={pollOpts} onChange={(e) => setPollOpts(e.target.value)} placeholder="Comma-separated options" className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
        <div className="flex gap-2">
          <button
            disabled={!pollQ.trim()}
            onClick={() => {
              const opts = pollOpts.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5);
              if (opts.length < 2) return;
              onPatchSuper(
                { communityPoll: { id: `${Date.now()}`, question: pollQ.trim(), options: opts, votes: {}, active: true, createdAtMs: Date.now() } },
                `Launched community poll "${pollQ.trim()}"`
              );
              setPollQ('');
            }}
            className="flex-1 py-1.5 rounded-lg bg-indigo-600 disabled:opacity-40 text-white text-[11px] font-medium"
          >
            Launch Poll
          </button>
          {superControl.communityPoll?.active && (
            <button
              onClick={() => onPatchSuper({ communityPoll: null }, 'Closed community poll')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
            >
              Close
            </button>
          )}
        </div>
        {superControl.communityPoll?.active && (
          <p className="text-[10px] text-teal-700 dark:text-teal-400">
            Active: {superControl.communityPoll.question} ({Object.keys(superControl.communityPoll.votes).length} votes)
          </p>
        )}
      </div>

      {/* Official Broadcast Channel */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold flex items-center gap-1.5">
          <Radio className="w-3.5 h-3.5 text-rose-500" /> Official Broadcast Channel
        </p>
        <div className="flex gap-1.5">
          <input value={channelPost} onChange={(e) => setChannelPost(e.target.value.slice(0, 240))} placeholder="Post to Vaarta Official..." className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
          <button
            disabled={!channelPost.trim()}
            onClick={() => {
              const next = superControl.broadcastChannels.map((ch, idx) =>
                idx === 0
                  ? { ...ch, posts: [{ id: `${Date.now()}`, text: channelPost.trim(), createdAtMs: Date.now() }, ...ch.posts].slice(0, 20) }
                  : ch
              );
              onPatchSuper({ broadcastChannels: next }, 'Published official channel post');
              setChannelPost('');
            }}
            className="px-3 py-1.5 rounded-lg bg-rose-600 disabled:opacity-40 text-white text-[11px]"
          >
            Push
          </button>
        </div>
      </div>

      {/* Multi-Tenant Workspace Switcher */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold">Workspace Tenants ({superControl.workspaces.length})</p>
        <div className="flex flex-wrap gap-1.5">
          {superControl.workspaces.map((ws) => (
            <button
              key={ws.id}
              onClick={() => onPatchSuper({ activeWorkspaceId: ws.id, accentColor: ws.accentColor }, `Switched workspace to ${ws.name}`)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                superControl.activeWorkspaceId === ws.id
                  ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              {ws.name}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input value={wsName} onChange={(e) => setWsName(e.target.value.slice(0, 24))} placeholder="New workspace (e.g. College)" className="flex-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
          <button
            disabled={!wsName.trim()}
            onClick={() => {
              const id = `ws_${Date.now()}`;
              onPatchSuper(
                { workspaces: [...superControl.workspaces, { id, name: wsName.trim(), mode: 'college', accentColor: '#2563EB' }] },
                `Created workspace "${wsName.trim()}"`
              );
              setWsName('');
            }}
            className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px]"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── 4. Iron-Fist Enforcement, Bulk Actions & Nuclear Controls Tab ───────────
export function SuperEnforceTab({
  me,
  isSuperAdmin,
  users,
  groups,
  statuses,
  admins,
  platformConfig,
  superControl,
  onPatchSuper,
  onPatchPlatform,
  onToast,
}: TabCommonProps) {
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [probationTag, setProbationTag] = useState('Probation');
  const [detentionMsg, setDetentionMsg] = useState('Please review Vaarta community rules before continuing.');
  const [inactivePreviewCount, setInactivePreviewCount] = useState<number | null>(null);

  const roleByUid = useMemo(() => new Map(admins.map((a) => [a.uid, a.role])), [admins]);
  const targets = users.filter((u) => u.uid !== me.uid && roleByUid.get(u.uid) !== 'super_admin');

  const toggleSelect = (uid: string) =>
    setSelectedUids((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));

  const nuclearBan = async (u: UserProfile) => {
    try {
      await suspendUser(me, u, 'Permanent Exile (Nuclear Ban)', false, 0);
      if (roleByUid.get(u.uid)) await revokeCoAdmin(me, u.uid, u.displayName);
      // Wipe their active statuses
      const theirStatuses = statuses.filter((s) => s.authorUid === u.uid);
      for (const st of theirStatuses) {
        await adminDeleteStatus(me, st.id, u.displayName);
      }
      await onPatchSuper(
        {
          forceSignOutByUid: { ...superControl.forceSignOutByUid, [u.uid]: Date.now() },
          appealBlacklistedUids: Array.from(new Set([...superControl.appealBlacklistedUids, u.uid])),
          quarantinedUids: Array.from(new Set([...superControl.quarantinedUids, u.uid])),
          mediaBlackoutUids: Array.from(new Set([...superControl.mediaBlackoutUids, u.uid])),
          profileLockedUids: Array.from(new Set([...superControl.profileLockedUids, u.uid])),
          probationTagByUid: { ...superControl.probationTagByUid, [u.uid]: 'EXILED' },
        },
        `NUCLEAR BAN executed on ${u.displayName}`
      );
      await onPatchPlatform(
        {
          reservedHandles: Array.from(new Set([...platformConfig.reservedHandles, u.handle.toLowerCase()])),
          betaUids: platformConfig.betaUids.filter((id) => id !== u.uid),
        },
        `Confiscated @${u.handle} & removed from Beta`
      );
      onToast(`Nuclear Ban executed on ${u.displayName}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Nuclear ban failed.');
    }
  };

  const issueStrike = async (u: UserProfile) => {
    const nextCount = (superControl.strikesByUid[u.uid] || 0) + 1;
    await onPatchSuper(
      {
        strikesByUid: { ...superControl.strikesByUid, [u.uid]: nextCount },
        lastOffenseMsByUid: { ...superControl.lastOffenseMsByUid, [u.uid]: Date.now() },
      },
      `Issued Strike #${nextCount} to ${u.displayName}`
    );
    if (superControl.escalatingAutoSentence) {
      if (nextCount === 3) await suspendUser(me, u, 'Strike 3 auto-sentence (7d)', false, 7 * 86400_000);
      else if (nextCount >= 4) await suspendUser(me, u, 'Strike 4 permanent auto-ban', false, 0);
    }
    onToast(`Strike #${nextCount} issued to ${u.displayName}`);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Bulk User Actions Bar */}
      {selectedUids.length > 0 && (
        <div className="p-2.5 rounded-2xl bg-slate-900 text-white space-y-2 sticky top-0 z-10">
          <p className="text-[11px] font-semibold">{selectedUids.length} selected</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={async () => {
                for (const uid of selectedUids) {
                  const u = users.find((x) => x.uid === uid);
                  if (u) await verifyUser(me, u);
                }
                setSelectedUids([]);
                onToast('Batch verified users');
              }}
              className="px-2 py-1 rounded bg-teal-600 text-[10px]"
            >
              Verify
            </button>
            <button
              onClick={() => {
                onPatchSuper(
                  { quarantinedUids: Array.from(new Set([...superControl.quarantinedUids, ...selectedUids])) },
                  `Batch quarantined ${selectedUids.length} users`
                );
                setSelectedUids([]);
              }}
              className="px-2 py-1 rounded bg-amber-600 text-[10px]"
            >
              Quarantine
            </button>
            <button
              onClick={async () => {
                for (const uid of selectedUids) {
                  const u = users.find((x) => x.uid === uid);
                  if (u) await suspendUser(me, u, 'Batch moderation suspend', false, 86400_000);
                }
                setSelectedUids([]);
                onToast('Batch suspended (24h)');
              }}
              className="px-2 py-1 rounded bg-rose-600 text-[10px]"
            >
              Suspend 24h
            </button>
            <button onClick={() => setSelectedUids([])} className="px-2 py-1 rounded bg-slate-700 text-[10px]">
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Group Deep Freeze & Force Dissolve */}
      {groups.length > 0 && (
        <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
          <p className="font-semibold flex items-center gap-1.5">
            <Snowflake className="w-3.5 h-3.5 text-sky-500" /> Group Deep Freeze &amp; Nuke
          </p>
          {groups.map((g) => {
            const frozen = superControl.frozenGroupIds.includes(g.id);
            return (
              <div key={g.id} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-900">
                <span className="truncate font-medium">{g.title || 'Group'}</span>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={async () => {
                      await adminUpdateGroup(me, g, { adminsOnlyMessaging: !frozen });
                      await onPatchSuper(
                        {
                          frozenGroupIds: frozen
                            ? superControl.frozenGroupIds.filter((id) => id !== g.id)
                            : [...superControl.frozenGroupIds, g.id],
                        },
                        `${frozen ? 'Thawed' : 'DEEP FROZE'} group "${g.title}"`
                      );
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-medium ${frozen ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}
                  >
                    {frozen ? 'Thaw' : 'Freeze'}
                  </button>
                  <button
                    onClick={async () => {
                      await adminDeleteGroup(me, g.id, g.title);
                      onToast(`Force-dissolved "${g.title}"`);
                    }}
                    className="px-2 py-1 rounded bg-rose-600 text-white text-[10px]"
                  >
                    Dissolve
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Per-user Iron-Fist Controls */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold flex items-center gap-1.5">
            <Skull className="w-3.5 h-3.5 text-rose-600" /> Enforcement Controls
          </p>
          <input
            value={probationTag}
            onChange={(e) => setProbationTag(e.target.value.slice(0, 16))}
            placeholder="Tag text"
            className="w-24 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px]"
          />
        </div>
        <input
          value={detentionMsg}
          onChange={(e) => setDetentionMsg(e.target.value.slice(0, 180))}
          placeholder="Detention warning text..."
          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
        />

        {targets.map((u) => {
          const strikes = superControl.strikesByUid[u.uid] || 0;
          const slow = superControl.slowModeSecByUid[u.uid] || 0;
          const isGhost = superControl.quarantinedUids.includes(u.uid);
          const isTextOnly = superControl.textOnlyUids.includes(u.uid);
          const isMediaOff = superControl.mediaBlackoutUids.includes(u.uid);
          const isAppealBanned = superControl.appealBlacklistedUids.includes(u.uid);
          const tier = superControl.tierByUid[u.uid] || 'free';
          const trust = superControl.trustOverrideByUid[u.uid] || 'new';
          const inDetention = Boolean(superControl.detentionByUid[u.uid]);

          return (
            <div key={u.uid} className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                  <input type="checkbox" checked={selectedUids.includes(u.uid)} onChange={() => toggleSelect(u.uid)} className="accent-teal-700" />
                  <span className="font-semibold truncate">{u.displayName}</span>
                </label>
                <span className="text-[10px] font-mono text-rose-600 shrink-0">Strikes: {strikes}</span>
              </div>

              <div className="grid grid-cols-3 gap-1 text-[10px]">
                <select
                  value={tier}
                  onChange={(e) =>
                    onPatchSuper({ tierByUid: { ...superControl.tierByUid, [u.uid]: e.target.value as UserTier } }, `Set ${u.displayName} tier to ${e.target.value}`)
                  }
                  className="px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800"
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="vip">VIP</option>
                  <option value="team">Team</option>
                </select>
                <select
                  value={trust}
                  onChange={(e) =>
                    onPatchSuper({ trustOverrideByUid: { ...superControl.trustOverrideByUid, [u.uid]: e.target.value as TrustTier } }, `Set ${u.displayName} trust to ${e.target.value}`)
                  }
                  className="px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800"
                >
                  <option value="new">New</option>
                  <option value="trusted">Trusted</option>
                  <option value="flagged">Flagged</option>
                </select>
                <select
                  value={slow}
                  onChange={(e) =>
                    onPatchSuper({ slowModeSecByUid: { ...superControl.slowModeSecByUid, [u.uid]: Number(e.target.value) } }, `Set slow mode ${e.target.value}s for ${u.displayName}`)
                  }
                  className="px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800"
                >
                  <option value={0}>No slow</option>
                  <option value={60}>60s trap</option>
                  <option value={300}>5m trap</option>
                  <option value={1800}>30m trap</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1 text-[10px]">
                <button onClick={() => issueStrike(u)} className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-medium">
                  +1 Strike
                </button>
                <button
                  onClick={() =>
                    onPatchSuper(
                      { quarantinedUids: isGhost ? superControl.quarantinedUids.filter((id) => id !== u.uid) : [...superControl.quarantinedUids, u.uid] },
                      `${isGhost ? 'Un-ghosted' : 'Ghost shadowbanned'} ${u.displayName}`
                    )
                  }
                  className={`px-2 py-1 rounded border ${isGhost ? 'bg-slate-800 text-white border-slate-800' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  {isGhost ? 'Ghosted' : 'Ghost'}
                </button>
                <button
                  onClick={() =>
                    onPatchSuper(
                      { textOnlyUids: isTextOnly ? superControl.textOnlyUids.filter((id) => id !== u.uid) : [...superControl.textOnlyUids, u.uid] },
                      `${isTextOnly ? 'Lifted text-only' : 'Text-only penalty'} for ${u.displayName}`
                    )
                  }
                  className={`px-2 py-1 rounded border ${isTextOnly ? 'bg-orange-600 text-white border-orange-600' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  Text-Only
                </button>
                <button
                  onClick={() =>
                    onPatchSuper(
                      { mediaBlackoutUids: isMediaOff ? superControl.mediaBlackoutUids.filter((id) => id !== u.uid) : [...superControl.mediaBlackoutUids, u.uid] },
                      `Media blackout toggled for ${u.displayName}`
                    )
                  }
                  className={`px-2 py-1 rounded border ${isMediaOff ? 'bg-rose-700 text-white border-rose-700' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  No Media
                </button>
                <button
                  onClick={() => {
                    const next = { ...superControl.detentionByUid };
                    if (inDetention) delete next[u.uid];
                    else next[u.uid] = { message: detentionMsg, seconds: 30, requiredPhrase: 'I agree to follow the rules' };
                    onPatchSuper({ detentionByUid: next }, `${inDetention ? 'Released' : 'Placed in detention:'} ${u.displayName}`);
                  }}
                  className={`px-2 py-1 rounded border ${inDetention ? 'bg-purple-700 text-white border-purple-700' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  {inDetention ? 'Release' : 'Detention'}
                </button>
                <button
                  onClick={() =>
                    onPatchSuper(
                      { probationTagByUid: { ...superControl.probationTagByUid, [u.uid]: superControl.probationTagByUid[u.uid] ? '' : probationTag || 'Probation' } },
                      `Toggled probation tag for ${u.displayName}`
                    )
                  }
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                >
                  Tag
                </button>
                <button
                  onClick={() =>
                    onPatchSuper(
                      { forceSignOutByUid: { ...superControl.forceSignOutByUid, [u.uid]: Date.now() } },
                      `Forced sign-out on ${u.displayName}`
                    )
                  }
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                >
                  <LogOut className="w-2.5 h-2.5" /> Kick
                </button>
                <button
                  onClick={() =>
                    onPatchSuper(
                      {
                        appealBlacklistedUids: isAppealBanned
                          ? superControl.appealBlacklistedUids.filter((id) => id !== u.uid)
                          : [...superControl.appealBlacklistedUids, u.uid],
                      },
                      `Appeal blacklist toggled for ${u.displayName}`
                    )
                  }
                  className={`px-2 py-1 rounded border ${isAppealBanned ? 'bg-rose-900 text-white border-rose-900' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  No Appeal
                </button>
                <button
                  onClick={async () => {
                    const mine = statuses.filter((s) => s.authorUid === u.uid);
                    for (const s of mine) await adminDeleteStatus(me, s.id, u.displayName);
                    await onPatchSuper(
                      { statusFrozenUntilByUid: { ...superControl.statusFrozenUntilByUid, [u.uid]: Date.now() + 7 * 86400_000 } },
                      `Purged ${mine.length} statuses & froze ${u.displayName} (7d)`
                    );
                    onToast(`Purged ${mine.length} statuses`);
                  }}
                  className="px-2 py-1 rounded border border-amber-400 text-amber-700 dark:text-amber-300"
                >
                  Purge Status
                </button>
                {isSuperAdmin && (
                  <button
                    onClick={() => nuclearBan(u)}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-rose-700 hover:bg-rose-800 text-white font-semibold"
                  >
                    <Flame className="w-2.5 h-2.5" /> Nuclear Ban
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Dry-run inactive account preview + Co-admin veto history */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Inactive Sweep (Dry Run)</span>
          <button
            onClick={() => {
              const stale = users.filter((u) => !u.isOnline).length;
              setInactivePreviewCount(stale);
              onToast(`Dry run found ${stale} offline accounts (no users removed).`);
            }}
            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
          >
            Preview count
          </button>
        </div>
        {inactivePreviewCount !== null && (
          <p className="text-[10px] text-slate-500">
            {inactivePreviewCount} currently offline accounts (safe dry-run only; review individually above).
          </p>
        )}
      </div>

      {isSuperAdmin && superControl.vetoHistory.length > 0 && (
        <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1">
          <p className="font-semibold text-[11px]">Central Head Veto Log</p>
          {superControl.vetoHistory.slice(0, 5).map((v) => (
            <p key={v.id} className="text-[10px] text-slate-500">
              Vetoed &ldquo;{v.targetAction}&rdquo; by {v.actorName}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 5. Operations, Analytics, Incident Page, Audit Seal & Impersonate UI ────
export function SuperOpsTab({
  users,
  groups,
  statuses,
  auditLogs,
  superControl,
  onPatchSuper,
  onPreviewMode,
  onToast,
}: TabCommonProps) {
  const [incTitle, setIncTitle] = useState('');
  const [incNote, setIncNote] = useState('');
  const [sealStatus, setSealStatus] = useState<string>('');

  const missingKeys = users.filter((u) => !u.publicKeyJwk?.x || !u.keyFingerprint).length;

  return (
    <div className="space-y-4 text-xs">
      {/* Analytics */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-teal-600" /> Aggregate Platform Metrics
        </p>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900">
            <p className="font-display font-bold text-base tabular-nums">{users.length}</p>
            <p className="text-[10px] text-slate-400">Users</p>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900">
            <p className="font-display font-bold text-base tabular-nums">{groups.length}</p>
            <p className="text-[10px] text-slate-400">Groups</p>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900">
            <p className="font-display font-bold text-base tabular-nums">{statuses.length}</p>
            <p className="text-[10px] text-slate-400">Stories</p>
          </div>
        </div>
        <p className="text-[10px] text-slate-400 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Crypto safety audit: {missingKeys === 0 ? 'All user public keys valid' : `${missingKeys} missing key(s)`}
        </p>
      </div>

      {/* Read-Only Impersonate UI Preview */}
      {onPreviewMode && (
        <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
          <p className="font-semibold flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-indigo-500" /> Preview UI As Role (Read-Only)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(['none', 'new', 'beta', 'shadow', 'suspended'] as const).map((m) => (
              <button
                key={m}
                onClick={() => onPreviewMode(m)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] capitalize hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {m === 'none' ? 'Exit preview' : m}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Incident Page Builder */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> Incident Page Builder
        </p>
        <input value={incTitle} onChange={(e) => setIncTitle(e.target.value.slice(0, 80))} placeholder="Incident title..." className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
        <input value={incNote} onChange={(e) => setIncNote(e.target.value.slice(0, 180))} placeholder="Status note..." className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]" />
        <button
          disabled={!incTitle.trim()}
          onClick={() => {
            onPatchSuper(
              {
                incidents: [
                  { id: `${Date.now()}`, title: incTitle.trim(), status: 'investigating' as const, note: incNote.trim(), updatedAtMs: Date.now() },
                  ...superControl.incidents,
                ].slice(0, 15),
              },
              `Posted incident "${incTitle.trim()}"`
            );
            setIncTitle('');
            setIncNote('');
          }}
          className="w-full py-1.5 rounded-lg bg-amber-600 disabled:opacity-40 text-white text-[11px] font-medium"
        >
          Publish Incident
        </button>
        {superControl.incidents.map((inc) => (
          <div key={inc.id} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2 text-[10px]">
            <div className="min-w-0">
              <p className="font-semibold truncate">{inc.title}</p>
              <p className="text-slate-500 capitalize">{inc.status}</p>
            </div>
            <button
              onClick={() =>
                onPatchSuper(
                  {
                    incidents: superControl.incidents.map((x) =>
                      x.id === inc.id ? { ...x, status: x.status === 'investigating' ? 'identified' : 'resolved', updatedAtMs: Date.now() } : x
                    ),
                  },
                  `Updated incident "${inc.title}"`
                )
              }
              className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 shrink-0"
            >
              Advance
            </button>
          </div>
        ))}
      </div>

      {/* Tamper-Evident Audit Hash Chain + Compliance Export */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <p className="font-semibold flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-teal-600" /> Audit Seal &amp; Compliance Export
        </p>
        <div className="flex gap-2">
          <button
            onClick={async () => {
              const seal = await computeAuditSealHash(auditLogs);
              await onPatchSuper({ auditSealHash: seal }, `Sealed audit log hash ${seal}`);
              setSealStatus(`Verified Seal: ${seal}`);
              onToast('Audit hash chain sealed!');
            }}
            className="flex-1 py-1.5 rounded-lg bg-teal-700 text-white text-[11px] font-medium"
          >
            Seal Audit Hash
          </button>
          <button
            onClick={() => {
              exportComplianceJson({
                exportedAt: new Date().toISOString(),
                auditSealHash: superControl.auditSealHash,
                userCount: users.length,
                groupCount: groups.length,
                quarantinedCount: superControl.quarantinedUids.length,
                auditLogs,
              });
              onToast('Compliance JSON exported');
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
          >
            <Download className="w-3 h-3" /> JSON
          </button>
        </div>
        {(sealStatus || superControl.auditSealHash) && (
          <p className="font-mono text-[10px] text-slate-500 break-all">
            {sealStatus || `Current Seal: ${superControl.auditSealHash}`}
          </p>
        )}
      </div>
    </div>
  );
}
