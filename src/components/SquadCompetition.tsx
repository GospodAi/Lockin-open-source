import React, { useState } from 'react';
import { CalendarDays, Check, Medal, Trophy, Users } from 'lucide-react';
import type { SquadMember } from '../types/workout';
import { formatWeekRangeLabel } from '../utils/scheduleLogic';
import { getSquadCompetition, WEEKLY_POINTS_CAP, type DaysByWeek } from '../utils/progressCompetition';

interface Props {
  members: SquadMember[];
  daysByWeek: DaysByWeek;
  joinDates: Record<string, string | null>;
  currentUserId: string;
  nowMs: number;
  liveData?: boolean;
}

export function SquadCompetition({members, daysByWeek, joinDates, currentUserId, nowMs, liveData=false}: Props) {
  const [offset,setOffset] = useState<0|-1>(0);
  const board = getSquadCompetition(daysByWeek, members, joinDates, offset, new Date(nowMs));
  const pending = liveData && daysByWeek[board.start] === undefined;
  const leading = board.rows.filter(row => row.rank === 1 && row.points > 0);
  const mine = board.rows.find(row => row.member.uid === currentUserId);
  return <section className="dashboard-panel space-y-4" aria-label="Squad competitions" data-testid="squad-competition">
    <div className="flex items-center justify-between gap-2 flex-wrap"><h2 className="dashboard-heading flex items-center gap-2"><Trophy size={20} className="text-[var(--accent-text)]"/> Squad challenges</h2><div className="progress-segments"><button type="button" aria-pressed={offset===0} onClick={()=>setOffset(0)}>This week</button><button type="button" aria-pressed={offset===-1} onClick={()=>setOffset(-1)}>Last week</button></div></div>
    <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><CalendarDays size={15}/>{formatWeekRangeLabel(board.start)} · {board.finished ? 'Finished' : 'In progress'}</div>
    {pending ? <p className="text-sm text-[var(--text-muted)]" role="status">Loading squad attendance…</p> : <>
      <div className="competition-feature">
        <Medal className="text-[var(--accent-text)]" size={28}/>
        <div className="min-w-0 flex-1"><p className="font-semibold">Consistency leaderboard</p><p className="text-xs text-[var(--text-muted)] mt-1">{leading.length ? `${leading.map(row => row.member.displayName).join(' & ')} ${board.finished ? 'won' : leading.length > 1 ? 'are tied' : 'leads'}` : 'No points yet this week'}</p></div>
        {mine && <div className="text-right shrink-0"><strong className="text-2xl tabular-nums text-[var(--accent-text)]">{mine.points}</strong><p className="text-xs text-[var(--text-muted)]">your points</p></div>}
      </div>
      <ol className="space-y-2" aria-label="Weekly rankings">
        {board.rows.map(row => <li key={row.member.uid} className={`competition-row ${row.member.uid===currentUserId?'is-you':''}`}>
          <span className="competition-rank">{row.points>0 ? `#${row.rank}` : '–'}</span>
          {row.member.photoURL ? <img src={row.member.photoURL} alt="" className="dashboard-avatar" referrerPolicy="no-referrer"/> : <span className="dashboard-avatar">{row.member.displayName.slice(0,1).toUpperCase()}</span>}
          <div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{row.member.displayName}{row.member.uid===currentUserId?' (You)':''}</p><p className="text-xs text-[var(--text-muted)]">{row.sessions} completed {row.sessions===1?'session':'sessions'}</p></div>
          <div className="text-right shrink-0"><strong className="tabular-nums text-lg">{row.points}</strong><span className="text-xs text-[var(--text-muted)]"> / {WEEKLY_POINTS_CAP}</span></div>
        </li>)}
      </ol>
      <p className="text-xs text-[var(--text-muted)]">One point per completed, confirmed workout day, capped at three each week. Ties share a rank; rest days never cost points. Ranks use the current squad roster.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="competition-goal"><div className="flex items-center gap-2"><Users size={18} className="text-[var(--accent-text)]"/><span className="font-semibold text-sm">Everyone shows up</span></div><p className="text-xs text-[var(--text-muted)] mt-2">Each eligible squad member completes one session.</p><div className="h-2 rounded-full bg-[var(--bg-surface)] mt-3 overflow-hidden"><div className="h-full bg-[var(--accent)] rounded-full" style={{width:`${board.participated/Math.max(1,board.eligibleCount)*100}%`}}/></div><div className="flex justify-between mt-2 text-sm"><strong>{board.participated}/{board.eligibleCount} members</strong>{board.eligibleCount>0&&board.participated===board.eligibleCount&&<Check size={18} className="text-[var(--accent-text)]"/>}</div></div>
        <div className="competition-goal"><div className="flex items-center gap-2"><Trophy size={18} className="text-[var(--accent-text)]"/><span className="font-semibold text-sm">Train together</span></div><p className="text-xs text-[var(--text-muted)] mt-2">Two or more squad members complete the same session.</p><div className="flex items-center gap-2 mt-4 text-sm font-semibold">{board.sharedSession ? <><Check size={18} className="text-[var(--accent-text)]"/> Challenge complete</> : 'Not completed yet'}</div></div>
      </div>
    </>}
  </section>;
}
