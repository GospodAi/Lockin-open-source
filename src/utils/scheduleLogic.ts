import type {
  ActivityItem,
  DayKey,
  DaySession,
  ExerciseItem,
  LivePingType,
  MuscleTrackerEntry,
  MuscleTrackerSummary,
  SquadMember,
} from '../types/workout';

export const DEFAULT_MUSCLES = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Legs',
  'Abs',
] as const;

export const SUGGESTED_EXERCISES_BY_MUSCLE: Record<string, string[]> = {
  Chest: ['Bench Press', 'Incline DB Press', 'Cable Flyes', 'Weighted Dips'],
  Back: ['Lat Pulldown', 'Barbell Row', 'Cable Row', 'Weighted Pull-Ups'],
  Shoulders: ['DB Overhead Press', 'Lateral Raises', 'Rear Delt Flyes', 'Face Pulls'],
  Biceps: ['Incline DB Curls', 'EZ-Bar Curl', 'Hammer Curls'],
  Triceps: ['Rope Pushdowns', 'Overhead Extension', 'Skullcrushers'],
  Legs: ['Hack Squat', 'Romanian Deadlift', 'Leg Extension', 'Seated Leg Curl'],
  Abs: ['Hanging Leg Raises', 'Cable Crunches', 'Ab Wheel Rollout'],
  Calves: ['Standing Calf Raise', 'Seated Calf Raise'],
};

export function getSuggestedExercisesForMuscles(
  muscles: string[],
  existingExercises: { name: string }[] = [],
  limit: number = 8
): string[] {
  const out: string[] = [];
  for (const muscle of muscles) {
    const key = Object.keys(SUGGESTED_EXERCISES_BY_MUSCLE).find(
      (k) => k.toLowerCase() === muscle.toLowerCase()
    );
    const list = key ? SUGGESTED_EXERCISES_BY_MUSCLE[key] : [];
    for (const item of list) {
      if (
        !out.some((o) => o.toLowerCase() === item.toLowerCase()) &&
        !existingExercises.some((e) => e.name.toLowerCase() === item.toLowerCase())
      ) {
        out.push(item);
      }
    }
  }
  return out.slice(0, limit);
}

export const DAY_ORDER: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const DAY_FULL_NAMES: Record<DayKey, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

export const DAY_SHORT_NAMES: Record<DayKey, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function getMondayOfWeek(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return formatIsoDate(d);
}

export function formatIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getPreviousWeekId(weekId: string): string {
  const d = parseIsoDate(weekId);
  d.setDate(d.getDate() - 7);
  return formatIsoDate(d);
}

export function getNextWeekId(weekId: string): string {
  const d = parseIsoDate(weekId);
  d.setDate(d.getDate() + 7);
  return formatIsoDate(d);
}

export function getTodayDayKey(date: Date = new Date()): DayKey {
  const day = date.getDay(); // 0 = Sun .. 6 = Sat
  const map: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[day];
}

export function getDateForDayInWeek(weekId: string, dayKey: DayKey): Date {
  const monday = parseIsoDate(weekId);
  const offset = DAY_ORDER.indexOf(dayKey);
  const result = new Date(monday);
  result.setDate(monday.getDate() + Math.max(0, offset));
  return result;
}

export function formatDayDateLabel(weekId: string, dayKey: DayKey): string {
  const d = getDateForDayInWeek(weekId, dayKey);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatWeekRangeLabel(weekId: string): string {
  const mon = parseIsoDate(weekId);
  const sun = getDateForDayInWeek(weekId, 'sun');
  const monStr = mon.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const sunStr = sun.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${monStr} – ${sunStr}`;
}

export function getOrderedDaysForDisplay(
  _viewingWeekId: string,
  _currentWeekId: string,
  _todayKey: DayKey
): DayKey[] {
  // Always keep strict chronological Monday-to-Sunday order
  return [...DAY_ORDER];
}

export function isDayInPast(
  weekId: string,
  dayKey: DayKey,
  currentWeekId: string,
  todayKey: DayKey
): boolean {
  if (weekId < currentWeekId) return true;
  if (weekId > currentWeekId) return false;
  return DAY_ORDER.indexOf(dayKey) < DAY_ORDER.indexOf(todayKey);
}

export const AUTO_COMPLETE_GRACE_MS = 90 * 60 * 1000;

export function parseTimeHm(timeStr: string): [number, number] {
  const match = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  if (!match) return [17, 30];
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return [hours, minutes];
}

export function getSessionStartTimestampMs(
  weekId: string,
  dayKey: DayKey,
  timeStr: string
): number {
  const date = getDateForDayInWeek(weekId, dayKey);
  const [hours, minutes] = parseTimeHm(timeStr);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes,
    0,
    0
  ).getTime();
}

export function hasSessionStarted(
  weekId: string,
  dayKey: DayKey,
  timeStr: string,
  nowMs: number = Date.now()
): boolean {
  return nowMs >= getSessionStartTimestampMs(weekId, dayKey, timeStr);
}

export function getSessionEndOfDayTimestampMs(weekId: string, dayKey: DayKey): number {
  const date = getDateForDayInWeek(weekId, dayKey);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999
  ).getTime();
}

export const LIVE_CHECKIN_WINDOW_BEFORE_START_MS = 60 * 60 * 1000;

export function canShowLiveCheckInButtons(
  weekId: string,
  dayKey: DayKey,
  timeStr: string,
  nowMs: number = Date.now()
): boolean {
  const startMs = getSessionStartTimestampMs(weekId, dayKey, timeStr);
  return nowMs >= startMs - LIVE_CHECKIN_WINDOW_BEFORE_START_MS;
}

export function canUndoCompletedSession(
  weekId: string,
  dayKey: DayKey,
  nowMs: number = Date.now()
): boolean {
  return nowMs <= getSessionEndOfDayTimestampMs(weekId, dayKey);
}

export function canModifyRestDay(
  weekId: string,
  dayKey: DayKey,
  nowMs: number = Date.now()
): boolean {
  return nowMs <= getSessionEndOfDayTimestampMs(weekId, dayKey);
}

export function formatSessionStartsBadge(dayKey: DayKey, timeStr: string): string {
  const cleanTime = (timeStr || '').trim() || '17:30';
  return `Starts ${DAY_SHORT_NAMES[dayKey]} at ${cleanTime}`;
}

export function isSessionPastAutoCompleteThreshold(
  weekId: string,
  dayKey: DayKey,
  timeStr: string,
  nowMs: number = Date.now()
): boolean {
  const startMs = getSessionStartTimestampMs(weekId, dayKey, timeStr);
  return nowMs - startMs > AUTO_COMPLETE_GRACE_MS;
}

export interface AutoCompleteCandidate {
  weekId: string;
  session: DaySession;
}

export function findSessionsToAutoComplete(
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>> | undefined>,
  nowMs: number = Date.now()
): AutoCompleteCandidate[] {
  const candidates: AutoCompleteCandidate[] = [];
  for (const [weekId, weekDays] of Object.entries(daysByWeek)) {
    if (!weekDays) continue;
    for (const dayKey of DAY_ORDER) {
      const session = weekDays[dayKey];
      if (!session || session.status !== 'locked_in' || session.muscles.length === 0) {
        continue;
      }
      const effectiveWeekId = session.weekId || weekId;
      if (isSessionPastAutoCompleteThreshold(effectiveWeekId, dayKey, session.time, nowMs)) {
        candidates.push({ weekId: effectiveWeekId, session });
      }
    }
  }
  return candidates;
}

export function generateTimeSlots(): string[] {
  const slots: string[] = [];
  for (let hour = 5; hour <= 22; hour++) {
    for (let min = 0; min < 60; min += 15) {
      slots.push(`${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
    }
  }
  slots.push('23:00');
  return slots;
}

