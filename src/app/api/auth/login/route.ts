import { NextRequest, NextResponse } from "next/server";
import {
  assertAuthConfigured,
  authErrorResponse,
  isSameOriginRequest,
  setAuthCookie,
  verifyPassword,
} from "@/lib/auth";
import { connectMongo } from "@/lib/db/mongodb";
import { UserModel } from "@/lib/db/models";
import { loginAccountSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = loginAccountSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sign-in details.", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    assertAuthConfigured();
    const connection = await connectMongo();
    if (!connection.connected) {
      return NextResponse.json(
        { error: "Customer accounts require a reachable MongoDB database." },
        { status: 503 }
      );
    }

    const user = await UserModel.findOne({
      email: parsed.data.email.toLowerCase(),
    }).select("+passwordHash");
    const valid = user
      ? await verifyPassword(parsed.data.password, user.passwordHash)
      : false;
    if (!user || !valid) {
      return NextResponse.json(
        { error: "Email or password is incorrect." },
        { status: 401 }
      );
    }

    const response = NextResponse.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
    setAuthCookie(response, String(user._id));
    return response;
  } catch (error) {
    return authErrorResponse(error, "Unable to sign in.");
  }
}
