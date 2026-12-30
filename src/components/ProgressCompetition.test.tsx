import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ProgressView } from './ProgressView';
import { SquadCompetition } from './SquadCompetition';
import { buildInitialDemoState } from '../lib/demoSeed';
const now = new Date(2026, 11, 23, 12);
const seed = buildInitialDemoState(now);
test('progress renders private demo exercise history and the attendance summary', () => {
  const html = renderToStaticMarkup(<ProgressView entries={seed.notebookEntriesByUserId?.[seed.activeUserId] || []} daysByWeek={seed.daysByWeek} userId={seed.activeUserId} joined={null} nowMs={now.getTime()} onNotebook={()=>{}}/>);
  assert.match(html,/Your progress/);
  assert.match(html,/Strength progression/);
  assert.match(html,/30-day consistency/);
  assert.match(html,/Best recorded weights/);
  assert.doesNotMatch(html,/NaN kg/);
});
test('competition renders both automatic squad challenges and stable rankings', () => {
  const html=renderToStaticMarkup(<SquadCompetition members={seed.members} daysByWeek={seed.daysByWeek} joinDates={{}} currentUserId={seed.activeUserId} nowMs={now.getTime()}/>);
  assert.match(html,/Consistency leaderboard/);
  assert.match(html,/Everyone shows up/);
  assert.match(html,/Train together/);
  assert.match(html,/rest days never cost points/);
});
