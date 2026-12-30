import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCantMakeItCancel,
  buildMonthlyGymCalendarData,
  buildYearlyWorkoutHeatmapData,
  canModifyRestDay,
  canShowLiveCheckInButtons,
  canUndoCompletedSession,
  cloneWeekForRepeatLastWeek,
  computeMemberMonthlyConsistency,
  computeMissingMuscleAlert,
  computeMuscleTracker,
  findSessionsToAutoComplete,
  formatActivityTimestamp,
  formatCalendarCellDateLabel,
  formatCountdownSeconds,
  formatSessionStartsBadge,
  generateInviteCode,
  generateTimeSlots,
  getEffectiveLiveStatus,
  getMemberSessionStatus,
  getMondayOfWeek,
  getNextDayTarget,
  getOrderedDaysForDisplay,
  getPreviousWeekId,
  getSuggestedExercisesForMuscles,
  getTodayDayKey,
  getWeekContextLabel,
  getWeekIdsForMonth,
  getWeekIdsForYear,
  hasSessionStarted,
  isDayInPast,
  isLastMinuteBail,
  isSessionPastAutoCompleteThreshold,
  LIVE_STATUS_TTL_MS,
  resolveJoinDateStr,
  upsertPingActivity,
} from './scheduleLogic';
import type { ActivityItem, DayKey, DaySession } from '../types/workout';

test('getMondayOfWeek resolves Sunday 2026-11-15 to Monday 2026-11-09', () => {
  const sunday = new Date(2026, 10, 15); // Nov 15, 2026 (Sunday)
  assert.equal(getMondayOfWeek(sunday), '2026-11-09');
  assert.equal(getTodayDayKey(sunday), 'sun');
});

test('getPreviousWeekId steps back 7 days accurately', () => {
  assert.equal(getPreviousWeekId('2026-11-09'), '2026-11-02');
});

test('getWeekContextLabel labels This Week, Next Week, and Last Week', () => {
  assert.equal(getWeekContextLabel('2026-11-09', '2026-11-09'), 'This Week');
  assert.equal(getWeekContextLabel('2026-11-16', '2026-11-09'), 'Next Week');
  assert.equal(getWeekContextLabel('2026-11-02', '2026-11-09'), 'Last Week');
});

