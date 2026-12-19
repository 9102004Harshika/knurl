import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  isSameOriginRequest,
  requireAdminAccount,
} from "@/lib/auth";
import { deleteDeviceToken } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  try {
    await requireAdminAccount(req);
    const { id } = await context.params;
    const deleted = await deleteDeviceToken(id);
    if (!deleted) {
      return NextResponse.json({ error: "Device token not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return authErrorResponse(err, "Failed to delete device.");
  }
}
