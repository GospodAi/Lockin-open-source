import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  BarChart3,
  Dumbbell,
  Clock3,
  ChevronDown,
  ChevronUp,
  Edit3,
  Minus,
  Notebook as NotebookIcon,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { NotebookEntry } from '../types/workout';
import {
  computeThirtyDayStrengthProgress,
  formatKgNumber,
  formatNotebookUpdatedDate,
  formatWeightKg,
  getDefaultNotebookCategory,
  getPrioritizedNotebookCategories,
  parseWeightKg,
  WEIGHT_STEP_KG,
} from '../utils/notebookLogic';

interface NotebookViewProps {
  entries: NotebookEntry[];
  onProgress?: () => void;
  customCategories: string[];
  todayMuscles?: string[];
  todayWorkoutCompleted?: boolean;
  onAddCustomCategory: (categoryName: string) => Promise<void> | void;
  onCreateEntry: (
    category: string,
    machineName: string,
    weightKg: number,
    note: string,
    reps?: string,
    seat?: string
  ) => Promise<void> | void;
  onUpdateEntry: (
    entry: NotebookEntry,
    updates: { machineName: string; weightKg: number; note: string; reps?: string; seat?: string }
  ) => Promise<void> | void;
  onQuickAdjustWeight: (entry: NotebookEntry, deltaKg: number) => Promise<void> | void;
  onDeleteEntry: (entryId: string) => Promise<void> | void;
}

