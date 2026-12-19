import {
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { CustomerAccount } from "@/types";
import { connectMongo } from "@/lib/db/mongodb";
import { UserModel } from "@/lib/db/models";

const SESSION_COOKIE = "knurl_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const SCRYPT_KEY_LENGTH = 64;

interface SessionClaims {
  userId: string;
  expiresAt: number;
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export function authErrorResponse(
  error: unknown,
  fallbackMessage: string
): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new AuthError(
      "Authentication is not configured. Set AUTH_SECRET to a random value of at least 32 bytes.",
      503
    );
  }
  return secret;
}

export function assertAuthConfigured(): void {
  getAuthSecret();
}

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, SCRYPT_KEY_LENGTH, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key as Buffer);
      }
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const [algorithm, encodedSalt, encodedKey] = storedHash.split("$");
  if (algorithm !== "scrypt" || !encodedSalt || !encodedKey) return false;

  const salt = Buffer.from(encodedSalt, "base64url");
  const expected = Buffer.from(encodedKey, "base64url");
  if (salt.length !== 16 || expected.length !== SCRYPT_KEY_LENGTH) return false;

  const actual = await derivePasswordKey(password, salt);
  return timingSafeEqual(actual, expected);
}

function signPayload(payload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
}

function createSessionToken(userId: string): string {
  const claims: SessionClaims = {
    userId,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${signPayload(payload)}`;
}

function readSessionToken(token: string): SessionClaims | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const expected = Buffer.from(signPayload(payload), "base64url");
  const actual = Buffer.from(signature, "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as Partial<SessionClaims>;
    if (
      typeof claims.userId !== "string" ||
      typeof claims.expiresAt !== "number" ||
      claims.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return claims as SessionClaims;
  } catch {
    return null;
  }
}

export function setAuthCookie(response: NextResponse, userId: string): void {
  response.cookies.set(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export async function getCurrentAccount(
  request: NextRequest
): Promise<CustomerAccount | null> {
  getAuthSecret();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const claims = readSessionToken(token);
  if (!claims) return null;

  const connection = await connectMongo();
  if (!connection.connected) {
    throw new AuthError("Customer accounts require a reachable MongoDB database.", 503);
  }

  const user = await UserModel.findOne({ _id: claims.userId }).lean();
  if (!user || Array.isArray(user)) return null;

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "customer",
  };
}

export async function requireAdminAccount(
  request: NextRequest
): Promise<CustomerAccount> {
  const account = await getCurrentAccount(request);
  if (!account) throw new AuthError("Sign in to access this resource.", 401);
  if (account.role !== "admin") {
    throw new AuthError("Administrator access is required.", 403);
  }
  return account;
}
