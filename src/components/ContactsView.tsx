import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Copy,
  MessageSquare,
  Phone,
  Search,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { formatLastSeen } from '../lib/mediaUtils';
import type { StatusUpdate, UserBadge, UserProfile } from '../types/chat';
import { Avatar } from './Avatar';
import { BadgeTag } from './BadgeTag';

interface ContactsViewProps {
  me: UserProfile;
  users: UserProfile[];
  statuses: StatusUpdate[];
  verifiedUids?: Set<string>;
  badgesByUid?: Map<string, UserBadge>;
  onMessagePeer: (peer: UserProfile) => void;
  onCallPeer: (peer: UserProfile, type: 'voice' | 'video') => void;
  onOpenNewGroup: () => void;
  onCopyInvite: () => void;
}

export function ContactsView({
  me,
  users,
  statuses,
  verifiedUids,
  badgesByUid,
  onMessagePeer,
  onCallPeer,
  onOpenNewGroup,
  onCopyInvite,
}: ContactsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'online'>('all');

  const now = Date.now();
  const statusAuthors = useMemo(() => {
    const map = new Map<string, boolean>();
    statuses.forEach((s) => {
      if (s.expiresAtMs > now) {
        const seen = s.viewedBy.includes(me.uid);
        if (!map.has(s.authorUid)) {
          map.set(s.authorUid, !seen);
        } else if (!seen) {
          map.set(s.authorUid, true);
        }
      }
    });
    return map;
  }, [statuses, me.uid, now]);

  const others = useMemo(() => {
    return users.filter((u) => u.uid !== me.uid);
  }, [users, me.uid]);

  const onlineCount = others.filter((u) => u.isOnline).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...others]
      .filter((u) => (filter === 'online' ? u.isOnline : true))
      .filter((u) => {
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.handle.toLowerCase().includes(q) ||
          (u.about || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [others, search, filter]);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#0F191B]">
      <div className="px-4 pt-4 pb-3 border-b border-stone-200/75 dark:border-white/[0.07] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[20px] font-bold tracking-tight text-stone-900 dark:text-[#F0F5F4]">
              Contacts
            </h2>
            <p className="text-xs text-stone-500 dark:text-[#8CA09D] tabular-nums">
              {others.length} {others.length === 1 ? 'person' : 'people'} on Vaarta
              <span aria-hidden="true"> · </span>
              {onlineCount} online
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenNewGroup}
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-stone-500 dark:text-[#96ABA8] hover:bg-stone-100 dark:hover:bg-white/[0.07] vaarta-press cursor-pointer"
              title="New group"
              aria-label="New group"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              onClick={onCopyInvite}
              className="vaarta-brand-btn min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-white transition-all vaarta-press cursor-pointer"
              title="Copy invite link"
              aria-label="Copy invite link"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 dark:text-[#6E8582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people by name or @handle..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-stone-100/90 dark:bg-white/[0.05] border border-transparent focus:border-teal-600/35 dark:focus:border-teal-400/35 focus:bg-white dark:focus:bg-[#132023] text-sm text-stone-900 dark:text-[#ECF1EF] placeholder:text-stone-400 dark:placeholder:text-[#6E8582] transition-all"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-100/90 dark:bg-white/[0.05]">
          <button
            onClick={() => setFilter('all')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              filter === 'all'
                ? 'bg-white dark:bg-[#162629] text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-[#8CA09D]'
            }`}
          >
            All ({others.length})
          </button>
          <button
            onClick={() => setFilter('online')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              filter === 'online'
                ? 'bg-white dark:bg-[#162629] text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-[#8CA09D]'
            }`}
          >
            Online ({onlineCount})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto vaarta-scroll p-2 space-y-1">
        {filtered.length === 0 ? (
          <div className="py-12 px-5 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {search.trim()
                ? 'No matching contacts found'
                : filter === 'online'
                  ? 'No one else is online right now'
                  : 'Invite friends to start chatting'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
              Anyone who signs into Vaarta automatically appears here in real time so you can message or call them in one tap.
            </p>
            <button
              onClick={onCopyInvite}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy invite link
            </button>
          </div>
        ) : (
          filtered.map((peer) => {
            const hasStatus = statusAuthors.has(peer.uid);
            const hasUnseen = statusAuthors.get(peer.uid) === true;
            const ring = hasStatus ? (hasUnseen ? 'unseen' : 'seen') : 'none';
            const lastSeenLabel = peer.isOnline ? 'Online' : formatLastSeen(peer.lastSeen);

            return (
              <div
                key={peer.uid}
                className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <button
                  onClick={() => onMessagePeer(peer)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <Avatar
                    name={peer.displayName}
                    color={peer.avatarColor}
                    photoUrl={peer.photoUrl}
                    size="md"
                    online={peer.isOnline}
                    ring={ring}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1 flex-wrap">
                      <span className="truncate">{peer.displayName}</span>
                      {verifiedUids?.has(peer.uid) && (
                        <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                      <BadgeTag badge={badgesByUid?.get(peer.uid)} />
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      <span className={peer.isOnline ? 'text-teal-700 dark:text-teal-400 font-medium' : ''}>
                        {lastSeenLabel}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">@{peer.handle}</span>
                    </p>
                    {peer.about && (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                        {peer.about}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => onMessagePeer(peer)}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors"
                    title={`Message ${peer.displayName}`}
                    aria-label={`Message ${peer.displayName}`}
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onCallPeer(peer, 'voice')}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                    title={`Voice call ${peer.displayName}`}
                    aria-label={`Voice call ${peer.displayName}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onCallPeer(peer, 'video')}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                    title={`Video call ${peer.displayName}`}
                    aria-label={`Video call ${peer.displayName}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
        <span>Synced automatically on sign-in</span>
        <button
          onClick={onCopyInvite}
          className="text-teal-700 dark:text-teal-400 font-medium hover:underline"
        >
          Invite link
        </button>
      </div>
    </div>
  );
}
