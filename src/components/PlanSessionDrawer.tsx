import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, Plus, Trash2, X } from 'lucide-react';
import type { DayKey, DaySession, ExerciseItem, WorkoutTemplate } from '../types/workout';
import {
  createSafeId,
  DAY_FULL_NAMES,
  DEFAULT_MUSCLES,
  formatDayDateLabel,
  generateTimeSlots,
  getSuggestedExercisesForMuscles,
} from '../utils/scheduleLogic';

interface PlanSessionDrawerProps {
  isOpen: boolean;
  dayKey: DayKey | null;
  weekId: string;
  isPast?: boolean;
  initialSession: DaySession | null;
  prefillMuscles?: string[];
  prefillExercises?: ExerciseItem[];
  customMuscles: string[];
  templates: WorkoutTemplate[];
  onClose: () => void;
  onSave: (
    dayKey: DayKey,
    muscles: string[],
    time: string,
    exercises: ExerciseItem[],
    options?: { markCompleted?: boolean; note?: string }
  ) => void;
  onCancelSession: (dayKey: DayKey) => void;
  onSaveTemplate: (template: WorkoutTemplate) => void;
}

export const PlanSessionDrawer: React.FC<PlanSessionDrawerProps> = ({
  isOpen,
  dayKey,
  weekId,
  isPast = false,
  initialSession,
  prefillMuscles,
  prefillExercises,
  customMuscles,
  templates,
  onClose,
  onSave,
  onCancelSession,
  onSaveTemplate,
}) => {
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [selectedTime, setSelectedTime] = useState<string>('17:30');
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [sessionNote, setSessionNote] = useState<string>('');
  const [markAsCompleted, setMarkAsCompleted] = useState<boolean>(false);
  const [newExercise, setNewExercise] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateSavedMsg, setTemplateSavedMsg] = useState<string | null>(null);

  const timeSlots = useMemo(() => generateTimeSlots(), []);

  const timeStripRef = useRef<HTMLDivElement>(null);

  const allMuscles = useMemo(() => {
    const base: string[] = [...DEFAULT_MUSCLES];
    for (const cm of customMuscles) {
      if (!base.some((b) => b.toLowerCase() === cm.toLowerCase())) {
        base.push(cm);
      }
    }
    return base;
  }, [customMuscles]);

  const suggestedForSelected = useMemo(
    () => getSuggestedExercisesForMuscles(selectedMuscles, exercises, 6),
    [selectedMuscles, exercises]
  );

  const isEditingExisting = Boolean(initialSession && initialSession.status !== 'unscheduled');

  useEffect(() => {
    if (!isOpen || !dayKey) return;
    if (initialSession && initialSession.status !== 'unscheduled') {
      setSelectedMuscles(initialSession.muscles);
      setSelectedTime(initialSession.time || '17:30');
      setExercises(initialSession.exercises);
      setSessionNote((initialSession.note || '').slice(0, 50));
      setMarkAsCompleted(initialSession.status === 'completed');
    } else {
      setSelectedMuscles(prefillMuscles && prefillMuscles.length > 0 ? prefillMuscles : []);
      const now = new Date();
      const minutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
      const nearest = timeSlots.reduce((best, slot) => {
        const toMinutes = (value: string) => {
          const [h, m] = value.split(':').map(Number);
          return h * 60 + m;
        };
        return Math.abs(toMinutes(slot) - minutes) <= Math.abs(toMinutes(best) - minutes) ? slot : best;
      }, timeSlots[0] || '17:30');
      setSelectedTime(nearest);
      setExercises(prefillExercises && prefillExercises.length > 0 ? prefillExercises : []);
      setSessionNote('');
      setMarkAsCompleted(isPast);
    }
    setNewExercise('');
    setSavingTemplate(false);
    setTemplateName('');
    setTemplateSavedMsg(null);
  }, [isOpen, dayKey, initialSession, isPast, prefillMuscles, prefillExercises, timeSlots]);

  useEffect(() => {
    if (!isOpen || !dayKey) return;
    const frame = requestAnimationFrame(() => {
      const strip = timeStripRef.current;
      const active = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (!strip || !active) return;
      const left = strip.scrollLeft + active.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - active.offsetWidth) / 2;
      strip.scrollLeft = Math.max(0, left);
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, dayKey, selectedTime]);

  if (!isOpen || !dayKey) return null;

  const toggleMuscle = (muscle: string) => {
    setSelectedMuscles((prev) =>
      prev.includes(muscle) ? prev.filter((m) => m !== muscle) : [...prev, muscle]
    );
  };

  const applyTemplate = (tpl: WorkoutTemplate) => {
    setSelectedMuscles(tpl.muscles);
    setExercises(
      tpl.exercises.map((name, idx) => ({
        id: `${dayKey}_tpl_${Date.now()}_${idx}`,
        name,
        done: false,
      }))
    );
  };

  const addExerciseName = (name: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setExercises((prev) => [
      ...prev,
      { id: `${dayKey}_ex_${Date.now()}_${prev.length}`, name: clean, done: false },
    ]);
  };

  const handleAddExerciseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExercise.trim()) return;
    addExerciseName(newExercise);
    setNewExercise('');
  };

  const handleRemoveExercise = (id: string) => {
    setExercises((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMuscles.length === 0) return;
    const finalName = templateName.trim() || selectedMuscles.join(' + ');
    onSaveTemplate({
      id: createSafeId('tpl'),
      name: finalName.slice(0, 40),
      muscles: selectedMuscles,
      exercises: exercises.map((ex) => ex.name),
    });
    setSavingTemplate(false);
    setTemplateName('');
    setTemplateSavedMsg(`Saved "${finalName}"`);
    setTimeout(() => setTemplateSavedMsg(null), 2500);
  };

  const handleConfirm = () => {
    const finalExercises =
      isPast && markAsCompleted
        ? exercises.map((ex) => ({ ...ex, done: true }))
        : exercises;
    onSave(dayKey, selectedMuscles, selectedTime, finalExercises, {
      markCompleted: isPast && markAsCompleted,
      note: sessionNote.trim().slice(0, 50),
    });
    onClose();
  };

  const handleCancelSession = () => {
    onCancelSession(dayKey);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-drawer-title"
    >
      <div className="motion-safe:animate-[lockin-enter_.22s_ease-out] overflow-hidden flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl">
        <div className="pt-2.5 pb-1 sm:hidden">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 id="plan-drawer-title" className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {isEditingExisting
                ? `Edit ${DAY_FULL_NAMES[dayKey]}`
                : isPast
                  ? `Log ${DAY_FULL_NAMES[dayKey]}`
                  : `Plan ${DAY_FULL_NAMES[dayKey]}`}
            </h2>
            <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {formatDayDateLabel(weekId, dayKey)} · Select muscles &amp; time
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workout builder"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4">
          {/* Saved Templates Quick-Load */}
          {templates.length > 0 && (
            <div>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Saved Presets (1-Tap Load)
              </span>
              <div className="mt-2 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]/60 transition-colors whitespace-nowrap"
                  >
                    <span>{tpl.name}</span>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      ({tpl.muscles.length}m)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1. Multi-Select Muscle Picker */}
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                1. Muscle Groups ({selectedMuscles.length} selected)
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {allMuscles.map((muscle) => {
                const active = selectedMuscles.includes(muscle);
                return (
                  <button
                    key={muscle}
                    type="button"
                    onClick={() => toggleMuscle(muscle)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span>{muscle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 15-Minute Time Selector */}
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">2. Proposed Time</span>
              <span className="text-xl font-bold tracking-tight text-[var(--accent-text)] tabular-nums">
                {selectedTime}
              </span>
            </div>
            <div ref={timeStripRef} className="mt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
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
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Optional Exercise List */}
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              3. Exercise List (Optional)
            </span>
            <form onSubmit={handleAddExerciseSubmit} className="mt-2.5 flex items-center gap-2">
              <label htmlFor="exercise-quick-add" className="sr-only">
                Add exercise
              </label>
              <input
                id="exercise-quick-add"
                type="text"
                value={newExercise}
                onChange={(e) => setNewExercise(e.target.value)}
                placeholder="e.g. Incline DB Press"
                maxLength={80}
                className="h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add exercise to list"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>

            {suggestedForSelected.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {suggestedForSelected.map((exName) => (
                  <button
                    key={exName}
                    type="button"
                    onClick={() => addExerciseName(exName)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                    <span>{exName}</span>
                  </button>
                ))}
              </div>
            )}

            {exercises.length > 0 && (
              <ul className="mt-3 space-y-2">
                {exercises.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2"
                  >
                    <span className="text-sm font-medium text-[var(--text-primary)] break-words min-w-0">{item.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExercise(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[#FF3B30]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 4. Optional 1-Line Pinned Note */}
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="session-pinned-note-input"
                className="text-xs font-semibold text-[var(--text-muted)]"
              >
                4. Pinned Session Note (Optional)
              </label>
              <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                {sessionNote.length}/50
              </span>
            </div>
            <input
              id="session-pinned-note-input"
              type="text"
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value.slice(0, 50))}
              placeholder="e.g. Meet at squat racks / Bring straps"
              maxLength={50}
              data-testid="session-note-input"
              className="mt-2 h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {/* Save as Template */}
          {selectedMuscles.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-3">
              {templateSavedMsg ? (
                <p className="text-xs font-semibold text-[var(--status-green-text)]">
                  {templateSavedMsg}
                </p>
              ) : !savingTemplate ? (
                <button
                  type="button"
                  onClick={() => {
                    setTemplateName(selectedMuscles.join(' + ').slice(0, 40));
                    setSavingTemplate(true);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <BookmarkPlus className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Save as Template</span>
                </button>
              ) : (
                <form onSubmit={handleSaveTemplateSubmit} className="flex items-center gap-2">
                  <label htmlFor="template-name-input" className="sr-only">
                    Template name
                  </label>
                  <input
                    id="template-name-input"
                    type="text"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="Template name (e.g. Push Day)"
                    maxLength={40}
                    autoFocus
                    className="h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--accent)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-fg)]"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavingTemplate(false)}
                    className="min-h-[40px] rounded-xl bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          )}
          {/* Retroactive Completion Toggle on Past Days */}
          {isPast && selectedMuscles.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-3">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5">
                <div>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Mark workout completed
                  </span>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Turn selected muscle pills green in this week&apos;s tracker
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={markAsCompleted}
                  onChange={(e) => setMarkAsCompleted(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>
            </div>
          )}
        </div>

        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 sm:px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-wrap items-center gap-3">
          {isEditingExisting && (
            <button
              type="button"
              onClick={handleCancelSession}
              data-testid="cancel-session-btn"
              className="min-h-[48px] rounded-xl border border-[#FF3B30]/40 bg-[#FF3B30]/10 px-4 text-xs font-semibold text-[var(--status-red-text)] hover:bg-[#FF3B30]/20 transition-colors whitespace-nowrap"
            >
              Cancel Session
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            disabled={selectedMuscles.length === 0}
            className={`flex-1 min-h-[48px] rounded-xl px-4 text-sm font-bold text-[var(--accent-fg)] hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.98] ${
              'bg-[var(--accent)]'
            }`}
          >
            {isPast && markAsCompleted
              ? `Log Workout (${selectedMuscles.length})`
              : `Propose Session (${selectedMuscles.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};
