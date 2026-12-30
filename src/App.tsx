import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity as ActivityIcon,
  Bell,
  BellRing,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  House,
  Notebook as NotebookIcon,
  Users,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { buildInitialDemoState, type DemoStoreState } from './lib/demoSeed';
import {
  enableWebPushNotifications,
  getCurrentPushEnvironment,
  subscribeToForegroundPush,
  syncExistingWebPushRegistration,
} from './lib/pushNotifications';
import {
  addCustomMuscleInFirestore,
  addInlineExerciseInFirestore,
  cancelDaySessionInFirestore,
  cantMakeItCancelInFirestore,
  cantMakeItPushTomorrowInFirestore,
  clearLiveStatusInFirestore,
  completeWorkoutInFirestore,
  counterProposeInFirestore,
  createSquadInFirestore,
  joinSquadByCodeInFirestore,
  leaveSquadInFirestore,
  liftSoloInFirestore,
  lockInSessionInFirestore,
  markActivitiesReadInFirestore,
  nudgePartnerInFirestore,
  nudgeSpecificMemberInFirestore,
  repeatLastWeekInFirestore,
  saveDaySessionInFirestore,
  saveUserProfileInFirestore,
  saveWorkoutTemplateInFirestore,
  sendLivePingInFirestore,
  setRestDayInFirestore,
  toggleExerciseInFirestore,
  toggleManualMuscleOverrideInFirestore,
  undoWorkoutDoneInFirestore,
  type UserIdentity,
} from './services/squadService';
import {
  addCustomNotebookCategoryInFirestore,
  createNotebookEntryInFirestore,
  deleteNotebookEntryInFirestore,
  updateNotebookEntryInFirestore,
} from './services/notebookService';
import type {
  ActivityItem,
  DayKey,
  DaySession,
  ExerciseItem,
  LivePingType,
  NotebookEntry,
  Squad,
  SquadMember,
  UserAppearance,
  UserProfile,
  WeekDoc,
  WorkoutTemplate,
} from './types/workout';
import {
  applyCantMakeItCancel,
  canUndoCompletedSession,
  cloneWeekForRepeatLastWeek,
  computeMemberMonthlyConsistency,
  computeMissingMuscleAlert,
  computeMuscleTracker,
  createEmptyDaySession,
  createSafeId,
  DAY_FULL_NAMES,
  dedupeConsecutiveActivities,
  findSessionsToAutoComplete,
  formatActivityTimestamp,
  formatIsoDate,
  formatWeekRangeLabel,
  getDateForDayInWeek,
  getEffectiveLiveStatus,
  getMondayOfWeek,
  getNextDayTarget,
  getNextWeekId,
  getOrderedDaysForDisplay,
  getPreviousWeekId,
  getRolling30DayWeekIds,
  getSuggestedExercisesForMuscles,
  getTodayDayKey,
  getWeekContextLabel,
  getWeekIdsForYear,
  hasSessionStarted,
  isDayInPast,
  isLastMinuteBail,
  resolveJoinDateStr,
  sanitizeText,
  upsertPingActivity,
  type MissingMuscleAlert,
} from './utils/scheduleLogic';
import {
  applyAppearanceToDocument,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
} from './utils/appearance';
import { downloadSessionIcs } from './utils/icsExport';
import { AuthOnboardingScreen } from './components/AuthOnboardingScreen';
import { MuscleTrackerBar } from './components/MuscleTrackerBar';
import { DaySessionCard } from './components/DaySessionCard';
import { PlanSessionDrawer } from './components/PlanSessionDrawer';
import { CounterProposeDrawer } from './components/CounterProposeDrawer';
import { ActivityFeedView, resolveActivityMessage } from './components/ActivityFeedView';
import { SquadView } from './components/SquadView';
import { ProfileModal } from './components/ProfileModal';
import { ShareWorkoutModal } from './components/ShareWorkoutModal';
import { CantMakeItModal } from './components/CantMakeItModal';
import { NotebookView } from './components/NotebookView';
import { DashboardView } from './components/DashboardView';
import { getRequiredWeekIds } from './utils/progressCompetition';
import { shiftNotebookIsoDate } from './utils/notebookLogic';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { formatAuthErrorMessage } from './utils/authError';
import {
  adjustWeightKg,
  computeNotebookWeightUpdate,
  roundWeightKg,
  upsertWeightHistory,
} from './utils/notebookLogic';

const ProgressView = React.lazy(() => import('./components/ProgressView').then(module => ({ default: module.ProgressView })));

type NavTab = 'home' | 'week' | 'activity' | 'squad' | 'notebook' | 'progress';

const DEMO_STORAGE_KEY = 'lockin_demo_state_v1';

