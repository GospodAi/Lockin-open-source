import React, { useState } from 'react';
import {
  BellRing,
  CalendarPlus,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Edit3,
  Footprints,
  Hourglass,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  Share2,
  StickyNote,
  Undo2,
  X,
} from 'lucide-react';
import type { CardDensity, DayKey, DaySession, LivePingType, SquadMember } from '../types/workout';
import {
  canModifyRestDay,
  canShowLiveCheckInButtons,
  canUndoCompletedSession,
  DAY_FULL_NAMES,
  formatDayDateLabel,
  formatRelativeTime,
  formatSessionStartsBadge,
  getEffectiveLiveStatus,
  getMemberSessionStatus,
  getStatusLabel,
  getSuggestedExercisesForMuscles,
  getVisibleMembersForSession,
  hasSessionStarted,
  resolveStatusUpdatedAtMs,
} from '../utils/scheduleLogic';
import { RestTimerBar } from './RestTimerBar';

interface DaySessionCardProps {
  dayKey: DayKey;
  weekId: string;
  session: DaySession;
  isToday: boolean;
  isPast?: boolean;
  isCurrentWeek?: boolean;
  nowMs?: number;
  cardDensity?: CardDensity;
  currentUserId: string;
  members: SquadMember[];
  memberJoinDateByUid?: Record<string, string | null>;
  currentWeekDays?: Partial<Record<DayKey, DaySession>>;
  onPlanOrEdit: (dayKey: DayKey) => void;
  onLockIn: (session: DaySession) => void;
  onLiftSolo: (session: DaySession) => void;
  onSuggestOtherTime: (dayKey: DayKey, currentTime: string) => void;
  onNudgePartner: (session: DaySession) => void;
  onToggleExercise: (session: DaySession, exerciseId: string) => void;
  onAddInlineExercise: (session: DaySession, name: string) => void;
  onSendLivePing: (dayKey: DayKey, ping: LivePingType) => void;
  onCompleteWorkout: (session: DaySession) => void;
  onUndoComplete: (session: DaySession) => void;
  onDownloadIcs: (session: DaySession) => void;
  onShareWorkout?: (session: DaySession) => void;
  onCantMakeIt?: (session: DaySession) => void;
  onToggleRestDay?: (dayKey: DayKey, isRestDay: boolean) => void;
}

const PING_OPTIONS: {
  id: LivePingType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'on_my_way', label: 'On My Way', icon: Footprints },
  { id: 'late_10', label: '+10 Min Late', icon: Hourglass },
  { id: 'at_gym', label: 'At the Gym', icon: Dumbbell },
];

function getPingLabel(ping: LivePingType): string {
  switch (ping) {
    case 'on_my_way':
      return 'On My Way';
    case 'late_10':
      return '+10 Min Late';
    case 'at_gym':
      return 'At the Gym';
    case 'done':
      return 'Workout Done';
    default:
      return '';
  }
}

