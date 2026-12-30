import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustWeightKg,
  computeNotebookWeightUpdate,
  computeThirtyDayStrengthProgress,
  filterAndSortNotebookEntries,
  formatNotebookUpdatedDate,
  formatWeightKg,
  getDefaultNotebookCategory,
  getPrioritizedNotebookCategories,
  mergeNotebookCategories,
  parseWeightKg,
  upsertWeightHistory,
} from './notebookLogic';
import type { NotebookEntry } from '../types/workout';

test('parseWeightKg supports decimals, commas, bounds, and rejects invalid input', () => {
  assert.equal(parseWeightKg('32.5'), 32.5);
  assert.equal(parseWeightKg('32,5'), 32.5);
  assert.equal(parseWeightKg('0'), 0);
  assert.equal(parseWeightKg('120'), 120);
  assert.equal(parseWeightKg('-5'), null);
  assert.equal(parseWeightKg('2500'), null);
  assert.equal(parseWeightKg('abc'), null);
  assert.equal(parseWeightKg(''), null);
});

test('adjustWeightKg steps cleanly by +/- 2.5 kg without float drift or negatives', () => {
  assert.equal(adjustWeightKg(32.5, 2.5), 35);
  assert.equal(adjustWeightKg(32.5, -2.5), 30);
  assert.equal(adjustWeightKg(1, -2.5), 0);
  assert.equal(adjustWeightKg(1999, 2.5), 2000);
});

test('formatWeightKg renders integers cleanly and preserves decimals', () => {
  assert.equal(formatWeightKg(80), '80 kg');
  assert.equal(formatWeightKg(32.5), '32.5 kg');
  assert.equal(formatWeightKg(17.75), '17.75 kg');
});

test('mergeNotebookCategories keeps defaults first and deduplicates custom categories', () => {
  const entries: NotebookEntry[] = [
    {
      id: 'e1',
      uid: 'u1',
      category: 'Calves',
      machineName: 'Standing Calf Raise',
      weightKg: 65,
      note: '3x15',
      updatedAtMs: 1000,
    },
  ];
  const merged = mergeNotebookCategories(['chest', 'Forearms', 'Calves'], entries);
  assert.deepEqual(merged, [
    'Chest',
    'Back',
    'Shoulders',
    'Biceps',
    'Triceps',
    'Legs',
    'Abs',
    'Forearms',
    'Calves',
  ]);
});

test('filterAndSortNotebookEntries filters by category and sorts newest first', () => {
  const entries: NotebookEntry[] = [
    {
      id: '1',
      uid: 'u1',
      category: 'Legs',
      machineName: 'Leg Extension',
      weightKg: 55,
      note: '',
      updatedAtMs: 1000,
    },
    {
      id: '2',
      uid: 'u1',
      category: 'Chest',
      machineName: 'Pec Deck',
      weightKg: 60,
      note: '',
      updatedAtMs: 3000,
    },
    {
      id: '3',
      uid: 'u1',
      category: 'legs',
      machineName: 'Leg Press',
      weightKg: 140,
      note: 'Seat 3',
      updatedAtMs: 2000,
    },
  ];

  const legs = filterAndSortNotebookEntries(entries, 'Legs');
  assert.deepEqual(
    legs.map((e) => e.id),
    ['3', '1']
  );
});

test('formatNotebookUpdatedDate labels today, yesterday, and older dates accurately', () => {
  const nov17 = new Date(2026, 10, 17, 15, 0, 0).getTime();
  assert.equal(formatNotebookUpdatedDate(new Date(2026, 10, 17, 9, 0, 0).getTime(), nov17), 'Updated today');
  assert.equal(formatNotebookUpdatedDate(new Date(2026, 10, 16, 20, 0, 0).getTime(), nov17), 'Updated yesterday');
  assert.equal(formatNotebookUpdatedDate(new Date(2026, 10, 10, 12, 0, 0).getTime(), nov17), 'Updated Nov 10');
  assert.equal(formatNotebookUpdatedDate(new Date(2025, 11, 28, 12, 0, 0).getTime(), nov17), 'Updated Dec 28, 2025');
});

test('getPrioritizedNotebookCategories puts today scheduled muscles first and auto-selects first scheduled muscle', () => {
  const { categories, todayCategoryKeys } = getPrioritizedNotebookCategories(
    ['Forearms'],
    [],
    ['abs', 'Legs', 'Calves']
  );
  assert.deepEqual(categories, [
    'Abs',
    'Legs',
    'Calves',
    'Chest',
    'Back',
    'Shoulders',
    'Biceps',
    'Triceps',
    'Forearms',
  ]);
  assert.equal(todayCategoryKeys.has('abs'), true);
  assert.equal(todayCategoryKeys.has('legs'), true);
  assert.equal(todayCategoryKeys.has('calves'), true);
  assert.equal(todayCategoryKeys.has('chest'), false);
  assert.equal(getDefaultNotebookCategory(categories, ['abs', 'Legs', 'Calves']), 'Abs');
});

test('getPrioritizedNotebookCategories keeps standard default order on Rest Days or when no session is scheduled today', () => {
  const { categories, todayCategoryKeys } = getPrioritizedNotebookCategories(
    ['Forearms'],
    [],
    []
  );
  assert.deepEqual(categories, [
    'Chest',
    'Back',
    'Shoulders',
    'Biceps',
    'Triceps',
    'Legs',
    'Abs',
    'Forearms',
  ]);
  assert.equal(todayCategoryKeys.size, 0);
  assert.equal(getDefaultNotebookCategory(categories, []), 'Chest');
});

