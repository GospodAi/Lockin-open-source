import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'card' | 'compact' | 'pill' }> = ({
  variant = 'card',
}) => {
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!isMobile || isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'pill'
            ? 'inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0'
            : variant === 'compact'
              ? 'inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition-transform active:scale-[0.98] whitespace-nowrap shrink-0'
              : 'flex w-full min-h-[48px] items-center justify-center gap-2.5 rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-bold text-[var(--accent-fg)] transition-transform active:scale-[0.98]'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{variant === 'pill' ? 'Install App' : 'Install LOCKIN App'}</span>
      </button>
    );
  }

  // On iOS Safari (or desktop/mobile browsers where beforeinstallprompt hasn't fired yet)
  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className={
          variant === 'pill'
            ? 'inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0'
            : variant === 'compact'
              ? 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0'
              : 'flex w-full min-h-[48px] items-center justify-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors'
        }
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
        <span>{isIOS ? 'Add to Home Screen' : 'Install as Mobile App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="ios-install-title" className="text-lg font-bold text-[var(--text-primary)]">
                Install LOCKIN on iPhone
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm text-[var(--text-secondary)]">
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-bold text-[var(--accent-text)] tabular-nums">
                  1
                </span>
                <span>
                  Open LOCKIN in <strong className="text-[var(--text-primary)]">Safari</strong> and tap the{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                    Share <Share className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                  </span>{' '}
                  button in the bottom toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-bold text-[var(--accent-text)] tabular-nums">
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-bold text-[var(--accent-text)] tabular-nums">
                  3
                </span>
                <span>
                  Launch from your home screen for full-screen app mode and instant lock-screen
                  calendar reminders.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              className="mt-6 w-full min-h-[44px] rounded-xl py-2.5 text-sm font-bold transition-transform active:scale-[0.98]"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-center gap-2 rounded-xl border border-[#FF9F0A]/50 bg-[var(--bg-card)] px-3.5 py-2.5 text-xs font-semibold text-[var(--status-amber-text)] shadow-xl backdrop-blur-md"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Offline mode — cached schedule active, changes sync when online</span>
    </div>
  );
};
