import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  clearAuthCookie,
  isSameOriginRequest,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  try {
    const response = NextResponse.json({ success: true });
    clearAuthCookie(response);
    return response;
  } catch (error) {
    return authErrorResponse(error, "Unable to sign out.");
  }
}
