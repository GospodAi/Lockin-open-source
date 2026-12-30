import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ActivityItem, DayKey, DaySession } from '../types/workout';
import {
  buildYearlyWorkoutHeatmapData,
  formatCalendarCellDateLabel,
  type YearlyHeatmapCell,
} from '../utils/scheduleLogic';

interface YearlyHeatmapCardProps {
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>> | undefined>;
  activities: ActivityItem[];
  currentUserId: string;
  year: number;
  joinDateStr: string | null;
  nowMs?: number;
  onChangeYear: (nextYear: number) => void;
}

const ROW_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'] as const;
const COL_PITCH_PX = 16; // w-3 (12px) + gap-1 (4px)

function formatCellDetailText(cell: YearlyHeatmapCell): string {
  const dateLabel = formatCalendarCellDateLabel(cell.dateStr);
  const muscleText = cell.muscles.length > 0 ? cell.muscles.join(' + ') : '';

  switch (cell.status) {
    case 'trained':
      return muscleText
        ? `${dateLabel} · Trained: ${muscleText}`
        : `${dateLabel} · Trained`;
    case 'missed':
      return muscleText
        ? `${dateLabel} · Missed: ${muscleText}`
        : cell.missedReason && cell.missedReason !== 'No workout logged'
          ? `${dateLabel} · Missed (${cell.missedReason})`
          : `${dateLabel} · Missed`;
    default:
      return cell.isToday ? `${dateLabel} · Today` : `${dateLabel}`;
  }
}