test('getOrderedDaysForDisplay keeps strict chronological Monday-to-Sunday order', () => {
  const ordered = getOrderedDaysForDisplay('2026-11-09', '2026-11-09', 'wed');
  assert.equal(ordered.length, 7);
  assert.deepEqual(ordered, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
});

test('isDayInPast detects past days in current and past weeks', () => {
  assert.equal(isDayInPast('2026-11-09', 'mon', '2026-11-09', 'wed'), true);
  assert.equal(isDayInPast('2026-11-09', 'wed', '2026-11-09', 'wed'), false);
  assert.equal(isDayInPast('2026-11-09', 'fri', '2026-11-09', 'wed'), false);
  assert.equal(isDayInPast('2026-11-02', 'sun', '2026-11-09', 'mon'), true);
  assert.equal(isDayInPast('2026-11-16', 'mon', '2026-11-09', 'sun'), false);
});

test('computeMuscleTracker computes neutral, red pending, green completed, and 2x frequency', () => {
  const days: Partial<Record<DayKey, DaySession>> = {
    mon: {
      dayKey: 'mon',
      squadId: 'sq1',
      weekId: '2026-11-09',
      status: 'completed',
      muscles: ['Chest', 'Triceps'],
      time: '17:30',
      exercises: [],
      proposedBy: 'u1',
      proposedByName: 'Rok',
      lastActionBy: 'u1',
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: ['u1', 'u2'],
    },
    thu: {
      dayKey: 'thu',
      squadId: 'sq1',
      weekId: '2026-11-09',
      status: 'locked_in',
      muscles: ['Chest', 'Back'],
      time: '18:00',
      exercises: [],
      proposedBy: 'u1',
      proposedByName: 'Rok',
      lastActionBy: 'u2',
      lastActionByName: 'Alex',
      note: '',
      confirmedBy: ['u1', 'u2'],
    },
  };

  const summary = computeMuscleTracker(days, ['Calves'], ['Abs']);
  const chest = summary.entries.find((e) => e.name === 'Chest');
  const triceps = summary.entries.find((e) => e.name === 'Triceps');
  const back = summary.entries.find((e) => e.name === 'Back');
  const abs = summary.entries.find((e) => e.name === 'Abs');
  const legs = summary.entries.find((e) => e.name === 'Legs');
  const calves = summary.entries.find((e) => e.name === 'Calves');

  assert.equal(chest?.count, 2);
  assert.equal(chest?.state, 'pending');
  assert.equal(triceps?.count, 1);
  assert.equal(triceps?.state, 'completed');
  assert.equal(back?.count, 1);
  assert.equal(back?.state, 'pending');
  assert.equal(abs?.state, 'completed');
  assert.equal(legs?.count, 0);
  assert.equal(legs?.state, 'neutral');
  assert.equal(calves?.isCustom, true);
  assert.equal(calves?.state, 'neutral');
  assert.equal(summary.hitCount, 2);
  assert.equal(summary.targetCount, 4);
});

test('cloneWeekForRepeatLastWeek clones sessions as proposed and resets exercise completion', () => {
  const prev: Partial<Record<DayKey, DaySession>> = {
    mon: {
      dayKey: 'mon',
      squadId: 'sq1',
      weekId: '2026-11-02',
      status: 'completed',
      muscles: ['Chest', 'Triceps'],
      time: '17:30',
      exercises: [{ id: 'e1', name: 'Incline DB Press', done: true }],
      proposedBy: 'u2',
      proposedByName: 'Alex',
      lastActionBy: 'u2',
      lastActionByName: 'Alex',
      note: 'Great lift',
      confirmedBy: ['u1', 'u2'],
    },
    tue: {
      dayKey: 'tue',
      squadId: 'sq1',
      weekId: '2026-11-02',
      status: 'unscheduled',
      muscles: [],
      time: '17:30',
      exercises: [],
      proposedBy: '',
      proposedByName: '',
      lastActionBy: '',
      lastActionByName: '',
      note: '',
      confirmedBy: [],
    },
  };

  const cloned = cloneWeekForRepeatLastWeek(prev, '2026-11-09', 'sq1', 'u1', 'Rok');
  assert.equal(cloned.length, 1);
  assert.equal(cloned[0].weekId, '2026-11-09');
  assert.equal(cloned[0].status, 'proposed');
  assert.equal(cloned[0].proposedBy, 'u1');
  assert.deepEqual(cloned[0].confirmedBy, ['u1']);
  assert.equal(cloned[0].exercises[0].done, false);
  assert.equal(cloned[0].note, '');
});

test('generateTimeSlots produces 15-minute increments and generateInviteCode produces 6 valid chars', () => {
  const slots = generateTimeSlots();
  assert.equal(slots[0], '05:00');
  assert.equal(slots[1], '05:15');
  assert.equal(slots[slots.length - 1], '23:00');
  const code = generateInviteCode();
  assert.match(code, /^[A-Z0-9]{6}$/);
});

test('getMemberSessionStatus reflects confirmed, pending, and suggested_time per partner', () => {
  const proposed: DaySession = {
    dayKey: 'fri',
    squadId: 'sq1',
    weekId: '2026-11-09',
    status: 'proposed',
    muscles: ['Chest'],
    time: '17:00',
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy: ['u1'],
  };
  assert.equal(getMemberSessionStatus('u1', proposed), 'confirmed');
  assert.equal(getMemberSessionStatus('u2', proposed), 'pending');

  const counter: DaySession = {
    ...proposed,
    status: 'counter_proposed',
    lastActionBy: 'u2',
    lastActionByName: 'Alex',
    confirmedBy: ['u2'],
  };
  assert.equal(getMemberSessionStatus('u2', counter), 'suggested_time');
  assert.equal(getMemberSessionStatus('u1', counter), 'pending');
});

test('upsertPingActivity avoids duplicates when tapping the same status twice', () => {
  const first = upsertPingActivity([], {
    id: 'a1',
    actorId: 'u1',
    type: 'ping',
    message: 'Rok is On My Way',
    dayKey: 'sun',
    createdAtMs: 1000,
  });
  assert.equal(first.length, 1);

  const second = upsertPingActivity(first, {
    id: 'a2',
    actorId: 'u1',
    type: 'ping',
    message: 'Rok is On My Way',
    dayKey: 'sun',
    createdAtMs: 2500,
  });
  assert.equal(second.length, 1);
  assert.equal(second[0].createdAtMs, 2500);

  const third = upsertPingActivity(second, {
    id: 'a3',
    actorId: 'u1',
    type: 'ping',
    message: 'Rok is At the Gym',
    dayKey: 'sun',
    createdAtMs: 3000,
  });
  assert.equal(third.length, 2);
});

test('formatActivityTimestamp formats Just now, Xm ago, HH:MM, and older dates', () => {
  const now = new Date(2026, 10, 15, 17, 15, 0).getTime();
  assert.equal(formatActivityTimestamp(now - 20_000, now), 'Just now');
  assert.equal(formatActivityTimestamp(now - 4 * 60_000, now), '4m ago');
  const earlierToday = new Date(2026, 10, 15, 15, 55, 0).getTime();
  assert.equal(formatActivityTimestamp(earlierToday, now), '15:55');
  const twoDaysAgo = new Date(2026, 10, 13, 14, 0, 0).getTime();
  assert.equal(formatActivityTimestamp(twoDaysAgo, now), 'Nov 13');
});

test('formatCountdownSeconds formats MM:SS accurately', () => {
  assert.equal(formatCountdownSeconds(60), '01:00');
  assert.equal(formatCountdownSeconds(90), '01:30');
  assert.equal(formatCountdownSeconds(120), '02:00');
  assert.equal(formatCountdownSeconds(5), '00:05');
  assert.equal(formatCountdownSeconds(0), '00:00');
});

test('getSuggestedExercisesForMuscles returns muscle-matched quick picks excluding duplicates', () => {
  const picks = getSuggestedExercisesForMuscles(
    ['Chest', 'Back'],
    [{ name: 'Bench Press' }],
    6
  );
  assert.equal(picks.includes('Bench Press'), false);
  assert.equal(picks.includes('Incline DB Press'), true);
  assert.equal(picks.includes('Lat Pulldown'), true);
  assert.equal(picks.length, 6);
});

test('getMemberSessionStatus marks non-confirmed partners as solo_skip in Lift Solo mode', () => {
  const soloSession: DaySession = {
    dayKey: 'fri',
    squadId: 'sq1',
    weekId: '2026-11-09',
    status: 'locked_in',
    muscles: ['Chest'],
    time: '17:00',
    exercises: [],
    proposedBy: 'u2',
    proposedByName: 'Alex',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy: ['u1'],
    isSolo: true,
  };
  assert.equal(getMemberSessionStatus('u1', soloSession), 'confirmed');
  assert.equal(getMemberSessionStatus('u2', soloSession), 'solo_skip');
});

test('getWeekIdsForMonth returns all week Mondays overlapping November 2026', () => {
  const weeks = getWeekIdsForMonth(new Date(2026, 10, 15));
  assert.deepEqual(weeks, [
    '2026-10-26',
    '2026-11-02',
    '2026-11-09',
    '2026-11-16',
    '2026-11-23',
    '2026-11-30',
  ]);
});

test('computeMemberMonthlyConsistency counts completed month workouts (respecting solo) and weekly streak', () => {
  const makeSession = (
    dayKey: DayKey,
    weekId: string,
    confirmedBy: string[],
    isSolo = false
  ): DaySession => ({
    dayKey,
    squadId: 'sq1',
    weekId,
    status: 'completed',
    muscles: ['Chest'],
    time: '17:30',
    exercises: [],
    proposedBy: confirmedBy[0] || 'u1',
    proposedByName: 'Rok',
    lastActionBy: confirmedBy[0] || 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy,
    isSolo,
  });

  const daysByWeek: Record<string, Partial<Record<DayKey, DaySession>>> = {
    '2026-10-26': {
      // Sat Oct 31 (previous month, still counts toward weekly streak)
      sat: makeSession('sat', '2026-10-26', ['u1', 'u2']),
      // Sun Nov 1 (November!)
      sun: makeSession('sun', '2026-10-26', ['u1', 'u2']),
    },
    '2026-11-02': {
      mon: makeSession('mon', '2026-11-02', ['u1'], true), // Solo Rok only
    },
    '2026-11-09': {
      mon: makeSession('mon', '2026-11-09', ['u1', 'u2']),
      tue: makeSession('tue', '2026-11-09', ['u1', 'u2']),
    },
  };

  const stats = computeMemberMonthlyConsistency(daysByWeek, ['u1', 'u2'], new Date(2026, 10, 15));
  assert.equal(stats.u1.monthlyCompletedCount, 4);
  assert.equal(stats.u1.activeWeeklyStreak, 3);
  assert.equal(stats.u2.monthlyCompletedCount, 3);
  // u2 skipped week 2026-11-02 so u2's consecutive weekly streak is 1 (current week only)
  assert.equal(stats.u2.activeWeeklyStreak, 1);
});

test('computeMissingMuscleAlert flags Legs when Chest is hit 4x and Legs is 0x, and clears when balanced', () => {
  const makeSession = (dayKey: DayKey, muscles: string[]): DaySession => ({
    dayKey,
    squadId: 'sq1',
    weekId: '2026-11-09',
    status: 'completed',
    muscles,
    time: '17:30',
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy: ['u1', 'u2'],
  });

  const imbalancedDays: Partial<Record<DayKey, DaySession>> = {
    mon: makeSession('mon', ['Chest', 'Triceps']),
    tue: makeSession('tue', ['Chest', 'Back']),
    thu: makeSession('thu', ['Chest', 'Shoulders']),
    fri: makeSession('fri', ['Chest', 'Biceps', 'Abs']),
  };

  const imbalancedSummary = computeMuscleTracker(imbalancedDays);
  const alert = computeMissingMuscleAlert(
    imbalancedSummary,
    imbalancedDays,
    '2026-11-09',
    '2026-11-09',
    'fri'
  );

  assert.ok(alert);
  assert.equal(alert.suggestedMuscle, 'Legs');
  assert.equal(alert.dominantMuscle, 'Chest');
  assert.equal(alert.dominantCount, 4);
  assert.equal(alert.suggestedDayKey, 'sat');
  assert.equal(alert.reasonText, 'Chest hit 4× · Legs 0×');

  // Adding a Legs session balances all 7 default muscles -> alert clears
  const balancedDays: Partial<Record<DayKey, DaySession>> = {
    ...imbalancedDays,
    sat: makeSession('sat', ['Legs']),
  };
  const balancedSummary = computeMuscleTracker(balancedDays);
  const noAlert = computeMissingMuscleAlert(
    balancedSummary,
    balancedDays,
    '2026-11-09',
    '2026-11-09',
    'fri'
  );
  assert.equal(noAlert, null);
});

test('hasSessionStarted and formatSessionStartsBadge gate Workout Done until scheduled local date and time', () => {
  // Week of Mon 2026-11-16 -> Wed is 2026-11-18 at 16:45
  const beforeStart = new Date(2026, 10, 18, 16, 44, 59).getTime();
  const atStart = new Date(2026, 10, 18, 16, 45, 0).getTime();
  const afterStart = new Date(2026, 10, 18, 17, 0, 0).getTime();

  assert.equal(hasSessionStarted('2026-11-16', 'wed', '16:45', beforeStart), false);
  assert.equal(hasSessionStarted('2026-11-16', 'wed', '16:45', atStart), true);
  assert.equal(hasSessionStarted('2026-11-16', 'wed', '16:45', afterStart), true);
  assert.equal(formatSessionStartsBadge('wed', '16:45'), 'Starts Wed at 16:45');
});

test('isSessionPastAutoCompleteThreshold and findSessionsToAutoComplete detect locked_in sessions >90m past start', () => {
  // Mon 2026-11-16 at 10:00 -> 90 mins later is 11:30
  const atExactly90m = new Date(2026, 10, 16, 11, 30, 0).getTime();
  const past90m = new Date(2026, 10, 16, 11, 30, 1).getTime();

  assert.equal(isSessionPastAutoCompleteThreshold('2026-11-16', 'mon', '10:00', atExactly90m), false);
  assert.equal(isSessionPastAutoCompleteThreshold('2026-11-16', 'mon', '10:00', past90m), true);

  const makeSession = (
    dayKey: DayKey,
    status: DaySession['status'],
    time: string
  ): DaySession => ({
    dayKey,
    squadId: 'sq1',
    weekId: '2026-11-16',
    status,
    muscles: ['Chest'],
    time,
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy: ['u1', 'u2'],
  });

  const candidates = findSessionsToAutoComplete(
    {
      '2026-11-16': {
        mon: makeSession('mon', 'locked_in', '10:00'), // >90m past -> SHOULD auto-complete
        tue: makeSession('tue', 'locked_in', '10:00'), // future day -> skip
        wed: makeSession('wed', 'proposed', '08:00'), // not locked_in -> skip
        thu: makeSession('thu', 'completed', '08:00'), // already completed -> skip
      },
    },
    past90m
  );

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].weekId, '2026-11-16');
  assert.equal(candidates[0].session.dayKey, 'mon');
});

