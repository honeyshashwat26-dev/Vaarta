import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Forward,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { computeSafetyNumber } from '../lib/crypto';
import { compressImageToBase64 } from '../lib/mediaUtils';
import {
  AVATAR_PALETTE,
  type Chat,
  type UserProfile,
} from '../types/chat';
import { Avatar } from './Avatar';

// ─── New Chat / Directory Modal ─────────────────────────────────────────
interface NewChatModalProps {
  me: UserProfile;
  users: UserProfile[];
  onClose: () => void;
  onSelectPeer: (peer: UserProfile) => void;
  onOpenNewGroup: () => void;
  onCopyInvite: () => void;
}

export function NewChatModal({
  me,
  users,
  onClose,
  onSelectPeer,
  onOpenNewGroup,
  onCopyInvite,
}: NewChatModalProps) {
  const [search, setSearch] = useState('');
  const filtered = users.filter((u) => {
    if (u.uid === me.uid) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.handle.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            New conversation
          </h3>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or @handle..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onOpenNewGroup}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              New group
            </button>
            <button
              onClick={onCopyInvite}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <Copy className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              Copy invite link
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto vaarta-scroll space-y-1 pt-1">
            {filtered.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                <p>No other users found yet.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Share your invite link or sign in with another Google account to chat &amp; call in real time.
                </p>
              </div>
            ) : (
              filtered.map((peer) => (
                <button
                  key={peer.uid}
                  onClick={() => onSelectPeer(peer)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left transition-colors"
                >
                  <Avatar name={peer.displayName} color={peer.avatarColor} photoUrl={peer.photoUrl} size="md" online={peer.isOnline} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {peer.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      @{peer.handle} · {peer.about}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── New Group Modal ────────────────────────────────────────────────────
interface NewGroupModalProps {
  me: UserProfile;
  users: UserProfile[];
  maxGroupMembers?: number;
  onClose: () => void;
  onCreate: (title: string, description: string, color: string, members: UserProfile[]) => Promise<void>;
}

export function NewGroupModal({ me, users, maxGroupMembers = 20, onClose, onCreate }: NewGroupModalProps) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState(AVATAR_PALETTE[0]);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const peers = users.filter((u) => u.uid !== me.uid);
  const maxOthers = Math.max(1, maxGroupMembers - 1);

  const toggle = (uid: string) => {
    setSelected((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid].slice(0, maxOthers)
    );
  };

  const handleSubmit = async () => {
    if (!title.trim()) return;
    setCreating(true);
    try {
      const members = peers.filter((p) => selected.includes(p.uid));
      await onCreate(title.trim(), desc.trim(), color, members);
      onClose();
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Create encrypted group
          </h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <Avatar name={title || 'Group'} color={color} size="lg" isGroup />
            <div className="flex-1 space-y-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 80))}
                placeholder="Group name"
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value.slice(0, 240))}
                placeholder="Description (optional)"
                className="w-full px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {AVATAR_PALETTE.slice(0, 8).map((hex) => (
              <button
                key={hex}
                onClick={() => setColor(hex)}
                className={`w-6 h-6 rounded-full ${color === hex ? 'ring-2 ring-teal-600 ring-offset-2 dark:ring-offset-[#111A1D]' : ''}`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Add participants ({selected.length} selected)
            </p>
            <div className="max-h-48 overflow-y-auto vaarta-scroll space-y-1">
              {peers.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  You can create the group now and add members anytime.
                </p>
              ) : (
                peers.map((p) => {
                  const active = selected.includes(p.uid);
                  return (
                    <button
                      key={p.uid}
                      onClick={() => toggle(p.uid)}
                      className={`w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors ${
                        active ? 'bg-teal-50 dark:bg-teal-950/50' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Avatar name={p.displayName} color={p.avatarColor} size="sm" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{p.displayName}</p>
                        <p className="text-[11px] text-slate-500 truncate">@{p.handle}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center border ${active ? 'bg-teal-700 border-teal-700 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                        {active && <Check className="w-3 h-3" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={creating || !title.trim()}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            {creating ? 'Encrypting & creating...' : 'Create group'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Poll Composer Modal ────────────────────────────────────────────────
interface PollModalProps {
  onClose: () => void;
  onSendPoll: (
    question: string,
    options: string[],
    multi: boolean,
    meta?: { anonymous?: boolean; correctIndex?: number }
  ) => void;
}

export function PollModal({ onClose, onSendPoll }: PollModalProps) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [multi, setMulti] = useState(true);
  const [anonymous, setAnonymous] = useState(false);
  const [quizMode, setQuizMode] = useState(false);
  const [correctIdx, setCorrectIdx] = useState(0);

  const validOptions = options.map((o) => o.trim()).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Create poll
          </h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value.slice(0, 180))}
            placeholder="Ask a question..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm font-medium text-slate-900 dark:text-slate-100"
          />

          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  value={opt}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = e.target.value.slice(0, 80);
                    setOptions(next);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100"
                />
                {options.length > 2 && (
                  <button
                    onClick={() => setOptions(options.filter((_, i) => i !== idx))}
                    className="p-2 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 6 && (
              <button
                onClick={() => setOptions([...options, ''])}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline pt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add option
              </button>
            )}
          </div>

          <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>Allow multiple answers</span>
              <input
                type="checkbox"
                checked={multi}
                onChange={(e) => setMulti(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>Anonymous voting</span>
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>Quiz mode (mark correct answer)</span>
              <input
                type="checkbox"
                checked={quizMode}
                onChange={(e) => setQuizMode(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
            </label>
            {quizMode && validOptions.length >= 2 && (
              <select
                value={Math.min(correctIdx, validOptions.length - 1)}
                onChange={(e) => setCorrectIdx(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
              >
                {validOptions.map((o, i) => (
                  <option key={i} value={i}>
                    Correct: {o}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={() => {
              if (!question.trim() || validOptions.length < 2) return;
              onSendPoll(question.trim(), validOptions, multi, {
                anonymous,
                ...(quizMode ? { correctIndex: Math.min(correctIdx, validOptions.length - 1) } : {}),
              });
              onClose();
            }}
            disabled={!question.trim() || validOptions.length < 2}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium"
          >
            Send encrypted poll
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Camera Capture Modal ───────────────────────────────────────────────
interface CameraModalProps {
  onClose: () => void;
  onCapture: (img: { base64: string; mimeType: string; caption: string; viewOnce?: boolean }) => void;
}

export function CameraModal({ onClose, onCapture }: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [captured, setCaptured] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [viewOnce, setViewOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' } })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setError('Camera access denied or unavailable.'));
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const snap = () => {
    const v = videoRef.current;
    if (!v) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth || 640;
    canvas.height = v.videoHeight || 480;
    canvas.getContext('2d')?.drawImage(v, 0, 0, canvas.width, canvas.height);
    setCaptured(canvas.toDataURL('image/jpeg', 0.85));
  };

  const send = async () => {
    if (!captured) return;
    const compressed = await compressImageToBase64(captured, 1024, 0.78);
    onCapture({ base64: compressed.base64, mimeType: compressed.mimeType, caption: caption.trim(), viewOnce });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden text-white">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/10">
          <span className="font-display font-medium text-sm">Take photo</span>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="aspect-[4/3] bg-black flex items-center justify-center relative">
          {error ? (
            <p className="text-sm text-rose-400 px-6 text-center">{error}</p>
          ) : captured ? (
            <img src={captured} alt="Captured" className="w-full h-full object-contain" />
          ) : (
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          )}
        </div>
        <div className="p-4 flex items-center gap-2.5 flex-wrap">
          {captured ? (
            <>
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add caption..."
                className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-white/10 text-sm text-white placeholder:text-white/50"
              />
              <button
                onClick={() => setViewOnce((v) => !v)}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-medium border ${
                  viewOnce ? 'bg-teal-600 border-teal-500 text-white' : 'border-white/20 text-slate-300'
                }`}
              >
                {viewOnce ? '1x ON' : '1x'}
              </button>
              <button onClick={() => setCaptured(null)} className="px-2.5 py-2 text-xs text-slate-300 hover:text-white">
                Retake
              </button>
              <button onClick={send} className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-medium">
                Send
              </button>
            </>
          ) : (
            <button
              onClick={snap}
              disabled={Boolean(error)}
              className="mx-auto w-14 h-14 rounded-full bg-white text-slate-900 flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-40"
              aria-label="Capture photo"
            >
              <Camera className="w-6 h-6" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Safety Number Verification Modal ───────────────────────────────────
interface SafetyNumberModalProps {
  me: UserProfile;
  peer: UserProfile;
  onClose: () => void;
}

export function SafetyNumberModal({ me, peer, onClose }: SafetyNumberModalProps) {
  const [blocks, setBlocks] = useState<string[]>([]);

  useEffect(() => {
    computeSafetyNumber(me.publicKeyJwk, peer.publicKeyJwk).then(setBlocks);
  }, [me.publicKeyJwk, peer.publicKeyJwk]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center shadow-2xl animate-slide-up">
        <div className="w-12 h-12 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto mb-3">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Verify security code
        </h3>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Compare this 60-digit safety number with <strong>{peer.displayName}</strong> to confirm your chat is end-to-end encrypted.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 font-mono text-sm font-medium text-slate-800 dark:text-slate-200 tabular-nums">
          {blocks.map((b, i) => (
            <span key={i}>{b}</span>
          ))}
        </div>

        <p className="mt-3 text-[11px] font-mono text-slate-400">
          ECDH P-256 · HKDF-SHA256 · AES-256-GCM
        </p>

        <button
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
        >
          Done
        </button>
      </div>
    </div>
  );
}

// ─── Forward Message Modal ──────────────────────────────────────────────
interface ForwardModalProps {
  chats: Chat[];
  resolveTitle: (chat: Chat) => string;
  onClose: () => void;
  onForwardTo: (chat: Chat) => void;
}

export function ForwardModal({ chats, resolveTitle, onClose, onForwardTo }: ForwardModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Forward message to...
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto vaarta-scroll p-2 space-y-1">
          {chats.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                onForwardTo(c);
                onClose();
              }}
              className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
            >
              <Avatar name={resolveTitle(c)} color={c.avatarColor} size="sm" isGroup={c.type === 'group'} isSelf={c.type === 'self'} />
              <span className="flex-1 text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                {resolveTitle(c)}
              </span>
              <Forward className="w-4 h-4 text-slate-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
