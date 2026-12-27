import { useState } from 'react';
import {
  Archive,
  BellOff,
  Clock,
  LogOut,
  Pin,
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
  removeMemberFromGroup,
  toggleMemberAdmin,
  updateChatPref,
  updateGroupSettings,
} from '../lib/chatService';
import { formatDisappearingLabel, formatMessageTime } from '../lib/mediaUtils';
import type {
  Chat,
  ChatMember,
  DecryptedMessage,
  UserChatPref,
  UserProfile,
} from '../types/chat';
import { Avatar } from './Avatar';

interface ChatInfoDrawerProps {
  chat: Chat;
  me: UserProfile;
  peer?: UserProfile;
  members: ChatMember[];
  allUsers: UserProfile[];
  messages: DecryptedMessage[];
  chatPref?: UserChatPref;
  aesKey: CryptoKey | null;
  onClose: () => void;
  onOpenSafetyNumber: (peer: UserProfile) => void;
  onChatDeletedOrLeft: () => void;
  onToast: (msg: string) => void;
}

export function ChatInfoDrawer({
  chat,
  me,
  peer,
  members,
  allUsers,
  messages,
  chatPref,
  aesKey,
  onClose,
  onOpenSafetyNumber,
  onChatDeletedOrLeft,
  onToast,
}: ChatInfoDrawerProps) {
  const [tab, setTab] = useState<'overview' | 'starred'>('overview');
  const [editingTitle, setEditingTitle] = useState(chat.title);
  const [editingDesc, setEditingDesc] = useState(chat.description);
  const [addingOpen, setAddingOpen] = useState(false);

  const isAdmin = chat.adminUids.includes(me.uid);
  const displayName =
    chat.type === 'self' ? 'Notes to Self' : chat.type === 'group' ? chat.title : peer?.displayName || 'Contact';
  const starredMessages = messages.filter((m) => (m.starredBy || []).includes(me.uid) && !m.deletedForEveryone);
  const candidatesToAdd = allUsers.filter((u) => !chat.memberUids.includes(u.uid));

  const saveGroupInfo = async () => {
    if (!editingTitle.trim()) return;
    await updateGroupSettings(chat.id, {
      title: editingTitle.trim().slice(0, 80),
      description: editingDesc.trim().slice(0, 240),
    });
    onToast('Group updated');
  };

  return (
    <aside className="w-full lg:w-80 shrink-0 h-full bg-white dark:bg-[#111A1D] border-l border-slate-200 dark:border-slate-800 flex flex-col animate-settle">
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
          {chat.type === 'group' ? 'Group info' : 'Chat info'}
        </h3>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-4 pt-3">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            onClick={() => setTab('overview')}
            className={`py-1.5 text-xs font-medium rounded-lg ${
              tab === 'overview'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => setTab('starred')}
            className={`py-1.5 text-xs font-medium rounded-lg ${
              tab === 'starred'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Starred ({starredMessages.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto vaarta-scroll p-4 space-y-5">
        {tab === 'starred' ? (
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
              <h4 className="mt-3 font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                {displayName}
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
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {m.displayName} {m.uid === me.uid ? '(You)' : ''}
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
