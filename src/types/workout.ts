export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type SessionStatus =
  | 'unscheduled'
  | 'proposed'
  | 'counter_proposed'
  | 'locked_in'
  | 'completed';

export type LivePingType = 'idle' | 'on_my_way' | 'late_10' | 'at_gym' | 'done';

export type ActivityType =
  | 'proposed'
  | 'counter_proposed'
  | 'locked_in'
  | 'ping'
  | 'nudge'
  | 'completed'
  | 'repeated_week'
  | 'joined_squad'
  | 'bailed';

export interface ExerciseItem {
  id: string;
  name: string;
  done: boolean;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  muscles: string[];
  exercises: string[];
}

export interface DaySession {
  dayKey: DayKey;
  squadId: string;
  weekId: string;
  status: SessionStatus;
  muscles: string[];
  time: string;
  exercises: ExerciseItem[];
  proposedBy: string;
  proposedByName: string;
  lastActionBy: string;
  lastActionByName: string;
  note: string;
  confirmedBy: string[];
  isSolo?: boolean;
  isRestDay?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SquadMember {
  uid: string;
  displayName: string;
  photoURL: string;
  role: 'owner' | 'member';
  liveStatus: LivePingType;
  liveStatusDayKey: string;
  liveStatusUpdatedAtMs?: number;
  statusUpdatedAt?: number;
  bailCount?: number;
  fcmToken?: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface Squad {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  memberIds: string[];
  customMuscles: string[];
  templates?: WorkoutTemplate[];
  streakCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeekDoc {
  weekId: string;
  squadId: string;
  completedMusclesOverride: string[];
  updatedAt?: unknown;
}

export interface ActivityItem {
  id: string;
  squadId: string;
  actorId: string;
  actorName: string;
  type: ActivityType;
  message: string;
  dayKey: string;
  readBy: string[];
  createdAtMs: number;
  createdAt?: unknown;
}

export type ThemeMode = 'obsidian' | 'carbon' | 'daylight';

export type AccentColor = 'emerald' | 'blue' | 'crimson' | 'volt' | 'stealth';

export type CardDensity = 'standard' | 'compact';

export interface UserAppearance {
  themeMode: ThemeMode;
  accentColor: AccentColor;
  cardDensity: CardDensity;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  nickname: string;
  avatarUrl: string;
  squadId: string;
  themeMode?: ThemeMode;
  accentColor?: AccentColor;
  cardDensity?: CardDensity;
  fcmToken?: string;
  fcmTokenUpdatedAt?: unknown;
  bailCount?: number;
  notebookCustomCategories?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotebookWeightHistoryEntry {
  weight: number;
  date: string;
}

export interface NotebookEntry {
  id: string;
  uid: string;
  category: string;
  machineName: string;
  weightKg: number;
  previousWeight?: number;
  weightHistory?: NotebookWeightHistoryEntry[];
  reps?: string;
  seat?: string;
  note: string;
  updatedAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MuscleState = 'neutral' | 'pending' | 'completed';

export interface MuscleTrackerEntry {
  name: string;
  isCustom: boolean;
  count: number;
  state: MuscleState;
}

export interface MuscleTrackerSummary {
  entries: MuscleTrackerEntry[];
  hitCount: number;
  targetCount: number;
}
