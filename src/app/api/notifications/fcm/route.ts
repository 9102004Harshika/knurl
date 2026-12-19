import { NextRequest, NextResponse } from "next/server";
import { sendFcmSchema } from "@/lib/validation";
import { dispatchFcmNotification, getFcmStatus } from "@/lib/notifications/fcm";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getFcmStatus());
}

export async function POST(req: NextRequest) {
  try {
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send FCM push" },
      { status: 500 }
    );
  }
}
