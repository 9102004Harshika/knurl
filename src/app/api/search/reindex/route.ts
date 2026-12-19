import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  isSameOriginRequest,
  requireAdminAccount,
} from "@/lib/auth";
import { reindexProducts } from "@/lib/search/elasticsearch";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  try {
    await requireAdminAccount(req);
    const result = await reindexProducts();
    return NextResponse.json(result);
  } catch (err) {
    return authErrorResponse(err, "Reindex failed.");
  }
}