export function createEmptyDaySession(
  dayKey: DayKey,
  squadId: string,
  weekId: string
): DaySession {
  return {
    dayKey,
    squadId,
    weekId,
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
    isRestDay: false,
  };
}

export function computeMuscleTracker(
  daysMap: Partial<Record<DayKey, DaySession>>,
  customMuscles: string[] = [],
  completedOverride: string[] = []
): MuscleTrackerSummary {
  const allMuscleNames: string[] = [...DEFAULT_MUSCLES];
  for (const cm of customMuscles) {
    const clean = cm.trim();
    if (clean && !allMuscleNames.some((m) => m.toLowerCase() === clean.toLowerCase())) {
      allMuscleNames.push(clean);
    }
  }

  // Also include any muscles referenced in sessions even if custom list wasn't synced yet
  for (const key of DAY_ORDER) {
    const session = daysMap[key];
    if (!session || session.status === 'unscheduled') continue;
    for (const m of session.muscles) {
      if (m && !allMuscleNames.some((existing) => existing.toLowerCase() === m.toLowerCase())) {
        allMuscleNames.push(m);
      }
    }
  }

  const overrideSet = new Set(completedOverride.map((m) => m.toLowerCase()));

  const entries: MuscleTrackerEntry[] = allMuscleNames.map((name) => {
    const isCustom = !DEFAULT_MUSCLES.some((dm) => dm.toLowerCase() === name.toLowerCase());
    let scheduledCount = 0;
    let completedSessionCount = 0;

    for (const key of DAY_ORDER) {
      const session = daysMap[key];
      if (!session || session.status === 'unscheduled') continue;
      if (session.muscles.some((m) => m.toLowerCase() === name.toLowerCase())) {
        scheduledCount += 1;
        if (session.status === 'completed') {
          completedSessionCount += 1;
        }
      }
    }

    let state: MuscleTrackerEntry['state'] = 'neutral';
    if (overrideSet.has(name.toLowerCase())) {
      state = 'completed';
    } else if (scheduledCount > 0) {
      state = completedSessionCount === scheduledCount ? 'completed' : 'pending';
    }

    return {
      name,
      isCustom,
      count: scheduledCount,
      state,
    };
  });

  const activeEntries = entries.filter((e) => e.state !== 'neutral');
  const hitCount = entries.filter((e) => e.state === 'completed').length;
  const targetCount = activeEntries.length > 0 ? activeEntries.length : 6;

  return {
    entries,
    hitCount,
    targetCount,
  };
}

export function cloneWeekForRepeatLastWeek(
  prevDays: Partial<Record<DayKey, DaySession>>,
  targetWeekId: string,
  squadId: string,
  actorId: string,
  actorName: string
): DaySession[] {
  const cloned: DaySession[] = [];
  for (const dayKey of DAY_ORDER) {
    const prev = prevDays[dayKey];
    if (!prev || prev.status === 'unscheduled' || prev.muscles.length === 0) {
      continue;
    }
    const resetExercises: ExerciseItem[] = prev.exercises.map((ex, idx) => ({
      id: `${dayKey}_ex_${idx}_${Date.now()}`,
      name: sanitizeText(ex.name, 80),
      done: false,
    }));

    cloned.push({
      dayKey,
      squadId,
      weekId: targetWeekId,
      status: 'proposed',
      muscles: prev.muscles.slice(0, 15),
      time: prev.time || '17:30',
      exercises: resetExercises.slice(0, 25),
      proposedBy: actorId,
      proposedByName: sanitizeText(actorName, 60),
      lastActionBy: actorId,
      lastActionByName: sanitizeText(actorName, 60),
      note: '',
      confirmedBy: [actorId],
      isRestDay: false,
    });
  }
  return cloned;
}

