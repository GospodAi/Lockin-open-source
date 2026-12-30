import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { triggerSquadPushNonBlocking } from '../lib/squadPushSender';
import { selectSessionSavePushEvent } from '../utils/pushHelpers';
import type {
  ActivityType,
  DayKey,
  DaySession,
  ExerciseItem,
  LivePingType,
  UserAppearance,
  WorkoutTemplate,
} from '../types/workout';
import { normalizeAppearance } from '../utils/appearance';
import {
  applyCantMakeItCancel,
  cloneWeekForRepeatLastWeek,
  createSafeId,
  DAY_FULL_NAMES,
  generateInviteCode,
  getMondayOfWeek,
  getNextDayTarget,
  getPreviousWeekId,
  getTodayDayKey,
  sanitizeText,
} from '../utils/scheduleLogic';

export interface UserIdentity {
  uid: string;
  displayName: string;
  photoURL: string;
  nickname?: string;
  avatarUrl?: string;
  fcmToken?: string;
  appearance?: UserAppearance;
}

function sanitizeExercises(exercises: ExerciseItem[]): ExerciseItem[] {
  return exercises.slice(0, 25).map((e, idx) => ({
    id: sanitizeText(e.id || `ex_${idx}`, 64) || `ex_${idx}`,
    name: sanitizeText(e.name, 80),
    done: Boolean(e.done),
  }));
}

function sanitizeMuscles(muscles: string[]): string[] {
  return muscles
    .map((m) => sanitizeText(m, 30))
    .filter(Boolean)
    .slice(0, 15);
}

