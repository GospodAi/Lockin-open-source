import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSessionIcs } from './icsExport';
import type { DaySession } from '../types/workout';

test('generateSessionIcs generates valid VEVENT with 30-minute VALARM alert', () => {
  const session: DaySession = {
    dayKey: 'mon',
    squadId: 'sq_iron',
    weekId: '2026-11-09',
    status: 'locked_in',
    muscles: ['Chest', 'Triceps'],
    time: '17:30',
    exercises: [
      { id: 'ex1', name: 'Incline DB Press', done: false },
      { id: 'ex2', name: 'Cable Flyes', done: false },
    ],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u2',
    lastActionByName: 'Alex',
    note: '',
    confirmedBy: ['u1', 'u2'],
  };

  const ics = generateSessionIcs(session, '2026-11-09', 'Iron Duo', new Date('2026-11-09T10:00:00Z'));

  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART:20261109T173000/);
  assert.match(ics, /DTEND:20261109T183000/);
  assert.match(ics, /SUMMARY:LOCKIN: Chest \+ Triceps/);
  assert.match(ics, /BEGIN:VALARM/);
  assert.match(ics, /TRIGGER:-PT30M/);
  assert.match(ics, /END:VCALENDAR/);
});
