import { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { VaartaLogo } from './VaartaLogo';

interface PWAInstallButtonProps {
  variant?: 'default' | 'subtle' | 'full';
  label?: string;
}

export function PWAInstallButton({
  variant = 'default',
  label = 'Install app',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'full'
      ? 'vaarta-brand-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-medium vaarta-press cursor-pointer'
      : variant === 'subtle'
        ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300/80 dark:border-white/15 bg-white/75 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.09] text-stone-700 dark:text-[#DDE7E5] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl border border-stone-300/90 dark:border-white/15 bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.09] text-stone-800 dark:text-[#ECF1EF] text-sm font-medium transition-all min-h-[52px] whitespace-nowrap shrink-0 vaarta-press cursor-pointer';

  return (
    <>
      <button onClick={handleClick} className={buttonClass}>
        <Download className={variant === 'default' ? 'w-4 h-4 shrink-0 text-teal-700 dark:text-teal-400' : 'w-3.5 h-3.5 shrink-0'} />
        <span>{isInstallable ? label : isAndroid ? 'Get Android app' : isIOS ? 'Install on iPhone' : label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-sm flex items-center justify-center p-4 vaarta-backdrop"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#101C1F] border border-stone-200 dark:border-white/10 shadow-2xl p-6 space-y-5 vaarta-pop"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <VaartaLogo size="md" />
                <div>
                  <h3 className="font-display font-bold text-base text-stone-900 dark:text-[#F0F5F4]">
                    Install Vaarta
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-[#8CA09D]">
                    Runs full-screen like a native app
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 dark:hover:bg-white/[0.08] flex items-center justify-center text-stone-500 dark:text-[#96ABA8] cursor-pointer"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-stone-700 dark:text-[#C5D2D0]">
                <div className="flex items-start gap-3">
                  <Share className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <p>
                    Tap the <strong className="text-stone-900 dark:text-white">Share</strong> button in Safari&apos;s toolbar.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <p>
                    Scroll down and choose{' '}
                    <strong className="text-stone-900 dark:text-white">Add to Home Screen</strong>, then tap <strong className="text-stone-900 dark:text-white">Add</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-stone-700 dark:text-[#C5D2D0]">
                <div className="flex items-start gap-3">
                  <MoreVertical className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <p>
                    Open this link in <strong className="text-stone-900 dark:text-white">Chrome</strong> on your Android phone and tap the menu icon (<strong className="text-stone-900 dark:text-white">⋮</strong>).
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <p>
                    Tap <strong className="text-stone-900 dark:text-white">Install app</strong> or{' '}
                    <strong className="text-stone-900 dark:text-white">Add to Home screen</strong> to add Vaarta to your app drawer.
                  </p>
                </div>
                <p className="text-xs text-stone-500 dark:text-[#869A97] pt-1 leading-relaxed">
                  On desktop Chrome or Edge, click the install icon in the right side of the address bar.
                </p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="vaarta-brand-btn w-full py-2.5 rounded-xl text-white text-sm font-medium cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 vaarta-glass inline-flex items-center gap-2 rounded-full bg-amber-600/95 text-white px-4 py-2 text-xs font-medium shadow-xl animate-slide-up"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — cached app data is available</span>
    </div>
  );
}