export async function createSquadInFirestore(
  user: UserIdentity,
  squadName: string
): Promise<string> {
  const cleanName = sanitizeText(squadName, 50) || `${sanitizeText(user.displayName, 20)}'s Squad`;
  const squadId = createSafeId('sq');
  const inviteCode = generateInviteCode();

  const effectiveNickname = sanitizeText(user.nickname || user.displayName, 20) || 'Athlete';
  const effectiveAvatar = sanitizeText(user.avatarUrl ?? user.photoURL, 150000);
  let resolvedFcmToken = sanitizeText(user.fcmToken || '', 4096);
  let existingBailCount = 0;
  try {
    const existingUser = await getDoc(doc(db, 'users', user.uid));
    if (existingUser.exists()) {
      const uData = existingUser.data() as { fcmToken?: string; bailCount?: number };
      if (!resolvedFcmToken) {
        resolvedFcmToken = sanitizeText(uData.fcmToken || '', 4096);
      }
      if (typeof uData.bailCount === 'number' && uData.bailCount >= 0) {
        existingBailCount = Math.min(10000, Math.floor(uData.bailCount));
      }
    }
  } catch {
    // Ignore optional user lookup failure
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'squads', squadId), {
    id: squadId,
    name: cleanName,
    inviteCode,
    createdBy: user.uid,
    memberIds: [user.uid],
    customMuscles: [],
    templates: [],
    streakCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'squads', squadId, 'members', user.uid), {
    uid: user.uid,
    displayName: effectiveNickname,
    photoURL: effectiveAvatar,
    role: 'owner',
    liveStatus: 'idle',
    liveStatusDayKey: '',
    statusUpdatedAt: 0,
    bailCount: existingBailCount,
    ...(resolvedFcmToken ? { fcmToken: resolvedFcmToken } : {}),
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'inviteCodes', inviteCode), {
    squadId,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });
  const app = normalizeAppearance(user.appearance);
  batch.set(
    doc(db, 'users', user.uid),
    {
      uid: user.uid,
      displayName: effectiveNickname,
      photoURL: effectiveAvatar,
      nickname: effectiveNickname,
      avatarUrl: effectiveAvatar,
      squadId,
      themeMode: app.themeMode,
      accentColor: app.accentColor,
      cardDensity: app.cardDensity,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await batch.commit();
    return squadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}`);
  }
}

export async function joinSquadByCodeInFirestore(
  user: UserIdentity,
  rawCode: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    throw new Error('Invite code must be 6 letters or numbers.');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'inviteCodes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `inviteCodes/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('No squad found with that invite code.');
  }

  const { squadId } = inviteSnap.data() as { squadId: string };
  const memberRef = doc(db, 'squads', squadId, 'members', user.uid);
  const existingMember = await getDoc(memberRef);
  const effectiveNickname = sanitizeText(user.nickname || user.displayName, 20) || 'Athlete';
  const effectiveAvatar = sanitizeText(user.avatarUrl ?? user.photoURL, 150000);

  const app = normalizeAppearance(user.appearance);
  if (existingMember.exists()) {
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          uid: user.uid,
          displayName: effectiveNickname,
          photoURL: effectiveAvatar,
          nickname: effectiveNickname,
          avatarUrl: effectiveAvatar,
          squadId,
          themeMode: app.themeMode,
          accentColor: app.accentColor,
          cardDensity: app.cardDensity,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
    return squadId;
  }

  const activityId = createSafeId('act');
  const displayName = effectiveNickname;
  let resolvedFcmToken = sanitizeText(user.fcmToken || '', 4096);
  let existingBailCount = 0;
  try {
    const existingUser = await getDoc(doc(db, 'users', user.uid));
    if (existingUser.exists()) {
      const uData = existingUser.data() as { fcmToken?: string; bailCount?: number };
      if (!resolvedFcmToken) {
        resolvedFcmToken = sanitizeText(uData.fcmToken || '', 4096);
      }
      if (typeof uData.bailCount === 'number' && uData.bailCount >= 0) {
        existingBailCount = Math.min(10000, Math.floor(uData.bailCount));
      }
    }
  } catch {
    // Ignore optional user lookup failure
  }
  const batch = writeBatch(db);
  batch.set(memberRef, {
    inviteCode: code,
    uid: user.uid,
    displayName,
    photoURL: effectiveAvatar,
    role: 'member',
    liveStatus: 'idle',
    liveStatusDayKey: '',
    statusUpdatedAt: 0,
    bailCount: existingBailCount,
    ...(resolvedFcmToken ? { fcmToken: resolvedFcmToken } : {}),
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'squads', squadId), {
    memberIds: arrayUnion(user.uid),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', user.uid),
    {
      uid: user.uid,
      displayName,
      photoURL: effectiveAvatar,
      nickname: effectiveNickname,
      avatarUrl: effectiveAvatar,
      squadId,
      themeMode: app.themeMode,
      accentColor: app.accentColor,
      cardDensity: app.cardDensity,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  batch.set(doc(db, 'squads', squadId, 'activities', activityId), {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: 'joined_squad' as ActivityType,
    message: `${displayName} joined the squad`,
    dayKey: '',
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return squadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}/members/${user.uid}`);
  }
}

export async function leaveSquadInFirestore(user: UserIdentity, squadId: string): Promise<void> {
  const effectiveNickname = sanitizeText(user.nickname || user.displayName, 20) || 'Athlete';
  const effectiveAvatar = sanitizeText(user.avatarUrl ?? user.photoURL, 150000);
  const batch = writeBatch(db);
  batch.update(doc(db, 'squads', squadId), {
    memberIds:
      (await getDoc(doc(db, 'squads', squadId))).data()?.memberIds?.filter(
        (id: string) => id !== user.uid
      ) || [],
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'squads', squadId, 'members', user.uid));
  const app = normalizeAppearance(user.appearance);
  batch.set(
    doc(db, 'users', user.uid),
    {
      uid: user.uid,
      displayName: effectiveNickname,
      photoURL: effectiveAvatar,
      nickname: effectiveNickname,
      avatarUrl: effectiveAvatar,
      squadId: '',
      themeMode: app.themeMode,
      accentColor: app.accentColor,
      cardDensity: app.cardDensity,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}`);
  }
}

export async function saveUserProfileInFirestore(
  userId: string,
  nickname: string,
  avatarUrl: string,
  squadId: string,
  appearance?: UserAppearance
): Promise<void> {
  const cleanNickname = sanitizeText(nickname, 20) || 'Athlete';
  const cleanAvatarUrl = sanitizeText(avatarUrl, 150000);
  const app = normalizeAppearance(appearance);
  const batch = writeBatch(db);

  batch.set(
    doc(db, 'users', userId),
    {
      uid: userId,
      displayName: cleanNickname,
      photoURL: cleanAvatarUrl,
      nickname: cleanNickname,
      avatarUrl: cleanAvatarUrl,
      squadId: squadId || '',
      themeMode: app.themeMode,
      accentColor: app.accentColor,
      cardDensity: app.cardDensity,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  if (squadId) {
    batch.update(doc(db, 'squads', squadId, 'members', userId), {
      displayName: cleanNickname,
      photoURL: cleanAvatarUrl,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
  }
}

export async function saveUserFcmTokenInFirestore(
  userId: string,
  fcmToken: string
): Promise<void> {
  const cleanToken = sanitizeText(fcmToken, 4096);
  if (!cleanToken) {
    throw new Error('Empty FCM registration token.');
  }
  const userPath = `users/${userId}`;
  const userRef = doc(db, 'users', userId);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existingData = snap.data() as {
        squadId?: string;
        fcmToken?: string;
        fcmTokens?: unknown;
      };
      const hasLegacyTokensArray = 'fcmTokens' in existingData;
      const userAlreadyUpToDate =
        existingData.fcmToken === cleanToken && !hasLegacyTokensArray;

      if (!userAlreadyUpToDate) {
        await updateDoc(userRef, {
          fcmToken: cleanToken,
          ...(hasLegacyTokensArray ? { fcmTokens: deleteField() } : {}),
          fcmTokenUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (existingData.squadId) {
        try {
          const memberRef = doc(db, 'squads', existingData.squadId, 'members', userId);
          const memberSnap = await getDoc(memberRef);
          if (memberSnap.exists()) {
            const memberData = memberSnap.data() as {
              fcmToken?: string;
              fcmTokens?: unknown;
            };
            const memberHasLegacyArray = 'fcmTokens' in memberData;
            if (memberData.fcmToken !== cleanToken || memberHasLegacyArray) {
              await updateDoc(memberRef, {
                fcmToken: cleanToken,
                ...(memberHasLegacyArray ? { fcmTokens: deleteField() } : {}),
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch {
          // Non-fatal if member doc is not yet created or already removed
        }
      }
    } else {
      await setDoc(userRef, {
        uid: userId,
        displayName: 'Athlete',
        photoURL: '',
        nickname: '',
        avatarUrl: '',
        squadId: '',
        ...normalizeAppearance(),
        fcmToken: cleanToken,
        fcmTokenUpdatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveDaySessionInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  dayKey: DayKey,
  muscles: string[],
  time: string,
  exercises: ExerciseItem[],
  existsAlready: boolean,
  options?: {
    markCompleted?: boolean;
    note?: string;
    previousSession?: { status: DaySession['status']; time: string };
  }
): Promise<void> {
  const cleanMuscles = sanitizeMuscles(muscles);
  const cleanExercises = sanitizeExercises(exercises);
  const cleanNote = sanitizeText(options?.note || '', 50);
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', dayKey);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);
  const targetStatus = options?.markCompleted ? 'completed' : 'proposed';

  const batch = writeBatch(db);

  if (cleanMuscles.length === 0) {
    if (!existsAlready) return;
    batch.update(dayRef, {
      status: 'unscheduled',
      isRestDay: false,
      muscles: [],
      time: sanitizeText(time, 10) || '17:30',
      exercises: cleanExercises,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      note: '',
      confirmedBy: [],
      isSolo: false,
      updatedAt: serverTimestamp(),
    });
  } else if (!existsAlready) {
    batch.set(dayRef, {
      dayKey,
      squadId,
      weekId,
      status: targetStatus,
      isRestDay: false,
      muscles: cleanMuscles,
      time: sanitizeText(time, 10) || '17:30',
      exercises: cleanExercises,
      proposedBy: user.uid,
      proposedByName: displayName,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      note: cleanNote,
      confirmedBy: [user.uid],
      isSolo: Boolean(options?.markCompleted),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(dayRef, {
      status: targetStatus,
      isRestDay: false,
      muscles: cleanMuscles,
      time: sanitizeText(time, 10) || '17:30',
      exercises: cleanExercises,
      proposedBy: user.uid,
      proposedByName: displayName,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      note: cleanNote,
      confirmedBy: [user.uid],
      isSolo: Boolean(options?.markCompleted),
      updatedAt: serverTimestamp(),
    });
  }

  if (cleanMuscles.length > 0) {
    batch.set(actRef, {
      id: activityId,
      squadId,
      actorId: user.uid,
      actorName: displayName,
      type: (options?.markCompleted ? 'completed' : 'proposed') as ActivityType,
      message: options?.markCompleted
        ? `${displayName} logged ${DAY_FULL_NAMES[dayKey]}'s workout (${cleanMuscles.join(' + ')})`
        : `${displayName} proposed ${cleanMuscles.join(' + ')} for ${DAY_FULL_NAMES[dayKey]} at ${time}`,
      dayKey,
      readBy: [user.uid],
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}/weeks/${weekId}/days/${dayKey}`);
  }

  if (cleanMuscles.length > 0) {
    const workoutName = cleanMuscles.join(' + ');
    const dayName = DAY_FULL_NAMES[dayKey];
    const cleanTime = sanitizeText(time, 10) || '17:30';
    const wasScheduled = Boolean(
      options?.previousSession ? options.previousSession.status !== 'unscheduled' : existsAlready
    );
    const pushEvent = selectSessionSavePushEvent({
      actorName: displayName,
      dayName,
      workoutName,
      time: cleanTime,
      markCompleted: options?.markCompleted,
      wasScheduled,
      previousTime: options?.previousSession?.time,
    });
    triggerSquadPushNonBlocking(squadId, user.uid, pushEvent, user.fcmToken);
  }
}

export async function cancelDaySessionInFirestore(
  squadId: string,
  weekId: string,
  dayKey: DayKey,
  existsAlready: boolean
): Promise<void> {
  if (!existsAlready) return;
  const path = `squads/${squadId}/weeks/${weekId}/days/${dayKey}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function counterProposeInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  dayKey: DayKey,
  newTime: string,
  note: string
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const cleanNote = sanitizeText(note, 140);
  const cleanTime = sanitizeText(newTime, 10) || '18:00';
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', dayKey);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);

  const batch = writeBatch(db);
  batch.update(dayRef, {
    status: 'counter_proposed',
    time: cleanTime,
    note: cleanNote,
    lastActionBy: user.uid,
    lastActionByName: displayName,
    confirmedBy: [user.uid],
    updatedAt: serverTimestamp(),
  });
  batch.set(actRef, {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: 'counter_proposed' as ActivityType,
    message: cleanNote
      ? `${displayName} suggested ${cleanTime} for ${DAY_FULL_NAMES[dayKey]} ("${cleanNote}")`
      : `${displayName} suggested ${cleanTime} for ${DAY_FULL_NAMES[dayKey]}`,
    dayKey,
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `squads/${squadId}/weeks/${weekId}/days/${dayKey}`);
  }

  triggerSquadPushNonBlocking(
    squadId,
    user.uid,
    {
      kind: 'session_counter_proposed',
      actorName: displayName,
      dayName: DAY_FULL_NAMES[dayKey],
      time: cleanTime,
    },
    user.fcmToken
  );
}

export async function lockInSessionInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const nextConfirmed = Array.from(new Set([...session.confirmedBy, user.uid])).slice(0, 4);
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', session.dayKey);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);

  const batch = writeBatch(db);
  batch.update(dayRef, {
    status: 'locked_in',
    confirmedBy: nextConfirmed,
    isSolo: false,
    lastActionBy: user.uid,
    lastActionByName: displayName,
    updatedAt: serverTimestamp(),
  });
  batch.set(actRef, {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: 'locked_in' as ActivityType,
    message: `${displayName} locked in ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`,
    dayKey: session.dayKey,
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`);
  }

  triggerSquadPushNonBlocking(
    squadId,
    user.uid,
    {
      kind: 'session_confirmed',
      actorName: displayName,
      dayName: DAY_FULL_NAMES[session.dayKey],
      time: session.time,
    },
    user.fcmToken
  );
}

export async function liftSoloInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', session.dayKey);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);

  const batch = writeBatch(db);
  batch.update(dayRef, {
    status: 'locked_in',
    confirmedBy: [user.uid],
    isSolo: true,
    lastActionBy: user.uid,
    lastActionByName: displayName,
    updatedAt: serverTimestamp(),
  });
  batch.set(actRef, {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: 'locked_in' as ActivityType,
    message: `${displayName} is lifting solo on ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`,
    dayKey: session.dayKey,
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`);
  }

  triggerSquadPushNonBlocking(
    squadId,
    user.uid,
    {
      kind: 'session_solo',
      actorName: displayName,
      dayName: DAY_FULL_NAMES[session.dayKey],
    },
    user.fcmToken
  );
}

export async function nudgePartnerInFirestore(
  user: UserIdentity,
  squadId: string,
  session: DaySession,
  targetMemberIds?: string[]
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const activityId = createSafeId('nudge');
  const actPath = `squads/${squadId}/activities/${activityId}`;
  try {
    await setDoc(doc(db, actPath), {
      id: activityId,
      squadId,
      actorId: user.uid,
      actorName: displayName,
      type: 'nudge' as ActivityType,
      message: `${displayName} nudged the squad to lock in ${DAY_FULL_NAMES[session.dayKey]} at ${session.time}`,
      dayKey: session.dayKey,
      readBy: [user.uid],
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, actPath);
  }

  triggerSquadPushNonBlocking(
    squadId,
    user.uid,
    {
      kind: 'nudge',
      actorName: displayName,
    },
    user.fcmToken,
    targetMemberIds
  );
}

export async function nudgeSpecificMemberInFirestore(
  user: UserIdentity,
  squadId: string,
  targetMemberId: string,
  targetMemberName: string
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const cleanTargetName = sanitizeText(targetMemberName, 60) || 'partner';
  const activityId = createSafeId('nudge');
  const actPath = `squads/${squadId}/activities/${activityId}`;
  try {
    await setDoc(doc(db, actPath), {
      id: activityId,
      squadId,
      actorId: user.uid,
      actorName: displayName,
      type: 'nudge' as ActivityType,
      message: `${displayName} nudged ${cleanTargetName} to lock in!`,
      dayKey: '',
      readBy: [user.uid],
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, actPath);
  }

  triggerSquadPushNonBlocking(
    squadId,
    user.uid,
    {
      kind: 'nudge',
      actorName: displayName,
    },
    user.fcmToken,
    [targetMemberId]
  );
}

export async function toggleExerciseInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession,
  exerciseId: string
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const updatedExercises = sanitizeExercises(
    session.exercises.map((ex) => (ex.id === exerciseId ? { ...ex, done: !ex.done } : ex))
  );
  const path = `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`;
  try {
    await updateDoc(doc(db, path), {
      exercises: updatedExercises,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addInlineExerciseInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession,
  exerciseName: string
): Promise<void> {
  const cleanName = sanitizeText(exerciseName, 80);
  if (!cleanName) return;
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const updatedExercises = sanitizeExercises([
    ...session.exercises,
    { id: `${session.dayKey}_ex_${Date.now()}`, name: cleanName, done: false },
  ]);
  const path = `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`;
  try {
    await updateDoc(doc(db, path), {
      exercises: updatedExercises,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeWorkoutInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession,
  currentStreak: number,
  options?: { skipPush?: boolean; isAutoComplete?: boolean }
): Promise<boolean> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', session.dayKey);
  const squadRef = doc(db, 'squads', squadId);
  const memberRef = doc(db, 'squads', squadId, 'members', user.uid);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);

  const now = new Date();
  const isTodaySession =
    weekId === getMondayOfWeek(now) && session.dayKey === getTodayDayKey(now);

  if (options?.isAutoComplete) {
    try {
      const committed = await runTransaction(db, async (tx) => {
        const daySnap = await tx.get(dayRef);
        if (!daySnap.exists()) return false;
        const latestDay = daySnap.data() as DaySession;
        if (latestDay.status !== 'locked_in') return false;

        const squadSnap = await tx.get(squadRef);
        const latestStreak = squadSnap.exists()
          ? ((squadSnap.data() as { streakCount?: number }).streakCount ?? currentStreak)
          : currentStreak;

        const muscleSummary = (latestDay.muscles || session.muscles).join(' + ');
        const activityMsg = sanitizeText(
          `${DAY_FULL_NAMES[session.dayKey]}'s workout auto-completed (${muscleSummary})`,
          240
        );

        tx.update(dayRef, {
          status: 'completed',
          exercises: sanitizeExercises(latestDay.exercises || session.exercises),
          lastActionBy: user.uid,
          lastActionByName: displayName,
          updatedAt: serverTimestamp(),
        });
        tx.update(squadRef, {
          streakCount: Math.min(10000, latestStreak + 1),
          updatedAt: serverTimestamp(),
        });
        if (isTodaySession) {
          tx.update(memberRef, {
            liveStatus: 'idle' as LivePingType,
            liveStatusDayKey: '',
            statusUpdatedAt: 0,
            updatedAt: serverTimestamp(),
          });
        }
        tx.set(actRef, {
          id: activityId,
          squadId,
          actorId: user.uid,
          actorName: displayName,
          type: 'completed' as ActivityType,
          message: activityMsg,
          dayKey: session.dayKey,
          readBy: [user.uid],
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
        });
        return true;
      });
      return committed;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`
      );
    }
  }

  const batch = writeBatch(db);
  batch.update(dayRef, {
    status: 'completed',
    exercises: sanitizeExercises(session.exercises),
    lastActionBy: user.uid,
    lastActionByName: displayName,
    updatedAt: serverTimestamp(),
  });
  batch.update(squadRef, {
    streakCount: Math.min(10000, currentStreak + 1),
    updatedAt: serverTimestamp(),
  });
  batch.update(memberRef, {
    liveStatus: 'idle' as LivePingType,
    liveStatusDayKey: '',
    statusUpdatedAt: 0,
    updatedAt: serverTimestamp(),
  });
  batch.set(actRef, {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: 'completed' as ActivityType,
    message: sanitizeText(
      `${displayName} completed ${DAY_FULL_NAMES[session.dayKey]}'s workout (${session.muscles.join(' + ')})`,
      240
    ),
    dayKey: session.dayKey,
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`);
  }

  if (!options?.skipPush) {
    triggerSquadPushNonBlocking(
      squadId,
      user.uid,
      {
        kind: 'live_status',
        actorName: displayName,
        statusLabel: 'Workout Done',
        dayName: DAY_FULL_NAMES[session.dayKey],
      },
      user.fcmToken
    );
  }
  return true;
}

export async function undoWorkoutDoneInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession,
  currentStreak: number
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', session.dayKey);
  const squadRef = doc(db, 'squads', squadId);
  const memberRef = doc(db, 'squads', squadId, 'members', user.uid);

  const batch = writeBatch(db);
  batch.update(dayRef, {
    status: 'locked_in',
    lastActionBy: user.uid,
    lastActionByName: displayName,
    updatedAt: serverTimestamp(),
  });
  batch.update(squadRef, {
    streakCount: Math.max(0, currentStreak - 1),
    updatedAt: serverTimestamp(),
  });
  batch.update(memberRef, {
    liveStatus: 'idle' as LivePingType,
    liveStatusDayKey: '',
    statusUpdatedAt: 0,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`);
  }
}

export async function clearLiveStatusInFirestore(
  userId: string,
  squadId: string
): Promise<void> {
  if (!userId || !squadId) return;
  const path = `squads/${squadId}/members/${userId}`;
  try {
    await updateDoc(doc(db, path), {
      liveStatus: 'idle' as LivePingType,
      liveStatusDayKey: '',
      statusUpdatedAt: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cantMakeItCancelInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession,
  options: { isLastMinute: boolean }
): Promise<'unlocked' | 'cleared'> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const dayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', session.dayKey);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);
  const outcome = applyCantMakeItCancel(session, user.uid);

  const batch = writeBatch(db);
  if (outcome.action === 'unlock') {
    batch.update(dayRef, {
      status: 'proposed',
      confirmedBy: outcome.nextConfirmedBy,
      isSolo: false,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.delete(dayRef);
  }

  batch.set(actRef, {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: (options.isLastMinute ? 'bailed' : 'proposed') as ActivityType,
    message: sanitizeText(
      options.isLastMinute
        ? `${displayName} bailed on ${DAY_FULL_NAMES[session.dayKey]}'s workout!`
        : outcome.action === 'unlock'
          ? `${displayName} stepped out of ${DAY_FULL_NAMES[session.dayKey]}'s workout`
          : `${displayName} cancelled ${DAY_FULL_NAMES[session.dayKey]}'s workout`,
      240
    ),
    dayKey: session.dayKey,
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  if (options.isLastMinute) {
    batch.update(doc(db, 'users', user.uid), {
      bailCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'squads', squadId, 'members', user.uid), {
      bailCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `squads/${squadId}/weeks/${weekId}/days/${session.dayKey}`
    );
  }

  if (options.isLastMinute) {
    triggerSquadPushNonBlocking(
      squadId,
      user.uid,
      {
        kind: 'session_bailed',
        actorName: displayName,
        dayName: DAY_FULL_NAMES[session.dayKey],
      },
      user.fcmToken
    );
  }

  return outcome.action === 'unlock' ? 'unlocked' : 'cleared';
}

export async function cantMakeItPushTomorrowInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  session: DaySession,
  options: { isLastMinute: boolean }
): Promise<{ targetWeekId: string; targetDayKey: DayKey }> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const { targetWeekId, targetDayKey } = getNextDayTarget(weekId, session.dayKey);
  const sourceDayRef = doc(db, 'squads', squadId, 'weeks', weekId, 'days', session.dayKey);
  const targetDayRef = doc(db, 'squads', squadId, 'weeks', targetWeekId, 'days', targetDayKey);
  const activityId = createSafeId('act');
  const actRef = doc(db, 'squads', squadId, 'activities', activityId);

  let targetSnap;
  try {
    targetSnap = await getDoc(targetDayRef);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `squads/${squadId}/weeks/${targetWeekId}/days/${targetDayKey}`
    );
  }

  if (targetSnap.exists() && (targetSnap.data() as DaySession).status === 'completed') {
    throw new Error(`${DAY_FULL_NAMES[targetDayKey]} already has a completed workout.`);
  }

  const resetExercises = sanitizeExercises(session.exercises).map((ex) => ({
    ...ex,
    done: false,
  }));
  const cleanMuscles = sanitizeMuscles(session.muscles);
  const cleanTime = sanitizeText(session.time, 10) || '17:30';
  const cleanNote = sanitizeText(session.note || '', 140);

  const batch = writeBatch(db);
  if (targetSnap.exists()) {
    batch.update(targetDayRef, {
      status: 'proposed',
      isRestDay: false,
      muscles: cleanMuscles,
      time: cleanTime,
      exercises: resetExercises,
      proposedBy: user.uid,
      proposedByName: displayName,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      note: cleanNote,
      confirmedBy: [],
      isSolo: false,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(targetDayRef, {
      dayKey: targetDayKey,
      squadId,
      weekId: targetWeekId,
      status: 'proposed',
      isRestDay: false,
      muscles: cleanMuscles,
      time: cleanTime,
      exercises: resetExercises,
      proposedBy: user.uid,
      proposedByName: displayName,
      lastActionBy: user.uid,
      lastActionByName: displayName,
      note: cleanNote,
      confirmedBy: [],
      isSolo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.delete(sourceDayRef);

  batch.set(actRef, {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: (options.isLastMinute ? 'bailed' : 'proposed') as ActivityType,
    message: sanitizeText(
      options.isLastMinute
        ? `${displayName} bailed on ${DAY_FULL_NAMES[session.dayKey]} and pushed it to ${DAY_FULL_NAMES[targetDayKey]}`
        : `${displayName} pushed ${DAY_FULL_NAMES[session.dayKey]}'s workout to ${DAY_FULL_NAMES[targetDayKey]} at ${cleanTime}`,
      240
    ),
    dayKey: targetDayKey,
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  if (options.isLastMinute) {
    batch.update(doc(db, 'users', user.uid), {
      bailCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'squads', squadId, 'members', user.uid), {
      bailCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `squads/${squadId}/weeks/${targetWeekId}/days/${targetDayKey}`
    );
  }

  if (options.isLastMinute) {
    triggerSquadPushNonBlocking(
      squadId,
      user.uid,
      {
        kind: 'session_bailed',
        actorName: displayName,
        dayName: DAY_FULL_NAMES[session.dayKey],
      },
      user.fcmToken
    );
  }

  return { targetWeekId, targetDayKey };
}

export async function sendLivePingInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  dayKey: DayKey,
  ping: LivePingType
): Promise<void> {
  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const pingLabels: Record<LivePingType, string> = {
    idle: 'Reset status',
    on_my_way: 'On My Way',
    late_10: '+10 Min Late',
    at_gym: 'At the Gym',
    done: 'Workout Done',
  };

  const pingActId = `ping_${weekId}_${dayKey}_${ping}_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const actRef = doc(db, 'squads', squadId, 'activities', pingActId);
  let existingPing;
  try {
    existingPing = await getDoc(actRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `squads/${squadId}/activities/${pingActId}`);
  }

  const memberRef = doc(db, 'squads', squadId, 'members', user.uid);
  const batch = writeBatch(db);
  batch.update(memberRef, {
    liveStatus: ping,
    liveStatusDayKey: ping === 'idle' ? '' : dayKey,
    statusUpdatedAt: ping === 'idle' ? 0 : Date.now(),
    updatedAt: serverTimestamp(),
  });

  const message = `${displayName} is ${pingLabels[ping]}`;
  if (existingPing.exists()) {
    batch.update(actRef, {
      message,
      readBy: [user.uid],
      createdAtMs: Date.now(),
    });
  } else {
    batch.set(actRef, {
      id: pingActId,
      squadId,
      actorId: user.uid,
      actorName: displayName,
      type: 'ping' as ActivityType,
      message,
      dayKey,
      readBy: [user.uid],
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}/members/${user.uid}`);
  }

  if (ping !== 'idle') {
    triggerSquadPushNonBlocking(
      squadId,
      user.uid,
      {
        kind: 'live_status',
        actorName: displayName,
        statusLabel: pingLabels[ping],
        dayName: DAY_FULL_NAMES[dayKey],
      },
      user.fcmToken
    );
  }
}

export async function addCustomMuscleInFirestore(
  squadId: string,
  existingCustomMuscles: string[],
  newMuscle: string
): Promise<void> {
  const clean = sanitizeText(newMuscle, 30);
  if (!clean) return;
  const next = Array.from(new Set([...existingCustomMuscles, clean])).slice(0, 20);
  const path = `squads/${squadId}`;
  try {
    await updateDoc(doc(db, path), {
      customMuscles: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveWorkoutTemplateInFirestore(
  squadId: string,
  existingTemplates: WorkoutTemplate[],
  template: WorkoutTemplate
): Promise<void> {
  const sanitized: WorkoutTemplate = {
    id: sanitizeText(template.id, 64) || createSafeId('tpl'),
    name: sanitizeText(template.name, 40) || template.muscles.join(' + ').slice(0, 40),
    muscles: sanitizeMuscles(template.muscles),
    exercises: template.exercises.map((e) => sanitizeText(e, 80)).filter(Boolean).slice(0, 25),
  };
  const next = [sanitized, ...existingTemplates.filter((t) => t.name.toLowerCase() !== sanitized.name.toLowerCase())].slice(0, 12);
  const path = `squads/${squadId}`;
  try {
    await updateDoc(doc(db, path), {
      templates: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleManualMuscleOverrideInFirestore(
  squadId: string,
  weekId: string,
  currentOverrides: string[],
  muscleName: string,
  weekDocExists: boolean
): Promise<void> {
  const exists = currentOverrides.some((m) => m.toLowerCase() === muscleName.toLowerCase());
  const next = exists
    ? currentOverrides.filter((m) => m.toLowerCase() !== muscleName.toLowerCase())
    : [...currentOverrides, sanitizeText(muscleName, 30)].slice(0, 25);

  const path = `squads/${squadId}/weeks/${weekId}`;
  try {
    if (!weekDocExists) {
      await setDoc(doc(db, path), {
        weekId,
        squadId,
        completedMusclesOverride: next,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, path), {
        completedMusclesOverride: next,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function repeatLastWeekInFirestore(
  user: UserIdentity,
  squadId: string,
  targetWeekId: string,
  existingCurrentDays: Partial<Record<DayKey, DaySession>>
): Promise<number> {
  const prevWeekId = getPreviousWeekId(targetWeekId);
  const prevPath = `squads/${squadId}/weeks/${prevWeekId}/days`;
  let prevSnap;
  try {
    prevSnap = await getDocs(collection(db, prevPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, prevPath);
  }

  const prevDays: Partial<Record<DayKey, DaySession>> = {};
  prevSnap.forEach((docSnap) => {
    const data = docSnap.data() as DaySession;
    prevDays[data.dayKey] = data;
  });

  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const cloned = cloneWeekForRepeatLastWeek(prevDays, targetWeekId, squadId, user.uid, displayName);
  if (cloned.length === 0) return 0;

  const batch = writeBatch(db);
  for (const day of cloned) {
    const dayRef = doc(db, 'squads', squadId, 'weeks', targetWeekId, 'days', day.dayKey);
    const alreadyExists = Boolean(existingCurrentDays[day.dayKey]);
    if (alreadyExists) {
      if (existingCurrentDays[day.dayKey]?.status === 'completed') {
        continue;
      }
      batch.update(dayRef, {
        status: 'proposed',
        isRestDay: false,
        muscles: day.muscles,
        time: day.time,
        exercises: day.exercises,
        proposedBy: user.uid,
        proposedByName: displayName,
        lastActionBy: user.uid,
        lastActionByName: displayName,
        note: '',
        confirmedBy: [user.uid],
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(dayRef, {
        ...day,
        isRestDay: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const activityId = createSafeId('act');
  batch.set(doc(db, 'squads', squadId, 'activities', activityId), {
    id: activityId,
    squadId,
    actorId: user.uid,
    actorName: displayName,
    type: 'repeated_week' as ActivityType,
    message: `${displayName} repeated last week's split (${cloned.length} sessions proposed)`,
    dayKey: '',
    readBy: [user.uid],
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    triggerSquadPushNonBlocking(
      squadId,
      user.uid,
      {
        kind: 'session_repeated_week',
        actorName: displayName,
        count: cloned.length,
      },
      user.fcmToken
    );
    return cloned.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `squads/${squadId}/weeks/${targetWeekId}/days`);
  }
}

export async function markActivitiesReadInFirestore(
  userId: string,
  squadId: string,
  unreadActivityIds: string[]
): Promise<void> {
  if (unreadActivityIds.length === 0) return;
  const batch = writeBatch(db);
  for (const actId of unreadActivityIds.slice(0, 30)) {
    batch.update(doc(db, 'squads', squadId, 'activities', actId), {
      readBy: arrayUnion(userId),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `squads/${squadId}/activities`);
  }
}

export async function setRestDayInFirestore(
  user: UserIdentity,
  squadId: string,
  weekId: string,
  dayKey: DayKey,
  isRestDay: boolean,
  existsAlready: boolean
): Promise<void> {
  const path = `squads/${squadId}/weeks/${weekId}/days/${dayKey}`;
  const dayRef = doc(db, path);
  if (!isRestDay) {
    if (!existsAlready) return;
    try {
      await deleteDoc(dayRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    return;
  }

  const displayName = sanitizeText(user.displayName, 60) || 'Athlete';
  const basePayload = {
    status: 'unscheduled' as const,
    isRestDay: true,
    muscles: [],
    time: '17:30',
    exercises: [],
    proposedBy: user.uid,
    proposedByName: displayName,
    lastActionBy: user.uid,
    lastActionByName: displayName,
    note: '',
    confirmedBy: [],
    isSolo: false,
    updatedAt: serverTimestamp(),
  };

  try {
    if (!existsAlready) {
      await setDoc(dayRef, {
        dayKey,
        squadId,
        weekId,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(dayRef, basePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
