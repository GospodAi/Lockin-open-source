import React from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Footprints,
  Lock,
  Repeat,
  UserPlus,
} from 'lucide-react';
import type { ActivityItem, SquadMember } from '../types/workout';
import {
  formatActivityTimestamp,
  groupActivitiesByDateSection,
  resolveActivityMessage,
} from '../utils/scheduleLogic';

export { resolveActivityMessage };

interface ActivityFeedViewProps {
  activities: ActivityItem[];
  currentUserId: string;
  members?: SquadMember[];
  onMarkAllRead: () => void;
}

function ActivityIcon({ type }: { type: ActivityItem['type'] }) {
  switch (type) {
    case 'locked_in':
      return <Lock className="h-4 w-4 text-[#00E676]" aria-hidden="true" />;
    case 'completed':
      return <CheckCircle2 className="h-4 w-4 text-[#00E676]" aria-hidden="true" />;
    case 'counter_proposed':
      return <Clock className="h-4 w-4 text-[#0A84FF]" aria-hidden="true" />;
    case 'proposed':
      return <Clock className="h-4 w-4 text-[#FF9F0A]" aria-hidden="true" />;
    case 'ping':
      return <Footprints className="h-4 w-4 text-[#0A84FF]" aria-hidden="true" />;
    case 'nudge':
      return <BellRing className="h-4 w-4 text-[#FF9F0A]" aria-hidden="true" />;
    case 'repeated_week':
      return <Repeat className="h-4 w-4 text-[#0A84FF]" aria-hidden="true" />;
    case 'joined_squad':
      return <UserPlus className="h-4 w-4 text-[#00E676]" aria-hidden="true" />;
    case 'bailed':
      return <AlertTriangle className="h-4 w-4 text-[#FF3B30]" aria-hidden="true" />;
  }
}

export const ActivityFeedView: React.FC<ActivityFeedViewProps> = ({
  activities,
  currentUserId,
  members = [],
  onMarkAllRead,
}) => {
  const unreadCount = activities.filter((a) => !a.readBy.includes(currentUserId)).length;
  const sections = groupActivitiesByDateSection(activities, members);

  return (
    <section aria-label="Activity feed" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="lockin-page-title">Activity</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Squad updates and workout check-ins
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <CheckCheck className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {sections.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center">
          <Activity className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">No activity yet</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Plan a session in Week to send your first proposal.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => (
            <div
              key={section.dateKey}
              data-testid={`activity-date-section-${section.dateKey}`}
              className="space-y-2"
            >
              <h3
                data-testid="activity-section-header"
                className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {section.label}
              </h3>
              <ul className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
                {section.items.map((item) => {
                  const isUnread = !item.readBy.includes(currentUserId);
                  const actor = members.find((m) => m.uid === item.actorId);
                  const displayMessage = resolveActivityMessage(item, members);
                  return (
                    <li
                      key={item.id}
                      data-testid={`activity-row-${item.id}`}
                      className={`flex items-start gap-3.5 px-4 py-3.5 transition-colors ${
                        isUnread ? 'activity-unread' : ''
                      }`}
                    >
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                        {actor?.photoURL ? (
                          <img
                            src={actor.photoURL}
                            alt={actor.displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ActivityIcon type={item.type} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                            {displayMessage}
                          </p>
                          <time
                            dateTime={new Date(item.createdAtMs).toISOString()}
                            data-testid="activity-row-timestamp"
                            className="shrink-0 pt-0.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums whitespace-nowrap"
                          >
                            {formatActivityTimestamp(item.createdAtMs)}
                          </time>
                        </div>
                        {isUnread && (
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[var(--status-red-text)]">
                              Unread
                            </span>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
