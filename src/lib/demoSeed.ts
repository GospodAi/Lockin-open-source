import type {
  ActivityItem,
  DayKey,
  DaySession,
  NotebookEntry,
  Squad,
  SquadMember,
  UserAppearance,
  WeekDoc,
} from '../types/workout';
import { DEFAULT_APPEARANCE } from '../utils/appearance';
import { formatNotebookIsoDate } from '../utils/notebookLogic';
import {
  getDateForDayInWeek,
  getMondayOfWeek,
  getPreviousWeekId,
  getTodayDayKey,
} from '../utils/scheduleLogic';

export interface DemoStoreState {
  activeUserId: string;
  squad: Squad;
  members: SquadMember[];
  appearanceByUserId?: Record<string, UserAppearance>;
  notebookEntriesByUserId?: Record<string, NotebookEntry[]>;
  notebookCustomCategoriesByUserId?: Record<string, string[]>;
  weeks: Record<string, WeekDoc>;
  daysByWeek: Record<string, Partial<Record<DayKey, DaySession>>>;
  activities: ActivityItem[];
}

export function buildInitialDemoState(referenceDate: Date = new Date()): DemoStoreState {
  const currentWeekId = getMondayOfWeek(referenceDate);
  const prevWeekId = getPreviousWeekId(currentWeekId);
  const twoWeeksAgoId = getPreviousWeekId(prevWeekId);
  const threeWeeksAgoId = getPreviousWeekId(twoWeeksAgoId);
  const fourWeeksAgoId = getPreviousWeekId(threeWeeksAgoId);
  const todayKey = getTodayDayKey(referenceDate);
  const now = referenceDate.getTime();

  const squadId = 'demo_squad_iron';
  const rokUid = 'demo_user_rok';
  const alexUid = 'demo_user_alex';

  const squad: Squad = {
    id: squadId,
    name: 'Iron Duo',
    inviteCode: 'LCK742',
    createdBy: rokUid,
    memberIds: [rokUid, alexUid],
    customMuscles: ['Calves'],
    templates: [
      {
        id: 'tpl_push',
        name: 'Push Day',
        muscles: ['Chest', 'Shoulders', 'Triceps'],
        exercises: ['Incline DB Press', 'Cable Flyes', 'Rope Pushdowns'],
      },
      {
        id: 'tpl_pull',
        name: 'Pull Day',
        muscles: ['Back', 'Biceps'],
        exercises: ['Weighted Pull-Ups', 'Chest-Supported Row', 'Incline Hammer Curls'],
      },
    ],
    streakCount: 4,
  };

  const demoJoinedAtMs = getDateForDayInWeek(fourWeeksAgoId, 'mon').getTime();

  const members: SquadMember[] = [
    {
      uid: rokUid,
      displayName: 'Rok',
      photoURL: '',
      role: 'owner',
      liveStatus: 'idle',
      liveStatusDayKey: todayKey,
      statusUpdatedAt: 0,
      bailCount: 0,
      joinedAt: demoJoinedAtMs,
    },
    {
      uid: alexUid,
      displayName: 'Alex',
      photoURL: '',
      role: 'member',
      liveStatus: 'on_my_way',
      liveStatusDayKey: todayKey,
      liveStatusUpdatedAtMs: now - 4 * 60 * 1000,
      statusUpdatedAt: now - 4 * 60 * 1000,
      bailCount: 1,
      joinedAt: demoJoinedAtMs,
    },
  ];

  const currentDays: Partial<Record<DayKey, DaySession>> = {
    mon: {
      dayKey: 'mon',
      squadId,
      weekId: currentWeekId,
      status: 'completed',
      muscles: ['Chest', 'Triceps'],
      time: '17:30',
      exercises: [
        { id: 'mon_1', name: 'Incline DB Press', done: true },
        { id: 'mon_2', name: 'Cable Flyes', done: true },
        { id: 'mon_3', name: 'Rope Pushdowns', done: true },
      ],
      proposedBy: rokUid,
      proposedByName: 'Rok',
      lastActionBy: rokUid,
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: [rokUid, alexUid],
    },
    tue: {
      dayKey: 'tue',
      squadId,
      weekId: currentWeekId,
      status: 'completed',
      muscles: ['Back', 'Biceps'],
      time: '18:00',
      exercises: [
        { id: 'tue_1', name: 'Weighted Pull-Ups', done: true },
        { id: 'tue_2', name: 'Chest-Supported Row', done: true },
        { id: 'tue_3', name: 'Incline Hammer Curls', done: true },
      ],
      proposedBy: alexUid,
      proposedByName: 'Alex',
      lastActionBy: alexUid,
      lastActionByName: 'Alex',
      note: '',
      confirmedBy: [rokUid, alexUid],
    },
    thu: {
      dayKey: 'thu',
      squadId,
      weekId: currentWeekId,
      status: 'counter_proposed',
      muscles: ['Shoulders', 'Abs'],
      time: '18:15',
      exercises: [
        { id: 'thu_1', name: 'Seated DB Overhead Press', done: false },
        { id: 'thu_2', name: 'Cable Lateral Raises', done: false },
        { id: 'thu_3', name: 'Hanging Leg Raises', done: false },
      ],
      proposedBy: rokUid,
      proposedByName: 'Rok',
      lastActionBy: alexUid,
      lastActionByName: 'Alex',
      note: 'Running 15 min late from work today',
      confirmedBy: [alexUid],
    },
    fri: {
      dayKey: 'fri',
      squadId,
      weekId: currentWeekId,
      status: 'proposed',
      muscles: ['Chest', 'Biceps'],
      time: '17:00',
      exercises: [
        { id: 'fri_1', name: 'Flat Bench Press', done: false },
        { id: 'fri_2', name: 'Preacher Curls', done: false },
      ],
      proposedBy: alexUid,
      proposedByName: 'Alex',
      lastActionBy: alexUid,
      lastActionByName: 'Alex',
      note: '',
      confirmedBy: [alexUid],
    },
  };

  // Ensure Today is Locked In so the gym-floor live status pings & checklist are immediately showcased
  currentDays[todayKey] = {
    dayKey: todayKey,
    squadId,
    weekId: currentWeekId,
    status: 'locked_in',
    muscles: ['Legs', 'Calves'],
    time: '17:30',
    exercises: [
      { id: `${todayKey}_1`, name: 'Hack Squat', done: true },
      { id: `${todayKey}_2`, name: 'Romanian Deadlift', done: false },
      { id: `${todayKey}_3`, name: 'Seated Calf Raise', done: false },
    ],
    proposedBy: rokUid,
    proposedByName: 'Rok',
    lastActionBy: alexUid,
    lastActionByName: 'Alex',
    note: '',
    confirmedBy: [rokUid, alexUid],
  };

  const prevDays: Partial<Record<DayKey, DaySession>> = {
    mon: {
      dayKey: 'mon',
      squadId,
      weekId: prevWeekId,
      status: 'completed',
      muscles: ['Chest', 'Triceps'],
      time: '17:30',
      exercises: [
        { id: 'pmon_1', name: 'Incline DB Press', done: true },
        { id: 'pmon_2', name: 'Cable Flyes', done: true },
        { id: 'pmon_3', name: 'Rope Pushdowns', done: true },
      ],
      proposedBy: rokUid,
      proposedByName: 'Rok',
      lastActionBy: rokUid,
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: [rokUid, alexUid],
    },
    wed: {
      dayKey: 'wed',
      squadId,
      weekId: prevWeekId,
      status: 'completed',
      muscles: ['Back', 'Biceps'],
      time: '18:00',
      exercises: [
        { id: 'pwed_1', name: 'Lat Pulldown', done: true },
        { id: 'pwed_2', name: 'Barbell Row', done: true },
        { id: 'pwed_3', name: 'EZ-Bar Curls', done: true },
      ],
      proposedBy: alexUid,
      proposedByName: 'Alex',
      lastActionBy: alexUid,
      lastActionByName: 'Alex',
      note: '',
      confirmedBy: [rokUid, alexUid],
    },
    fri: {
      dayKey: 'fri',
      squadId,
      weekId: prevWeekId,
      status: 'completed',
      muscles: ['Legs', 'Shoulders'],
      time: '17:30',
      exercises: [
        { id: 'pfri_1', name: 'Back Squat', done: true },
        { id: 'pfri_2', name: 'Lateral Raises', done: true },
      ],
      proposedBy: rokUid,
      proposedByName: 'Rok',
      lastActionBy: rokUid,
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: [rokUid, alexUid],
    },
    thu: {
      dayKey: 'thu',
      squadId,
      weekId: prevWeekId,
      status: 'unscheduled',
      isRestDay: true,
      muscles: [],
      time: '17:30',
      exercises: [],
      proposedBy: alexUid,
      proposedByName: 'Alex',
      lastActionBy: alexUid,
      lastActionByName: 'Alex',
      note: '',
      confirmedBy: [],
    },
    sun: {
      dayKey: 'sun',
      squadId,
      weekId: prevWeekId,
      status: 'unscheduled',
      isRestDay: true,
      muscles: [],
      time: '17:30',
      exercises: [],
      proposedBy: rokUid,
      proposedByName: 'Rok',
      lastActionBy: rokUid,
      lastActionByName: 'Rok',
      note: '',
      confirmedBy: [],
    },
  };

  const makeSeedCompleted = (
    weekId: string,
    dayKey: DayKey,
    muscles: string[],
    confirmedBy: string[],
    opts?: { isSolo?: boolean; byUid?: string; byName?: string }
  ): DaySession => ({
    dayKey,
    squadId,
    weekId,
    status: 'completed',
    muscles,
    time: '17:30',
    exercises: [],
    proposedBy: opts?.byUid ?? rokUid,
    proposedByName: opts?.byName ?? 'Rok',
    lastActionBy: opts?.byUid ?? rokUid,
    lastActionByName: opts?.byName ?? 'Rok',
    note: '',
    confirmedBy,
    isSolo: opts?.isSolo,
  });

  const twoWeeksAgoDays: Partial<Record<DayKey, DaySession>> = {
    mon: makeSeedCompleted(twoWeeksAgoId, 'mon', ['Chest', 'Triceps'], [rokUid, alexUid]),
    tue: makeSeedCompleted(twoWeeksAgoId, 'tue', ['Back', 'Biceps'], [rokUid], { isSolo: true }),
    thu: makeSeedCompleted(twoWeeksAgoId, 'thu', ['Legs'], [rokUid, alexUid], {
      byUid: alexUid,
      byName: 'Alex',
    }),
    sat: makeSeedCompleted(twoWeeksAgoId, 'sat', ['Shoulders', 'Abs'], [rokUid, alexUid]),
  };

  const threeWeeksAgoDays: Partial<Record<DayKey, DaySession>> = {
    tue: makeSeedCompleted(threeWeeksAgoId, 'tue', ['Chest', 'Shoulders'], [rokUid, alexUid]),
    thu: makeSeedCompleted(threeWeeksAgoId, 'thu', ['Back', 'Biceps'], [rokUid, alexUid], {
      byUid: alexUid,
      byName: 'Alex',
    }),
    sat: makeSeedCompleted(threeWeeksAgoId, 'sat', ['Legs'], [rokUid], { isSolo: true }),
  };

  const fourWeeksAgoDays: Partial<Record<DayKey, DaySession>> = {
    wed: makeSeedCompleted(fourWeeksAgoId, 'wed', ['Chest', 'Triceps'], [rokUid, alexUid]),
    fri: makeSeedCompleted(fourWeeksAgoId, 'fri', ['Back', 'Legs'], [rokUid, alexUid], {
      byUid: alexUid,
      byName: 'Alex',
    }),
    sun: makeSeedCompleted(fourWeeksAgoId, 'sun', ['Shoulders'], [rokUid], { isSolo: true }),
  };

  const activities: ActivityItem[] = [
    {
      id: 'act_1',
      squadId,
      actorId: alexUid,
      actorName: 'Alex',
      type: 'ping',
      message: 'Alex is On My Way',
      dayKey: todayKey,
      readBy: [alexUid],
      createdAtMs: now - 4 * 60 * 1000,
    },
    {
      id: 'act_2',
      squadId,
      actorId: alexUid,
      actorName: 'Alex',
      type: 'locked_in',
      message: `Alex locked in Today at 17:30 (Legs + Calves)`,
      dayKey: todayKey,
      readBy: [alexUid],
      createdAtMs: now - 42 * 60 * 1000,
    },
    {
      id: 'act_3',
      squadId,
      actorId: alexUid,
      actorName: 'Alex',
      type: 'counter_proposed',
      message: 'Alex suggested 18:15 for Thursday ("Running 15 min late from work today")',
      dayKey: 'thu',
      readBy: [rokUid, alexUid],
      createdAtMs: now - 3 * 3600 * 1000,
    },
    {
      id: 'act_4',
      squadId,
      actorId: alexUid,
      actorName: 'Alex',
      type: 'proposed',
      message: 'Alex proposed Chest + Biceps for Friday at 17:00',
      dayKey: 'fri',
      readBy: [rokUid, alexUid],
      createdAtMs: now - 6 * 3600 * 1000,
    },
    {
      id: 'act_5',
      squadId,
      actorId: rokUid,
      actorName: 'Rok',
      type: 'completed',
      message: 'Rok marked Monday workout complete (Chest + Triceps)',
      dayKey: 'mon',
      readBy: [rokUid, alexUid],
      createdAtMs: now - 48 * 3600 * 1000,
    },
    {
      id: 'act_6',
      squadId,
      actorId: rokUid,
      actorName: 'Rok',
      type: 'proposed',
      message: "Rok cancelled Tuesday's workout",
      dayKey: 'tue',
      readBy: [rokUid, alexUid],
      createdAtMs: getDateForDayInWeek(prevWeekId, 'tue').getTime() + 14 * 3600 * 1000,
    },
    {
      id: 'act_7',
      squadId,
      actorId: alexUid,
      actorName: 'Alex',
      type: 'bailed',
      message: "Alex bailed on Wednesday's workout!",
      dayKey: 'wed',
      readBy: [rokUid, alexUid],
      createdAtMs: getDateForDayInWeek(twoWeeksAgoId, 'wed').getTime() + 16 * 3600 * 1000,
    },
  ];

  return {
    activeUserId: rokUid,
    squad,
    members,
    appearanceByUserId: {
      [rokUid]: { ...DEFAULT_APPEARANCE },
      [alexUid]: { ...DEFAULT_APPEARANCE },
    },
    notebookEntriesByUserId: {
      [rokUid]: [
        {
          id: 'nb_rok_1',
          uid: rokUid,
          category: 'Chest',
          machineName: 'Incline Chest Press Machine',
          weightKg: 72.5,
          previousWeight: 70,
          weightHistory: [
            {
              weight: 65,
              date: formatNotebookIsoDate(new Date(now - 24 * 24 * 3600 * 1000)),
            },
            {
              weight: 70,
              date: formatNotebookIsoDate(new Date(now - 10 * 24 * 3600 * 1000)),
            },
            {
              weight: 72.5,
              date: formatNotebookIsoDate(new Date(now - 24 * 3600 * 1000)),
            },
          ],
          reps: '3×10',
          seat: 'Seat 4',
          note: 'Slow eccentric',
          updatedAtMs: now - 24 * 3600 * 1000,
        },
        {
          id: 'nb_rok_2',
          uid: rokUid,
          category: 'Chest',
          machineName: 'Pec Deck Fly',
          weightKg: 57.5,
          previousWeight: 55,
          reps: '3×12',
          seat: 'Pin 3',
          note: '',
          updatedAtMs: now - 3 * 24 * 3600 * 1000,
        },
        {
          id: 'nb_rok_3',
          uid: rokUid,
          category: 'Legs',
          machineName: 'Hack Squat',
          weightKg: 130,
          previousWeight: 125,
          weightHistory: [
            {
              weight: 120,
              date: formatNotebookIsoDate(new Date(now - 21 * 24 * 3600 * 1000)),
            },
            {
              weight: 125,
              date: formatNotebookIsoDate(new Date(now - 9 * 24 * 3600 * 1000)),
            },
            {
              weight: 130,
              date: formatNotebookIsoDate(new Date(now - 2 * 3600 * 1000)),
            },
          ],
          reps: '4×8',
          seat: 'Pin 2',
          note: 'Narrow stance',
          updatedAtMs: now - 2 * 3600 * 1000,
        },
        {
          id: 'nb_rok_4',
          uid: rokUid,
          category: 'Back',
          machineName: 'Lat Pulldown',
          weightKg: 67.5,
          previousWeight: 62.5,
          weightHistory: [
            {
              weight: 62.5,
              date: formatNotebookIsoDate(new Date(now - 18 * 24 * 3600 * 1000)),
            },
            {
              weight: 67.5,
              date: formatNotebookIsoDate(new Date(now - 5 * 24 * 3600 * 1000)),
            },
          ],
          reps: '3×10',
          seat: 'Pad 4',
          note: 'Wide mag grip',
          updatedAtMs: now - 5 * 24 * 3600 * 1000,
        },
      ],
      [alexUid]: [
        {
          id: 'nb_alex_1',
          uid: alexUid,
          category: 'Chest',
          machineName: 'Seated Cable Fly',
          weightKg: 27.5,
          weightHistory: [
            {
              weight: 25,
              date: formatNotebookIsoDate(new Date(now - 15 * 24 * 3600 * 1000)),
            },
            {
              weight: 27.5,
              date: formatNotebookIsoDate(new Date(now - 2 * 24 * 3600 * 1000)),
            },
          ],
          reps: '3×12',
          seat: 'Pulley 6',
          note: 'Per side',
          updatedAtMs: now - 2 * 24 * 3600 * 1000,
        },
      ],
    },
    notebookCustomCategoriesByUserId: {
      [rokUid]: ['Calves'],
      [alexUid]: [],
    },
    weeks: {
      [currentWeekId]: {
        weekId: currentWeekId,
        squadId,
        completedMusclesOverride: [],
      },
      [prevWeekId]: {
        weekId: prevWeekId,
        squadId,
        completedMusclesOverride: [],
      },
    },
    daysByWeek: {
      [currentWeekId]: currentDays,
      [prevWeekId]: prevDays,
      [twoWeeksAgoId]: twoWeeksAgoDays,
      [threeWeeksAgoId]: threeWeeksAgoDays,
      [fourWeeksAgoId]: fourWeeksAgoDays,
    },
    activities,
  };
}
