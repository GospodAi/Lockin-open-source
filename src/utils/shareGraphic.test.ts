import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShareSummaryData } from './shareGraphic';
import type { DaySession } from '../types/workout';

test('buildShareSummaryData formats squad name, date, muscles, checklist count, and filename', () => {
  const session: DaySession = {
    dayKey: 'mon',
    squadId: 'sq1',
    weekId: '2026-11-09',
    status: 'completed',
    muscles: ['Chest', 'Triceps'],
    time: '17:30',
    exercises: [
      { id: 'e1', name: 'Bench Press', done: true },
      { id: 'e2', name: 'Incline DB Press', done: true },
      { id: 'e3', name: 'Rope Pushdown', done: false },
    ],
    proposedBy: 'u1',
    proposedByName: 'Rok',
    lastActionBy: 'u1',
    lastActionByName: 'Rok',
    note: 'Heavy chest day',
    confirmedBy: ['u1', 'u2'],
  };

  const summary = buildShareSummaryData(session, '2026-11-09', 'Iron Duo', 7);
  assert.equal(summary.squadName, 'IRON DUO');
  assert.equal(summary.dayFullName, 'Monday');
  assert.equal(summary.dateLabel, 'Nov 9');
  assert.deepEqual(summary.muscles, ['Chest', 'Triceps']);
  assert.equal(summary.exercisesCompleted, 2);
  assert.equal(summary.exercisesTotal, 3);
  assert.equal(summary.streakCount, 7);
  assert.equal(summary.isSolo, false);
  assert.equal(summary.fileName, 'lockin-monday-2026-11-09.png');
});
