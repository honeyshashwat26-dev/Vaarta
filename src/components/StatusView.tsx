import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  Lock,
  Pin,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  Type,
  VolumeX,
  X,
} from 'lucide-react';
import {
  deleteStatusUpdate,
  markStatusViewed,
  postStatusUpdate,
} from '../lib/chatService';
import { compressImageToBase64, formatRelativeTime } from '../lib/mediaUtils';
import {
  STATUS_GRADIENTS,
  type ArchivedStatusItem,
  type EventTheme,
  type StatusFont,
  type StatusGradient,
  type StatusUpdate,
  type UserBadge,
  type UserProfile,
} from '../types/chat';
import { Avatar } from './Avatar';
import { BadgeTag } from './BadgeTag';

interface StatusViewProps {
  me: UserProfile;
  statuses: StatusUpdate[];
  disabledPostingReason?: string | null;
  featuredStatusId?: string;
  eventTheme?: EventTheme;
  eventBannerText?: string;
  leaderboardEnabled?: boolean;
  verifiedUids?: Set<string>;
  badgesByUid?: Map<string, UserBadge>;
  users?: UserProfile[];
  mutedStatusUids?: string[];
  statusArchive?: ArchivedStatusItem[];
  statusMood?: string;
  onToggleMuteStatus?: (uid: string) => void;
  onArchiveStatus?: (st: StatusUpdate) => void;
  onReplyToStatus: (authorUid: string, snippet: string) => void;
}

const EVENT_THEME_STYLES: Record<Exclude<EventTheme, 'none'>, { label: string; className: string }> = {
  diwali: {
    label: 'Diwali Drop',
    className: 'bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-rose-500/15 border-amber-300/70 dark:border-amber-800/70 text-amber-900 dark:text-amber-200',
  },
  new_year: {
    label: 'New Year Drop',
    className: 'bg-gradient-to-r from-indigo-500/15 via-teal-500/15 to-emerald-500/15 border-indigo-300/70 dark:border-indigo-800/70 text-indigo-900 dark:text-indigo-200',
  },
  launch: {
    label: 'Launch Day',
    className: 'bg-gradient-to-r from-teal-500/15 via-cyan-500/15 to-emerald-500/15 border-teal-300/70 dark:border-teal-800/70 text-teal-900 dark:text-teal-200',
  },
};

