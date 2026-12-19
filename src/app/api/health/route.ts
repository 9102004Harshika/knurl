import { NextResponse } from "next/server";
import { getDbStatus } from "@/lib/db/repository";
import { getElasticsearchStatus } from "@/lib/search/elasticsearch";
import { getFcmStatus } from "@/lib/notifications/fcm";

export const dynamic = "force-dynamic";

export async function GET() {
  const [mongodb, elasticsearch] = await Promise.all([
    getDbStatus(),
    getElasticsearchStatus(),
  ]);
  const fcm = getFcmStatus();

  return NextResponse.json({
    mongodb,
    elasticsearch,
    fcm,
    checkedAt: new Date().toISOString(),
  });
}