test('getEffectiveLiveStatus hides status after 2 hours or when session is marked Workout Done', () => {
  const baseNow = new Date(2026, 10, 16, 18, 0, 0).getTime();
  const activeMember = {
    liveStatus: 'at_gym' as const,
    liveStatusDayKey: 'mon',
    statusUpdatedAt: baseNow - 30 * 60 * 1000, // 30 mins ago
  };

  assert.equal(getEffectiveLiveStatus(activeMember, undefined, baseNow), 'at_gym');

  // Exactly 2 hours elapsed -> auto-clears to idle
  const expiredMember = {
    ...activeMember,
    statusUpdatedAt: baseNow - LIVE_STATUS_TTL_MS,
  };
  assert.equal(getEffectiveLiveStatus(expiredMember, undefined, baseNow), 'idle');

  // Session marked completed -> auto-clears immediately even if < 2 hours
  const completedWeek: Partial<Record<DayKey, DaySession>> = {
    mon: {
      dayKey: 'mon',
      squadId: 'sq1',
      weekId: '2026-11-16',
      status: 'completed',
      muscles: ['Chest'],
      time: '17:30',
      exercises: [],
      proposedBy: 'u1',
      proposedByName: 'Rok',
      lastActionBy: 'u1',
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: ['u1', 'u2'],
    },
  };
  assert.equal(getEffectiveLiveStatus(activeMember, completedWeek, baseNow), 'idle');
});

