import React, { useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, CalendarDays, Check, Dumbbell, Trophy, TrendingUp } from 'lucide-react';
import type { NotebookEntry } from '../types/workout';
import { formatWeightKg } from '../utils/notebookLogic';
import { getExerciseProgress, getPersonalAttendance, type DaysByWeek, type ProgressRange } from '../utils/progressCompetition';

interface Props {
  entries: NotebookEntry[];
  daysByWeek: DaysByWeek;
  userId: string;
  joined: string | null;
  nowMs: number;
  attendanceLoading?: boolean;
  onNotebook: () => void;
}

const ranges: ProgressRange[] = [7, 30, 90, 'all'];
const shortDate = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day:'numeric', month:'short' });
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatWeightKg(Math.abs(n))}`;

export function ProgressView({ entries, daysByWeek, userId, joined, nowMs, attendanceLoading = false, onNotebook }: Props) {
  const [range, setRange] = useState<ProgressRange>(30);
  const [selectedId, setSelectedId] = useState('');
  const [category, setCategory] = useState('');
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const summaries = useMemo(() => entries.map(entry => getExerciseProgress(entry, range, now)), [entries, range, now]);
  const categories = [...new Set(entries.map(entry => entry.category))].sort();
  const filtered = summaries.filter(row => !category || row.entry.category === category);
  const selected = filtered.find(row => row.entry.id === selectedId) ?? filtered.find(row => row.history.length > 0) ?? filtered[0];
  const rising = summaries.filter(row => row.delta !== null && row.delta > 0).length;
  const comparable = summaries.filter(row => row.delta !== null).length;
  const attendance = useMemo(() => getPersonalAttendance(daysByWeek, userId, joined, now), [daysByWeek, userId, joined, now]);
  const chartData = (selected?.history || []).map(point => ({ ...point, timestamp: new Date(point.date + 'T12:00:00').getTime() }));
  const recordList = [...summaries].filter(row => row.best !== null).sort((a,b) => a.entry.machineName.localeCompare(b.entry.machineName));

  return <section className="space-y-5" data-testid="progress-view" aria-label="Personal progress">
    <div className="flex items-start justify-between gap-3">
      <div><h1 className="lockin-page-title">Your progress</h1><p className="mt-1 text-sm text-[var(--text-muted)]">Private strength history and workout consistency.</p></div>
      <button type="button" className="dashboard-link shrink-0" onClick={onNotebook}><ArrowLeft size={16}/> Notebook</button>
    </div>

    <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
      <div className="dashboard-metric"><Dumbbell size={20}/><span>Tracked exercises</span><strong>{entries.length}</strong></div>
      <div className="dashboard-metric"><TrendingUp size={20}/><span>Gaining strength · {range === 'all' ? 'all history' : `${range}d`}</span><strong>{rising}<span className="text-sm text-[var(--text-muted)]"> / {comparable}</span></strong></div>
      <div className="dashboard-metric col-span-2 sm:col-span-1"><CalendarDays size={20}/><span>Completed workouts · 30d</span><strong>{attendanceLoading ? '—' : attendance.count}</strong></div>
    </div>

    <article className="dashboard-panel space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap"><h2 className="dashboard-heading">Strength progression</h2>
        <div className="progress-segments" aria-label="History range">{ranges.map(value => <button key={value} type="button" aria-pressed={range === value} onClick={() => setRange(value)}>{value === 'all' ? 'All' : `${value}D`}</button>)}</div>
      </div>
      {!entries.length ? <div className="text-center rounded-xl bg-[var(--bg-surface)] p-6"><Dumbbell className="mx-auto mb-2 text-[var(--accent-text)]"/><p className="font-semibold">No exercises yet</p><p className="text-sm text-[var(--text-muted)] mt-1">Log working weights in Notebook to start seeing your history.</p><button className="dashboard-primary mt-4" onClick={onNotebook} type="button">Open notebook</button></div> : <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="progress-field"><span>Muscle group</span><select value={category} onChange={event => {setCategory(event.target.value); setSelectedId('');}}><option value="">All muscle groups</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
          <label className="progress-field"><span>Exercise</span><select value={selected?.entry.id ?? ''} onChange={event => setSelectedId(event.target.value)}>{filtered.map(row => <option key={row.entry.id} value={row.entry.id}>{row.entry.machineName}</option>)}</select></label>
        </div>
        {selected && <>
          <div className="grid grid-cols-3 gap-2">
            {([{label:'Current weight',value:selected.current === null ? '—' : formatWeightKg(selected.current)},{label:'Best recorded',value:selected.best === null ? '—' : formatWeightKg(selected.best)},{label:'Period change',value:selected.delta === null ? '—' : signed(selected.delta)}]).map(item => <div key={item.label} className="progress-stat"><span>{item.label}</span><strong>{item.value}</strong></div>)}
          </div>
          {chartData.length >= 2 ? <StrengthChart data={chartData} label={selected.entry.machineName} /> : <div className="min-h-[150px] flex flex-col items-center justify-center rounded-xl bg-[var(--bg-surface)] text-center px-4"><BarChart3 className="mb-2 text-[var(--accent-text)]"/><p className="font-semibold">{chartData.length === 1 ? 'One dated weight record' : 'No dated records in this range'}</p><p className="text-sm text-[var(--text-muted)] mt-1">Two records on different dates are needed for a trend.</p>{chartData.length === 1 && <p className="mt-2 text-sm">{shortDate(chartData[0].date)} · {formatWeightKg(chartData[0].weight)}</p>}</div>}
          {chartData.length > 0 && <details className="notebook-history"><summary className="min-h-[44px] flex items-center font-semibold text-sm cursor-pointer">View recorded weights ({chartData.length})</summary><div className="max-h-60 overflow-y-auto"><table className="w-full text-sm"><thead><tr className="text-left text-[var(--text-muted)]"><th className="py-2">Date</th><th className="text-right">Weight</th></tr></thead><tbody className="divide-y divide-[var(--border-subtle)]">{[...chartData].reverse().map(point => <tr key={point.date}><td className="py-2">{point.date}</td><td className="text-right tabular-nums">{formatWeightKg(point.weight)}</td></tr>)}</tbody></table></div></details>}
          <p className="text-xs text-[var(--text-muted)]">Change compares the first and last dated records in the selected range. A best recorded weight is not a one-rep max.</p>
        </>}
      </>}
    </article>

    <article className="dashboard-panel space-y-4">
      <div className="flex items-center justify-between gap-3"><h2 className="dashboard-heading">30-day consistency</h2><span className="text-sm text-[var(--text-muted)]">{shortDate(attendance.start)} – {shortDate(attendance.end)}</span></div>
      {attendanceLoading ? <p role="status" className="text-sm text-[var(--text-muted)]">Loading completed sessions…</p> : <>
        <div className="grid grid-cols-10 sm:grid-cols-[repeat(15,minmax(0,1fr))] gap-1.5" aria-label="Daily workout attendance">
          {attendance.days.map(day => <span key={day.date} className={`progress-day ${day.completed ? 'is-completed' : !day.eligible ? 'is-ineligible' : ''}`} title={`${day.date}: ${day.completed ? 'completed' : day.eligible ? 'no completed session' : 'before joining squad'}`} aria-label={`${day.date}: ${day.completed ? 'completed' : day.eligible ? 'no completed session' : 'before joining squad'}`}>{day.completed ? <Check size={14}/> : new Date(day.date+'T12:00:00').getDate()}</span>)}
        </div>
        <p className="text-xs text-[var(--text-muted)]">Green indicates a completed squad session you were confirmed for. Other days are not penalized.</p>
        <h3 className="font-semibold text-sm">Muscle groups trained</h3>
        {attendance.muscles.length ? <div className="space-y-3">{attendance.muscles.map(m => <div key={m.name}><div className="flex justify-between gap-2 mb-1 text-sm"><span>{m.name}</span><span className="tabular-nums">{m.count} sessions</span></div><div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden"><div className="h-full rounded-full bg-[var(--accent)]" style={{width:`${m.count/Math.max(1,attendance.count)*100}%`}}/></div></div>)}</div> : <p className="text-sm text-[var(--text-muted)]">No completed muscle-group sessions in this window.</p>}
      </>}
    </article>

    <article className="dashboard-panel space-y-3">
      <h2 className="dashboard-heading flex items-center gap-2"><Trophy size={20} className="text-[var(--accent-text)]"/> Best recorded weights</h2>
      <p className="text-xs text-[var(--text-muted)]">Highest saved working weight for each exercise, across all available records.</p>
      {recordList.length ? <ul className="divide-y divide-[var(--border-subtle)]">{recordList.map(row => <li key={row.entry.id} className="py-3 flex items-center gap-3"><div className="dashboard-item-icon"><Dumbbell size={17}/></div><div className="flex-1 min-w-0"><p className="font-semibold text-sm truncate">{row.entry.machineName}</p><p className="text-xs text-[var(--text-muted)]">{row.entry.category}</p></div><strong className="tabular-nums text-sm">{formatWeightKg(row.best!)}</strong><button type="button" className="dashboard-link" onClick={()=>{setCategory('');setSelectedId(row.entry.id);window.scrollTo({top:0,behavior:'auto'});}}>Chart</button></li>)}</ul> : <p className="text-sm text-[var(--text-muted)]">Your best logged weights will appear here.</p>}
    </article>
    <p className="text-xs text-[var(--text-muted)] px-1">Training volume and set-by-set personal records need individual set logs. Existing notebook data records working weights, not full workout volume.</p>
  </section>;
}

/** Calendar-spaced chart with selectable observations and no charting-library runtime dependency. */
function StrengthChart({ data, label }: { data: { date: string; weight: number; timestamp: number }[]; label: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const index = picked === null ? data.length - 1 : data.findIndex(point => point.date === picked);
  const selectedIndex = index < 0 ? data.length - 1 : index;
  const selected = data[selectedIndex];
  const weights = data.map(point => point.weight);
  const min = Math.min(...weights), max = Math.max(...weights);
  const padding = Math.max(1, (max - min) * .1);
  const low = Math.max(0, min - padding), high = max + padding;
  const left = 51, right = 360, top = 14, bottom = 165;
  const first = data[0].timestamp, last = data[data.length - 1].timestamp;
  const x = (p: typeof selected) => left + (p.timestamp - first) / Math.max(1, last-first) * (right-left);
  const y = (weight: number) => bottom - (weight-low) / (high-low) * (bottom-top);
  const ticks = Array.from({length:4}, (_, i) => low + (high-low)*i/3);
  const line = data.map(point => `${x(point)},${y(point.weight)}`).join(' ');
  return <div className="space-y-2 min-w-0">
    <div className="flex items-center justify-between gap-2 text-sm"><span className="text-[var(--text-muted)]">{shortDate(selected.date)}</span><strong className="text-[var(--accent-text)] tabular-nums">{formatWeightKg(selected.weight)}</strong></div>
    <svg viewBox="0 0 380 205" className="w-full max-h-[320px]" role="img" aria-label={`Weight history for ${label}. First recorded weight ${formatWeightKg(data[0].weight)}, last ${formatWeightKg(data[data.length-1].weight)}. Select a record below for exact values.`}>
      {ticks.map((tick, i) => <g key={i}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--border-subtle)" strokeDasharray="3 4"/><text x={left-5} y={y(tick)+4} textAnchor="end" fontSize="11" fill="var(--text-muted)">{Number(tick.toFixed(1))} kg</text></g>)}
      <polygon points={`${left},${bottom} ${line} ${right},${bottom}`} fill="var(--accent-soft)" opacity=".8"/>
      <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
      <line x1={x(selected)} x2={x(selected)} y1={top} y2={bottom} stroke="var(--accent-text)" opacity=".55" strokeDasharray="3 3"/>
      {data.map(point => <circle key={point.date} cx={x(point)} cy={y(point.weight)} r={point.date===selected.date?5:2.5} fill="var(--accent)" stroke="var(--bg-card)" strokeWidth="1.5"/>)}
      <text x={left} y="187" fontSize="11" fill="var(--text-muted)" textAnchor="start">{shortDate(data[0].date)}</text>
      <text x={right} y="187" fontSize="11" fill="var(--text-muted)" textAnchor="end">{shortDate(data[data.length-1].date)}</text>
    </svg>
    <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">Explore recorded dates
      <input type="range" min={0} max={data.length-1} step={1} value={selectedIndex} onChange={event => setPicked(data[Number(event.target.value)].date)} aria-valuetext={`${selected.date}: ${formatWeightKg(selected.weight)}`} className="w-full accent-[var(--accent)] min-h-[30px]" />
    </label>
  </div>;
}
