import {
  Lock,
  Mic,
  Phone,
  Users,
  Image as ImageIcon,
  ShieldCheck,
  ArrowRight,
  CheckCheck,
} from 'lucide-react';
import { VaartaLogo } from './VaartaLogo';
import { PWAInstallButton } from './PWAInstallControls';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function SignInScreen({ onSignIn, loading, error }: SignInScreenProps) {
  return (
    <div className="min-h-screen bg-[#F6F5F1] dark:bg-[#091112] vaarta-hero-mesh flex flex-col relative overflow-x-hidden">
      {/* Subtle top header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 shrink-0">
          <VaartaLogo size="sm" />
          <span className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-[#ECF1EF] whitespace-nowrap">
            Vaarta
          </span>
        </div>
        <button
          onClick={onSignIn}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-teal-500/15 dark:hover:bg-teal-500/25 dark:border dark:border-teal-400/25 disabled:opacity-60 text-white dark:text-teal-200 text-sm font-medium transition-all vaarta-press whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </header>

      {/* Main split hero */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-6 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-6 flex flex-col justify-center animate-settle">
          <p className="inline-flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-300/90 tracking-wide mb-4">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>End-to-end encrypted · Desktop, Tablet &amp; Phone</span>
          </p>

          <h1
            className="font-display font-bold tracking-[-0.03em] text-stone-900 dark:text-[#F2F6F5] leading-[1.03]"
            style={{ fontSize: 'clamp(2.5rem, 4.8vw, 3.85rem)', textWrap: 'balance' }}
          >
            Private conversations, crafted with quiet clarity.
          </h1>

          <p className="mt-5 text-[15.5px] leading-[1.68] text-stone-600 dark:text-[#98A8A6] max-w-lg">
            Message, call, record voice notes, share photos and files, run group chats, and post
            24-hour status updates. Every key stays on your device — secured with ECDH P-256 and
            AES-256-GCM before anything leaves your screen.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <button
              onClick={onSignIn}
              disabled={loading}
              className="vaarta-brand-btn inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-2xl active:scale-[0.99] disabled:opacity-60 text-white font-medium text-sm transition-all min-h-[52px] cursor-pointer whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.28-.96 2.36-2.05 3.09v2.57h3.31c1.94-1.78 3.06-4.41 3.06-7.53 0-.6-.06-1.18-.16-1.76l-.49.9Z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.88"
                  d="M12.17 22c2.77 0 5.1-.92 6.8-2.5l-3.31-2.57c-.92.62-2.1.99-3.49.99-2.68 0-4.96-1.81-5.77-4.25H2.98v2.65C4.67 19.68 8.14 22 12.17 22Z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.72"
                  d="M6.4 13.67a5.98 5.98 0 0 1 0-3.83V7.19H2.98a10 10 0 0 0 0 9.13l3.42-2.65Z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.92"
                  d="M12.17 5.58c1.51 0 2.86.52 3.93 1.54l2.94-2.94C17.26 2.52 14.94 1.5 12.17 1.5 8.14 1.5 4.67 3.82 2.98 7.19l3.42 2.65c.81-2.44 3.09-4.26 5.77-4.26Z"
                />
              </svg>
              <span>{loading ? 'Connecting securely...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <PWAInstallButton variant="default" label="Install Android app" />
          </div>

          {error && (
            <p className="mt-4 text-sm text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-xl px-4 py-2.5 max-w-lg">
              {error}
            </p>
          )}

          {/* Unboxed capability grid separated by single hairline rule */}
          <div className="mt-10 pt-8 border-t border-stone-300/70 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-[13px] text-stone-700 dark:text-[#C5D2D0]">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>ECDH + AES-256</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Voice &amp; video calls</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mic className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Voice notes</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Groups &amp; polls</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ImageIcon className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Media &amp; statuses</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Safety numbers</span>
            </div>
          </div>
        </div>

        {/* Atmospheric architectural showcase */}
        <div className="lg:col-span-6 flex animate-slide-up">
          <div className="relative w-full min-h-[380px] lg:min-h-[520px] rounded-[28px] overflow-hidden bg-stone-900 shadow-[0_24px_64px_-20px_rgba(9,17,18,0.38)] ring-1 ring-black/10 dark:ring-white/10">
            <img
              src="/src/assets/images/vaarta_signin_hero_1798399204828.jpg"
              alt="Architectural frosted glass corridor representing private clarity"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-[1.01]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#061112]/90 via-[#061112]/30 to-[#061112]/10 flex flex-col justify-between p-6 sm:p-8">
              {/* Illustrative frosted chat preview */}
              <div className="space-y-2.5 max-w-[300px] mt-auto mb-8">
                <div className="vaarta-glass bg-white/88 text-stone-900 rounded-[18px] rounded-bl-[6px] px-4 py-2.5 shadow-lg text-[13px] leading-snug">
                  <p>Photos and the meeting voice note are ready whenever you are.</p>
                  <p className="mt-1 font-mono text-[10px] text-stone-500 flex items-center gap-1 tabular-nums">
                    <Lock className="w-2.5 h-2.5 text-teal-700" />
                    <span>9:41 AM</span>
                  </p>
                </div>

                <div className="ml-auto w-fit max-w-[260px] vaarta-bubble-out text-white rounded-[18px] rounded-br-[6px] px-4 py-2.5 text-[13px] leading-snug">
                  <p>Got them cleanly — keys verified on both sides.</p>
                  <p className="mt-1 font-mono text-[10px] text-teal-100/90 flex items-center justify-end gap-1 tabular-nums">
                    <span>9:42 AM</span>
                    <CheckCheck className="w-3.5 h-3.5" />
                  </p>
                </div>
              </div>

              <div>
                <p className="font-mono text-[11px] text-amber-200/90 tracking-wider uppercase">
                  ECDH P-256 · HKDF-SHA256 · AES-256-GCM
                </p>
                <p className="mt-2 font-display text-lg sm:text-[22px] font-semibold text-white leading-snug max-w-md">
                  Only you and the people you talk to can read what you share.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500 dark:text-[#869996] border-t border-stone-300/60 dark:border-white/10">
        <span>
          Vaarta · Created by{' '}
          <strong className="font-semibold text-stone-800 dark:text-[#E6EDEB]">
            Shaswat Kumar
          </strong>
        </span>
        <span>Zero-knowledge messaging · Desktop, tablet, and phone</span>
      </footer>
    </div>
  );
}

