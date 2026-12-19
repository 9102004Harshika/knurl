import { NextResponse } from "next/server";
import { listNotificationLogs } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const logs = await listNotificationLogs();
    return NextResponse.json({ logs, total: logs.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load logs" },
      { status: 500 }
    );
  }
}
