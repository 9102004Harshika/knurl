import { NextRequest, NextResponse } from "next/server";
import {
  assertAuthConfigured,
  authErrorResponse,
  hashPassword,
  isSameOriginRequest,
  setAuthCookie,
} from "@/lib/auth";
import { connectMongo } from "@/lib/db/mongodb";
import { UserModel } from "@/lib/db/models";
import { registerAccountSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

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

  const parsed = registerAccountSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid account details.", details: parsed.error.flatten().fieldErrors },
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

    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await UserModel.create({
      name: parsed.data.name,
      email,
      passwordHash,
      role: "customer",
      createdAt: new Date().toISOString(),
    });

    const response = NextResponse.json(
      {
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 201 }
    );
    setAuthCookie(response, String(user._id));
    return response;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { error: "An account with that email already exists." },
        { status: 409 }
      );
    }
    return authErrorResponse(error, "Unable to create the account.");
  }
}
