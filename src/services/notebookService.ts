import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { NotebookWeightHistoryEntry } from '../types/workout';
import {
  MAX_WEIGHT_HISTORY_ENTRIES,
  roundWeightKg,
  upsertWeightHistory,
} from '../utils/notebookLogic';
import { createSafeId, sanitizeText } from '../utils/scheduleLogic';

export async function addCustomNotebookCategoryInFirestore(
  userId: string,
  existingCategories: string[],
  newCategory: string
): Promise<void> {
  const clean = sanitizeText(newCategory, 30);
  if (!clean) return;
  const exists = existingCategories.some(
    (c) => c.trim().toLowerCase() === clean.toLowerCase()
  );
  if (exists) return;

  const next = [...existingCategories.map((c) => sanitizeText(c, 30)).filter(Boolean), clean].slice(
    0,
    20
  );
  const userPath = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      notebookCustomCategories: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function createNotebookEntryInFirestore(
  userId: string,
  category: string,
  machineName: string,
  weightKg: number,
  note: string,
  reps: string = '',
  seat: string = ''
): Promise<string> {
  const cleanCategory = sanitizeText(category, 30) || 'Chest';
  const cleanMachine = sanitizeText(machineName, 60);
  if (!cleanMachine) {
    throw new Error('Machine or exercise name is required.');
  }
  const safeWeight = roundWeightKg(Math.min(2000, Math.max(0, weightKg)));
  const cleanNote = sanitizeText(note, 100);
  const cleanReps = sanitizeText(reps, 30);
  const cleanSeat = sanitizeText(seat, 30);
  const entryId = createSafeId('nb');
  const path = `users/${userId}/notebook/${entryId}`;
  const weightHistory = upsertWeightHistory([], safeWeight, new Date());

  try {
    await setDoc(doc(db, 'users', userId, 'notebook', entryId), {
      id: entryId,
      uid: userId,
      category: cleanCategory,
      machineName: cleanMachine,
      weightKg: safeWeight,
      weightHistory,
      ...(cleanReps ? { reps: cleanReps } : {}),
      ...(cleanSeat ? { seat: cleanSeat } : {}),
      note: cleanNote,
      updatedAtMs: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNotebookEntryInFirestore(
  userId: string,
  entryId: string,
  updates: {
    category?: string;
    machineName?: string;
    weightKg?: number;
    previousWeight?: number;
    weightHistory?: NotebookWeightHistoryEntry[];
    reps?: string;
    seat?: string;
    note?: string;
  }
): Promise<void> {
  const path = `users/${userId}/notebook/${entryId}`;
  const payload: Record<string, unknown> = {
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.category === 'string') {
    const cleanCat = sanitizeText(updates.category, 30);
    if (cleanCat) payload.category = cleanCat;
  }
  if (typeof updates.machineName === 'string') {
    const cleanName = sanitizeText(updates.machineName, 60);
    if (!cleanName) {
      throw new Error('Machine or exercise name cannot be empty.');
    }
    payload.machineName = cleanName;
  }
  if (typeof updates.weightKg === 'number' && Number.isFinite(updates.weightKg)) {
    payload.weightKg = roundWeightKg(Math.min(2000, Math.max(0, updates.weightKg)));
  }
  if (typeof updates.previousWeight === 'number' && Number.isFinite(updates.previousWeight)) {
    payload.previousWeight = roundWeightKg(Math.min(2000, Math.max(0, updates.previousWeight)));
  }
  if (Array.isArray(updates.weightHistory)) {
    payload.weightHistory = updates.weightHistory
      .filter(
        (item) =>
          item &&
          typeof item.weight === 'number' &&
          Number.isFinite(item.weight) &&
          typeof item.date === 'string' &&
          item.date.trim().length > 0
      )
      .slice(-MAX_WEIGHT_HISTORY_ENTRIES)
      .map((item) => ({
        weight: roundWeightKg(Math.min(2000, Math.max(0, item.weight))),
        date: item.date.trim().slice(0, 40),
      }));
  }
  if (typeof updates.reps === 'string') {
    payload.reps = sanitizeText(updates.reps, 30);
  }
  if (typeof updates.seat === 'string') {
    payload.seat = sanitizeText(updates.seat, 30);
  }
  if (typeof updates.note === 'string') {
    payload.note = sanitizeText(updates.note, 100);
  }

  try {
    await updateDoc(doc(db, 'users', userId, 'notebook', entryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotebookEntryInFirestore(
  userId: string,
  entryId: string
): Promise<void> {
  const path = `users/${userId}/notebook/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'notebook', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
