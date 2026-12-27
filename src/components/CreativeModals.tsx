import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Eraser,
  Keyboard,
  Lock,
  Plus,
  QrCode,
  Receipt,
  Search,
  Send,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { BUILTIN_STICKERS } from '../lib/userPrefs';
import type {
  Chat,
  DecryptedMessage,
  QuickReplyTemplate,
  ReminderItem,
  UserProfile,
} from '../types/chat';
import { Avatar } from './Avatar';

// 1) Drawing / Doodle Pad Modal
export function DoodleModal({
  onClose,
  onSend,
}: {
  onClose: () => void;
  onSend: (dataUrl: string, caption: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState('#0F766E');
  const [brushSize, setBrushSize] = useState(4);
  const [caption, setCaption] = useState('');

  const colors = ['#0F172A', '#0F766E', '#E11D48', '#2563EB', '#D97706', '#7C3AED', '#FFFFFF'];

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
  }, []);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = true;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
  };

  const sendDoodle = () => {
    const c = canvasRef.current;
    if (!c) return;
    const dataUrl = c.toDataURL('image/jpeg', 0.82);
    onSend(dataUrl, caption.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Draw a doodle
          </h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <canvas
            ref={canvasRef}
            width={480}
            height={320}
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerLeave={handleUp}
            className="w-full h-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white touch-none cursor-crosshair"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {colors.map((hex) => (
                <button
                  key={hex}
                  onClick={() => setColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 ${
                    color === hex ? 'ring-2 ring-teal-600 ring-offset-1 dark:ring-offset-[#111A1D]' : ''
                  }`}
                  aria-label={`Brush color ${hex}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {[2, 4, 8].map((sz) => (
                <button
                  key={sz}
                  onClick={() => setBrushSize(sz)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                    brushSize === sz
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {sz}px
                </button>
              ))}
              <button
                onClick={clearCanvas}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                title="Clear"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, 120))}
              placeholder="Optional caption..."
              className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              onClick={sendDoodle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 2) Event / RSVP Modal
export function EventModal({
  onClose,
  onSend,
}: {
  onClose: () => void;
  onSend: (event: { title: string; dateTime: string; place?: string }) => void;
}) {
  const [title, setTitle] = useState('');
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date(Date.now() + 3600_000 * 2);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [place, setPlace] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Calendar className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Create event
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 80))}
            placeholder="Event title (e.g. Weekend Chai)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            value={place}
            onChange={(e) => setPlace(e.target.value.slice(0, 80))}
            placeholder="Location or link (optional)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            disabled={!title.trim() || !dateTime}
            onClick={() => {
              onSend({
                title: title.trim(),
                dateTime: new Date(dateTime).toLocaleString([], {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                place: place.trim() || undefined,
              });
              onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium"
          >
            Share event
          </button>
        </div>
      </div>
    </div>
  );
}

// 3) Shared Checklist Modal
export function ChecklistModal({
  onClose,
  onSend,
}: {
  onClose: () => void;
  onSend: (checklist: { title: string; items: string[] }) => void;
}) {
  const [title, setTitle] = useState('');
  const [items, setItems] = useState(['', '']);

  const validItems = items.map((i) => i.trim()).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Shared checklist
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto vaarta-scroll">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 80))}
            placeholder="List title (e.g. Trip packing)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
          <div className="space-y-2">
            {items.map((it, idx) => (
              <div key={idx} className="flex gap-1.5">
                <input
                  value={it}
                  onChange={(e) =>
                    setItems((arr) => arr.map((x, i) => (i === idx ? e.target.value.slice(0, 80) : x)))
                  }
                  placeholder={`Task ${idx + 1}`}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                />
                {items.length > 1 && (
                  <button
                    onClick={() => setItems((arr) => arr.filter((_, i) => i !== idx))}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {items.length < 10 && (
            <button
              onClick={() => setItems((arr) => [...arr, ''])}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add item
            </button>
          )}
          <button
            disabled={!title.trim() || validItems.length === 0}
            onClick={() => {
              onSend({ title: title.trim(), items: validItems });
              onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium"
          >
            Send checklist
          </button>
        </div>
      </div>
    </div>
  );
}

// 4) Split Bill Modal
export function SplitBillModal({
  defaultParticipants,
  onClose,
  onSend,
}: {
  defaultParticipants: string;
  onClose: () => void;
  onSend: (bill: { title: string; total: number; currency: string; participants: string[] }) => void;
}) {
  const [title, setTitle] = useState('');
  const [total, setTotal] = useState('');
  const [currency, setCurrency] = useState('₹');
  const [participantsText, setParticipantsText] = useState(defaultParticipants);

  const participants = participantsText
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const amount = Number(total);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Receipt className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Split a bill
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 60))}
            placeholder="What was it for? (e.g. Dinner)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
          <div className="flex gap-2">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="₹">₹</option>
              <option value="$">$</option>
              <option value="€">€</option>
              <option value="£">£</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="Total amount"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Participants (comma-separated)
            </label>
            <input
              value={participantsText}
              onChange={(e) => setParticipantsText(e.target.value)}
              placeholder="You, Aarav, Priya"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          {amount > 0 && participants.length > 0 && (
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Each person pays: {currency}
              {(amount / participants.length).toFixed(2)}
            </p>
          )}
          <button
            disabled={!title.trim() || !(amount > 0) || participants.length === 0}
            onClick={() => {
              onSend({ title: title.trim(), total: amount, currency, participants });
              onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium"
          >
            Share split
          </button>
        </div>
      </div>
    </div>
  );
}

// 5) Schedule Message Modal
export function ScheduleMessageModal({
  initialText,
  onClose,
  onSchedule,
}: {
  initialText: string;
  onClose: () => void;
  onSchedule: (text: string, sendAtMs: number, silent: boolean) => void;
}) {
  const [text, setText] = useState(initialText);
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date(Date.now() + 60_000 * 15);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [silent, setSilent] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Schedule message
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 1000))}
            rows={3}
            placeholder="Write the message to send later..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 resize-none"
          />
          <input
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={silent}
              onChange={(e) => setSilent(e.target.checked)}
              className="accent-teal-700"
            />
            Send silently (no notification tone)
          </label>
          <p className="text-[11px] text-slate-400">
            Scheduled messages are kept on this device and sent automatically when Vaarta is open.
          </p>
          <button
            disabled={!text.trim() || !dateTime}
            onClick={() => {
              const ms = new Date(dateTime).getTime();
              onSchedule(text.trim(), Math.max(ms, Date.now() + 5000), silent);
              onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium"
          >
            Schedule send
          </button>
        </div>
      </div>
    </div>
  );
}

// 6) Quick Replies Modal
export function QuickRepliesModal({
  templates,
  onSave,
  onInsert,
  onClose,
}: {
  templates: QuickReplyTemplate[];
  onSave: (next: QuickReplyTemplate[]) => void;
  onInsert?: (text: string) => void;
  onClose: () => void;
}) {
  const [shortcut, setShortcut] = useState('/');
  const [text, setText] = useState('');

  const addTemplate = () => {
    const clean = shortcut.trim().startsWith('/') ? shortcut.trim().toLowerCase() : `/${shortcut.trim().toLowerCase()}`;
    if (clean.length < 2 || !text.trim()) return;
    const filtered = templates.filter((t) => t.shortcut !== clean);
    onSave([...filtered, { shortcut: clean, text: text.trim() }]);
    setShortcut('/');
    setText('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Zap className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Quick reply templates
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto vaarta-scroll">
          <div className="space-y-1.5">
            {templates.map((t) => (
              <div
                key={t.shortcut}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800"
              >
                <button
                  onClick={() => {
                    onInsert?.(t.text);
                    if (onInsert) onClose();
                  }}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                    {t.shortcut}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 truncate">{t.text}</p>
                </button>
                <button
                  onClick={() => onSave(templates.filter((x) => x.shortcut !== t.shortcut))}
                  className="p-1.5 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Add shortcut</p>
            <div className="flex gap-2">
              <input
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value.slice(0, 16))}
                placeholder="/omw"
                className="w-24 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 200))}
                placeholder="On my way!"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              onClick={addTemplate}
              className="w-full py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
            >
              Save template
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 7) Sticker Picker Modal
export function StickerModal({
  onSelect,
  onClose,
}: {
  onSelect: (sticker: { emoji: string; label: string; bg: string }) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Stickers
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 grid grid-cols-3 gap-2.5">
          {BUILTIN_STICKERS.map((s) => (
            <button
              key={s.label}
              onClick={() => {
                onSelect(s);
                onClose();
              }}
              className={`rounded-2xl p-3 bg-gradient-to-br ${s.bg} text-white flex flex-col items-center justify-center gap-1 hover:scale-105 transition-transform shadow-sm`}
            >
              <span className="text-3xl leading-none">{s.emoji}</span>
              <span className="text-[10px] font-semibold opacity-95">{s.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// 8) Global Search / Quick Switcher & All Starred Modal (Cmd/Ctrl+K)
export function GlobalSearchModal({
  chats,
  users,
  meUid,
  activeMessages,
  onSelectChat,
  onClose,
}: {
  chats: Chat[];
  users: UserProfile[];
  meUid: string;
  activeMessages: DecryptedMessage[];
  onSelectChat: (chatId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'chats' | 'starred'>('chats');
  const q = query.trim().toLowerCase();

  const userById = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);

  const chatResults = useMemo(() => {
    return chats
      .map((c) => {
        const peerUid = c.type === 'direct' ? c.memberUids.find((id) => id !== meUid) : undefined;
        const peer = peerUid ? userById.get(peerUid) : undefined;
        const title = c.type === 'self' ? 'Notes to Self' : c.type === 'group' ? c.title : peer?.displayName || 'Contact';
        return { chat: c, title, color: c.type === 'direct' && peer ? peer.avatarColor : c.avatarColor, photo: peer?.photoUrl };
      })
      .filter((x) => !q || x.title.toLowerCase().includes(q) || (x.chat.lastMessagePreview || '').toLowerCase().includes(q));
  }, [chats, userById, meUid, q]);

  const starredResults = useMemo(
    () =>
      activeMessages.filter(
        (m) =>
          (m.starredBy || []).includes(meUid) &&
          !m.deletedForEveryone &&
          (!q || (m.payload?.text || m.payload?.caption || '').toLowerCase().includes(q))
      ),
    [activeMessages, meUid, q]
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 pt-16">
      <div className="w-full max-w-lg bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a chat or search starred messages..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-2 flex gap-1.5">
          <button
            onClick={() => setTab('chats')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === 'chats' ? 'bg-teal-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Chats ({chatResults.length})
          </button>
          <button
            onClick={() => setTab('starred')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === 'starred' ? 'bg-teal-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Star className="w-3 h-3" />
            Starred in chat ({starredResults.length})
          </button>
        </div>

        <div className="p-3 max-h-80 overflow-y-auto vaarta-scroll space-y-1">
          {tab === 'chats' ? (
            chatResults.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">No matching chats.</p>
            ) : (
              chatResults.map(({ chat, title, color, photo }) => (
                <button
                  key={chat.id}
                  onClick={() => {
                    onSelectChat(chat.id);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left"
                >
                  <Avatar name={title} color={color} photoUrl={photo} size="sm" isGroup={chat.type === 'group'} isSelf={chat.type === 'self'} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{title}</p>
                    <p className="text-xs text-slate-500 truncate">{chat.lastMessagePreview || 'Encrypted conversation'}</p>
                  </div>
                </button>
              ))
            )
          ) : starredResults.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No starred messages in this conversation.</p>
          ) : (
            starredResults.map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">{m.senderName}</p>
                <p className="text-xs text-slate-800 dark:text-slate-200 mt-0.5 break-words">
                  {m.payload?.text || m.payload?.caption || m.payload?.pollQuestion || m.type}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// 9) Keyboard Shortcuts Overlay
export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const rows = [
    ['Ctrl / Cmd + K', 'Quick chat switcher & search'],
    ['?', 'Show keyboard shortcuts'],
    ['Esc', 'Close active dialog or drawer'],
    ['Enter', 'Send message (configurable in Settings)'],
    ['Shift + Enter', 'Insert a new line'],
    ['*bold*  _italic_  ~strike~  `code`', 'Rich text formatting'],
    ['/brb  /thanks  /call  /busy', 'Expand quick reply templates'],
  ];
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Keyboard className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Keyboard shortcuts &amp; tips
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-2.5">
          {rows.map(([k, desc]) => (
            <div key={k} className="flex items-center justify-between gap-3 text-xs">
              <kbd className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 shrink-0">
                {k}
              </kbd>
              <span className="text-slate-500 dark:text-slate-400 text-right">{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 10) QR Share Card Modal (deterministic native canvas matrix)
export function QrCardModal({
  title,
  subtitle,
  inviteValue,
  onClose,
  onToast,
}: {
  title: string;
  subtitle: string;
  inviteValue: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const size = 21;
    const cell = c.width / size;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);

    // Deterministic hash from inviteValue
    let hash = 2166136261;
    for (let i = 0; i < inviteValue.length; i++) {
      hash ^= inviteValue.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const drawFinder = (ox: number, oy: number) => {
      ctx.fillStyle = '#0F766E';
      ctx.fillRect(ox * cell, oy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect((ox + 1) * cell, (oy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect((ox + 2) * cell, (oy + 2) * cell, 3 * cell, 3 * cell);
    };

    ctx.fillStyle = '#0F172A';
    for (let r = 0; r < size; r++) {
      for (let col = 0; col < size; col++) {
        const inFinder =
          (r < 8 && col < 8) || (r < 8 && col >= size - 8) || (r >= size - 8 && col < 8);
        if (inFinder) continue;
        hash = Math.imul(hash ^ (r * 31 + col * 17), 16777619);
        if ((hash >>> 0) % 2 === 0) {
          ctx.fillRect(col * cell, r * cell, cell, cell);
        }
      }
    }
    drawFinder(0, 0);
    drawFinder(size - 7, 0);
    drawFinder(0, size - 7);
  }, [inviteValue]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xs bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <QrCode className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Invite card
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 flex flex-col items-center text-center space-y-3">
          <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <canvas ref={canvasRef} width={168} height={168} className="w-40 h-40 rounded-lg" />
          </div>
          <div>
            <p className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">{title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
          <div className="w-full flex items-center gap-1.5 p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
            <span className="flex-1 text-[11px] font-mono truncate text-slate-700 dark:text-slate-300 text-left">
              {inviteValue}
            </span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(inviteValue).catch(() => {});
                setCopied(true);
                onToast('Invite link copied');
                setTimeout(() => setCopied(false), 1600);
              }}
              className="p-1.5 rounded-lg bg-teal-700 text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 11) App Lock PIN Screen
export function AppLockScreen({
  expectedPin,
  title = 'Vaarta is locked',
  subtitle = 'Enter your PIN to unlock encrypted chats',
  onUnlock,
  onCancel,
}: {
  expectedPin: string;
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onCancel?: () => void;
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === expectedPin) {
      setError('');
      setPin('');
      onUnlock();
    } else {
      setError('Incorrect PIN. Please try again.');
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xs bg-white dark:bg-[#111A1D] rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl text-center space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
        </div>
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
            setError('');
          }}
          placeholder="••••"
          className="w-full px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-center font-mono text-xl tracking-[0.4em] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
        >
          Unlock
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          >
            Cancel
          </button>
        )}
      </form>
    </div>
  );
}

// 12) Reminders Hub Modal
export function RemindersModal({
  reminders,
  onChange,
  onClose,
}: {
  reminders: ReminderItem[];
  onChange: (next: ReminderItem[]) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [due, setDue] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });

  const add = () => {
    if (!text.trim()) return;
    onChange([
      { id: `${Date.now()}`, text: text.trim(), dueAtMs: new Date(due).getTime(), done: false },
      ...reminders,
    ]);
    setText('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111A1D] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-slide-up">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            Message reminders
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto vaarta-scroll">
          <div className="space-y-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 140))}
              placeholder="Remind me to..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
            <div className="flex gap-2">
              <input
                type="datetime-local"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                onClick={add}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
              >
                Add
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {reminders.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No reminders yet. You can also remind yourself from any chat message.
              </p>
            ) : (
              reminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={r.done}
                    onChange={() =>
                      onChange(reminders.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)))
                    }
                    className="accent-teal-700 w-4 h-4 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs truncate ${r.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                      {r.text}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(r.dueAtMs).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <button
                    onClick={() => onChange(reminders.filter((x) => x.id !== r.id))}
                    className="p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