test('isLastMinuteBail flags actions within 2 hours of scheduled start time', () => {
  // Wed 2026-11-18 at 17:30 -> 2h window starts at 15:30, ends at 19:30
  const wellBefore = new Date(2026, 10, 18, 15, 29, 59).getTime();
  const insideBefore = new Date(2026, 10, 18, 15, 30, 0).getTime();
  const insideAfter = new Date(2026, 10, 18, 18, 15, 0).getTime();
  const wellAfter = new Date(2026, 10, 18, 19, 30, 1).getTime();

  assert.equal(isLastMinuteBail('2026-11-16', 'wed', '17:30', wellBefore), false);
  assert.equal(isLastMinuteBail('2026-11-16', 'wed', '17:30', insideBefore), true);
  assert.equal(isLastMinuteBail('2026-11-16', 'wed', '17:30', insideAfter), true);
  assert.equal(isLastMinuteBail('2026-11-16', 'wed', '17:30', wellAfter), false);
});

test('getNextDayTarget rolls over within week and from Sunday to next Monday', () => {
  assert.deepEqual(getNextDayTarget('2026-11-16', 'mon'), {
    targetWeekId: '2026-11-16',
    targetDayKey: 'tue',
  });
  assert.deepEqual(getNextDayTarget('2026-11-16', 'sun'), {
    targetWeekId: '2026-11-23',
    targetDayKey: 'mon',
  });
});

test('applyCantMakeItCancel unlocks partner confirmation or clears session, and proposed with empty confirmedBy resets all to pending', () => {
  const lockedSession: DaySession = {
    dayKey: 'thu',
    squadId: 'sq1',
    weekId: '2026-11-16',
    status: 'locked_in',
    muscles: ['Shoulders'],
    time: '18:00',
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u2',
    lastActionByName: 'Alex',
    note: '',
    confirmedBy: ['u1', 'u2'],
  };

  assert.deepEqual(applyCantMakeItCancel(lockedSession, 'u1'), {
    action: 'unlock',
    nextConfirmedBy: ['u2'],
  });

  const soloOrSingleSession: DaySession = {
    ...lockedSession,
    confirmedBy: ['u1'],
  };
  assert.deepEqual(applyCantMakeItCancel(soloOrSingleSession, 'u1'), {
    action: 'clear',
  });

  const pushedSession: DaySession = {
    ...lockedSession,
    dayKey: 'fri',
    status: 'proposed',
    confirmedBy: [],
  };
  assert.equal(getMemberSessionStatus('u1', pushedSession), 'pending');
  assert.equal(getMemberSessionStatus('u2', pushedSession), 'pending');
});

test('canUndoCompletedSession allows Undo Done up to 23:59 on scheduled day and locks after midnight', () => {
  // Week of Mon 2026-11-16 -> mon is Nov 16, 2026
  const sameDayMorning = new Date(2026, 10, 16, 9, 0, 0).getTime();
  const sameDayEnd = new Date(2026, 10, 16, 23, 59, 59, 999).getTime();
  const nextDayMidnight = new Date(2026, 10, 17, 0, 0, 0, 0).getTime();

  assert.equal(canUndoCompletedSession('2026-11-16', 'mon', sameDayMorning), true);
  assert.equal(canUndoCompletedSession('2026-11-16', 'mon', sameDayEnd), true);
  assert.equal(canUndoCompletedSession('2026-11-16', 'mon', nextDayMidnight), false);
});

test('computeMissingMuscleAlert avoids suggesting an intentional Rest Day when another open slot exists', () => {
  const makeSession = (dayKey: DayKey, muscles: string[]): DaySession => ({
    dayKey,
    squadId: 'sq1',
    weekId: '2026-11-16',
    status: 'completed',
    muscles,
    time: '17:30',
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy: ['u1', 'u2'],
  });

  const daysWithRest: Partial<Record<DayKey, DaySession>> = {
    mon: makeSession('mon', ['Chest', 'Triceps']),
    tue: makeSession('tue', ['Chest', 'Back']),
    wed: {
      dayKey: 'wed',
      squadId: 'sq1',
      weekId: '2026-11-16',
      status: 'unscheduled',
      isRestDay: true,
      muscles: [],
      time: '17:30',
      exercises: [],
      proposedBy: 'u1',
      proposedByName: 'Rok',
      lastActionBy: 'u1',
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: [],
    },
  };

  const summary = computeMuscleTracker(daysWithRest);
  const alert = computeMissingMuscleAlert(summary, daysWithRest, '2026-11-16', '2026-11-16', 'tue');
  assert.ok(alert);
  assert.equal(alert.suggestedDayKey, 'thu');
});

