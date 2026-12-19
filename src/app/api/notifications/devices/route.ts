import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  getCurrentAccount,
  isSameOriginRequest,
  requireAdminAccount,
} from "@/lib/auth";
import { listDeviceTokens, registerDeviceToken } from "@/lib/db/repository";
import { registerDeviceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdminAccount(req);
    const devices = await listDeviceTokens();
    return NextResponse.json({ devices, total: devices.length });
  } catch (err) {
    return authErrorResponse(err, "Failed to load devices.");
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  try {
    const account = await getCurrentAccount(req);
    if (!account) {
      return NextResponse.json({ error: "Sign in to register this device." }, { status: 401 });
    }

    const raw = await req.json();
    const parsed = registerDeviceSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid device registration input",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await registerDeviceToken({
      token: parsed.data.token,
      platform: parsed.data.platform,
      deviceName: parsed.data.deviceName,
      userEmail: account.email,
    });

    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 });
  } catch (err) {
    return authErrorResponse(err, "Failed to register device.");
  }
}
