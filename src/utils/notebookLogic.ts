import type { NotebookEntry, NotebookWeightHistoryEntry } from '../types/workout';

export const DEFAULT_NOTEBOOK_CATEGORIES = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Legs',
  'Abs',
] as const;

export const MAX_WEIGHT_KG = 2000;
export const WEIGHT_STEP_KG = 2.5;
export const MAX_WEIGHT_HISTORY_ENTRIES = 365;

export function roundWeightKg(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatKgNumber(weight: number): string {
  const rounded = roundWeightKg(Number.isFinite(weight) ? Math.max(0, weight) : 0);
  return Number.isInteger(rounded) ? rounded.toFixed(0) : String(rounded);
}

export function parseWeightKg(raw: string): number | null {
  const normalized = (raw || '').trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_WEIGHT_KG) {
    return null;
  }
  return roundWeightKg(parsed);
}

export function adjustWeightKg(currentWeight: number, delta: number): number {
  const base = Number.isFinite(currentWeight) ? currentWeight : 0;
  const clamped = Math.min(MAX_WEIGHT_KG, Math.max(0, base + delta));
  return roundWeightKg(clamped);
}

export function formatWeightKg(weight: number): string {
  return `${formatKgNumber(weight)} kg`;
}

export function formatNotebookIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftNotebookIsoDate(dateStr: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + deltaDays);
    return formatNotebookIsoDate(fallback);
  }
  const shifted = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays);
  return formatNotebookIsoDate(shifted);
}

export function extractIsoDateDayKey(rawDate: string): string | null {
  if (typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;
  const prefixMatch = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (prefixMatch) {
    return prefixMatch[1];
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatNotebookIsoDate(parsed);
}

function normalizeWeightHistoryEntries(
  history: NotebookWeightHistoryEntry[] | undefined
): NotebookWeightHistoryEntry[] {
  if (!Array.isArray(history)) return [];
  const byDay = new Map<string, number>();

  for (const item of history) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.weight !== 'number' || !Number.isFinite(item.weight)) continue;
    if (item.weight < 0 || item.weight > MAX_WEIGHT_KG) continue;
    const dayKey = extractIsoDateDayKey(item.date);
    if (!dayKey) continue;
    byDay.set(dayKey, roundWeightKg(item.weight));
  }

  return Array.from(byDay.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, weight]) => ({ weight, date }))
    .slice(-MAX_WEIGHT_HISTORY_ENTRIES);
}

export function upsertWeightHistory(
  existingHistory: NotebookWeightHistoryEntry[] | undefined,
  nextWeightKg: number,
  referenceDate: Date = new Date(),
  legacyContext?: {
    previousWeight?: number;
    currentWeightKg?: number;
    updatedAtMs?: number;
  }
): NotebookWeightHistoryEntry[] {
  const safeWeight = roundWeightKg(
    Number.isFinite(nextWeightKg) ? Math.min(MAX_WEIGHT_KG, Math.max(0, nextWeightKg)) : 0
  );
  const todayKey = formatNotebookIsoDate(referenceDate);
  const normalized = normalizeWeightHistoryEntries(existingHistory);

  // If an existing machine has legacy weights without weightHistory yet, seed its baseline first
  // so 30-day progress is preserved across the upgrade when the user updates its weight.
  if (normalized.length === 0 && legacyContext) {
    const updatedDayKey =
      typeof legacyContext.updatedAtMs === 'number' && legacyContext.updatedAtMs > 0
        ? formatNotebookIsoDate(new Date(legacyContext.updatedAtMs))
        : null;

    if (
      typeof legacyContext.previousWeight === 'number' &&
      Number.isFinite(legacyContext.previousWeight) &&
      legacyContext.previousWeight >= 0
    ) {
      const safePrev = roundWeightKg(Math.min(MAX_WEIGHT_KG, legacyContext.previousWeight));
      const priorDate =
        updatedDayKey && updatedDayKey < todayKey
          ? shiftNotebookIsoDate(updatedDayKey, -1)
          : shiftNotebookIsoDate(todayKey, -1);
      normalized.push({ weight: safePrev, date: priorDate });
    }

    if (
      typeof legacyContext.currentWeightKg === 'number' &&
      Number.isFinite(legacyContext.currentWeightKg) &&
      legacyContext.currentWeightKg >= 0 &&
      updatedDayKey &&
      updatedDayKey < todayKey
    ) {
      const safePriorCurrent = roundWeightKg(Math.min(MAX_WEIGHT_KG, legacyContext.currentWeightKg));
      const existingAtUpdatedDay = normalized.findIndex((item) => item.date === updatedDayKey);
      if (existingAtUpdatedDay >= 0) {
        normalized[existingAtUpdatedDay] = { weight: safePriorCurrent, date: updatedDayKey };
      } else {
        normalized.push({ weight: safePriorCurrent, date: updatedDayKey });
      }
    }
  }

  const todayIndex = normalized.findIndex((item) => item.date === todayKey);
  if (todayIndex >= 0) {
    normalized[todayIndex] = { weight: safeWeight, date: todayKey };
  } else {
    normalized.push({ weight: safeWeight, date: todayKey });
  }

  return normalized
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_WEIGHT_HISTORY_ENTRIES);
}

