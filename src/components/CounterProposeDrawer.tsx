import React, { useEffect, useMemo, useState } from 'react';
import { Clock, X } from 'lucide-react';
import type { DayKey } from '../types/workout';
import { DAY_FULL_NAMES, generateTimeSlots } from '../utils/scheduleLogic';

interface CounterProposeDrawerProps {
  isOpen: boolean;
  dayKey: DayKey | null;
  currentTime: string;
  onClose: () => void;
  onSubmit: (dayKey: DayKey, newTime: string, note: string) => void;
}

export const CounterProposeDrawer: React.FC<CounterProposeDrawerProps> = ({
  isOpen,
  dayKey,
  currentTime,
  onClose,
  onSubmit,
}) => {
  const [selectedTime, setSelectedTime] = useState(currentTime || '18:00');
  const [note, setNote] = useState('');
  const timeSlots = useMemo(() => generateTimeSlots(), []);

  useEffect(() => {
    if (isOpen) {
      setSelectedTime(currentTime || '18:00');
      setNote('');
    }
  }, [isOpen, currentTime]);

  if (!isOpen || !dayKey) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(dayKey, selectedTime, note.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="counter-drawer-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
      >
        <div className="pt-2.5 pb-1 sm:hidden">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 id="counter-drawer-title" className="text-lg font-bold text-[var(--text-primary)]">
              Suggest Other Time
            </h2>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {DAY_FULL_NAMES[dayKey]} · Counter-propose a new time
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close time suggestion"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">New Time</span>
              <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[var(--status-blue-text)] tabular-nums">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {selectedTime}
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {timeSlots.map((slot) => {
                const active = selectedTime === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedTime(slot)}
                    aria-pressed={active}
                    className={`min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? 'border-[#0A84FF] bg-[#0A84FF]/20 text-[var(--status-blue-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="counter-note-input"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              Quick Note (Optional)
            </label>
            <input
              id="counter-note-input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Running 15 min late today"
              maxLength={50}
              className="mt-2 h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] px-5 py-4 pb-safe">
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#0A84FF] px-4 text-sm font-bold text-white hover:brightness-110 transition-all active:scale-[0.98]"
          >
            Send Counter-Proposal ({selectedTime})
          </button>
        </div>
      </form>
    </div>
  );
};
