import { Lock, Mic, Phone, Users, Image as ImageIcon, ShieldCheck, ArrowRight } from 'lucide-react';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function SignInScreen({ onSignIn, loading, error }: SignInScreenProps) {
  return (
    <div className="min-h-screen bg-[#F4F6F6] dark:bg-[#0B1214] flex flex-col">
      {/* Minimal clean top bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          Vaarta
        </span>
        <button
          onClick={onSignIn}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </header>

      {/* Main split hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-teal-800 dark:text-teal-400 tracking-wide mb-3">
            End-to-end encrypted · Web, Tablet &amp; Mobile
          </p>
          <h1
            className="font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08]"
            style={{ fontSize: 'clamp(2.2rem, 4.2vw, 3.4rem)', textWrap: 'balance' }}
          >
            Private conversations, built for complete peace of mind.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 dark:text-slate-400 max-w-lg">
            Message, call, record voice notes, share photos and files, run group chats, and post
            24-hour status updates. Every message is encrypted directly on your device using ECDH
            P-256 and AES-256-GCM before it ever touches the network.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <button
              onClick={onSignIn}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60 text-white font-medium text-sm transition-all min-h-[48px]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.28-.96 2.36-2.05 3.09v2.57h3.31c1.94-1.78 3.06-4.41 3.06-7.53 0-.6-.06-1.18-.16-1.76l-.49.9Z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.85"
                  d="M12.17 22c2.77 0 5.1-.92 6.8-2.5l-3.31-2.57c-.92.62-2.1.99-3.49.99-2.68 0-4.96-1.81-5.77-4.25H2.98v2.65C4.67 19.68 8.14 22 12.17 22Z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.7"
                  d="M6.4 13.67a5.98 5.98 0 0 1 0-3.83V7.19H2.98a10 10 0 0 0 0 9.13l3.42-2.65Z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.9"
                  d="M12.17 5.58c1.51 0 2.86.52 3.93 1.54l2.94-2.94C17.26 2.52 14.94 1.5 12.17 1.5 8.14 1.5 4.67 3.82 2.98 7.19l3.42 2.65c.81-2.44 3.09-4.26 5.77-4.26Z"
                />
              </svg>
              <span>{loading ? 'Connecting securely...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {error && (
            <p className="mt-4 text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl px-4 py-2.5 max-w-lg">
              {error}
            </p>
          )}

          {/* Clean unboxed feature list */}
          <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>ECDH + AES-256</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Voice &amp; video calls</span>
            </div>
            <div className="flex items-center gap-2">
              <Mic className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Voice notes</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Group chats &amp; polls</span>
            </div>
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Media &amp; statuses</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Safety numbers</span>
            </div>
          </div>
        </div>

        {/* Visual anchor card */}
        <div className="lg:col-span-6 flex">
          <div className="relative w-full min-h-[300px] lg:min-h-[460px] rounded-3xl overflow-hidden bg-slate-800">
            <img
              src="/src/assets/images/vaarta_signin_hero_1798399204828.jpg"
              alt="Frosted glass corridor symbolizing private clarity"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent flex flex-col justify-end p-6 sm:p-8">
              <p className="font-mono text-xs text-teal-200 tracking-wide">
                ECDH P-256 · HKDF-SHA256 · AES-256-GCM
              </p>
              <p className="mt-1.5 font-display text-lg sm:text-xl font-semibold text-white max-w-md">
                Keys stay on your device. Only you and the people you talk to can read what you share.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet footer with Shaswat Kumar credit */}
      <footer className="w-full max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200/80 dark:border-slate-800/80">
        <span>
          Vaarta · Created by <strong className="font-semibold text-slate-700 dark:text-slate-200">Shaswat Kumar</strong>
        </span>
        <span>Zero-knowledge messaging · Works across desktop, tablet, and phone</span>
      </footer>
    </div>
  );
}