export interface MachineStrengthProgress {
  entryId: string;
  machineName: string;
  category: string;
  startWeight: number;
  currentWeight: number;
  gainKg: number;
}

export interface ThirtyDayStrengthProgressSummary {
  totalNetKgGained: number;
  topMover: MachineStrengthProgress | null;
  progressedMachines: MachineStrengthProgress[];
}

export function computeThirtyDayStrengthProgress(
  entries: NotebookEntry[],
  referenceDate: Date = new Date()
): ThirtyDayStrengthProgressSummary {
  const todayKey = formatNotebookIsoDate(referenceDate);
  const cutoffKey = shiftNotebookIsoDate(todayKey, -30);
  const progressedMachines: MachineStrengthProgress[] = [];

  for (const entry of entries) {
    const currentWeight = roundWeightKg(
      Number.isFinite(entry.weightKg) ? Math.min(MAX_WEIGHT_KG, Math.max(0, entry.weightKg)) : 0
    );

    let baselineWeight: number | null = null;
    const history = normalizeWeightHistoryEntries(entry.weightHistory).filter(
      (item) => item.date <= todayKey
    );

    if (history.length > 0) {
      // Latest recorded weight at or before 30 days ago; otherwise earliest entry inside the 30-day window.
      let atOrBeforeCutoff: NotebookWeightHistoryEntry | null = null;
      let earliestInWindow: NotebookWeightHistoryEntry | null = null;

      for (const point of history) {
        if (point.date <= cutoffKey) {
          atOrBeforeCutoff = point;
        } else if (!earliestInWindow) {
          earliestInWindow = point;
        }
      }

      if (atOrBeforeCutoff) {
        baselineWeight = atOrBeforeCutoff.weight;
      } else if (earliestInWindow) {
        baselineWeight = earliestInWindow.weight;
      }
    } else if (
      typeof entry.previousWeight === 'number' &&
      Number.isFinite(entry.previousWeight) &&
      entry.previousWeight >= 0
    ) {
      baselineWeight = roundWeightKg(Math.min(MAX_WEIGHT_KG, entry.previousWeight));
    }

    if (baselineWeight === null) continue;
    const gainKg = roundWeightKg(currentWeight - baselineWeight);
    if (gainKg > 0) {
      progressedMachines.push({
        entryId: entry.id,
        machineName: entry.machineName,
        category: entry.category,
        startWeight: baselineWeight,
        currentWeight,
        gainKg,
      });
    }
  }

  progressedMachines.sort(
    (a, b) =>
      b.gainKg - a.gainKg ||
      b.currentWeight - a.currentWeight ||
      a.machineName.localeCompare(b.machineName)
  );

  const totalNetKgGained = roundWeightKg(
    progressedMachines.reduce((sum, item) => sum + item.gainKg, 0)
  );

  return {
    totalNetKgGained,
    topMover: progressedMachines[0] || null,
    progressedMachines,
  };
}