export const DaySessionCard: React.FC<DaySessionCardProps> = ({
  dayKey,
  weekId,
  session,
  isToday,
  isPast = false,
  isCurrentWeek = false,
  nowMs,
  cardDensity = 'standard',
  currentUserId,
  members,
  memberJoinDateByUid,
  currentWeekDays,
  onPlanOrEdit,
  onLockIn,
  onLiftSolo,
  onSuggestOtherTime,
  onNudgePartner,
  onToggleExercise,
  onAddInlineExercise,
  onSendLivePing,
  onCompleteWorkout,
  onUndoComplete,
  onDownloadIcs,
  onShareWorkout,
  onCantMakeIt,
  onToggleRestDay,
}) => {
  const [expanded, setExpanded] = useState(isToday && session.exercises.length > 0);
  const [addingFirstExercise, setAddingFirstExercise] = useState(false);
  const [inlineEx, setInlineEx] = useState('');
  const [nudgedRecently, setNudgedRecently] = useState(false);

  const dateLabel = formatDayDateLabel(weekId, dayKey);
  const dayName = DAY_FULL_NAMES[dayKey];
  const isUnscheduled = session.status === 'unscheduled';
  const isRestDay = isUnscheduled && Boolean(session.isRestDay);
  const isCompact = cardDensity === 'compact';
  const effectiveNowMs = nowMs ?? Date.now();
  const canCompleteWorkout = hasSessionStarted(weekId, dayKey, session.time, effectiveNowMs);
  const canUndoCompleted = canUndoCompletedSession(weekId, dayKey, effectiveNowMs);
  const canEditRestDay = canModifyRestDay(weekId, dayKey, effectiveNowMs);
  const showLiveCheckInButtons = canShowLiveCheckInButtons(weekId, dayKey, session.time, effectiveNowMs);
  const startsBadgeLabel = formatSessionStartsBadge(dayKey, session.time);

  let cardBorder = 'border-[var(--border-subtle)] bg-[var(--bg-card)]';
  let statusColor = 'text-[var(--text-muted)]';
  if (session.status === 'completed') {
    cardBorder =
      'border-emerald-500/30 bg-[var(--bg-card)]';
    statusColor = 'text-[var(--status-green-text)]';
  } else if (isRestDay) {
    cardBorder =
      'border-indigo-400/35 bg-slate-900/65 [[data-theme=daylight]_&]:bg-indigo-50/75 [[data-theme=daylight]_&]:border-indigo-300/80';
  } else if (session.status === 'locked_in') {
    cardBorder =
      'border-sky-500/30 bg-[var(--bg-card)]';
    statusColor = 'text-sky-400 [[data-theme=daylight]_&]:text-sky-600';
  } else if (session.status === 'proposed') {
    cardBorder = 'border-amber-500/30 bg-[var(--bg-card)]';
    statusColor = 'text-[var(--status-amber-text)]';
  } else if (session.status === 'counter_proposed') {
    cardBorder = 'border-blue-500/30 bg-[var(--bg-card)]';
    statusColor = 'text-[var(--status-blue-text)]';
  } else if (isPast) {
    cardBorder = 'border-[var(--border-subtle)] bg-[var(--bg-card)] opacity-60';
  }

  if (isToday) {
    cardBorder =
      session.status === 'completed'
        ? 'border-emerald-500/40 bg-[var(--bg-card)]'
        : 'border-[var(--accent-border)] bg-[var(--bg-card)]';
  }

  const completedCount = session.exercises.filter((e) => e.done).length;
  const totalExercises = session.exercises.length;
  const quickPickSuggestions = getSuggestedExercisesForMuscles(
    session.muscles,
    session.exercises,
    8
  );
  const currentMember = members.find((m) => m.uid === currentUserId);
  const awaitingPartner = session.lastActionBy === currentUserId;
  const proposedByDisplay =
    members.find((m) => m.uid === session.proposedBy)?.displayName || session.proposedByName;
  const lastActionByDisplay =
    members.find((m) => m.uid === session.lastActionBy)?.displayName || session.lastActionByName;

  const weekDaysForLiveStatus = currentWeekDays ?? { [dayKey]: session };
  const getMemberEffectivePing = (m: SquadMember): LivePingType =>
    getEffectiveLiveStatus(m, weekDaysForLiveStatus, effectiveNowMs);

  const activeLiveMembers = members.filter(
    (m) => getMemberEffectivePing(m) !== 'idle' && m.liveStatusDayKey === dayKey
  );
  const currentEffectivePing = currentMember ? getMemberEffectivePing(currentMember) : 'idle';
  const isUserAtGym =
    isToday &&
    session.status === 'locked_in' &&
    currentEffectivePing === 'at_gym' &&
    currentMember?.liveStatusDayKey === dayKey;

  const trimmedNote = (session.note || '').trim();

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inlineEx.trim();
    if (!clean) return;
    onAddInlineExercise(session, clean);
    setInlineEx('');
    setAddingFirstExercise(false);
    setExpanded(true);
  };

  const handleNudge = () => {
    onNudgePartner(session);
    setNudgedRecently(true);
    setTimeout(() => setNudgedRecently(false), 4000);
  };

  return (
    <article
      data-testid={`day-card-${dayKey}`}
      data-density={cardDensity}
      className={`scroll-mt-[240px] md:scroll-mt-[120px] rounded-[20px] border transition-colors ${
        isCompact ? 'p-2.5 sm:p-3' : 'p-4'
      } ${cardBorder}`}
    >
      {/* Card Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-[160px] flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h3 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
              {dayName}
            </h3>
            {isToday && (
              <span
                data-testid="today-badge"
                className="rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--accent-text)]"
              >
                Today
              </span>
            )}
            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {dateLabel}
            </span>
            {isRestDay && (
              <>
                <span className="text-[var(--border-strong)]" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid={`rest-day-badge-${dayKey}`}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-400/35 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-300 [[data-theme=daylight]_&]:border-indigo-300 [[data-theme=daylight]_&]:bg-indigo-100 [[data-theme=daylight]_&]:text-indigo-700"
                >
                  <Moon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Rest Day</span>
                </span>
              </>
            )}
            {!isUnscheduled && (
              <>
                <span className="text-[var(--border-strong)]" aria-hidden="true">
                  ·
                </span>
                <span className={`inline-flex items-center gap-1 text-xs font-bold ${statusColor}`}>
                  {session.status === 'locked_in' && (
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  {session.status === 'completed' && (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {(session.status === 'proposed' || session.status === 'counter_proposed') && (
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {getStatusLabel(session.status)}
                    {session.isSolo &&
                    (session.status === 'locked_in' || session.status === 'completed')
                      ? ' · Solo 🎧'
                      : ''}
                  </span>
                </span>
              </>
            )}
          </div>

          {!isUnscheduled ? (
            <>
              <div
                className={`${
                  isCompact ? 'mt-1' : 'mt-1.5'
                } flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm`}
              >
                <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                  {session.time}
                </span>
                <span className="text-[var(--border-strong)]" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-[var(--text-secondary)]">
                  {session.muscles.join(' + ')}
                </span>
              </div>
              {trimmedNote && (
                <p
                  data-testid="session-pinned-note"
                  className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] min-w-0"
                >
                  <StickyNote
                    className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
                    aria-hidden="true"
                  />
                  <span className="truncate">{trimmedNote}</span>
                </p>
              )}
            </>
          ) : (
            <p
              className={`mt-1 text-xs ${
                isRestDay
                  ? 'text-indigo-300/80 [[data-theme=daylight]_&]:text-indigo-700/80'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {isRestDay
                ? 'Intentional recovery day'
                : isPast
                  ? 'Rest day'
                  : 'Rest day or open slot'}
            </p>
          )}
        </div>

        {/* Right Action Cluster */}
        {isUnscheduled ? (
          isRestDay ? (
            canEditRestDay ? (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {onToggleRestDay && (
                  <button
                    type="button"
                    onClick={() => onToggleRestDay(dayKey, false)}
                    data-testid={`undo-rest-day-btn-${dayKey}`}
                    aria-label={`Undo rest day for ${dayName}`}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-indigo-400/35 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/20 [[data-theme=daylight]_&]:border-indigo-300 [[data-theme=daylight]_&]:bg-indigo-100 [[data-theme=daylight]_&]:text-indigo-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                )}
                {(!isPast || isCurrentWeek) && (
                  <button
                    type="button"
                    onClick={() => onPlanOrEdit(dayKey)}
                    data-testid={`rest-plan-session-btn-${dayKey}`}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>{isPast ? 'Log' : 'Plan Session'}</span>
                  </button>
                )}
              </div>
            ) : null
          ) : !isPast ? (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {onToggleRestDay && (
                <button
                  type="button"
                  onClick={() => onToggleRestDay(dayKey, true)}
                  data-testid={`rest-day-btn-${dayKey}`}
                  aria-label={`Mark ${dayName} as Rest Day`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-indigo-400/50 hover:text-indigo-300 [[data-theme=daylight]_&]:hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Rest Day</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onPlanOrEdit(dayKey)}
                data-testid={`plan-session-btn-${dayKey}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Plan Session</span>
              </button>
            </div>
          ) : null
        ) : session.status === 'completed' ? (
          <div className="flex items-center gap-1.5 shrink-0">
            {onShareWorkout && (
              <button
                type="button"
                onClick={() => onShareWorkout(session)}
                data-testid="share-workout-btn"
                aria-label={`Share completed workout for ${dayName}`}
                title="Share workout summary card"
                className="flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-text)] hover:border-[var(--accent)] transition-colors shrink-0"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {canUndoCompleted && (
              <button
                type="button"
                onClick={() => onUndoComplete(session)}
                data-testid={`undo-done-btn-${dayKey}`}
                aria-label={`Undo completed workout for ${dayName}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[#FF9F0A]/60 hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[var(--status-amber-text)]" aria-hidden="true" />
                <span>Undo Done</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {session.status === 'locked_in' && (
              <button
                type="button"
                onClick={() => onDownloadIcs(session)}
                aria-label="Add to Apple Calendar (.ics)"
                title="Add to Apple Calendar (.ics)"
                className="flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--status-green-text)] hover:border-[#00E676]/50 transition-colors shrink-0"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSuggestOtherTime(dayKey, session.time)}
              aria-label={`Change time for ${dayName} workout`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              <Clock className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
              <span>Change Time</span>
            </button>
            {onCantMakeIt && (
              <button
                type="button"
                onClick={() => onCantMakeIt(session)}
                data-testid={`cant-make-it-btn-${dayKey}`}
                aria-label={`Can't make it for ${dayName} workout`}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#FF3B30]/40 bg-[#FF3B30]/8 px-2.5 text-[11px] font-semibold text-[var(--status-red-text)] hover:bg-[#FF3B30]/16 transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarX2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Can&apos;t Make It</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPlanOrEdit(dayKey)}
              aria-label={`Edit ${dayName} workout`}
              className="flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Scheduled Session Body */}
      {!isUnscheduled && (
        <div className={isCompact ? 'mt-2 space-y-2' : 'mt-3 space-y-3'}>
          {/* Exercise Checklist (hide empty 0/0 bar, show subtle + Add exercises link instead) */}
          {totalExercises === 0 ? (
            session.status !== 'completed' ? (
              !addingFirstExercise ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setAddingFirstExercise(true)}
                    className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>Add exercises</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                  {quickPickSuggestions.length > 0 && (
                    <div
                      data-testid="exercise-quick-picks"
                      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                    >
                      {quickPickSuggestions.map((exName) => (
                        <button
                          key={exName}
                          type="button"
                          onClick={() => {
                            onAddInlineExercise(session, exName);
                            setAddingFirstExercise(false);
                            setExpanded(true);
                          }}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
                          <span>{exName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <form onSubmit={handleInlineSubmit} className="flex items-center gap-1.5">
                    <label htmlFor={`inline-ex-${dayKey}`} className="sr-only">
                      Add exercise to {dayName}
                    </label>
                    <input
                      id={`inline-ex-${dayKey}`}
                      type="text"
                      value={inlineEx}
                      onChange={(e) => setInlineEx(e.target.value)}
                      placeholder="Quick add exercise..."
                      maxLength={80}
                      autoFocus
                      className="h-[40px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label={`Add exercise to ${dayName}`}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel add exercise"
                      onClick={() => {
                        setAddingFirstExercise(false);
                        setInlineEx('');
                      }}
                      className="flex min-h-[40px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              )
            ) : null
          ) : (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="flex w-full min-h-[40px] items-center justify-between text-left text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <span className="tabular-nums">
                  Exercises ({completedCount}/{totalExercises})
                </span>
                {expanded ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                )}
              </button>

              {expanded && (
                <div className="pb-2.5 pt-1 space-y-1.5">
                  <ul className="space-y-1.5">
                    {session.exercises.map((ex) => (
                      <li key={ex.id}>
                        <button
                          type="button"
                          disabled={session.status === 'completed'}
                          onClick={() => onToggleExercise(session, ex.id)}
                          role="checkbox"
                          aria-checked={ex.done}
                          className="flex w-full min-h-[44px] items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-left transition-colors hover:border-[var(--border-strong)] disabled:cursor-default"
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              ex.done
                                ? 'border-[#00E676] bg-[#00E676] text-[#0B0B0E]'
                                : 'border-[var(--border-strong)] bg-transparent text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                          </span>
                          <span
                            className={`text-sm font-medium ${
                              ex.done
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {ex.name}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  {session.status !== 'completed' && (
                    <div className="space-y-1.5 pt-1">
                      {quickPickSuggestions.length > 0 && (
                        <div
                          data-testid="exercise-quick-picks"
                          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                        >
                          {quickPickSuggestions.map((exName) => (
                            <button
                              key={exName}
                              type="button"
                              onClick={() => onAddInlineExercise(session, exName)}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                            >
                              <Plus
                                className="h-3 w-3 text-[var(--accent-text)]"
                                aria-hidden="true"
                              />
                              <span>{exName}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <form onSubmit={handleInlineSubmit} className="flex items-center gap-1.5">
                        <label htmlFor={`inline-ex-${dayKey}`} className="sr-only">
                          Add exercise to {dayName}
                        </label>
                        <input
                          id={`inline-ex-${dayKey}`}
                          type="text"
                          value={inlineEx}
                          onChange={(e) => setInlineEx(e.target.value)}
                          placeholder="Quick add exercise..."
                          maxLength={80}
                          className="h-[40px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label={`Add exercise to ${dayName}`}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add</span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Partner Confirmation Strip (Side-by-Side) */}
          {(() => {
            const visibleMembers = getVisibleMembersForSession(
              members,
              session,
              weekId,
              memberJoinDateByUid
            );
            if (visibleMembers.length === 0) return null;
            return (
              <div className="flex flex-wrap items-center gap-2" data-testid={`confirmation-strip-${dayKey}`}>
                {visibleMembers.map((member) => {
                  const mStatus = getMemberSessionStatus(member.uid, session);
                  return (
                    <div
                      key={member.uid}
                      data-testid={`confirmation-pill-${dayKey}-${member.uid}`}
                      className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5"
                    >
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="h-5 w-5 rounded-full object-cover border border-[var(--border-subtle)]"
                        />
                      ) : (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[10px] font-bold text-[var(--text-primary)]">
                          {member.displayName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {member.displayName}
                      </span>
                      {mStatus === 'confirmed' && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--status-green-text)]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Confirmed</span>
                        </span>
                      )}
                      {mStatus === 'suggested_time' && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--status-blue-text)]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Suggested Time</span>
                        </span>
                      )}
                      {mStatus === 'pending' && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--status-amber-text)]">
                          <Hourglass className="h-3 w-3" aria-hidden="true" />
                          <span>Pending</span>
                        </span>
                      )}
                      {mStatus === 'solo_skip' && (
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">Solo day</span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Proposed Actions + Lift Solo + Nudge Partner */}
          {session.status === 'proposed' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Proposed by{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {proposedByDisplay}
                  </span>
                  {awaitingPartner ? ' · Waiting on partner' : ' · Needs your confirmation'}
                </p>
                {awaitingPartner && (
                  <button
                    type="button"
                    onClick={handleNudge}
                    disabled={nudgedRecently}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#FF9F0A]/50 bg-[#FF9F0A]/12 px-3 py-1.5 text-xs font-semibold text-[var(--status-amber-text)] hover:bg-[#FF9F0A]/20 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{nudgedRecently ? 'Nudge Sent' : 'Nudge Partner'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onLockIn(session)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#00E676] px-3 py-2 text-xs font-bold text-[#0B0B0E] hover:brightness-105 transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Lock In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLiftSolo(session)}
                  data-testid="lift-solo-btn"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[#00E676]/50 hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
                >
                  <span>Lift Solo 🎧</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => onSuggestOtherTime(dayKey, session.time)}
                className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#0A84FF]/50 bg-[#0A84FF]/10 px-3 py-1.5 text-xs font-semibold text-[var(--status-blue-text)] hover:bg-[#0A84FF]/18 transition-colors whitespace-nowrap"
              >
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Suggest Other Time</span>
              </button>
            </div>
          )}

          {/* Counter-Proposed Actions */}
          {session.status === 'counter_proposed' && (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-[#0A84FF]/35 bg-[#0A84FF]/[0.08] px-3 py-2 text-xs">
                <p className="font-medium text-[var(--text-secondary)]">
                  <span className="font-bold text-[var(--text-primary)]">
                    {lastActionByDisplay}
                  </span>{' '}
                  suggested{' '}
                  <span className="font-mono font-bold text-[var(--status-blue-text)] tabular-nums">
                    {session.time}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLockIn(session)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#00E676] px-3.5 py-2 text-xs font-bold text-[#0B0B0E] hover:brightness-105 transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Lock In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSuggestOtherTime(dayKey, session.time)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#0A84FF]/60 bg-[#0A84FF]/12 px-3.5 py-2 text-xs font-semibold text-[var(--status-blue-text)] hover:bg-[#0A84FF]/20 transition-colors whitespace-nowrap"
                >
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Suggest Other Time</span>
                </button>
              </div>
            </div>
          )}

          {/* Live Partner Status Pings on Current Day */}
          {(session.status === 'locked_in' || session.status === 'completed') &&
            isToday &&
            activeLiveMembers.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                {activeLiveMembers.map((m) => {
                  const effectivePing = getMemberEffectivePing(m);
                  const updatedAtMs = resolveStatusUpdatedAtMs(m);
                  return (
                    <span key={m.uid} data-testid={`live-status-${m.uid}`}>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {m.displayName}:
                      </span>{' '}
                      <span className="text-[var(--status-green-text)] font-medium">
                        {getPingLabel(effectivePing)}
                      </span>
                      {updatedAtMs > 0 ? (
                        <span className="text-[var(--text-muted)] tabular-nums">
                          {' '}
                          · {formatRelativeTime(updatedAtMs, effectiveNowMs)}
                        </span>
                      ) : null}
                    </span>
                  );
                })}
              </div>
            )}

          {/* Inline Rest Timer Bar when user is At the Gym */}
          {isUserAtGym && <RestTimerBar />}

          {/* Gym-Floor Live Status Bar on Today's Locked-In Session (shown within 60 mins of start time until Workout Done) */}
          {isToday && session.status === 'locked_in' && (
            showLiveCheckInButtons ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1" data-testid="live-status-grid">
                {PING_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isActive =
                    currentEffectivePing === opt.id &&
                    currentMember?.liveStatusDayKey === dayKey;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSendLivePing(dayKey, opt.id)}
                      aria-pressed={isActive}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}

                {canCompleteWorkout ? (
                  <button
                    type="button"
                    onClick={() => onCompleteWorkout(session)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#00E676] px-2.5 py-2 text-xs font-bold text-[#0B0B0E] hover:brightness-105 transition-transform active:scale-[0.98] whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Workout Done</span>
                  </button>
                ) : (
                  <div
                    data-testid={`starts-badge-${dayKey}`}
                    aria-label={`Workout ${startsBadgeLabel.toLowerCase()}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs font-medium text-[var(--text-muted)] whitespace-nowrap"
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span className="tabular-nums">{startsBadgeLabel}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="pt-1" data-testid="live-status-gated-row">
                <div
                  data-testid={`starts-badge-${dayKey}`}
                  aria-label={`Workout ${startsBadgeLabel.toLowerCase()}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] whitespace-nowrap"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <span className="tabular-nums">{startsBadgeLabel}</span>
                </div>
              </div>
            )
          )}

          {/* Non-today Locked In quick complete option */}
          {!isToday && session.status === 'locked_in' && (
            <div>
              {canCompleteWorkout ? (
                <button
                  type="button"
                  onClick={() => onCompleteWorkout(session)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#00E676]/55 bg-[#00E676]/12 px-3.5 py-2 text-xs font-bold text-[var(--status-green-text)] hover:bg-[#00E676]/20 transition-colors"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Workout Done</span>
                </button>
              ) : (
                <div
                  data-testid={`starts-badge-${dayKey}`}
                  aria-label={`Workout ${startsBadgeLabel.toLowerCase()}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] whitespace-nowrap"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <span className="tabular-nums">{startsBadgeLabel}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
};
