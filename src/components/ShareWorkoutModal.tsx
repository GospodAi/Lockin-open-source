import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Download, Dumbbell, Flame, Share2, X } from 'lucide-react';
import type { DaySession } from '../types/workout';
import {
  buildShareSummaryData,
  exportShareCanvasToPngBlob,
  renderShareWorkoutCanvas,
} from '../utils/shareGraphic';

interface ShareWorkoutModalProps {
  isOpen: boolean;
  session: DaySession | null;
  weekId: string;
  squadName: string;
  streakCount: number;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const ShareWorkoutModal: React.FC<ShareWorkoutModalProps> = ({
  isOpen,
  session,
  weekId,
  squadName,
  streakCount,
  onClose,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pngUrl, setPngUrl] = useState<string>('');
  const [sharing, setSharing] = useState(false);

  const summary = useMemo(() => {
    if (!session) return null;
    return buildShareSummaryData(session, weekId, squadName, streakCount);
  }, [session, weekId, squadName, streakCount]);

  useEffect(() => {
    if (!isOpen || !summary || !canvasRef.current) return;
    renderShareWorkoutCanvas(canvasRef.current, summary);
    try {
      setPngUrl(canvasRef.current.toDataURL('image/png'));
    } catch {
      setPngUrl('');
    }
  }, [isOpen, summary]);

  if (!isOpen || !session || !summary) return null;

  const handleDownloadPng = async () => {
    if (!canvasRef.current) return;
    renderShareWorkoutCanvas(canvasRef.current, summary);
    const blob = await exportShareCanvasToPngBlob(canvasRef.current);
    const url = blob ? URL.createObjectURL(blob) : pngUrl || canvasRef.current.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = summary.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (blob) {
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    onNotify?.('Workout summary PNG downloaded');
  };

  const handleNativeShare = async () => {
    if (!canvasRef.current) return;
    setSharing(true);
    try {
      renderShareWorkoutCanvas(canvasRef.current, summary);
      const blob = await exportShareCanvasToPngBlob(canvasRef.current);
      const shareText = `${summary.squadName} · ${summary.dayFullName} (${summary.dateLabel}) — ${summary.muscles.join(' + ')} · ${summary.streakCount} session streak on LOCKIN`;

      if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], summary.fileName, { type: 'image/png' });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        if (canShareFiles) {
          await navigator.share({
            title: `${summary.squadName} Workout Complete`,
            text: shareText,
            files: [file],
          });
          onNotify?.('Shared workout graphic');
          return;
        }

        await navigator.share({
          title: `${summary.squadName} Workout Complete`,
          text: shareText,
        });
        onNotify?.('Shared workout summary');
        return;
      }

      await handleDownloadPng();
    } catch {
      // User dismissed native share sheet or browser blocked share; fallback quietly
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-workout-title"
      data-testid="share-workout-modal"
    >
      <div className="flex w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl overflow-hidden">
        <div className="pt-2.5 pb-1 sm:hidden">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 id="share-workout-title" className="text-base font-bold text-[var(--text-primary)]">
              Share Workout Summary
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Save as PNG or send to your story &amp; chat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share summary modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Branded Dark Summary Card Preview (always crisp dark athletic card regardless of UI theme) */}
          <div
            data-testid="share-summary-card"
            className="relative overflow-hidden rounded-3xl border border-[#00E676]/45 bg-gradient-to-br from-[#0B0B0E] via-[#12131A] to-[#0B0B0E] p-5 text-white shadow-xl"
          >
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#00E676]/15 blur-2xl" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#242430] bg-[#141419]">
                  <Dumbbell className="h-3.5 w-3.5 text-[#00E676]" aria-hidden="true" />
                </span>
                <span className="text-sm font-extrabold tracking-tight text-white">LOCKIN</span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#00E676]/55 bg-[#00E676]/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#00E676]">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>{summary.isSolo ? 'Done · Solo' : 'Workout Done'}</span>
              </span>
            </div>

            <div className="mt-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8E8E93]">
                {summary.squadName}
              </p>
              <h3 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
                {summary.dayFullName}
              </h3>
              <p className="text-sm font-bold text-[#00E676] tabular-nums">{summary.dateLabel}</p>
            </div>

            <div className="mt-4 border-t border-[#242430] pt-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                Muscles Trained
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {summary.muscles.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#00E676]/55 bg-[#00E676]/14 px-2.5 py-1 text-xs font-bold text-white"
                  >
                    <Check className="h-3 w-3 text-[#00E676]" aria-hidden="true" />
                    <span>{m}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-[#242430] bg-[#141419]/90 px-3.5 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                  Active Streak
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-base font-extrabold text-[#FF9F0A] tabular-nums">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {summary.streakCount} {summary.streakCount === 1 ? 'Session' : 'Sessions'}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-[#242430] bg-[#141419]/90 px-3.5 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                  Checklist
                </p>
                <p className="mt-0.5 text-base font-extrabold text-white tabular-nums">
                  {summary.exercisesTotal > 0
                    ? `${summary.exercisesCompleted}/${summary.exercisesTotal} Done`
                    : 'Logged'}
                </p>
              </div>
            </div>
          </div>

          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          <div className="grid grid-cols-2 gap-2.5 pb-safe">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              data-testid="download-share-png-btn"
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <Download className="h-4 w-4 text-[#00E676]" aria-hidden="true" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              disabled={sharing}
              data-testid="native-share-graphic-btn"
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#00E676] px-3.5 py-2 text-xs font-bold text-[#0B0B0E] hover:brightness-105 disabled:opacity-60 transition-all"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>{sharing ? 'Sharing...' : 'Share Card'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
