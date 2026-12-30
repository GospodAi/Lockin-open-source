import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  collectRecipientFcmTokens,
  extractTokensFromRecord,
  formatSquadPushMessage,
  type SquadPushEvent,
  type SquadTokenRecord,
} from '../utils/pushHelpers';

export async function fetchOtherSquadMemberFcmTokens(
  squadId: string,
  currentUserId: string,
  currentUserFcmToken?: string | null,
  targetMemberIds?: string[]
): Promise<string[]> {
  if (!squadId || !currentUserId) return [];

  const targetFilter =
    targetMemberIds && targetMemberIds.length > 0
      ? new Set(targetMemberIds.filter((id) => id && id !== currentUserId))
      : null;

  const membersSnap = await getDocs(collection(db, 'squads', squadId, 'members'));
  const records: SquadTokenRecord[] = [];
  const recipientMemberIds = new Set<string>();

  membersSnap.forEach((memberDoc) => {
    const data = memberDoc.data() as {
      uid?: string;
      fcmToken?: string;
      fcmTokens?: unknown;
    };
    const uid = data.uid || memberDoc.id;
    if (uid === currentUserId) return;
    if (targetFilter && !targetFilter.has(uid)) return;

    recipientMemberIds.add(uid);
    if (extractTokensFromRecord(data).length > 0) {
      records.push({ uid, fcmToken: data.fcmToken, fcmTokens: data.fcmTokens });
    }
  });

  if (targetFilter) {
    for (const targetUid of targetFilter) {
      recipientMemberIds.add(targetUid);
    }
  }

  if (recipientMemberIds.size === 0) {
    return [];
  }

  let resolvedSelfToken = (currentUserFcmToken || '').trim();
  const userReads: Promise<void>[] = Array.from(recipientMemberIds).map(async (memberUid) => {
    try {
      const userSnap = await getDoc(doc(db, 'users', memberUid));
      if (userSnap.exists()) {
        const userData = userSnap.data() as { fcmToken?: string; fcmTokens?: unknown };
        if (extractTokensFromRecord(userData).length > 0) {
          records.push({
            uid: memberUid,
            fcmToken: userData.fcmToken,
            fcmTokens: userData.fcmTokens,
          });
        }
      }
    } catch {
      // Ignore individual profile read failures; member doc token may still be available
    }
  });

  if (!resolvedSelfToken) {
    userReads.push(
      (async () => {
        try {
          const selfSnap = await getDoc(doc(db, 'users', currentUserId));
          if (selfSnap.exists()) {
            const selfData = selfSnap.data() as { fcmToken?: string };
            if (typeof selfData.fcmToken === 'string') {
              resolvedSelfToken = selfData.fcmToken.trim();
            }
          }
        } catch {
          // Ignore self read failure
        }
      })()
    );
  }

  await Promise.allSettled(userReads);

  const tokens = collectRecipientFcmTokens(records, currentUserId, resolvedSelfToken);
  return [...new Set(tokens)];
}

export async function sendSquadPushNotification(
  squadId: string,
  currentUserId: string,
  event: SquadPushEvent,
  currentUserFcmToken?: string | null,
  targetMemberIds?: string[]
): Promise<void> {
  const endpoint = (import.meta.env.VITE_PUSH_SENDER_ENDPOINT || '').trim();
  if (!endpoint) return;

  try {
    const rawTokens = await fetchOtherSquadMemberFcmTokens(
      squadId,
      currentUserId,
      currentUserFcmToken,
      targetMemberIds
    );
    const tokens = [...new Set(rawTokens.map((t) => t.trim()).filter(Boolean))];
    if (tokens.length === 0) return;

    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return;

    const { title, body } = formatSquadPushMessage(event);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        squadId,
        tokens,
        title,
        body,
      }),
    });

    if (!response.ok) {
      console.warn(`Push sender responded with status ${response.status}`);
    }
  } catch (err) {
    console.warn('Non-blocking squad push notification failed:', err);
  }
}

export function triggerSquadPushNonBlocking(
  squadId: string,
  currentUserId: string,
  event: SquadPushEvent,
  currentUserFcmToken?: string | null,
  targetMemberIds?: string[]
): void {
  void sendSquadPushNotification(
    squadId,
    currentUserId,
    event,
    currentUserFcmToken,
    targetMemberIds
  ).catch(() => {
    // Non-blocking: never propagate push errors to the UI
  });
}
