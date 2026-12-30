import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DashboardView } from './DashboardView';
import { buildInitialDemoState } from '../lib/demoSeed';
import { createEmptyDaySession, getMondayOfWeek, getTodayDayKey } from '../utils/scheduleLogic';

const now = new Date(2026, 11, 21, 12);
const seed = buildInitialDemoState(now);
const weekId = getMondayOfWeek(now);
const today = getTodayDayKey(now);
const noop = () => {};

const props = {
  name: 'Rok',
  weekId,
  today,
  days: {},
  squad: seed.squad,
  members: seed.members,
  notebook: seed.notebookEntriesByUserId?.[seed.activeUserId] || [],
  activities: seed.activities,
  nowMs: now.getTime(),
  onWeek: noop,
  onNotebook: noop,
  onSquad: noop,
  onActivity: noop,
};

test('dashboard renders the real demo notebook and an unplanned workout without fabricated progress', () => {
  const html = renderToStaticMarkup(<DashboardView {...props}/>);
  assert.match(html, /Hey, Rok\./);
  assert.match(html, /Plan workout/);
  assert.match(html, /0% of scheduled squad sessions complete/);
  assert.match(html, /Your notebook/);
});

test('dashboard distinguishes completed workouts, rest days and loading state', () => {
  const empty = createEmptyDaySession(today, seed.squad.id, weekId);
  const completed = renderToStaticMarkup(<DashboardView {...props} days={{ [today]: { ...empty, status: 'completed', muscles: ['Chest'], exercises: [{id: 'press', name: 'Bench Press', done: true}] } }}/>);
  assert.match(completed, /100% of scheduled squad sessions complete/);
  assert.match(completed, /1\/1 exercises/);
  assert.match(completed, /Open workout/);
  const rest = renderToStaticMarkup(<DashboardView {...props} days={{ [today]: { ...empty, isRestDay: true } }}/>);
  assert.match(rest, /View rest day/);
  assert.match(rest, /0% of scheduled squad sessions complete/);
  const loading = renderToStaticMarkup(<DashboardView {...props} loading/>);
  assert.match(loading, /Loading weekly sessions/);
  assert.doesNotMatch(loading, /Plan workout/);
});
