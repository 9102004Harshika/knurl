import { NextRequest, NextResponse } from "next/server";
import { authErrorResponse, getCurrentAccount } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentAccount(request);
    return NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return authErrorResponse(error, "Unable to load the account session.");
  }
}
