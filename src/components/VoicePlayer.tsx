import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { loadDecryptedMediaUrl } from '../lib/chatService';
import { formatDuration } from '../lib/mediaUtils';

interface VoicePlayerProps {
  chatId: string;
  mediaId: string;
  aesKey: CryptoKey | null;
  durationSec: number;
  peaks?: number[];
  isOwn: boolean;
}

const DEFAULT_PEAKS = [25, 48, 35, 72, 55, 40, 88, 62, 34, 70, 85, 50, 42, 65, 92, 58, 38, 68, 45, 76, 52, 30, 60, 44, 28, 52, 36, 22];

export function VoicePlayer({
  chatId,
  mediaId,
  aesKey,
  durationSec,
  peaks = DEFAULT_PEAKS,
  isOwn,
}: VoicePlayerProps) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (el) el.playbackRate = rate;
  }, [rate]);

  const togglePlay = async () => {
    let url = audioUrl;
    if (!url) {
      setLoading(true);
      url = await loadDecryptedMediaUrl(chatId, mediaId, aesKey);
      setLoading(false);
      if (!url) return;
      setAudioUrl(url);
    }

    const el = audioRef.current;
    if (!el) return;
    if (el.src !== url) el.src = url;
    el.playbackRate = rate;

    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      await el.play().catch(() => {});
      setPlaying(true);
    }
  };

  const cycleRate = () => {
    setRate((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const bars = peaks.length >= 16 ? peaks.slice(0, 28) : DEFAULT_PEAKS;

  return (
    <div className="flex items-center gap-2.5 min-w-[220px] sm:min-w-[250px] py-0.5">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const dur = el.duration || durationSec || 1;
          setCurrentSec(el.currentTime);
          setProgress(Math.min(1, el.currentTime / dur));
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentSec(0);
        }}
      />

      <button
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          isOwn
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-teal-700 hover:bg-teal-800 text-white'
        }`}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 flex flex-col gap-1">
        <div
          className="h-6 flex items-center gap-[2px] cursor-pointer"
          onClick={(e) => {
            const el = audioRef.current;
            if (!el || !el.duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = ratio * el.duration;
            setProgress(ratio);
          }}
        >
          {bars.map((val, idx) => {
            const filled = idx / bars.length <= progress;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  filled
                    ? isOwn
                      ? 'bg-white'
                      : 'bg-teal-700 dark:bg-teal-400'
                    : isOwn
                      ? 'bg-white/35'
                      : 'bg-slate-300 dark:bg-slate-600'
                }`}
                style={{ height: `${Math.max(18, Math.min(100, val))}%` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between">
          <span
            className={`font-mono text-[10px] tabular-nums ${
              isOwn ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {formatDuration(playing ? currentSec : durationSec)}
          </span>
          <button
            onClick={cycleRate}
            className={`font-mono text-[10px] font-medium px-1.5 py-0.5 rounded ${
              isOwn
                ? 'bg-white/15 text-white hover:bg-white/25'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
            aria-label="Playback speed"
          >
            {rate}x
          </button>
        </div>
      </div>
    </div>
  );
}
