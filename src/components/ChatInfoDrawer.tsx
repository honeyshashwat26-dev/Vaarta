import { useEffect, useState } from 'react';
import {
  Archive,
  BadgeCheck,
  Ban,
  BellOff,
  Clock,
  Download,
  FileText,
  Flag,
  Image as ImageIcon,
  Lock,
  LogOut,
  Pin,
  QrCode,
  ShieldCheck,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  addMemberToGroup,
  deleteChat,
  leaveGroupChat,
  loadDecryptedMediaUrl,
  removeMemberFromGroup,
  toggleMemberAdmin,
  updateChatPref,
  updateGroupSettings,
} from '../lib/chatService';
import { submitAbuseReport } from '../lib/adminService';
import { formatBytes, formatDisappearingLabel, formatMessageTime } from '../lib/mediaUtils';
import { exportChatAsJson, exportChatAsText } from '../lib/userPrefs';
import type {
  Chat,
  ChatMember,
  DecryptedMessage,
  UserBadge,
  UserChatPref,
  UserClientPrefs,
  UserProfile,
  WallpaperOption,
} from '../types/chat';
import { Avatar } from './Avatar';
import { BadgeTag } from './BadgeTag';

interface ChatInfoDrawerProps {
  chat: Chat;
  me: UserProfile;
  peer?: UserProfile;
  isPeerVerified?: boolean;
  badgesByUid?: Map<string, UserBadge>;
  maxGroupMembers?: number;
  members: ChatMember[];
  allUsers: UserProfile[];
  messages: DecryptedMessage[];
  chatPref?: UserChatPref;
  clientPrefs?: UserClientPrefs;
  aesKey: CryptoKey | null;
  onClose: () => void;
  onOpenSafetyNumber: (peer: UserProfile) => void;
  onOpenImage: (url: string, caption?: string) => void;
  onUpdateClientPrefs?: (patch: Partial<UserClientPrefs>) => void;
  onOpenQr?: () => void;
  onChatDeletedOrLeft: () => void;
  onToast: (msg: string) => void;
}

