import type { DaySession } from '../types/workout';
import { DAY_FULL_NAMES, getDateForDayInWeek } from './scheduleLogic';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIcsLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}` +
    `${pad2(date.getMonth() + 1)}` +
    `${pad2(date.getDate())}T` +
    `${pad2(date.getHours())}` +
    `${pad2(date.getMinutes())}00`
  );
}

function formatIcsUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function generateSessionIcs(
  session: DaySession,
  weekId: string,
  squadName: string = 'LOCKIN Squad',
  now: Date = new Date()
): string {
  const baseDate = getDateForDayInWeek(weekId, session.dayKey);
  const [hoursStr, minsStr] = (session.time || '17:30').split(':');
  const hours = Number.parseInt(hoursStr, 10) || 17;
  const mins = Number.parseInt(minsStr, 10) || 30;

  const start = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hours,
    mins,
    0
  );
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const muscleList = session.muscles.length > 0 ? session.muscles.join(' + ') : 'Training Session';
  const summary = `LOCKIN: ${muscleList}`;

  const exerciseLines =
    session.exercises.length > 0
      ? `Exercises:\\n${session.exercises.map((e) => `- ${e.name}`).join('\\n')}`
      : 'No exercises listed yet.';
  const description = `${squadName} (${DAY_FULL_NAMES[session.dayKey]} at ${session.time})\\n${exerciseLines}`;

  const uid = `lockin-${weekId}-${session.dayKey}-${session.squadId}@lockin.invalid`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LOCKIN//Gym Partner Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtcStamp(now)}`,
    `DTSTART:${formatIcsLocalDateTime(start)}`,
    `DTEND:${formatIcsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${description}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`LOCKIN in 30m: ${muscleList}`)}`,
    'TRIGGER:-PT30M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadSessionIcs(
  session: DaySession,
  weekId: string,
  squadName: string = 'LOCKIN Squad'
): void {
  const icsContent = generateSessionIcs(session, weekId, squadName);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `lockin-${weekId}-${session.dayKey}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
