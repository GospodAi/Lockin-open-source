import React, { useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { BellRing, Check, Copy, Edit3, Flame, Link2, LogOut, Share2, Users } from 'lucide-react';
import type { ActivityItem, DayKey, DaySession, LivePingType, Squad, SquadMember } from '../types/workout';
import type { PushStatus } from '../utils/pushHelpers';
import {
  getEffectiveLiveStatus,
  type MemberConsistencyStats,
} from '../utils/scheduleLogic';
import { PWAInstallButton } from './PWAInstallButton';
import { YearlyHeatmapCard } from './YearlyHeatmapCard';
import { SquadCompetition } from './SquadCompetition';
import type { DaysByWeek } from '../utils/progressCompetition';

interface SquadViewProps {
  squad: Squad;
  members: SquadMember[];
  memberStats?: Record<string, MemberConsistencyStats>;
  competitionDaysByWeek?: DaysByWeek;
  memberJoinDates?: Record<string, string | null>;
  daysByWeek?: Record<string, Partial<Record<DayKey, DaySession>> | undefined>;
  activities?: ActivityItem[];
  heatmapYear: number;
  joinDateStr: string | null;
  onChangeHeatmapYear: (nextYear: number) => void;
  currentWeekDays?: Partial<Record<DayKey, DaySession>>;
  userBailCountsByUid?: Record<string, number>;
  nowMs?: number;
  currentUserId: string;
  isDemoMode: boolean;
  pushStatus?: PushStatus;
  pushLoading?: boolean;
  onEnableNotifications?: () => Promise<void> | void;
  onEditProfile: () => void;
  onRenameDemoSquad?: (name: string) => void;
  onNudgeMember?: (member: SquadMember) => Promise<void> | void;
  onSwitchDemoActor?: (uid: string) => void;
  onLeaveSquad: () => void;
  onSignOut: () => void;
}

function formatLiveStatus(status: LivePingType): string {
  switch (status) {
    case 'on_my_way':
      return 'On My Way';
    case 'late_10':
      return '+10 Min Late';
    case 'at_gym':
      return 'At the Gym';
    case 'done':
      return 'Workout Done';
    default:
      return 'Ready';
  }
}

export const SquadView: React.FC<SquadViewProps> = ({
  squad,
  members,
  memberStats = {},
  competitionDaysByWeek,
  memberJoinDates = {},
  daysByWeek = {},
  activities = [],
  heatmapYear,
  joinDateStr,
  onChangeHeatmapYear,
  currentWeekDays,
  userBailCountsByUid = {},
  nowMs,
  currentUserId,
  isDemoMode,
  pushStatus = 'ready',
  pushLoading = false,
  onEnableNotifications,
  onEditProfile,
  onRenameDemoSquad,
  onNudgeMember,
  onSwitchDemoActor,
  onLeaveSquad,
  onSignOut,
}) => {
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState('');
  const canRename = currentUserId === squad.createdBy && (!isDemoMode || !!onRenameDemoSquad);
  const saveName = async () => {
    const name = renameDraft?.trim();
    if (!canRename || !name || name.length > 50 || renameSaving) return;
    setRenameSaving(true);
    setRenameError('');
    try {
      if (isDemoMode) onRenameDemoSquad?.(name);
      else await updateDoc(doc(db, 'squads', squad.id), { name, updatedAt: serverTimestamp() });
      setRenameDraft(null);
    } catch {
      setRenameError('Could not rename squad. Please try again.');
    } finally { setRenameSaving(false); }
  };
  const [copiedLink, setCopiedLink] = useState(false);
  const [nudgedIds, setNudgedIds] = useState<Record<string, boolean>>({});

  const handleNudgeMemberClick = (member: SquadMember) => {
    if (!onNudgeMember || nudgedIds[member.uid]) return;
    void onNudgeMember(member);
    setNudgedIds((prev) => ({ ...prev, [member.uid]: true }));
    window.setTimeout(() => {
      setNudgedIds((prev) => ({ ...prev, [member.uid]: false }));
    }, 15000);
  };

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?join=${squad.inviteCode}`
      : `/?join=${squad.inviteCode}`;

  const handleShareOrCopyCode = async () => {
    const shareText = `Join my LOCKIN gym squad "${squad.name}"! Use invite code: ${squad.inviteCode}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Join ${squad.name} on LOCKIN`,
          text: shareText,
          url: inviteUrl,
        });
        setCopiedState('shared');
        setTimeout(() => setCopiedState('idle'), 2200);
        return;
      } catch {
        // Fallback to clipboard if user cancels native share or share isn't allowed
      }
    }

    try {
      await navigator.clipboard.writeText(squad.inviteCode);
      setCopiedState('copied');
      setTimeout(() => setCopiedState('idle'), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <section aria-label="Squad settings and invite" className="space-y-5">
      <div>
        <h1 className="lockin-page-title">Your squad</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Train together and track your consistency.</p>
      </div>
      <div className="dashboard-hero">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold text-[var(--text-primary)] tracking-[-0.045em] break-words">
              {squad.name}
            </h2>
            <p className="mt-1 text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {members.length} / 4 Squad Members · {squad.streakCount} Completed Sessions
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-[#FF9F0A]/40 bg-[#FF9F0A]/12 px-3 py-1.5 text-xs font-bold text-[var(--status-amber-text)] tabular-nums">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>{squad.streakCount}</span>
          </div>
        </div>

        {canRename && (renameDraft === null ? <button type="button" className="dashboard-link mt-3" onClick={() => { setRenameDraft(squad.name); setRenameError(''); }}><Edit3 size={15}/> Rename squad</button> : <form className="mt-4 space-y-3" onSubmit={e => { e.preventDefault(); void saveName(); }}>
          <label className="block text-sm font-medium">Squad name<input autoFocus maxLength={50} required value={renameDraft} disabled={renameSaving} onChange={e => setRenameDraft(e.target.value)} className="mt-2 block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-[var(--text-primary)]"/></label>
          {renameError && <p role="alert" className="text-sm text-red-400">{renameError}</p>}
          <div className="flex gap-2"><button type="submit" className="dashboard-primary" disabled={renameSaving || !renameDraft.trim()}>{renameSaving ? 'Saving…' : 'Save name'}</button><button type="button" className="dashboard-link" disabled={renameSaving} onClick={() => setRenameDraft(null)}>Cancel</button></div>
        </form>)}
        {/* 1-Tap Shareable Invite Code */}
        <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Squad Invite Code (Tap to share or copy)
          </p>
          <button
            type="button"
            onClick={() => void handleShareOrCopyCode()}
            data-testid="squad-invite-code"
            aria-label={`Share or copy invite code ${squad.inviteCode}`}
            className="mt-2 flex w-full min-h-[52px] items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 text-left hover:border-[var(--accent)] transition-colors active:scale-[0.99]"
          >
            <span className="font-mono text-2xl font-extrabold tracking-[0.18em] text-[var(--text-primary)] tabular-nums">
              {squad.inviteCode}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]">
              {copiedState === 'copied' ? (
                <>
                  <Check className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  <span className="text-[var(--accent-text)]">Copied</span>
                </>
              ) : copiedState === 'shared' ? (
                <>
                  <Check className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  <span className="text-[var(--accent-text)]">Shared</span>
                </>
              ) : (
                <>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                    <Share2 className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  )}
                  <span>Share / Copy</span>
                </>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="mt-3 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                <span className="text-[var(--accent-text)]">Invite Link Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Copy Shareable Invite Link</span>
              </>
            )}
          </button>
        </div>
      </div>

      <SquadCompetition members={members} daysByWeek={competitionDaysByWeek ?? daysByWeek} joinDates={memberJoinDates} currentUserId={currentUserId} nowMs={nowMs ?? Date.now()} liveData={!isDemoMode}/>

      {members.length > 0 && (
        <section className="dashboard-panel" aria-label="Squad consistency">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="dashboard-heading">This month</h2>
            <span className="text-xs text-[var(--text-muted)]">Completed sessions</span>
          </div>
          <div className="space-y-4">
            {[...members].sort((a, b) => (memberStats[b.uid]?.monthlyCompletedCount || 0) - (memberStats[a.uid]?.monthlyCompletedCount || 0)).map(member => {
              const count = memberStats[member.uid]?.monthlyCompletedCount || 0;
              const max = Math.max(1, ...members.map(m => memberStats[m.uid]?.monthlyCompletedCount || 0));
              return <div key={member.uid}>
                <div className="flex justify-between gap-2 text-sm mb-1.5"><span className="font-medium truncate">{member.displayName}{member.uid === currentUserId && ' (You)'}</span><strong className="tabular-nums">{count}</strong></div>
                <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden" aria-label={`${member.displayName}: ${count} completed sessions`}><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${count / max * 100}%` }}/></div>
              </div>;
            })}
          </div>
        </section>
      )}

      {/* Member Roster (Front and Center) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              Training Partners
            </h3>
          </div>
          {(() => {
            const isNotificationPermissionGranted =
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted';

            if (isNotificationPermissionGranted || pushStatus === 'enabled') {
              return (
                <span
                  data-testid="squad-alerts-on-badge"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300 [[data-theme=daylight]_&]:border-emerald-600/45 [[data-theme=daylight]_&]:bg-emerald-500/12 [[data-theme=daylight]_&]:text-emerald-800 whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Alerts On</span>
                </span>
              );
            }

            if (!onEnableNotifications) return null;

            return (
              <button
                type="button"
                onClick={() => void onEnableNotifications()}
                disabled={pushLoading}
                data-testid="squad-enable-notifications-btn"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                <span>{pushLoading ? 'Enabling...' : 'Enable Alerts'}</span>
              </button>
            );
          })()}
        </div>
        <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
          {members.map((member) => {
            const isYou = member.uid === currentUserId;
            const stats = memberStats[member.uid] || {
              monthlyCompletedCount: 0,
              activeWeeklyStreak: 0,
            };
            const statsLabel = `${stats.monthlyCompletedCount} this mo · ${stats.activeWeeklyStreak}w streak`;
            const effectiveStatus = getEffectiveLiveStatus(
              member,
              currentWeekDays,
              nowMs ?? Date.now()
            );
            const bailCount = member.bailCount ?? userBailCountsByUid[member.uid] ?? 0;

            return (
              <li
                key={member.uid}
                className="flex flex-wrap items-center justify-between gap-2.5 py-3 first:pt-1 last:pb-1"
              >
                {isYou ? (
                  <button
                    type="button"
                    onClick={onEditProfile}
                    data-testid="squad-edit-profile-btn"
                    aria-label="Edit your profile"
                    className="flex flex-1 items-center justify-between gap-3 min-w-0 min-h-[44px] rounded-xl text-left hover:bg-[var(--bg-surface)] px-1.5 -mx-1.5 py-1 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full object-cover border border-[var(--border-subtle)]"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-sm font-bold text-[var(--text-primary)]">
                          {member.displayName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {member.displayName}{' '}
                            <span className="text-xs font-medium text-[var(--text-muted)]">
                              (You)
                            </span>
                          </p>
                          <span
                            data-testid={`squad-member-stats-${member.uid}`}
                            className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums whitespace-nowrap"
                          >
                            {statsLabel}
                          </span>
                          <span
                            data-testid={`squad-member-bails-${member.uid}`}
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap ${
                              bailCount > 0
                                ? 'border-[#FF3B30]/40 bg-[#FF3B30]/10 text-[var(--status-red-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)]'
                            }`}
                          >
                            Last-Minute Bails: {bailCount}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {member.role === 'owner' ? 'Squad Creator' : 'Partner'} ·{' '}
                          <span className="text-[var(--status-green-text)]">
                            {formatLiveStatus(effectiveStatus)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] shrink-0">
                      <Edit3 className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                ) : (
                  <>
                    <div className="flex flex-1 items-center gap-3 min-w-[160px]">
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full object-cover border border-[var(--border-subtle)]"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-sm font-bold text-[var(--text-primary)]">
                          {member.displayName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {member.displayName}
                          </p>
                          <span
                            data-testid={`squad-member-stats-${member.uid}`}
                            className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums whitespace-nowrap"
                          >
                            {statsLabel}
                          </span>
                          <span
                            data-testid={`squad-member-bails-${member.uid}`}
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap ${
                              bailCount > 0
                                ? 'border-[#FF3B30]/40 bg-[#FF3B30]/10 text-[var(--status-red-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)]'
                            }`}
                          >
                            Last-Minute Bails: {bailCount}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)] truncate">
                          {member.role === 'owner' ? 'Squad Creator' : 'Partner'} ·{' '}
                          <span className="text-[var(--status-green-text)]">
                            {formatLiveStatus(effectiveStatus)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onNudgeMember && (
                        <button
                          type="button"
                          onClick={() => handleNudgeMemberClick(member)}
                          disabled={Boolean(nudgedIds[member.uid])}
                          data-testid={`squad-nudge-btn-${member.uid}`}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#FF9F0A]/50 bg-[#FF9F0A]/12 px-3 text-xs font-semibold text-[var(--status-amber-text)] hover:bg-[#FF9F0A]/20 disabled:opacity-60 transition-colors whitespace-nowrap"
                        >
                          <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{nudgedIds[member.uid] ? 'Nudged' : 'Nudge'}</span>
                        </button>
                      )}
                      {isDemoMode && onSwitchDemoActor && (
                        <button
                          type="button"
                          onClick={() => onSwitchDemoActor(member.uid)}
                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] whitespace-nowrap"
                        >
                          Switch View
                        </button>
                      )}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] empty:hidden">
          <PWAInstallButton variant="card" />
        </div>
      </div>

      {currentUserId && (
        <YearlyHeatmapCard
          daysByWeek={daysByWeek}
          activities={activities}
          currentUserId={currentUserId}
          year={heatmapYear}
          joinDateStr={joinDateStr}
          nowMs={nowMs}
          onChangeYear={onChangeHeatmapYear}
        />
      )}

      {/* Account Actions */}
      <div className="flex items-center gap-3">
        {!isDemoMode && (
          <button
            type="button"
            onClick={onLeaveSquad}
            className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            Leave Squad
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex flex-1 min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#FF3B30]/40 bg-[#FF3B30]/10 px-4 text-xs font-semibold text-[var(--status-red-text)] hover:bg-[#FF3B30]/18 transition-colors"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{isDemoMode ? 'Exit Demo' : 'Sign Out'}</span>
        </button>
      </div>
    </section>
  );
};
