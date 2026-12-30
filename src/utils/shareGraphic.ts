import type { DaySession } from '../types/workout';
import { DAY_FULL_NAMES, formatDayDateLabel } from './scheduleLogic';

export interface ShareWorkoutSummaryData {
  squadName: string;
  dateLabel: string;
  dayFullName: string;
  muscles: string[];
  exercisesCompleted: number;
  exercisesTotal: number;
  streakCount: number;
  isSolo: boolean;
  fileName: string;
}

export function buildShareSummaryData(
  session: DaySession,
  weekId: string,
  squadName: string,
  streakCount: number
): ShareWorkoutSummaryData {
  const dayFullName = DAY_FULL_NAMES[session.dayKey];
  const dateLabel = formatDayDateLabel(weekId, session.dayKey);
  const exercisesCompleted = session.exercises.filter((e) => e.done).length;
  const exercisesTotal = session.exercises.length;
  const safeSlug = `${dayFullName.toLowerCase()}-${weekId}`;
  return {
    squadName: (squadName || 'LOCKIN SQUAD').trim().toUpperCase(),
    dateLabel,
    dayFullName,
    muscles: session.muscles.length > 0 ? session.muscles : ['Full Body'],
    exercisesCompleted,
    exercisesTotal,
    streakCount: Math.max(0, streakCount),
    isSolo: Boolean(session.isSolo),
    fileName: `lockin-${safeSlug}.png`,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export function renderShareWorkoutCanvas(
  canvas: HTMLCanvasElement,
  data: ShareWorkoutSummaryData
): void {
  const size = 1080;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Obsidian athletic gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, '#0B0B0E');
  bgGrad.addColorStop(0.55, '#12131A');
  bgGrad.addColorStop(1, '#0B0B0E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle green radial highlight in top-right
  const glow = ctx.createRadialGradient(840, 210, 40, 840, 210, 460);
  glow.addColorStop(0, 'rgba(0, 230, 118, 0.16)');
  glow.addColorStop(1, 'rgba(0, 230, 118, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Outer card frame
  drawRoundedRect(ctx, 64, 64, size - 128, size - 128, 48);
  ctx.fillStyle = '#141419';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 230, 118, 0.45)';
  ctx.stroke();

  // Top row: LOCKIN brand + WORKOUT DONE pill
  ctx.fillStyle = '#00E676';
  ctx.font = '800 34px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('LOCKIN', 120, 162);

  // Workout Done badge
  drawRoundedRect(ctx, 690, 120, 270, 56, 28);
  ctx.fillStyle = 'rgba(0, 230, 118, 0.14)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0, 230, 118, 0.65)';
  ctx.stroke();
  ctx.fillStyle = '#00E676';
  ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(data.isSolo ? 'WORKOUT DONE · SOLO' : 'WORKOUT DONE', 825, 156);
  ctx.textAlign = 'left';

  // Squad name
  ctx.fillStyle = '#8E8E93';
  ctx.font = '700 26px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(data.squadName, 120, 274);

  // Day + Date headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 76px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(`${data.dayFullName}`, 120, 368);

  ctx.fillStyle = '#00E676';
  ctx.font = '700 40px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(data.dateLabel, 120, 428);

  // Divider
  ctx.fillStyle = '#242430';
  ctx.fillRect(120, 482, size - 240, 2);

  // Muscles Trained Section
  ctx.fillStyle = '#8E8E93';
  ctx.font = '700 24px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('MUSCLES TRAINED', 120, 550);

  let pillX = 120;
  let pillY = 584;
  const maxRight = size - 120;
  ctx.font = '700 30px "Plus Jakarta Sans", -apple-system, sans-serif';
  for (const muscle of data.muscles.slice(0, 6)) {
    const label = `✓  ${muscle}`;
    const width = Math.ceil(ctx.measureText(label).width) + 52;
    if (pillX + width > maxRight) {
      pillX = 120;
      pillY += 86;
    }
    drawRoundedRect(ctx, pillX, pillY, width, 68, 20);
    ctx.fillStyle = 'rgba(0, 230, 118, 0.14)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0, 230, 118, 0.65)';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, pillX + 24, pillY + 45);
    pillX += width + 18;
  }

  // Bottom Stats Row (Streak + Exercises)
  drawRoundedRect(ctx, 120, 816, 405, 148, 28);
  ctx.fillStyle = '#1C1C24';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2A2A36';
  ctx.stroke();

  ctx.fillStyle = '#8E8E93';
  ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('ACTIVE STREAK', 154, 868);
  ctx.fillStyle = '#FF9F0A';
  ctx.font = '800 46px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(
    `${data.streakCount} ${data.streakCount === 1 ? 'Session' : 'Sessions'}`,
    154,
    930
  );

  drawRoundedRect(ctx, 555, 816, 405, 148, 28);
  ctx.fillStyle = '#1C1C24';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2A2A36';
  ctx.stroke();

  ctx.fillStyle = '#8E8E93';
  ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('CHECKLIST', 589, 868);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 46px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(
    data.exercisesTotal > 0
      ? `${data.exercisesCompleted}/${data.exercisesTotal} Done`
      : 'Session Logged',
    589,
    930
  );
}

export async function exportShareCanvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
