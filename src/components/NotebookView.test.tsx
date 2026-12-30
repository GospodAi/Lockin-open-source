import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
import test from 'node:test';
import { NotebookView } from './NotebookView';
import type { NotebookEntry } from '../types/workout';

const noop = () => {};
const entry: NotebookEntry = {
  id: 'press', uid: 'user', category: 'Chest', machineName: 'Chest press',
  weightKg: 52.5, previousWeight: 50, reps: '3×12', seat: '4', note: 'Slow eccentric',
  updatedAtMs: Date.now(),
  weightHistory: [{ date: '2025-01-01', weight: 50 }, { date: '2025-01-02', weight: 52.5 }],
};
function render(entries: NotebookEntry[]) {
  return renderToStaticMarkup(<NotebookView entries={entries} customCategories={['Forearms']}
    todayMuscles={['Chest']} onProgress={noop} onAddCustomCategory={noop}
    onCreateEntry={noop} onUpdateEntry={noop} onQuickAdjustWeight={noop} onDeleteEntry={noop} />);
}
test('premium notebook renders stored details and preserves all exercise controls', () => {
  const html = render([entry]);
  for (const value of ['Chest press', '52.5', '50 kg', '3×12', 'Slow eccentric', 'Forearms', 'Weight history']) {
    assert.ok(html.includes(value), value);
  }
  for (const id of ['weight-badge', 'minus-btn', 'minus-1-btn', 'plus-btn', 'plus-1-btn', 'edit-btn', 'delete-btn', 'entry-reps', 'entry-seat']) {
    assert.ok(html.includes(`data-testid="notebook-${id}-press"`), id);
  }
  assert.match(html, /data-today-status="active"/);
  assert.match(html, /notebook-strength-toggle-btn/);
  assert.match(html, /notebook-add-machine-btn/);
});
test('empty notebook shows a truthful zero summary and still offers creation', () => {
  const html = render([]);
  assert.match(html, /notebook-total-kg-gained[^>]*>0 /);
  assert.match(html, /No Chest machines logged yet/);
  assert.match(html, /notebook-add-machine-btn/);
  assert.doesNotMatch(html, /NaN/);
});