export const NotebookView: React.FC<NotebookViewProps> = ({
  entries,
  onProgress,
  customCategories,
  todayMuscles = [],
  todayWorkoutCompleted = false,
  onAddCustomCategory,
  onCreateEntry,
  onUpdateEntry,
  onQuickAdjustWeight,
  onDeleteEntry,
}) => {
  const { categories, todayCategoryKeys } = useMemo(
    () => getPrioritizedNotebookCategories(customCategories, entries, todayMuscles),
    [customCategories, entries, todayMuscles]
  );

  const hasManuallySelectedRef = useRef(false);
  const [selectedCategory, setSelectedCategory] = useState<string>(() =>
    getDefaultNotebookCategory(categories, todayMuscles)
  );

  const todayMusclesKey = todayMuscles
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean)
    .join('|');

  useEffect(() => {
    if (!hasManuallySelectedRef.current) {
      setSelectedCategory(getDefaultNotebookCategory(categories, todayMuscles));
    }
  }, [todayMusclesKey, categories]);

  const activeCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : getDefaultNotebookCategory(categories, todayMuscles);

  // Custom Category Inline Form
  const [addingCategory, setAddingCategory] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState('');

  // Add Machine / Exercise Inline Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [machineNameInput, setMachineNameInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [repsInput, setRepsInput] = useState('');
  const [seatInput, setSeatInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit Existing Entry State
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editMachineName, setEditMachineName] = useState('');
  const [editWeightInput, setEditWeightInput] = useState('');
  const [editRepsInput, setEditRepsInput] = useState('');
  const [editSeatInput, setEditSeatInput] = useState('');
  const [editNoteInput, setEditNoteInput] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Inline Tap-to-Type Weight State
  const [inlineEditEntryId, setInlineEditEntryId] = useState<string | null>(null);
  const [inlineWeightValue, setInlineWeightValue] = useState('');
  const inlineEditHandledRef = useRef(false);

  // 30-Day Strength Progress Breakdown Toggle
  const [progressExpanded, setProgressExpanded] = useState(false);
  const [search, setSearch] = useState('');

  const strengthSummary = useMemo(
    () => computeThirtyDayStrengthProgress(entries),
    [entries]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of entries) {
      const key = entry.category.trim().toLowerCase();
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [entries]);

  const categoryEntries = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matching = entries.filter(entry => term
      ? `${entry.machineName} ${entry.category}`.toLowerCase().includes(term)
      : entry.category.trim().toLowerCase() === activeCategory.trim().toLowerCase());
    // Keep exercise positions independent of weight updates and Firestore snapshot order.
    return matching.sort((a, b) =>
      a.machineName.localeCompare(b.machineName, undefined, { sensitivity: 'base', numeric: true })
      || a.id.localeCompare(b.id));
  }, [entries, activeCategory, search]);

  const handleSubmitCustomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customCategoryInput.trim().slice(0, 30);
    if (!clean) return;
    await onAddCustomCategory(clean);
    hasManuallySelectedRef.current = true;
    setSelectedCategory(clean);
    setCustomCategoryInput('');
    setAddingCategory(false);
  };

  const handleSubmitNewMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = machineNameInput.trim();
    if (!cleanName) {
      setFormError('Enter a machine or exercise name.');
      return;
    }
    const parsedWeight = parseWeightKg(weightInput);
    if (parsedWeight === null) {
      setFormError('Enter a valid weight in kg (e.g., 32.5).');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onCreateEntry(
        activeCategory,
        cleanName,
        parsedWeight,
        noteInput.trim(),
        repsInput.trim(),
        seatInput.trim()
      );
      setMachineNameInput('');
      setWeightInput('');
      setRepsInput('');
      setSeatInput('');
      setNoteInput('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save machine.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (entry: NotebookEntry) => {
    setInlineEditEntryId(null);
    setEditingEntryId(entry.id);
    setEditMachineName(entry.machineName);
    setEditWeightInput(String(entry.weightKg));
    setEditRepsInput(entry.reps || '');
    setEditSeatInput(entry.seat || '');
    setEditNoteInput(entry.note || '');
    setEditError(null);
  };

  const startInlineWeightEdit = (entry: NotebookEntry) => {
    inlineEditHandledRef.current = false;
    setEditingEntryId(null);
    setInlineEditEntryId(entry.id);
    setInlineWeightValue(String(entry.weightKg));
  };

  const cancelInlineWeightEdit = () => {
    inlineEditHandledRef.current = true;
    setInlineEditEntryId(null);
  };

  const commitInlineWeightEdit = async (entry: NotebookEntry) => {
    if (inlineEditHandledRef.current) return;
    inlineEditHandledRef.current = true;
    const parsed = parseWeightKg(inlineWeightValue);
    setInlineEditEntryId(null);
    if (parsed === null || parsed === entry.weightKg) return;
    await onUpdateEntry(entry, {
      machineName: entry.machineName,
      weightKg: parsed,
      reps: entry.reps || '',
      seat: entry.seat || '',
      note: entry.note || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent, entry: NotebookEntry) => {
    e.preventDefault();
    const cleanName = editMachineName.trim();
    if (!cleanName) {
      setEditError('Machine name is required.');
      return;
    }
    const parsedWeight = parseWeightKg(editWeightInput);
    if (parsedWeight === null) {
      setEditError('Enter a valid weight in kg.');
      return;
    }

    setEditError(null);
    await onUpdateEntry(entry, {
      machineName: cleanName,
      weightKg: parsedWeight,
      reps: editRepsInput.trim(),
      seat: editSeatInput.trim(),
      note: editNoteInput.trim(),
    });
    setEditingEntryId(null);
  };

  return (
    <section aria-label="Personal workout notebook" className="notebook-view space-y-5">
      <div className="notebook-header flex items-center justify-between gap-3">
        <div><h1 className="lockin-page-title">Notebook</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Your private weights, reps and machine settings.</p></div>
        {onProgress && <button type="button" className="notebook-progress-link shrink-0" onClick={onProgress}><BarChart3 size={18}/> Progress</button>}
      </div>
      {/* 30-Day Strength Gains Summary Card */}
      <div
        data-testid="notebook-strength-progress-card"
        className="notebook-strength-panel"
      >
        <button
          type="button"
          aria-expanded={progressExpanded}
          data-testid="notebook-strength-toggle-btn"
          onClick={() => setProgressExpanded((prev) => !prev)}
          className="notebook-summary-toggle w-full text-left flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="notebook-icon-tile"><TrendingUp size={19} aria-hidden="true" /></span>
              <h2 className="text-sm font-bold text-[var(--text-primary)] tracking-tight">30-day strength gains</h2>
            </div>
            {progressExpanded ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            )}
          </div>
          <div className="notebook-summary-metrics">
            <div className="min-w-0">
              <div data-testid="notebook-total-kg-gained" className="notebook-summary-value">
                {strengthSummary.totalNetKgGained > 0 ? '+' : ''}{formatKgNumber(strengthSummary.totalNetKgGained)} <span>kg</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">Positive weight increases</p>
            </div>
            <div className="notebook-summary-count">
              <strong>{strengthSummary.progressedMachines.length}</strong>
              <span>Exercises improved</span>
            </div>
          </div>
          <div className="notebook-summary-footer">
            {strengthSummary.topMover ? (
              <span data-testid="notebook-top-mover-badge" className="min-w-0 text-xs text-[var(--text-secondary)]">
                Top mover: <strong className="text-[var(--text-primary)] break-words">{strengthSummary.topMover.machineName}</strong>{' '}
                <strong className="text-[var(--status-green-text)] whitespace-nowrap">+{formatKgNumber(strengthSummary.topMover.gainKg)} kg</strong>
              </span>
            ) : (
              <span data-testid="notebook-top-mover-empty" className="text-xs text-[var(--text-muted)]">Your increases will appear here.</span>
            )}
            <span className="text-xs font-semibold text-[var(--accent-text)] shrink-0">{progressExpanded ? 'Hide' : 'Breakdown'}</span>
          </div>
        </button>

        {progressExpanded && (
          <div
            data-testid="notebook-strength-breakdown"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 px-4 py-3 space-y-2"
          >
            {strengthSummary.progressedMachines.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-1">
                No positive weight increases logged in the last 30 days yet.
              </p>
            ) : (
              strengthSummary.progressedMachines.map((item) => (
                <div
                  key={item.entryId}
                  data-testid={`notebook-progress-row-${item.entryId}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {item.machineName}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                      {formatWeightKg(item.startWeight)} → {formatWeightKg(item.currentWeight)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300 tabular-nums whitespace-nowrap [[data-theme=daylight]_&]:border-emerald-600/40 [[data-theme=daylight]_&]:bg-emerald-500/15 [[data-theme=daylight]_&]:text-emerald-800">
                    +{formatKgNumber(item.gainKg)} kg
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Category Selector Card */}
      <div className="notebook-filter-panel">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="notebook-icon-tile">
              <NotebookIcon className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
                Exercises
              </h2>
            </div>
          </div>
          <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums whitespace-nowrap">
            {entries.length} {entries.length === 1 ? 'machine' : 'machines'}
          </span>
        </div>

        <div className="notebook-search mt-4">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search any exercise or muscle" aria-label="Search exercises" />
          {search && <button type="button" aria-label="Clear exercise search" onClick={() => setSearch('')} className="p-2"><X size={15}/></button>}
        </div>
        {/* Clickable Muscle Category Pills + Custom Category Trigger */}
        <div
          role="tablist"
          aria-label="Muscle categories"
          className="mt-3.5 flex flex-wrap items-center gap-2"
        >
          {categories.map((category) => {
            const catKey = category.toLowerCase();
            const isActive = catKey === activeCategory.toLowerCase();
            const isTodayMuscle = todayCategoryKeys.has(catKey);
            const count = categoryCounts[catKey] || 0;

            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`notebook-category-pill-${catKey}`}
                data-today-muscle={isTodayMuscle ? 'true' : undefined}
                data-today-status={
                  isTodayMuscle ? (todayWorkoutCompleted ? 'completed' : 'active') : undefined
                }
                onClick={() => {
                  hasManuallySelectedRef.current = true;
                  setSelectedCategory(category);
                  setSearch('');
                  setEditingEntryId(null);
                  setInlineEditEntryId(null);
                }}
                className="notebook-category-pill"
              >
                {isTodayMuscle && <span className="notebook-category-dot" role="img" aria-label={todayWorkoutCompleted ? "Workout completed" : "Today’s workout"} />}
                <span>{category}</span>
                {count > 0 && (
                  <span
                    className="notebook-category-count"
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}

          {!addingCategory ? (
            <button
              type="button"
              onClick={() => setAddingCategory(true)}
              data-testid="notebook-add-custom-category-btn"
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-dashed border-[var(--border-strong)] bg-transparent px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Custom</span>
            </button>
          ) : (
            <form
              onSubmit={(e) => void handleSubmitCustomCategory(e)}
              className="flex items-center gap-1.5 shrink-0"
            >
              <label htmlFor="notebook-custom-category-input" className="sr-only">
                Custom category name
              </label>
              <input
                id="notebook-custom-category-input"
                data-testid="notebook-custom-category-input"
                type="text"
                value={customCategoryInput}
                onChange={(e) => setCustomCategoryInput(e.target.value)}
                placeholder="e.g. Forearms"
                maxLength={30}
                autoFocus
                className="h-[42px] w-32 rounded-xl border border-[var(--accent)] bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="submit"
                data-testid="notebook-save-custom-category-btn"
                aria-label="Save custom category"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl font-bold"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Cancel custom category"
                onClick={() => {
                  setAddingCategory(false);
                  setCustomCategoryInput('');
                }}
                className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Category Subheader + Add Machine Trigger */}
      <div className="notebook-list-heading flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2">
          <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">{search.trim() ? 'Search results' : activeCategory}</h3>
          <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            {categoryEntries.length} {categoryEntries.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {!showAddForm && (
          <button
            type="button"
            onClick={() => {
              setShowAddForm(true);
              setSearch('');
              setFormError(null);
            }}
            data-testid="notebook-add-machine-btn"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:brightness-105 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Add exercise</span>
          </button>
        )}
      </div>

      {/* Add Machine / Exercise Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleSubmitNewMachine(e)}
          data-testid="notebook-add-form"
          className="notebook-form rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              Add {activeCategory} Machine / Exercise
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
              aria-label="Close add machine form"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3">
            <div>
              <label
                htmlFor="notebook-machine-name"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                Machine or Exercise
              </label>
              <input
                id="notebook-machine-name"
                data-testid="notebook-machine-name-input"
                type="text"
                value={machineNameInput}
                onChange={(e) => setMachineNameInput(e.target.value)}
                placeholder="e.g., Leg Press, Ab Crunch Machine"
                maxLength={60}
                autoFocus
                className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="notebook-weight-kg"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                Weight (kg)
              </label>
              <input
                id="notebook-weight-kg"
                data-testid="notebook-weight-input"
                type="number"
                inputMode="decimal"
                step="0.5"
                min="0"
                max="2000"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="e.g., 32.5"
                className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 font-mono text-sm font-bold text-[var(--text-primary)] placeholder-[var(--text-muted)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="notebook-reps"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                Reps (optional)
              </label>
              <input
                id="notebook-reps"
                data-testid="notebook-reps-input"
                type="text"
                value={repsInput}
                onChange={(e) => setRepsInput(e.target.value)}
                placeholder="e.g., 3×12"
                maxLength={30}
                className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="notebook-seat"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                Seat (optional)
              </label>
              <input
                id="notebook-seat"
                data-testid="notebook-seat-input"
                type="text"
                value={seatInput}
                onChange={(e) => setSeatInput(e.target.value)}
                placeholder="e.g., Seat 4"
                maxLength={30}
                className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="notebook-note"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
            >
              Short Note (optional)
            </label>
            <input
              id="notebook-note"
              data-testid="notebook-note-input"
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="e.g., Slow eccentric"
              maxLength={100}
              className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-[var(--status-red-text)]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="notebook-save-machine-btn"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold hover:brightness-105 disabled:opacity-60"
            >
              <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>{submitting ? 'Saving...' : 'Save Weight'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Machine Cards List */}
      {categoryEntries.length === 0 ? (
        <div
          data-testid="notebook-empty-state"
          className="notebook-empty rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center space-y-2"
        >
          <span className="notebook-empty-icon"><Dumbbell size={23} aria-hidden="true" /></span>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {search.trim() ? 'No matching exercises' : `No ${activeCategory} machines logged yet`}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {search.trim() ? 'Try another exercise or muscle name.' : 'Save your working kg and machine settings so you never forget where you left off.'}
          </p>
        </div>
      ) : (
        <div className="notebook-entry-list">
          {categoryEntries.map((entry) => {
            const isEditing = editingEntryId === entry.id;
            const updatedLabel = formatNotebookUpdatedDate(entry.updatedAtMs);

            if (isEditing) {
              return (
                <form
                  key={entry.id}
                  onSubmit={(e) => void handleSaveEdit(e, entry)}
                  data-testid={`notebook-edit-form-${entry.id}`}
                  className="notebook-form rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2.5">
                    <div>
                      <label
                        htmlFor={`edit-name-${entry.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
                      >
                        Machine / Exercise
                      </label>
                      <input
                        id={`edit-name-${entry.id}`}
                        data-testid={`notebook-edit-name-${entry.id}`}
                        type="text"
                        value={editMachineName}
                        onChange={(e) => setEditMachineName(e.target.value)}
                        maxLength={60}
                        autoFocus
                        className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-weight-${entry.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
                      >
                        Weight (kg)
                      </label>
                      <input
                        id={`edit-weight-${entry.id}`}
                        data-testid={`notebook-edit-weight-${entry.id}`}
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0"
                        max="2000"
                        value={editWeightInput}
                        onChange={(e) => setEditWeightInput(e.target.value)}
                        className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor={`edit-reps-${entry.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
                      >
                        Reps
                      </label>
                      <input
                        id={`edit-reps-${entry.id}`}
                        data-testid={`notebook-edit-reps-${entry.id}`}
                        type="text"
                        value={editRepsInput}
                        onChange={(e) => setEditRepsInput(e.target.value)}
                        placeholder="e.g., 3×12"
                        maxLength={30}
                        className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-seat-${entry.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
                      >
                        Seat
                      </label>
                      <input
                        id={`edit-seat-${entry.id}`}
                        data-testid={`notebook-edit-seat-${entry.id}`}
                        type="text"
                        value={editSeatInput}
                        onChange={(e) => setEditSeatInput(e.target.value)}
                        placeholder="e.g., Seat 4"
                        maxLength={30}
                        className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor={`edit-note-${entry.id}`}
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1"
                    >
                      Note
                    </label>
                    <input
                      id={`edit-note-${entry.id}`}
                      data-testid={`notebook-edit-note-${entry.id}`}
                      type="text"
                      value={editNoteInput}
                      onChange={(e) => setEditNoteInput(e.target.value)}
                      placeholder="Short machine cue..."
                      maxLength={100}
                      className="h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  {editError && (
                    <p role="alert" className="text-xs font-medium text-[var(--status-red-text)]">
                      {editError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingEntryId(null)}
                      className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      data-testid={`notebook-save-edit-${entry.id}`}
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-4 text-xs font-bold"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                      <span>Save</span>
                    </button>
                  </div>
                </form>
              );
            }

            const hasPreviousWeight =
              typeof entry.previousWeight === 'number' &&
              Number.isFinite(entry.previousWeight) &&
              entry.previousWeight !== entry.weightKg;
            const isInlineEditing = inlineEditEntryId === entry.id;

            return (
              <article
                key={entry.id}
                data-testid={`notebook-entry-card-${entry.id}`}
                className="notebook-entry"
              >
                <div className="notebook-entry-head">
                  <span className="notebook-icon-tile notebook-exercise-icon"><Dumbbell size={19} aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <h4 className="notebook-exercise-name text-[var(--text-primary)] break-words">
                      {entry.machineName}
                    </h4>
                    {hasPreviousWeight && (
                      <p
                        data-testid={`notebook-entry-prev-weight-${entry.id}`}
                        className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums"
                      >
                        Prev: {formatWeightKg(entry.previousWeight!)}
                      </p>
                    )}
                    {entry.note && (
                      <p
                        data-testid={`notebook-entry-note-${entry.id}`}
                        className="mt-1 text-xs font-medium text-[var(--text-secondary)] break-words"
                      >
                        {entry.note}
                      </p>
                    )}
                    <p
                      data-testid={`notebook-entry-updated-${entry.id}`}
                      className="notebook-updated mt-1 text-[11px] font-medium text-[var(--text-muted)] tabular-nums"
                    >
                      <Clock3 size={12} aria-hidden="true" /> {updatedLabel}
                    </p>
                  </div>

                  <div className="notebook-weight-area">
                    {isInlineEditing ? (
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0"
                        max="2000"
                        autoFocus
                        aria-label={`Edit ${entry.machineName} weight in kg`}
                        data-testid={`notebook-inline-weight-input-${entry.id}`}
                        value={inlineWeightValue}
                        onChange={(e) => setInlineWeightValue(e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitInlineWeightEdit(entry);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            cancelInlineWeightEdit();
                          }
                        }}
                        onBlur={() => {
                          void commitInlineWeightEdit(entry);
                        }}
                        className="h-[38px] w-24 shrink-0 rounded-xl border border-[var(--accent)] bg-[var(--bg-inset)] px-2.5 text-right font-mono text-base font-extrabold text-[var(--text-primary)] tabular-nums focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => startInlineWeightEdit(entry)}
                        data-testid={`notebook-weight-badge-${entry.id}`}
                        aria-label={`Tap to edit ${entry.machineName} weight (${formatWeightKg(entry.weightKg)})`}
                        title="Tap to type weight"
                        className="notebook-weight-badge"
                      >
                        {formatKgNumber(entry.weightKg)} <span>kg</span>
                      </button>
                    )}
                  </div>
                </div>

                {(entry.reps?.trim() || entry.seat?.trim()) && (
                  <div className="notebook-detail-row">
                    {entry.reps && entry.reps.trim() && (
                      <span
                        data-testid={`notebook-entry-reps-${entry.id}`}
                        className="notebook-detail-chip"
                      >
                        <span className="notebook-chip-label">Reps</span> {entry.reps.trim()}
                      </span>
                    )}
                    {entry.seat && entry.seat.trim() && (
                      <span
                        data-testid={`notebook-entry-seat-${entry.id}`}
                        className="notebook-detail-chip"
                      >
                        <span className="notebook-chip-label">Seat</span> {entry.seat.trim()}
                      </span>
                    )}

                  </div>
                )}
                <div className="notebook-card-actions">
                  <div className="notebook-weight-stepper">
                    <button
                      type="button"
                      onClick={() => void onQuickAdjustWeight(entry, -WEIGHT_STEP_KG)}
                      disabled={entry.weightKg <= 0}
                      data-testid={`notebook-minus-btn-${entry.id}`}
                      aria-label={`Decrease ${entry.machineName} weight by 2.5 kg`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors tabular-nums whitespace-nowrap"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                      <span>2.5 kg</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onQuickAdjustWeight(entry, -1)}
                      disabled={entry.weightKg <= 0}
                      data-testid={`notebook-minus-1-btn-${entry.id}`}
                      aria-label={`Decrease ${entry.machineName} weight by 1 kg`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors tabular-nums whitespace-nowrap"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                      <span>1 kg</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onQuickAdjustWeight(entry, 1)}
                      data-testid={`notebook-plus-1-btn-${entry.id}`}
                      aria-label={`Increase ${entry.machineName} weight by 1 kg`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold text-[var(--accent-text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors tabular-nums whitespace-nowrap"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>1 kg</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onQuickAdjustWeight(entry, WEIGHT_STEP_KG)}
                      data-testid={`notebook-plus-btn-${entry.id}`}
                      aria-label={`Increase ${entry.machineName} weight by 2.5 kg`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold text-[var(--accent-text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors tabular-nums whitespace-nowrap"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>2.5 kg</span>
                    </button>
                  </div>

                  <div className="notebook-edit-actions">
                    <button
                      type="button"
                      onClick={() => startEditing(entry)}
                      data-testid={`notebook-edit-btn-${entry.id}`}
                      aria-label={`Edit ${entry.machineName}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteEntry(entry.id)}
                      data-testid={`notebook-delete-btn-${entry.id}`}
                      aria-label={`Delete ${entry.machineName}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[#FF3B30]/50 hover:text-[var(--status-red-text)] transition-colors"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <ExerciseHistory entry={entry} />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

function ExerciseHistory({ entry }: { entry: NotebookEntry }) {
  const values = (Array.isArray(entry.weightHistory) ? entry.weightHistory : [])
    .filter(point => point && typeof point.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(point.date) && Number.isFinite(point.weight) && point.weight >= 0)
    .slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  if (!values.length) return null;
  const max = Math.max(1, ...values.map(point => point.weight));
  return <details className="notebook-history">
    <summary className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
      <span className="flex items-center gap-2 text-sm font-medium"><TrendingUp size={16}/> Weight history</span>
      <span className="text-xs text-[var(--text-muted)]">Last {values.length} records <ChevronDown className="inline h-4 w-4"/></span>
    </summary>
    <div className="grid gap-1.5 items-end mt-2" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }} role="img" aria-label={values.map(point => `${point.date}: ${formatWeightKg(point.weight)}`).join(', ')}>
      {values.map((point, index) => <div key={`${point.date}-${index}`} className="min-w-0 text-center">
        <p className="text-[10px] sm:text-xs font-semibold tabular-nums truncate" title={formatWeightKg(point.weight)}>{formatKgNumber(point.weight)}</p>
        <div className="h-20 flex items-end justify-center mt-1 border-b border-[var(--border-subtle)]">
          <div className="w-full max-w-[34px] rounded-t-md bg-[var(--accent)]" style={{ height: `${point.weight / max * 100}%`, opacity: index === values.length - 1 ? 1 : .45 }}/>
        </div>
        <p className="text-[9px] sm:text-xs text-[var(--text-muted)] truncate mt-1" title={point.date}>{point.date.slice(5, 10)}</p>
      </div>)}
    </div>
    <p className="text-xs mt-2 text-[var(--text-muted)]">Recorded weight (kg)</p>
  </details>;
}
