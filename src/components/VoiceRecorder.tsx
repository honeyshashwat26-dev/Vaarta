import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Send, Trash2 } from 'lucide-react';
import { formatDuration } from '../lib/mediaUtils';

interface VoiceRecorderProps {
  maxDurationSec?: number;
  onCancel: () => void;
  onSend: (audio: { base64: string; mimeType: string; durationSec: number; peaks: number[] }) => void;
}

export function VoiceRecorder({ maxDurationSec = 45, onCancel, onSend }: VoiceRecorderProps) {
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [bars, setBars] = useState<number[]>(Array(24).fill(12));
  const [error, setError] = useState<string | null>(null);
  const pausedRef = useRef(false);
  const elapsedRef = useRef(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const peaksRef = useRef<number[]>([]);
  const startedAtRef = useRef<number>(Date.now());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const cancelledRef = useRef(false);

  const cleanup = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
  };

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // Live Web Audio API level analyzer
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);

        let lastSample = 0;
        const tick = (ts: number) => {
          if (!active) return;
          analyser.getByteFrequencyData(dataArr);
          const avg = dataArr.reduce((acc, v) => acc + v, 0) / (dataArr.length || 1);
          const pct = Math.max(10, Math.min(100, Math.round((avg / 140) * 100)));
          if (!pausedRef.current && ts - lastSample > 90) {
            lastSample = ts;
            peaksRef.current.push(pct);
            setBars((prev) => [...prev.slice(1), pct]);
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
        const recorder = new MediaRecorder(stream, {
          ...(preferredMime ? { mimeType: preferredMime } : {}),
          audioBitsPerSecond: 32000,
        });
        recorderRef.current = recorder;
        chunksRef.current = [];
        startedAtRef.current = Date.now();

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          cleanup();
          if (cancelledRef.current) return;
          const mimeType = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: mimeType });
          const durationSec = Math.max(1, elapsedRef.current || Math.round((Date.now() - startedAtRef.current) / 1000));
          const arrBuf = await blob.arrayBuffer();
          const u8 = new Uint8Array(arrBuf);
          let binary = '';
          const chunkSize = 0x8000;
          for (let i = 0; i < u8.length; i += chunkSize) {
            binary += String.fromCharCode(...u8.subarray(i, i + chunkSize));
          }
          const rawPeaks = peaksRef.current.length > 0 ? peaksRef.current : [35, 60, 45, 75, 50];
          const sampled: number[] = [];
          for (let i = 0; i < 28; i++) {
            const idx = Math.min(rawPeaks.length - 1, Math.floor((i / 28) * rawPeaks.length));
            sampled.push(rawPeaks[idx]);
          }
          onSend({
            base64: btoa(binary),
            mimeType: mimeType.split(';')[0] || 'audio/webm',
            durationSec,
            peaks: sampled,
          });
        };

        recorder.start(250);
      } catch {
        setError('Microphone permission denied.');
      }
    };
    start();

    const timer = window.setInterval(() => {
      if (pausedRef.current) return;
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current >= maxDurationSec && recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        cancelledRef.current = true;
        recorderRef.current.stop();
      } else {
        cleanup();
      }
    };
  }, []);

  const handleCancel = () => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    } else {
      cleanup();
    }
    onCancel();
  };

  const handleTogglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      pausedRef.current = true;
      setPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      pausedRef.current = false;
      setPaused(false);
    }
  };

  const handleFinishAndSend = () => {
    cancelledRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-2xl text-sm text-rose-700 dark:text-rose-300">
        <span>{error}</span>
        <button onClick={onCancel} className="font-medium underline">
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-3 py-2 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/70 rounded-2xl">
      <button
        onClick={handleCancel}
        className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors"
        aria-label="Discard voice note"
      >
        <Trash2 className="w-5 h-5" />
      </button>

      <div className="flex items-center gap-2 shrink-0">
        <span className={`w-2.5 h-2.5 rounded-full ${paused ? 'bg-amber-500' : 'bg-rose-500 animate-pulse'}`} />
        <span className="font-mono text-xs tabular-nums font-medium text-slate-800 dark:text-slate-200 w-10">
          {formatDuration(elapsed)}
        </span>
      </div>

      {/* Live waveform bars */}
      <div className="flex-1 h-8 flex items-center gap-[3px] overflow-hidden">
        {bars.map((v, i) => (
          <div
            key={i}
            className="flex-1 rounded-full bg-teal-700 dark:bg-teal-400 transition-all duration-75"
            style={{ height: `${Math.max(14, v)}%` }}
          />
        ))}
      </div>

      <button
        onClick={handleTogglePause}
        className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 shrink-0"
        aria-label={paused ? 'Resume recording' : 'Pause recording'}
        title={paused ? 'Resume' : 'Pause'}
      >
        {paused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
      </button>

      <button
        onClick={handleFinishAndSend}
        className="min-w-[40px] min-h-[40px] rounded-full bg-teal-700 hover:bg-teal-800 text-white flex items-center justify-center transition-colors shrink-0"
        aria-label="Send encrypted voice note"
      >
        <Send className="w-4 h-4" />
      </button>
    </div>
  );
}
