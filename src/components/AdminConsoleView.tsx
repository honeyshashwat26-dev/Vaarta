import { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Activity,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Download,
  Flag,
  FlaskConical,
  History,
  Lock,
  Megaphone,
  Pin,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Tag,
  Terminal,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  adminDeleteGroup,
  adminDeleteStatus,
  adminUpdateGroup,
  archiveAnnouncement,
  assignAdminRole,
  deleteAnnouncement,
  exportAuditLogsCsv,
  liftShadowLimit,
  liftSuspension,
  publishAnnouncement,
  removeUserBadge,
  resetUserProfile,
  resolveBanAppeal,
  resolveReport,
  revokeCoAdmin,
  sanitizePlatformConfig,
  setShadowLimit,
  setUserBadge,
  suspendUser,
  unverifyUser,
  updatePlatformConfig,
  verifyUser,
} from '../lib/adminService';
import { formatRelativeTime } from '../lib/mediaUtils';
import type {
  AbuseReport,
  AdminRecord,
  AdminRole,
  Announcement,
  AuditLog,
  BadgeColor,
  BanAppeal,
  Chat,
  ConfigHistoryEntry,
  EventTheme,
  PlatformConfig,
  ShadowLimitRecord,
  StatusUpdate,
  SuperAdminControl,
  SuspensionRecord,
  SystemStatusLevel,
  UserBadge,
  UserProfile,
} from '../types/chat';
import { Avatar } from './Avatar';
import { BADGE_COLOR_OPTIONS, BADGE_PRESETS, BadgeTag } from './BadgeTag';
import {
  SuperEnforceTab,
  SuperGrowthTab,
  SuperKillSwitchTab,
  SuperOpsTab,
  SuperSecurityTab,
} from './SuperAdminTabs';

interface AdminConsoleViewProps {
  me: UserProfile;
  adminRole: AdminRole;
  users: UserProfile[];
  statuses: StatusUpdate[];
  announcements: Announcement[];
  platformConfig: PlatformConfig;
  superControl: SuperAdminControl;
  verifiedUids: Set<string>;
  badgesByUid?: Map<string, UserBadge>;
  onPatchSuper: (patch: Partial<SuperAdminControl>, summary: string) => Promise<void>;
  onOpenCommandPalette?: () => void;
  onPreviewMode?: (mode: 'none' | 'new' | 'beta' | 'shadow' | 'suspended') => void;
  onToast: (msg: string) => void;
}

type AdminSection =
  | 'overview'
  | 'users'
  | 'mod'
  | 'groups'
  | 'access'
  | 'lab'
  | 'broadcasts'
  | 'audit'
  | 'security'
  | 'kills'
  | 'growth'
  | 'enforce'
  | 'ops';

const DURATION_OPTIONS = [
  { label: '1 hour', ms: 3600000 },
  { label: '24 hours', ms: 86400000 },
  { label: '7 days', ms: 604800000 },
  { label: 'Permanent', ms: 0 },
];