export function computeNotebookWeightUpdate(
  currentWeight: number,
  nextWeight: number
): { changed: false } | { changed: true; weightKg: number; previousWeight: number } {
  const safeCurrent = roundWeightKg(
    Number.isFinite(currentWeight) ? Math.min(MAX_WEIGHT_KG, Math.max(0, currentWeight)) : 0
  );
  const safeNext = roundWeightKg(
    Number.isFinite(nextWeight) ? Math.min(MAX_WEIGHT_KG, Math.max(0, nextWeight)) : safeCurrent
  );
  if (safeNext === safeCurrent) {
    return { changed: false };
  }
  return {
    changed: true,
    weightKg: safeNext,
    previousWeight: safeCurrent,
  };
}

export function mergeNotebookCategories(
  customCategories: string[] = [],
  entries: NotebookEntry[] = []
): string[] {
  const result: string[] = [...DEFAULT_NOTEBOOK_CATEGORIES];
  const seen = new Set(result.map((c) => c.toLowerCase()));

  const addIfUnique = (raw: string) => {
    const clean = (raw || '').trim().slice(0, 30);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const cat of customCategories) {
    addIfUnique(cat);
  }
  for (const entry of entries) {
    addIfUnique(entry.category);
  }

  return result;
}

export interface PrioritizedNotebookCategories {
  categories: string[];
  todayCategoryKeys: Set<string>;
}

export function getPrioritizedNotebookCategories(
  customCategories: string[] = [],
  entries: NotebookEntry[] = [],
  todayMuscles: string[] = []
): PrioritizedNotebookCategories {
  const cleanTodayMuscles: string[] = [];
  const todaySeen = new Set<string>();
  for (const m of todayMuscles) {
    const clean = (m || '').trim().slice(0, 30);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (todaySeen.has(key)) continue;
    todaySeen.add(key);
    cleanTodayMuscles.push(clean);
  }

  if (cleanTodayMuscles.length === 0) {
    return {
      categories: mergeNotebookCategories(customCategories, entries),
      todayCategoryKeys: new Set<string>(),
    };
  }

  const allCategories = mergeNotebookCategories(
    [...customCategories, ...cleanTodayMuscles],
    entries
  );

  const canonicalByKey = new Map<string, string>();
  for (const cat of allCategories) {
    canonicalByKey.set(cat.toLowerCase(), cat);
  }

  const prioritized: string[] = [];
  const placedKeys = new Set<string>();

  for (const todayMuscle of cleanTodayMuscles) {
    const key = todayMuscle.toLowerCase();
    const canonical = canonicalByKey.get(key) || todayMuscle;
    if (!placedKeys.has(key)) {
      placedKeys.add(key);
      prioritized.push(canonical);
    }
  }

  for (const cat of allCategories) {
    const key = cat.toLowerCase();
    if (!placedKeys.has(key)) {
      placedKeys.add(key);
      prioritized.push(cat);
    }
  }

  return {
    categories: prioritized,
    todayCategoryKeys: todaySeen,
  };
}

export function getDefaultNotebookCategory(
  categories: string[],
  todayMuscles: string[] = []
): string {
  const firstToday = todayMuscles.map((m) => (m || '').trim().toLowerCase()).find(Boolean);
  if (firstToday) {
    const matched = categories.find((c) => c.toLowerCase() === firstToday);
    if (matched) return matched;
  }
  return categories[0] || 'Chest';
}

export function filterAndSortNotebookEntries(
  entries: NotebookEntry[],
  selectedCategory: string
): NotebookEntry[] {
  const target = (selectedCategory || '').trim().toLowerCase();
  return entries
    .filter((entry) => entry.category.trim().toLowerCase() === target)
    .slice()
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function formatNotebookUpdatedDate(
  updatedAtMs: number,
  nowMs: number = Date.now()
): string {
  if (!Number.isFinite(updatedAtMs) || updatedAtMs <= 0) {
    return 'Updated today';
  }
  const updatedDate = new Date(updatedAtMs);
  const nowDate = new Date(nowMs);

  const startOfUpdated = new Date(
    updatedDate.getFullYear(),
    updatedDate.getMonth(),
    updatedDate.getDate()
  ).getTime();
  const startOfNow = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();

  const dayDiff = Math.round((startOfNow - startOfUpdated) / (24 * 60 * 60 * 1000));
  if (dayDiff === 0) return 'Updated today';
  if (dayDiff === 1) return 'Updated yesterday';

  const sameYear = updatedDate.getFullYear() === nowDate.getFullYear();
  const formatted = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(updatedDate);
  return `Updated ${formatted}`;
}