test('getRolling30DayWeekIds and computeThirtyDayMemberChart aggregate 4 weekly buckets and streaks over 30 days', async () => {
  const { getRolling30DayWeekIds, computeThirtyDayMemberChart } = await import('./scheduleLogic.ts');
  const refDate = new Date(2026, 10, 17, 10, 0, 0); // Tue Nov 17, 2026
  const weekIds = getRolling30DayWeekIds(refDate);
  assert.ok(weekIds.includes('2026-10-19'));
  assert.ok(weekIds.includes('2026-11-16'));

  const makeCompleted = (
    weekId: string,
    dayKey: DayKey,
    confirmedBy: string[],
    opts?: { isSolo?: boolean; lastActionBy?: string }
  ): DaySession => ({
    dayKey,
    squadId: 'sq1',
    weekId,
    status: 'completed',
    muscles: ['Chest'],
    time: '17:30',
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: opts?.lastActionBy ?? 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy,
    isSolo: opts?.isSolo,
  });

  const daysByWeek: Record<string, Partial<Record<DayKey, DaySession>>> = {
    '2026-10-19': {
      mon: makeCompleted('2026-10-19', 'mon', ['u1', 'u2']),
      wed: makeCompleted('2026-10-19', 'wed', ['u1'], { isSolo: true }),
    },
    '2026-10-26': {
      wed: makeCompleted('2026-10-26', 'wed', ['u1', 'u2']),
    },
    '2026-11-02': {
      thu: makeCompleted('2026-11-02', 'thu', ['u1', 'u2']),
    },
    '2026-11-09': {
      fri: makeCompleted('2026-11-09', 'fri', ['u1', 'u2']),
    },
    '2026-11-16': {
      mon: makeCompleted('2026-11-16', 'mon', ['u1']),
      thu: {
        ...makeCompleted('2026-11-16', 'thu', ['u1', 'u2']),
        status: 'locked_in',
      },
    },
  };

  const chart = computeThirtyDayMemberChart(
    daysByWeek,
    [
      { uid: 'u1', displayName: 'Rok' },
      { uid: 'u2', displayName: 'Alex' },
    ],
    refDate
  );

  assert.equal(chart.buckets.length, 4);
  assert.equal(chart.totalSquadCompleted30d, 6);
  assert.equal(chart.buckets[0].m_0, 2);
  assert.equal(chart.buckets[0].m_1, 1);
  assert.equal(chart.buckets[3].m_0, 2);
  assert.equal(chart.buckets[3].m_1, 1);

  assert.equal(chart.series[0].totalCompleted30d, 6);
  assert.equal(chart.series[1].totalCompleted30d, 4);
  assert.equal(chart.series[0].activeWeeklyStreak, 5);
  assert.equal(chart.series[1].activeWeeklyStreak, 4);
});

test('canModifyRestDay allows Undo/Log until 23:59 on the scheduled day and locks past midnight', () => {
  // Week of Mon 2026-11-16 -> mon is Nov 16, 2026
  const sameDayNight = new Date(2026, 10, 16, 23, 59, 59, 999).getTime();
  const nextDayMidnight = new Date(2026, 10, 17, 0, 0, 0, 0).getTime();
  const futureDay = new Date(2026, 10, 16, 12, 0, 0).getTime();

  assert.equal(canModifyRestDay('2026-11-16', 'mon', sameDayNight), true);
  assert.equal(canModifyRestDay('2026-11-16', 'mon', nextDayMidnight), false);
  assert.equal(canModifyRestDay('2026-11-16', 'wed', futureDay), true);
});

test('canShowLiveCheckInButtons shows live status buttons starting 60 minutes before scheduled start time', () => {
  // Week of Mon 2026-11-16 -> Wed Nov 18 at 17:30 -> 60m before is 16:30
  const sixtyOneMinBefore = new Date(2026, 10, 18, 16, 29, 59).getTime();
  const exactlySixtyMinBefore = new Date(2026, 10, 18, 16, 30, 0).getTime();
  const fifteenMinBefore = new Date(2026, 10, 18, 17, 15, 0).getTime();
  const afterStart = new Date(2026, 10, 18, 18, 0, 0).getTime();

  assert.equal(canShowLiveCheckInButtons('2026-11-16', 'wed', '17:30', sixtyOneMinBefore), false);
  assert.equal(canShowLiveCheckInButtons('2026-11-16', 'wed', '17:30', exactlySixtyMinBefore), true);
  assert.equal(canShowLiveCheckInButtons('2026-11-16', 'wed', '17:30', fifteenMinBefore), true);
  assert.equal(canShowLiveCheckInButtons('2026-11-16', 'wed', '17:30', afterStart), true);
});

