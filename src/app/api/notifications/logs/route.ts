import { NextRequest, NextResponse } from "next/server";
import { authErrorResponse, requireAdminAccount } from "@/lib/auth";
import { listNotificationLogs } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdminAccount(req);
    const logs = await listNotificationLogs();
    return NextResponse.json({ logs, total: logs.length });
  } catch (err) {
    return authErrorResponse(err, "Failed to load logs.");
  }
}
