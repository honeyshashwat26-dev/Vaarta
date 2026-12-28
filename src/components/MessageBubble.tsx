import { memo, useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckCheck,
  CheckSquare,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Forward,
  Loader2,
  Lock,
  MapPin,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Receipt,
  SmilePlus,
  Square,
  Star,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { loadDecryptedMediaUrl } from '../lib/chatService';
import { extractFirstUrl, formatBytes, formatMessageTime } from '../lib/mediaUtils';
import {
  QUICK_EMOJIS,
  REACTION_EMOJIS,
  type DecryptedMessage,
} from '../types/chat';
import { VoicePlayer } from './VoicePlayer';
import { RichMessageText } from './RichMessageText';

interface MessageBubbleProps {
  msg: DecryptedMessage;
  isOwn: boolean;
  myUid: string;
  isGroup: boolean;
  aesKey: CryptoKey | null;
  readReceiptsEnabled: boolean;
  fontSize?: 'sm' | 'md' | 'lg';
  density?: 'compact' | 'comfortable';
  isViewedOnce?: boolean;
  rsvpMap?: Record<string, 'going' | 'maybe' | 'no'>;
  checklistMap?: Record<number, boolean>;
  onMarkViewOnce?: (msgId: string) => void;
  onRsvp?: (msgId: string, status: 'going' | 'maybe' | 'no') => void;
  onToggleChecklist?: (msgId: string, idx: number) => void;
  onPin?: (msg: DecryptedMessage) => void;
  onRemind?: (msg: DecryptedMessage) => void;
  onReply: (msg: DecryptedMessage) => void;
  onReact: (msg: DecryptedMessage, emoji: string) => void;
  onStar: (msg: DecryptedMessage) => void;
  onEdit: (msg: DecryptedMessage) => void;
  onDelete: (msg: DecryptedMessage) => void;
  onForward: (msg: DecryptedMessage) => void;
  onVotePoll: (msg: DecryptedMessage, idx: number) => void;
  onOpenImage: (url: string, caption?: string) => void;
  onStartChatWithContact?: (uid: string) => void;
}

export const MessageBubble = memo(function MessageBubble({
  msg,
  isOwn,
  myUid,
  isGroup,
  aesKey,
  readReceiptsEnabled,
  fontSize = 'md',
  density = 'comfortable',
  isViewedOnce = false,
  rsvpMap,
  checklistMap,
  onMarkViewOnce,
  onRsvp,
  onToggleChecklist,
  onPin,
  onRemind,
  onReply,
  onReact,
  onStar,
  onEdit,
  onDelete,
  onForward,
  onVotePoll,
  onOpenImage,
  onStartChatWithContact,
}: MessageBubbleProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreEmojis, setMoreEmojis] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);

  useEffect(() => {
    if (!msg.mediaId || !aesKey || (msg.type !== 'image' && msg.type !== 'file')) return;
    if (msg.type === 'image') {
      let active = true;
      setMediaLoading(true);
      loadDecryptedMediaUrl(msg.chatId, msg.mediaId, aesKey).then((url) => {
        if (!active) return;
        setMediaUrl(url);
        setMediaLoading(false);
      });
      return () => {
        active = false;
      };
    }
  }, [msg.mediaId, msg.chatId, msg.type, aesKey]);

  if (msg.type === 'system') {
    return (
      <div className="flex justify-center my-3 px-4">
        <div className="vaarta-glass inline-flex items-center gap-1.5 max-w-md text-center px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-[#111E21]/85 border border-stone-200/75 dark:border-white/[0.08] text-[11px] leading-relaxed text-stone-600 dark:text-[#A3B5B2] shadow-2xs">
          <Lock className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
          <span>{msg.payload?.systemText || 'End-to-end encrypted update'}</span>
        </div>
      </div>
    );
  }

  const isStarred = (msg.starredBy || []).includes(myUid);
  const othersRead = (msg.readBy || []).some((u) => u !== myUid);
  const reactionsEntries = Object.entries(msg.reactions || {});
  const groupedReactions = reactionsEntries.reduce<Record<string, number>>((acc, [, em]) => {
    acc[em] = (acc[em] || 0) + 1;
    return acc;
  }, {});

  const handleFileDownload = async () => {
    let url = mediaUrl;
    if (!url && msg.mediaId) {
      setMediaLoading(true);
      url = await loadDecryptedMediaUrl(msg.chatId, msg.mediaId, aesKey);
      setMediaLoading(false);
      setMediaUrl(url);
    }
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = msg.payload?.fileName || 'vaarta-file';
    a.click();
  };

  const linkUrl = msg.type === 'text' ? extractFirstUrl(msg.payload?.text) : null;

  // Poll tallies
  const pollOptions = msg.payload?.pollOptions || [];
  const allVoteEntries = Object.values(msg.pollVotes || {});
  const totalVoters = allVoteEntries.filter((v) => v.length > 0).length;

  const textSizeClass = fontSize === 'sm' ? 'text-[12.5px]' : fontSize === 'lg' ? 'text-[15.5px]' : 'text-[14px]';
  const spacingClass = density === 'compact' ? 'my-0.5' : 'my-1';

  return (
    <div
      className={`group flex flex-col ${isOwn ? 'items-end vaarta-msg-out' : 'items-start vaarta-msg-in'} px-3 sm:px-5 ${spacingClass} relative`}
    >
      <div className={`relative max-w-[84%] sm:max-w-[68%] flex items-end gap-1.5 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
        <div
          className={`relative rounded-[20px] ${density === 'compact' ? 'px-3 py-1.5' : 'px-4 py-2.5'} transition-colors ${
            msg.payload?.sticker && !msg.deletedForEveryone
              ? 'bg-transparent shadow-none p-1'
              : isOwn
                ? 'vaarta-bubble-out text-white rounded-br-[6px]'
                : 'bg-white dark:bg-[#132125] text-stone-900 dark:text-[#EDF2F0] border border-stone-200/75 dark:border-white/[0.07] shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-bl-[6px]'
          } ${msg.deletedForEveryone ? 'opacity-70 italic' : ''}`}
        >
          {/* Sender name in groups */}
          {isGroup && !isOwn && (
            <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 mb-0.5">
              {msg.senderName}
            </p>
          )}

          {/* Forwarded label */}
          {msg.forwarded && !msg.deletedForEveryone && (
            <p
              className={`flex items-center gap-1 text-[10px] mb-1 italic ${
                isOwn ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              <Forward className="w-3 h-3" />
              Forwarded
            </p>
          )}

          {/* Reply quote */}
          {msg.replyToId && !msg.deletedForEveryone && (
            <div
              className={`mb-1.5 px-2.5 py-1.5 rounded-lg text-[11px] ${
                isOwn
                  ? 'bg-white/12 text-teal-50 border border-white/15'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80'
              }`}
            >
              <p className="font-semibold text-[10px] opacity-90">{msg.replyToSender}</p>
              <p className="truncate opacity-80">{msg.payload?.replySnippet || 'Encrypted message'}</p>
            </div>
          )}

          {/* Content by type */}
          {msg.decryptFailed ? (
            <p className="text-xs italic opacity-75 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              Encrypted with a different device key
            </p>
          ) : msg.deletedForEveryone ? (
            <p className="text-sm">This message was deleted</p>
          ) : msg.payload?.sticker ? (
            <div className={`w-32 h-32 rounded-3xl bg-gradient-to-br ${msg.payload.sticker.bg} text-white flex flex-col items-center justify-center shadow-md`}>
              <span className="text-5xl leading-none">{msg.payload.sticker.emoji}</span>
              <span className="mt-1.5 text-[11px] font-semibold tracking-wide opacity-95">{msg.payload.sticker.label}</span>
            </div>
          ) : msg.payload?.event ? (
            <div className="min-w-[220px] space-y-2">
              <div className="flex items-start gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isOwn ? 'bg-white/20 text-white' : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'}`}>
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug">{msg.payload.event.title}</p>
                  <p className="text-[11px] opacity-80">{msg.payload.event.dateTime}</p>
                  {msg.payload.event.place && <p className="text-[11px] opacity-75 truncate">{msg.payload.event.place}</p>}
                </div>
              </div>
              {onRsvp && (
                <div className="grid grid-cols-3 gap-1 pt-1">
                  {(['going', 'maybe', 'no'] as const).map((status) => {
                    const active = rsvpMap?.[myUid] === status;
                    const count = Object.values(rsvpMap || {}).filter((v) => v === status).length;
                    return (
                      <button
                        key={status}
                        onClick={() => onRsvp(msg.id, status)}
                        className={`py-1 rounded-lg text-[10px] font-medium capitalize border transition-colors ${
                          active
                            ? isOwn
                              ? 'bg-white text-teal-800 border-white'
                              : 'bg-teal-700 text-white border-teal-700'
                            : isOwn
                              ? 'border-white/25 bg-white/10 hover:bg-white/20'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {status === 'no' ? "Can't" : status} {count > 0 ? `(${count})` : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : msg.payload?.checklist ? (
            <div className="min-w-[220px] space-y-2">
              <p className="text-sm font-semibold flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 shrink-0" />
                <span>{msg.payload.checklist.title}</span>
              </p>
              <div className="space-y-1">
                {msg.payload.checklist.items.map((item, idx) => {
                  const checked = Boolean(checklistMap?.[idx]);
                  return (
                    <button
                      key={idx}
                      onClick={() => onToggleChecklist?.(msg.id, idx)}
                      className="w-full flex items-center gap-2 text-left text-xs py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 px-1"
                    >
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 shrink-0 opacity-90" />
                      ) : (
                        <Square className="w-3.5 h-3.5 shrink-0 opacity-60" />
                      )}
                      <span className={checked ? 'line-through opacity-70' : ''}>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : msg.payload?.splitBill ? (
            <div className="min-w-[220px] space-y-1.5">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 shrink-0 opacity-90" />
                <p className="text-sm font-semibold truncate">{msg.payload.splitBill.title}</p>
              </div>
              <p className="font-mono text-base font-bold tabular-nums">
                {msg.payload.splitBill.currency}{msg.payload.splitBill.total.toFixed(2)}
              </p>
              <p className="text-[11px] opacity-85">
                Split {msg.payload.splitBill.participants.length} ways ·{' '}
                <strong className="font-mono">
                  {msg.payload.splitBill.currency}
                  {(msg.payload.splitBill.total / Math.max(1, msg.payload.splitBill.participants.length)).toFixed(2)}
                </strong>{' '}
                each
              </p>
              <p className="text-[10px] opacity-75 truncate">
                With: {msg.payload.splitBill.participants.join(', ')}
              </p>
            </div>
          ) : msg.type === 'text' ? (
            <div className="space-y-1.5">
              {msg.payload?.noteCategory && msg.payload.noteCategory !== 'general' && (
                <span
                  className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider ${
                    isOwn ? 'bg-white/20 text-white' : 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                  }`}
                >
                  {msg.payload.noteCategory}
                </span>
              )}
              <p className={`${textSizeClass} leading-relaxed whitespace-pre-wrap break-words`}>
                <RichMessageText text={msg.payload?.text || ''} isOwn={isOwn} />
              </p>
              {linkUrl && (
                <a
                  href={linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg truncate ${
                    isOwn
                      ? 'bg-white/12 text-teal-50 hover:bg-white/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400 hover:bg-slate-200/80'
                  }`}
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">{linkUrl.replace(/^https?:\/\//, '')}</span>
                </a>
              )}
            </div>
          ) : msg.type === 'voice' ? (
            <VoicePlayer
              chatId={msg.chatId}
              mediaId={msg.mediaId}
              aesKey={aesKey}
              durationSec={msg.durationSec}
              peaks={msg.payload?.peaks}
              isOwn={isOwn}
            />
          ) : msg.type === 'image' ? (
            msg.payload?.viewOnce && isViewedOnce ? (
              <div className="flex items-center gap-2 px-2 py-1.5 text-xs italic opacity-75">
                <Eye className="w-3.5 h-3.5" />
                <span>Opened (View-once photo)</span>
              </div>
            ) : msg.payload?.viewOnce && !isOwn ? (
              <button
                onClick={() => {
                  if (!mediaUrl) return;
                  onOpenImage(mediaUrl, 'View-once encrypted photo');
                  onMarkViewOnce?.(msg.id);
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-xs font-medium"
              >
                <Eye className="w-4 h-4 shrink-0" />
                <span>Tap to view once photo</span>
              </button>
            ) : (
              <div className="space-y-1.5">
                {mediaLoading ? (
                  <div className="w-56 h-40 rounded-xl bg-black/10 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin opacity-75" />
                  </div>
                ) : mediaUrl ? (
                  <button
                    onClick={() => onOpenImage(mediaUrl, msg.payload?.caption)}
                    className="block rounded-xl overflow-hidden max-w-[260px] sm:max-w-[300px]"
                  >
                    <img
                      src={mediaUrl}
                      alt={msg.payload?.caption || 'Encrypted photo'}
                      className="w-full max-h-72 object-cover"
                    />
                  </button>
                ) : (
                  <div className="w-56 h-32 rounded-xl bg-black/10 flex items-center justify-center text-xs opacity-75">
                    Photo unavailable
                  </div>
                )}
                {msg.payload?.viewOnce && (
                  <p className="text-[10px] opacity-80 flex items-center gap-1">
                    <Eye className="w-3 h-3" /> Sent as view-once
                  </p>
                )}
                {msg.payload?.caption && (
                  <p className="text-[13px] leading-snug">{msg.payload.caption}</p>
                )}
              </div>
            )
          ) : msg.type === 'file' ? (
            <button
              onClick={handleFileDownload}
              className={`flex items-center gap-3 p-2 rounded-xl min-w-[200px] text-left transition-colors ${
                isOwn ? 'bg-white/12 hover:bg-white/20' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isOwn ? 'bg-white/20 text-white' : 'bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-400'
                }`}
              >
                {mediaLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{msg.payload?.fileName || 'Document'}</p>
                <p className="text-[10px] opacity-75 tabular-nums">{formatBytes(msg.mediaSize)}</p>
              </div>
              <Download className="w-4 h-4 shrink-0 opacity-80" />
            </button>
          ) : msg.type === 'location' ? (
            <a
              href={`https://www.openstreetmap.org/?mlat=${msg.payload?.lat}&mlon=${msg.payload?.lng}#map=15/${msg.payload?.lat}/${msg.payload?.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center gap-3 p-2 rounded-xl min-w-[210px] ${
                isOwn ? 'bg-white/12 hover:bg-white/20' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70'
              }`}
            >
              <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{msg.payload?.placeLabel || 'Shared location'}</p>
                <p className="font-mono text-[10px] opacity-75 tabular-nums">
                  {msg.payload?.lat?.toFixed(4)}, {msg.payload?.lng?.toFixed(4)}
                </p>
              </div>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
            </a>
          ) : msg.type === 'contact' ? (
            <div className="min-w-[200px] space-y-2">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isOwn ? 'bg-white/20' : 'bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-400'}`}>
                  <UserIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{msg.payload?.contactName}</p>
                  <p className="font-mono text-[10px] opacity-75 truncate">@{msg.payload?.contactHandle}</p>
                </div>
              </div>
              {msg.payload?.contactUid && onStartChatWithContact && (
                <button
                  onClick={() => onStartChatWithContact(msg.payload!.contactUid!)}
                  className={`w-full py-1.5 rounded-lg text-xs font-medium ${
                    isOwn ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300'
                  }`}
                >
                  Message
                </button>
              )}
            </div>
          ) : msg.type === 'poll' ? (
            <div className="min-w-[230px] sm:min-w-[260px] space-y-2">
              <p className="text-sm font-semibold leading-snug">{msg.payload?.pollQuestion}</p>
              <p className="text-[10px] opacity-75">
                {msg.pollMulti ? 'Multi-select' : 'Single choice'}
                {msg.payload?.pollAnonymous ? ' · Anonymous' : ''}
                {typeof msg.payload?.pollCorrectIndex === 'number' ? ' · Quiz' : ''}
                {' · '}{totalVoters} vote{totalVoters === 1 ? '' : 's'}
              </p>
              <div className="space-y-1.5">
                {pollOptions.map((opt, idx) => {
                  const count = allVoteEntries.filter((arr) => arr.includes(idx)).length;
                  const pct = totalVoters > 0 ? Math.round((count / totalVoters) * 100) : 0;
                  const mine = (msg.pollVotes?.[myUid] || []).includes(idx);
                  const myVotedAny = (msg.pollVotes?.[myUid] || []).length > 0;
                  const isCorrect = msg.payload?.pollCorrectIndex === idx;
                  return (
                    <button
                      key={idx}
                      onClick={() => onVotePoll(msg, idx)}
                      className={`w-full text-left rounded-lg overflow-hidden relative px-2.5 py-2 border transition-colors ${
                        myVotedAny && isCorrect
                          ? 'border-emerald-400 bg-emerald-500/20'
                          : isOwn
                            ? 'border-white/25 bg-white/10 hover:bg-white/15'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100'
                      }`}
                    >
                      <div
                        className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                          isOwn ? 'bg-white/20' : 'bg-teal-500/20 dark:bg-teal-400/20'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 font-medium truncate">
                          {mine && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span className="truncate">{opt}</span>
                          {myVotedAny && isCorrect && (
                            <span className="text-[9px] font-semibold uppercase text-emerald-300">Correct</span>
                          )}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums shrink-0 opacity-85">
                          {count} ({pct}%)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Meta row */}
          <div
            className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
              msg.payload?.sticker && !msg.deletedForEveryone
                ? 'text-slate-500 dark:text-slate-400'
                : isOwn
                  ? 'text-teal-100/90'
                  : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {msg.payload?.silent && <BellOff className="w-2.5 h-2.5 opacity-80" />}
            {isStarred && <Star className="w-2.5 h-2.5 fill-current" />}
            {msg.edited && !msg.deletedForEveryone && <span>edited</span>}
            <span className="font-mono">{formatMessageTime(msg.createdAtMs)}</span>
            {isOwn && !msg.deletedForEveryone && (
              othersRead && readReceiptsEnabled ? (
                <CheckCheck className="w-3.5 h-3.5 text-teal-200" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5 opacity-65" />
              )
            )}
          </div>
        </div>

        {/* Action trigger */}
        {!msg.deletedForEveryone && (
          <div className="relative opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0 mb-1">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="vaarta-glass w-7 h-7 rounded-full bg-white/90 dark:bg-[#152428]/90 border border-stone-200/80 dark:border-white/10 text-stone-500 dark:text-[#96ABA8] flex items-center justify-center shadow-sm hover:text-stone-900 dark:hover:text-white cursor-pointer"
              aria-label="Message actions"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                <div
                  className={`absolute bottom-8 z-40 w-48 bg-white dark:bg-[#162125] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 vaarta-pop ${
                    isOwn ? 'right-0 origin-bottom-right' : 'left-0 origin-bottom-left'
                  }`}
                >
                  <div className="flex items-center justify-between px-1.5 py-1 border-b border-slate-100 dark:border-slate-800 mb-1">
                    {REACTION_EMOJIS.map((em) => (
                      <button
                        key={em}
                        onClick={() => {
                          onReact(msg, em);
                          setMenuOpen(false);
                        }}
                        className="text-base hover:scale-125 transition-transform px-0.5"
                      >
                        {em}
                      </button>
                    ))}
                    <button
                      onClick={() => setMoreEmojis((v) => !v)}
                      className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      title="More emojis"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {moreEmojis && (
                    <div className="grid grid-cols-6 gap-0.5 p-1 mb-1 max-h-28 overflow-y-auto vaarta-scroll border-b border-slate-100 dark:border-slate-800">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          onClick={() => {
                            onReact(msg, em);
                            setMoreEmojis(false);
                            setMenuOpen(false);
                          }}
                          className="text-base p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={() => {
                      onReply(msg);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5" />
                    Reply
                  </button>
                  {onPin && (
                    <button
                      onClick={() => {
                        onPin(msg);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      Pin in chat
                    </button>
                  )}
                  {onRemind && (
                    <button
                      onClick={() => {
                        onRemind(msg);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      Remind me
                    </button>
                  )}
                  <button
                    onClick={() => {
                      onStar(msg);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <Star className="w-3.5 h-3.5" />
                    {isStarred ? 'Unstar' : 'Star'}
                  </button>
                  <button
                    onClick={() => {
                      onForward(msg);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <Forward className="w-3.5 h-3.5" />
                    Forward
                  </button>
                  {msg.type === 'text' && msg.payload?.text && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(msg.payload!.text!).catch(() => {});
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy text
                    </button>
                  )}
                  {isOwn && msg.type === 'text' && (
                    <button
                      onClick={() => {
                        onEdit(msg);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit message
                    </button>
                  )}
                  {isOwn && (
                    <button
                      onClick={() => {
                        onDelete(msg);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete for everyone
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Reactions bar */}
      {Object.keys(groupedReactions).length > 0 && (
        <div className={`flex flex-wrap gap-1 mt-0.5 ${isOwn ? 'mr-1' : 'ml-1'}`}>
          {Object.entries(groupedReactions).map(([em, count]) => (
            <button
              key={em}
              onClick={() => onReact(msg, em)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white dark:bg-[#172327] border border-slate-200 dark:border-slate-700 text-[11px] shadow-xs vaarta-pop vaarta-press"
            >
              <span>{em}</span>
              {count > 1 && <span className="font-mono text-[10px] text-slate-500 tabular-nums">{count}</span>}
            </button>
          ))}
        </div>
      )}

      {/* Subtle quick react button placeholder suppressed cleanly */}
      {false && <SmilePlus />}
    </div>
  );
});
