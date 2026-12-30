export interface FcmConfigInput {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export type PushStatus =
  | 'enabled'
  | 'ready'
  | 'ios_install_required'
  | 'denied'
  | 'unsupported';

export interface PushEnvironmentInput {
  userAgent: string;
  isStandalone: boolean;
  hasNotification: boolean;
  hasServiceWorker: boolean;
  permission: NotificationPermission | 'unsupported';
  hasSavedToken?: boolean;
}

export interface PushEnvironmentCheck {
  status: PushStatus;
  canRequest: boolean;
  isIOS: boolean;
  message: string | null;
}

export function buildFcmServiceWorkerUrl(config: FcmConfigInput): string {
  const params = new URLSearchParams({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  });
  return `/firebase-messaging-sw.js?${params.toString()}`;
}

export function detectPushEnvironment(input: PushEnvironmentInput): PushEnvironmentCheck {
  const ua = (input.userAgent || '').toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);

  if (isIOS && !input.isStandalone && !input.hasNotification) {
    return {
      status: 'ios_install_required',
      canRequest: false,
      isIOS,
      message:
        'Add LOCKIN to your iPhone Home Screen (Share → Add to Home Screen) to enable iOS push notifications.',
    };
  }

  if (!input.hasNotification || !input.hasServiceWorker || input.permission === 'unsupported') {
    return {
      status: 'unsupported',
      canRequest: false,
      isIOS,
      message: 'Web Push notifications are not supported in this browser.',
    };
  }

  if (input.permission === 'denied') {
    return {
      status: 'denied',
      canRequest: false,
      isIOS,
      message:
        'Notifications are blocked. Allow notifications for LOCKIN in your browser or iPhone Settings.',
    };
  }

  if (input.permission === 'granted' && input.hasSavedToken) {
    return {
      status: 'enabled',
      canRequest: true,
      isIOS,
      message: null,
    };
  }

  return {
    status: 'ready',
    canRequest: true,
    isIOS,
    message: null,
  };
}

export const PUSH_NOTIFICATION_TITLE = 'LOCKIN Squad';

export interface SquadTokenRecord {
  uid: string;
  fcmToken?: string | null;
  fcmTokens?: unknown;
}

export function extractTokensFromRecord(record: {
  fcmToken?: unknown;
  fcmTokens?: unknown;
}): string[] {
  const raw: string[] = [];
  if (typeof record.fcmToken === 'string' && record.fcmToken.trim()) {
    raw.push(record.fcmToken.trim());
  }
  if (Array.isArray(record.fcmTokens)) {
    for (const entry of record.fcmTokens) {
      if (typeof entry === 'string' && entry.trim()) {
        raw.push(entry.trim());
      }
    }
  }
  return [...new Set(raw)];
}

export function collectRecipientFcmTokens(
  records: SquadTokenRecord[],
  currentUserId: string,
  currentUserFcmToken?: string | null
): string[] {
  const selfToken = (currentUserFcmToken || '').trim();
  const collected: string[] = [];

  for (const record of records) {
    if (!record || record.uid === currentUserId) continue;
    for (const token of extractTokensFromRecord(record)) {
      if (selfToken && token === selfToken) continue;
      collected.push(token);
    }
  }

  return [...new Set(collected)];
}

export type SquadPushEvent =
  | {
      kind: 'session_planned';
      actorName: string;
      dayName: string;
      workoutName: string;
      time?: string;
    }
  | {
      kind: 'session_updated';
      actorName: string;
      dayName: string;
      workoutName: string;
      time?: string;
    }
  | {
      kind: 'session_counter_proposed';
      actorName: string;
      dayName: string;
      time: string;
    }
  | {
      kind: 'session_confirmed';
      actorName: string;
      dayName: string;
      time?: string;
    }
  | {
      kind: 'session_solo';
      actorName: string;
      dayName: string;
    }
  | {
      kind: 'session_repeated_week';
      actorName: string;
      count: number;
    }
  | {
      kind: 'nudge';
      actorName: string;
    }
  | {
      kind: 'live_status';
      actorName: string;
      statusLabel: string;
      dayName?: string;
    }
  | {
      kind: 'session_bailed';
      actorName: string;
      dayName: string;
    };

export function formatSquadPushMessage(event: SquadPushEvent): {
  title: string;
  body: string;
} {
  const actor = (event.actorName || '').trim() || 'Partner';

  switch (event.kind) {
    case 'session_planned': {
      const workout = (event.workoutName || '').trim() || 'Workout';
      const timeSuffix = event.time ? ` (${event.time})` : '';
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} planned a ${workout} session for ${event.dayName}${timeSuffix}`,
      };
    }
    case 'session_updated': {
      const workout = (event.workoutName || '').trim() || 'Workout';
      const timeSuffix = event.time ? ` (${event.time})` : '';
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} updated ${event.dayName}'s ${workout} session${timeSuffix}`,
      };
    }
    case 'session_counter_proposed':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} suggested ${event.time} for ${event.dayName}'s workout`,
      };
    case 'session_confirmed':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: event.time
          ? `${actor} confirmed ${event.dayName}'s workout at ${event.time}`
          : `${actor} confirmed ${event.dayName}'s workout`,
      };
    case 'session_solo':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} is lifting solo for ${event.dayName}'s workout`,
      };
    case 'session_repeated_week':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} planned ${event.count} workout session${event.count === 1 ? '' : 's'} for the week`,
      };
    case 'nudge':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} nudged you! Lock in for the workout 💪`,
      };
    case 'live_status':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} is ${event.statusLabel}`,
      };
    case 'session_bailed':
      return {
        title: PUSH_NOTIFICATION_TITLE,
        body: `${actor} bailed on ${event.dayName}'s workout!`,
      };
  }
}

export interface SessionSavePushInput {
  actorName: string;
  dayName: string;
  workoutName: string;
  time: string;
  markCompleted?: boolean;
  wasScheduled: boolean;
  previousTime?: string | null;
}

export function selectSessionSavePushEvent(input: SessionSavePushInput): SquadPushEvent {
  if (input.markCompleted) {
    return {
      kind: 'live_status',
      actorName: input.actorName,
      statusLabel: `Workout Done (${input.workoutName})`,
      dayName: input.dayName,
    };
  }

  const prevTime = (input.previousTime || '').trim();
  const nextTime = (input.time || '').trim();
  if (input.wasScheduled && prevTime && nextTime && prevTime !== nextTime) {
    return {
      kind: 'session_counter_proposed',
      actorName: input.actorName,
      dayName: input.dayName,
      time: nextTime,
    };
  }

  if (input.wasScheduled) {
    return {
      kind: 'session_updated',
      actorName: input.actorName,
      dayName: input.dayName,
      workoutName: input.workoutName,
      time: nextTime,
    };
  }

  return {
    kind: 'session_planned',
    actorName: input.actorName,
    dayName: input.dayName,
    workoutName: input.workoutName,
    time: nextTime,
  };
}
