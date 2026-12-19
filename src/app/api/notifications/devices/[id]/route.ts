import { NextRequest, NextResponse } from "next/server";
import { deleteDeviceToken } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deleteDeviceToken(id);
    if (!deleted) {
      return NextResponse.json({ error: "Device token not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete device" },
      { status: 500 }
    );
  }
}