function loadOrInitDemoState(): DemoStoreState {
  const freshSeed = buildInitialDemoState(new Date());
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoStoreState;
        if (parsed && parsed.squad && parsed.daysByWeek) {
          return {
            ...parsed,
            members: parsed.members
              ? parsed.members.map((m) =>
                  m.joinedAt
                    ? m
                    : {
                        ...m,
                        joinedAt: freshSeed.members.find((fm) => fm.uid === m.uid)?.joinedAt,
                      }
                )
              : freshSeed.members,
            daysByWeek: {
              ...freshSeed.daysByWeek,
              ...parsed.daysByWeek,
            },
            notebookEntriesByUserId:
              parsed.notebookEntriesByUserId || freshSeed.notebookEntriesByUserId,
            notebookCustomCategoriesByUserId:
              parsed.notebookCustomCategoriesByUserId || freshSeed.notebookCustomCategoriesByUserId,
          };
        }
      }
    } catch {
      // Fallback to fresh seed
    }
  }
  return freshSeed;
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('autostart') === '1';
    }
    return false;
  });

  const initialJoinCode = useMemo(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return (params.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    }
    return '';
  }, []);

  const [demoState, setDemoState] = useState<DemoStoreState>(() => loadOrInitDemoState());

  // Live Firestore State
  const [userSquadId, setUserSquadId] = useState<string>('');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userProfileLoaded, setUserProfileLoaded] = useState<boolean>(false);
  const [fsSquad, setFsSquad] = useState<Squad | null>(null);
  const [fsSquadLoaded, setFsSquadLoaded] = useState<boolean>(false);
  const [fsMembers, setFsMembers] = useState<SquadMember[]>([]);
  const [fsWeekDoc, setFsWeekDoc] = useState<WeekDoc | null>(null);
  const [fsDaysMap, setFsDaysMap] = useState<Partial<Record<DayKey, DaySession>>>({});
  const [fsPrevDaysMap, setFsPrevDaysMap] = useState<Partial<Record<DayKey, DaySession>>>({});
  const [fsMonthDaysByWeek, setFsMonthDaysByWeek] = useState<
    Record<string, Partial<Record<DayKey, DaySession>>>
  >({});
  const [fsYearDaysByWeek, setFsYearDaysByWeek] = useState<
    Record<string, Partial<Record<DayKey, DaySession>>>
  >({});
  const fetchedYearWeeksRef = useRef<Set<string>>(new Set());
  const [fsActivities, setFsActivities] = useState<ActivityItem[]>([]);
  const [fsNotebookEntries, setFsNotebookEntries] = useState<NotebookEntry[]>([]);

  // UI Navigation & Modals
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const currentWeekId = getMondayOfWeek(new Date(nowMs));
  const todayKey = getTodayDayKey(new Date(nowMs));
  const [viewingWeekId, setViewingWeekId] = useState<string>(currentWeekId);
  const [heatmapYear, setHeatmapYear] = useState<number>(() => new Date().getFullYear());
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [dashboardFocusDay, setDashboardFocusDay] = useState<DayKey | null>(null);
  const [planDrawerDay, setPlanDrawerDay] = useState<DayKey | null>(null);
  const [planDrawerPrefill, setPlanDrawerPrefill] = useState<{
    muscles: string[];
    exercises: ExerciseItem[];
  } | null>(null);
  const [dismissedMissingAlerts, setDismissedMissingAlerts] = useState<Record<string, boolean>>({});
  const [counterDrawerState, setCounterDrawerState] = useState<{
    dayKey: DayKey;
    currentTime: string;
  } | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [previewAppearance, setPreviewAppearance] = useState<UserAppearance | null>(null);
  const [shareModalSession, setShareModalSession] = useState<DaySession | null>(null);
  const [cantMakeItSession, setCantMakeItSession] = useState<DaySession | null>(null);
  const [cantMakeItBusy, setCantMakeItBusy] = useState<'cancel' | 'push' | null>(null);
  const [userBailCountsByUid, setUserBailCountsByUid] = useState<Record<string, number>>({});
  const [userCreatedAtByUid, setUserCreatedAtByUid] = useState<Record<string, unknown>>({});

  const [signInLoading, setSignInLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [demoPushEnabled, setDemoPushEnabled] = useState(false);
  const [pushPermissionTick, setPushPermissionTick] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hasAutoScrolledToToday = useRef(false);
  const manuallyUndoneKeysRef = useRef<Set<string>>(new Set());
  const inFlightAutoCompleteRef = useRef<Set<string>>(new Set());
  const inFlightLiveClearRef = useRef<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Persist demo state
  useEffect(() => {
    if (isDemoMode && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [demoState, isDemoMode]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthLoading(false);
      if (user) {
        setIsDemoMode(false);
      }
    });
    return () => unsub();
  }, []);

  // Watch User Profile Doc for squadId, nickname, and avatarUrl
  useEffect(() => {
    if (isDemoMode || authLoading || !firebaseUser) {
      setUserSquadId('');
      setUserProfile(null);
      setUserProfileLoaded(false);
      return;
    }

    const userPath = `users/${firebaseUser.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      async (snap) => {
        if (!snap.exists()) {
          const baseUserDoc = {
            uid: firebaseUser.uid,
            displayName: 'Athlete',
            photoURL: '',
            nickname: '',
            avatarUrl: '',
            squadId: '',
            ...DEFAULT_APPEARANCE,
          };
          try {
            try {
              await setDoc(doc(db, 'users', firebaseUser.uid), {
                ...baseUserDoc,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (writeErr) {
              const errCode = (writeErr as { code?: string })?.code;
              if (errCode === 'permission-denied') {
                await setDoc(doc(db, 'users', firebaseUser.uid), {
                  ...baseUserDoc,
                  updatedAt: serverTimestamp(),
                });
              } else {
                throw writeErr;
              }
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, userPath);
          }
          setUserSquadId('');
          setUserProfile({
            uid: firebaseUser.uid,
            displayName: 'Athlete',
            photoURL: '',
            nickname: '',
            avatarUrl: '',
            squadId: '',
            ...DEFAULT_APPEARANCE,
          });
          setUserProfileLoaded(true);
        } else {
          const data = snap.data() as Partial<UserProfile>;
          const normalized = normalizeAppearance(data);
          setUserSquadId(data.squadId || '');
          setUserProfile({
            uid: firebaseUser.uid,
            displayName: data.displayName || 'Athlete',
            photoURL: data.photoURL || '',
            nickname: data.nickname || '',
            avatarUrl: data.avatarUrl || '',
            squadId: data.squadId || '',
            fcmToken: data.fcmToken || '',
            bailCount: typeof data.bailCount === 'number' ? data.bailCount : 0,
            notebookCustomCategories: Array.isArray(data.notebookCustomCategories)
              ? data.notebookCustomCategories.filter((c): c is string => typeof c === 'string')
              : [],
            createdAt: data.createdAt,
            ...normalized,
          });
          setUserProfileLoaded(true);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, userPath);
      }
    );

    return () => unsub();
  }, [authLoading, firebaseUser, isDemoMode]);

  // Watch Squad, Members, Week, Days, PrevWeek Days, Activities
  useEffect(() => {
    if (isDemoMode || !firebaseUser || !userSquadId) {
      setFsSquad(null);
      setFsSquadLoaded(false);
      setFsMembers([]);
      setFsWeekDoc(null);
      setFsDaysMap({});
      setFsPrevDaysMap({});
      setFsActivities([]);
      return;
    }

    setFsSquadLoaded(false);
    const prevWeekId = getPreviousWeekId(viewingWeekId);

    const unsubSquad = onSnapshot(
      doc(db, 'squads', userSquadId),
      (snap) => {
        if (snap.exists()) {
          setFsSquad(snap.data() as Squad);
        } else {
          setFsSquad(null);
        }
        setFsSquadLoaded(true);
      },
      (err) => {
        setFsSquadLoaded(true);
        handleFirestoreError(err, OperationType.GET, `squads/${userSquadId}`);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'squads', userSquadId, 'members'),
      (snap) => {
        const list: SquadMember[] = [];
        snap.forEach((d) => list.push(d.data() as SquadMember));
        setFsMembers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `squads/${userSquadId}/members`)
    );

    const unsubWeek = onSnapshot(
      doc(db, 'squads', userSquadId, 'weeks', viewingWeekId),
      (snap) => {
        setFsWeekDoc(snap.exists() ? (snap.data() as WeekDoc) : null);
      },
      (err) =>
        handleFirestoreError(err, OperationType.GET, `squads/${userSquadId}/weeks/${viewingWeekId}`)
    );

    const unsubDays = onSnapshot(
      collection(db, 'squads', userSquadId, 'weeks', viewingWeekId, 'days'),
      (snap) => {
        const next: Partial<Record<DayKey, DaySession>> = {};
        snap.forEach((d) => {
          const data = d.data() as DaySession;
          next[data.dayKey] = data;
        });
        setFsDaysMap(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `squads/${userSquadId}/weeks/${viewingWeekId}/days`
        )
    );

    const unsubPrevDays = onSnapshot(
      collection(db, 'squads', userSquadId, 'weeks', prevWeekId, 'days'),
      (snap) => {
        const next: Partial<Record<DayKey, DaySession>> = {};
        snap.forEach((d) => {
          const data = d.data() as DaySession;
          next[data.dayKey] = data;
        });
        setFsPrevDaysMap(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `squads/${userSquadId}/weeks/${prevWeekId}/days`
        )
    );

    const actQuery = query(
      collection(db, 'squads', userSquadId, 'activities'),
      orderBy('createdAtMs', 'desc'),
      limit(120)
    );
    const unsubActs = onSnapshot(
      actQuery,
      (snap) => {
        const list: ActivityItem[] = [];
        snap.forEach((d) => list.push(d.data() as ActivityItem));
        setFsActivities(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `squads/${userSquadId}/activities`)
    );

    return () => {
      unsubSquad();
      unsubMembers();
      unsubWeek();
      unsubDays();
      unsubPrevDays();
      unsubActs();
    };
  }, [firebaseUser, userSquadId, viewingWeekId, isDemoMode]);

  // Watch rolling 30-day weeks live for member consistency & streaks
  const consistencyWeekIds = useMemo(
    () => getRolling30DayWeekIds(new Date()),
    [currentWeekId]
  );

  useEffect(() => {
    if (isDemoMode || !firebaseUser || !userSquadId) {
      setFsMonthDaysByWeek({});
      return;
    }

    setFsMonthDaysByWeek({});
    let cancelled = false;
    const unsubs = consistencyWeekIds.map((wkId) =>
      onSnapshot(
        collection(db, 'squads', userSquadId, 'weeks', wkId, 'days'),
        (snap) => {
          const nextWeekDays: Partial<Record<DayKey, DaySession>> = {};
          snap.forEach((d) => {
            const data = d.data() as DaySession;
            nextWeekDays[data.dayKey] = data;
          });
          if (!cancelled) setFsMonthDaysByWeek((prev) => ({ ...prev, [wkId]: nextWeekDays }));
        },
        (err) =>
          handleFirestoreError(
            err,
            OperationType.LIST,
            `squads/${userSquadId}/weeks/${wkId}/days`
          )
      )
    );

    return () => {
      cancelled = true;
      for (const u of unsubs) u();
    };
  }, [firebaseUser, userSquadId, isDemoMode, consistencyWeekIds]);

  // Reset cached yearly weeks when user switches squad or signs out
  useEffect(() => {
    fetchedYearWeeksRef.current.clear();
    setFsYearDaysByWeek({});
  }, [userSquadId, firebaseUser?.uid, isDemoMode]);

  // Fetch cached historical weeks for the currently selected heatmap year
  const heatmapYearWeekIds = useMemo(() => getWeekIdsForYear(heatmapYear), [heatmapYear]);

  useEffect(() => {
    if (isDemoMode || !firebaseUser || !userSquadId) return;

    const liveSet = new Set(consistencyWeekIds);
    const weeksToFetch = heatmapYearWeekIds.filter((wkId) => {
      if (liveSet.has(wkId)) return false;
      return !fetchedYearWeeksRef.current.has(`${userSquadId}:${wkId}`);
    });
    if (weeksToFetch.length === 0) return;

    let cancelled = false;
    void Promise.all(
      weeksToFetch.map(async (wkId) => {
        try {
          const snap = await getDocs(
            collection(db, 'squads', userSquadId, 'weeks', wkId, 'days')
          );
          const nextWeekDays: Partial<Record<DayKey, DaySession>> = {};
          snap.forEach((d) => {
            const data = d.data() as DaySession;
            nextWeekDays[data.dayKey] = data;
          });
          fetchedYearWeeksRef.current.add(`${userSquadId}:${wkId}`);
          return [wkId, nextWeekDays] as const;
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, Partial<Record<DayKey, DaySession>>> = {};
      for (const item of results) {
        if (item) {
          updates[item[0]] = item[1];
        }
      }
      if (Object.keys(updates).length > 0) {
        setFsYearDaysByWeek((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isDemoMode, firebaseUser, userSquadId, heatmapYearWeekIds, consistencyWeekIds]);

  // Watch Private Per-User Notebook Entries (users/{uid}/notebook)
  useEffect(() => {
    if (isDemoMode || authLoading || !firebaseUser) {
      setFsNotebookEntries([]);
      return;
    }

    const notebookPath = `users/${firebaseUser.uid}/notebook`;
    const notebookQuery = query(
      collection(db, 'users', firebaseUser.uid, 'notebook'),
      where('uid', '==', firebaseUser.uid)
    );
    const unsub = onSnapshot(
      notebookQuery,
      (snap) => {
        const list: NotebookEntry[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as NotebookEntry);
        });
        setFsNotebookEntries(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, notebookPath);
      }
    );

    return () => unsub();
  }, [authLoading, firebaseUser, isDemoMode]);

  // Unified Active Data (Demo Mode vs Firestore)
  const activeSquad = isDemoMode ? demoState.squad : fsSquad;
  const activeMembers = isDemoMode ? demoState.members : fsMembers;
  const activeUserId = isDemoMode ? demoState.activeUserId : firebaseUser?.uid || '';

  const activeAppearance = useMemo(() => {
    if (isDemoMode) {
      return normalizeAppearance(demoState.appearanceByUserId?.[activeUserId]);
    }
    return normalizeAppearance(userProfile);
  }, [isDemoMode, demoState.appearanceByUserId, activeUserId, userProfile]);

  const effectiveAppearance = previewAppearance || activeAppearance;

  useEffect(() => {
    applyAppearanceToDocument(effectiveAppearance);
  }, [effectiveAppearance]);

  const activeUserIdentity: UserIdentity = useMemo(() => {
    if (isDemoMode) {
      const m = demoState.members.find((mem) => mem.uid === demoState.activeUserId);
      const nick = m?.displayName || 'Rok';
      const avatar = m?.photoURL || '';
      return {
        uid: demoState.activeUserId,
        displayName: nick,
        photoURL: avatar,
        nickname: nick,
        avatarUrl: avatar,
        appearance: activeAppearance,
      };
    }
    const nick = userProfile?.nickname?.trim() || 'Athlete';
    const avatar = userProfile?.avatarUrl || '';
    return {
      uid: firebaseUser?.uid || '',
      displayName: nick,
      photoURL: avatar,
      nickname: userProfile?.nickname || '',
      avatarUrl: avatar,
      fcmToken: userProfile?.fcmToken || '',
      appearance: activeAppearance,
    };
  }, [isDemoMode, demoState, firebaseUser, userProfile, activeAppearance]);

  const hasSavedPushToken = Boolean(isDemoMode ? demoPushEnabled : userProfile?.fcmToken);

  const pushEnv = useMemo(
    () => getCurrentPushEnvironment(hasSavedPushToken),
    [hasSavedPushToken, pushPermissionTick]
  );

  useEffect(() => {
    if (isDemoMode || !firebaseUser) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;

    void syncExistingWebPushRegistration(firebaseUser.uid);

    void subscribeToForegroundPush((title, body) => {
      showToast(`${title}: ${body}`);
    }).then((fn) => {
      if (cancelled) {
        fn();
      } else {
        unsub = fn;
      }
    });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [isDemoMode, firebaseUser]);

  const handleEnableNotifications = async () => {
    if (pushLoading) return;
    setPushLoading(true);
    setPushFeedback(null);

    try {
      const result = await enableWebPushNotifications({
        userId: activeUserId,
        isDemoMode,
        hasSavedToken: hasSavedPushToken,
      });

      setPushPermissionTick((t) => t + 1);
      if (result.ok) {
        if (isDemoMode) {
          setDemoPushEnabled(true);
        }
        setPushFeedback(result.message);
        showToast('Push notifications enabled');
      } else {
        setPushFeedback(result.message);
        showToast(result.message);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to enable push notifications.';
      setPushFeedback(msg);
      showToast(msg);
    } finally {
      setPushLoading(false);
    }
  };

  const needsProfileSetup =
    !isDemoMode &&
    !authLoading &&
    Boolean(firebaseUser) &&
    userProfileLoaded &&
    !(userProfile?.nickname || '').trim();

  const activeDaysMap = useMemo(
    () => (isDemoMode ? demoState.daysByWeek[viewingWeekId] || {} : fsDaysMap),
    [isDemoMode, demoState.daysByWeek, viewingWeekId, fsDaysMap]
  );

  const prevWeekId = getPreviousWeekId(viewingWeekId);
  const prevDaysMap = useMemo(
    () => (isDemoMode ? demoState.daysByWeek[prevWeekId] || {} : fsPrevDaysMap),
    [isDemoMode, demoState.daysByWeek, prevWeekId, fsPrevDaysMap]
  );

  const hasPrevWeekSessions = useMemo(
    () => Object.values(prevDaysMap).some((s) => s && s.status !== 'unscheduled' && s.muscles.length > 0),
    [prevDaysMap]
  );

  const activeWeekDoc = isDemoMode ? demoState.weeks[viewingWeekId] || null : fsWeekDoc;
  const activeActivities = isDemoMode ? demoState.activities : fsActivities;
  const activeNotebookEntries = useMemo(
    () =>
      isDemoMode
        ? demoState.notebookEntriesByUserId?.[activeUserId] || []
        : fsNotebookEntries,
    [isDemoMode, demoState.notebookEntriesByUserId, activeUserId, fsNotebookEntries]
  );
  const activeNotebookCustomCategories = useMemo(
    () =>
      isDemoMode
        ? demoState.notebookCustomCategoriesByUserId?.[activeUserId] || []
        : userProfile?.notebookCustomCategories || [],
    [isDemoMode, demoState.notebookCustomCategoriesByUserId, activeUserId, userProfile?.notebookCustomCategories]
  );

  const unreadCount = useMemo(
    () => activeActivities.filter((a) => !a.readBy.includes(activeUserId)).length,
    [activeActivities, activeUserId]
  );

  const muscleSummary = useMemo(
    () =>
      computeMuscleTracker(
        activeDaysMap,
        activeSquad?.customMuscles || [],
        activeWeekDoc?.completedMusclesOverride || []
      ),
    [activeDaysMap, activeSquad?.customMuscles, activeWeekDoc?.completedMusclesOverride]
  );

  const missingMuscleAlert = useMemo(() => {
    const raw = computeMissingMuscleAlert(
      muscleSummary,
      activeDaysMap,
      viewingWeekId,
      currentWeekId,
      todayKey
    );
    if (!raw) return null;
    const dismissKey = `${viewingWeekId}:${raw.suggestedMuscle.toLowerCase()}`;
    return dismissedMissingAlerts[dismissKey] ? null : raw;
  }, [muscleSummary, activeDaysMap, viewingWeekId, currentWeekId, todayKey, dismissedMissingAlerts]);

  const combinedDaysByWeek = useMemo(() => {
    if (isDemoMode) return demoState.daysByWeek;
    return {
      ...fsYearDaysByWeek,
      ...fsMonthDaysByWeek,
      [viewingWeekId]: fsDaysMap,
      [prevWeekId]: fsPrevDaysMap,
    };
  }, [
    isDemoMode,
    demoState.daysByWeek,
    fsYearDaysByWeek,
    fsMonthDaysByWeek,
    viewingWeekId,
    fsDaysMap,
    prevWeekId,
    fsPrevDaysMap,
  ]);

  const currentWeekDaysMap = useMemo(
    () => combinedDaysByWeek[currentWeekId] || {},
    [combinedDaysByWeek, currentWeekId]
  );

  // Device-local smart reminders; existing Firebase push delivery remains unchanged.
  const reminderKey = activeUserId && activeSquad ? 'lockin:reminders:v1:' + activeUserId + ':' + activeSquad.id : '';
  const [reminderSettings, setReminderSettings] = useState<{key: string; minutes: number}>({key: '', minutes: 30});
  useEffect(() => {
    let minutes = 30;
    try {
      const saved = reminderKey ? localStorage.getItem(reminderKey) : null;
      if (saved !== null && [0, 15, 30, 60].includes(Number(saved))) minutes = Number(saved);
    } catch { /* storage unavailable */ }
    setReminderSettings({key: reminderKey, minutes});
  }, [reminderKey]);
  const reminderMinutes = reminderSettings.key === reminderKey ? reminderSettings.minutes : 30;
  const reminderSeen = useRef(new Set<string>());
  useEffect(() => {
    if (isDemoMode || !reminderKey || reminderSettings.key !== reminderKey || !reminderMinutes) return;
    for (const session of Object.values(currentWeekDaysMap)) {
      if (!session || session.status !== 'locked_in' || session.isRestDay || !session.confirmedBy.includes(activeUserId)) continue;
      if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(session.time)) continue;
      const date = getDateForDayInWeek(session.weekId, session.dayKey);
      const [hour, minute] = session.time.split(':').map(Number);
      date.setHours(hour, minute, 0, 0);
      const remaining = date.getTime() - nowMs;
      if (remaining <= 0 || remaining > reminderMinutes * 60000) continue;
      const key = reminderKey + ':sent:' + session.weekId + ':' + session.dayKey + ':' + session.time;
      if (reminderSeen.current.has(key)) continue;
      try { if (localStorage.getItem(key)) continue; localStorage.setItem(key, '1'); } catch { /* memory fallback */ }
      reminderSeen.current.add(key);
      showToast('Workout at ' + session.time + ' · starts in ' + Math.ceil(remaining / 60000) + ' min');
      break;
    }
  }, [isDemoMode, reminderKey, reminderSettings.key, reminderMinutes, currentWeekDaysMap, activeUserId, nowMs]);

  // Sync user-profile bailCount and createdAt fallback values for squadmates
  useEffect(() => {
    if (isDemoMode || !firebaseUser || !userSquadId || fsMembers.length === 0) {
      setUserBailCountsByUid({});
      setUserCreatedAtByUid({});
      return;
    }
    let cancelled = false;
    void Promise.all(
      fsMembers.map(async (m) => {
        let bail = typeof m.bailCount === 'number' ? m.bailCount : 0;
        let createdAt: unknown = undefined;
        if (typeof m.bailCount !== 'number' || !m.joinedAt) {
          try {
            const snap = await getDoc(doc(db, 'users', m.uid));
            if (snap.exists()) {
              const uData = snap.data() as { bailCount?: unknown; createdAt?: unknown };
              if (typeof m.bailCount !== 'number' && typeof uData.bailCount === 'number') {
                bail = uData.bailCount;
              }
              if (uData.createdAt) {
                createdAt = uData.createdAt;
              }
            }
          } catch {
            // Ignore optional read errors
          }
        }
        return [m.uid, bail, createdAt] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      const bailMap: Record<string, number> = {};
      const createdMap: Record<string, unknown> = {};
      for (const [uid, count, createdAt] of entries) {
        bailMap[uid] = count;
        if (createdAt !== undefined) {
          createdMap[uid] = createdAt;
        }
      }
      setUserBailCountsByUid(bailMap);
      setUserCreatedAtByUid(createdMap);
    });
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, firebaseUser, userSquadId, fsMembers]);

  const memberJoinDateByUid = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const m of activeMembers) {
      const fallbackCreatedAt =
        userCreatedAtByUid[m.uid] ?? (m.uid === activeUserId ? userProfile?.createdAt : undefined);
      const authCreation =
        !isDemoMode && m.uid === activeUserId
          ? firebaseUser?.metadata?.creationTime
          : undefined;
      map[m.uid] = resolveJoinDateStr(m.joinedAt ?? fallbackCreatedAt, authCreation);
    }
    return map;
  }, [
    activeMembers,
    userCreatedAtByUid,
    activeUserId,
    userProfile?.createdAt,
    isDemoMode,
    firebaseUser?.metadata?.creationTime,
  ]);

  const activeUserJoinDateStr = memberJoinDateByUid[activeUserId] ?? null;
  const analyticsDaysByWeek = useMemo(() => {
    if (isDemoMode) return demoState.daysByWeek;
    return Object.fromEntries(Object.entries(fsMonthDaysByWeek).map(([weekId, sessions]) => [
      weekId, Object.fromEntries(Object.entries(sessions).filter(([, session]) => session?.squadId === userSquadId && session.weekId === weekId))
    ]));
  }, [isDemoMode, demoState.daysByWeek, fsMonthDaysByWeek, userSquadId]);
  const analyticsEnd = formatIsoDate(new Date(nowMs));
  const analyticsLoading = !isDemoMode && getRequiredWeekIds(shiftNotebookIsoDate(analyticsEnd, -29), analyticsEnd).some(weekId => analyticsDaysByWeek[weekId] === undefined);


  // Auto-reset expired (>= 2 hours) or completed-session liveStatus in Firestore for the current user
  useEffect(() => {
    if (isDemoMode || !firebaseUser || !userSquadId || !activeUserId) return;
    const currentMember = fsMembers.find((m) => m.uid === activeUserId);
    if (!currentMember || currentMember.liveStatus === 'idle') return;
    const effective = getEffectiveLiveStatus(currentMember, currentWeekDaysMap, nowMs);
    if (effective !== 'idle' || inFlightLiveClearRef.current) return;

    inFlightLiveClearRef.current = true;
    void clearLiveStatusInFirestore(activeUserId, userSquadId)
      .catch((err) => console.warn('Auto-clear live status failed:', err))
      .finally(() => {
        inFlightLiveClearRef.current = false;
      });
  }, [isDemoMode, firebaseUser, userSquadId, activeUserId, fsMembers, currentWeekDaysMap, nowMs]);

  const memberConsistencyStats = useMemo(
    () =>
      computeMemberMonthlyConsistency(
        combinedDaysByWeek,
        activeMembers.map((m) => m.uid),
        new Date(),
        memberJoinDateByUid
      ),
    [combinedDaysByWeek, activeMembers, memberJoinDateByUid]
  );

  const orderedDays = useMemo(
    () => getOrderedDaysForDisplay(viewingWeekId, currentWeekId, todayKey),
    [viewingWeekId, currentWeekId, todayKey]
  );

  // Tick local time every minute (and on PWA foreground resume) for start-time gating & >90m auto-complete
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const intervalId = window.setInterval(tick, 60_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Auto-complete confirmed/locked-in sessions more than 90 minutes past scheduled start without push notifications
  useEffect(() => {
    if (!activeSquad) return;

    const candidates = findSessionsToAutoComplete(combinedDaysByWeek, nowMs).filter(({ weekId, session }) => {
      const key = `${weekId}:${session.dayKey}`;
      return (
        !manuallyUndoneKeysRef.current.has(key) &&
        !inFlightAutoCompleteRef.current.has(key)
      );
    });

    if (candidates.length === 0) return;

    if (isDemoMode) {
      setDemoState((prev) => {
        let changed = false;
        const nextDaysByWeek = { ...prev.daysByWeek };
        let nextStreak = prev.squad.streakCount;
        let nextActivities = prev.activities;
        let nextMembers = prev.members;

        for (const { weekId, session } of candidates) {
          const weekMap = nextDaysByWeek[weekId];
          const liveSession = weekMap?.[session.dayKey];
          if (!liveSession || liveSession.status !== 'locked_in') continue;

          changed = true;
          nextDaysByWeek[weekId] = {
            ...weekMap,
            [session.dayKey]: {
              ...liveSession,
              status: 'completed',
              lastActionBy: activeUserIdentity.uid,
              lastActionByName: activeUserIdentity.displayName,
            },
          };
          nextStreak += 1;

          if (weekId === currentWeekId && session.dayKey === todayKey) {
            nextMembers = nextMembers.map((m) =>
              m.uid === activeUserIdentity.uid
                ? {
                    ...m,
                    liveStatus: 'idle',
                    liveStatusDayKey: '',
                    statusUpdatedAt: 0,
                    liveStatusUpdatedAtMs: 0,
                  }
                : m
            );
          }

          nextActivities = [
            {
              id: createSafeId('act'),
              squadId: prev.squad.id,
              actorId: activeUserIdentity.uid,
              actorName: activeUserIdentity.displayName,
              type: 'completed' as const,
              message: `${DAY_FULL_NAMES[session.dayKey]}'s workout auto-completed (${liveSession.muscles.join(' + ')})`,
              dayKey: session.dayKey,
              readBy: [activeUserIdentity.uid],
              createdAtMs: nowMs,
            },
            ...nextActivities,
          ].slice(0, 40);
        }

        if (!changed) return prev;
        return {
          ...prev,
          squad: { ...prev.squad, streakCount: nextStreak },
          members: nextMembers,
          daysByWeek: nextDaysByWeek,
          activities: nextActivities,
        };
      });
      return;
    }

    if (!firebaseUser || !userSquadId) return;

    let cancelled = false;
    const processFirestoreAutoComplete = async () => {
      for (const { weekId, session } of candidates) {
        if (cancelled) break;
        const key = `${weekId}:${session.dayKey}`;
        inFlightAutoCompleteRef.current.add(key);
        try {
          await completeWorkoutInFirestore(
            activeUserIdentity,
            activeSquad.id,
            weekId,
            session,
            activeSquad.streakCount,
            { skipPush: true, isAutoComplete: true }
          );
        } catch (err) {
          console.warn('Auto-complete session failed:', err);
        } finally {
          inFlightAutoCompleteRef.current.delete(key);
        }
      }
    };

    void processFirestoreAutoComplete();
    return () => {
      cancelled = true;
    };
  }, [
    activeSquad,
    activeUserIdentity,
    combinedDaysByWeek,
    currentWeekId,
    firebaseUser,
    isDemoMode,
    nowMs,
    todayKey,
    userSquadId,
  ]);

  // A dashboard shortcut opens the current week and focuses the selected session.
  useEffect(() => {
    if (activeTab !== 'week' || viewingWeekId !== currentWeekId || !dashboardFocusDay) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.querySelector(`[data-testid="day-card-${dashboardFocusDay}"]`);
      if (target) {
        hasAutoScrolledToToday.current = true;
        target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      setDashboardFocusDay(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, viewingWeekId, currentWeekId, dashboardFocusDay]);

  useEffect(() => {
    if (activeTab !== 'week') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Auto-scroll smoothly to Today's card on mobile (< 768px) when opening the schedule
  useEffect(() => {
    if (hasAutoScrolledToToday.current || dashboardFocusDay) return;
    if (!(isDemoMode || activeSquad) || activeTab !== 'week' || viewingWeekId !== currentWeekId) {
      return;
    }
    if (typeof window === 'undefined' || window.innerWidth >= 768) return;

    const rafId = window.requestAnimationFrame(() => {
      const target = document.querySelector(`[data-testid="day-card-${todayKey}"]`);
      if (target) {
        hasAutoScrolledToToday.current = true;
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isDemoMode, activeSquad, activeTab, viewingWeekId, currentWeekId, todayKey, dashboardFocusDay]);

  // Auth & Onboarding Handlers
  const handleGoogleSignIn = async () => {
    setErrorBanner(null);
    setSignInLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorBanner(formatAuthErrorMessage(err));
    } finally {
      setSignInLoading(false);
    }
  };

  const handleCreateSquad = async (name: string) => {
    if (!firebaseUser) return;
    setErrorBanner(null);
    setActionLoading(true);
    try {
      const sqId = await createSquadInFirestore(activeUserIdentity, name);
      setUserSquadId(sqId);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to create squad.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinSquad = async (code: string) => {
    if (!firebaseUser) return;
    setErrorBanner(null);
    setActionLoading(true);
    try {
      const sqId = await joinSquadByCodeInFirestore(activeUserIdentity, code);
      setUserSquadId(sqId);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not join squad.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeaveSquad = async () => {
    if (!firebaseUser || !activeSquad) return;
    try {
      await leaveSquadInFirestore(activeUserIdentity, activeSquad.id);
      setUserSquadId('');
      showToast('Left squad');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to leave squad.');
    }
  };

  const handleSignOut = async () => {
    if (isDemoMode) {
      setIsDemoMode(false);
      return;
    }
    await signOut(auth);
  };

  const handleSaveProfile = async (
    nickname: string,
    avatarUrl: string,
    appearance: UserAppearance
  ) => {
    const cleanNick = sanitizeText(nickname, 20);
    if (!cleanNick) return;
    const cleanAvatar = sanitizeText(avatarUrl, 150000);
    const normalizedAppearance = normalizeAppearance(appearance);

    setProfileError(null);
    setProfileSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          members: prev.members.map((m) =>
            m.uid === prev.activeUserId
              ? { ...m, displayName: cleanNick, photoURL: cleanAvatar }
              : m
          ),
          appearanceByUserId: {
            ...(prev.appearanceByUserId || {}),
            [prev.activeUserId]: normalizedAppearance,
          },
        }));
        setPreviewAppearance(null);
        setProfileModalOpen(false);
        showToast('Profile & appearance updated');
        return;
      }

      if (!firebaseUser) return;
      await saveUserProfileInFirestore(
        firebaseUser.uid,
        cleanNick,
        cleanAvatar,
        userSquadId,
        normalizedAppearance
      );
      setPreviewAppearance(null);
      setProfileModalOpen(false);
      showToast('Profile saved');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveAvatarImmediate = async (avatarUrl: string) => {
    const cleanAvatar = sanitizeText(avatarUrl, 150000);
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.uid === prev.activeUserId ? { ...m, photoURL: cleanAvatar } : m
        ),
      }));
      showToast('Profile photo updated');
      return;
    }

    const currentNick = (userProfile?.nickname || '').trim();
    if (!firebaseUser || !currentNick) return;
    try {
      await saveUserProfileInFirestore(
        firebaseUser.uid,
        currentNick,
        cleanAvatar,
        userSquadId,
        activeAppearance
      );
      showToast('Profile photo saved');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to save photo.');
    }
  };

  // App Actions (Demo Mode + Firestore)
  const appendDemoActivity = (
    prev: DemoStoreState,
    type: ActivityItem['type'],
    message: string,
    dayKey: string
  ): ActivityItem[] => {
    const item: ActivityItem = {
      id: createSafeId('act'),
      squadId: prev.squad.id,
      actorId: activeUserIdentity.uid,
      actorName: activeUserIdentity.displayName,
      type,
      message,
      dayKey,
      readBy: [activeUserIdentity.uid],
      createdAtMs: Date.now(),
    };
    return [item, ...prev.activities].slice(0, 40);
  };

  const handleSaveSession = async (
    dayKey: DayKey,
    muscles: string[],
    time: string,
    exercises: ExerciseItem[],
    options?: { markCompleted?: boolean; note?: string }
  ) => {
    if (!activeSquad) return;
    manuallyUndoneKeysRef.current.delete(`${viewingWeekId}:${dayKey}`);
    const markCompleted = Boolean(options?.markCompleted && muscles.length > 0);
    const cleanNote = sanitizeText(options?.note || '', 50);
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        if (muscles.length === 0) {
          weekDays[dayKey] = createEmptyDaySession(dayKey, prev.squad.id, viewingWeekId);
        } else {
          weekDays[dayKey] = {
            dayKey,
            squadId: prev.squad.id,
            weekId: viewingWeekId,
            status: markCompleted ? 'completed' : 'proposed',
            muscles,
            time,
            exercises,
            proposedBy: activeUserIdentity.uid,
            proposedByName: activeUserIdentity.displayName,
            lastActionBy: activeUserIdentity.uid,
            lastActionByName: activeUserIdentity.displayName,
            note: cleanNote,
            confirmedBy: [activeUserIdentity.uid],
            isSolo: markCompleted,
          };
        }
        return {
          ...prev,
          squad: markCompleted
            ? { ...prev.squad, streakCount: prev.squad.streakCount + 1 }
            : prev.squad,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
          activities:
            muscles.length > 0
              ? appendDemoActivity(
                  prev,
                  markCompleted ? 'completed' : 'proposed',
                  markCompleted
                    ? `${activeUserIdentity.displayName} logged ${DAY_FULL_NAMES[dayKey]}'s workout (${muscles.join(' + ')})`
                    : `${activeUserIdentity.displayName} proposed ${muscles.join(' + ')} for ${DAY_FULL_NAMES[dayKey]} at ${time}`,
                  dayKey
                )
              : prev.activities,
        };
      });
      showToast(
        muscles.length === 0
          ? `Cleared ${DAY_FULL_NAMES[dayKey]}`
          : markCompleted
            ? `Logged ${DAY_FULL_NAMES[dayKey]}'s workout`
            : `Proposed ${DAY_FULL_NAMES[dayKey]} at ${time}`
      );
      return;
    }

    const existingDay = fsDaysMap[dayKey];
    const existsAlready = Boolean(existingDay);
    await saveDaySessionInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      dayKey,
      muscles,
      time,
      exercises,
      existsAlready,
      {
        markCompleted,
        note: cleanNote,
        previousSession: existingDay
          ? { status: existingDay.status, time: existingDay.time }
          : undefined,
      }
    );
    showToast(
      muscles.length === 0
        ? `Cleared ${DAY_FULL_NAMES[dayKey]}`
        : markCompleted
          ? `Logged ${DAY_FULL_NAMES[dayKey]}'s workout`
          : `Proposed ${DAY_FULL_NAMES[dayKey]} at ${time}`
    );
  };

  const handleCancelSession = async (dayKey: DayKey) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        delete weekDays[dayKey];
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
        };
      });
      showToast(`Cancelled ${DAY_FULL_NAMES[dayKey]}'s session`);
      return;
    }

    const existsAlready = Boolean(fsDaysMap[dayKey]);
    await cancelDaySessionInFirestore(activeSquad.id, viewingWeekId, dayKey, existsAlready);
    showToast(`Cancelled ${DAY_FULL_NAMES[dayKey]}'s session`);
  };

  const handleCantMakeItCancel = async (session: DaySession) => {
    if (!activeSquad) return;
    const sessionWeekId = session.weekId || viewingWeekId;
    const isLastMinute = isLastMinuteBail(sessionWeekId, session.dayKey, session.time, Date.now());
    setCantMakeItBusy('cancel');

    try {
      if (isDemoMode) {
        const outcome = applyCantMakeItCancel(session, activeUserIdentity.uid);
        setDemoState((prev) => {
          const weekDays = { ...(prev.daysByWeek[sessionWeekId] || {}) };
          if (outcome.action === 'unlock') {
            weekDays[session.dayKey] = {
              ...session,
              status: 'proposed',
              confirmedBy: outcome.nextConfirmedBy,
              isSolo: false,
              lastActionBy: activeUserIdentity.uid,
              lastActionByName: activeUserIdentity.displayName,
            };
          } else {
            delete weekDays[session.dayKey];
          }
          const nextMembers = isLastMinute
            ? prev.members.map((m) =>
                m.uid === activeUserIdentity.uid
                  ? { ...m, bailCount: (m.bailCount ?? 0) + 1 }
                  : m
              )
            : prev.members;
          const actMsg = isLastMinute
            ? `${activeUserIdentity.displayName} bailed on ${DAY_FULL_NAMES[session.dayKey]}'s workout!`
            : outcome.action === 'unlock'
              ? `${activeUserIdentity.displayName} stepped out of ${DAY_FULL_NAMES[session.dayKey]}'s workout`
              : `${activeUserIdentity.displayName} cancelled ${DAY_FULL_NAMES[session.dayKey]}'s workout`;

          return {
            ...prev,
            members: nextMembers,
            daysByWeek: { ...prev.daysByWeek, [sessionWeekId]: weekDays },
            activities: appendDemoActivity(
              prev,
              isLastMinute ? 'bailed' : 'proposed',
              actMsg,
              session.dayKey
            ),
          };
        });
        setCantMakeItSession(null);
        showToast(
          isLastMinute
            ? `Bailed on ${DAY_FULL_NAMES[session.dayKey]} (+1 Last-Minute Bail)`
            : `Updated ${DAY_FULL_NAMES[session.dayKey]}'s session`
        );
        return;
      }

      const result = await cantMakeItCancelInFirestore(
        activeUserIdentity,
        activeSquad.id,
        sessionWeekId,
        session,
        { isLastMinute }
      );
      setCantMakeItSession(null);
      showToast(
        isLastMinute
          ? `Bailed on ${DAY_FULL_NAMES[session.dayKey]} (+1 Last-Minute Bail)`
          : result === 'unlocked'
            ? `Removed your confirmation for ${DAY_FULL_NAMES[session.dayKey]}`
            : `Cancelled ${DAY_FULL_NAMES[session.dayKey]}'s session`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not update session.");
    } finally {
      setCantMakeItBusy(null);
    }
  };

  const handleCantMakeItPushTomorrow = async (session: DaySession) => {
    if (!activeSquad) return;
    const sessionWeekId = session.weekId || viewingWeekId;
    const isLastMinute = isLastMinuteBail(sessionWeekId, session.dayKey, session.time, Date.now());
    const { targetWeekId, targetDayKey } = getNextDayTarget(sessionWeekId, session.dayKey);
    setCantMakeItBusy('push');

    try {
      if (isDemoMode) {
        const existingTarget = demoState.daysByWeek[targetWeekId]?.[targetDayKey];
        if (existingTarget && existingTarget.status === 'completed') {
          throw new Error(`${DAY_FULL_NAMES[targetDayKey]} already has a completed workout.`);
        }
        setDemoState((prev) => {
          const nextDaysByWeek = { ...prev.daysByWeek };
          const sourceDays = { ...(nextDaysByWeek[sessionWeekId] || {}) };
          delete sourceDays[session.dayKey];
          nextDaysByWeek[sessionWeekId] = sourceDays;

          const targetDays = { ...(nextDaysByWeek[targetWeekId] || {}) };
          targetDays[targetDayKey] = {
            ...session,
            dayKey: targetDayKey,
            weekId: targetWeekId,
            status: 'proposed',
            confirmedBy: [],
            isSolo: false,
            exercises: session.exercises.map((ex) => ({ ...ex, done: false })),
            proposedBy: activeUserIdentity.uid,
            proposedByName: activeUserIdentity.displayName,
            lastActionBy: activeUserIdentity.uid,
            lastActionByName: activeUserIdentity.displayName,
          };
          nextDaysByWeek[targetWeekId] = targetDays;

          const nextMembers = isLastMinute
            ? prev.members.map((m) =>
                m.uid === activeUserIdentity.uid
                  ? { ...m, bailCount: (m.bailCount ?? 0) + 1 }
                  : m
              )
            : prev.members;
          const actMsg = isLastMinute
            ? `${activeUserIdentity.displayName} bailed on ${DAY_FULL_NAMES[session.dayKey]} and pushed it to ${DAY_FULL_NAMES[targetDayKey]}`
            : `${activeUserIdentity.displayName} pushed ${DAY_FULL_NAMES[session.dayKey]}'s workout to ${DAY_FULL_NAMES[targetDayKey]} at ${session.time}`;

          return {
            ...prev,
            members: nextMembers,
            daysByWeek: nextDaysByWeek,
            activities: appendDemoActivity(
              prev,
              isLastMinute ? 'bailed' : 'proposed',
              actMsg,
              targetDayKey
            ),
          };
        });
        setCantMakeItSession(null);
        showToast(
          isLastMinute
            ? `Pushed to ${DAY_FULL_NAMES[targetDayKey]} (+1 Last-Minute Bail)`
            : `Pushed to ${DAY_FULL_NAMES[targetDayKey]} at ${session.time}`
        );
        return;
      }

      await cantMakeItPushTomorrowInFirestore(
        activeUserIdentity,
        activeSquad.id,
        sessionWeekId,
        session,
        { isLastMinute }
      );
      setCantMakeItSession(null);
      showToast(
        isLastMinute
          ? `Pushed to ${DAY_FULL_NAMES[targetDayKey]} (+1 Last-Minute Bail)`
          : `Pushed to ${DAY_FULL_NAMES[targetDayKey]} at ${session.time}`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not move session to tomorrow.');
    } finally {
      setCantMakeItBusy(null);
    }
  };

  const handleCounterPropose = async (dayKey: DayKey, newTime: string, note: string) => {
    if (!activeSquad) return;
    manuallyUndoneKeysRef.current.delete(`${viewingWeekId}:${dayKey}`);
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        const existing = weekDays[dayKey];
        if (!existing) return prev;
        weekDays[dayKey] = {
          ...existing,
          status: 'counter_proposed',
          time: newTime,
          note,
          lastActionBy: activeUserIdentity.uid,
          lastActionByName: activeUserIdentity.displayName,
          confirmedBy: [activeUserIdentity.uid],
        };
        const msg = note
          ? `${activeUserIdentity.displayName} suggested ${newTime} for ${DAY_FULL_NAMES[dayKey]} ("${note}")`
          : `${activeUserIdentity.displayName} suggested ${newTime} for ${DAY_FULL_NAMES[dayKey]}`;
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
          activities: appendDemoActivity(prev, 'counter_proposed', msg, dayKey),
        };
      });
      showToast(`Suggested ${newTime} for ${DAY_FULL_NAMES[dayKey]}`);
      return;
    }

    await counterProposeInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      dayKey,
      newTime,
      note
    );
    showToast(`Suggested ${newTime} for ${DAY_FULL_NAMES[dayKey]}`);
  };

  const handleLockIn = async (session: DaySession) => {
    if (!activeSquad) return;
    manuallyUndoneKeysRef.current.delete(`${session.weekId || viewingWeekId}:${session.dayKey}`);
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        const sessionDateStr = formatIsoDate(getDateForDayInWeek(viewingWeekId, session.dayKey));
        const eligibleDemoUids = prev.members
          .filter((m) => {
            const j = resolveJoinDateStr(m.joinedAt);
            return !j || sessionDateStr >= j;
          })
          .map((m) => m.uid);
        const nextConfirmed = Array.from(
          new Set([...session.confirmedBy, activeUserIdentity.uid, ...eligibleDemoUids])
        ).slice(0, 4);
        weekDays[session.dayKey] = {
          ...session,
          status: 'locked_in',
          confirmedBy: nextConfirmed,
          isSolo: false,
          lastActionBy: activeUserIdentity.uid,
          lastActionByName: activeUserIdentity.displayName,
        };
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
          activities: appendDemoActivity(
            prev,
            'locked_in',
            `${activeUserIdentity.displayName} locked in ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`,
            session.dayKey
          ),
        };
      });
      showToast(`Locked in ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`);
      return;
    }

    await lockInSessionInFirestore(activeUserIdentity, activeSquad.id, viewingWeekId, session);
    showToast(`Locked in ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`);
  };

  const handleLiftSolo = async (session: DaySession) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        weekDays[session.dayKey] = {
          ...session,
          status: 'locked_in',
          confirmedBy: [activeUserIdentity.uid],
          isSolo: true,
          lastActionBy: activeUserIdentity.uid,
          lastActionByName: activeUserIdentity.displayName,
        };
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
          activities: appendDemoActivity(
            prev,
            'locked_in',
            `${activeUserIdentity.displayName} is lifting solo on ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`,
            session.dayKey
          ),
        };
      });
      showToast(`Solo mode locked in for ${DAY_FULL_NAMES[session.dayKey]}`);
      return;
    }

    await liftSoloInFirestore(activeUserIdentity, activeSquad.id, viewingWeekId, session);
    showToast(`Solo mode locked in for ${DAY_FULL_NAMES[session.dayKey]}`);
  };

  const handleToggleExercise = async (session: DaySession, exerciseId: string) => {
    if (!activeSquad || session.status === 'completed') return;
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        weekDays[session.dayKey] = {
          ...session,
          exercises: session.exercises.map((ex) =>
            ex.id === exerciseId ? { ...ex, done: !ex.done } : ex
          ),
        };
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
        };
      });
      return;
    }

    await toggleExerciseInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      session,
      exerciseId
    );
  };

  const handleAddInlineExercise = async (session: DaySession, exerciseName: string) => {
    if (!activeSquad || session.status === 'completed') return;
    const clean = sanitizeText(exerciseName, 80);
    if (!clean) return;

    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        weekDays[session.dayKey] = {
          ...session,
          exercises: [
            ...session.exercises,
            { id: `${session.dayKey}_ex_${Date.now()}`, name: clean, done: false },
          ],
        };
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
        };
      });
      return;
    }

    await addInlineExerciseInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      session,
      clean
    );
  };

  const handleNudgePartner = async (session: DaySession) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        activities: appendDemoActivity(
          prev,
          'nudge',
          `${activeUserIdentity.displayName} nudged the squad to lock in ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`,
          session.dayKey
        ),
      }));
      showToast(`Nudged squad about ${DAY_FULL_NAMES[session.dayKey]}`);
      return;
    }

    const pendingMemberIds = activeMembers
      .filter((m) => m.uid !== activeUserId && !session.confirmedBy.includes(m.uid))
      .map((m) => m.uid);
    await nudgePartnerInFirestore(activeUserIdentity, activeSquad.id, session, pendingMemberIds);
    showToast(`Nudged squad about ${DAY_FULL_NAMES[session.dayKey]}`);
  };

  const handleNudgeMember = async (member: SquadMember) => {
    if (!activeSquad || member.uid === activeUserId) return;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        activities: appendDemoActivity(
          prev,
          'nudge',
          `${activeUserIdentity.displayName} nudged ${member.displayName} to lock in!`,
          ''
        ),
      }));
      showToast(`Nudged ${member.displayName}`);
      return;
    }

    await nudgeSpecificMemberInFirestore(
      activeUserIdentity,
      activeSquad.id,
      member.uid,
      member.displayName
    );
    showToast(`Nudged ${member.displayName}`);
  };

  const handleSendLivePing = async (dayKey: DayKey, ping: LivePingType) => {
    if (!activeSquad) return;
    const labels: Record<LivePingType, string> = {
      idle: 'Ready',
      on_my_way: 'On My Way',
      late_10: '+10 Min Late',
      at_gym: 'At the Gym',
      done: 'Workout Done',
    };
    if (isDemoMode) {
      const now = Date.now();
      setDemoState((prev) => {
        const pingItem: ActivityItem = {
          id: `ping_${viewingWeekId}_${dayKey}_${ping}_${activeUserIdentity.uid}`,
          squadId: prev.squad.id,
          actorId: activeUserIdentity.uid,
          actorName: activeUserIdentity.displayName,
          type: 'ping',
          message: `${activeUserIdentity.displayName} is ${labels[ping]}`,
          dayKey,
          readBy: [activeUserIdentity.uid],
          createdAtMs: now,
        };
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.uid === activeUserIdentity.uid
              ? {
                  ...m,
                  liveStatus: ping,
                  liveStatusDayKey: ping === 'idle' ? '' : dayKey,
                  statusUpdatedAt: ping === 'idle' ? 0 : now,
                  liveStatusUpdatedAtMs: ping === 'idle' ? 0 : now,
                }
              : m
          ),
          activities: upsertPingActivity(prev.activities, pingItem, 40),
        };
      });
      showToast(`Status updated: ${labels[ping]}`);
      return;
    }

    await sendLivePingInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      dayKey,
      ping
    );
    showToast(`Status updated: ${labels[ping]}`);
  };

  const handleCompleteWorkout = async (session: DaySession) => {
    if (!activeSquad) return;
    const sessionWeekId = session.weekId || viewingWeekId;
    if (!hasSessionStarted(sessionWeekId, session.dayKey, session.time, Date.now())) {
      return;
    }
    manuallyUndoneKeysRef.current.delete(`${sessionWeekId}:${session.dayKey}`);
    if (isDemoMode) {
      const now = Date.now();
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        weekDays[session.dayKey] = {
          ...session,
          status: 'completed',
          lastActionBy: activeUserIdentity.uid,
          lastActionByName: activeUserIdentity.displayName,
        };
        return {
          ...prev,
          squad: { ...prev.squad, streakCount: prev.squad.streakCount + 1 },
          members: prev.members.map((m) =>
            m.uid === activeUserIdentity.uid
              ? {
                  ...m,
                  liveStatus: 'idle',
                  liveStatusDayKey: '',
                  statusUpdatedAt: 0,
                  liveStatusUpdatedAtMs: 0,
                }
              : m
          ),
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
          activities: appendDemoActivity(
            prev,
            'completed',
            `${activeUserIdentity.displayName} completed ${DAY_FULL_NAMES[session.dayKey]}'s workout (${session.muscles.join(' + ')})`,
            session.dayKey
          ),
        };
      });
      showToast('Workout Done — Muscle tracker updated');
      return;
    }

    await completeWorkoutInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      session,
      activeSquad.streakCount
    );
    showToast('Workout Done — Muscle tracker updated');
  };

  const handleUndoComplete = async (session: DaySession) => {
    if (!activeSquad || session.status !== 'completed') return;
    const sessionWeekId = session.weekId || viewingWeekId;
    if (!canUndoCompletedSession(sessionWeekId, session.dayKey, Date.now())) {
      return;
    }
    manuallyUndoneKeysRef.current.add(`${sessionWeekId}:${session.dayKey}`);
    if (isDemoMode) {
      const now = Date.now();
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        weekDays[session.dayKey] = {
          ...session,
          status: 'locked_in',
          lastActionBy: activeUserIdentity.uid,
          lastActionByName: activeUserIdentity.displayName,
        };
        return {
          ...prev,
          squad: {
            ...prev.squad,
            streakCount: Math.max(0, prev.squad.streakCount - 1),
          },
          members: prev.members.map((m) =>
            m.uid === activeUserIdentity.uid && m.liveStatus === 'done'
              ? {
                  ...m,
                  liveStatus: 'idle',
                  liveStatusDayKey: session.dayKey,
                  liveStatusUpdatedAtMs: now,
                }
              : m
          ),
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
        };
      });
      showToast('Reverted workout to Locked In');
      return;
    }

    await undoWorkoutDoneInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      session,
      activeSquad.streakCount
    );
    showToast('Reverted workout to Locked In');
  };

  const handleToggleRestDay = async (dayKey: DayKey, isRestDay: boolean) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
        if (isRestDay) {
          weekDays[dayKey] = {
            ...createEmptyDaySession(dayKey, prev.squad.id, viewingWeekId),
            isRestDay: true,
            proposedBy: activeUserIdentity.uid,
            proposedByName: activeUserIdentity.displayName,
            lastActionBy: activeUserIdentity.uid,
            lastActionByName: activeUserIdentity.displayName,
          };
        } else {
          delete weekDays[dayKey];
        }
        return {
          ...prev,
          daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: weekDays },
        };
      });
      showToast(
        isRestDay
          ? `${DAY_FULL_NAMES[dayKey]} marked as Rest Day`
          : `Removed Rest Day for ${DAY_FULL_NAMES[dayKey]}`
      );
      return;
    }

    const existsAlready = Boolean(fsDaysMap[dayKey]);
    await setRestDayInFirestore(
      activeUserIdentity,
      activeSquad.id,
      viewingWeekId,
      dayKey,
      isRestDay,
      existsAlready
    );
    showToast(
      isRestDay
        ? `${DAY_FULL_NAMES[dayKey]} marked as Rest Day`
        : `Removed Rest Day for ${DAY_FULL_NAMES[dayKey]}`
    );
  };

  const handleSaveTemplate = async (template: WorkoutTemplate) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => {
        const existing = prev.squad.templates || [];
        const next = [
          template,
          ...existing.filter((t) => t.name.toLowerCase() !== template.name.toLowerCase()),
        ].slice(0, 12);
        return {
          ...prev,
          squad: {
            ...prev.squad,
            templates: next,
          },
        };
      });
      showToast(`Saved preset "${template.name}"`);
      return;
    }

    await saveWorkoutTemplateInFirestore(
      activeSquad.id,
      activeSquad.templates || [],
      template
    );
    showToast(`Saved preset "${template.name}"`);
  };

  const handleAddCustomMuscle = async (muscleName: string) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        squad: {
          ...prev.squad,
          customMuscles: Array.from(new Set([...prev.squad.customMuscles, muscleName])).slice(0, 20),
        },
      }));
      showToast(`Added custom muscle: ${muscleName}`);
      return;
    }

    await addCustomMuscleInFirestore(activeSquad.id, activeSquad.customMuscles, muscleName);
    showToast(`Added custom muscle: ${muscleName}`);
  };

  const handleToggleMuscleComplete = async (muscleName: string) => {
    if (!activeSquad) return;
    if (isDemoMode) {
      setDemoState((prev) => {
        const weekDoc = prev.weeks[viewingWeekId] || {
          weekId: viewingWeekId,
          squadId: prev.squad.id,
          completedMusclesOverride: [],
        };
        const exists = weekDoc.completedMusclesOverride.some(
          (m) => m.toLowerCase() === muscleName.toLowerCase()
        );
        const nextOverride = exists
          ? weekDoc.completedMusclesOverride.filter(
              (m) => m.toLowerCase() !== muscleName.toLowerCase()
            )
          : [...weekDoc.completedMusclesOverride, muscleName];
        return {
          ...prev,
          weeks: {
            ...prev.weeks,
            [viewingWeekId]: { ...weekDoc, completedMusclesOverride: nextOverride },
          },
        };
      });
      return;
    }

    await toggleManualMuscleOverrideInFirestore(
      activeSquad.id,
      viewingWeekId,
      activeWeekDoc?.completedMusclesOverride || [],
      muscleName,
      Boolean(activeWeekDoc)
    );
  };

  const handleRepeatLastWeek = async () => {
    if (!activeSquad) return;
    setIsRepeating(true);
    try {
      if (isDemoMode) {
        const cloned = cloneWeekForRepeatLastWeek(
          prevDaysMap,
          viewingWeekId,
          activeSquad.id,
          activeUserIdentity.uid,
          activeUserIdentity.displayName
        );
        if (cloned.length === 0) {
          showToast('No sessions found in last week');
          return;
        }
        setDemoState((prev) => {
          const nextDays = { ...(prev.daysByWeek[viewingWeekId] || {}) };
          for (const d of cloned) {
            if (nextDays[d.dayKey]?.status !== 'completed') {
              nextDays[d.dayKey] = d;
            }
          }
          return {
            ...prev,
            daysByWeek: { ...prev.daysByWeek, [viewingWeekId]: nextDays },
            activities: appendDemoActivity(
              prev,
              'repeated_week',
              `${activeUserIdentity.displayName} repeated last week's split (${cloned.length} sessions proposed)`,
              ''
            ),
          };
        });
        showToast(`Repeated ${cloned.length} sessions from last week`);
        return;
      }

      const count = await repeatLastWeekInFirestore(
        activeUserIdentity,
        activeSquad.id,
        viewingWeekId,
        activeDaysMap
      );
      showToast(
        count > 0
          ? `Repeated ${count} sessions from last week`
          : 'No sessions found in last week'
      );
    } finally {
      setIsRepeating(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!activeSquad) return;
    const unreadIds = activeActivities
      .filter((a) => !a.readBy.includes(activeUserId))
      .map((a) => a.id);
    if (unreadIds.length === 0) return;

    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        activities: prev.activities.map((a) =>
          a.readBy.includes(activeUserId)
            ? a
            : { ...a, readBy: [...a.readBy, activeUserId] }
        ),
      }));
      return;
    }

    await markActivitiesReadInFirestore(activeUserId, activeSquad.id, unreadIds);
  };

  const handleOpenActivityFromBell = () => {
    setActiveTab('activity');
    void handleMarkAllRead();
  };

  const handleDownloadIcs = (session: DaySession) => {
    downloadSessionIcs(session, viewingWeekId, activeSquad?.name || 'LOCKIN Squad');
    showToast('Apple Calendar (.ics) event downloaded');
  };

  const handleQuickPlanMissingMuscle = (alert: MissingMuscleAlert) => {
    const suggestedExercises: ExerciseItem[] = getSuggestedExercisesForMuscles(
      [alert.suggestedMuscle],
      [],
      3
    ).map((name, idx) => ({
      id: `${alert.suggestedDayKey}_prefill_${Date.now()}_${idx}`,
      name,
      done: false,
    }));
    setPlanDrawerPrefill({
      muscles: [alert.suggestedMuscle],
      exercises: suggestedExercises,
    });
    setPlanDrawerDay(alert.suggestedDayKey);
  };

  const handleDismissMissingMuscleAlert = (muscleName: string) => {
    const dismissKey = `${viewingWeekId}:${muscleName.toLowerCase()}`;
    setDismissedMissingAlerts((prev) => ({ ...prev, [dismissKey]: true }));
  };

  // Personal Machine & Weight Notebook Handlers
  const handleAddCustomNotebookCategory = async (categoryName: string) => {
    const clean = sanitizeText(categoryName, 30);
    if (!clean) return;

    if (isDemoMode) {
      setDemoState((prev) => {
        const existing = prev.notebookCustomCategoriesByUserId?.[activeUserId] || [];
        if (existing.some((c) => c.trim().toLowerCase() === clean.toLowerCase())) {
          return prev;
        }
        return {
          ...prev,
          notebookCustomCategoriesByUserId: {
            ...(prev.notebookCustomCategoriesByUserId || {}),
            [activeUserId]: [...existing, clean].slice(0, 20),
          },
        };
      });
      showToast(`Added "${clean}" category`);
      return;
    }

    await addCustomNotebookCategoryInFirestore(
      activeUserId,
      userProfile?.notebookCustomCategories || [],
      clean
    );
    showToast(`Added "${clean}" category`);
  };

  const handleCreateNotebookEntry = async (
    category: string,
    machineName: string,
    weightKg: number,
    note: string,
    reps: string = '',
    seat: string = ''
  ) => {
    const cleanCategory = sanitizeText(category, 30) || 'Chest';
    const cleanMachine = sanitizeText(machineName, 60);
    if (!cleanMachine) return;
    const safeWeight = roundWeightKg(Math.min(2000, Math.max(0, weightKg)));
    const cleanNote = sanitizeText(note, 100);
    const cleanReps = sanitizeText(reps, 30);
    const cleanSeat = sanitizeText(seat, 30);

    if (isDemoMode) {
      const entryId = createSafeId('nb');
      const nowDate = new Date();
      const entry: NotebookEntry = {
        id: entryId,
        uid: activeUserId,
        category: cleanCategory,
        machineName: cleanMachine,
        weightKg: safeWeight,
        weightHistory: upsertWeightHistory([], safeWeight, nowDate),
        ...(cleanReps ? { reps: cleanReps } : {}),
        ...(cleanSeat ? { seat: cleanSeat } : {}),
        note: cleanNote,
        updatedAtMs: nowDate.getTime(),
      };
      setDemoState((prev) => {
        const existing = prev.notebookEntriesByUserId?.[activeUserId] || [];
        return {
          ...prev,
          notebookEntriesByUserId: {
            ...(prev.notebookEntriesByUserId || {}),
            [activeUserId]: [entry, ...existing],
          },
        };
      });
      showToast(`Saved ${cleanMachine}`);
      return;
    }

    await createNotebookEntryInFirestore(
      activeUserId,
      cleanCategory,
      cleanMachine,
      safeWeight,
      cleanNote,
      cleanReps,
      cleanSeat
    );
    showToast(`Saved ${cleanMachine}`);
  };

  const handleUpdateNotebookEntry = async (
    entry: NotebookEntry,
    updates: { machineName: string; weightKg: number; note: string; reps?: string; seat?: string }
  ) => {
    const cleanMachine = sanitizeText(updates.machineName, 60);
    if (!cleanMachine) return;
    const safeWeight = roundWeightKg(Math.min(2000, Math.max(0, updates.weightKg)));
    const cleanNote = sanitizeText(updates.note, 100);
    const cleanReps =
      typeof updates.reps === 'string' ? sanitizeText(updates.reps, 30) : entry.reps || '';
    const cleanSeat =
      typeof updates.seat === 'string' ? sanitizeText(updates.seat, 30) : entry.seat || '';
    const weightTransition = computeNotebookWeightUpdate(entry.weightKg, safeWeight);
    const nextWeightHistory = weightTransition.changed
      ? upsertWeightHistory(entry.weightHistory, safeWeight, new Date(), {
          previousWeight: entry.previousWeight,
          currentWeightKg: entry.weightKg,
          updatedAtMs: entry.updatedAtMs,
        })
      : undefined;

    if (isDemoMode) {
      const now = Date.now();
      setDemoState((prev) => {
        const existing = prev.notebookEntriesByUserId?.[activeUserId] || [];
        return {
          ...prev,
          notebookEntriesByUserId: {
            ...(prev.notebookEntriesByUserId || {}),
            [activeUserId]: existing.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    machineName: cleanMachine,
                    weightKg: safeWeight,
                    ...(weightTransition.changed
                      ? {
                          previousWeight: weightTransition.previousWeight,
                          weightHistory: nextWeightHistory,
                        }
                      : {}),
                    reps: cleanReps,
                    seat: cleanSeat,
                    note: cleanNote,
                    updatedAtMs: now,
                  }
                : item
            ),
          },
        };
      });
      showToast(`Updated ${cleanMachine}`);
      return;
    }

    await updateNotebookEntryInFirestore(activeUserId, entry.id, {
      machineName: cleanMachine,
      weightKg: safeWeight,
      ...(weightTransition.changed
        ? {
            previousWeight: weightTransition.previousWeight,
            weightHistory: nextWeightHistory,
          }
        : {}),
      reps: cleanReps,
      seat: cleanSeat,
      note: cleanNote,
    });
    showToast(`Updated ${cleanMachine}`);
  };

  const handleQuickAdjustNotebookWeight = async (entry: NotebookEntry, deltaKg: number) => {
    const nextWeight = adjustWeightKg(entry.weightKg, deltaKg);
    const weightTransition = computeNotebookWeightUpdate(entry.weightKg, nextWeight);
    if (!weightTransition.changed) return;
    const nextWeightHistory = upsertWeightHistory(
      entry.weightHistory,
      weightTransition.weightKg,
      new Date(),
      {
        previousWeight: entry.previousWeight,
        currentWeightKg: entry.weightKg,
        updatedAtMs: entry.updatedAtMs,
      }
    );

    if (isDemoMode) {
      const now = Date.now();
      setDemoState((prev) => {
        const existing = prev.notebookEntriesByUserId?.[activeUserId] || [];
        return {
          ...prev,
          notebookEntriesByUserId: {
            ...(prev.notebookEntriesByUserId || {}),
            [activeUserId]: existing.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    weightKg: weightTransition.weightKg,
                    previousWeight: weightTransition.previousWeight,
                    weightHistory: nextWeightHistory,
                    updatedAtMs: now,
                  }
                : item
            ),
          },
        };
      });
      return;
    }

    await updateNotebookEntryInFirestore(activeUserId, entry.id, {
      weightKg: weightTransition.weightKg,
      previousWeight: weightTransition.previousWeight,
      weightHistory: nextWeightHistory,
    });
  };

  const handleDeleteNotebookEntry = async (entryId: string) => {
    if (isDemoMode) {
      setDemoState((prev) => {
        const existing = prev.notebookEntriesByUserId?.[activeUserId] || [];
        return {
          ...prev,
          notebookEntriesByUserId: {
            ...(prev.notebookEntriesByUserId || {}),
            [activeUserId]: existing.filter((item) => item.id !== entryId),
          },
        };
      });
      showToast('Deleted notebook entry');
      return;
    }

    await deleteNotebookEntryInFirestore(activeUserId, entryId);
    showToast('Deleted notebook entry');
  };

  const isInitialBootstrapLoading =
    !isDemoMode &&
    (authLoading ||
      (Boolean(firebaseUser) && (!userProfileLoaded || (Boolean(userSquadId) && !fsSquadLoaded))));

  if (isInitialBootstrapLoading) {
    return (
      <div
        data-testid="auth-splash-screen"
        className="lockin-launch"
        role="status"
        aria-label="Loading LOCKIN"
      >
        <style>{`
          .lockin-launch {
            position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center;
            background: #000000 !important; color: #08df70 !important; padding: 0;
          }
          .lockin-launch-word {
            display: block; color: #08df70 !important;
            font-family: Arial, Helvetica, sans-serif;
            font-size: clamp(36px, 8.6vw, 100px); font-weight: 800;
            letter-spacing: -.025em; line-height: 1;
            animation: lockin-word-reveal .38s cubic-bezier(.2,.8,.2,1) both;
          }
          @keyframes lockin-word-reveal { from { opacity: 0; transform: scale(.97); } to { opacity: 1; transform: none; } }
          @media (prefers-reduced-motion: reduce) { .lockin-launch-word { animation: none; } }
        `}</style>
        <div className="lockin-launch-content" aria-hidden="true">
          <span className="lockin-launch-word"><span style={{ color: "#FFFFFF" }}>LOCK</span><span style={{ color: "#08DF70" }}>IN</span></span>
        </div>
      </div>
    );
  }

  // Render Auth or Squad Onboarding Gate
  if (!isDemoMode && (!firebaseUser || !activeSquad)) {
    return (
      <>
        <AuthOnboardingScreen
          isSignedIn={Boolean(firebaseUser)}
          userName={userProfile?.nickname?.trim() || 'Athlete'}
          initialInviteCode={initialJoinCode}
          authLoading={signInLoading}
          actionLoading={actionLoading}
          errorMessage={errorBanner}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onEnterDemoMode={() => setIsDemoMode(true)}
          onCreateSquad={(name) => void handleCreateSquad(name)}
          onJoinSquad={(code) => void handleJoinSquad(code)}
          onSignOut={() => void handleSignOut()}
        />
        <ProfileModal
          isOpen={needsProfileSetup || profileModalOpen}
          isRequiredSetup={needsProfileSetup}
          initialNickname={userProfile?.nickname || ''}
          initialAvatarUrl={userProfile?.avatarUrl || ''}
          initialAppearance={activeAppearance}
          saving={profileSaving}
          errorMessage={profileError}
          pushStatus={pushEnv.status}
          pushLoading={pushLoading}
          pushMessage={pushFeedback || pushEnv.message || null}
          onEnableNotifications={() => void handleEnableNotifications()}
          onClose={() => {
            setPreviewAppearance(null);
            setProfileError(null);
            setProfileModalOpen(false);
          }}
          onPreviewAppearance={(next) => setPreviewAppearance(next)}
          onSaveProfile={handleSaveProfile}
          onSaveAvatarImmediate={handleSaveAvatarImmediate}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="lockin-shell min-h-dvh bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col">
      {/* Compact Sticky Top App Bar (52px + safe-area) */}
      <header className="lockin-topbar sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-app-translucent)] backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-[52px] max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          {/* Left: Brand + Mobile Squad Pill */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="lockin-brand-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]">
              <Dumbbell className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              LOCKIN
            </span>
            {activeSquad?.name && (
              <span
                data-testid="mobile-squad-badge"
                className="lg:hidden truncate max-w-[92px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                {activeSquad.name.toUpperCase()}
              </span>
            )}
          </div>

          {/* Center (Desktop >= 768px): Uppercase Squad Name + Navigation Tabs */}
          <div className="hidden lg:flex items-center gap-3 min-w-0">
            {activeSquad?.name && (
              <span
                data-testid="desktop-squad-name"
                className="hidden xl:block max-w-[100px] truncate text-xs font-semibold text-[var(--text-muted)]"
              >
                {activeSquad.name.toUpperCase()}
              </span>
            )}
            <nav
              aria-label="Desktop navigation"
              className="lockin-desktop-nav flex items-center gap-1 rounded-xl p-1"
            >
              <button type="button" onClick={() => setActiveTab('home')} aria-current={activeTab === 'home' ? 'page' : undefined} className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors">
                Home
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('week')}
                aria-current={activeTab === 'week' ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'week'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('activity');
                  void handleMarkAllRead();
                }}
                aria-current={activeTab === 'activity' ? 'page' : undefined}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'activity'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Activity</span>
                {unreadCount > 0 && (
                  <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#FF3B30] align-middle" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('squad')}
                aria-current={activeTab === 'squad' ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'squad'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Squad
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('notebook')}
                data-testid="desktop-nav-notebook"
                aria-current={(activeTab === 'notebook' || activeTab === 'progress') ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  (activeTab === 'notebook' || activeTab === 'progress')
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Notebook
              </button>
            </nav>
          </div>

          {/* Right: Enable Notifications + Profile Avatar + Notification Bell */}
          <div className="flex items-center gap-1.5 shrink-0">
            {pushEnv.status !== 'enabled' &&
              !(
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) && (
                <button
                  type="button"
                  onClick={() => void handleEnableNotifications()}
                  disabled={pushLoading}
                  data-testid="header-enable-notifications-btn"
                  className="hidden xl:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)] hover:brightness-110 transition-all disabled:opacity-60"
                >
                  <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{pushLoading ? 'Enabling…' : 'Enable Notifications'}</span>
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                setProfileError(null);
                setProfileModalOpen(true);
              }}
              data-testid="header-profile-button"
              aria-label={`Edit profile (${activeUserIdentity.displayName})`}
              className="inline-flex min-h-[44px] max-w-[84px] sm:max-w-[150px] items-center gap-2 rounded-xl px-2 py-1 text-left hover:bg-[var(--bg-card)] transition-colors"
            >
              {activeUserIdentity.photoURL ? (
                <img
                  src={activeUserIdentity.photoURL}
                  alt={activeUserIdentity.displayName}
                  className="h-7 w-7 shrink-0 rounded-full object-cover border border-[var(--border-strong)]"
                />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)]">
                  {activeUserIdentity.displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden sm:block truncate text-xs font-semibold text-[var(--text-primary)]">
                {activeUserIdentity.displayName}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenActivityFromBell}
              aria-label={
                unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
              }
              className="relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  data-testid="unread-bell-dot"
                  className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#FF3B30] ring-2 ring-[var(--bg-app)]"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-2xl whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* Main Content */}
      <main className="lockin-main mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-5 sm:pt-8 pb-32 lg:pb-8">
        {activeTab === 'home' && activeSquad && (
          <DashboardView
            name={activeUserIdentity.displayName}
            weekId={currentWeekId}
            today={todayKey}
            days={isDemoMode ? currentWeekDaysMap : (fsMonthDaysByWeek[currentWeekId] || currentWeekDaysMap)}
            loading={!isDemoMode && !fsMonthDaysByWeek[currentWeekId]}
            squad={activeSquad}
            members={activeMembers}
            notebook={activeNotebookEntries}
            activities={activeActivities}
            nowMs={nowMs}
            onWeek={(day) => {
              setViewingWeekId(currentWeekId);
              setDashboardFocusDay(day || null);
              setActiveTab('week');
            }}
            onNotebook={() => setActiveTab('notebook')}
            onProgress={() => setActiveTab('progress')}
            onSquad={() => setActiveTab('squad')}
            onActivity={handleOpenActivityFromBell}
          />
        )}

        {activeTab === 'week' && (
          <div className="lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-6">
            {/* Primary Schedule Column */}
            <div className="space-y-3.5 min-w-0">
              {/* Sticky Week Navigation Toggle + Weekly Muscle Tracker */}
              <div
                data-testid="sticky-week-controls"
                className="sticky top-[calc(52px+env(safe-area-inset-top,0px))] z-20 -mx-4 px-4 pt-1.5 pb-2.5 bg-[var(--bg-app-translucent)] backdrop-blur-md border-b border-[var(--border-subtle)] sm:mx-0 sm:px-0 sm:pt-0 sm:pb-2 sm:border-b-0 lg:top-[64px] space-y-2.5"
              >
                <div
                  data-testid="week-switcher"
                  className="flex items-center justify-between gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
                >
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setViewingWeekId((w) => getPreviousWeekId(w))}
                      aria-label="Previous week"
                      className="flex min-h-[44px] min-w-[36px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingWeekId(currentWeekId)}
                      aria-pressed={viewingWeekId === currentWeekId}
                      className={`min-h-[44px] rounded-xl px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        viewingWeekId === currentWeekId
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      This Week
                    </button>
                  </div>

                  <div className="flex flex-col items-center justify-center px-1.5 text-center min-w-0">
                    <span
                      data-testid="week-range-label"
                      className="text-xs font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap"
                    >
                      {formatWeekRangeLabel(viewingWeekId)}
                    </span>
                    {viewingWeekId !== currentWeekId &&
                      viewingWeekId !== getNextWeekId(currentWeekId) && (
                        <span className="text-[10px] font-medium text-[var(--text-muted)] whitespace-nowrap">
                          {getWeekContextLabel(viewingWeekId, currentWeekId)}
                        </span>
                      )}
                  </div>

                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setViewingWeekId(getNextWeekId(currentWeekId))}
                      aria-pressed={viewingWeekId === getNextWeekId(currentWeekId)}
                      className={`min-h-[44px] rounded-xl px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        viewingWeekId === getNextWeekId(currentWeekId)
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      Next Week
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingWeekId((w) => getNextWeekId(w))}
                      aria-label="Next week"
                      className="flex min-h-[44px] min-w-[36px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Pinned Weekly Muscle Tracker Bar */}
                <MuscleTrackerBar
                  summary={muscleSummary}
                  streakCount={activeSquad?.streakCount || 0}
                  hasPrevWeekSessions={hasPrevWeekSessions}
                  missingMuscleAlert={missingMuscleAlert}
                  onToggleMuscleComplete={(m) => void handleToggleMuscleComplete(m)}
                  onAddCustomMuscle={(m) => void handleAddCustomMuscle(m)}
                  onRepeatLastWeek={() => void handleRepeatLastWeek()}
                  onQuickPlanMissingMuscle={handleQuickPlanMissingMuscle}
                  onDismissMissingMuscleAlert={handleDismissMissingMuscleAlert}
                  isRepeating={isRepeating}
                />
              </div>

              {/* 7-Day Vertical Card Stack */}
              <section
                aria-label="Weekly schedule"
                className={effectiveAppearance.cardDensity === 'compact' ? 'space-y-2' : 'space-y-3'}
              >
                {orderedDays.map((dayKey) => {
                  const session =
                    activeDaysMap[dayKey] ||
                    createEmptyDaySession(dayKey, activeSquad?.id || '', viewingWeekId);
                  const isToday = viewingWeekId === currentWeekId && dayKey === todayKey;
                  const isPast = isDayInPast(viewingWeekId, dayKey, currentWeekId, todayKey);

                  return (
                    <DaySessionCard
                      key={`${viewingWeekId}-${dayKey}`}
                      dayKey={dayKey}
                      weekId={viewingWeekId}
                      session={session}
                      isToday={isToday}
                      isPast={isPast}
                      isCurrentWeek={viewingWeekId === currentWeekId}
                      nowMs={nowMs}
                      cardDensity={effectiveAppearance.cardDensity}
                      currentUserId={activeUserId}
                      members={activeMembers}
                      memberJoinDateByUid={memberJoinDateByUid}
                      currentWeekDays={currentWeekDaysMap}
                      onPlanOrEdit={(dk) => {
                        setPlanDrawerPrefill(null);
                        setPlanDrawerDay(dk);
                      }}
                      onLockIn={(s) => void handleLockIn(s)}
                      onLiftSolo={(s) => void handleLiftSolo(s)}
                      onSuggestOtherTime={(dk, t) =>
                        setCounterDrawerState({ dayKey: dk, currentTime: t })
                      }
                      onNudgePartner={(s) => void handleNudgePartner(s)}
                      onToggleExercise={(s, exId) => void handleToggleExercise(s, exId)}
                      onAddInlineExercise={(s, name) => void handleAddInlineExercise(s, name)}
                      onSendLivePing={(dk, ping) => void handleSendLivePing(dk, ping)}
                      onCompleteWorkout={(s) => void handleCompleteWorkout(s)}
                      onUndoComplete={(s) => void handleUndoComplete(s)}
                      onDownloadIcs={handleDownloadIcs}
                      onShareWorkout={(s) => setShareModalSession(s)}
                      onCantMakeIt={(s) => setCantMakeItSession(s)}
                      onToggleRestDay={(dk, val) => void handleToggleRestDay(dk, val)}
                    />
                  );
                })}
              </section>
            </div>

            {/* Desktop Companion Rail (Squad Status + Live Activity + PWA Install) */}
            <aside className="hidden lg:block lg:sticky lg:top-[68px] space-y-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">{activeSquad?.name}</h2>
                  <span className="font-mono text-xs font-bold text-[var(--accent-text)] tabular-nums">
                    {activeSquad?.inviteCode}
                  </span>
                </div>
                <div className="space-y-2">
                  {activeMembers.map((m) => {
                    const isYou = m.uid === activeUserId;
                    const stats = memberConsistencyStats[m.uid] || {
                      monthlyCompletedCount: 0,
                      activeWeeklyStreak: 0,
                    };
                    const statsLabel = `${stats.monthlyCompletedCount} this mo · ${stats.activeWeeklyStreak}w streak`;
                    const effectiveStatus = getEffectiveLiveStatus(m, currentWeekDaysMap, nowMs);
                    const statusText =
                      effectiveStatus === 'on_my_way'
                        ? 'On My Way'
                        : effectiveStatus === 'late_10'
                          ? '+10 Min Late'
                          : effectiveStatus === 'at_gym'
                            ? 'At the Gym'
                            : effectiveStatus === 'done'
                              ? 'Workout Done'
                              : 'Ready';

                    if (isYou) {
                      return (
                        <button
                          key={m.uid}
                          type="button"
                          onClick={() => {
                            setProfileError(null);
                            setProfileModalOpen(true);
                          }}
                          aria-label="Edit your profile"
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-1.5 py-1.5 -mx-1.5 text-left text-xs hover:bg-[var(--bg-surface)] transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {m.photoURL ? (
                              <img
                                src={m.photoURL}
                                alt={m.displayName}
                                className="h-6 w-6 shrink-0 rounded-full object-cover border border-[var(--border-strong)]"
                              />
                            ) : (
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[10px] font-bold text-[var(--text-primary)]">
                                {m.displayName.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <span className="block truncate font-semibold text-[var(--text-primary)]">
                                {m.displayName} (You)
                              </span>
                              <span
                                data-testid={`sidebar-member-stats-${m.uid}`}
                                className="block truncate text-[10px] font-medium text-[var(--text-muted)] tabular-nums"
                              >
                                {statsLabel}
                              </span>
                            </div>
                          </div>
                          <span className="text-[var(--status-green-text)] font-medium shrink-0">
                            {statusText}
                          </span>
                        </button>
                      );
                    }

                    return (
                      <div
                        key={m.uid}
                        className="flex items-center justify-between gap-2 py-0.5 text-xs text-[var(--text-muted)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {m.photoURL ? (
                            <img
                              src={m.photoURL}
                              alt={m.displayName}
                              className="h-6 w-6 shrink-0 rounded-full object-cover border border-[var(--border-strong)]"
                            />
                          ) : (
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[10px] font-bold text-[var(--text-primary)]">
                              {m.displayName.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <span className="block truncate font-semibold text-[var(--text-primary)]">
                              {m.displayName}
                            </span>
                            <span
                              data-testid={`sidebar-member-stats-${m.uid}`}
                              className="block truncate text-[10px] font-medium text-[var(--text-muted)] tabular-nums"
                            >
                              {statsLabel}
                            </span>
                          </div>
                        </div>
                        <span className="text-[var(--status-green-text)] font-medium shrink-0">
                          {statusText}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-1 empty:hidden">
                  <PWAInstallButton variant="pill" />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">Recent Activity</h2>
                  <button
                    type="button"
                    onClick={handleOpenActivityFromBell}
                    className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    View all
                  </button>
                </div>
                <ul className="mt-3 space-y-2.5">
                  {dedupeConsecutiveActivities(activeActivities, activeMembers)
                    .slice(0, 4)
                    .map((act) => (
                      <li
                        key={act.id}
                        className="flex items-start justify-between gap-2 text-xs leading-snug"
                      >
                        <span className="text-[var(--text-secondary)] min-w-0">
                          {resolveActivityMessage(act, activeMembers)}
                        </span>
                        <time
                          dateTime={new Date(act.createdAtMs).toISOString()}
                          data-testid="sidebar-activity-timestamp"
                          className="shrink-0 text-[11px] font-medium text-[var(--text-muted)] tabular-nums whitespace-nowrap"
                        >
                          {formatActivityTimestamp(act.createdAtMs)}
                        </time>
                      </li>
                    ))}
                </ul>
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'activity' && (
          <div className="mx-auto max-w-2xl">
            <section className="dashboard-panel mb-4 space-y-3" aria-label="Smart notification settings">
              <h2 className="dashboard-heading">Smart reminders</h2>
              <p className="text-sm text-[var(--text-muted)]">Get a reminder for confirmed workouts while Lock-in is open. Your existing squad push notifications are unchanged.</p>
              <label className="progress-field">
                <span>Remind me before a workout</span>
                <select value={reminderMinutes} disabled={!reminderKey} onChange={event => {
                  const minutes = Number(event.target.value);
                  setReminderSettings({key: reminderKey, minutes});
                  try { localStorage.setItem(reminderKey, String(minutes)); } catch { /* storage unavailable */ }
                }}>
                  <option value={0}>Off</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                </select>
              </label>
              <p className="text-xs text-[var(--text-muted)]">Settings are saved on this device. Reminders are not sent when the app is closed.</p>
            </section>
            <ActivityFeedView
              activities={activeActivities}
              currentUserId={activeUserId}
              members={activeMembers}
              onMarkAllRead={() => void handleMarkAllRead()}
            />
          </div>
        )}

        {activeTab === 'squad' && activeSquad && (
          <div className="mx-auto max-w-2xl">
            <SquadView
              squad={activeSquad}
              members={activeMembers}
              memberStats={memberConsistencyStats}
              competitionDaysByWeek={analyticsDaysByWeek}
              memberJoinDates={memberJoinDateByUid}
              daysByWeek={combinedDaysByWeek}
              activities={activeActivities}
              heatmapYear={heatmapYear}
              joinDateStr={activeUserJoinDateStr}
              onChangeHeatmapYear={setHeatmapYear}
              currentWeekDays={currentWeekDaysMap}
              userBailCountsByUid={userBailCountsByUid}
              nowMs={nowMs}
              currentUserId={activeUserId}
              isDemoMode={isDemoMode}
              pushStatus={pushEnv.status}
              pushLoading={pushLoading}
              onEnableNotifications={() => void handleEnableNotifications()}
              onEditProfile={() => {
                setProfileError(null);
                setProfileModalOpen(true);
              }}
              onNudgeMember={(member) => void handleNudgeMember(member)}
              onSwitchDemoActor={(uid) => {
                setDemoState((prev) => ({ ...prev, activeUserId: uid }));
                showToast('Switched partner view');
              }}
              onLeaveSquad={() => void handleLeaveSquad()}
              onSignOut={() => void handleSignOut()}
            />
          </div>
        )}

        {activeTab === 'progress' && (
          <div className="mx-auto max-w-3xl">
            <React.Suspense fallback={<div className="dashboard-panel" role="status">Loading progress…</div>}>
              <ProgressView
                entries={activeNotebookEntries.filter(entry => entry.uid === activeUserId)}
                daysByWeek={analyticsDaysByWeek}
                userId={activeUserId}
                joined={activeUserJoinDateStr}
                nowMs={nowMs}
                attendanceLoading={analyticsLoading}
                onNotebook={() => setActiveTab('notebook')}
              />
            </React.Suspense>
          </div>
        )}

        {activeTab === 'notebook' && (() => {
          const todaySession = currentWeekDaysMap[todayKey];
          const todayMusclesForNotebook =
            todaySession &&
            todaySession.status !== 'unscheduled' &&
            !todaySession.isRestDay &&
            todaySession.muscles.length > 0
              ? todaySession.muscles
              : [];
          const isTodayWorkoutCompleted = Boolean(
            todaySession && todaySession.status === 'completed'
          );
          return (
            <div className="mx-auto max-w-3xl">
              <NotebookView
                entries={activeNotebookEntries}
                onProgress={() => setActiveTab('progress')}
                customCategories={activeNotebookCustomCategories}
                todayMuscles={todayMusclesForNotebook}
                todayWorkoutCompleted={isTodayWorkoutCompleted}
                onAddCustomCategory={(name) => void handleAddCustomNotebookCategory(name)}
                onCreateEntry={(cat, machine, weight, note, reps, seat) =>
                  handleCreateNotebookEntry(cat, machine, weight, note, reps, seat)
                }
                onUpdateEntry={(entry, updates) => handleUpdateNotebookEntry(entry, updates)}
                onQuickAdjustWeight={(entry, delta) =>
                  handleQuickAdjustNotebookWeight(entry, delta)
                }
                onDeleteEntry={(entryId) => handleDeleteNotebookEntry(entryId)}
              />
            </div>
          );
        })()}
      </main>

      {/* Bottom Sticky Navigation Bar on Mobile (4 Tabs: Week, Activity, Squad, Notebook) */}
      <nav
        aria-label="Primary navigation"
        data-testid="mobile-bottom-nav"
        className="lockin-mobile-nav lg:hidden fixed z-40"
      >
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 items-center">
          <button type="button" onClick={() => setActiveTab('home')} aria-current={activeTab === 'home' ? 'page' : undefined} className="flex h-full flex-col items-center justify-center gap-1 transition-colors">
            <House className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('week')}
            aria-current={activeTab === 'week' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'week'
                ? 'text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <CalendarDays className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight">Week</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('activity');
              void handleMarkAllRead();
            }}
            aria-current={activeTab === 'activity' ? 'page' : undefined}
            className={`relative flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'activity'
                ? 'text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <div className="relative">
              <ActivityIcon className="h-[22px] w-[22px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#FF3B30]" />
              )}
            </div>
            <span className="text-[11px] font-semibold tracking-tight">Activity</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('squad')}
            aria-current={activeTab === 'squad' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'squad'
                ? 'text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Users className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight">Squad</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notebook')}
            data-testid="mobile-nav-notebook"
            aria-current={(activeTab === 'notebook' || activeTab === 'progress') ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              (activeTab === 'notebook' || activeTab === 'progress')
                ? 'text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <NotebookIcon className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight">Notebook</span>
          </button>
        </div>
      </nav>

      {/* Bottom Drawers */}
      <PlanSessionDrawer
        isOpen={Boolean(planDrawerDay)}
        dayKey={planDrawerDay}
        weekId={viewingWeekId}
        isPast={
          planDrawerDay
            ? isDayInPast(viewingWeekId, planDrawerDay, currentWeekId, todayKey)
            : false
        }
        initialSession={planDrawerDay ? activeDaysMap[planDrawerDay] || null : null}
        prefillMuscles={planDrawerPrefill?.muscles}
        prefillExercises={planDrawerPrefill?.exercises}
        customMuscles={activeSquad?.customMuscles || []}
        templates={activeSquad?.templates || []}
        onClose={() => {
          setPlanDrawerDay(null);
          setPlanDrawerPrefill(null);
        }}
        onSave={(dk, muscles, time, exs, opts) =>
          void handleSaveSession(dk, muscles, time, exs, opts)
        }
        onCancelSession={(dk) => void handleCancelSession(dk)}
        onSaveTemplate={(tpl) => void handleSaveTemplate(tpl)}
      />

      <CounterProposeDrawer
        isOpen={Boolean(counterDrawerState)}
        dayKey={counterDrawerState?.dayKey || null}
        currentTime={counterDrawerState?.currentTime || '18:00'}
        onClose={() => setCounterDrawerState(null)}
        onSubmit={(dk, newTime, note) => void handleCounterPropose(dk, newTime, note)}
      />

      <ProfileModal
        isOpen={needsProfileSetup || profileModalOpen}
        isRequiredSetup={needsProfileSetup}
        initialNickname={
          isDemoMode ? activeUserIdentity.displayName : userProfile?.nickname || ''
        }
        initialAvatarUrl={
          isDemoMode ? activeUserIdentity.photoURL : userProfile?.avatarUrl || ''
        }
        initialAppearance={activeAppearance}
        saving={profileSaving}
        errorMessage={profileError}
        pushStatus={pushEnv.status}
        pushLoading={pushLoading}
        pushMessage={pushFeedback || pushEnv.message || null}
        onEnableNotifications={() => void handleEnableNotifications()}
        onClose={() => {
          setPreviewAppearance(null);
          setProfileError(null);
          setProfileModalOpen(false);
        }}
        onPreviewAppearance={(next) => setPreviewAppearance(next)}
        onSaveProfile={handleSaveProfile}
        onSaveAvatarImmediate={handleSaveAvatarImmediate}
      />

      <ShareWorkoutModal
        isOpen={Boolean(shareModalSession)}
        session={shareModalSession}
        weekId={viewingWeekId}
        squadName={activeSquad?.name || 'LOCKIN Squad'}
        streakCount={activeSquad?.streakCount || 0}
        onClose={() => setShareModalSession(null)}
        onNotify={showToast}
      />

      <CantMakeItModal
        session={cantMakeItSession}
        weekId={cantMakeItSession?.weekId || viewingWeekId}
        isLastMinute={
          cantMakeItSession
            ? isLastMinuteBail(
                cantMakeItSession.weekId || viewingWeekId,
                cantMakeItSession.dayKey,
                cantMakeItSession.time,
                nowMs
              )
            : false
        }
        hasOtherConfirmed={
          cantMakeItSession
            ? applyCantMakeItCancel(cantMakeItSession, activeUserId).action === 'unlock'
            : false
        }
        busyAction={cantMakeItBusy}
        onClose={() => {
          if (!cantMakeItBusy) setCantMakeItSession(null);
        }}
        onCancelSession={(s) => void handleCantMakeItCancel(s)}
        onPushToTomorrow={(s) => void handleCantMakeItPushTomorrow(s)}
      />

      {errorBanner && (
        <div
          role="alert"
          className="fixed bottom-20 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[#FF3B30]/60 bg-[var(--bg-card)] px-4 py-3 text-xs font-medium text-[var(--status-red-text)] shadow-xl"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
