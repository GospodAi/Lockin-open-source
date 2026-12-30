import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { formatCountdownSeconds } from '../utils/scheduleLogic';

interface RestTimerBarProps {
  className?: string;
}

const PRESET_SECONDS = [
  { label: '60s', seconds: 60 },
  { label: '90s', seconds: 90 },
  { label: '2:00', seconds: 120 },
] as const;

function playRestCompleteFeedback(): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([140, 70, 140]);
    }
  } catch {
    // Ignore vibration errors on unsupported browsers
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(880, 0, 0.16);
    playTone(1174.66, 0.18, 0.24);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore audio context restrictions
  }
}

export const RestTimerBar: React.FC<RestTimerBarProps> = ({ className = '' }) => {
  const [selectedDuration, setSelectedDuration] = useState<number>(90);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(90);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const endTimeMsRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      if (endTimeMsRef.current === null) return;
      const diffMs = endTimeMsRef.current - Date.now();
      const nextSec = Math.max(0, Math.ceil(diffMs / 1000));
      setRemainingSeconds(nextSec);
      if (diffMs <= 0) {
        endTimeMsRef.current = null;
        setIsRunning(false);
        setIsCompleted(true);
        playRestCompleteFeedback();
      }
    };

    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const handleStartPreset = (seconds: number) => {
    setSelectedDuration(seconds);
    setRemainingSeconds(seconds);
    setIsCompleted(false);
    endTimeMsRef.current = Date.now() + seconds * 1000;
    setIsRunning(true);
  };

  const handleTogglePause = () => {
    if (isRunning) {
      setIsRunning(false);
      endTimeMsRef.current = null;
    } else {
      const startFrom = remainingSeconds > 0 ? remainingSeconds : selectedDuration;
      setRemainingSeconds(startFrom);
      setIsCompleted(false);
      endTimeMsRef.current = Date.now() + startFrom * 1000;
      setIsRunning(true);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    setIsCompleted(false);
    endTimeMsRef.current = null;
    setRemainingSeconds(selectedDuration);
  };

  return (
    <div
      data-testid="rest-timer-bar"
      className={`rounded-xl border px-3 py-2.5 transition-colors ${
        isCompleted
          ? 'border-[#00E676]/70 bg-[#00E676]/12'
          : isRunning
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Timer
            className={`h-4 w-4 shrink-0 ${
              isCompleted
                ? 'text-[var(--status-green-text)]'
                : isRunning
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--text-muted)]'
            }`}
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-[var(--text-secondary)]">Rest Timer</span>
          <span
            data-testid="rest-timer-readout"
            className={`font-mono text-sm font-extrabold tabular-nums ${
              isCompleted ? 'text-[var(--status-green-text)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {isCompleted ? 'Rest Done!' : formatCountdownSeconds(remainingSeconds)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {PRESET_SECONDS.map((preset) => {
            const isSelected = selectedDuration === preset.seconds && (isRunning || isCompleted);
            return (
              <button
                key={preset.seconds}
                type="button"
                onClick={() => handleStartPreset(preset.seconds)}
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--accent)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }
                    : undefined
                }
                className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-bold tabular-nums transition-colors ${
                  isSelected
                    ? ''
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleTogglePause}
            aria-label={isRunning ? 'Pause rest timer' : 'Start rest timer'}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            {isRunning ? (
              <Pause className="h-3.5 w-3.5 text-[var(--status-amber-text)]" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 text-[var(--status-green-text)]" aria-hidden="true" />
            )}
          </button>

          {(isRunning || isCompleted || remainingSeconds !== selectedDuration) && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset rest timer"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