export const YearlyHeatmapCard: React.FC<YearlyHeatmapCardProps> = ({
  daysByWeek,
  activities,
  currentUserId,
  year,
  joinDateStr,
  nowMs,
  onChangeYear,
}) => {
  const [pinnedDateStr, setPinnedDateStr] = useState<string | null>(null);
  const [hoveredDateStr, setHoveredDateStr] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPinnedDateStr(null);
    setHoveredDateStr(null);
  }, [currentUserId, year]);

  const heatmapData = useMemo(() => {
    const referenceNow = nowMs ? new Date(nowMs) : new Date();
    return buildYearlyWorkoutHeatmapData(
      daysByWeek,
      activities,
      currentUserId,
      year,
      joinDateStr,
      referenceNow
    );
  }, [daysByWeek, activities, currentUserId, year, joinDateStr, nowMs]);

  // Auto-scroll horizontally to the current month on narrow mobile screens
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const rafId = window.requestAnimationFrame(() => {
      const targetCol = heatmapData.currentMonthColumnIndex;
      if (targetCol <= 0) {
        container.scrollLeft = 0;
        return;
      }
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      if (maxScroll <= 0) return;

      const targetX = targetCol * COL_PITCH_PX;
      const desiredLeft = Math.max(0, Math.min(maxScroll, targetX - container.clientWidth * 0.65));
      container.scrollLeft = desiredLeft;
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [year, heatmapData.currentMonthColumnIndex, heatmapData.weekColumns.length]);

  const cellByDate = useMemo(() => {
    const map = new Map<string, YearlyHeatmapCell>();
    for (const col of heatmapData.weekColumns) {
      for (const cell of col.cells) {
        if (cell.inYear) {
          map.set(cell.dateStr, cell);
        }
      }
    }
    return map;
  }, [heatmapData.weekColumns]);

  const activeDetailCell = useMemo(() => {
    const targetStr = hoveredDateStr || pinnedDateStr;
    if (!targetStr) return null;
    const cell = cellByDate.get(targetStr);
    if (!cell || (cell.status === 'none' && !cell.isToday)) return null;
    return cell;
  }, [hoveredDateStr, pinnedDateStr, cellByDate]);

  const totalCols = Math.max(1, heatmapData.weekColumns.length);
  const gridWidthPx = Math.max(0, totalCols * COL_PITCH_PX - 4);

  const getSquareClass = (cell: YearlyHeatmapCell, isSelected: boolean): string => {
    let colorClass: string;
    switch (cell.status) {
      case 'trained':
        colorClass = 'bg-emerald-500 hover:bg-emerald-400';
        break;
      case 'missed':
        colorClass = 'bg-red-500 hover:bg-red-400';
        break;
      default:
        colorClass =
          'bg-zinc-900/50 border border-zinc-800/80 [[data-theme=daylight]_&]:bg-slate-100 [[data-theme=daylight]_&]:border-slate-300/80';
        break;
    }

    const todayRing = cell.isToday ? 'ring-1 ring-amber-400 ring-offset-1 ring-offset-[var(--bg-card)]' : '';
    const selectedOutline = isSelected
      ? 'outline outline-1 outline-offset-1 outline-white/80 [[data-theme=daylight]_&]:outline-slate-900/80'
      : '';

    return `w-3 h-3 rounded-[3px] md:w-[9px] md:h-[9px] md:rounded-[2px] shrink-0 transition-transform ${colorClass} ${todayRing} ${selectedOutline}`.trim();
  };

  return (
    <div
      data-testid="yearly-heatmap-card"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
    >
      {/* Top Header: Bold Year + Switcher Left, Total Workouts Right */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h3
            data-testid="yearly-heatmap-year-label"
            className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums"
          >
            {heatmapData.year}
          </h3>
          <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => onChangeYear(year - 1)}
              data-testid="yearly-heatmap-prev-year-btn"
              aria-label={`View ${year - 1}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChangeYear(year + 1)}
              data-testid="yearly-heatmap-next-year-btn"
              aria-label={`View ${year + 1}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <span
          data-testid="yearly-heatmap-total"
          className="text-xs font-semibold text-[var(--text-muted)] tabular-nums"
        >
          {heatmapData.totalCompletedWorkouts}{' '}
          {heatmapData.totalCompletedWorkouts === 1 ? 'workout' : 'workouts'}
        </span>
      </div>

      {/* Jan–Dec 7-Row Mon–Sun Heatmap Grid */}
      <div className="mt-4 flex items-start gap-2">
        {/* Mon–Sun Labels */}
        <div className="shrink-0 select-none" aria-hidden="true">
          <div className="h-4 mb-1.5" />
          <div className="grid grid-rows-7 gap-1 md:gap-[2px]">
            {ROW_LABELS.map((label, idx) => (
              <span
                key={idx}
                className="flex h-3 md:h-[9px] items-center text-[10px] leading-none font-medium text-[var(--text-muted)]"
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        {/* Mobile Horizontal Scroll Container; Full 12-Month Fit on md+ */}
        <div
          ref={scrollContainerRef}
          data-testid="yearly-heatmap-scroll"
          className="min-w-0 flex-1 overflow-x-auto md:overflow-x-visible pb-1.5 md:pb-0"
        >
          <div
            style={{ '--heatmap-mobile-w': `${gridWidthPx}px` } as React.CSSProperties}
            className="w-[var(--heatmap-mobile-w)] md:w-fit"
          >
            {/* Month Labels */}
            <div className="relative h-4 mb-1.5 select-none">
              {heatmapData.monthMarkers.map((marker) => (
                <span
                  key={marker.monthIndex}
                  style={{ left: `${(marker.columnIndex / totalCols) * 100}%` }}
                  className="absolute top-0 text-[10px] leading-4 font-medium text-[var(--text-muted)] whitespace-nowrap"
                >
                  {marker.label}
                </span>
              ))}
            </div>

            {/* 7-Row x 52/53-Week Grid */}
            <div
              data-testid="yearly-heatmap-grid"
              className="grid grid-rows-7 grid-flow-col gap-1 md:gap-[2px]"
            >
              {heatmapData.weekColumns.flatMap((col) =>
                col.cells.map((cell) => {
                  if (!cell.inYear) {
                    return (
                      <div
                        key={`pad-${col.weekId}-${cell.dayKey}`}
                        className="w-3 h-3 md:w-[9px] md:h-[9px] shrink-0"
                        aria-hidden="true"
                      />
                    );
                  }

                  const isInteractive = cell.status !== 'none' || cell.isToday;
                  const isSelected = pinnedDateStr === cell.dateStr;
                  const sqClass = getSquareClass(cell, isSelected);

                  if (!isInteractive) {
                    return (
                      <div
                        key={cell.dateStr}
                        data-testid={`heatmap-day-${cell.dateStr}`}
                        data-status={cell.status}
                        data-today={cell.isToday ? 'true' : undefined}
                        title={formatCalendarCellDateLabel(cell.dateStr)}
                        className={sqClass}
                      />
                    );
                  }

                  const detailLabel = formatCellDetailText(cell);

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() =>
                        setPinnedDateStr((prev) => (prev === cell.dateStr ? null : cell.dateStr))
                      }
                      onMouseEnter={() => setHoveredDateStr(cell.dateStr)}
                      onMouseLeave={() =>
                        setHoveredDateStr((prev) => (prev === cell.dateStr ? null : prev))
                      }
                      onFocus={() => setHoveredDateStr(cell.dateStr)}
                      onBlur={() =>
                        setHoveredDateStr((prev) => (prev === cell.dateStr ? null : prev))
                      }
                      aria-label={detailLabel}
                      aria-pressed={isSelected}
                      data-testid={`heatmap-day-${cell.dateStr}`}
                      data-status={cell.status}
                      data-today={cell.isToday ? 'true' : undefined}
                      className={`${sqClass} cursor-pointer focus:outline-none`}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Legend + Compact Tap/Hover Detail Pill */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[var(--border-subtle)]">
        <div
          data-testid="yearly-heatmap-legend"
          className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--text-muted)]"
        >
          <span className="font-semibold text-[var(--text-secondary)]">Days</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-red-500 shrink-0" aria-hidden="true" />
            <span>Missed</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500 shrink-0" aria-hidden="true" />
            <span>Trained</span>
          </span>
        </div>

        {activeDetailCell && (
          <div
            data-testid="yearly-heatmap-detail"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)]"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                activeDetailCell.status === 'trained'
                  ? 'bg-emerald-500'
                  : activeDetailCell.status === 'missed'
                    ? 'bg-red-500'
                    : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            <span>{formatCellDetailText(activeDetailCell)}</span>
          </div>
        )}
      </div>
    </div>
  );
};
