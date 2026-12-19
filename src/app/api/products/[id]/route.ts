import { NextRequest, NextResponse } from "next/server";
import { getProductById } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { product, mode } = await getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({
      product,
      source: mode === "live" ? "mongodb" : "fallback",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load product" },
      { status: 500 }
    );
  }
}
