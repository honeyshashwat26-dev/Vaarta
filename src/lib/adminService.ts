import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, randomId } from './firebase';
import type {
  AdminRole,
  AuditLog,
  Chat,
  PlatformConfig,
  UserProfile,
} from '../types/chat';

export const SUPER_ADMIN_EMAIL = 'hrihcbit@gmail.com';

export async function logAdminAction(
  actor: UserProfile,
  action: string,
  targetLabel: string,
  details: string
): Promise<void> {
  const id = randomId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: actor.uid,
      actorName: actor.displayName.slice(0, 60),
      action: action.slice(0, 60),
      targetLabel: targetLabel.slice(0, 80),
      details: details.slice(0, 300),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit log write shouldn't block UI feedback if transient
  }
}

export async function ensureSuperAdminRecord(actor: UserProfile): Promise<void> {
  try {
    await setDoc(doc(db, 'admins', actor.uid), {
      uid: actor.uid,
      displayName: actor.displayName.slice(0, 60),
      role: 'super_admin',
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if rules deny or offline
  }
}

export async function assignAdminRole(
  actor: UserProfile,
  target: UserProfile,
  role: Exclude<AdminRole, 'super_admin'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'admins', target.uid), {
      uid: target.uid,
      displayName: target.displayName.slice(0, 60),
      role,
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    const label = role === 'admin' ? 'Operations Admin' : 'Moderator';
    await logAdminAction(actor, `Assigned ${label}`, target.displayName, `Granted ${label} role to @${target.handle}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${target.uid}`);
  }
}

export async function assignCoAdmin(actor: UserProfile, target: UserProfile): Promise<void> {
  return assignAdminRole(actor, target, 'admin');
}

export async function revokeCoAdmin(actor: UserProfile, targetUid: string, targetName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
    await logAdminAction(actor, 'Revoked Admin Role', targetName, 'Removed elevated privileges');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${targetUid}`);
  }
}

export async function suspendUser(
  actor: UserProfile,
  target: UserProfile,
  reason: string,
  targetIsSuperAdmin = false,
  durationMs = 0
): Promise<void> {
  if (targetIsSuperAdmin) {
    throw new Error('The Central Head admin cannot be suspended.');
  }
  if (target.uid === actor.uid) {
    throw new Error('You cannot suspend your own account.');
  }
  const expiresAtMs = durationMs > 0 ? Date.now() + durationMs : 0;
  const durLabel =
    durationMs === 0
      ? 'Permanent'
      : durationMs <= 3600000
        ? '1 hour'
        : durationMs <= 86400000
          ? '24 hours'
          : '7 days';
  try {
    await setDoc(doc(db, 'suspensions', target.uid), {
      uid: target.uid,
      displayName: target.displayName.slice(0, 60),
      reason: (reason.trim() || 'Policy violation').slice(0, 240),
      active: true,
      expiresAtMs,
      suspendedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      `Suspended User (${durLabel})`,
      target.displayName,
      reason.trim() || 'Policy violation'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `suspensions/${target.uid}`);
  }
}

export async function liftSuspension(actor: UserProfile, targetUid: string, targetName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'suspensions', targetUid));
    await logAdminAction(actor, 'Restored User', targetName, 'Lifted account suspension');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suspensions/${targetUid}`);
  }
}

