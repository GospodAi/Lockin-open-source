import type { DayKey, DaySession, NotebookEntry, NotebookWeightHistoryEntry, SquadMember } from '../types/workout';
import { DAY_ORDER, formatIsoDate, getDateForDayInWeek, getMondayOfWeek, getNextWeekId } from './scheduleLogic';
import { MAX_WEIGHT_KG, roundWeightKg, shiftNotebookIsoDate, formatNotebookIsoDate } from './notebookLogic';

export type DaysByWeek = Record<string, Partial<Record<DayKey, DaySession>> | undefined>;
export type ProgressRange = 7 | 30 | 90 | 'all';
export const WEEKLY_POINTS_CAP = 3;

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return formatIsoDate(date) === value;
}
function validWeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_WEIGHT_KG;
}

/** Only use dated records actually stored. Never invent a date for legacy previousWeight. */
export function getRecordedHistory(entry: NotebookEntry, today: string): NotebookWeightHistoryEntry[] {
  const values = new Map<string, number>();
  for (const point of Array.isArray(entry.weightHistory) ? entry.weightHistory : []) {
    if (!point || typeof point !== 'object' || !validWeight(point.weight) || typeof point.date !== 'string') continue;
    const day = point.date.slice(0, 10);
    if (!validDate(day) || day > today) continue;
    values.set(day, roundWeightKg(point.weight));
  }
  return [...values].sort(([a], [b]) => a.localeCompare(b)).map(([date, weight]) => ({ date, weight }));
}

export function getExerciseProgress(entry: NotebookEntry, range: ProgressRange, now = new Date()) {
  const today = formatNotebookIsoDate(now);
  const all = getRecordedHistory(entry, today);
  const start = range === 'all' ? '' : shiftNotebookIsoDate(today, -(range - 1));
  const history = all.filter(point => point.date >= start);
  const current = validWeight(entry.weightKg) ? roundWeightKg(entry.weightKg) : null;
  const best = [...all.map(point => point.weight), ...(current === null ? [] : [current])];
  const delta = history.length >= 2 ? roundWeightKg(history[history.length - 1].weight - history[0].weight) : null;
  return { entry, history, latest: history.at(-1)?.weight ?? null, current, best: best.length ? Math.max(...best) : null, delta, allCount: all.length };
}

export function getRequiredWeekIds(start: string, end: string): string[] {
  if (!validDate(start) || !validDate(end) || start > end) return [];
  let cursor = getMondayOfWeek(new Date(start + 'T12:00:00'));
  const last = getMondayOfWeek(new Date(end + 'T12:00:00'));
  const weeks: string[] = [];
  while (cursor <= last && weeks.length < 60) { weeks.push(cursor); cursor = getNextWeekId(cursor); }
  return weeks;
}

function completedSessions(daysByWeek: DaysByWeek, start: string, end: string) {
  const results: { date: string; session: DaySession }[] = [];
  for (const [weekId, week] of Object.entries(daysByWeek)) {
    if (!validDate(weekId) || !week) continue;
    for (const day of DAY_ORDER) {
      const session = week[day];
      if (!session || session.weekId !== weekId || session.dayKey !== day || session.status !== 'completed' || session.isRestDay || !Array.isArray(session.confirmedBy)) continue;
      const date = formatIsoDate(getDateForDayInWeek(weekId, day));
      if (date >= start && date <= end) results.push({ date, session });
    }
  }
  return results.sort((a, b) => a.date.localeCompare(b.date));
}

export function getPersonalAttendance(daysByWeek: DaysByWeek, uid: string, joined: string | null, now = new Date()) {
  const end = formatIsoDate(now);
  const start = shiftNotebookIsoDate(end, -29);
  const records = completedSessions(daysByWeek, start, end).filter(({ date, session }) =>
    !!uid && (!joined || date >= joined) && session.confirmedBy.includes(uid));
  const byDay = new Map(records.map(record => [record.date, record]));
  const days = Array.from({ length: 30 }, (_, i) => {
    const date = shiftNotebookIsoDate(start, i);
    return { date, completed: byDay.has(date), eligible: !joined || date >= joined };
  });
  const muscles = new Map<string, { name: string; count: number }>();
  for (const { session } of records) {
    const names = new Map<string, string>();
    for (const raw of Array.isArray(session.muscles) ? session.muscles : []) {
      if (typeof raw !== 'string' || !raw.trim()) continue;
      names.set(raw.trim().toLowerCase(), raw.trim());
    }
    for (const [key, name] of names) {
      const old = muscles.get(key);
      muscles.set(key, { name: old?.name ?? name, count: (old?.count ?? 0) + 1 });
    }
  }
  return { start, end, days, count: byDay.size, muscles: [...muscles.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)) };
}

export function getSquadCompetition(daysByWeek: DaysByWeek, members: SquadMember[], joinDates: Record<string, string | null>, offset: 0 | -1, now = new Date()) {
  const today = formatIsoDate(now);
  const start = shiftNotebookIsoDate(getMondayOfWeek(now), offset * 7);
  const end = shiftNotebookIsoDate(start, 6);
  const records = completedSessions(daysByWeek, start, end < today ? end : today);
  // Current roster only; no pre-join or future attendance, no point inflation via checklists.
  const eligible = members.filter(member => !joinDates[member.uid] || joinDates[member.uid]! <= (today < end ? today : end));
  const rows = eligible.map(member => {
    const dates = new Set(records.filter(({ date, session }) => (!joinDates[member.uid] || date >= joinDates[member.uid]!) && session.confirmedBy.includes(member.uid)).map(record => record.date));
    const sessions = dates.size;
    return { member, sessions, points: Math.min(sessions, WEEKLY_POINTS_CAP), rank: 0 };
  }).sort((a, b) => b.points - a.points || a.member.displayName.localeCompare(b.member.displayName) || a.member.uid.localeCompare(b.member.uid));
  rows.forEach((row, i) => { row.rank = i > 0 && row.points === rows[i-1].points ? rows[i-1].rank : i + 1; });
  const participated = rows.filter(row => row.sessions > 0).length;
  const sharedSession = records.some(({ date, session }) => eligible.filter(member => (!joinDates[member.uid] || date >= joinDates[member.uid]!) && session.confirmedBy.includes(member.uid)).length >= 2);
  return { start, end, rows, participated, eligibleCount: eligible.length, sharedSession, finished: end < today };
}
