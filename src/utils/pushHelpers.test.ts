import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFcmServiceWorkerUrl,
  collectRecipientFcmTokens,
  detectPushEnvironment,
  formatSquadPushMessage,
  PUSH_NOTIFICATION_TITLE,
  selectSessionSavePushEvent,
} from './pushHelpers';

test('buildFcmServiceWorkerUrl encodes Firebase config params onto /firebase-messaging-sw.js', () => {
  const url = buildFcmServiceWorkerUrl({
    apiKey: 'AIzaTestKey',
    authDomain: 'demo.firebaseapp.com',
    projectId: 'demo-proj',
    storageBucket: 'demo.firebasestorage.app',
    messagingSenderId: '123456789',
    appId: '1:123456789:web:abc',
  });
  assert.ok(url.startsWith('/firebase-messaging-sw.js?'));
  const parsed = new URL(url, 'https://example.test');
  assert.equal(parsed.pathname, '/firebase-messaging-sw.js');
  assert.equal(parsed.searchParams.get('projectId'), 'demo-proj');
  assert.equal(parsed.searchParams.get('messagingSenderId'), '123456789');
  assert.equal(parsed.searchParams.get('appId'), '1:123456789:web:abc');
});

test('detectPushEnvironment requires iOS Home Screen install when non-standalone Safari lacks Notification API', () => {
  const res = detectPushEnvironment({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
    isStandalone: false,
    hasNotification: false,
    hasServiceWorker: true,
    permission: 'unsupported',
  });
  assert.equal(res.status, 'ios_install_required');
  assert.equal(res.canRequest, false);
  assert.equal(res.isIOS, true);
  assert.ok(res.message?.includes('Home Screen'));
});

test('detectPushEnvironment allows request on standalone iOS PWA and reports enabled when token is saved', () => {
  const ready = detectPushEnvironment({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
    isStandalone: true,
    hasNotification: true,
    hasServiceWorker: true,
    permission: 'default',
    hasSavedToken: false,
  });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.canRequest, true);

  const enabled = detectPushEnvironment({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
    isStandalone: true,
    hasNotification: true,
    hasServiceWorker: true,
    permission: 'granted',
    hasSavedToken: true,
  });
  assert.equal(enabled.status, 'enabled');
  assert.equal(enabled.canRequest, true);
});

test('detectPushEnvironment blocks request when permission is denied', () => {
  const denied = detectPushEnvironment({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/125.0',
    isStandalone: false,
    hasNotification: true,
    hasServiceWorker: true,
    permission: 'denied',
  });
  assert.equal(denied.status, 'denied');
  assert.equal(denied.canRequest, false);
});

test('collectRecipientFcmTokens excludes current user uid, own fcmToken, empty values, and duplicates across fcmToken/fcmTokens', () => {
  const tokens = collectRecipientFcmTokens(
    [
      { uid: 'u1', fcmToken: 'self-token' },
      { uid: 'u2', fcmToken: 'partner-token-a', fcmTokens: ['partner-token-a', 'partner-token-c'] },
      { uid: 'u2', fcmToken: 'partner-token-a' },
      { uid: 'u3', fcmToken: 'self-token' },
      { uid: 'u4', fcmToken: '  ', fcmTokens: ['', null] },
      { uid: 'u5', fcmToken: 'partner-token-b' },
    ],
    'u1',
    'self-token'
  );

  assert.deepEqual(tokens, ['partner-token-a', 'partner-token-c', 'partner-token-b']);
});

test('formatSquadPushMessage formats LOCKIN Squad notifications for plan, confirm, live status, and nudge', () => {
  const planned = formatSquadPushMessage({
    kind: 'session_planned',
    actorName: 'Rok',
    workoutName: 'Chest + Triceps',
    dayName: 'Monday',
    time: '18:00',
  });
  assert.equal(planned.title, PUSH_NOTIFICATION_TITLE);
  assert.equal(planned.body, 'Rok planned a Chest + Triceps session for Monday (18:00)');

  const confirmed = formatSquadPushMessage({
    kind: 'session_confirmed',
    actorName: 'Alex',
    dayName: 'Tuesday',
  });
  assert.equal(confirmed.title, 'LOCKIN Squad');
  assert.equal(confirmed.body, "Alex confirmed Tuesday's workout");

  const ping = formatSquadPushMessage({
    kind: 'live_status',
    actorName: 'Rok',
    statusLabel: 'On My Way',
  });
  assert.equal(ping.title, 'LOCKIN Squad');
  assert.equal(ping.body, 'Rok is On My Way');

  const nudge = formatSquadPushMessage({
    kind: 'nudge',
    actorName: 'Rok',
  });
  assert.equal(nudge.title, 'LOCKIN Squad');
  assert.equal(nudge.body, 'Rok nudged you! Lock in for the workout 💪');

  const counter = formatSquadPushMessage({
    kind: 'session_counter_proposed',
    actorName: 'Rok',
    dayName: 'Monday',
    time: '19:00',
  });
  assert.equal(counter.title, 'LOCKIN Squad');
  assert.equal(counter.body, "Rok suggested 19:00 for Monday's workout");

  const bailed = formatSquadPushMessage({
    kind: 'session_bailed',
    actorName: 'Alex',
    dayName: 'Thursday',
  });
  assert.equal(bailed.title, 'LOCKIN Squad');
  assert.equal(bailed.body, "Alex bailed on Thursday's workout!");
});

test('selectSessionSavePushEvent treats changing time on a scheduled session as a time suggestion', () => {
  const timeChanged = selectSessionSavePushEvent({
    actorName: 'Rok',
    dayName: 'Wednesday',
    workoutName: 'Legs + Calves',
    time: '19:15',
    wasScheduled: true,
    previousTime: '17:30',
  });
  assert.deepEqual(timeChanged, {
    kind: 'session_counter_proposed',
    actorName: 'Rok',
    dayName: 'Wednesday',
    time: '19:15',
  });
  assert.deepEqual(formatSquadPushMessage(timeChanged), {
    title: 'LOCKIN Squad',
    body: "Rok suggested 19:15 for Wednesday's workout",
  });

  const sameTimeUpdate = selectSessionSavePushEvent({
    actorName: 'Rok',
    dayName: 'Wednesday',
    workoutName: 'Legs + Calves',
    time: '17:30',
    wasScheduled: true,
    previousTime: '17:30',
  });
  assert.equal(sameTimeUpdate.kind, 'session_updated');

  const unscheduledPlan = selectSessionSavePushEvent({
    actorName: 'Rok',
    dayName: 'Thursday',
    workoutName: 'Chest',
    time: '18:00',
    wasScheduled: false,
    previousTime: '17:30',
  });
  assert.equal(unscheduledPlan.kind, 'session_planned');

  const retroactiveDone = selectSessionSavePushEvent({
    actorName: 'Rok',
    dayName: 'Monday',
    workoutName: 'Back',
    time: '18:00',
    markCompleted: true,
    wasScheduled: true,
    previousTime: '17:30',
  });
  assert.equal(retroactiveDone.kind, 'live_status');
});