export async function setShadowLimit(
  actor: UserProfile,
  target: UserProfile,
  reason: string,
  targetIsSuperAdmin = false
): Promise<void> {
  if (targetIsSuperAdmin) {
    throw new Error('The Central Head admin cannot be shadow-limited.');
  }
  if (target.uid === actor.uid) {
    throw new Error('You cannot shadow-limit your own account.');
  }
  try {
    await setDoc(doc(db, 'shadowLimits', target.uid), {
      uid: target.uid,
      displayName: target.displayName.slice(0, 60),
      reason: (reason.trim() || 'Temporary rate limit').slice(0, 240),
      active: true,
      limitedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'Shadow-Limited User',
      target.displayName,
      reason.trim() || 'Blocked new groups and public statuses'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shadowLimits/${target.uid}`);
  }
}

export async function liftShadowLimit(actor: UserProfile, targetUid: string, targetName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shadowLimits', targetUid));
    await logAdminAction(actor, 'Removed Shadow Limit', targetName, 'Restored full posting access');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shadowLimits/${targetUid}`);
  }
}

export async function verifyUser(actor: UserProfile, target: UserProfile): Promise<void> {
  try {
    await setDoc(doc(db, 'verifiedUsers', target.uid), {
      uid: target.uid,
      displayName: target.displayName.slice(0, 60),
      verified: true,
      verifiedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    await logAdminAction(actor, 'Verified Account', target.displayName, `Granted verified badge to @${target.handle}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `verifiedUsers/${target.uid}`);
  }
}

export async function unverifyUser(actor: UserProfile, targetUid: string, targetName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'verifiedUsers', targetUid));
    await logAdminAction(actor, 'Removed Verification', targetName, 'Revoked verified badge');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `verifiedUsers/${targetUid}`);
  }
}

export async function resetUserProfile(
  actor: UserProfile,
  target: UserProfile,
  targetIsSuperAdmin = false
): Promise<void> {
  if (targetIsSuperAdmin) {
    throw new Error('The Central Head profile cannot be reset by others.');
  }
  const safeName = `User ${target.handle.slice(0, 12)}`;
  try {
    await updateDoc(doc(db, 'users', target.uid), {
      displayName: safeName,
      about: 'Profile reset by moderation',
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'Reset Display Name/Bio',
      target.displayName,
      `Renamed to "${safeName}" for moderation`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function adminUpdateGroup(
  actor: UserProfile,
  group: Chat,
  patch: {
    title?: string;
    adminsOnlyMessaging?: boolean;
    newOwnerUid?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const notes: string[] = [];

  if (typeof patch.title === 'string' && patch.title.trim()) {
    payload.title = patch.title.trim().slice(0, 80);
    notes.push(`Renamed to "${payload.title}"`);
  }
  if (typeof patch.adminsOnlyMessaging === 'boolean') {
    payload.adminsOnlyMessaging = patch.adminsOnlyMessaging;
    notes.push(patch.adminsOnlyMessaging ? 'Locked group' : 'Unlocked group');
  }
  if (patch.newOwnerUid && group.memberUids.includes(patch.newOwnerUid)) {
    payload.createdBy = patch.newOwnerUid;
    const nextAdmins = Array.from(new Set([...group.adminUids, patch.newOwnerUid]));
    payload.adminUids = nextAdmins.slice(0, 20);
    notes.push(`Transferred ownership to ${patch.newOwnerUid.slice(0, 8)}...`);
  }

  try {
    await updateDoc(doc(db, 'chats', group.id), payload);
    await logAdminAction(actor, 'Updated Group Safeguard', group.title || group.id, notes.join(', ') || 'Updated group');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${group.id}`);
  }
}

export async function publishAnnouncement(
  actor: UserProfile,
  title: string,
  body: string,
  severity: 'info' | 'warning' | 'security'
): Promise<void> {
  const id = randomId('ann');
  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: title.trim().slice(0, 100),
      body: body.trim().slice(0, 500),
      severity,
      active: true,
      authorUid: actor.uid,
      authorName: actor.displayName.slice(0, 60),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
    await logAdminAction(actor, 'Posted Announcement', title.trim(), body.trim().slice(0, 120));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function archiveAnnouncement(actor: UserProfile, id: string, title: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'announcements', id), { active: false });
    await logAdminAction(actor, 'Archived Announcement', title, 'Hidden from user banner');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${id}`);
  }
}

export async function deleteAnnouncement(actor: UserProfile, id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await logAdminAction(actor, 'Deleted Announcement', title, 'Removed broadcast');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function setUserBadge(
  actor: UserProfile,
  target: UserProfile,
  label: string,
  color: import('../types/chat').BadgeColor
): Promise<void> {
  const cleanLabel = label.trim().slice(0, 24);
  if (!cleanLabel) return;
  try {
    await setDoc(doc(db, 'userBadges', target.uid), {
      uid: target.uid,
      label: cleanLabel,
      color,
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    await logAdminAction(actor, 'Assigned Badge', target.displayName, `Badge "${cleanLabel}" (${color})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userBadges/${target.uid}`);
  }
}

export async function removeUserBadge(actor: UserProfile, targetUid: string, targetName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'userBadges', targetUid));
    await logAdminAction(actor, 'Removed Badge', targetName, 'Removed custom badge');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `userBadges/${targetUid}`);
  }
}

export function sanitizePlatformConfig(
  next: Partial<Omit<PlatformConfig, 'updatedBy' | 'updatedAt'>>
): Omit<PlatformConfig, 'updatedBy' | 'updatedAt'> {
  const cleanEmails = (list: string[] = []) =>
    Array.from(
      new Set(
        list
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s.length >= 3 && s.length <= 160)
      )
    ).slice(0, 100);

  const cleanHandles = (list: string[] = []) =>
    Array.from(
      new Set(
        list
          .map((s) => s.trim().replace(/^@/, '').toLowerCase())
          .filter((s) => /^[a-z0-9_]{2,32}$/.test(s))
      )
    ).slice(0, 50);

  const cleanUids = (list: string[] = []) =>
    Array.from(new Set(list.filter((s) => typeof s === 'string' && s.length >= 1 && s.length <= 128))).slice(0, 100);

  return {
    maintenanceMode: Boolean(next.maintenanceMode),
    allowStatusPosting: next.allowStatusPosting !== false,
    allowGroupCreation: next.allowGroupCreation !== false,
    allowCalls: next.allowCalls !== false,
    panicLockdown: Boolean(next.panicLockdown),
    maxGroupMembers: Math.max(2, Math.min(20, Math.round(next.maxGroupMembers ?? 20))),
    signupMode: next.signupMode === 'invite_only' ? 'invite_only' : 'open',
    allowlistEmails: cleanEmails(next.allowlistEmails),
    blocklistEmails: cleanEmails(next.blocklistEmails),
    maxMediaSizeKb: Math.max(50, Math.min(400, Math.round(next.maxMediaSizeKb ?? 400))),
    maxVoiceDurationSec: Math.max(15, Math.min(300, Math.round(next.maxVoiceDurationSec ?? 45))),
    defaultDisappearingHours: [0, 24, 168, 2160].includes(next.defaultDisappearingHours ?? 0)
      ? (next.defaultDisappearingHours ?? 0)
      : 0,
    reservedHandles: cleanHandles(
      next.reservedHandles ?? [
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
      ]
    ),
    betaUids: cleanUids(next.betaUids),
    betaOnlyPolls: Boolean(next.betaOnlyPolls),
    betaOnlyCamera: Boolean(next.betaOnlyCamera),
    betaOnlyLocation: Boolean(next.betaOnlyLocation),
    eventTheme: ['none', 'diwali', 'new_year', 'launch'].includes(next.eventTheme || 'none')
      ? (next.eventTheme || 'none')
      : 'none',
    eventBannerText: (next.eventBannerText || '').trim().slice(0, 160),
    featuredStatusId: (next.featuredStatusId || '').trim().slice(0, 128),
    autoModEnabled: next.autoModEnabled !== false,
    autoModReportThreshold: Math.max(2, Math.min(10, Math.round(next.autoModReportThreshold ?? 3))),
    leaderboardEnabled: next.leaderboardEnabled !== false,
    welcomeTitle: (next.welcomeTitle || 'Welcome to Vaarta').trim().slice(0, 80),
    welcomeMessage: (next.welcomeMessage || '').trim().slice(0, 280),
    systemStatus: ['operational', 'degraded_calls', 'upgrade'].includes(next.systemStatus || 'operational')
      ? (next.systemStatus || 'operational')
      : 'operational',
    systemStatusNote: (next.systemStatusNote || '').trim().slice(0, 180),
    changelogText: (next.changelogText || '').trim().slice(0, 400),
  };
}

export async function updatePlatformConfig(
  actor: UserProfile,
  next: Omit<PlatformConfig, 'updatedBy' | 'updatedAt'>,
  summary = 'Updated platform settings',
  previousSnapshot?: Omit<PlatformConfig, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const sanitized = sanitizePlatformConfig(next);
  try {
    if (previousSnapshot) {
      const histId = randomId('cfg');
      await setDoc(doc(db, 'configHistory', histId), {
        id: histId,
        actorUid: actor.uid,
        actorName: actor.displayName.slice(0, 60),
        summary: summary.slice(0, 240),
        snapshot: sanitizePlatformConfig(previousSnapshot),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    await setDoc(doc(db, 'config', 'platform'), {
      ...sanitized,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(actor, 'Updated Governance', 'Platform Settings', summary.slice(0, 280));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/platform');
  }
}

export async function submitAbuseReport(params: {
  reporter: UserProfile;
  targetType: 'user' | 'status' | 'group';
  targetId: string;
  targetLabel: string;
  reason: string;
}): Promise<void> {
  const id = randomId('rep');
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      reporterUid: params.reporter.uid,
      reporterName: params.reporter.displayName.slice(0, 60),
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      targetLabel: params.targetLabel.slice(0, 80),
      reason: params.reason.trim().slice(0, 300),
      status: 'open',
      resolutionNote: '',
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function resolveReport(
  actor: UserProfile,
  reportId: string,
  targetLabel: string,
  status: 'resolved' | 'dismissed',
  note: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      resolutionNote: note.trim().slice(0, 240),
    });
    await logAdminAction(actor, `Report ${status}`, targetLabel, note.trim() || status);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function submitBanAppeal(user: UserProfile, reason: string): Promise<void> {
  const id = randomId('apl');
  try {
    await setDoc(doc(db, 'appeals', id), {
      id,
      userUid: user.uid,
      userName: user.displayName.slice(0, 60),
      reason: reason.trim().slice(0, 400),
      status: 'open',
      resolutionNote: '',
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `appeals/${id}`);
  }
}

export async function resolveBanAppeal(
  actor: UserProfile,
  appealId: string,
  userUid: string,
  userName: string,
  status: 'approved' | 'denied',
  note: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'appeals', appealId), {
      status,
      resolutionNote: note.trim().slice(0, 240),
    });
    if (status === 'approved') {
      await deleteDoc(doc(db, 'suspensions', userUid)).catch(() => {});
    }
    await logAdminAction(
      actor,
      `Appeal ${status}`,
      userName,
      status === 'approved' ? 'Approved appeal and restored account' : note.trim() || 'Denied appeal'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `appeals/${appealId}`);
  }
}

export async function adminDeleteStatus(actor: UserProfile, statusId: string, authorName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'statuses', statusId));
    await logAdminAction(actor, 'Removed Status', authorName, 'Deleted status for moderation');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `statuses/${statusId}`);
  }
}

export async function adminDeleteGroup(actor: UserProfile, groupId: string, groupTitle: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chats', groupId));
    await logAdminAction(actor, 'Deleted Group', groupTitle || groupId, 'Removed group metadata for governance');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${groupId}`);
  }
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportAuditLogsCsv(logs: AuditLog[]): void {
  const header = ['Timestamp', 'Actor', 'Action', 'Target', 'Details'].join(',');
  const rows = logs.map((l) =>
    [
      escapeCsvCell(new Date(l.createdAtMs).toISOString()),
      escapeCsvCell(l.actorName),
      escapeCsvCell(l.action),
      escapeCsvCell(l.targetLabel),
      escapeCsvCell(l.details),
    ].join(',')
  );
  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vaarta-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportComplianceJson(data: Record<string, unknown>): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vaarta-compliance-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function parseSuperControlDoc(
  raw: { version?: number; dataJson?: string } | undefined,
  fallback: import('../types/chat').SuperAdminControl
): import('../types/chat').SuperAdminControl {
  if (!raw?.dataJson) return fallback;
  try {
    const parsed = JSON.parse(raw.dataJson) as Partial<import('../types/chat').SuperAdminControl>;
    return {
      ...fallback,
      ...parsed,
      killSwitches: { ...fallback.killSwitches, ...(parsed.killSwitches || {}) },
      rateLimits: { ...fallback.rateLimits, ...(parsed.rateLimits || {}) },
      tierQuotas: { ...fallback.tierQuotas, ...(parsed.tierQuotas || {}) },
      abRollouts: { ...fallback.abRollouts, ...(parsed.abRollouts || {}) },
      scheduledWindow: { ...fallback.scheduledWindow, ...(parsed.scheduledWindow || {}) },
    };
  } catch {
    return fallback;
  }
}

export async function saveSuperControl(
  actor: UserProfile,
  next: import('../types/chat').SuperAdminControl,
  summary: string
): Promise<void> {
  const json = JSON.stringify(next);
  if (json.length > 395000) {
    throw new Error('Super Control config exceeds storage limit.');
  }
  try {
    await setDoc(doc(db, 'config', 'superControl'), {
      version: 1,
      dataJson: json,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(actor, 'Super Control', 'Platform Rules', summary.slice(0, 260));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/superControl');
  }
}

export async function computeAuditSealHash(logs: AuditLog[]): Promise<string> {
  let prev = 'GENESIS';
  const sorted = [...logs].sort((a, b) => a.createdAtMs - b.createdAtMs);
  for (const l of sorted) {
    prev = await sha256Hex(`${prev}|${l.id}|${l.actorUid}|${l.action}|${l.createdAtMs}`);
  }
  return prev.slice(0, 24);
}