export function ChatInfoDrawer({
  chat,
  me,
  peer,
  isPeerVerified,
  badgesByUid,
  maxGroupMembers = 20,
  members,
  allUsers,
  messages,
  chatPref,
  clientPrefs,
  aesKey,
  onClose,
  onOpenSafetyNumber,
  onOpenImage,
  onUpdateClientPrefs,
  onOpenQr,
  onChatDeletedOrLeft,
  onToast,
}: ChatInfoDrawerProps) {
  const [tab, setTab] = useState<'overview' | 'media' | 'starred'>('overview');
  const [editingTitle, setEditingTitle] = useState(chat.title);
  const [editingDesc, setEditingDesc] = useState(chat.description);
  const [addingOpen, setAddingOpen] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const isAdmin = chat.adminUids.includes(me.uid);
  const displayName =
    chat.type === 'self' ? 'Notes to Self' : chat.type === 'group' ? chat.title : peer?.displayName || 'Contact';
  const starredMessages = messages.filter((m) => (m.starredBy || []).includes(me.uid) && !m.deletedForEveryone);
  const photoMessages = messages.filter((m) => m.type === 'image' && m.mediaId && !m.deletedForEveryone);
  const fileMessages = messages.filter((m) => m.type === 'file' && m.mediaId && !m.deletedForEveryone);
  const candidatesToAdd = allUsers.filter((u) => !chat.memberUids.includes(u.uid));

  useEffect(() => {
    if (tab !== 'media' || !aesKey) return;
    let alive = true;
    photoMessages.forEach((m) => {
      if (photoUrls[m.id]) return;
      loadDecryptedMediaUrl(chat.id, m.mediaId, aesKey).then((url) => {
        if (alive && url) {
          setPhotoUrls((prev) => ({ ...prev, [m.id]: url }));
        }
      });
    });
    return () => {
      alive = false;
    };
  }, [tab, photoMessages.length, aesKey, chat.id]);

  const saveGroupInfo = async () => {
    if (!editingTitle.trim()) return;
    await updateGroupSettings(chat.id, {
      title: editingTitle.trim().slice(0, 80),
      description: editingDesc.trim().slice(0, 240),
    });
    onToast('Group updated');
  };

  return (
    <aside className="w-full lg:w-80 shrink-0 h-full bg-white dark:bg-[#0F191B] border-l border-stone-200/80 dark:border-white/[0.07] flex flex-col animate-settle">
      <div className="px-4 py-3.5 border-b border-stone-200/75 dark:border-white/[0.07] flex items-center justify-between min-h-[64px]">
        <h3 className="font-display font-bold text-base text-stone-900 dark:text-[#F0F5F4]">
          {chat.type === 'group' ? 'Group info' : 'Chat info'}
        </h3>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-full hover:bg-stone-100 dark:hover:bg-white/[0.07] flex items-center justify-center text-stone-500 dark:text-[#96ABA8] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-4 pt-3">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100/90 dark:bg-white/[0.05]">
          <button
            onClick={() => setTab('overview')}
            className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              tab === 'overview'
                ? 'bg-white dark:bg-[#162629] text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-[#8CA09D]'
            }`}
          >
            Info
          </button>
          <button
            onClick={() => setTab('media')}
            className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              tab === 'media'
                ? 'bg-white dark:bg-[#162629] text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-[#8CA09D]'
            }`}
          >
            Media ({photoMessages.length + fileMessages.length})
          </button>
          <button
            onClick={() => setTab('starred')}
            className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              tab === 'starred'
                ? 'bg-white dark:bg-[#162629] text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-[#8CA09D]'
            }`}
          >
            Starred ({starredMessages.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto vaarta-scroll p-4 space-y-5">
        {tab === 'media' ? (
          photoMessages.length === 0 && fileMessages.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <ImageIcon className="w-6 h-6 mx-auto mb-2 opacity-50" />
              Encrypted photos and documents shared here will appear in this gallery.
            </div>
          ) : (
            <div className="space-y-4">
              {photoMessages.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Photos ({photoMessages.length})
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {photoMessages.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => photoUrls[m.id] && onOpenImage(photoUrls[m.id], m.payload?.caption)}
                        className="aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800"
                      >
                        {photoUrls[m.id] ? (
                          <img
                            src={photoUrls[m.id]}
                            alt={m.payload?.caption || 'Photo'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {fileMessages.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Documents ({fileMessages.length})
                  </p>
                  <div className="space-y-1.5">
                    {fileMessages.map((m) => (
                      <button
                        key={m.id}
                        onClick={async () => {
                          const url = await loadDecryptedMediaUrl(chat.id, m.mediaId, aesKey);
                          if (!url) return;
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = m.payload?.fileName || 'vaarta-file';
                          a.click();
                        }}
                        className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <FileText className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                            {m.payload?.fileName || 'Document'}
                          </p>
                          <p className="text-[10px] text-slate-400 tabular-nums">
                            {formatBytes(m.mediaSize)}
                          </p>
                        </div>
                        <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : tab === 'starred' ? (
          starredMessages.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <Star className="w-6 h-6 mx-auto mb-2 opacity-50" />
              Star important messages to find them here anytime.
            </div>
          ) : (
            <div className="space-y-2">
              {starredMessages.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-semibold text-teal-700 dark:text-teal-400">{m.senderName}</span>
                    <span className="font-mono tabular-nums">{formatMessageTime(m.createdAtMs)}</span>
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-200 break-words">
                    {m.payload?.text || m.payload?.caption || m.payload?.pollQuestion || m.type}
                  </p>
                </div>
              ))}
            </div>
          )
        ) : (
          <>
            {/* Hero identity */}
            <div className="flex flex-col items-center text-center pt-2">
              <Avatar
                name={displayName}
                color={chat.type === 'direct' && peer ? peer.avatarColor : chat.avatarColor}
                photoUrl={peer?.photoUrl}
                size="xl"
                isGroup={chat.type === 'group'}
                isSelf={chat.type === 'self'}
              />
              <h4 className="mt-3 font-display font-semibold text-base text-slate-900 dark:text-slate-100 flex items-center justify-center gap-1 flex-wrap">
                <span>{displayName}</span>
                {chat.type === 'direct' && isPeerVerified && (
                  <BadgeCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                )}
                {chat.type === 'direct' && peer && (
                  <BadgeTag badge={badgesByUid?.get(peer.uid)} />
                )}
              </h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-[240px]">
                {chat.type === 'direct'
                  ? peer?.about || `@${peer?.handle || ''}`
                  : chat.description || 'End-to-end encrypted conversation'}
              </p>
            </div>

            {/* Quick preference toggles */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => updateChatPref(me.uid, chat.id, chatPref, { pinned: !chatPref?.pinned })}
                className={`py-2.5 rounded-xl border text-[11px] font-medium flex flex-col items-center gap-1 ${
                  chatPref?.pinned
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
                {chatPref?.pinned ? 'Pinned' : 'Pin'}
              </button>
              <button
                onClick={() => updateChatPref(me.uid, chat.id, chatPref, { muted: !chatPref?.muted })}
                className={`py-2.5 rounded-xl border text-[11px] font-medium flex flex-col items-center gap-1 ${
                  chatPref?.muted
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <BellOff className="w-3.5 h-3.5" />
                {chatPref?.muted ? 'Muted' : 'Mute'}
              </button>
              <button
                onClick={() => updateChatPref(me.uid, chat.id, chatPref, { archived: !chatPref?.archived })}
                className={`py-2.5 rounded-xl border text-[11px] font-medium flex flex-col items-center gap-1 ${
                  chatPref?.archived
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                {chatPref?.archived ? 'Archived' : 'Archive'}
              </button>
            </div>

            {/* Encryption & Disappearing */}
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 mt-0.5 shrink-0" />
                <div className="text-xs">
                  <p className="font-medium text-slate-900 dark:text-slate-100">Encryption</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Messages and media are end-to-end encrypted with AES-256-GCM.
                  </p>
                  {peer && (
                    <button
                      onClick={() => onOpenSafetyNumber(peer)}
                      className="mt-1.5 text-teal-700 dark:text-teal-400 font-medium hover:underline"
                    >
                      Verify safety number
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Clock className="w-4 h-4 text-slate-400" />
                  Disappearing
                </span>
                {isAdmin ? (
                  <select
                    value={chat.disappearingHours}
                    onChange={(e) =>
                      updateGroupSettings(chat.id, { disappearingHours: Number(e.target.value) })
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs"
                  >
                    <option value={0}>Off</option>
                    <option value={24}>24 hours</option>
                    <option value={168}>7 days</option>
                    <option value={2160}>90 days</option>
                  </select>
                ) : (
                  <span className="text-slate-500">{formatDisappearingLabel(chat.disappearingHours)}</span>
                )}
              </div>

              {/* Pinned message summary */}
              {clientPrefs?.pinnedMessageByChat?.[chat.id] && (
                <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60 text-xs space-y-0.5">
                  <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <Pin className="w-3 h-3" /> Pinned message
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 line-clamp-2">
                    {clientPrefs.pinnedMessageByChat[chat.id].snippet}
                  </p>
                </div>
              )}

              {/* Per-chat Wallpaper */}
              {clientPrefs && onUpdateClientPrefs && (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-600 dark:text-slate-400">Chat wallpaper</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['pattern', 'clean', 'sage', 'dusk'] as WallpaperOption[]).map((w) => {
                      const active = clientPrefs.chatWallpapers?.[chat.id] === w;
                      return (
                        <button
                          key={w}
                          onClick={() =>
                            onUpdateClientPrefs({
                              chatWallpapers: { ...clientPrefs.chatWallpapers, [chat.id]: w },
                            })
                          }
                          className={`py-1.5 rounded-lg border text-[10px] font-medium capitalize ${
                            active
                              ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-500'
                          }`}
                        >
                          {w}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Actions: Lock, QR Invite, Export */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                {clientPrefs && onUpdateClientPrefs && (
                  <button
                    onClick={() => {
                      const locked = clientPrefs.lockedChatIds.includes(chat.id);
                      if (!locked && !clientPrefs.appLockPin) {
                        onToast('Set an App Lock PIN in Settings first.');
                        return;
                      }
                      onUpdateClientPrefs({
                        lockedChatIds: locked
                          ? clientPrefs.lockedChatIds.filter((id) => id !== chat.id)
                          : [...clientPrefs.lockedChatIds, chat.id],
                      });
                      onToast(locked ? 'Chat unlocked from vault' : 'Chat hidden in PIN Vault');
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-[11px] font-medium ${
                      clientPrefs.lockedChatIds.includes(chat.id)
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {clientPrefs.lockedChatIds.includes(chat.id) ? 'In Vault' : 'Hide in Vault'}
                  </button>
                )}
                {onOpenQr && (
                  <button
                    onClick={onOpenQr}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Invite &amp; QR
                  </button>
                )}
                <button
                  onClick={() => {
                    exportChatAsText(displayName, messages);
                    onToast('Exported as .txt');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .txt
                </button>
                <button
                  onClick={() => {
                    exportChatAsJson(displayName, messages);
                    onToast('Exported as .json');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .json
                </button>
              </div>
            </div>

            {/* Group controls */}
            {chat.type === 'group' && (
              <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                {isAdmin && (
                  <div className="space-y-2">
                    <input
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value.slice(0, 80))}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                      placeholder="Group name"
                    />
                    <input
                      value={editingDesc}
                      onChange={(e) => setEditingDesc(e.target.value.slice(0, 240))}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                      placeholder="Description"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chat.adminsOnlyMessaging}
                          onChange={(e) =>
                            updateGroupSettings(chat.id, { adminsOnlyMessaging: e.target.checked })
                          }
                          className="accent-teal-700"
                        />
                        Admins only can send
                      </label>
                      <button
                        onClick={saveGroupInfo}
                        className="px-3 py-1 rounded-lg bg-teal-700 text-white text-xs font-medium"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Members ({members.length})
                    </p>
                    {isAdmin && candidatesToAdd.length > 0 && (
                      <button
                        onClick={() => setAddingOpen((o) => !o)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    )}
                  </div>

                  {addingOpen && aesKey && (
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 space-y-1 border border-slate-200 dark:border-slate-800">
                      {candidatesToAdd.map((u) => (
                        <button
                          key={u.uid}
                          onClick={async () => {
                            if (chat.memberUids.length >= maxGroupMembers) {
                              onToast(`Group member limit (${maxGroupMembers}) reached.`);
                              return;
                            }
                            await addMemberToGroup(chat, me, u, aesKey);
                            setAddingOpen(false);
                            onToast(`Added ${u.displayName}`);
                          }}
                          className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs text-left"
                        >
                          <Avatar name={u.displayName} color={u.avatarColor} size="xs" />
                          <span className="truncate">{u.displayName}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {members.map((m) => (
                      <div key={m.uid} className="flex items-center justify-between gap-2 py-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={m.displayName} color={m.avatarColor} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1 flex-wrap">
                              <span className="truncate">{m.displayName} {m.uid === me.uid ? '(You)' : ''}</span>
                              <BadgeTag badge={badgesByUid?.get(m.uid)} />
                            </p>
                            <p className="text-[10px] text-slate-400 capitalize">{m.role}</p>
                          </div>
                        </div>
                        {isAdmin && m.uid !== me.uid && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => toggleMemberAdmin(chat, m.uid, m.role !== 'admin')}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              {m.role === 'admin' ? 'Demote' : 'Admin'}
                            </button>
                            <button
                              onClick={() => removeMemberFromGroup(chat, m.uid)}
                              className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded"
                              aria-label="Remove member"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Danger actions */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
              {chat.type === 'direct' && peer && clientPrefs && onUpdateClientPrefs && (
                <button
                  onClick={() => {
                    const isBlocked = clientPrefs.blockedUids.includes(peer.uid);
                    onUpdateClientPrefs({
                      blockedUids: isBlocked
                        ? clientPrefs.blockedUids.filter((id) => id !== peer.uid)
                        : [...clientPrefs.blockedUids, peer.uid],
                    });
                    onToast(isBlocked ? `Unblocked ${peer.displayName}` : `Blocked ${peer.displayName}`);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Ban className="w-4 h-4" />
                  {clientPrefs.blockedUids.includes(peer.uid) ? 'Unblock contact' : 'Block contact'}
                </button>
              )}
              {chat.type !== 'self' && (
                <div className="space-y-2">
                  <button
                    onClick={() => setReportOpen((o) => !o)}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  >
                    <Flag className="w-4 h-4" />
                    Report {chat.type === 'group' ? 'group' : 'contact'}
                  </button>
                  {reportOpen && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                      <textarea
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value.slice(0, 300))}
                        placeholder="Briefly describe the issue (spam, harassment, etc.)..."
                        rows={2}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs resize-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => {
                            setReportOpen(false);
                            setReportReason('');
                          }}
                          className="px-2.5 py-1 rounded-lg text-[11px] text-slate-500"
                        >
                          Cancel
                        </button>
                        <button
                          disabled={reporting || reportReason.trim().length < 3}
                          onClick={async () => {
                            setReporting(true);
                            try {
                              await submitAbuseReport({
                                reporter: me,
                                targetType: chat.type === 'group' ? 'group' : 'user',
                                targetId: chat.type === 'group' ? chat.id : peer?.uid || chat.id,
                                targetLabel: displayName,
                                reason: reportReason,
                              });
                              setReportOpen(false);
                              setReportReason('');
                              onToast('Report submitted to platform admins');
                            } catch {
                              onToast('Could not submit report right now.');
                            } finally {
                              setReporting(false);
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-medium"
                        >
                          Submit
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {chat.type === 'group' && (
                <button
                  onClick={async () => {
                    await leaveGroupChat(chat, me.uid);
                    onChatDeletedOrLeft();
                    onToast('Left group');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                >
                  <LogOut className="w-4 h-4" />
                  Leave group
                </button>
              )}
              {isAdmin && chat.type === 'group' && chat.createdBy === me.uid && (
                <button
                  onClick={async () => {
                    await deleteChat(chat.id);
                    onChatDeletedOrLeft();
                    onToast('Group deleted');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete group
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