export function generateInviteCode(randomFn: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(randomFn() * alphabet.length)];
  }
  return code;
}

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getStatusLabel(status: DaySession['status']): string {
  switch (status) {
    case 'unscheduled':
      return 'Rest / Open';
    case 'proposed':
      return 'Proposed';
    case 'counter_proposed':
      return 'Counter-Proposed';
    case 'locked_in':
      return 'Locked In';
    case 'completed':
      return 'Completed';
  }
}

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatActivityTimestamp(
  timestampMs: number,
  nowMs: number = Date.now()
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const tsDate = new Date(timestampMs);
  const nowDate = new Date(nowMs);
  const sameDay =
    tsDate.getFullYear() === nowDate.getFullYear() &&
    tsDate.getMonth() === nowDate.getMonth() &&
    tsDate.getDate() === nowDate.getDate();

  if (sameDay || diffMin < 24 * 60) {
    const hh = String(tsDate.getHours()).padStart(2, '0');
    const mm = String(tsDate.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  return tsDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function resolveActivityMessage(
  item: ActivityItem,
  members: SquadMember[] = []
): string {
  const actor = members.find((m) => m.uid === item.actorId);
  if (
    actor &&
    item.actorName &&
    actor.displayName !== item.actorName &&
    item.message.startsWith(item.actorName)
  ) {
    return `${actor.displayName}${item.message.slice(item.actorName.length)}`;
  }
  return item.message;
}

export function dedupeConsecutiveActivities<T extends ActivityItem>(
  activities: T[],
  members: SquadMember[] = [],
  windowMs: number = 60_000
): T[] {
  const result: T[] = [];
  for (const item of activities) {
    const prev = result[result.length - 1];
    if (prev && prev.actorId === item.actorId) {
      const sameMessage =
        resolveActivityMessage(prev, members) === resolveActivityMessage(item, members);
      if (sameMessage) {
        const bothPings = prev.type === 'ping' && item.type === 'ping';
        const sameTypeWithinWindow =
          prev.type === item.type && Math.abs(prev.createdAtMs - item.createdAtMs) <= windowMs;
        if (bothPings || sameTypeWithinWindow) {
          continue;
        }
      }
    }
    result.push(item);
  }
  return result;
}

export function formatActivitySectionHeader(
  timestampMs: number,
  referenceNow: Date = new Date()
): string {
  const itemDate = new Date(timestampMs);
  const itemDay = new Date(itemDate.getFullYear(), itemDate.getMonth(), itemDate.getDate());
  const today = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate()
  );
  const diffDays = Math.round((today.getTime() - itemDay.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (itemDay.getFullYear() === today.getFullYear()) {
    return itemDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return itemDay.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface ActivityDateSection<T extends ActivityItem = ActivityItem> {
  dateKey: string;
  label: string;
  items: T[];
}

export function groupActivitiesByDateSection<T extends ActivityItem>(
  activities: T[],
  members: SquadMember[] = [],
  referenceNow: Date = new Date()
): ActivityDateSection<T>[] {
  const deduped = dedupeConsecutiveActivities(activities, members);
  const sections: ActivityDateSection<T>[] = [];
  for (const item of deduped) {
    const d = new Date(item.createdAtMs);
    const dateKey = formatIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
    const last = sections[sections.length - 1];
    if (last && last.dateKey === dateKey) {
      last.items.push(item);
    } else {
      sections.push({
        dateKey,
        label: formatActivitySectionHeader(item.createdAtMs, referenceNow),
        items: [item],
      });
    }
  }
  return sections;
}

export function formatCountdownSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getWeekContextLabel(viewingWeekId: string, currentWeekId: string): string {
  if (viewingWeekId === currentWeekId) return 'This Week';
  if (viewingWeekId === getNextWeekId(currentWeekId)) return 'Next Week';
  if (viewingWeekId === getPreviousWeekId(currentWeekId)) return 'Last Week';
  return viewingWeekId > currentWeekId ? 'Upcoming' : 'Past Week';
}

export type MemberSessionState = 'confirmed' | 'suggested_time' | 'pending' | 'solo_skip';

export function getMemberSessionStatus(
  memberUid: string,
  session: DaySession
): MemberSessionState {
  if (session.status === 'completed') {
    if (session.confirmedBy.includes(memberUid)) {
      return 'confirmed';
    }
    return session.isSolo ? 'solo_skip' : 'pending';
  }
  if (session.status === 'locked_in') {
    if (session.confirmedBy.includes(memberUid)) return 'confirmed';
    return session.isSolo ? 'solo_skip' : 'pending';
  }
  if (session.status === 'counter_proposed') {
    if (memberUid === session.lastActionBy) return 'suggested_time';
    return 'pending';
  }
  if (session.status === 'proposed') {
    if (session.confirmedBy.includes(memberUid)) {
      return 'confirmed';
    }
    return 'pending';
  }
  return 'pending';
}

export function getVisibleMembersForSession(
  members: SquadMember[],
  session: DaySession,
  weekId: string,
  memberJoinDateByUid?: Record<string, string | null>
): SquadMember[] {
  const sessionDateStr = formatIsoDate(getDateForDayInWeek(weekId, session.dayKey));
  return members.filter((member) => {
    const joinDateStr =
      memberJoinDateByUid && member.uid in memberJoinDateByUid
        ? memberJoinDateByUid[member.uid]
        : resolveJoinDateStr(member.joinedAt);

    if (joinDateStr && sessionDateStr < joinDateStr) {
      return false;
    }

    if (
      session.status === 'completed' &&
      (!Array.isArray(session.confirmedBy) || !session.confirmedBy.includes(member.uid))
    ) {
      return false;
    }

    return true;
  });
}

export const LIVE_STATUS_TTL_MS = 2 * 60 * 60 * 1000;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function resolveStatusUpdatedAtMs(member: {
  statusUpdatedAt?: unknown;
  liveStatusUpdatedAtMs?: unknown;
  updatedAt?: unknown;
}): number {
  if (typeof member.statusUpdatedAt === 'number' && Number.isFinite(member.statusUpdatedAt)) {
    return member.statusUpdatedAt;
  }
  if (
    typeof member.liveStatusUpdatedAtMs === 'number' &&
    Number.isFinite(member.liveStatusUpdatedAtMs)
  ) {
    return member.liveStatusUpdatedAtMs;
  }
  const u = member.updatedAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (u && typeof u.toMillis === 'function') {
    return u.toMillis();
  }
  if (u && typeof u.seconds === 'number') {
    return u.seconds * 1000;
  }
  return 0;
}

export function getEffectiveLiveStatus(
  member: {
    liveStatus: LivePingType;
    liveStatusDayKey?: string;
    statusUpdatedAt?: unknown;
    liveStatusUpdatedAtMs?: unknown;
    updatedAt?: unknown;
  },
  currentWeekDays?: Partial<Record<DayKey, DaySession>>,
  nowMs: number = Date.now()
): LivePingType {
  if (!member || member.liveStatus === 'idle' || member.liveStatus === 'done') {
    return 'idle';
  }
  const dayKey = (member.liveStatusDayKey || '') as DayKey | '';
  if (dayKey && currentWeekDays?.[dayKey]?.status === 'completed') {
    return 'idle';
  }
  const updatedAtMs = resolveStatusUpdatedAtMs(member);
  if (updatedAtMs <= 0) {
    return 'idle';
  }
  if (nowMs - updatedAtMs >= LIVE_STATUS_TTL_MS) {
    return 'idle';
  }
  return member.liveStatus;
}

export function isLastMinuteBail(
  weekId: string,
  dayKey: DayKey,
  timeStr: string,
  nowMs: number = Date.now()
): boolean {
  const startMs = getSessionStartTimestampMs(weekId, dayKey, timeStr);
  return nowMs >= startMs - TWO_HOURS_MS && nowMs <= startMs + TWO_HOURS_MS;
}

export function getNextDayTarget(
  weekId: string,
  dayKey: DayKey
): { targetWeekId: string; targetDayKey: DayKey } {
  const idx = DAY_ORDER.indexOf(dayKey);
  if (idx < 0 || idx === DAY_ORDER.length - 1) {
    return { targetWeekId: getNextWeekId(weekId), targetDayKey: 'mon' };
  }
  return { targetWeekId: weekId, targetDayKey: DAY_ORDER[idx + 1] };
}

export function applyCantMakeItCancel(
  session: DaySession,
  userId: string
): { action: 'unlock'; nextConfirmedBy: string[] } | { action: 'clear' } {
  const remaining = session.confirmedBy.filter((uid) => uid !== userId);
  if (remaining.length > 0 && session.status !== 'unscheduled') {
    return { action: 'unlock', nextConfirmedBy: remaining };
  }
  return { action: 'clear' };
}

export function upsertPingActivity<
  T extends {
    id: string;
    actorId: string;
    type: string;
    message: string;
    dayKey: string;
    createdAtMs: number;
  },
>(activities: T[], incomingPing: T, maxItems: number = 40): T[] {
  const existingIdx = activities.findIndex(
    (a) =>
      a.type === 'ping' &&
      a.actorId === incomingPing.actorId &&
      a.dayKey === incomingPing.dayKey &&
      a.message === incomingPing.message
  );

  if (existingIdx >= 0) {
    const updated: T = {
      ...activities[existingIdx],
      createdAtMs: incomingPing.createdAtMs,
    };
    const withoutExisting = activities.filter((_, idx) => idx !== existingIdx);
    return [updated, ...withoutExisting].slice(0, maxItems);
  }

  return [incomingPing, ...activities].slice(0, maxItems);
}

export function getWeekIdsForMonth(referenceDate: Date = new Date()): string[] {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const weekIds: string[] = [];
  let cursor = getMondayOfWeek(firstDay);
  const endWeekId = getMondayOfWeek(lastDay);

  while (cursor <= endWeekId) {
    weekIds.push(cursor);
    cursor = getNextWeekId(cursor);
  }
  return weekIds;
}

export interface MemberConsistencyStats {
  monthlyCompletedCount: number;
  activeWeeklyStreak: number;
}

function didMemberCompleteSession(uid: string, session: DaySession): boolean {
  if (!uid || session.status !== 'completed') return false;
  return Array.isArray(session.confirmedBy) && session.confirmedBy.includes(uid);
}

function didMemberMarkRestDay(uid: string, session: DaySession): boolean {
  if (!uid || session.status !== 'unscheduled' || !session.isRestDay) return false;
  return (
    session.lastActionBy === uid ||
    session.proposedBy === uid ||
    session.confirmedBy.includes(uid)
  );
}

function didMemberJoinLockedSession(uid: string, session: DaySession): boolean {
  if (!uid || session.status !== 'locked_in' || session.isRestDay) return false;
  return session.confirmedBy.includes(uid) || session.lastActionBy === uid;
}

function didMemberParticipateInScheduledSession(uid: string, session: DaySession): boolean {
  if (!uid || session.isRestDay || session.status === 'unscheduled') return false;
  if (session.status === 'counter_proposed') {
    return (
      session.confirmedBy.includes(uid) ||
      session.proposedBy === uid ||
      session.lastActionBy === uid
    );
  }
  return (
    session.confirmedBy.includes(uid) ||
    session.proposedBy === uid ||
    session.lastActionBy === uid
  );
}

export function computeMemberMonthlyConsistency(
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>> | undefined>,
  memberUids: string[],
  referenceDate: Date = new Date(),
  memberJoinDateByUid?: Record<string, string | null>
): Record<string, MemberConsistencyStats> {
  const targetYear = referenceDate.getFullYear();
  const targetMonth = referenceDate.getMonth();
  const currentWeekId = getMondayOfWeek(referenceDate);

  const stats: Record<string, MemberConsistencyStats> = {};
  for (const uid of memberUids) {
    stats[uid] = { monthlyCompletedCount: 0, activeWeeklyStreak: 0 };
  }

  for (const [weekId, weekDays] of Object.entries(daysByWeek)) {
    if (!weekDays) continue;
    for (const dayKey of DAY_ORDER) {
      const session = weekDays[dayKey];
      if (!session || session.status !== 'completed') continue;
      const d = getDateForDayInWeek(weekId, dayKey);
      if (d.getFullYear() !== targetYear || d.getMonth() !== targetMonth) continue;
      const sessionDateStr = formatIsoDate(d);

      for (const uid of memberUids) {
        const joinDateStr = memberJoinDateByUid?.[uid] ?? null;
        if (joinDateStr && sessionDateStr < joinDateStr) continue;
        if (didMemberCompleteSession(uid, session)) {
          stats[uid].monthlyCompletedCount += 1;
        }
      }
    }
  }

  for (const uid of memberUids) {
    const joinDateStr = memberJoinDateByUid?.[uid] ?? null;
    const hasCompletedInWeek = (wkId: string): boolean => {
      const weekDays = daysByWeek[wkId];
      if (!weekDays) return false;
      return DAY_ORDER.some((dayKey) => {
        const s = weekDays[dayKey];
        if (!s || !didMemberCompleteSession(uid, s)) return false;
        if (joinDateStr) {
          const sessionDateStr = formatIsoDate(getDateForDayInWeek(wkId, dayKey));
          if (sessionDateStr < joinDateStr) return false;
        }
        return true;
      });
    };

    let streak = 0;
    let cursor = hasCompletedInWeek(currentWeekId)
      ? currentWeekId
      : getPreviousWeekId(currentWeekId);

    for (let i = 0; i < 12; i++) {
      if (hasCompletedInWeek(cursor)) {
        streak += 1;
        cursor = getPreviousWeekId(cursor);
      } else {
        break;
      }
    }
    stats[uid].activeWeeklyStreak = streak;
  }

  return stats;
}

const MISSING_MUSCLE_PRIORITY = [
  'Legs',
  'Back',
  'Chest',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Abs',
] as const;

const PRIMARY_COMPOUND_MUSCLES = new Set(['Legs', 'Back', 'Chest']);

export interface MissingMuscleAlert {
  suggestedMuscle: string;
  missingCount: number;
  dominantMuscle: string;
  dominantCount: number;
  suggestedDayKey: DayKey;
  reasonText: string;
}

export function computeMissingMuscleAlert(
  summary: MuscleTrackerSummary,
  daysMap: Partial<Record<DayKey, DaySession>>,
  viewingWeekId: string,
  currentWeekId: string,
  todayKey: DayKey
): MissingMuscleAlert | null {
  if (!summary.entries.length) return null;

  const entryByLower = new Map(
    summary.entries.map((e) => [e.name.toLowerCase(), e])
  );

  let dominantMuscle = '';
  let dominantCount = 0;

  for (const entry of summary.entries) {
    const effective = entry.count > 0 ? entry.count : entry.state === 'completed' ? 1 : 0;
    if (effective > dominantCount) {
      dominantCount = effective;
      dominantMuscle = entry.name;
    }
  }

  if (dominantCount === 0 || !dominantMuscle) return null;

  const missingCore = MISSING_MUSCLE_PRIORITY.filter((muscle) => {
    const entry = entryByLower.get(muscle.toLowerCase());
    if (!entry) return true;
    return entry.count === 0 && entry.state === 'neutral';
  });

  if (missingCore.length === 0) return null;

  const scheduledDaysCount = DAY_ORDER.filter((dayKey) => {
    const s = daysMap[dayKey];
    return Boolean(s && s.status !== 'unscheduled');
  }).length;

  const hasCompoundGap = missingCore.some((m) => PRIMARY_COMPOUND_MUSCLES.has(m));
  const hasSkew = dominantCount >= 2 || (scheduledDaysCount >= 3 && hasCompoundGap);

  if (!hasSkew) return null;

  const suggestedMuscle = missingCore[0];

  const openFutureOrToday = DAY_ORDER.find(
    (d) =>
      !isDayInPast(viewingWeekId, d, currentWeekId, todayKey) &&
      (!daysMap[d] || (daysMap[d]?.status === 'unscheduled' && !daysMap[d]?.isRestDay))
  );
  const anyOpenDay = DAY_ORDER.find(
    (d) => !daysMap[d] || (daysMap[d]?.status === 'unscheduled' && !daysMap[d]?.isRestDay)
  );
  const fallbackDay: DayKey =
    viewingWeekId === currentWeekId ? todayKey : 'mon';
  const suggestedDayKey = openFutureOrToday ?? anyOpenDay ?? fallbackDay;

  return {
    suggestedMuscle,
    missingCount: missingCore.length,
    dominantMuscle,
    dominantCount,
    suggestedDayKey,
    reasonText: `${dominantMuscle} hit ${dominantCount}× · ${suggestedMuscle} 0×`,
  };
}

export function getRolling30DayWeekIds(referenceDate: Date = new Date()): string[] {
  const monthWeeks = getWeekIdsForMonth(referenceDate);
  const currentWeekId = getMondayOfWeek(referenceDate);
  const windowStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 29
  );
  const startWeekId = getMondayOfWeek(windowStart);

  // Include one extra prior week for weekly streak continuity
  let cursor = getPreviousWeekId(startWeekId);
  const weekSet = new Set<string>(monthWeeks);
  while (cursor <= currentWeekId) {
    weekSet.add(cursor);
    cursor = getNextWeekId(cursor);
  }
  return Array.from(weekSet).sort();
}

export interface ThirtyDayChartBucket {
  key: string;
  label: string;
  rangeLabel: string;
  [seriesKey: string]: string | number;
}

export interface ThirtyDayMemberSeries {
  uid: string;
  displayName: string;
  seriesKey: string;
  totalCompleted30d: number;
  activeWeeklyStreak: number;
}

export interface ThirtyDaySquadChartSummary {
  buckets: ThirtyDayChartBucket[];
  series: ThirtyDayMemberSeries[];
  totalSquadCompleted30d: number;
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatShortMonthDay(d: Date): string {
  return `${MONTH_SHORT_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function toDayStartMs(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function computeThirtyDayMemberChart(
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>> | undefined>,
  members: Array<{ uid: string; displayName: string }>,
  referenceDate: Date = new Date()
): ThirtyDaySquadChartSummary {
  const todayStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );
  const todayStartMs = todayStart.getTime();
  const msPerDay = 24 * 60 * 60 * 1000;

  // Divide the exact rolling 30-day window [today - 29 .. today] into 4 chronological buckets:
  // Wk 1: [-29, -22] (8d), Wk 2: [-21, -15] (7d), Wk 3: [-14, -8] (7d), Wk 4: [-7, 0] (8d)
  const bucketDefs = [
    { key: 'wk1', startOffset: -29, endOffset: -22 },
    { key: 'wk2', startOffset: -21, endOffset: -15 },
    { key: 'wk3', startOffset: -14, endOffset: -8 },
    { key: 'wk4', startOffset: -7, endOffset: 0 },
  ];

  const buckets: ThirtyDayChartBucket[] = bucketDefs.map((def) => {
    const startDate = new Date(todayStartMs + def.startOffset * msPerDay);
    const endDate = new Date(todayStartMs + def.endOffset * msPerDay);
    const bucket: ThirtyDayChartBucket = {
      key: def.key,
      label: formatShortMonthDay(startDate),
      rangeLabel: `${formatShortMonthDay(startDate)} – ${formatShortMonthDay(endDate)}`,
    };
    members.forEach((_, idx) => {
      bucket[`m_${idx}`] = 0;
    });
    return bucket;
  });

  const totalsByUid: Record<string, number> = {};
  for (const m of members) {
    totalsByUid[m.uid] = 0;
  }

  let totalSquadCompleted30d = 0;

  for (const [weekId, weekDays] of Object.entries(daysByWeek)) {
    if (!weekDays) continue;
    for (const dayKey of DAY_ORDER) {
      const session = weekDays[dayKey];
      if (!session || session.status !== 'completed') continue;

      const sessionDate = getDateForDayInWeek(weekId, dayKey);
      const dayDiff = Math.round((toDayStartMs(sessionDate) - todayStartMs) / msPerDay);
      if (dayDiff < -29 || dayDiff > 0) continue;

      const bucketIdx = bucketDefs.findIndex(
        (def) => dayDiff >= def.startOffset && dayDiff <= def.endOffset
      );
      if (bucketIdx < 0) continue;

      totalSquadCompleted30d += 1;

      members.forEach((member, idx) => {
        if (didMemberCompleteSession(member.uid, session)) {
          const seriesKey = `m_${idx}`;
          buckets[bucketIdx][seriesKey] = Number(buckets[bucketIdx][seriesKey] || 0) + 1;
          totalsByUid[member.uid] = (totalsByUid[member.uid] || 0) + 1;
        }
      });
    }
  }

  const consistency = computeMemberMonthlyConsistency(
    daysByWeek,
    members.map((m) => m.uid),
    referenceDate
  );

  const series: ThirtyDayMemberSeries[] = members.map((member, idx) => ({
    uid: member.uid,
    displayName: member.displayName,
    seriesKey: `m_${idx}`,
    totalCompleted30d: totalsByUid[member.uid] || 0,
    activeWeeklyStreak: consistency[member.uid]?.activeWeeklyStreak || 0,
  }));

  return {
    buckets,
    series,
    totalSquadCompleted30d,
  };
}

export type MonthlyCalendarDayStatus = 'completed' | 'rest' | 'planned' | 'open';

export interface MonthlyCalendarCell {
  dateStr: string;
  dayNumber: number;
  weekId: string;
  dayKey: DayKey;
  status: MonthlyCalendarDayStatus;
  isToday: boolean;
  muscles: string[];
  time?: string;
}

export interface MonthlyGymCalendarData {
  year: number;
  month: number;
  monthLabel: string;
  leadingEmptyCells: number;
  cells: MonthlyCalendarCell[];
  monthlyGymDaysCount: number;
  activeWeeklyStreak: number;
}

export function formatCalendarCellDateLabel(dateStr: string): string {
  const date = parseIsoDate(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function buildMonthlyGymCalendarData(
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>> | undefined>,
  uid: string,
  year: number,
  month: number,
  referenceNow: Date = new Date(),
  joinDateStr: string | null = null
): MonthlyGymCalendarData {
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday = 0, Tuesday = 1, ..., Sunday = 6
  const leadingEmptyCells = (firstOfMonth.getDay() + 6) % 7;
  const todayStr = formatIsoDate(
    new Date(referenceNow.getFullYear(), referenceNow.getMonth(), referenceNow.getDate())
  );

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(firstOfMonth);

  const cells: MonthlyCalendarCell[] = [];
  let monthlyGymDaysCount = 0;

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const cellDate = new Date(year, month, dayNum);
    const dateStr = formatIsoDate(cellDate);
    const weekId = getMondayOfWeek(cellDate);
    const dayKey = getTodayDayKey(cellDate);
    const session = daysByWeek[weekId]?.[dayKey];
    const isToday = dateStr === todayStr;
    const isBeforeJoin = Boolean(joinDateStr && dateStr < joinDateStr);

    let status: MonthlyCalendarDayStatus = 'open';
    let muscles: string[] = [];
    let time: string | undefined;

    if (session && uid && !isBeforeJoin) {
      if (didMemberCompleteSession(uid, session)) {
        status = 'completed';
        muscles = Array.isArray(session.muscles) ? session.muscles : [];
        time = session.time;
        monthlyGymDaysCount += 1;
      } else if (didMemberMarkRestDay(uid, session)) {
        status = 'rest';
      } else if (dateStr >= todayStr && didMemberJoinLockedSession(uid, session)) {
        status = 'planned';
        muscles = Array.isArray(session.muscles) ? session.muscles : [];
        time = session.time;
      }
    }

    cells.push({
      dateStr,
      dayNumber: dayNum,
      weekId,
      dayKey,
      status,
      isToday,
      muscles,
      time,
    });
  }

  const personalConsistency = uid
    ? computeMemberMonthlyConsistency(
        daysByWeek,
        [uid],
        referenceNow,
        joinDateStr ? { [uid]: joinDateStr } : undefined
      )[uid]
    : undefined;

  return {
    year,
    month,
    monthLabel,
    leadingEmptyCells,
    cells,
    monthlyGymDaysCount,
    activeWeeklyStreak: personalConsistency?.activeWeeklyStreak ?? 0,
  };
}

export type YearlyHeatmapStatus = 'trained' | 'missed' | 'none';

export interface YearlyHeatmapCell {
  dateStr: string;
  weekId: string;
  dayKey: DayKey;
  inYear: boolean;
  status: YearlyHeatmapStatus;
  isToday: boolean;
  isFuture: boolean;
  isBeforeJoin: boolean;
  muscles: string[];
  time?: string;
  missedReason?: string;
}

export interface YearlyHeatmapWeekColumn {
  weekId: string;
  columnIndex: number;
  cells: YearlyHeatmapCell[]; // 7 rows: Mon..Sun
}

export interface YearlyHeatmapMonthMarker {
  monthIndex: number;
  label: string;
  columnIndex: number;
}

export interface YearlyWorkoutHeatmapData {
  year: number;
  totalCompletedWorkouts: number;
  weekColumns: YearlyHeatmapWeekColumn[];
  monthMarkers: YearlyHeatmapMonthMarker[];
  currentMonthColumnIndex: number;
}

export function getWeekIdsForYear(year: number): string[] {
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);
  const endWeekId = getMondayOfWeek(lastDay);
  const weekIds: string[] = [];
  let cursor = getMondayOfWeek(firstDay);

  // Safety bound (years always span 52 or 53 Mon-Sun ISO weeks)
  for (let i = 0; i < 55 && cursor <= endWeekId; i++) {
    weekIds.push(cursor);
    cursor = getNextWeekId(cursor);
  }
  return weekIds;
}

export function resolveJoinDateStr(
  joinedAt: unknown,
  fallbackCreationTime?: string
): string | null {
  const toValidDate = (val: unknown): Date | null => {
    if (!val) return null;
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? null : val;
    }
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof val === 'string') {
      const parsed = Date.parse(val);
      return Number.isFinite(parsed) ? new Date(parsed) : null;
    }
    if (typeof val === 'object') {
      const obj = val as {
        toDate?: () => Date;
        toMillis?: () => number;
        seconds?: number;
      };
      if (typeof obj.toDate === 'function') {
        const d = obj.toDate();
        return d && !Number.isNaN(d.getTime()) ? d : null;
      }
      if (typeof obj.toMillis === 'function') {
        const ms = obj.toMillis();
        return Number.isFinite(ms) && ms > 0 ? new Date(ms) : null;
      }
      if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds) && obj.seconds > 0) {
        return new Date(obj.seconds * 1000);
      }
    }
    return null;
  };

  const resolved = toValidDate(joinedAt) || toValidDate(fallbackCreationTime);
  if (!resolved) return null;
  return formatIsoDate(
    new Date(resolved.getFullYear(), resolved.getMonth(), resolved.getDate())
  );
}

const DAY_NAME_TO_KEY: Array<{ name: string; key: DayKey }> = DAY_ORDER.map((key) => ({
  name: DAY_FULL_NAMES[key],
  key,
}));

function extractCancelledSourceDayKey(act: ActivityItem): DayKey | null {
  const msg = act.message || '';
  let earliestIdx = Number.POSITIVE_INFINITY;
  let matchedKey: DayKey | null = null;

  for (const { name, key } of DAY_NAME_TO_KEY) {
    const idx = msg.toLowerCase().indexOf(name.toLowerCase());
    if (idx >= 0 && idx < earliestIdx) {
      earliestIdx = idx;
      matchedKey = key;
    }
  }

  if (matchedKey) return matchedKey;
  if (DAY_ORDER.includes(act.dayKey as DayKey)) {
    return act.dayKey as DayKey;
  }
  return null;
}

function buildUserCancelledDatesMap(
  activities: ActivityItem[],
  uid: string
): Map<string, string> {
  const cancelled = new Map<string, string>();
  if (!uid || !activities.length) return cancelled;

  const cancellationOffsets = [0, 1, 2, 3, 4, 5, 6, -1];

  for (const act of activities) {
    if (act.actorId !== uid || !act.createdAtMs) continue;
    const isBailType = act.type === 'bailed';
    const isEarlyCancel =
      act.type === 'proposed' &&
      /\b(?:cancelled|stepped out of|pushed\b.*?\bworkout to)\b/i.test(act.message || '');

    if (!isBailType && !isEarlyCancel) continue;

    const sourceDayKey = extractCancelledSourceDayKey(act);
    if (!sourceDayKey) continue;

    const actDate = new Date(act.createdAtMs);
    const base = new Date(actDate.getFullYear(), actDate.getMonth(), actDate.getDate());

    for (const offset of cancellationOffsets) {
      const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
      if (getTodayDayKey(candidate) === sourceDayKey) {
        const dateStr = formatIsoDate(candidate);
        if (!cancelled.has(dateStr)) {
          cancelled.set(dateStr, isBailType ? 'Bailed' : 'Cancelled');
        }
        break;
      }
    }
  }

  return cancelled;
}

export function buildYearlyWorkoutHeatmapData(
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>> | undefined>,
  activities: ActivityItem[],
  uid: string,
  year: number,
  joinDateStr: string | null = null,
  referenceNow: Date = new Date()
): YearlyWorkoutHeatmapData {
  const todayStr = formatIsoDate(
    new Date(referenceNow.getFullYear(), referenceNow.getMonth(), referenceNow.getDate())
  );
  const weekIds = getWeekIdsForYear(year);
  const cancelledDatesMap = buildUserCancelledDatesMap(activities, uid);

  let totalCompletedWorkouts = 0;
  let todayColumnIndex = -1;
  const monthColumnMap = new Map<number, number>();

  const weekColumns: YearlyHeatmapWeekColumn[] = weekIds.map((weekId, columnIndex) => {
    const cells: YearlyHeatmapCell[] = DAY_ORDER.map((dayKey) => {
      const cellDate = getDateForDayInWeek(weekId, dayKey);
      const dateStr = formatIsoDate(cellDate);
      const inYear = cellDate.getFullYear() === year;
      const isToday = inYear && dateStr === todayStr;
      const isFuture = dateStr > todayStr;
      const isBeforeJoin = Boolean(joinDateStr && dateStr < joinDateStr);

      if (inYear && cellDate.getDate() === 1 && !monthColumnMap.has(cellDate.getMonth())) {
        monthColumnMap.set(cellDate.getMonth(), columnIndex);
      }
      if (isToday) {
        todayColumnIndex = columnIndex;
      }

      const session = inYear ? daysByWeek[weekId]?.[dayKey] : undefined;
      let status: YearlyHeatmapStatus = 'none';
      let muscles: string[] = [];
      let time: string | undefined;
      let missedReason: string | undefined;

      if (inYear && uid && !isBeforeJoin && !isFuture) {
        if (session && didMemberCompleteSession(uid, session)) {
          status = 'trained';
          muscles = Array.isArray(session.muscles) ? session.muscles : [];
          time = session.time;
          totalCompletedWorkouts += 1;
        } else if (!isToday) {
          status = 'missed';
          if (cancelledDatesMap.has(dateStr)) {
            missedReason = cancelledDatesMap.get(dateStr);
          } else if (session && didMemberMarkRestDay(uid, session)) {
            missedReason = 'Rest Day';
          } else if (session && !session.isRestDay) {
            muscles = Array.isArray(session.muscles) ? session.muscles : [];
            time = session.time;
            missedReason = 'Missed session';
          } else {
            missedReason = 'No workout logged';
          }
        }
      }

      return {
        dateStr,
        weekId,
        dayKey,
        inYear,
        status,
        isToday,
        isFuture,
        isBeforeJoin,
        muscles,
        time,
        missedReason,
      };
    });

    return {
      weekId,
      columnIndex,
      cells,
    };
  });

  const monthMarkers: YearlyHeatmapMonthMarker[] = [];
  for (let m = 0; m < 12; m++) {
    const colIdx = monthColumnMap.get(m) ?? 0;
    monthMarkers.push({
      monthIndex: m,
      label: MONTH_SHORT_NAMES[m],
      columnIndex: colIdx,
    });
  }

  const currentMonthColumnIndex =
    year === referenceNow.getFullYear()
      ? todayColumnIndex >= 0
        ? todayColumnIndex
        : (monthColumnMap.get(referenceNow.getMonth()) ?? 0)
      : 0;

  return {
    year,
    totalCompletedWorkouts,
    weekColumns,
    monthMarkers,
    currentMonthColumnIndex,
  };
}
