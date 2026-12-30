import React from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight, Clock, Dumbbell, Flame, Moon, Notebook, Users } from 'lucide-react';
import type { ActivityItem, DayKey, DaySession, NotebookEntry, Squad, SquadMember } from '../types/workout';
import { DAY_ORDER, DAY_FULL_NAMES, DAY_SHORT_NAMES, formatActivityTimestamp, formatWeekRangeLabel, getDateForDayInWeek, getStatusLabel, resolveActivityMessage } from '../utils/scheduleLogic';
import { computeThirtyDayStrengthProgress, formatWeightKg } from '../utils/notebookLogic';

interface DashboardProps {
  name: string;
  weekId: string;
  today: DayKey;
  days: Partial<Record<DayKey, DaySession>>;
  loading?: boolean;
  squad: Squad;
  members: SquadMember[];
  notebook: NotebookEntry[];
  activities: ActivityItem[];
  nowMs: number;
  onWeek: (day?: DayKey) => void;
  onNotebook: () => void;
  onProgress?: () => void;
  onSquad: () => void;
  onActivity: () => void;
}

export function DashboardView({ name, weekId, today, days, loading = false, squad, members, notebook, activities, nowMs, onWeek, onNotebook, onProgress = onNotebook, onSquad, onActivity }: DashboardProps) {
  const session = days[today];
  const planned = DAY_ORDER.filter(day => days[day] && days[day]?.status !== 'unscheduled');
  const completed = planned.filter(day => days[day]?.status === 'completed');
  const progress = planned.length ? Math.round(completed.length / planned.length * 100) : 0;
  const isRest = session?.status === 'unscheduled' && !!session.isRestDay;
  const isScheduled = !!session && session.status !== 'unscheduled';
  const date = new Date(nowMs);
  const recent = [...notebook].sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, 3);
  const strength = computeThirtyDayStrengthProgress(notebook, date);
  const heading = isRest ? 'Rest day' : isScheduled ? session.muscles.join(' · ') || 'Workout session' : 'Ready when you are';
  return (
    <section className="dashboard space-y-6" aria-label="Dashboard" data-testid="dashboard-view">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--text-muted)]">{date.toLocaleDateString('en-GB', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="mt-1 text-[30px] leading-tight sm:text-[38px] font-bold tracking-[-0.055em] break-words">Hey, {name}.</h1>
        </div>
        <button type="button" className="dashboard-link shrink-0" onClick={() => onWeek()}><CalendarDays size={16}/> <span className="hidden sm:inline">My week</span><ChevronRight size={16}/></button>
      </div>
      {loading ? <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]" role="status" aria-label="Loading weekly sessions">
        <div className="dashboard-panel min-h-[250px] flex flex-col gap-5 animate-pulse">
          <div className="w-32 h-4 rounded bg-[var(--bg-surface)]"/>
          <div className="w-3/4 h-10 rounded bg-[var(--bg-surface)]"/>
          <div className="w-40 h-12 mt-auto rounded-xl bg-[var(--bg-surface)]"/>
        </div>
        <div className="dashboard-panel min-h-[250px] flex flex-col gap-5 animate-pulse">
          <div className="w-28 h-4 rounded bg-[var(--bg-surface)]"/>
          <div className="w-28 h-28 rounded-full bg-[var(--bg-surface)]"/>
          <div className="h-14 rounded-xl bg-[var(--bg-surface)] mt-auto"/>
        </div>
      </div> : <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <article className="dashboard-hero">
          <div className="relative z-10 flex flex-col h-full min-h-[235px] justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-[var(--text-secondary)]">TODAY'S WORKOUT</span>
                <span className="dashboard-status">{isRest ? <Moon size={14}/> : session?.status === 'completed' ? <Check size={14}/> : <Dumbbell size={14}/>} {isRest ? 'Rest' : isScheduled ? getStatusLabel(session.status) : 'Not planned'}</span>
              </div>
              <h2 className="mt-6 max-w-lg text-3xl sm:text-4xl font-bold leading-tight tracking-[-0.045em] break-words">{heading}</h2>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--text-secondary)]">
                {isScheduled ? <><span className="flex items-center gap-1.5"><Clock size={15}/>{session.time || 'Time TBD'}</span><span className="flex items-center gap-1.5"><Dumbbell size={15}/>{session.exercises.filter(x => x.done).length}/{session.exercises.length} exercises</span></> : <span>{isRest ? 'Recovery is part of the plan.' : 'Open your schedule to plan your next session.'}</span>}
              </div>
            </div>
            <button type="button" onClick={() => onWeek(today)} className="dashboard-primary self-start">
              {isScheduled ? 'Open workout' : isRest ? 'View rest day' : 'Plan workout'} <ArrowRight size={18}/>
            </button>
          </div>
        </article>
        <article className="dashboard-panel flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2"><h2 className="dashboard-heading">This week</h2><span className="text-xs text-[var(--text-muted)]">{formatWeekRangeLabel(weekId)}</span></div>
          <div className="flex items-center gap-5">
            <div className="dashboard-ring shrink-0" style={{ background: `conic-gradient(var(--accent) ${progress}%, var(--bg-surface) 0)` }} role="img" aria-label={`${progress}% of scheduled squad sessions complete`}>
              <div><strong>{progress}%</strong><span>Complete</span></div>
            </div>
            <div className="min-w-0"><p className="text-3xl font-bold tabular-nums tracking-tight">{completed.length}<span className="text-xl text-[var(--text-muted)]">/{planned.length}</span></p><p className="mt-1 text-sm text-[var(--text-muted)]">Scheduled squad sessions complete</p></div>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_ORDER.map(day => {
              const item = days[day];
              const done = item?.status === 'completed';
              const rest = item?.status === 'unscheduled' && item.isRestDay;
              const scheduled = !!item && item.status !== 'unscheduled';
              return <button key={day} type="button" onClick={() => onWeek(day)} aria-label={`${DAY_FULL_NAMES[day]}, ${done ? 'completed' : rest ? 'rest day' : scheduled ? getStatusLabel(item.status) : 'not planned'}`} className={`dashboard-day ${day === today ? 'is-today' : ''} ${done ? 'is-done' : ''}`}>
                <span>{DAY_SHORT_NAMES[day].slice(0, 2)}</span><strong>{getDateForDayInWeek(weekId, day).getDate()}</strong><span className="dashboard-day-mark">{done ? <Check size={12}/> : rest ? <Moon size={12}/> : scheduled ? <span className="h-1.5 w-1.5 bg-[var(--accent-text)] rounded-full"/> : <span className="h-1 w-1 bg-[var(--text-muted)] rounded-full opacity-50"/>}</span>
              </button>;
            })}
          </div>
        </article>
      </div>}
      {!loading && <WeeklyTrainingReport weekId={weekId} days={days} notebook={notebook} members={members} nowMs={nowMs} />}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <button type="button" onClick={onSquad} className="dashboard-metric"><Flame size={20}/><span>Squad sessions</span><strong>{squad.streakCount}</strong><ArrowUpRight className="metric-arrow" size={16}/></button>
        <button type="button" onClick={onNotebook} className="dashboard-metric"><Notebook size={20}/><span>Tracked exercises</span><strong>{notebook.length}</strong><ArrowUpRight className="metric-arrow" size={16}/></button>
        <button type="button" onClick={onProgress} className="dashboard-metric col-span-2 sm:col-span-1"><ArrowUpRight size={20}/><span>30-day positive gains · Progress</span><strong>+{formatWeightKg(strength.totalNetKgGained)}</strong><ArrowUpRight className="metric-arrow" size={16}/></button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <article className="dashboard-panel">
          <div className="flex items-center justify-between gap-2 mb-4"><h2 className="dashboard-heading">Your notebook</h2><button className="dashboard-link" type="button" onClick={onNotebook}>View all <ChevronRight size={16}/></button></div>
          {recent.length ? <ul className="divide-y divide-[var(--border-subtle)]">{recent.map(entry => <li key={entry.id} className="flex items-center gap-3 py-3">
            <span className="dashboard-item-icon"><Dumbbell size={18}/></span><div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{entry.machineName}</p><p className="text-xs text-[var(--text-muted)] truncate">{entry.category}{entry.reps ? ` · ${entry.reps}` : ''}</p></div><div className="text-right shrink-0"><strong className="text-sm tabular-nums">{formatWeightKg(entry.weightKg)}</strong>{typeof entry.previousWeight === 'number' && entry.weightKg !== entry.previousWeight && <p className="flex justify-end items-center gap-1 text-xs text-[var(--text-muted)]">{entry.weightKg > entry.previousWeight ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>} {formatWeightKg(Math.abs(entry.weightKg - entry.previousWeight))}</p>}</div>
          </li>)}</ul> : <p className="text-sm text-[var(--text-muted)] py-6">No exercises logged yet. Add your first in Notebook.</p>}
        </article>
        <article className="dashboard-panel">
          <div className="flex items-center justify-between gap-2 mb-4"><h2 className="dashboard-heading">{squad.name}</h2><button className="dashboard-link" type="button" onClick={onSquad}>Squad <ChevronRight size={16}/></button></div>
          <div className="flex flex-wrap gap-3 pb-4 border-b border-[var(--border-subtle)]">{members.map(member => <div key={member.uid} className="flex items-center gap-2 min-w-0 max-w-full">{member.photoURL ? <img src={member.photoURL} alt="" className="dashboard-avatar" referrerPolicy="no-referrer"/> : <span className="dashboard-avatar"><Users size={15}/></span>}<span className="truncate text-sm font-medium">{member.displayName}</span></div>)}</div>
          <div className="flex items-center justify-between gap-2 mt-4"><h3 className="text-sm font-semibold">Recent activity</h3><button type="button" className="dashboard-link" onClick={onActivity}>View all <ChevronRight size={16}/></button></div>
          {activities.length ? <ul className="mt-1 divide-y divide-[var(--border-subtle)]">{activities.slice(0, 3).map(item => <li key={item.id} className="flex justify-between items-start gap-3 py-3"><span className="text-sm text-[var(--text-secondary)] min-w-0 break-words">{resolveActivityMessage(item, members)}</span><span className="text-xs text-[var(--text-muted)] shrink-0">{formatActivityTimestamp(item.createdAtMs, nowMs)}</span></li>)}</ul> : <p className="py-4 text-sm text-[var(--text-muted)]">No recent squad activity.</p>}
        </article>
      </div>
    </section>
  );
}