test('adjustWeightKg handles +/- 1 kg micro-steps cleanly', () => {
  assert.equal(adjustWeightKg(42.5, 1), 43.5);
  assert.equal(adjustWeightKg(42.5, -1), 41.5);
  assert.equal(adjustWeightKg(0.5, -1), 0);
});

test('computeNotebookWeightUpdate saves previousWeight only when weight changes', () => {
  assert.deepEqual(computeNotebookWeightUpdate(42.5, 42.5), { changed: false });
  assert.deepEqual(computeNotebookWeightUpdate(42.5, 45), {
    changed: true,
    weightKg: 45,
    previousWeight: 42.5,
  });
  assert.deepEqual(computeNotebookWeightUpdate(45, 44), {
    changed: true,
    weightKg: 44,
    previousWeight: 45,
  });
});

test('upsertWeightHistory updates today entry in place instead of creating same-day duplicates', () => {
  const nov22 = new Date(2026, 10, 22, 10, 0, 0);
  const initial = upsertWeightHistory(undefined, 40, nov22);
  assert.deepEqual(initial, [{ weight: 40, date: '2026-11-22' }]);

  const bumpedSameDay = upsertWeightHistory(initial, 42.5, new Date(2026, 10, 22, 18, 0, 0));
  assert.deepEqual(bumpedSameDay, [{ weight: 42.5, date: '2026-11-22' }]);

  const nextDay = upsertWeightHistory(bumpedSameDay, 45, new Date(2026, 10, 23, 9, 0, 0));
  assert.deepEqual(nextDay, [
    { weight: 42.5, date: '2026-11-22' },
    { weight: 45, date: '2026-11-23' },
  ]);
});

test('upsertWeightHistory seeds baseline from legacy previousWeight when weightHistory is missing', () => {
  const nov22 = new Date(2026, 10, 22, 10, 0, 0);
  const history = upsertWeightHistory(undefined, 50, nov22, {
    previousWeight: 42.5,
    currentWeightKg: 47.5,
    updatedAtMs: new Date(2026, 10, 18, 12, 0, 0).getTime(),
  });
  assert.deepEqual(history, [
    { weight: 42.5, date: '2026-11-17' },
    { weight: 47.5, date: '2026-11-18' },
    { weight: 50, date: '2026-11-22' },
  ]);
});

test('computeThirtyDayStrengthProgress sums positive gains, handles legacy previousWeight, and identifies top mover', () => {
  const nov22 = new Date(2026, 10, 22, 12, 0, 0);
  const entries: NotebookEntry[] = [
    // Cutoff is 2026-10-23: latest <= cutoff is 40 on 2026-10-20 -> current 45 (+5 kg)
    {
      id: 'm1',
      uid: 'u1',
      category: 'Chest',
      machineName: 'Incline Chest Press',
      weightKg: 45,
      weightHistory: [
        { weight: 35, date: '2026-09-25' },
        { weight: 40, date: '2026-10-20T14:00:00.000Z' },
        { weight: 42.5, date: '2026-11-05' },
        { weight: 45, date: '2026-11-20' },
      ],
      note: '',
      updatedAtMs: nov22.getTime(),
    },
    // Started within 30 days: earliest 110 -> current 120 (+10 kg, top mover)
    {
      id: 'm2',
      uid: 'u1',
      category: 'Legs',
      machineName: 'Hack Squat',
      weightKg: 120,
      weightHistory: [
        { weight: 110, date: '2026-11-02' },
        { weight: 120, date: '2026-11-21' },
      ],
      note: '',
      updatedAtMs: nov22.getTime(),
    },
    // Legacy machine without weightHistory uses previousWeight as baseline: 55 -> 57.5 (+2.5 kg)
    {
      id: 'm3',
      uid: 'u1',
      category: 'Chest',
      machineName: 'Pec Deck Fly',
      weightKg: 57.5,
      previousWeight: 55,
      note: '',
      updatedAtMs: nov22.getTime(),
    },
    // Deload / negative gain should NOT reduce positive total net kg gained
    {
      id: 'm4',
      uid: 'u1',
      category: 'Back',
      machineName: 'Seated Row',
      weightKg: 50,
      weightHistory: [
        { weight: 55, date: '2026-11-01' },
        { weight: 50, date: '2026-11-21' },
      ],
      note: '',
      updatedAtMs: nov22.getTime(),
    },
  ];

  const summary = computeThirtyDayStrengthProgress(entries, nov22);
  assert.equal(summary.totalNetKgGained, 17.5);
  assert.equal(summary.topMover?.entryId, 'm2');
  assert.equal(summary.topMover?.gainKg, 10);
  assert.deepEqual(
    summary.progressedMachines.map((m) => ({
      id: m.entryId,
      start: m.startWeight,
      current: m.currentWeight,
      gain: m.gainKg,
    })),
    [
      { id: 'm2', start: 110, current: 120, gain: 10 },
      { id: 'm1', start: 40, current: 45, gain: 5 },
      { id: 'm3', start: 55, current: 57.5, gain: 2.5 },
    ]
  );
});
