import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app } from './firebase';
import { saveUserFcmTokenInFirestore } from '../services/squadService';
import {
  detectPushEnvironment,
  type PushEnvironmentCheck,
  type PushStatus,
} from '../utils/pushHelpers';

export interface EnablePushResult {
  ok: boolean;
  status: PushStatus;
  fcmToken?: string;
  message: string;
}

export function getConfiguredVapidKey(): string {
  return (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
}

export function getCurrentPushEnvironment(hasSavedToken: boolean): PushEnvironmentCheck {
  if (!import.meta.env.VITE_PUSH_SENDER_ENDPOINT?.trim()) {
    return {
      status: 'unsupported',
      canRequest: false,
      isIOS: false,
      message: 'Web Push is disabled on this installation.',
    };
  }

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      status: 'unsupported',
      canRequest: false,
      isIOS: false,
      message: 'Web Push is only available in a browser.',
    };
  }

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const hasNotification = 'Notification' in window;
  const hasServiceWorker = 'serviceWorker' in navigator;

  return detectPushEnvironment({
    userAgent: navigator.userAgent || '',
    isStandalone,
    hasNotification,
    hasServiceWorker,
    permission: hasNotification ? Notification.permission : 'unsupported',
    hasSavedToken,
  });
}

async function waitForServiceWorkerActive(
  registration: ServiceWorkerRegistration
): Promise<ServiceWorkerRegistration> {
  if (registration.active) return registration;
  const worker = registration.installing || registration.waiting;
  if (!worker) return registration;

  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(() => resolve(), 6000);
    const onStateChange = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', onStateChange);
        window.clearTimeout(timer);
        resolve();
      }
    };
    worker.addEventListener('statechange', onStateChange);
  });

  return registration;
}

export async function enableWebPushNotifications(options: {
  userId: string;
  isDemoMode: boolean;
  hasSavedToken: boolean;
}): Promise<EnablePushResult> {
  const envCheck = getCurrentPushEnvironment(options.hasSavedToken);
  if (!envCheck.canRequest) {
    return {
      ok: false,
      status: envCheck.status,
      message: envCheck.message || 'Notifications cannot be enabled on this device.',
    };
  }

  // Request permission directly inside user click gesture (mandatory for iOS Safari 16.4+ PWA)
  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch (err) {
    return {
      ok: false,
      status: 'unsupported',
      message:
        err instanceof Error
          ? err.message
          : 'Could not request notification permission.',
    };
  }

  if (permission === 'denied') {
    return {
      ok: false,
      status: 'denied',
      message:
        'Notifications are blocked. Allow notifications for LOCKIN in your browser or iPhone Settings.',
    };
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      status: 'ready',
      message: 'Notification permission prompt was dismissed.',
    };
  }

  const swUrl = '/firebase-messaging-sw.js';
  let registration: ServiceWorkerRegistration;
  try {
    registration = await navigator.serviceWorker.register(swUrl, {
      scope: '/firebase-cloud-messaging-push-scope',
    });
    await registration.update().catch(() => {});
    await waitForServiceWorkerActive(registration);
  } catch (err) {
    return {
      ok: false,
      status: 'unsupported',
      message:
        err instanceof Error
          ? `Service worker registration failed: ${err.message}`
          : 'Failed to register notification service worker.',
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      ok: false,
      status: 'unsupported',
      message: 'Firebase Cloud Messaging is not supported in this browser context.',
    };
  }

  const vapidKey = getConfiguredVapidKey();
  let token = '';
  try {
    const messaging = getMessaging(app);
    token = await getToken(messaging, {
      ...(vapidKey ? { vapidKey } : {}),
      serviceWorkerRegistration: registration,
    });
  } catch (err) {
    if (options.isDemoMode) {
      const demoToken = `demo_fcm_${Date.now()}`;
      return {
        ok: true,
        status: 'enabled',
        fcmToken: demoToken,
        message: 'Push permissions & /firebase-messaging-sw.js ready (Demo Mode).',
      };
    }

    const detail = err instanceof Error ? err.message : 'Unable to retrieve FCM token.';
    const missingVapidHint = !vapidKey
      ? ' Configure VITE_FIREBASE_VAPID_KEY in your environment for Web Push.'
      : '';
    return {
      ok: false,
      status: 'ready',
      message: `${detail}${missingVapidHint}`,
    };
  }

  if (!token) {
    if (options.isDemoMode) {
      const demoToken = `demo_fcm_${Date.now()}`;
      return {
        ok: true,
        status: 'enabled',
        fcmToken: demoToken,
        message: 'Push permissions & /firebase-messaging-sw.js ready (Demo Mode).',
      };
    }
    return {
      ok: false,
      status: 'ready',
      message: 'No FCM registration token was returned. Check VAPID key configuration.',
    };
  }

  if (!options.isDemoMode && options.userId) {
    await saveUserFcmTokenInFirestore(options.userId, token);
  }

  return {
    ok: true,
    status: 'enabled',
    fcmToken: token,
    message: 'Push notifications enabled for this device.',
  };
}

export async function subscribeToForegroundPush(
  onNotification: (title: string, body: string) => void
): Promise<() => void> {
  if (!import.meta.env.VITE_PUSH_SENDER_ENDPOINT?.trim() || typeof window === 'undefined') {
    return () => {};
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};

  const messaging = getMessaging(app);
  return onMessage(messaging, (payload) => {
    const title = payload.notification?.title || payload.data?.title || 'LOCKIN';
    const body = payload.notification?.body || payload.data?.body || 'New squad update';
    onNotification(title, body);
  });
}

export async function syncExistingWebPushRegistration(userId: string): Promise<void> {
  if (
    !import.meta.env.VITE_PUSH_SENDER_ENDPOINT?.trim() ||
    !userId ||
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  try {
    const supported = await isSupported().catch(() => false);
    if (!supported) return;

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/firebase-cloud-messaging-push-scope',
    });
    await registration.update().catch(() => {});
    await waitForServiceWorkerActive(registration);

    const vapidKey = getConfiguredVapidKey();
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      ...(vapidKey ? { vapidKey } : {}),
      serviceWorkerRegistration: registration,
    });
    if (token) {
      await saveUserFcmTokenInFirestore(userId, token);
    }
  } catch {
    // Non-fatal background sync for returning devices
  }
}
