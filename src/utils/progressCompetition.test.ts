import test from 'node:test';
import assert from 'node:assert/strict';
import { getExerciseProgress, getPersonalAttendance, getSquadCompetition, getRequiredWeekIds, type DaysByWeek } from './progressCompetition';
import { createEmptyDaySession } from './scheduleLogic';
import type { DayKey, NotebookEntry, SquadMember } from '../types/workout';

const now = new Date(2026, 11, 23, 12);
const base: NotebookEntry = { id:'press',uid:'a',category:'Chest',machineName:'Press',weightKg:45,previousWeight:40,note:'',updatedAtMs:now.getTime() };
const member = (uid: string): SquadMember => ({uid,displayName:uid,photoURL:'',role:'member',liveStatus:'idle',liveStatusDayKey:''});
const week = '2026-12-21';
function done(d: DayKey, by: string[], muscles=['Chest']) {return {...createEmptyDaySession(d,'squad',week),status:'completed' as const,confirmedBy:by,muscles};}

test('exercise progress compares dated records, includes declines and skips invalid/future points', () => {
  const entry = {...base,weightHistory:[{date:'2026-12-01',weight:50},{date:'2026-12-22',weight:44},{date:'2026-12-22',weight:45},{date:'2026-12-30',weight:100},{date:'2026-02-31',weight:100}]};
  const p = getExerciseProgress(entry,30,now);
  assert.deepEqual(p.history,[{date:'2026-12-01',weight:50},{date:'2026-12-22',weight:45}]);
  assert.equal(p.delta,-5);
  assert.equal(p.best,50);
  assert.equal(getExerciseProgress(entry,7,now).delta,null);
  assert.equal(getExerciseProgress(base,'all',now).history.length,0);
  assert.equal(getExerciseProgress(base,'all',now).current,45);
});
test('weekly competition only scores confirmed completed sessions, excludes future and pre-join dates, and shares tied rank', () => {
  const days: DaysByWeek = {[week]:{mon:done('mon',['a','b']),tue:done('tue',['a','b']),wed:done('wed',['a','b']),thu:done('thu',['a','b']),fri:{...done('fri',['a']),status:'locked_in'}}};
  const result = getSquadCompetition(days,[member('a'),member('b'),member('c')],{a:null,b:'2026-12-22',c:'2026-12-25'},0,now);
  assert.deepEqual(result.rows.map(r=>[r.member.uid,r.points,r.rank]),[['a',3,1],['b',2,2]]);
  assert.equal(result.sharedSession,true);
  const tied = getSquadCompetition(days,[member('b'),member('a')],{},0,now);
  assert.deepEqual(tied.rows.map(r=>r.rank),[1,1]);
  const later = getSquadCompetition(days,[member('a')],{},0,new Date(2026,11,26));
  assert.equal(later.rows[0].sessions,4);
  assert.equal(later.rows[0].points,3);
});
test('attendance excludes pre-join, unconfirmed, future and rest sessions; counts muscles once per day', () => {
  const days: DaysByWeek = {[week]:{mon:done('mon',['a']),tue:done('tue',['a'],['Chest','chest','Back']),wed:done('wed',['b']),thu:done('thu',['a'])}};
  const result = getPersonalAttendance(days,'a','2026-12-22',now);
  assert.equal(result.count,1);
  assert.equal(result.days.length,30);
  assert.deepEqual(result.muscles.map(x=>[x.name.toLowerCase(),x.count]),[['back',1],['chest',1]]);
  assert.deepEqual(getRequiredWeekIds('2026-12-20','2026-12-23'),['2026-12-14','2026-12-21']);
});
