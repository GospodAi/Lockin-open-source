import React, { useState } from 'react';
import { AlertTriangle, Check, Flame, Plus, Repeat, X } from 'lucide-react';
import type { MuscleTrackerSummary } from '../types/workout';
import type { MissingMuscleAlert } from '../utils/scheduleLogic';

interface MuscleTrackerBarProps {
  summary: MuscleTrackerSummary;
  streakCount: number;
  hasPrevWeekSessions: boolean;
  missingMuscleAlert?: MissingMuscleAlert | null;
  onToggleMuscleComplete: (muscleName: string) => void;
  onAddCustomMuscle: (muscleName: string) => void;
  onRepeatLastWeek: () => void;
  onQuickPlanMissingMuscle?: (alert: MissingMuscleAlert) => void;
  onDismissMissingMuscleAlert?: (muscleName: string) => void;
  isRepeating?: boolean;
}

export const MuscleTrackerBar: React.FC<MuscleTrackerBarProps> = ({
  summary,
  streakCount,
  hasPrevWeekSessions,
  missingMuscleAlert = null,
  onToggleMuscleComplete,
  onAddCustomMuscle,
  onRepeatLastWeek,
  onQuickPlanMissingMuscle,
  onDismissMissingMuscleAlert,
  isRepeating = false,
}) => {
  const [addingCustom, setAddingCustom] = useState(false);
  const [customName, setCustomName] = useState('');

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    onAddCustomMuscle(trimmed);
    setCustomName('');
    setAddingCustom(false);
  };

  return (
    <section
      aria-label="Weekly muscle tracker"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span
              className="text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums"
              data-testid="muscles-hit-counter"
            >
              {summary.hitCount} / {summary.targetCount}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)]">Muscles Hit</span>
          </div>
          <span className="text-[var(--border-strong)]" aria-hidden="true">
            ·
          </span>
          <div className="flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
            <Flame className="h-3.5 w-3.5 text-[var(--status-amber-text)]" aria-hidden="true" />
            <span>{streakCount}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onRepeatLastWeek}
          disabled={!hasPrevWeekSessions || isRepeating}
          className="inline-flex min-h-[38px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
        >
          <Repeat className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
          <span>{isRepeating ? 'Cloning...' : 'Repeat Last Week'}</span>
        </button>
      </div>

      {/* Horizontal scrollable muscle bar on mobile, clean wrap on desktop */}
      <div className="mt-2.5 flex sm:flex-wrap items-center gap-2 overflow-x-auto sm:overflow-visible no-scrollbar">
        {summary.entries.map((entry) => {
          const isCompleted = entry.state === 'completed';
          const isPending = entry.state === 'pending';

          let stateClasses =
            'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]';
          let stateLabel = 'Unscheduled';

          if (isPending) {
            stateClasses =
              'border-[#FF3B30]/75 bg-[#FF3B30]/14 text-[var(--status-red-text)] hover:bg-[#FF3B30]/20';
            stateLabel = 'Scheduled (Pending)';
          } else if (isCompleted) {
            stateClasses =
              'border-[#00E676]/75 bg-[#00E676]/14 text-[var(--status-green-text)] hover:bg-[#00E676]/20';
            stateLabel = 'Completed';
          }

          return (
            <button
              key={entry.name}
              type="button"
              onClick={() => onToggleMuscleComplete(entry.name)}
              aria-label={`${entry.name}: ${stateLabel}${entry.count > 1 ? `, scheduled ${entry.count} times` : ''}. Tap to toggle complete.`}
              aria-pressed={isCompleted}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${stateClasses}`}
            >
              {isCompleted && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span>{entry.name}</span>
              {entry.count >= 2 && (
                <span className="ml-0.5 rounded-md bg-[var(--bg-card)]/85 px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)] tabular-nums">
                  {entry.count}x
                </span>
              )}
            </button>
          );
        })}

        {!addingCustom ? (
          <button
            type="button"
            onClick={() => setAddingCustom(true)}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-dashed border-[var(--border-strong)] bg-transparent px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Custom</span>
          </button>
        ) : (
          <form onSubmit={handleSubmitCustom} className="flex items-center gap-1.5 shrink-0">
            <label htmlFor="custom-muscle-input" className="sr-only">
              Custom muscle name
            </label>
            <input
              id="custom-muscle-input"
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Forearms"
              maxLength={30}
              autoFocus
              className="h-[44px] w-28 rounded-xl border border-[var(--accent)] bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Save custom muscle"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl font-bold"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Cancel custom muscle"
              onClick={() => {
                setAddingCustom(false);
                setCustomName('');
              }}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>

      {/* Missing Muscle Imbalance Alert */}
      {missingMuscleAlert && (
        <div
          role="status"
          aria-live="polite"
          data-testid="missing-muscle-alert"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF9F0A]/40 bg-[#FF9F0A]/10 px-3 py-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FF9F0A]/20 text-[var(--status-amber-text)]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--text-primary)] leading-tight">
                Missing Muscle:{' '}
                <span className="text-[var(--status-amber-text)]">
                  {missingMuscleAlert.suggestedMuscle}
                </span>
              </p>
              <p className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums truncate">
                {missingMuscleAlert.reasonText} · Quick {missingMuscleAlert.suggestedMuscle} session?
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {onQuickPlanMissingMuscle && (
              <button
                type="button"
                onClick={() => onQuickPlanMissingMuscle(missingMuscleAlert)}
                data-testid="quick-missing-muscle-btn"
                aria-label={`Plan quick ${missingMuscleAlert.suggestedMuscle} session to balance your week`}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#FF9F0A] px-2.5 py-1.5 text-xs font-bold text-[#0B0B0E] hover:brightness-105 transition-all active:scale-[0.98] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                <span>Quick {missingMuscleAlert.suggestedMuscle}</span>
              </button>
            )}
            {onDismissMissingMuscleAlert && (
              <button
                type="button"
                onClick={() => onDismissMissingMuscleAlert(missingMuscleAlert.suggestedMuscle)}
                aria-label="Dismiss missing muscle alert"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
