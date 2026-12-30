import React from 'react';
import { AlertTriangle, CalendarArrowUp, Trash2, X } from 'lucide-react';
import type { DaySession } from '../types/workout';
import { DAY_FULL_NAMES, getNextDayTarget } from '../utils/scheduleLogic';

interface CantMakeItModalProps {
  session: DaySession | null;
  weekId: string;
  isLastMinute: boolean;
  hasOtherConfirmed: boolean;
  busyAction: 'cancel' | 'push' | null;
  onClose: () => void;
  onCancelSession: (session: DaySession) => void;
  onPushToTomorrow: (session: DaySession) => void;
}

export const CantMakeItModal: React.FC<CantMakeItModalProps> = ({
  session,
  weekId,
  isLastMinute,
  hasOtherConfirmed,
  busyAction,
  onClose,
  onCancelSession,
  onPushToTomorrow,
}) => {
  if (!session) return null;

  const dayName = DAY_FULL_NAMES[session.dayKey];
  const { targetDayKey } = getNextDayTarget(weekId, session.dayKey);
  const tomorrowName = DAY_FULL_NAMES[targetDayKey];
  const isBusy = busyAction !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cant-make-it-title"
      data-testid="cant-make-it-modal"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="cant-make-it-title"
              className="text-lg font-bold text-[var(--text-primary)] tracking-tight"
            >
              Can&apos;t Make It · {dayName}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {session.time} · {session.muscles.join(' + ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close Can't Make It dialog"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isLastMinute && (
          <div
            data-testid="last-minute-bail-warning"
            className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-[#FF3B30]/45 bg-[#FF3B30]/10 p-3 text-xs text-[var(--status-red-text)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              This session starts within 2 hours. Confirming will add a{' '}
              <span className="font-bold">Last-Minute Bail</span> to your Squad profile and notify
              your squad.
            </p>
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onPushToTomorrow(session)}
            data-testid="cant-make-it-push-btn"
            className="flex w-full min-h-[54px] items-center justify-between gap-3 rounded-xl border border-[#0A84FF]/50 bg-[#0A84FF]/12 px-4 py-3 text-left hover:bg-[#0A84FF]/20 disabled:opacity-60 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {busyAction === 'push' ? 'Moving session...' : 'Push to Tomorrow'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Move to {tomorrowName} at {session.time} and reset confirmations
              </p>
            </div>
            <CalendarArrowUp
              className="h-5 w-5 shrink-0 text-[var(--status-blue-text)]"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onCancelSession(session)}
            data-testid="cant-make-it-cancel-btn"
            className="flex w-full min-h-[54px] items-center justify-between gap-3 rounded-xl border border-[#FF3B30]/45 bg-[#FF3B30]/10 px-4 py-3 text-left hover:bg-[#FF3B30]/18 disabled:opacity-60 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--status-red-text)]">
                {busyAction === 'cancel' ? 'Cancelling...' : 'Cancel Session'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {hasOtherConfirmed
                  ? 'Remove your confirmation and unlock the session'
                  : 'Clear this workout from the schedule'}
              </p>
            </div>
            <Trash2 className="h-5 w-5 shrink-0 text-[var(--status-red-text)]" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onClose}
          className="mt-3 flex w-full min-h-[44px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          Keep Session
        </button>
      </div>
    </div>
  );
};
