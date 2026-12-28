import { useState } from 'react';
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { formatChatListTime, formatDuration } from '../lib/mediaUtils';
import type { CallSession, UserProfile } from '../types/chat';
import { Avatar } from './Avatar';

interface CallsViewProps {
  me: UserProfile;
  calls: CallSession[];
  usersByUid: Map<string, UserProfile>;
  onStartCall: (peer: UserProfile, type: 'voice' | 'video', isSelfTest?: boolean) => void;
}

export function CallsView({ me, calls, usersByUid, onStartCall }: CallsViewProps) {
  const [filter, setFilter] = useState<'all' | 'missed'>('all');

  const sorted = [...calls].sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
  const filtered =
    filter === 'missed'
      ? sorted.filter((c) => c.status === 'missed' || (c.status === 'declined' && c.calleeUid === me.uid))
      : sorted;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#0F191B]">
      <div className="px-5 py-4 border-b border-stone-200/75 dark:border-white/[0.07] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[20px] font-bold tracking-tight text-stone-900 dark:text-[#F0F5F4]">
              Calls
            </h2>
            <p className="text-xs text-stone-500 dark:text-[#8CA09D]">
              End-to-end encrypted WebRTC
            </p>
          </div>
          <button
            onClick={() => onStartCall(me, 'video', true)}
            className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-white/[0.07] hover:bg-stone-200/80 dark:hover:bg-white/[0.11] text-xs font-medium text-stone-700 dark:text-[#DDE7E5] transition-colors whitespace-nowrap cursor-pointer"
          >
            Test mic &amp; cam
          </button>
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
            All
          </button>
          <button
            onClick={() => setFilter('missed')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              filter === 'missed'
                ? 'bg-white dark:bg-[#162629] text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-[#8CA09D]'
            }`}
          >
            Missed
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto vaarta-scroll p-3">
        {filtered.length === 0 ? (
          <div className="py-14 px-4 text-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-500/15 to-amber-500/10 text-teal-700 dark:text-teal-300 ring-1 ring-teal-600/15 dark:ring-teal-400/20 flex items-center justify-center mx-auto mb-4">
              <Phone className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-semibold text-stone-800 dark:text-[#E6EDEB]">
              {filter === 'missed' ? 'No missed calls' : 'No call history yet'}
            </p>
            <p className="text-xs text-stone-500 dark:text-[#8CA09D] mt-1.5 max-w-xs mx-auto leading-relaxed">
              Open any direct chat to start a private voice or video call, or run a quick mic and camera check above.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {filtered.map((call) => {
              const isOutgoing = call.callerUid === me.uid;
              const otherUid = isOutgoing ? call.calleeUid : call.callerUid;
              const otherName = isOutgoing ? call.calleeName : call.callerName;
              const otherColor = isOutgoing ? call.calleeColor : call.callerColor;
              const isMissed = call.status === 'missed' || call.status === 'declined';
              const peerProfile = usersByUid.get(otherUid);

              return (
                <div
                  key={call.id}
                  className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <Avatar name={otherName} color={otherColor} size="md" />
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        isMissed
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {otherName}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isMissed ? (
                        <PhoneMissed className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : isOutgoing ? (
                        <PhoneOutgoing className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span>{isMissed ? 'Missed' : isOutgoing ? 'Outgoing' : 'Incoming'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatChatListTime(call.startedAtMs)}</span>
                      {call.durationSec > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatDuration(call.durationSec)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {peerProfile && (
                    <button
                      onClick={() => onStartCall(peerProfile, call.type)}
                      className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors"
                      aria-label={`Call ${otherName}`}
                    >
                      {call.type === 'video' ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Personal calls are peer-to-peer and encrypted with DTLS-SRTP.</span>
      </div>
    </div>
  );
}
