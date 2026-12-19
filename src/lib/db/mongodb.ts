import mongoose from "mongoose";

interface CachedConnection {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose | null> | null;
  lastError: string | null;
  lastAttempt: number;
}

const g = globalThis as unknown as { __knurlMongoose?: CachedConnection };
const cache: CachedConnection = g.__knurlMongoose ?? {
  conn: null,
  promise: null,
  lastError: null,
  lastAttempt: 0,
};
g.__knurlMongoose = cache;

const RETRY_COOLDOWN_MS = 15000;

export async function connectMongo(): Promise<{
  connected: boolean;
  detail: string;
}> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    return {
      connected: false,
      detail: "MONGODB_URI not set — using local persistent JSON fallback",
    };
  }

  if (cache.conn && mongoose.connection.readyState === 1) {
    return { connected: true, detail: "Connected to MongoDB" };
  }

  // Avoid hammering an unreachable MongoDB on every request
  if (!cache.conn && cache.lastError && Date.now() - cache.lastAttempt < RETRY_COOLDOWN_MS) {
    return {
      connected: false,
      detail: `MongoDB unreachable (${cache.lastError}) — using local JSON fallback`,
    };
  }

  cache.lastAttempt = Date.now();
  try {
    cache.promise =
      cache.promise ??
      mongoose.connect(uri, {
        serverSelectionTimeoutMS: 2000,
        connectTimeoutMS: 2000,
        bufferCommands: false,
      });
    cache.conn = await cache.promise;
    cache.lastError = null;
    return { connected: true, detail: "Connected to MongoDB" };
  } catch (err) {
    cache.conn = null;
    cache.promise = null;
    cache.lastError = err instanceof Error ? err.message : "connection failed";
    return {
      connected: false,
      detail: `MongoDB unreachable (${cache.lastError}) — using local JSON fallback`,
    };
  }
}
