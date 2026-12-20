import { getFcmAccessToken } from "./fcm-auth";

const projectId = process.env.GCP_PROJECT_ID?.trim();

export interface FcmMessage {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface FcmSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export async function sendFcmMessage(message: FcmMessage): Promise<FcmSendResult> {
  if (!projectId) {
    throw new Error("GCP_PROJECT_ID is missing");
  }

  if (!message.token) {
    throw new Error("FCM device token is required");
  }

  const accessToken = await getFcmAccessToken();

  const fcmPayload = {
    message: {
      token: message.token,
      notification: {
        title: message.title,
        body: message.body,
      },
      data: message.data ?? {},
      android: {
        priority: "high",
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
          },
        },
      },
      webpush: {
        headers: {
          Urgency: "high",
        },
        notification: {
          title: message.title,
          body: message.body,
          icon: "/icons/knurl-192.png",
          badge: "/icons/knurl-badge-72.png",
          vibrate: [160, 80, 160, 80, 260],
          silent: false,
          tag: message.data?.orderId ?? "",
          renotify: true,
        },
      },
    },
  };

  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(fcmPayload),
    }
  );

  const result = await response.json();

  if (!response.ok) {
    const errorMsg = `FCM error ${response.status}: ${JSON.stringify(result)}`;
    return { success: false, error: errorMsg };
  }

  return {
    success: true,
    messageId: result.name,
  };
}

export async function sendFcmMulticast(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, string>
): Promise<{
  successCount: number;
  failureCount: number;
  results: Array<{ token: string; success: boolean; messageId?: string; error?: string }>;
}> {
  if (!projectId) {
    throw new Error("GCP_PROJECT_ID is missing");
  }

  if (tokens.length === 0) {
    return { successCount: 0, failureCount: 0, results: [] };
  }

  const accessToken = await getFcmAccessToken();

  const results = await Promise.all(
    tokens.map(async (token) => {
      const fcmPayload = {
        message: {
          token,
          notification: { title, body },
          data,
          android: { priority: "high" },
          apns: { payload: { aps: { sound: "default" } } },
          webpush: {
            headers: { Urgency: "high" },
            notification: {
              title,
              body,
              icon: "/icons/knurl-192.png",
              badge: "/icons/knurl-badge-72.png",
              vibrate: [160, 80, 160, 80, 260],
              silent: false,
              tag: data.orderId ?? "",
              renotify: true,
            },
          },
        },
      };

      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(fcmPayload),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        return {
          token,
          success: false,
          error: `FCM error ${response.status}: ${JSON.stringify(result)}`,
        };
      }

      return { token, success: true, messageId: result.name };
    })
  );

  const successCount = results.filter((r) => r.success).length;
  const failureCount = results.filter((r) => !r.success).length;

  return { successCount, failureCount, results };
}