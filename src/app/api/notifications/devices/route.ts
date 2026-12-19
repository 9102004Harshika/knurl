import { NextRequest, NextResponse } from "next/server";
import { listDeviceTokens, registerDeviceToken } from "@/lib/db/repository";
import { registerDeviceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const devices = await listDeviceTokens();
    return NextResponse.json({ devices, total: devices.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load devices" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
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
      userEmail: parsed.data.userEmail || undefined,
    });

    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to register device" },
      { status: 500 }
    );
  }
}
