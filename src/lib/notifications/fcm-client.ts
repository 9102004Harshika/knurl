"use client";

import type { FirebaseApp } from "firebase/app";
import type { MessagePayload, Messaging } from "firebase/messaging";

const TOKEN_STORAGE_KEY = "knurl_fcm_token";
const EMAIL_STORAGE_KEY = "knurl_fcm_email";

function getWebFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ?? "",
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "",
  };
}

function getVapidKey(): string {
  return process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() ?? "";
}

export function isWebFcmConfigured(): boolean {
  const cfg = getWebFirebaseConfig();
  return Boolean(
    cfg.apiKey &&
      cfg.authDomain &&
      cfg.projectId &&
      cfg.storageBucket &&
      cfg.messagingSenderId &&
      cfg.appId &&
      getVapidKey()
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedMessaging: Messaging | null = null;
let lastSyncedKey = "";

async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (typeof window === "undefined" || !isWebFcmConfigured()) return null;
  if (cachedMessaging) return cachedMessaging;

  const [{ getApp, getApps, initializeApp }, { getMessaging, isSupported }] =
    await Promise.all([
      import("firebase/app"),
      import("firebase/messaging"),
    ]);

  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  if (!cachedApp) {
    cachedApp =
      getApps().length > 0 ? getApp() : initializeApp(getWebFirebaseConfig());
  }
  cachedMessaging = getMessaging(cachedApp);
  return cachedMessaging;
}

function buildDeviceName(): string {
  if (typeof navigator === "undefined") return "Web Browser";
  const ua = navigator.userAgent;
  let browser = "Browser";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/")) browser = "Safari";

  let os = "Web";
  if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Mac OS")) os = "macOS";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Linux")) os = "Linux";

  return `${browser} on ${os}`;
}

export function getStoredFcmToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function registerWebFcmToken(options?: {
  serviceWorkerRegistration?: ServiceWorkerRegistration | null;
  userEmail?: string;
}): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (!isWebFcmConfigured()) return null;
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return null;
  }
  if (!("serviceWorker" in navigator)) return null;

  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) return null;

    const { getToken } = await import("firebase/messaging");
    const swReg =
      options?.serviceWorkerRegistration ??
      (await navigator.serviceWorker.register("/sw.js"));

    const token = await getToken(messaging, {
      vapidKey: getVapidKey(),
      serviceWorkerRegistration: swReg,
    });
    if (!token) return null;

    const normalizedEmail = options?.userEmail?.trim().toLowerCase() || "";
    const storedEmail = (() => {
      try {
        return localStorage.getItem(EMAIL_STORAGE_KEY) || "";
      } catch {
        return "";
      }
    })();
    const effectiveEmail = normalizedEmail || storedEmail;
    const syncKey = `${token}:${effectiveEmail}`;

    if (lastSyncedKey === syncKey) {
      return token;
    }

    const res = await fetch("/api/notifications/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        platform: "web",
        deviceName: buildDeviceName(),
        ...(effectiveEmail ? { userEmail: effectiveEmail } : {}),
      }),
    });

    if (res.ok) {
      lastSyncedKey = syncKey;
      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
        if (effectiveEmail) {
          localStorage.setItem(EMAIL_STORAGE_KEY, effectiveEmail);
        }
      } catch {
        // Ignore storage errors
      }
    }

    return token;
  } catch {
    return null;
  }
}

export interface ForegroundFcmMessage {
  title: string;
  body: string;
  orderId?: string;
  url?: string;
  eventType?: string;
  messageId?: string;
}

export async function subscribeForegroundFcmMessages(
  handler: (message: ForegroundFcmMessage) => void
): Promise<() => void> {
  if (typeof window === "undefined" || !isWebFcmConfigured()) {
    return () => {};
  }

  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) return () => {};

    const { onMessage } = await import("firebase/messaging");
    return onMessage(messaging, (payload: MessagePayload) => {
      const notification = payload.notification ?? {};
      const data = payload.data ?? {};
      const orderId = data.orderId;
      const title =
        notification.title ||
        data.title ||
        (orderId ? `Order Update · ${orderId}` : "Knurl Order Update");
      const body =
        notification.body ||
        data.message ||
        "There is a new update for your order.";

      handler({
        title,
        body,
        orderId,
        url: data.url,
        eventType: data.eventType,
        messageId: payload.messageId,
      });
    });
  } catch {
    return () => {};
  }
}
