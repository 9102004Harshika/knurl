import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  isSameOriginRequest,
  requireAdminAccount,
} from "@/lib/auth";
import { sendFcmSchema } from "@/lib/validation";
import { dispatchFcmNotification, getFcmStatus } from "@/lib/notifications/fcm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdminAccount(req);
    return NextResponse.json(getFcmStatus());
  } catch (error) {
    return authErrorResponse(error, "Unable to load FCM status.");
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  try {
    await requireAdminAccount(req);
    const raw = await req.json();
    const parsed = sendFcmSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid FCM payload",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await dispatchFcmNotification(parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "Failed to send FCM push.");
  }
}
