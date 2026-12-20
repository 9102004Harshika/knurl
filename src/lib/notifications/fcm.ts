import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import admin from "firebase-admin";
import type { DevicePlatform, Order, OrderStatus } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  appendNotificationLog,
  listDeviceTokens,
  pruneInvalidDeviceTokens,
} from "@/lib/db/repository";
import { sendFcmMulticast } from "./fcm-sender";

const STALE_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

const VERCEL_WIF_REQUIRED_VARS = [
  "GCP_PROJECT_ID",
  "GCP_PROJECT_NUMBER",
  "GCP_SERVICE_ACCOUNT_EMAIL",
  "GCP_WORKLOAD_IDENTITY_POOL_ID",
  "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID",
  "GCP_AUDIENCE",
] as const;

function missingVercelWifVariables(): string[] {
  return VERCEL_WIF_REQUIRED_VARS.filter((name) => !process.env[name]?.trim());
}

function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim();
  const unwrapped =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ? trimmed.slice(1, -1)
      : trimmed;
  return unwrapped.replace(/\\n/g, "\n");
}

function hasAdcCredentials(): boolean {
  if (process.env.FIREBASE_USE_ADC?.trim().toLowerCase() === "true") {
    return true;
  }
  const explicitPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (explicitPath) {
    try {
      return fs.existsSync(explicitPath);
    } catch {
      return false;
    }
  }
  const defaultAdcPath =
    process.platform === "win32" && process.env.APPDATA
      ? path.join(process.env.APPDATA, "gcloud", "application_default_credentials.json")
      : path.join(os.homedir(), ".config", "gcloud", "application_default_credentials.json");
  try {
    return fs.existsSync(defaultAdcPath);
  } catch {
    return false;
  }
}

function hasVercelWifCredentials(): boolean {
  return process.env.VERCEL === "1" && missingVercelWifVariables().length === 0;
}

export function getFcmAuthMode(): "service_account" | "adc" | "vercel_wif" | "none" {
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GCP_PROJECT_ID?.trim();
  if (!projectId) return "none";

  if (hasVercelWifCredentials()) {
    return "vercel_wif";
  }

  if (
    process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
    process.env.FIREBASE_PRIVATE_KEY?.trim()
  ) {
    return "service_account";
  }

  if (hasAdcCredentials()) {
    return "adc";
  }

  return "none";
}

function isFcmConfigured(): boolean {
  return getFcmAuthMode() !== "none";
}

function isWebFcmConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim()
  );
}

function getFirebaseApp(): admin.app.App | null {
  const authMode = getFcmAuthMode();
  if (authMode === "none" || authMode === "vercel_wif") return null;
  if (admin.apps.length > 0) return admin.apps[0]!;

  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GCP_PROJECT_ID?.trim();
  if (!projectId) return null;

  if (authMode === "service_account") {
    return admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL!.trim(),
        privateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY!),
      }),
      projectId,
    });
  }

  return admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId,
  });
}

export function getFcmStatus() {
  const authMode = getFcmAuthMode();
  const configured = authMode !== "none";
  const webConfigured = isWebFcmConfigured();
  let detail =
    "Unconfigured — run `gcloud auth application-default login` with FIREBASE_PROJECT_ID (ADC), or set FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY, or configure Vercel WIF with GCP_* variables";
  if (authMode === "none" && process.env.VERCEL === "1") {
    const missing = missingVercelWifVariables();
    detail =
      `Vercel OIDC is enabled, but Firebase Admin authentication is not configured. ` +
      `Set ${missing.join(", ")} and configure the Google Cloud Workload Identity provider and service-account IAM bindings.`;
  }
  if (authMode === "vercel_wif") {
    detail = webConfigured
      ? "Firebase Admin (Vercel WIF) & Web Client SDKs configured (live push dispatch)"
      : "Firebase Admin SDK configured via Vercel Workload Identity Federation (live push dispatch); set NEXT_PUBLIC_FIREBASE_* and VAPID key to enable browser FCM token registration";
  } else if (authMode === "adc") {
    detail = webConfigured
      ? "Firebase Admin (ADC) & Web Client SDKs configured (live push dispatch)"
      : "Firebase Admin SDK configured via Application Default Credentials (live push dispatch)";
  } else if (authMode === "service_account") {
    detail = webConfigured
      ? "Firebase Admin (service account) & Web Client SDKs configured (live push dispatch)"
      : "Firebase Admin SDK configured (live push dispatch); set NEXT_PUBLIC_FIREBASE_* and VAPID key to enable browser FCM token registration";
  }
  return {
    mode: configured ? ("live" as const) : ("mock" as const),
    configured,
    authMode,
    webConfigured,
    detail,
  };
}