function WeeklyTrainingReport({ weekId, days, notebook, members, nowMs }: Pick<DashboardProps, 'weekId' | 'days' | 'notebook' | 'members' | 'nowMs'>) {
  const sessions = DAY_ORDER.map(day => days[day]).filter((item): item is DaySession => !!item && !item.isRestDay && item.status === 'completed');
  const muscles = [...new Set(sessions.flatMap(item => item.muscles.map(m => m.trim().toLowerCase())).filter(Boolean))];
  const localKey = (d: Date) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  const start = localKey(getDateForDayInWeek(weekId, DAY_ORDER[0]));
  const end = localKey(getDateForDayInWeek(weekId, DAY_ORDER[DAY_ORDER.length-1]));
  const today = localKey(new Date(nowMs));
  const changes = notebook.flatMap(entry => {
    const points = new Map<string, number>();
    for (const point of Array.isArray(entry.weightHistory) ? entry.weightHistory : []) {
      if (point && typeof point.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(point.date) && Number.isFinite(point.weight) && point.weight >= 0 && point.date <= today) points.set(point.date, point.weight);
    }
    const ordered = [...points.entries()].sort((a,b) => a[0].localeCompare(b[0]));
    const within = ordered.filter(([d]) => d >= start && d <= end);
    if (!within.length) return [];
    const baseline = ordered.filter(([d]) => d < start).pop() || within[0];
    const gain = within[within.length-1][1] - baseline[1];
    return gain > 0 ? [{ id: entry.id, name: entry.machineName, gain }] : [];
  }).sort((a,b) => b.gain-a.gain);
  const attendance = members.map(member => ({ uid: member.uid, name: member.displayName, count: sessions.filter(item => item.confirmedBy.includes(member.uid)).length })).sort((a,b) => b.count-a.count);
  return <article className="dashboard-panel space-y-4" aria-label="Weekly training report">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="dashboard-heading">Weekly training report</h2><p className="text-xs text-[var(--text-muted)] mt-1">{formatWeekRangeLabel(weekId)} · Week so far</p></div>
      <span className="dashboard-item-icon"><CalendarDays size={20}/></span>
    </div>
    <div className="grid grid-cols-3 gap-2">
      <div className="progress-stat"><span>Squad workouts</span><strong>{sessions.length}</strong></div>
      <div className="progress-stat"><span>Muscle groups</span><strong>{muscles.length}</strong></div>
      <div className="progress-stat"><span>Exercises improved</span><strong className="text-[var(--accent-text)]">{changes.length}</strong></div>
    </div>
    <details className="border-t border-[var(--border-subtle)] pt-3">
      <summary className="cursor-pointer font-semibold text-sm text-[var(--accent-text)]">View weekly breakdown</summary>
      <div className="mt-4 space-y-4">
        <div><h3 className="text-sm font-bold mb-2">Muscles in completed squad sessions</h3><div className="flex flex-wrap gap-2">{muscles.length ? muscles.map(m => <span key={m} className="dashboard-status capitalize">{m}</span>) : <p className="text-xs text-[var(--text-muted)]">No completed sessions yet.</p>}</div></div>
        <div><h3 className="text-sm font-bold mb-1">Your strength improvements · Private</h3><p className="text-xs text-[var(--text-muted)] mb-2">Latest recorded weight compared with the last pre-week record, or first record this week.</p>{changes.length ? changes.map(item => <div key={item.id} className="flex justify-between gap-3 py-2 border-b border-[var(--border-subtle)] text-sm"><span className="min-w-0 break-words">{item.name}</span><strong className="text-[var(--accent-text)] shrink-0">+{formatWeightKg(item.gain)}</strong></div>) : <p className="text-xs text-[var(--text-muted)]">No recorded positive changes yet.</p>}</div>
        <div><h3 className="text-sm font-bold mb-2">Squad confirmed attendance</h3>{attendance.map(item => <div key={item.uid} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0 break-words">{item.name}</span><strong className="tabular-nums shrink-0">{item.count} sessions</strong></div>)}</div>
      </div>
    </details>
  </article>;
}