export function AdminConsoleView({
  me,
  adminRole,
  users,
  statuses,
  announcements,
  platformConfig,
  superControl,
  verifiedUids,
  badgesByUid,
  onPatchSuper,
  onOpenCommandPalette,
  onPreviewMode,
  onToast,
}: AdminConsoleViewProps) {
  const isSuperAdmin = adminRole === 'super_admin';
  const isOpsAdmin = adminRole === 'super_admin' || adminRole === 'admin';

  const [section, setSection] = useState<AdminSection>('overview');
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [suspensions, setSuspensions] = useState<SuspensionRecord[]>([]);
  const [shadowLimits, setShadowLimits] = useState<ShadowLimitRecord[]>([]);
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [appeals, setAppeals] = useState<BanAppeal[]>([]);
  const [groups, setGroups] = useState<Chat[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [configHistory, setConfigHistory] = useState<ConfigHistoryEntry[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [suspendReasonByUid, setSuspendReasonByUid] = useState<Record<string, string>>({});
  const [suspendDurByUid, setSuspendDurByUid] = useState<Record<string, number>>({});
  const [badgeEditorUid, setBadgeEditorUid] = useState<string | null>(null);
  const [badgeLabelDraft, setBadgeLabelDraft] = useState('');
  const [badgeColorDraft, setBadgeColorDraft] = useState<BadgeColor>('teal');

  const [groupTitleDraft, setGroupTitleDraft] = useState<Record<string, string>>({});
  const [groupTransferUid, setGroupTransferUid] = useState<Record<string, string>>({});

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSeverity, setAnnSeverity] = useState<'info' | 'warning' | 'security'>('info');

  // Drafts for Access & Limits
  const [allowlistText, setAllowlistText] = useState(platformConfig.allowlistEmails.join(', '));
  const [blocklistText, setBlocklistText] = useState(platformConfig.blocklistEmails.join(', '));
  const [reservedText, setReservedText] = useState(platformConfig.reservedHandles.join(', '));
  const [maxGroupMembers, setMaxGroupMembers] = useState(platformConfig.maxGroupMembers);
  const [maxMediaSizeKb, setMaxMediaSizeKb] = useState(platformConfig.maxMediaSizeKb);
  const [maxVoiceDurationSec, setMaxVoiceDurationSec] = useState(platformConfig.maxVoiceDurationSec);
  const [defaultDisappearing, setDefaultDisappearing] = useState(platformConfig.defaultDisappearingHours);
  const [signupMode, setSignupMode] = useState<'open' | 'invite_only'>(platformConfig.signupMode);

  // Drafts for Lab & Experience
  const [eventTheme, setEventTheme] = useState<EventTheme>(platformConfig.eventTheme || 'none');
  const [eventBannerText, setEventBannerText] = useState(platformConfig.eventBannerText || '');
  const [welcomeTitle, setWelcomeTitle] = useState(platformConfig.welcomeTitle || 'Welcome to Vaarta');
  const [welcomeMessage, setWelcomeMessage] = useState(platformConfig.welcomeMessage || '');
  const [autoModThreshold, setAutoModThreshold] = useState(platformConfig.autoModReportThreshold || 3);
  const [systemStatus, setSystemStatus] = useState<SystemStatusLevel>(platformConfig.systemStatus || 'operational');
  const [systemStatusNote, setSystemStatusNote] = useState(platformConfig.systemStatusNote || '');
  const [changelogText, setChangelogText] = useState(platformConfig.changelogText || '');

  useEffect(() => {
    setAllowlistText(platformConfig.allowlistEmails.join(', '));
    setBlocklistText(platformConfig.blocklistEmails.join(', '));
    setReservedText(platformConfig.reservedHandles.join(', '));
    setMaxGroupMembers(platformConfig.maxGroupMembers);
    setMaxMediaSizeKb(platformConfig.maxMediaSizeKb);
    setMaxVoiceDurationSec(platformConfig.maxVoiceDurationSec);
    setDefaultDisappearing(platformConfig.defaultDisappearingHours);
    setSignupMode(platformConfig.signupMode);
    setEventTheme(platformConfig.eventTheme || 'none');
    setEventBannerText(platformConfig.eventBannerText || '');
    setWelcomeTitle(platformConfig.welcomeTitle || 'Welcome to Vaarta');
    setWelcomeMessage(platformConfig.welcomeMessage || '');
    setAutoModThreshold(platformConfig.autoModReportThreshold || 3);
    setSystemStatus(platformConfig.systemStatus || 'operational');
    setSystemStatusNote(platformConfig.systemStatusNote || '');
    setChangelogText(platformConfig.changelogText || '');
  }, [
    platformConfig.signupMode,
    platformConfig.maxGroupMembers,
    platformConfig.maxMediaSizeKb,
    platformConfig.maxVoiceDurationSec,
    platformConfig.defaultDisappearingHours,
    platformConfig.allowlistEmails.length,
    platformConfig.blocklistEmails.length,
    platformConfig.reservedHandles.length,
    platformConfig.eventTheme,
    platformConfig.eventBannerText,
    platformConfig.welcomeTitle,
    platformConfig.welcomeMessage,
    platformConfig.autoModReportThreshold,
    platformConfig.systemStatus,
    platformConfig.systemStatusNote,
    platformConfig.changelogText,
  ]);

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'admins'), where('role', 'in', ['super_admin', 'admin', 'moderator']), limit(50)),
      (snap) => setAdmins(snap.docs.map((d) => d.data() as AdminRecord)),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'suspensions'), where('active', 'in', [true, false]), limit(50)),
      (snap) => setSuspensions(snap.docs.map((d) => d.data() as SuspensionRecord)),
      () => {}
    );
    const u3 = onSnapshot(
      query(collection(db, 'shadowLimits'), where('active', 'in', [true, false]), limit(50)),
      (snap) => setShadowLimits(snap.docs.map((d) => d.data() as ShadowLimitRecord)),
      () => {}
    );
    const u4 = onSnapshot(
      query(collection(db, 'reports'), where('status', 'in', ['open', 'resolved', 'dismissed']), limit(50)),
      (snap) => setReports(snap.docs.map((d) => d.data() as AbuseReport).sort((a, b) => b.createdAtMs - a.createdAtMs)),
      () => {}
    );
    const u5 = onSnapshot(
      query(collection(db, 'appeals'), where('status', 'in', ['open', 'approved', 'denied']), limit(50)),
      (snap) => setAppeals(snap.docs.map((d) => d.data() as BanAppeal).sort((a, b) => b.createdAtMs - a.createdAtMs)),
      () => {}
    );
    const u6 = onSnapshot(
      query(collection(db, 'chats'), where('type', '==', 'group'), limit(50)),
      (snap) => setGroups(snap.docs.map((d) => d.data() as Chat)),
      () => {}
    );
    const u7 = onSnapshot(
      query(collection(db, 'auditLogs'), where('createdAtMs', '>', 0), orderBy('createdAtMs', 'desc'), limit(60)),
      (snap) => setAuditLogs(snap.docs.map((d) => d.data() as AuditLog)),
      () => {}
    );
    const u8 = onSnapshot(
      query(collection(db, 'configHistory'), where('createdAtMs', '>', 0), orderBy('createdAtMs', 'desc'), limit(25)),
      (snap) => setConfigHistory(snap.docs.map((d) => d.data() as ConfigHistoryEntry)),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
    };
  }, []);

  const roleByUid = new Map<string, AdminRole>();
  admins.forEach((a) => roleByUid.set(a.uid, a.role));

  const now = Date.now();
  const activeSuspensionByUid = new Map<string, SuspensionRecord>();
  suspensions.forEach((s) => {
    if (s.active && (s.expiresAtMs === 0 || !s.expiresAtMs || s.expiresAtMs > now)) {
      activeSuspensionByUid.set(s.uid, s);
    }
  });
  const shadowLimitedUidSet = new Set(shadowLimits.filter((s) => s.active).map((s) => s.uid));
  const onlineCount = users.filter((u) => u.isOnline).length;
  const openReports = reports.filter((r) => r.status === 'open');
  const openAppeals = appeals.filter((a) => a.status === 'open');
  const activeStatuses = statuses.filter((s) => s.expiresAtMs > now);

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.displayName.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q);
  });

  const saveConfigPatch = async (
    patch: Partial<Omit<PlatformConfig, 'updatedBy' | 'updatedAt'>>,
    summary: string
  ) => {
    const previous = sanitizePlatformConfig(platformConfig);
    const next = sanitizePlatformConfig({ ...previous, ...patch });
    await updatePlatformConfig(me, next, summary, previous);
    onToast('Platform governance updated');
  };

  const handleTogglePanicLockdown = async () => {
    if (!platformConfig.panicLockdown) {
      await saveConfigPatch(
        {
          panicLockdown: true,
          maintenanceMode: true,
          signupMode: 'invite_only',
          allowStatusPosting: false,
          allowGroupCreation: false,
          allowCalls: false,
          systemStatus: 'upgrade',
          systemStatusNote: 'Emergency lockdown active. New sign-ups, calls, groups, and statuses are temporarily paused.',
        },
        'ACTIVATED Emergency Panic Lockdown'
      );
    } else {
      const prior = configHistory.find((h) => !h.snapshot.panicLockdown)?.snapshot;
      if (prior) {
        await updatePlatformConfig(me, prior, 'Lifted Panic Lockdown (restored prior snapshot)', sanitizePlatformConfig(platformConfig));
        onToast('Panic Lockdown lifted and previous settings restored');
      } else {
        await saveConfigPatch(
          {
            panicLockdown: false,
            maintenanceMode: false,
            signupMode: 'open',
            allowStatusPosting: true,
            allowGroupCreation: true,
            allowCalls: true,
            systemStatus: 'operational',
            systemStatusNote: 'All messaging, status, and calling services are running normally.',
          },
          'Lifted Emergency Panic Lockdown'
        );
      }
    }
  };

  const autoModAlerts = platformConfig.autoModEnabled
    ? Array.from(
        openReports.reduce((map, r) => {
          const key = `${r.targetType}:${r.targetId}`;
          const prev = map.get(key) || {
            targetType: r.targetType,
            targetId: r.targetId,
            targetLabel: r.targetLabel,
            count: 0,
          };
          prev.count += 1;
          map.set(key, prev);
          return map;
        }, new Map<string, { targetType: AbuseReport['targetType']; targetId: string; targetLabel: string; count: number }>())
      )
        .map(([, v]) => v)
        .filter((v) => v.count >= (platformConfig.autoModReportThreshold || 3))
        .sort((a, b) => b.count - a.count)
    : [];

  const filteredAuditLogs = auditLogs.filter((l) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.targetLabel.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q)
    );
  });

  const roleLabel =
    adminRole === 'super_admin'
      ? 'Central Head (Super Admin)'
      : adminRole === 'admin'
        ? 'Operations Admin'
        : 'Moderator (Reports & Statuses)';

  const sections: { id: AdminSection; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: 'Users' },
    { id: 'mod', label: 'Mod' },
    { id: 'enforce', label: 'Enforce' },
    { id: 'groups', label: 'Groups' },
    ...(isOpsAdmin ? [{ id: 'security' as const, label: 'Security' }] : []),
    ...(isOpsAdmin ? [{ id: 'kills' as const, label: 'Switches' }] : []),
    ...(isOpsAdmin ? [{ id: 'growth' as const, label: 'Growth' }] : []),
    ...(isOpsAdmin ? [{ id: 'access' as const, label: 'Access' }] : []),
    ...(isOpsAdmin ? [{ id: 'lab' as const, label: 'Lab' }] : []),
    ...(isOpsAdmin ? [{ id: 'broadcasts' as const, label: 'Alerts' }] : []),
    { id: 'ops', label: 'Ops' },
    { id: 'audit', label: 'Log' },
  ];

  const userTotalForBar = Math.max(1, users.length);

  if (superControl.adminPanelLocked && !isSuperAdmin) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-[#111A1D]">
        <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mb-3">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Admin Console Locked
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-xs">
          The Central Head has temporarily locked co-admin and moderator access to the console.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#111A1D]">
      <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              Admin Console
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{roleLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenCommandPalette && (
              <button
                onClick={onOpenCommandPalette}
                title="Command Palette (Ctrl/Cmd + Shift + A)"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Terminal className="w-3.5 h-3.5" />
              </button>
            )}
            {(openReports.length > 0 || openAppeals.length > 0) && (
              <button
                onClick={() => setSection('mod')}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 tabular-nums"
              >
                {openReports.length + openAppeals.length} pending
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto vaarta-scroll pb-0.5">
          {sections.map((t) => (
            <button
              key={t.id}
              onClick={() => setSection(t.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 vaarta-press ${
                section === t.id
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div key={section} className="flex-1 overflow-y-auto vaarta-scroll p-4 space-y-5 vaarta-chat-enter">
        {section === 'overview' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Registered users</p>
                <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {users.length}
                </p>
                <p className="text-[11px] text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                  {onlineCount} online · {verifiedUids.size} verified
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Groups &amp; stories</p>
                <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {groups.length}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                  {activeStatuses.length} active statuses
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Restricted accounts</p>
                <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {activeSuspensionByUid.size}
                </p>
                <p className="text-[11px] text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {shadowLimitedUidSet.size} shadow-limited
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Moderation queue</p>
                <p className="font-display text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                  {openReports.length + openAppeals.length}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                  {openReports.length} reports · {openAppeals.length} appeals
                </p>
              </div>
            </div>

            {/* Live Account Health Breakdown */}
            <section className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Account analytics
              </h3>
              {[
                { label: 'Online now', count: onlineCount, color: 'bg-emerald-500' },
                { label: 'Verified badges', count: verifiedUids.size, color: 'bg-teal-600' },
                { label: 'Shadow-limited', count: shadowLimitedUidSet.size, color: 'bg-amber-500' },
                { label: 'Suspended', count: activeSuspensionByUid.size, color: 'bg-rose-500' },
              ].map((row) => {
                const pct = Math.round((row.count / userTotalForBar) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">{row.label}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </section>

            {isOpsAdmin && (
              <>
                <section className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Quick platform controls
                  </h3>
                  {(
                    [
                      { key: 'maintenanceMode', label: 'Maintenance notice banner' },
                      { key: 'allowStatusPosting', label: 'Allow new status updates' },
                      { key: 'allowGroupCreation', label: 'Allow creating new groups' },
                      { key: 'allowCalls', label: 'Allow voice & video calls' },
                    ] as const
                  ).map(({ key, label }) => (
                    <label key={key} className="flex items-center justify-between gap-3 cursor-pointer text-sm">
                      <span className="text-slate-800 dark:text-slate-200">{label}</span>
                      <input
                        type="checkbox"
                        checked={platformConfig[key]}
                        onChange={() =>
                          saveConfigPatch(
                            { [key]: !platformConfig[key] },
                            `Toggled ${label} to ${!platformConfig[key] ? 'ON' : 'OFF'}`
                          )
                        }
                        className="w-4 h-4 accent-teal-700"
                      />
                    </label>
                  ))}

                  <label className="flex items-center justify-between gap-3 text-sm pt-1">
                    <span className="text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Live server status
                    </span>
                    <select
                      value={platformConfig.systemStatus}
                      onChange={(e) =>
                        saveConfigPatch(
                          { systemStatus: e.target.value as SystemStatusLevel },
                          `Changed server status to ${e.target.value}`
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                    >
                      <option value="operational">Operational</option>
                      <option value="degraded_calls">Degraded Calls</option>
                      <option value="upgrade">Upgrade Notice</option>
                    </select>
                  </label>
                </section>

                {/* Emergency Panic Lockdown */}
                <section
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    platformConfig.panicLockdown
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800'
                      : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Zap className={`w-3.5 h-3.5 ${platformConfig.panicLockdown ? 'text-rose-600' : 'text-amber-600'}`} />
                        {platformConfig.panicLockdown ? 'Panic Lockdown ACTIVE' : 'Emergency Panic Lockdown'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {platformConfig.panicLockdown
                          ? 'Sign-ups are invite-only and calls, groups, and statuses are frozen. Restore prior snapshot anytime.'
                          : 'One click switches to invite-only, pauses calls, groups & statuses, and snapshots settings for instant restore.'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleTogglePanicLockdown}
                    className={`w-full py-2 rounded-xl text-xs font-semibold transition-colors ${
                      platformConfig.panicLockdown
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-rose-600 hover:bg-rose-700 text-white'
                    }`}
                  >
                    {platformConfig.panicLockdown ? 'Lift Lockdown & Restore Settings' : 'Activate Panic Lockdown'}
                  </button>
                </section>
              </>
            )}

            <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/70 dark:border-teal-900/70 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2.5 leading-relaxed">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-teal-700 dark:text-teal-400" />
              <span>
                <strong>E2EE Privacy Guarantee:</strong> Admin rights govern accounts, roles, limits, public statuses, group metadata, and announcements — never private encrypted message contents.
              </span>
            </div>
          </>
        )}

        {section === 'users' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs"
              />
            </div>

            {filteredUsers.map((u) => {
              const isSelf = u.uid === me.uid;
              const targetRole = roleByUid.get(u.uid);
              const isTargetSuperAdmin = targetRole === 'super_admin';
              const activeSusp = !isTargetSuperAdmin ? activeSuspensionByUid.get(u.uid) : undefined;
              const isShadow = !isTargetSuperAdmin && shadowLimitedUidSet.has(u.uid);
              const isVerified = verifiedUids.has(u.uid);
              const badge = badgesByUid?.get(u.uid);
              const isBeta = platformConfig.betaUids.includes(u.uid);
              const suspLabel = activeSusp
                ? activeSusp.expiresAtMs > 0
                  ? `Suspended until ${new Date(activeSusp.expiresAtMs).toLocaleDateString()}`
                  : 'Suspended'
                : '';

              return (
                <div
                  key={u.uid}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={u.displayName} color={u.avatarColor} photoUrl={u.photoUrl} size="sm" online={u.isOnline} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1 flex-wrap">
                        <span className="truncate">{u.displayName}</span>
                        {isVerified && <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />}
                        {badge && <BadgeTag badge={badge} />}
                        {isSelf && <span className="text-[11px] text-slate-400 font-normal">(You)</span>}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        @{u.handle} · {u.isOnline ? 'Online' : 'Offline'}
                        {isTargetSuperAdmin
                          ? ' · Central Head'
                          : targetRole === 'admin'
                            ? ' · Ops Admin'
                            : targetRole === 'moderator'
                              ? ' · Moderator'
                              : ''}
                        {isBeta ? ' · Beta' : ''}
                        {isShadow ? ' · Shadow-limited' : ''}
                        {suspLabel ? ` · ${suspLabel}` : ''}
                      </p>
                    </div>
                  </div>

                  {!isSelf && isTargetSuperAdmin && (
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5 text-[11px] text-teal-700 dark:text-teal-400">
                      <Shield className="w-3.5 h-3.5" />
                      <span>Protected · Central Head cannot be suspended or modified</span>
                    </div>
                  )}

                  {!isSelf && !isTargetSuperAdmin && isOpsAdmin && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isSuperAdmin && (
                          <select
                            value={targetRole || 'member'}
                            onChange={async (e) => {
                              const val = e.target.value;
                              if (val === 'member') {
                                if (targetRole) {
                                  await revokeCoAdmin(me, u.uid, u.displayName);
                                  onToast(`Revoked admin role from ${u.displayName}`);
                                }
                              } else {
                                await assignAdminRole(me, u, val as 'admin' | 'moderator');
                                onToast(`${u.displayName} set as ${val === 'admin' ? 'Ops Admin' : 'Moderator'}`);
                              }
                            }}
                            aria-label="Admin role"
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium"
                          >
                            <option value="member">Member</option>
                            <option value="moderator">Moderator</option>
                            <option value="admin">Ops Admin</option>
                          </select>
                        )}

                        <button
                          onClick={async () => {
                            if (isVerified) {
                              await unverifyUser(me, u.uid, u.displayName);
                              onToast(`Removed badge from ${u.displayName}`);
                            } else {
                              await verifyUser(me, u);
                              onToast(`Verified ${u.displayName}`);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          {isVerified ? 'Unverify' : 'Verify'}
                        </button>

                        <button
                          onClick={async () => {
                            if (isShadow) {
                              await liftShadowLimit(me, u.uid, u.displayName);
                              onToast(`Removed shadow limit from ${u.displayName}`);
                            } else {
                              await setShadowLimit(me, u, 'Rate limited for moderation', isTargetSuperAdmin);
                              onToast(`Shadow-limited ${u.displayName}`);
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium ${
                            isShadow
                              ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {isShadow ? 'Unlimit' : 'Shadow limit'}
                        </button>

                        <button
                          onClick={async () => {
                            await resetUserProfile(me, u, isTargetSuperAdmin);
                            onToast(`Reset profile for @${u.handle}`);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                          title="Reset offensive display name and bio"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset profile
                        </button>

                        <button
                          onClick={async () => {
                            const nextBeta = isBeta
                              ? platformConfig.betaUids.filter((id) => id !== u.uid)
                              : Array.from(new Set([...platformConfig.betaUids, u.uid]));
                            await saveConfigPatch(
                              { betaUids: nextBeta },
                              isBeta ? `Removed ${u.displayName} from Beta` : `Added ${u.displayName} to Beta`
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium ${
                            isBeta
                              ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <FlaskConical className="w-3 h-3" />
                          {isBeta ? 'Beta ON' : 'Beta'}
                        </button>

                        <button
                          onClick={() => {
                            if (badgeEditorUid === u.uid) {
                              setBadgeEditorUid(null);
                            } else {
                              setBadgeEditorUid(u.uid);
                              setBadgeLabelDraft(badge?.label || '');
                              setBadgeColorDraft(badge?.color || 'teal');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Tag className="w-3 h-3 text-amber-600" />
                          Badge
                        </button>
                      </div>

                      {badgeEditorUid === u.uid && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex flex-wrap gap-1">
                            {BADGE_PRESETS.map((p) => (
                              <button
                                key={p.label}
                                onClick={() => {
                                  setBadgeLabelDraft(p.label);
                                  setBadgeColorDraft(p.color);
                                }}
                                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] hover:border-teal-500"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              value={badgeLabelDraft}
                              onChange={(e) => setBadgeLabelDraft(e.target.value.slice(0, 24))}
                              placeholder="Custom badge title..."
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-[11px]"
                            />
                            <select
                              value={badgeColorDraft}
                              onChange={(e) => setBadgeColorDraft(e.target.value as BadgeColor)}
                              className="px-1.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-[11px] capitalize"
                            >
                              {BADGE_COLOR_OPTIONS.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            {badge ? (
                              <button
                                onClick={async () => {
                                  await removeUserBadge(me, u.uid, u.displayName);
                                  setBadgeEditorUid(null);
                                  onToast(`Removed badge from ${u.displayName}`);
                                }}
                                className="text-[11px] text-rose-600 hover:underline"
                              >
                                Remove badge
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              disabled={!badgeLabelDraft.trim()}
                              onClick={async () => {
                                await setUserBadge(me, u, badgeLabelDraft, badgeColorDraft);
                                setBadgeEditorUid(null);
                                onToast(`Badge saved for ${u.displayName}`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-teal-700 disabled:opacity-40 text-white text-[11px] font-medium"
                            >
                              Save badge
                            </button>
                          </div>
                        </div>
                      )}

                      {activeSusp ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-rose-600 dark:text-rose-400 truncate">
                            Reason: {activeSusp.reason}
                          </span>
                          <button
                            onClick={async () => {
                              await liftSuspension(me, u.uid, u.displayName);
                              onToast(`Restored ${u.displayName}`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium shrink-0"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Unsuspend
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={suspendDurByUid[u.uid] ?? 86400000}
                            onChange={(e) =>
                              setSuspendDurByUid((p) => ({ ...p, [u.uid]: Number(e.target.value) }))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] shrink-0"
                          >
                            {DURATION_OPTIONS.map((o) => (
                              <option key={o.label} value={o.ms}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          <input
                            value={suspendReasonByUid[u.uid] || ''}
                            onChange={(e) =>
                              setSuspendReasonByUid((p) => ({ ...p, [u.uid]: e.target.value }))
                            }
                            placeholder="Reason..."
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
                          />
                          <button
                            onClick={async () => {
                              try {
                                await suspendUser(
                                  me,
                                  u,
                                  suspendReasonByUid[u.uid] || 'Policy violation',
                                  isTargetSuperAdmin,
                                  suspendDurByUid[u.uid] ?? 86400000
                                );
                                setSuspendReasonByUid((p) => ({ ...p, [u.uid]: '' }));
                                onToast(`Suspended ${u.displayName}`);
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : 'Cannot suspend user.');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium shrink-0"
                          >
                            <Ban className="w-3 h-3" />
                            Suspend
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!isOpsAdmin && !isSelf && (
                    <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      Moderator role: view-only on accounts. Use Mod tab to review reports and statuses.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {section === 'mod' && (
          <div className="space-y-5">
            {/* Smart Auto-Mod Alerts */}
            {platformConfig.autoModEnabled && autoModAlerts.length > 0 && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 space-y-2">
                <h3 className="text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Auto-Mod threshold reached ({platformConfig.autoModReportThreshold}+ reports)
                </h3>
                {autoModAlerts.map((alert) => {
                  const targetUser = alert.targetType === 'user' ? users.find((u) => u.uid === alert.targetId) : undefined;
                  const alreadyLimited = targetUser && shadowLimitedUidSet.has(targetUser.uid);
                  const targetIsSuper = targetUser && roleByUid.get(targetUser.uid) === 'super_admin';
                  return (
                    <div
                      key={`${alert.targetType}:${alert.targetId}`}
                      className="flex items-center justify-between gap-2 text-xs bg-white/80 dark:bg-slate-900/70 px-2.5 py-2 rounded-xl"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {alert.targetType} · {alert.targetLabel}
                        </p>
                        <p className="text-[10px] text-rose-600 dark:text-rose-400">
                          {alert.count} open reports
                        </p>
                      </div>
                      {isOpsAdmin && targetUser && !targetIsSuper && !alreadyLimited && targetUser.uid !== me.uid && (
                        <button
                          onClick={async () => {
                            await setShadowLimit(me, targetUser, `Auto-Mod threshold (${alert.count} reports)`, false);
                            onToast(`Shadow-limited ${targetUser.displayName}`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium shrink-0"
                        >
                          Shadow-limit now
                        </button>
                      )}
                      {alreadyLimited && (
                        <span className="text-[10px] text-amber-700 dark:text-amber-300 font-medium shrink-0">
                          Limited
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Appeals */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                User ban appeals ({appeals.length})
              </h3>
              {appeals.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">No appeals submitted.</p>
              ) : (
                appeals.map((a) => (
                  <div key={a.id} className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{a.userName}</span>
                      <span className={`text-[10px] font-medium capitalize ${a.status === 'open' ? 'text-amber-600' : 'text-slate-400'}`}>
                        {a.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{a.reason}</p>
                    <p className="text-[10px] text-slate-400">{formatRelativeTime(a.createdAtMs)}</p>
                    {a.status === 'open' && isOpsAdmin && (
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={async () => {
                            await resolveBanAppeal(me, a.id, a.userUid, a.userName, 'approved', 'Appeal approved');
                            onToast(`Restored ${a.userName}`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium"
                        >
                          Approve &amp; unsuspend
                        </button>
                        <button
                          onClick={async () => {
                            await resolveBanAppeal(me, a.id, a.userUid, a.userName, 'denied', 'Suspension upheld');
                            onToast('Appeal denied');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          Deny
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Reports */}
            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Abuse reports ({reports.length})
              </h3>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">No reports submitted yet.</p>
              ) : (
                reports.map((r) => (
                  <div key={r.id} className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Flag className="w-3.5 h-3.5 text-rose-500" />
                        {r.targetType} · {r.targetLabel}
                      </span>
                      <span className={`text-[10px] font-medium capitalize ${r.status === 'open' ? 'text-rose-600' : 'text-slate-400'}`}>
                        {r.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{r.reason}</p>
                    <p className="text-[10px] text-slate-400">
                      Reported by {r.reporterName} · {formatRelativeTime(r.createdAtMs)}
                    </p>
                    {r.status === 'open' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => resolveReport(me, r.id, r.targetLabel, 'resolved', 'Action taken')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-medium"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Resolve
                        </button>
                        <button
                          onClick={() => resolveReport(me, r.id, r.targetLabel, 'dismissed', 'No violation')}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Public Statuses */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Active public statuses ({activeStatuses.length})
              </h3>
              {activeStatuses.map((s) => {
                const isSpotlight = platformConfig.featuredStatusId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl ${
                      isSpotlight
                        ? 'bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900'
                        : 'bg-slate-50 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                        {isSpotlight && <Pin className="w-3 h-3 text-amber-600 shrink-0" />}
                        <span className="truncate">{s.authorName} · {s.type}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {s.text || s.caption || 'Photo update'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isOpsAdmin && s.privacy === 'all' && (
                        <button
                          onClick={() =>
                            saveConfigPatch(
                              { featuredStatusId: isSpotlight ? '' : s.id },
                              isSpotlight ? `Unpinned spotlight status from ${s.authorName}` : `Pinned spotlight status from ${s.authorName}`
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-medium border ${
                            isSpotlight
                              ? 'border-amber-400 text-amber-800 dark:text-amber-300 bg-white dark:bg-slate-900'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                          }`}
                          title={isSpotlight ? 'Unpin Spotlight' : 'Pin Spotlight'}
                        >
                          {isSpotlight ? 'Unpin' : 'Pin'}
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          await adminDeleteStatus(me, s.id, s.authorName);
                          if (isSpotlight) {
                            await saveConfigPatch({ featuredStatusId: '' }, 'Cleared deleted spotlight status');
                          }
                          onToast('Status removed');
                        }}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                        title="Remove status"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {section === 'groups' && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Global max members limit: <strong>{platformConfig.maxGroupMembers}</strong> (configurable in Access tab). Messages remain end-to-end encrypted.
            </p>
            {groups.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No group chats exist yet.</p>
            ) : (
              groups.map((g) => {
                const draftTitle = groupTitleDraft[g.id] ?? g.title;
                return (
                  <div key={g.id} className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={g.title} color={g.avatarColor} size="sm" isGroup />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {g.title || 'Untitled group'}
                          </p>
                          <p className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {g.memberUids.length} members {g.adminsOnlyMessaging ? '· Locked' : ''}
                          </p>
                        </div>
                      </div>
                      {isOpsAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={async () => {
                              await adminUpdateGroup(me, g, { adminsOnlyMessaging: !g.adminsOnlyMessaging });
                              onToast(g.adminsOnlyMessaging ? 'Group unlocked' : 'Group locked');
                            }}
                            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title={g.adminsOnlyMessaging ? 'Unlock group' : 'Lock group (admins only)'}
                          >
                            {g.adminsOnlyMessaging ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                          </button>
                          <button
                            onClick={async () => {
                              await adminDeleteGroup(me, g.id, g.title);
                              onToast('Group deleted');
                            }}
                            className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                            title="Delete group"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isOpsAdmin && (
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex gap-1.5">
                          <input
                            value={draftTitle}
                            onChange={(e) =>
                              setGroupTitleDraft((p) => ({ ...p, [g.id]: e.target.value.slice(0, 80) }))
                            }
                            placeholder="Rename group..."
                            className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
                          />
                          <button
                            onClick={async () => {
                              if (!draftTitle.trim()) return;
                              await adminUpdateGroup(me, g, { title: draftTitle });
                              onToast('Group renamed');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-medium shrink-0"
                          >
                            Rename
                          </button>
                        </div>

                        {g.memberUids.length > 1 && (
                          <div className="flex gap-1.5">
                            <select
                              value={groupTransferUid[g.id] || ''}
                              onChange={(e) =>
                                setGroupTransferUid((p) => ({ ...p, [g.id]: e.target.value }))
                              }
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
                            >
                              <option value="">Transfer owner to...</option>
                              {g.memberUids
                                .filter((uid) => uid !== g.createdBy)
                                .map((uid) => {
                                  const member = users.find((u) => u.uid === uid);
                                  return (
                                    <option key={uid} value={uid}>
                                      {member ? `${member.displayName} (@${member.handle})` : uid.slice(0, 12)}
                                    </option>
                                  );
                                })}
                            </select>
                            <button
                              disabled={!groupTransferUid[g.id]}
                              onClick={async () => {
                                const newOwner = groupTransferUid[g.id];
                                if (!newOwner) return;
                                await adminUpdateGroup(me, g, { newOwnerUid: newOwner });
                                setGroupTransferUid((p) => ({ ...p, [g.id]: '' }));
                                onToast('Group ownership transferred');
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-[11px] font-medium shrink-0"
                            >
                              Transfer
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {section === 'access' && isOpsAdmin && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Sign-up &amp; access control
              </p>
              <label className="flex items-center justify-between text-xs">
                <span>Access mode</span>
                <select
                  value={signupMode}
                  onChange={(e) => setSignupMode(e.target.value as 'open' | 'invite_only')}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs"
                >
                  <option value="open">Open to everyone</option>
                  <option value="invite_only">Invite-only allowlist</option>
                </select>
              </label>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Allowlist emails (comma-separated)</label>
                <textarea
                  value={allowlistText}
                  onChange={(e) => setAllowlistText(e.target.value)}
                  rows={2}
                  placeholder="friend@gmail.com, team@company.com"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Blocklist emails (comma-separated)</label>
                <textarea
                  value={blocklistText}
                  onChange={(e) => setBlocklistText(e.target.value)}
                  rows={2}
                  placeholder="blocked@example.com"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Reserved handles (comma-separated)</label>
                <input
                  value={reservedText}
                  onChange={(e) => setReservedText(e.target.value)}
                  placeholder="admin, support, vaarta"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Content &amp; upload limits
              </p>
              <label className="flex items-center justify-between text-xs">
                <span>Max group members (2–20)</span>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={maxGroupMembers}
                  onChange={(e) => setMaxGroupMembers(Number(e.target.value))}
                  className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs text-right tabular-nums"
                />
              </label>
              <label className="flex items-center justify-between text-xs">
                <span>Max upload size KB (50–400)</span>
                <input
                  type="number"
                  min={50}
                  max={400}
                  value={maxMediaSizeKb}
                  onChange={(e) => setMaxMediaSizeKb(Number(e.target.value))}
                  className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs text-right tabular-nums"
                />
              </label>
              <label className="flex items-center justify-between text-xs">
                <span>Max voice note sec (15–300)</span>
                <input
                  type="number"
                  min={15}
                  max={300}
                  value={maxVoiceDurationSec}
                  onChange={(e) => setMaxVoiceDurationSec(Number(e.target.value))}
                  className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs text-right tabular-nums"
                />
              </label>
              <label className="flex items-center justify-between text-xs">
                <span>Default disappearing timer</span>
                <select
                  value={defaultDisappearing}
                  onChange={(e) => setDefaultDisappearing(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs"
                >
                  <option value={0}>Off</option>
                  <option value={24}>24 hours</option>
                  <option value={168}>7 days</option>
                  <option value={2160}>90 days</option>
                </select>
              </label>
            </div>

            <button
              onClick={() =>
                saveConfigPatch(
                  {
                    signupMode,
                    allowlistEmails: allowlistText.split(','),
                    blocklistEmails: blocklistText.split(','),
                    reservedHandles: reservedText.split(','),
                    maxGroupMembers,
                    maxMediaSizeKb,
                    maxVoiceDurationSec,
                    defaultDisappearingHours: defaultDisappearing,
                  },
                  `Access: ${signupMode}, MaxGroup: ${maxGroupMembers}, MaxKB: ${maxMediaSizeKb}, MaxVoice: ${maxVoiceDurationSec}s`
                )
              }
              className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
            >
              Save access &amp; limit rules
            </button>
          </div>
        )}

        {section === 'lab' && isOpsAdmin && (
          <div className="space-y-4">
            {/* Beta / Early-Access Lab */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Beta / Early-Access Lab ({platformConfig.betaUids.length} testers)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Restrict features below to admins and users marked as Beta testers in the Users tab.
              </p>
              {(
                [
                  { key: 'betaOnlyPolls', label: 'Beta-only: Encrypted polls' },
                  { key: 'betaOnlyCamera', label: 'Beta-only: Live camera capture' },
                  { key: 'betaOnlyLocation', label: 'Beta-only: Location sharing' },
                ] as const
              ).map(({ key, label }) => (
                <label key={key} className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-300">{label}</span>
                  <input
                    type="checkbox"
                    checked={platformConfig[key]}
                    onChange={() =>
                      saveConfigPatch(
                        { [key]: !platformConfig[key] },
                        `Toggled ${label} to ${!platformConfig[key] ? 'Beta-only' : 'Public'}`
                      )
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>
              ))}
            </div>

            {/* Event Drops & Themes */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Status Themes &amp; Event Drops
              </p>
              <label className="flex items-center justify-between text-xs">
                <span>Active theme</span>
                <select
                  value={eventTheme}
                  onChange={(e) => setEventTheme(e.target.value as EventTheme)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs"
                >
                  <option value="none">None</option>
                  <option value="diwali">Diwali Drop</option>
                  <option value="new_year">New Year</option>
                  <option value="launch">Launch Day</option>
                </select>
              </label>
              <input
                value={eventBannerText}
                onChange={(e) => setEventBannerText(e.target.value.slice(0, 160))}
                placeholder="Optional event banner message..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs"
              />
            </div>

            {/* Smart Auto-Mod & Leaderboard */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                Auto-Mod Rules &amp; Leaderboard
              </p>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Highlight targets crossing report threshold</span>
                <input
                  type="checkbox"
                  checked={platformConfig.autoModEnabled}
                  onChange={() =>
                    saveConfigPatch(
                      { autoModEnabled: !platformConfig.autoModEnabled },
                      `Auto-Mod ${!platformConfig.autoModEnabled ? 'enabled' : 'disabled'}`
                    )
                  }
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
              <label className="flex items-center justify-between text-xs">
                <span>Open-report alert threshold (2–10)</span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={autoModThreshold}
                  onChange={(e) => setAutoModThreshold(Number(e.target.value))}
                  className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-xs text-right tabular-nums"
                />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer pt-1 border-t border-slate-200/70 dark:border-slate-800">
                <span>Show public Status Creators Leaderboard</span>
                <input
                  type="checkbox"
                  checked={platformConfig.leaderboardEnabled}
                  onChange={() =>
                    saveConfigPatch(
                      { leaderboardEnabled: !platformConfig.leaderboardEnabled },
                      `Leaderboard ${!platformConfig.leaderboardEnabled ? 'enabled' : 'hidden'}`
                    )
                  }
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
            </div>

            {/* Welcome / Onboarding Card */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Welcome Card &amp; Onboarding
              </p>
              <input
                value={welcomeTitle}
                onChange={(e) => setWelcomeTitle(e.target.value.slice(0, 80))}
                placeholder="Welcome headline..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs"
              />
              <textarea
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value.slice(0, 280))}
                rows={2}
                placeholder="Onboarding message shown in empty chats & Notes to Self..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs resize-none"
              />
            </div>

            {/* Live Status Notice & Changelog */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Live Status &amp; Release Notes
              </p>
              <select
                value={systemStatus}
                onChange={(e) => setSystemStatus(e.target.value as SystemStatusLevel)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs"
              >
                <option value="operational">Operational</option>
                <option value="degraded_calls">Degraded Calls</option>
                <option value="upgrade">Scheduled Upgrade</option>
              </select>
              <input
                value={systemStatusNote}
                onChange={(e) => setSystemStatusNote(e.target.value.slice(0, 180))}
                placeholder="Short status notice..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs"
              />
              <textarea
                value={changelogText}
                onChange={(e) => setChangelogText(e.target.value.slice(0, 400))}
                rows={3}
                placeholder="What's new changelog popup text..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs resize-none"
              />
            </div>

            <button
              onClick={() =>
                saveConfigPatch(
                  {
                    eventTheme,
                    eventBannerText,
                    autoModReportThreshold: autoModThreshold,
                    welcomeTitle,
                    welcomeMessage,
                    systemStatus,
                    systemStatusNote,
                    changelogText,
                  },
                  `Updated Lab: theme=${eventTheme}, status=${systemStatus}, threshold=${autoModThreshold}`
                )
              }
              className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
            >
              Save Lab &amp; experience settings
            </button>
          </div>
        )}

        {section === 'broadcasts' && isOpsAdmin && (
          <div className="space-y-4">
            <div className="space-y-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                Post global announcement
              </p>
              <input
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value.slice(0, 100))}
                placeholder="Headline..."
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 text-xs"
              />
              <textarea
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value.slice(0, 500))}
                placeholder="Announcement message shown to all users..."
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 text-xs resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={annSeverity}
                  onChange={(e) => setAnnSeverity(e.target.value as 'info' | 'warning' | 'security')}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="security">Security</option>
                </select>
                <button
                  onClick={async () => {
                    if (!annTitle.trim() || !annBody.trim()) return;
                    await publishAnnouncement(me, annTitle, annBody, annSeverity);
                    setAnnTitle('');
                    setAnnBody('');
                    onToast('Announcement broadcast to all users');
                  }}
                  disabled={!annTitle.trim() || !annBody.trim()}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-medium"
                >
                  Broadcast
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {announcements.map((a) => (
                <div key={a.id} className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{a.title}</p>
                    <span className="text-[10px] capitalize text-slate-400">{a.severity}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{a.body}</p>
                  <div className="flex items-center gap-3 pt-1 text-[11px]">
                    {a.active && (
                      <button
                        onClick={() => archiveAnnouncement(me, a.id, a.title)}
                        className="text-slate-500 hover:underline"
                      >
                        Hide banner
                      </button>
                    )}
                    <button
                      onClick={() => deleteAnnouncement(me, a.id, a.title)}
                      className="text-rose-500 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'audit' && (
          <div className="space-y-4">
            {/* Config Time Machine */}
            {isOpsAdmin && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Config Time Machine ({configHistory.length} snapshots)
                </p>
                {configHistory.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-1">
                    Changes made to platform settings automatically snapshot here for 1-click rollback.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto vaarta-scroll">
                    {configHistory.map((h) => (
                      <div
                        key={h.id}
                        className="p-2.5 rounded-xl bg-teal-50/40 dark:bg-teal-950/25 border border-teal-200/60 dark:border-teal-900/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">
                            {h.summary}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {h.actorName} · {formatRelativeTime(h.createdAtMs)}
                          </p>
                        </div>
                        <button
                          onClick={async () => {
                            await updatePlatformConfig(
                              me,
                              h.snapshot,
                              `Rolled back to snapshot before "${h.summary.slice(0, 60)}"`,
                              sanitizePlatformConfig(platformConfig)
                            );
                            onToast('Rolled back platform configuration');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-medium hover:border-teal-600 shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Rollback
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Searchable Audit Log */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Audit replay ({filteredAuditLogs.length})
                </p>
                <button
                  onClick={() => {
                    exportAuditLogsCsv(filteredAuditLogs);
                    onToast('Exported audit log CSV');
                  }}
                  disabled={filteredAuditLogs.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter by action, actor, or target..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs"
                />
              </div>

              {filteredAuditLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No matching admin actions.</p>
              ) : (
                filteredAuditLogs.map((l) => (
                  <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{l.action}</span>
                      <span className="font-mono text-[10px] text-slate-400">{formatRelativeTime(l.createdAtMs)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      {l.targetLabel} · {l.details}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">By {l.actorName}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {section === 'security' && isOpsAdmin && (
          <SuperSecurityTab
            me={me}
            isSuperAdmin={isSuperAdmin}
            users={users}
            groups={groups}
            statuses={statuses}
            admins={admins}
            auditLogs={auditLogs}
            platformConfig={platformConfig}
            superControl={superControl}
            onPatchSuper={onPatchSuper}
            onPatchPlatform={saveConfigPatch}
            onPreviewMode={onPreviewMode}
            onToast={onToast}
          />
        )}

        {section === 'kills' && isOpsAdmin && (
          <SuperKillSwitchTab
            me={me}
            isSuperAdmin={isSuperAdmin}
            users={users}
            groups={groups}
            statuses={statuses}
            admins={admins}
            auditLogs={auditLogs}
            platformConfig={platformConfig}
            superControl={superControl}
            onPatchSuper={onPatchSuper}
            onPatchPlatform={saveConfigPatch}
            onPreviewMode={onPreviewMode}
            onToast={onToast}
          />
        )}

        {section === 'growth' && isOpsAdmin && (
          <SuperGrowthTab
            me={me}
            isSuperAdmin={isSuperAdmin}
            users={users}
            groups={groups}
            statuses={statuses}
            admins={admins}
            auditLogs={auditLogs}
            platformConfig={platformConfig}
            superControl={superControl}
            onPatchSuper={onPatchSuper}
            onPatchPlatform={saveConfigPatch}
            onPreviewMode={onPreviewMode}
            onToast={onToast}
          />
        )}

        {section === 'enforce' && (
          <SuperEnforceTab
            me={me}
            isSuperAdmin={isSuperAdmin}
            users={users}
            groups={groups}
            statuses={statuses}
            admins={admins}
            auditLogs={auditLogs}
            platformConfig={platformConfig}
            superControl={superControl}
            onPatchSuper={onPatchSuper}
            onPatchPlatform={saveConfigPatch}
            onPreviewMode={onPreviewMode}
            onToast={onToast}
          />
        )}

        {section === 'ops' && (
          <SuperOpsTab
            me={me}
            isSuperAdmin={isSuperAdmin}
            users={users}
            groups={groups}
            statuses={statuses}
            admins={admins}
            auditLogs={auditLogs}
            platformConfig={platformConfig}
            superControl={superControl}
            onPatchSuper={onPatchSuper}
            onPatchPlatform={saveConfigPatch}
            onPreviewMode={onPreviewMode}
            onToast={onToast}
          />
        )}
      </div>
    </div>
  );
}
