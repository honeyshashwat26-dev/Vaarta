import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { db, randomId } from '../lib/firebase';
import { formatDuration, playTone } from '../lib/mediaUtils';
import type { CallSession, UserProfile } from '../types/chat';
import { Avatar } from './Avatar';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface CallOverlayProps {
  me: UserProfile;
  incomingCall: CallSession | null;
  outgoingTarget: { peer: UserProfile; chatId: string; type: 'voice' | 'video'; isSelfTest?: boolean } | null;
  onClose: () => void;
}

export function CallOverlay({ me, incomingCall, outgoingTarget, onClose }: CallOverlayProps) {
  const [phase, setPhase] = useState<'idle' | 'ringing_in' | 'calling' | 'active' | 'ended'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [callType, setCallType] = useState<'voice' | 'video'>('voice');
  const [remoteName, setRemoteName] = useState('');
  const [remoteColor, setRemoteColor] = useState('#0F766E');
  const [minimized, setMinimized] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<{ id: number; em: string }[]>([]);

  const triggerReaction = (em: string) => {
    const id = Date.now() + Math.random();
    setFloatingReactions((prev) => [...prev, { id, em }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 1800);
  };

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const unsubsRef = useRef<Array<() => void>>([]);
  const startedAtRef = useRef<number>(0);

  const cleanup = () => {
    unsubsRef.current.forEach((u) => u());
    unsubsRef.current = [];
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => cleanup();
  }, []);

  // Elapsed timer when active
  useEffect(() => {
    if (phase !== 'active') return;
    startedAtRef.current = Date.now();
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Subtle ringing sound while incoming
  useEffect(() => {
    if (phase !== 'ringing_in') return;
    playTone('ring');
    const id = window.setInterval(() => playTone('ring'), 2800);
    return () => window.clearInterval(id);
  }, [phase]);

  // Start outgoing call or self device test
  useEffect(() => {
    if (!outgoingTarget) return;
    let cancelled = false;
    setError(null);
    setElapsed(0);
    setCallType(outgoingTarget.type);
    setCamOff(outgoingTarget.type === 'voice');
    setRemoteName(outgoingTarget.isSelfTest ? 'Device Call Check' : outgoingTarget.peer.displayName);
    setRemoteColor(outgoingTarget.peer.avatarColor);
    setPhase('calling');

    const startOutgoing = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: outgoingTarget.type === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        if (outgoingTarget.isSelfTest) {
          setPhase('active');
          return;
        }

        const callId = randomId('call');
        setActiveCallId(callId);
        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        const remoteStream = new MediaStream();
        remoteStreamRef.current = remoteStream;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((t) => remoteStream.addTrack(t));
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
          if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            const cId = randomId('ice');
            setDoc(doc(db, 'calls', callId, 'offerCandidates', cId), {
              candidate: event.candidate.candidate || '',
              sdpMid: event.candidate.sdpMid || '0',
              sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
              senderUid: me.uid,
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        await setDoc(doc(db, 'calls', callId), {
          id: callId,
          chatId: outgoingTarget.chatId,
          callerUid: me.uid,
          callerName: me.displayName.slice(0, 60),
          callerColor: me.avatarColor,
          calleeUid: outgoingTarget.peer.uid,
          calleeName: outgoingTarget.peer.displayName.slice(0, 60),
          calleeColor: outgoingTarget.peer.avatarColor,
          participantUids: [me.uid, outgoingTarget.peer.uid],
          type: outgoingTarget.type,
          status: 'ringing',
          offerSdp: (offer.sdp || '').slice(0, 20000),
          answerSdp: '',
          durationSec: 0,
          startedAtMs: Date.now(),
          endedAtMs: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const unsubCall = onSnapshot(doc(db, 'calls', callId), async (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as CallSession;
          if (data.status === 'active' && data.answerSdp && !pc.currentRemoteDescription) {
            try {
              await pc.setRemoteDescription(
                new RTCSessionDescription({ type: 'answer', sdp: data.answerSdp })
              );
              setPhase('active');
            } catch (err) {
              console.warn('Error setting remote answer:', err);
            }
          }
          if (['ended', 'declined', 'missed'].includes(data.status)) {
            cleanup();
            setPhase('ended');
            setTimeout(() => onClose(), 1000);
          }
        });

        const unsubCandidates = onSnapshot(
          query(
            collection(db, 'calls', callId, 'answerCandidates'),
            where('senderUid', '==', outgoingTarget.peer.uid)
          ),
          (snap) => {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added') {
                const c = change.doc.data();
                if (c.candidate) {
                  pc.addIceCandidate(
                    new RTCIceCandidate({
                      candidate: c.candidate,
                      sdpMid: c.sdpMid,
                      sdpMLineIndex: c.sdpMLineIndex,
                    })
                  ).catch(() => {});
                }
              }
            });
          }
        );

        unsubsRef.current.push(unsubCall, unsubCandidates);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not access microphone or camera. Please check browser permissions.'
        );
      }
    };

    startOutgoing();
    return () => {
      cancelled = true;
    };
  }, [outgoingTarget]);

  // Incoming call prompt setup
  useEffect(() => {
    if (!incomingCall) return;
    setActiveCallId(incomingCall.id);
    setCallType(incomingCall.type);
    setCamOff(incomingCall.type === 'voice');
    setRemoteName(incomingCall.callerName);
    setRemoteColor(incomingCall.callerColor);
    setPhase('ringing_in');
    setError(null);
    setElapsed(0);

    const unsub = onSnapshot(doc(db, 'calls', incomingCall.id), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as CallSession;
      if (['ended', 'declined', 'missed'].includes(data.status)) {
        cleanup();
        setPhase('ended');
        setTimeout(() => onClose(), 900);
      }
    });
    unsubsRef.current.push(unsub);
  }, [incomingCall?.id]);

  const acceptIncomingCall = async () => {
    if (!incomingCall) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incomingCall.type === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((t) => remoteStream.addTrack(t));
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          const cId = randomId('ice');
          setDoc(doc(db, 'calls', incomingCall.id, 'answerCandidates', cId), {
            candidate: event.candidate.candidate || '',
            sdpMid: event.candidate.sdpMid || '0',
            sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
            senderUid: me.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      };

      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: 'offer', sdp: incomingCall.offerSdp })
      );
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await updateDoc(doc(db, 'calls', incomingCall.id), {
        status: 'active',
        answerSdp: (answer.sdp || '').slice(0, 20000),
        updatedAt: serverTimestamp(),
      });

      const unsubCandidates = onSnapshot(
        query(
          collection(db, 'calls', incomingCall.id, 'offerCandidates'),
          where('senderUid', '==', incomingCall.callerUid)
        ),
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const c = change.doc.data();
              if (c.candidate) {
                pc.addIceCandidate(
                  new RTCIceCandidate({
                    candidate: c.candidate,
                    sdpMid: c.sdpMid,
                    sdpMLineIndex: c.sdpMLineIndex,
                  })
                ).catch(() => {});
              }
            }
          });
        }
      );
      unsubsRef.current.push(unsubCandidates);
      setPhase('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer call.');
    }
  };

  const endOrDecline = async (status: 'ended' | 'declined' = 'ended') => {
    const id = activeCallId || incomingCall?.id;
    cleanup();
    setPhase('ended');
    if (id && !outgoingTarget?.isSelfTest) {
      try {
        await updateDoc(doc(db, 'calls', id), {
          status,
          durationSec: Math.min(86400, elapsed),
          endedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Call already ended
      }
    }
    onClose();
  };

  const toggleMute = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMuted(!track.enabled);
    }
  };

  const toggleCamera = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamOff(!track.enabled);
    }
  };

  const toggleScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia || !pcRef.current) return;
    try {
      if (sharing) {
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender && camTrack) await sender.replaceTrack(camTrack);
        setSharing(false);
        return;
      }
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = display.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && screenTrack) {
        await sender.replaceTrack(screenTrack);
        setSharing(true);
        screenTrack.onended = () => {
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          if (sender && camTrack) sender.replaceTrack(camTrack).catch(() => {});
          setSharing(false);
        };
      }
    } catch {
      // User canceled screen share
    }
  };

  if (!incomingCall && !outgoingTarget) return null;

  if (minimized && phase === 'active') {
    return (
      <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 w-64 rounded-2xl bg-slate-900 text-white border border-white/15 shadow-2xl p-3 flex items-center justify-between gap-2.5 animate-slide-up">
        <audio ref={remoteAudioRef} autoPlay playsInline />
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar name={remoteName || 'Contact'} color={remoteColor} size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{remoteName || 'Call'}</p>
            <p className="text-[10px] font-mono text-teal-300 tabular-nums">{formatDuration(elapsed)}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setMinimized(false)}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            title="Expand call"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => endOrDecline('ended')}
            className="w-8 h-8 rounded-full bg-rose-600 hover:bg-rose-700 flex items-center justify-center"
            title="End call"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 backdrop-blur-xl flex flex-col text-white animate-settle"
      style={{
        background:
          'radial-gradient(48rem 32rem at 50% 35%, rgba(15, 118, 110, 0.28), transparent 68%), rgba(6, 13, 15, 0.94)',
      }}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Top encryption bar */}
      <div className="px-6 py-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2 text-xs text-teal-300">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>End-to-end encrypted WebRTC call</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-300">
            {phase === 'active'
              ? formatDuration(elapsed)
              : phase === 'ringing_in'
                ? 'Incoming call'
                : phase === 'calling'
                  ? 'Ringing...'
                  : 'Call ended'}
          </span>
          {phase === 'active' && (
            <button
              onClick={() => setMinimized(true)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              title="Minimize to PiP window"
              aria-label="Minimize call"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main call viewport */}
      <div className="flex-1 relative flex items-center justify-center p-6 overflow-hidden">
        {callType === 'video' && !outgoingTarget?.isSelfTest && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="absolute inset-0 w-full h-full object-cover opacity-95"
          />
        )}

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="relative">
            {(phase === 'ringing_in' || phase === 'calling') && (
              <span className="absolute inset-0 rounded-full border-2 border-teal-400 animate-ring-pulse" />
            )}
            <Avatar name={remoteName || 'Contact'} color={remoteColor} size="xl" />
          </div>
          <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight">
            {remoteName || 'Contact'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            {error
              ? error
              : outgoingTarget?.isSelfTest
                ? 'Local microphone & camera check active'
                : phase === 'ringing_in'
                  ? `Incoming ${callType} call`
                  : phase === 'calling'
                    ? `Calling (${callType})...`
                    : phase === 'active'
                      ? `Connected · ${formatDuration(elapsed)}`
                      : 'Ended'}
          </p>
        </div>

        {/* Local video preview PiP */}
        {callType === 'video' && (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`absolute bottom-6 right-6 w-32 h-44 sm:w-44 sm:h-56 object-cover rounded-2xl border border-white/20 bg-slate-900 shadow-2xl ${
              camOff ? 'opacity-20' : 'opacity-100'
            }`}
          />
        )}
        {/* Floating emoji reactions */}
        {floatingReactions.length > 0 && (
          <div className="pointer-events-none fixed bottom-28 left-1/2 -translate-x-1/2 flex gap-2 z-20">
            {floatingReactions.map((r) => (
              <span key={r.id} className="text-4xl animate-bounce">
                {r.em}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <div className="px-6 py-5 pb-safe flex flex-col items-center gap-3 border-t border-white/10 bg-slate-950/60">
        {phase === 'active' && (
          <div className="flex items-center gap-2">
            {['👍', '❤️', '😂', '👏', '🔥'].map((em) => (
              <button
                key={em}
                onClick={() => triggerReaction(em)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-base transition-transform hover:scale-110"
                title="Send reaction"
              >
                {em}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-center gap-4">
        {phase === 'ringing_in' ? (
          <>
            <button
              onClick={() => endOrDecline('declined')}
              className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 flex items-center justify-center transition-colors"
              aria-label="Decline call"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <button
              onClick={acceptIncomingCall}
              className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center transition-colors"
              aria-label="Accept call"
            >
              {callType === 'video' ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={toggleMute}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                muted ? 'bg-white text-slate-900' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
              aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {callType === 'video' && (
              <>
                <button
                  onClick={toggleCamera}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    camOff ? 'bg-white text-slate-900' : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                  aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
                >
                  {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
                {!outgoingTarget?.isSelfTest && (
                  <button
                    onClick={toggleScreenShare}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                      sharing ? 'bg-teal-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                    aria-label="Share screen"
                  >
                    <MonitorUp className="w-5 h-5" />
                  </button>
                )}
              </>
            )}

            {callType === 'voice' && (
              <div
                className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-teal-300"
                title="Encrypted audio active"
              >
                <Volume2 className="w-5 h-5" />
              </div>
            )}

            <button
              onClick={() => endOrDecline('ended')}
              className="w-14 h-12 rounded-full bg-rose-600 hover:bg-rose-700 flex items-center justify-center transition-colors px-4"
              aria-label="End call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