test('buildMonthlyGymCalendarData isolates completed, rest, and locked_in days strictly per user', () => {
  const daysByWeek: Record<string, Partial<Record<DayKey, DaySession>>> = {
    '2026-11-16': {
      mon: {
        dayKey: 'mon',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'completed',
        muscles: ['Chest', 'Triceps'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1', 'u2'],
      },
      tue: {
        dayKey: 'tue',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'completed',
        muscles: ['Back'],
        time: '18:00',
        exercises: [],
        proposedBy: 'u2',
        proposedByName: 'Alex',
        lastActionBy: 'u2',
        lastActionByName: 'Alex',
        note: '',
        confirmedBy: ['u2'],
        isSolo: true,
      },
      wed: {
        dayKey: 'wed',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'completed',
        muscles: ['Legs', 'Calves'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1', 'u2'],
      },
      thu: {
        dayKey: 'thu',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'locked_in',
        muscles: ['Shoulders', 'Abs'],
        time: '18:15',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1', 'u2'],
      },
      fri: {
        dayKey: 'fri',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'unscheduled',
        isRestDay: true,
        muscles: [],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: [],
      },
      sat: {
        dayKey: 'sat',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'unscheduled',
        isRestDay: true,
        muscles: [],
        time: '17:30',
        exercises: [],
        proposedBy: 'u2',
        proposedByName: 'Alex',
        lastActionBy: 'u2',
        lastActionByName: 'Alex',
        note: '',
        confirmedBy: [],
      },
    },
  };

  const now = new Date(2026, 10, 18, 13, 0, 0);
  const u1Cal = buildMonthlyGymCalendarData(daysByWeek, 'u1', 2026, 10, now);

  assert.equal(u1Cal.monthLabel, 'November 2026');
  assert.equal(u1Cal.leadingEmptyCells, 6);
  assert.equal(u1Cal.cells.length, 30);
  assert.equal(u1Cal.monthlyGymDaysCount, 2);
  assert.equal(u1Cal.activeWeeklyStreak, 1);

  const byDate = Object.fromEntries(u1Cal.cells.map((c) => [c.dateStr, c]));
  assert.equal(byDate['2026-11-16'].status, 'completed');
  assert.equal(byDate['2026-11-17'].status, 'open');
  assert.equal(byDate['2026-11-18'].status, 'completed');
  assert.equal(byDate['2026-11-18'].isToday, true);
  assert.equal(byDate['2026-11-19'].status, 'planned');
  assert.equal(byDate['2026-11-20'].status, 'rest');
  assert.equal(byDate['2026-11-21'].status, 'open');

  assert.equal(formatCalendarCellDateLabel('2026-11-18'), 'Nov 18');

  const u2Cal = buildMonthlyGymCalendarData(daysByWeek, 'u2', 2026, 10, now);
  assert.equal(u2Cal.monthlyGymDaysCount, 3);
  const u2ByDate = Object.fromEntries(u2Cal.cells.map((c) => [c.dateStr, c]));
  assert.equal(u2ByDate['2026-11-17'].status, 'completed');
  assert.equal(u2ByDate['2026-11-20'].status, 'open');
  assert.equal(u2ByDate['2026-11-21'].status, 'rest');
});

test('getWeekIdsForYear and resolveJoinDateStr handle full-year boundaries and Timestamp formats', () => {
  const weeks2026 = getWeekIdsForYear(2026);
  assert.equal(weeks2026[0], '2025-12-29'); // Mon of week containing Jan 1 2026 (Thu)
  assert.equal(weeks2026[weeks2026.length - 1], '2026-12-28'); // Mon of week containing Dec 31 2026
  assert.equal(weeks2026.length, 53);

  assert.equal(
    resolveJoinDateStr({ toDate: () => new Date(2026, 9, 12, 18, 30, 0) }),
    '2026-10-12'
  );
  assert.equal(resolveJoinDateStr(new Date(2026, 10, 5, 9, 15, 0).getTime()), '2026-11-05');
  assert.equal(resolveJoinDateStr(undefined, '2026-08-19T14:22:00.000Z')?.startsWith('2026-08-1'), true);
});

test('buildYearlyWorkoutHeatmapData isolates trained, rest, missed, planned, and pre-join days per user', () => {
  const daysByWeek: Record<string, Partial<Record<DayKey, DaySession>>> = {
    '2026-11-09': {
      // Nov 9 Mon - completed by u1 & u2
      mon: {
        dayKey: 'mon',
        squadId: 'sq1',
        weekId: '2026-11-09',
        status: 'completed',
        muscles: ['Chest'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1', 'u2'],
      },
      // Nov 11 Wed - scheduled but never completed by u1 (should become missed after joinDate)
      wed: {
        dayKey: 'wed',
        squadId: 'sq1',
        weekId: '2026-11-09',
        status: 'proposed',
        muscles: ['Back'],
        time: '18:00',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1'],
      },
      // Nov 15 Sun - marked rest by u1
      sun: {
        dayKey: 'sun',
        squadId: 'sq1',
        weekId: '2026-11-09',
        status: 'unscheduled',
        isRestDay: true,
        muscles: [],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: [],
      },
    },
    '2026-11-16': {
      // Nov 16 Mon - completed solo by u2 only
      mon: {
        dayKey: 'mon',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'completed',
        isSolo: true,
        muscles: ['Legs'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u2',
        proposedByName: 'Alex',
        lastActionBy: 'u2',
        lastActionByName: 'Alex',
        note: '',
        confirmedBy: ['u2'],
      },
      // Nov 18 Wed (TODAY) - locked_in for both u1 & u2
      wed: {
        dayKey: 'wed',
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'locked_in',
        muscles: ['Legs', 'Calves'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u2',
        lastActionByName: 'Alex',
        note: '',
        confirmedBy: ['u1', 'u2'],
      },
    },
    // Pre-join uncompleted session on Nov 4 (joinDate = 2026-11-08) must stay muted ('none')
    '2026-11-02': {
      wed: {
        dayKey: 'wed',
        squadId: 'sq1',
        weekId: '2026-11-02',
        status: 'proposed',
        muscles: ['Shoulders'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1'],
      },
    },
  };

  const activities: ActivityItem[] = [
    {
      id: 'act_bail_u1',
      squadId: 'sq1',
      actorId: 'u1',
      actorName: 'Rok',
      type: 'bailed',
      message: "Rok bailed on Tuesday's workout!",
      dayKey: 'tue',
      readBy: ['u1'],
      createdAtMs: new Date(2026, 10, 10, 16, 15, 0).getTime(), // Tue Nov 10
    },
    {
      id: 'act_cancel_push_u2',
      squadId: 'sq1',
      actorId: 'u2',
      actorName: 'Alex',
      type: 'proposed',
      message: "Alex pushed Friday's workout to Saturday at 17:30",
      dayKey: 'sat',
      readBy: ['u2'],
      createdAtMs: new Date(2026, 10, 12, 12, 0, 0).getTime(), // Thu Nov 12 -> Fri Nov 13 is source day
    },
  ];

  const now = new Date(2026, 10, 18, 12, 0, 0); // Wed Nov 18, 2026
  const u1Map = buildYearlyWorkoutHeatmapData(daysByWeek, activities, 'u1', 2026, '2026-11-08', now);

  assert.equal(u1Map.year, 2026);
  assert.equal(u1Map.totalCompletedWorkouts, 1);
  assert.equal(u1Map.monthMarkers.length, 12);
  assert.equal(u1Map.monthMarkers[0].label, 'Jan');
  assert.equal(u1Map.monthMarkers[11].label, 'Dec');

  const u1Cells = Object.fromEntries(
    u1Map.weekColumns.flatMap((col) => col.cells).filter((c) => c.inYear).map((c) => [c.dateStr, c])
  );
  assert.equal(u1Cells['2026-11-04'].status, 'none'); // before joinDateStr
  assert.equal(u1Cells['2026-11-04'].isBeforeJoin, true);
  assert.equal(u1Cells['2026-11-09'].status, 'trained');
  assert.equal(u1Cells['2026-11-10'].status, 'missed'); // bailed on Tuesday
  assert.equal(u1Cells['2026-11-11'].status, 'missed'); // uncompleted past scheduled after joinDate
  assert.equal(u1Cells['2026-11-13'].status, 'missed'); // past unlogged post-join day -> Missed
  assert.equal(u1Cells['2026-11-15'].status, 'missed'); // past Rest Day -> Missed in 2-color heatmap
  assert.equal(u1Cells['2026-11-16'].status, 'missed'); // u2 solo completion -> u1 did not train -> Missed
  assert.equal(u1Cells['2026-11-18'].status, 'none'); // TODAY remains empty until workout completed
  assert.equal(u1Cells['2026-11-18'].isToday, true);
  assert.equal(u1Cells['2026-11-19'].status, 'none'); // future stays empty

  const u2Map = buildYearlyWorkoutHeatmapData(daysByWeek, activities, 'u2', 2026, '2026-11-08', now);
  assert.equal(u2Map.totalCompletedWorkouts, 2);
  const u2Cells = Object.fromEntries(
    u2Map.weekColumns.flatMap((col) => col.cells).filter((c) => c.inYear).map((c) => [c.dateStr, c])
  );
  assert.equal(u2Cells['2026-11-10'].status, 'missed'); // post-join uncompleted past day -> Missed
  assert.equal(u2Cells['2026-11-10'].missedReason, 'No workout logged'); // u1 bail does NOT mark u2 as Bailed
  assert.equal(u2Cells['2026-11-13'].status, 'missed'); // u2's pushed Friday source day
  assert.equal(u2Cells['2026-11-13'].missedReason, 'Cancelled');
  assert.equal(u2Cells['2026-11-16'].status, 'trained');
});

test('getMemberSessionStatus & getVisibleMembersForSession prevent retroactive attendance and pre-join pills for newly joined members', async () => {
  const { getVisibleMembersForSession } = await import('./scheduleLogic.ts');

  const members = [
    {
      uid: 'u1',
      displayName: 'Rok',
      photoURL: '',
      role: 'owner' as const,
      liveStatus: 'idle' as const,
      liveStatusDayKey: '',
      joinedAt: new Date(2026, 10, 1, 9, 0, 0).getTime(), // Joined Nov 1
    },
    {
      uid: 'u2',
      displayName: 'Alex',
      photoURL: '',
      role: 'member' as const,
      liveStatus: 'idle' as const,
      liveStatusDayKey: '',
      joinedAt: new Date(2026, 10, 1, 9, 0, 0).getTime(), // Joined Nov 1
    },
    {
      uid: 'u3',
      displayName: 'Sam',
      photoURL: '',
      role: 'member' as const,
      liveStatus: 'idle' as const,
      liveStatusDayKey: '',
      joinedAt: new Date(2026, 10, 20, 12, 0, 0).getTime(), // Joined Fri Nov 20
    },
  ];

  const completedMonBeforeSam: DaySession = {
    dayKey: 'mon', // Mon Nov 16
    squadId: 'sq1',
    weekId: '2026-11-16',
    status: 'completed',
    muscles: ['Chest'],
    time: '17:30',
    exercises: [],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: '',
    confirmedBy: ['u1'], // Only u1 confirmed; u2 did NOT attend and u3 hadn't joined
    isSolo: false,
  };

  // Even when status === 'completed', non-confirmed members must NOT be reported as 'confirmed'
  assert.equal(getMemberSessionStatus('u1', completedMonBeforeSam), 'confirmed');
  assert.equal(getMemberSessionStatus('u2', completedMonBeforeSam), 'pending');
  assert.equal(getMemberSessionStatus('u3', completedMonBeforeSam), 'pending');

  const joinMap = {
    u1: resolveJoinDateStr(members[0].joinedAt),
    u2: resolveJoinDateStr(members[1].joinedAt),
    u3: resolveJoinDateStr(members[2].joinedAt),
  };

  // On completed Monday Nov 16, only u1 (in confirmedBy AND joined <= Nov 16) is visible
  const visibleMon = getVisibleMembersForSession(members, completedMonBeforeSam, '2026-11-16', joinMap);
  assert.deepEqual(
    visibleMon.map((m) => m.uid),
    ['u1']
  );

  // On proposed Wednesday Nov 18 (pre-join for u3), u3 is still hidden while u1 and u2 are shown
  const proposedWedBeforeSam: DaySession = {
    ...completedMonBeforeSam,
    dayKey: 'wed',
    status: 'proposed',
    confirmedBy: ['u1'],
  };
  const visibleWed = getVisibleMembersForSession(members, proposedWedBeforeSam, '2026-11-16', joinMap);
  assert.deepEqual(
    visibleWed.map((m) => m.uid),
    ['u1', 'u2']
  );

  // On proposed Saturday Nov 21 (post-join for u3), u3 is visible as pending
  const proposedSatAfterSam: DaySession = {
    ...completedMonBeforeSam,
    dayKey: 'sat',
    status: 'proposed',
    confirmedBy: ['u1'],
  };
  const visibleSat = getVisibleMembersForSession(members, proposedSatAfterSam, '2026-11-16', joinMap);
  assert.deepEqual(
    visibleSat.map((m) => m.uid),
    ['u1', 'u2', 'u3']
  );
});

test('computeMemberMonthlyConsistency and buildYearlyWorkoutHeatmapData ignore pre-join completed, rest, and missed days', () => {
  const daysByWeek: Record<string, Partial<Record<DayKey, DaySession>>> = {
    '2026-11-09': {
      mon: {
        dayKey: 'mon', // Nov 9 (pre-join for u3)
        squadId: 'sq1',
        weekId: '2026-11-09',
        status: 'completed',
        muscles: ['Chest'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u3', // Even if lastActionBy somehow matched u3, confirmedBy must decide AND pre-join is excluded
        lastActionByName: 'Sam',
        note: '',
        confirmedBy: ['u1', 'u3'],
      },
      tue: {
        dayKey: 'tue', // Nov 10 (pre-join rest day)
        squadId: 'sq1',
        weekId: '2026-11-09',
        status: 'unscheduled',
        isRestDay: true,
        muscles: [],
        time: '17:30',
        exercises: [],
        proposedBy: 'u3',
        proposedByName: 'Sam',
        lastActionBy: 'u3',
        lastActionByName: 'Sam',
        note: '',
        confirmedBy: [],
      },
    },
    '2026-11-16': {
      mon: {
        dayKey: 'mon', // Nov 16 (pre-join for u3 joined Nov 20)
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'completed',
        muscles: ['Back'],
        time: '17:30',
        exercises: [],
        proposedBy: 'u1',
        proposedByName: 'Rok',
        lastActionBy: 'u1',
        lastActionByName: 'Rok',
        note: '',
        confirmedBy: ['u1'],
      },
      sat: {
        dayKey: 'sat', // Nov 21 (post-join for u3)
        squadId: 'sq1',
        weekId: '2026-11-16',
        status: 'completed',
        muscles: ['Legs'],
        time: '10:00',
        exercises: [],
        proposedBy: 'u3',
        proposedByName: 'Sam',
        lastActionBy: 'u3',
        lastActionByName: 'Sam',
        note: '',
        confirmedBy: ['u1', 'u3'],
      },
    },
  };

  const joinMap = { u1: '2026-11-01', u3: '2026-11-20' };
  const refNow = new Date(2026, 10, 22, 12, 0, 0);
  const consistency = computeMemberMonthlyConsistency(daysByWeek, ['u1', 'u3'], refNow, joinMap);
  assert.equal(consistency.u1.monthlyCompletedCount, 3);
  assert.equal(consistency.u1.activeWeeklyStreak, 2);
  assert.equal(consistency.u3.monthlyCompletedCount, 1);
  assert.equal(consistency.u3.activeWeeklyStreak, 1);

  const heatmap = buildYearlyWorkoutHeatmapData(daysByWeek, [], 'u3', 2026, '2026-11-20', refNow);
  assert.equal(heatmap.totalCompletedWorkouts, 1);
  const cells = Object.fromEntries(
    heatmap.weekColumns.flatMap((c) => c.cells).filter((c) => c.inYear).map((c) => [c.dateStr, c])
  );
  assert.equal(cells['2026-11-09'].status, 'none');
  assert.equal(cells['2026-11-10'].status, 'none');
  assert.equal(cells['2026-11-16'].status, 'none');
  assert.equal(cells['2026-11-20'].status, 'missed'); // post-join yesterday unlogged -> missed
  assert.equal(cells['2026-11-21'].status, 'trained');
  assert.equal(cells['2026-11-22'].status, 'none'); // today
  assert.equal(cells['2026-11-22'].isToday, true);
});

test('dedupeConsecutiveActivities collapses identical logs by the same user within 60s and groupActivitiesByDateSection formats Today, Yesterday, and older dates', async () => {
  const {
    dedupeConsecutiveActivities,
    formatActivitySectionHeader,
    groupActivitiesByDateSection,
  } = await import('./scheduleLogic.ts');

  const refNow = new Date(2026, 10, 22, 14, 0, 0); // Nov 22, 2026
  const todayMs = new Date(2026, 10, 22, 13, 30, 0).getTime();
  const yesterdayMs = new Date(2026, 10, 21, 18, 0, 0).getTime();
  const earlierSameYearMs = new Date(2026, 10, 18, 17, 0, 0).getTime();
  const priorYearMs = new Date(2025, 11, 28, 17, 0, 0).getTime();

  assert.equal(formatActivitySectionHeader(todayMs, refNow), 'Today');
  assert.equal(formatActivitySectionHeader(yesterdayMs, refNow), 'Yesterday');
  assert.equal(formatActivitySectionHeader(earlierSameYearMs, refNow), 'Nov 18');
  assert.equal(formatActivitySectionHeader(priorYearMs, refNow), 'Dec 28, 2025');

  const feed: ActivityItem[] = [
    {
      id: 'a1',
      squadId: 'sq1',
      actorId: 'u1',
      actorName: 'Rok',
      type: 'proposed',
      message: "Rok stepped out of Friday's workout",
      dayKey: 'fri',
      readBy: ['u1'],
      createdAtMs: todayMs,
    },
    {
      id: 'a2',
      squadId: 'sq1',
      actorId: 'u1',
      actorName: 'Rok',
      type: 'proposed',
      message: "Rok stepped out of Friday's workout",
      dayKey: 'fri',
      readBy: ['u1'],
      createdAtMs: todayMs - 25_000, // 25s earlier -> duplicate!
    },
    {
      id: 'a3',
      squadId: 'sq1',
      actorId: 'u1',
      actorName: 'Rok',
      type: 'proposed',
      message: "Rok stepped out of Friday's workout",
      dayKey: 'fri',
      readBy: ['u1'],
      createdAtMs: todayMs - 150_000, // > 60s earlier -> kept
    },
    {
      id: 'a4',
      squadId: 'sq1',
      actorId: 'u2',
      actorName: 'Alex',
      type: 'proposed',
      message: "Rok stepped out of Friday's workout",
      dayKey: 'fri',
      readBy: ['u2'],
      createdAtMs: todayMs - 155_000, // different user -> kept
    },
    {
      id: 'a5',
      squadId: 'sq1',
      actorId: 'u2',
      actorName: 'Alex',
      type: 'completed',
      message: 'Alex marked Saturday workout complete (Legs)',
      dayKey: 'sat',
      readBy: ['u1', 'u2'],
      createdAtMs: yesterdayMs,
    },
    {
      id: 'a6',
      squadId: 'sq1',
      actorId: 'u1',
      actorName: 'Rok',
      type: 'locked_in',
      message: 'Rok locked in Wednesday at 17:30',
      dayKey: 'wed',
      readBy: ['u1', 'u2'],
      createdAtMs: earlierSameYearMs,
    },
  ];

  const deduped = dedupeConsecutiveActivities(feed);
  assert.deepEqual(
    deduped.map((i) => i.id),
    ['a1', 'a3', 'a4', 'a5', 'a6']
  );

  const sections = groupActivitiesByDateSection(feed, [], refNow);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].label, 'Today');
  assert.deepEqual(
    sections[0].items.map((i) => i.id),
    ['a1', 'a3', 'a4']
  );
  assert.equal(sections[1].label, 'Yesterday');
  assert.deepEqual(
    sections[1].items.map((i) => i.id),
    ['a5']
  );
  assert.equal(sections[2].label, 'Nov 18');
  assert.deepEqual(
    sections[2].items.map((i) => i.id),
    ['a6']
  );
});