export async function dispatchFcmNotification(input: {
  title: string;
  message: string;
  orderId: string;
  userEmail?: string;
  platformFilter?: "all" | DevicePlatform;
  eventType?: "order_placed" | "order_status_changed" | "manual";
}): Promise<{
  mode: "live" | "mock";
  status: "sent" | "failed" | "skipped";
  targetsCount: number;
  prunedCount?: number;
  messageId?: string;
  error?: string;
  payload: Record<string, unknown>;
  logId: string;
}> {
  const allDevices = await listDeviceTokens();
  let activeDevices = allDevices.filter(
    (d) =>
      d.active &&
      (!input.platformFilter || input.platformFilter === "all" || d.platform === input.platformFilter)
  );

  if (input.userEmail?.trim()) {
    const emailNeedle = input.userEmail.trim().toLowerCase();
    const matched = activeDevices.filter(
      (d) => d.userEmail?.trim().toLowerCase() === emailNeedle
    );
    if (matched.length > 0) {
      activeDevices = matched;
    }
  }

  const tokens = activeDevices.map((d) => d.token);
  const eventType = input.eventType ?? "manual";

  const payload = {
    notification: {
      title: input.title,
      body: input.message,
    },
    data: {
      orderId: input.orderId,
      eventType,
      title: input.title,
      message: input.message,
      url: `/orders?highlight=${encodeURIComponent(input.orderId)}`,
      click_action: "OPEN_ORDER_DETAIL",
    },
    tokens,
  };

  if (tokens.length === 0) {
    const log = await appendNotificationLog({
      orderId: input.orderId,
      channel: "fcm",
      mode: isFcmConfigured() ? "live" : "mock",
      title: input.title,
      message: input.message,
      payload,
      targetsCount: 0,
      status: "skipped",
    });
    return {
      mode: isFcmConfigured() ? "live" : "mock",
      status: "skipped",
      targetsCount: 0,
      payload,
      logId: log.id,
    };
  }

  const authMode = getFcmAuthMode();
  const isVercelWif = authMode === "vercel_wif";
  const hasFirebaseApp = !!getFirebaseApp();

  if (!hasFirebaseApp && !isVercelWif) {
    const mockId = `mock_push_${crypto.randomUUID().slice(0, 8)}`;
    const log = await appendNotificationLog({
      orderId: input.orderId,
      channel: "fcm",
      mode: "mock",
      title: input.title,
      message: input.message,
      payload: { ...payload, mockMessageId: mockId },
      targetsCount: tokens.length,
      status: "sent",
    });
    return {
      mode: "mock",
      status: "sent",
      targetsCount: tokens.length,
      messageId: mockId,
      payload,
      logId: log.id,
    };
  }

  try {
    const orderUrl = `/orders?highlight=${encodeURIComponent(input.orderId)}`;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
    const httpsLink = appUrl && appUrl.startsWith("https://") ? `${appUrl}${orderUrl}` : undefined;

    let successCount = 0;
    let failureCount = 0;
    let messageId: string | undefined;
    const staleTokens: string[] = [];

    if (isVercelWif) {
      const data: Record<string, string> = {
        orderId: input.orderId,
        eventType,
        title: input.title,
        message: input.message,
        url: orderUrl,
        ...(httpsLink ? { link: httpsLink } : {}),
      };

      const result = await sendFcmMulticast(tokens, input.title, input.message, data);
      successCount = result.successCount;
      failureCount = result.failureCount;
      messageId = result.results.find((r) => r.success && r.messageId)?.messageId;

      result.results.forEach((r, idx) => {
        if (!r.success && r.error && tokens[idx]) {
          const errorCode = r.error.match(/messaging\/[a-z-]+/)?.[0];
          if (errorCode && STALE_TOKEN_CODES.has(errorCode)) {
            staleTokens.push(tokens[idx]!);
          }
        }
      });
    } else {
      const app = getFirebaseApp()!;
      const response = await admin.messaging(app).sendEachForMulticast({
        tokens,
        notification: { title: input.title, body: input.message },
        data: {
          orderId: input.orderId,
          eventType,
          title: input.title,
          message: input.message,
          url: orderUrl,
        },
        android: { priority: "high" },
        apns: { payload: { aps: { sound: "default" } } },
        webpush: {
          headers: { Urgency: "high" },
          notification: {
            title: input.title,
            body: input.message,
            icon: "/icons/knurl-192.png",
            badge: "/icons/knurl-badge-72.png",
            vibrate: [160, 80, 160, 80, 260],
            silent: false,
            tag: input.orderId,
            renotify: true,
          },
          ...(httpsLink ? { fcmOptions: { link: httpsLink } } : {}),
        },
      });

      response.responses.forEach((r, idx) => {
        const code = r.error?.code;
        if (!r.success && code && STALE_TOKEN_CODES.has(code) && tokens[idx]) {
          staleTokens.push(tokens[idx]!);
        }
      });

      successCount = response.successCount;
      failureCount = response.failureCount;
      messageId = response.responses.find((r) => r.success && r.messageId)?.messageId ?? `fcm_batch_${response.successCount}`;
    }

    const prunedCount = staleTokens.length > 0 ? await pruneInvalidDeviceTokens(staleTokens) : 0;
    const status = successCount > 0 ? "sent" : "failed";

    const log = await appendNotificationLog({
      orderId: input.orderId,
      channel: "fcm",
      mode: "live",
      title: input.title,
      message: input.message,
      payload: {
        ...payload,
        successCount,
        failureCount,
        prunedCount,
      },
      targetsCount: tokens.length,
      status,
    });

    return {
      mode: "live",
      status,
      targetsCount: tokens.length,
      prunedCount,
      messageId,
      payload,
      logId: log.id,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Push dispatch failed";
    const log = await appendNotificationLog({
      orderId: input.orderId,
      channel: "fcm",
      mode: "live",
      title: input.title,
      message: input.message,
      payload: { ...payload, error },
      targetsCount: tokens.length,
      status: "failed",
    });
    return {
      mode: "live",
      status: "failed",
      targetsCount: tokens.length,
      error,
      payload,
      logId: log.id,
    };
  }
}

export async function notifyOrderPlaced(order: {
  orderId: string;
  total: number;
  customerName: string;
  customerEmail: string;
}) {
  return dispatchFcmNotification({
    orderId: order.orderId,
    userEmail: order.customerEmail,
    eventType: "order_placed",
    title: `Maison Knurl · Order Confirmed · ${order.orderId}`,
    message: `Hi ${order.customerName}, your Maison Knurl order for ${formatCurrency(order.total)} is confirmed.`,
  });
}

const STATUS_COPY: Record<OrderStatus, { title: string; message: (id: string) => string }> = {
  confirmed: {
    title: "Order Confirmed",
    message: (id) => `Order ${id} has been confirmed and queued for preparation.`,
  },
  processing: {
    title: "Preparing Your Order",
    message: (id) => `Order ${id} is being packed and inspected.`,
  },
  shipped: {
    title: "Order Shipped",
    message: (id) => `Order ${id} has left the warehouse and is on the way.`,
  },
  delivered: {
    title: "Order Delivered",
    message: (id) => `Order ${id} has been delivered. Enjoy your gear.`,
  },
  cancelled: {
    title: "Order Cancelled",
    message: (id) => `Order ${id} has been cancelled and items returned to stock.`,
  },
};

export async function notifyOrderStatusChanged(order: Order) {
  const copy = STATUS_COPY[order.status];
  return dispatchFcmNotification({
    orderId: order.orderId,
    userEmail: order.customer.email,
    eventType: "order_status_changed",
    title: `Maison Knurl · ${copy.title} · ${order.orderId}`,
    message: copy.message(order.orderId),
  });
}