export function StatusView({
  me,
  statuses,
  disabledPostingReason,
  featuredStatusId,
  eventTheme = 'none',
  eventBannerText,
  leaderboardEnabled = true,
  verifiedUids,
  badgesByUid,
  users = [],
  mutedStatusUids = [],
  statusArchive = [],
  statusMood,
  onToggleMuteStatus,
  onArchiveStatus,
  onReplyToStatus,
}: StatusViewProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [gradient, setGradient] = useState<StatusGradient>('teal');
  const [fontStyle, setFontStyle] = useState<StatusFont>('display');
  const [privacy, setPrivacy] = useState<'all' | 'only_me'>('all');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [moodInput, setMoodInput] = useState(statusMood || '');
  const [posting, setPosting] = useState(false);

  const [viewerGroup, setViewerGroup] = useState<StatusUpdate[] | null>(null);
  const [viewerIdx, setViewerIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [showViewersList, setShowViewersList] = useState(false);
  const [showMuted, setShowMuted] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const userNameById = new Map(users.map((u) => [u.uid, u.displayName]));
  const now = Date.now();
  const activeStatuses = statuses.filter((s) => s.expiresAtMs > now);
  const myStatuses = activeStatuses.filter((s) => s.authorUid === me.uid);
  const spotlightStatus = featuredStatusId
    ? activeStatuses.find((s) => s.id === featuredStatusId && s.privacy === 'all') || null
    : null;
  const othersAllGrouped = Array.from(
    activeStatuses
      .filter((s) => s.authorUid !== me.uid)
      .reduce((map, st) => {
        const list = map.get(st.authorUid) || [];
        list.push(st);
        map.set(st.authorUid, list);
        return map;
      }, new Map<string, StatusUpdate[]>())
      .values()
  );
  const othersGrouped = othersAllGrouped.filter((g) => !mutedStatusUids.includes(g[0].authorUid));
  const mutedGrouped = othersAllGrouped.filter((g) => mutedStatusUids.includes(g[0].authorUid));

  // Privacy-safe Creators Leaderboard computed solely from public 24h statuses
  const leaderboard = leaderboardEnabled
    ? Array.from(
        activeStatuses
          .filter((s) => s.privacy === 'all')
          .reduce((map, st) => {
            const curr = map.get(st.authorUid) || {
              uid: st.authorUid,
              name: st.authorName,
              color: st.authorAvatarColor,
              stories: 0,
              views: 0,
            };
            curr.stories += 1;
            curr.views += st.viewedBy?.length || 0;
            map.set(st.authorUid, curr);
            return map;
          }, new Map<string, { uid: string; name: string; color: string; stories: number; views: number }>())
          .values()
      )
        .sort((a, b) => b.views - a.views || b.stories - a.stories)
        .slice(0, 5)
    : [];

  const currentStory = viewerGroup ? viewerGroup[viewerIdx] : null;

  // Mark status viewed
  useEffect(() => {
    if (!currentStory) return;
    if (!currentStory.viewedBy.includes(me.uid)) {
      markStatusViewed(currentStory.id, currentStory.viewedBy, me.uid);
    }
  }, [currentStory?.id, me.uid]);

  // Auto-advance timer
  useEffect(() => {
    if (!currentStory || paused) return;
    setProgress(0);
    const stepMs = 100;
    const durationMs = 6000;
    const id = window.setInterval(() => {
      setProgress((p) => {
        const next = p + (stepMs / durationMs) * 100;
        if (next >= 100) {
          if (viewerGroup && viewerIdx < viewerGroup.length - 1) {
            setViewerIdx((i) => i + 1);
          } else {
            setViewerGroup(null);
          }
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [currentStory?.id, paused, viewerIdx, viewerGroup?.length]);

  const handleImagePick = async (file: File | undefined) => {
    if (!file) return;
    const res = await compressImageToBase64(file, 900, 0.72);
    setImageDataUrl(res.dataUrl);
    setMode('image');
  };

  const handlePost = async () => {
    if (mode === 'text' && !text.trim()) return;
    if (mode === 'image' && !imageDataUrl) return;
    setPosting(true);
    try {
      const finalText = mode === 'text' ? (moodInput.trim() ? `${text.trim()}\n\n🎧 ${moodInput.trim()}` : text.trim()) : text.trim();
      const finalCaption = mode === 'image' ? (moodInput.trim() ? `${caption.trim()} · 🎧 ${moodInput.trim()}`.trim() : caption.trim()) : caption.trim();
      await postStatusUpdate({
        author: me,
        type: mode,
        text: finalText,
        bgGradient: gradient,
        fontStyle,
        imageDataUrl: mode === 'image' ? imageDataUrl : '',
        caption: finalCaption,
        privacy,
      });
      setText('');
      setImageDataUrl('');
      setCaption('');
      setMoodInput('');
      setComposerOpen(false);
    } finally {
      setPosting(false);
    }
  };

  const fontClass = (f: StatusFont) =>
    f === 'display' ? 'font-display font-semibold' : f === 'mono' ? 'font-mono' : 'font-sans';

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#0F191B]">
      <div className="px-5 py-4 border-b border-stone-200/75 dark:border-white/[0.07] flex items-center justify-between">
        <div>
          <h2 className="font-display text-[20px] font-bold tracking-tight text-stone-900 dark:text-[#F0F5F4]">
            Status
          </h2>
          <p className="text-xs text-stone-500 dark:text-[#8CA09D]">
            Disappears after 24 hours
          </p>
        </div>
        <button
          onClick={() => {
            if (disabledPostingReason) return;
            setComposerOpen(true);
          }}
          disabled={Boolean(disabledPostingReason)}
          title={disabledPostingReason || 'New status update'}
          className="vaarta-brand-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium transition-all vaarta-press cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New update
        </button>
      </div>

      {disabledPostingReason && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
          {disabledPostingReason}
        </div>
      )}

      <div className="flex-1 overflow-y-auto vaarta-scroll p-4 space-y-6">
        {/* Event Drop theme banner */}
        {eventTheme !== 'none' && (
          <div className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs ${EVENT_THEME_STYLES[eventTheme].className}`}>
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold">{EVENT_THEME_STYLES[eventTheme].label}</p>
              {eventBannerText && (
                <p className="text-[11px] opacity-90 mt-0.5">{eventBannerText}</p>
              )}
            </div>
          </div>
        )}

        {/* Featured Spotlight Story */}
        {spotlightStatus && (
          <section>
            <p className="px-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1 mb-1.5">
              <Pin className="w-3 h-3" />
              Featured Spotlight
            </p>
            <button
              onClick={() => {
                setViewerGroup([spotlightStatus]);
                setViewerIdx(0);
              }}
              className="w-full flex items-center gap-3 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/70 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors text-left"
            >
              <Avatar
                name={spotlightStatus.authorName}
                color={spotlightStatus.authorAvatarColor}
                size="md"
                ring="unseen"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1 flex-wrap">
                  <span className="truncate">{spotlightStatus.authorName}</span>
                  {verifiedUids?.has(spotlightStatus.authorUid) && (
                    <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  )}
                  <BadgeTag badge={badgesByUid?.get(spotlightStatus.authorUid)} />
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                  {spotlightStatus.text || spotlightStatus.caption || 'Featured photo update'}
                </p>
              </div>
            </button>
          </section>
        )}

        {/* My status */}
        <section>
          <button
            onClick={() => {
              if (myStatuses.length > 0) {
                setViewerGroup(myStatuses);
                setViewerIdx(0);
              } else if (!disabledPostingReason) {
                setComposerOpen(true);
              }
            }}
            className="w-full flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left"
          >
            <div className="relative">
              <Avatar
                name={me.displayName}
                color={me.avatarColor}
                photoUrl={me.photoUrl}
                size="lg"
                ring={myStatuses.length > 0 ? 'unseen' : 'none'}
              />
              {myStatuses.length === 0 && (
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center border-2 border-white dark:border-[#111A1D]">
                  <Plus className="w-3 h-3" />
                </span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                My status
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {myStatuses.length > 0
                  ? `${myStatuses.length} active · ${formatRelativeTime(myStatuses[0].createdAtMs)}`
                  : 'Tap to share a text or photo update'}
              </p>
            </div>
          </button>
        </section>

        {/* Contact updates */}
        <section>
          <p className="px-2.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Recent updates
          </p>
          {othersGrouped.length === 0 ? (
            <div className="px-4 py-10 text-center rounded-2xl border border-dashed border-stone-300/80 dark:border-white/10 bg-stone-50/50 dark:bg-white/[0.02]">
              <p className="text-sm font-medium text-stone-700 dark:text-[#C5D2D0]">
                No updates from contacts right now.
              </p>
              <p className="text-xs text-stone-400 dark:text-[#7E9491] mt-1 leading-relaxed">
                When people on Vaarta post a 24-hour status, it appears here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {othersGrouped.map((group) => {
                const latest = group[0];
                const allSeen = group.every((g) => g.viewedBy.includes(me.uid));
                return (
                  <button
                    key={latest.authorUid}
                    onClick={() => {
                      setViewerGroup(group);
                      setViewerIdx(0);
                    }}
                    className="w-full flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left"
                  >
                    <Avatar
                      name={latest.authorName}
                      color={latest.authorAvatarColor}
                      size="md"
                      ring={allSeen ? 'seen' : 'unseen'}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate flex items-center gap-1 flex-wrap">
                        <span className="truncate">{latest.authorName}</span>
                        {verifiedUids?.has(latest.authorUid) && (
                          <BadgeCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        )}
                        <BadgeTag badge={badgesByUid?.get(latest.authorUid)} />
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {group.length} update{group.length > 1 ? 's' : ''} · {formatRelativeTime(latest.createdAtMs)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {mutedGrouped.length > 0 && (
            <div className="mt-3">
              <button
                onClick={() => setShowMuted((s) => !s)}
                className="px-2.5 text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1"
              >
                <VolumeX className="w-3.5 h-3.5" />
                Muted updates ({mutedGrouped.length}) {showMuted ? '▾' : '▸'}
              </button>
              {showMuted && (
                <div className="mt-1.5 space-y-1 opacity-70">
                  {mutedGrouped.map((group) => {
                    const latest = group[0];
                    return (
                      <div key={latest.authorUid} className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <button
                          onClick={() => {
                            setViewerGroup(group);
                            setViewerIdx(0);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <Avatar name={latest.authorName} color={latest.authorAvatarColor} size="sm" ring="seen" />
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{latest.authorName}</span>
                        </button>
                        {onToggleMuteStatus && (
                          <button
                            onClick={() => onToggleMuteStatus(latest.authorUid)}
                            className="text-[11px] text-teal-700 dark:text-teal-400 font-medium px-2 py-1"
                          >
                            Unmute
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Status Archive / Highlights */}
        {statusArchive.length > 0 && (
          <section className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
            <p className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              Saved highlights ({statusArchive.length})
            </p>
            <div className="flex gap-2 overflow-x-auto vaarta-scroll pb-1">
              {statusArchive.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className={`w-28 h-24 shrink-0 rounded-2xl p-2.5 flex items-end text-white text-[10px] leading-snug ${
                    STATUS_GRADIENTS[(item.bgGradient as StatusGradient) || 'teal']?.className || STATUS_GRADIENTS.teal.className
                  }`}
                >
                  <p className="line-clamp-3 font-medium">{item.text || item.caption || 'Saved highlight'}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Opt-in Public Creators Leaderboard */}
        {leaderboardEnabled && leaderboard.length > 0 && (
          <section className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
            <p className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              Top status creators (24h public)
            </p>
            <div className="space-y-1.5">
              {leaderboard.map((entry, idx) => (
                <div
                  key={entry.uid}
                  className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-4 text-[11px] font-mono font-semibold text-slate-400 tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <Avatar name={entry.name} color={entry.color} size="xs" />
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate flex items-center gap-1">
                      <span className="truncate">{entry.name}</span>
                      {verifiedUids?.has(entry.uid) && (
                        <BadgeCheck className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                    {entry.views} views · {entry.stories}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="px-2.5 flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
          <Lock className="w-3 h-3 shrink-0" />
          <span>Choose who sees your status updates every time you post.</span>
        </p>
      </div>

      {/* Status composer modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl animate-slide-up">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Create status update
              </h3>
              <button
                onClick={() => setComposerOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Mode tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  onClick={() => setMode('text')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg transition-colors ${
                    mode === 'text'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  Text
                </button>
                <button
                  onClick={() => {
                    setMode('image');
                    if (!imageDataUrl) fileRef.current?.click();
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg transition-colors ${
                    mode === 'image'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Photo
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e.target.files?.[0])}
              />

              {mode === 'text' ? (
                <>
                  <div
                    className={`h-56 rounded-2xl p-6 flex items-center justify-center ${STATUS_GRADIENTS[gradient].className}`}
                  >
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value.slice(0, 320))}
                      placeholder="Type a status..."
                      className={`w-full bg-transparent text-center text-white placeholder:text-white/60 text-xl resize-none focus:outline-none ${fontClass(fontStyle)}`}
                      rows={4}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {(Object.keys(STATUS_GRADIENTS) as StatusGradient[]).map((g) => (
                        <button
                          key={g}
                          onClick={() => setGradient(g)}
                          className={`w-6 h-6 rounded-full ${STATUS_GRADIENTS[g].className} ${
                            gradient === g ? 'ring-2 ring-teal-600 ring-offset-2 dark:ring-offset-[#111A1D]' : ''
                          }`}
                          aria-label={STATUS_GRADIENTS[g].label}
                        />
                      ))}
                    </div>
                    <button
                      onClick={() =>
                        setFontStyle((f) =>
                          f === 'display' ? 'sans' : f === 'sans' ? 'mono' : 'display'
                        )
                      }
                      className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      Font: {fontStyle}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {imageDataUrl ? (
                    <div className="relative h-56 rounded-2xl overflow-hidden bg-slate-900">
                      <img
                        src={imageDataUrl}
                        alt="Status preview"
                        className="w-full h-full object-contain"
                      />
                      <button
                        onClick={() => fileRef.current?.click()}
                        className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-slate-900/80 text-white text-xs"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="w-full h-48 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center gap-2 text-slate-500 hover:border-teal-600 transition-colors"
                    >
                      <ImageIcon className="w-7 h-7" />
                      <span className="text-sm font-medium">Choose a photo</span>
                    </button>
                  )}
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value.slice(0, 180))}
                    placeholder="Add a caption..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              )}

              <input
                value={moodInput}
                onChange={(e) => setMoodInput(e.target.value.slice(0, 48))}
                placeholder="Mood / listening to (optional, e.g. Late night lo-fi)"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <select
                  value={privacy}
                  onChange={(e) => setPrivacy(e.target.value as 'all' | 'only_me')}
                  className="text-xs px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Vaarta contacts</option>
                  <option value="only_me">Only me</option>
                </select>
                <button
                  onClick={handlePost}
                  disabled={posting || (mode === 'text' ? !text.trim() : !imageDataUrl)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {posting ? 'Posting...' : 'Share status'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen story viewer */}
      {viewerGroup && currentStory && (
        <div
          className="fixed inset-0 z-50 bg-slate-950 flex flex-col text-white"
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
        >
          {/* Progress bars */}
          <div className="px-4 pt-4 pb-2 flex gap-1.5">
            {viewerGroup.map((st, idx) => (
              <div key={st.id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-100"
                  style={{
                    width:
                      idx < viewerIdx ? '100%' : idx === viewerIdx ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Avatar name={currentStory.authorName} color={currentStory.authorAvatarColor} size="sm" />
              <div>
                <p className="text-sm font-medium">{currentStory.authorName}</p>
                <p className="text-[11px] text-white/65">
                  {formatRelativeTime(currentStory.createdAtMs)}
                  {currentStory.privacy === 'only_me' ? ' · Private' : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {currentStory.authorUid === me.uid && onArchiveStatus && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onArchiveStatus(currentStory);
                  }}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-teal-600 flex items-center justify-center"
                  title="Save to highlights"
                  aria-label="Save to highlights"
                >
                  <Bookmark className="w-4 h-4" />
                </button>
              )}
              {currentStory.authorUid !== me.uid && onToggleMuteStatus && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMuteStatus(currentStory.authorUid);
                    setViewerGroup(null);
                  }}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-amber-600 flex items-center justify-center"
                  title={mutedStatusUids.includes(currentStory.authorUid) ? 'Unmute status' : 'Mute status'}
                  aria-label="Mute status"
                >
                  <VolumeX className="w-4 h-4" />
                </button>
              )}
              {currentStory.authorUid === me.uid && (
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    await deleteStatusUpdate(currentStory.id);
                    setViewerGroup(null);
                  }}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-rose-600 flex items-center justify-center"
                  aria-label="Delete status"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setViewerGroup(null);
                }}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                aria-label="Close viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Story body */}
          <div className="flex-1 relative flex items-center justify-center p-6">
            {currentStory.type === 'text' ? (
              <div
                className={`w-full max-w-lg min-h-[340px] rounded-3xl p-8 flex items-center justify-center text-center ${
                  STATUS_GRADIENTS[currentStory.bgGradient || 'teal'].className
                }`}
              >
                <p className={`text-2xl sm:text-3xl leading-snug ${fontClass(currentStory.fontStyle)}`}>
                  {currentStory.text}
                </p>
              </div>
            ) : (
              <div className="relative max-w-2xl max-h-full flex flex-col items-center">
                <img
                  src={currentStory.imageDataUrl}
                  alt={currentStory.caption || 'Status photo'}
                  className="max-h-[70vh] rounded-2xl object-contain"
                />
                {currentStory.caption && (
                  <p className="mt-4 text-sm text-white/90 text-center max-w-md">
                    {currentStory.caption}
                  </p>
                )}
              </div>
            )}

            {viewerIdx > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setViewerIdx((i) => i - 1);
                }}
                className="absolute left-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {viewerIdx < viewerGroup.length - 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setViewerIdx((i) => i + 1);
                }}
                className="absolute right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Bottom viewer / reply bar */}
          <div className="px-4 py-4 pb-safe max-w-lg w-full mx-auto space-y-2.5">
            {currentStory.authorUid === me.uid ? (
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowViewersList((s) => !s);
                  }}
                  className="flex items-center justify-center gap-2 text-xs text-white/85 hover:text-white"
                >
                  <Eye className="w-4 h-4" />
                  <span className="tabular-nums">
                    {currentStory.viewedBy.length} view{currentStory.viewedBy.length === 1 ? '' : 's'}
                  </span>
                </button>
                {showViewersList && currentStory.viewedBy.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-h-28 overflow-y-auto rounded-2xl bg-white/10 backdrop-blur p-2.5 space-y-1 text-xs"
                  >
                    {currentStory.viewedBy.map((uid) => (
                      <p key={uid} className="text-white/90 truncate">
                        {uid === me.uid ? `${me.displayName} (You)` : userNameById.get(uid) || 'Vaarta user'}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-center gap-3"
                >
                  {['❤️', '🔥', '😂', '👏', '😮'].map((em) => (
                    <button
                      key={em}
                      onClick={() => {
                        onReplyToStatus(currentStory.authorUid, em);
                        setViewerGroup(null);
                      }}
                      className="text-xl w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 hover:scale-110 transition-all"
                      aria-label={`React ${em}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!replyText.trim()) return;
                    onReplyToStatus(currentStory.authorUid, replyText.trim());
                    setReplyText('');
                    setViewerGroup(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-2"
                >
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply to status..."
                    className="flex-1 px-4 py-2.5 rounded-full bg-white/15 placeholder:text-white/60 text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="w-10 h-10 rounded-full bg-teal-600 hover:bg-teal-500 flex items-center justify-center"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
