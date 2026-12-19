import { NextResponse } from "next/server";
import { reindexProducts } from "@/lib/search/elasticsearch";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await reindexProducts();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Reindex failed" },
      { status: 500 }
    );
  }
}
