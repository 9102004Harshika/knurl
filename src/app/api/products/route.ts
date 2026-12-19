import { NextRequest, NextResponse } from "next/server";
import { listProducts } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const category = sp.get("category") ?? undefined;
    const sort = sp.get("sort") ?? undefined;
    const minPrice = sp.get("minPrice") ? Number(sp.get("minPrice")) : undefined;
    const maxPrice = sp.get("maxPrice") ? Number(sp.get("maxPrice")) : undefined;
    const inStockOnly = sp.get("inStock") === "true";

    const { products, mode } = await listProducts({
      category,
      sort,
      minPrice,
      maxPrice,
      inStockOnly,
    });

    return NextResponse.json({
      products,
      total: products.length,
      source: mode === "live" ? "mongodb" : "fallback",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load products" },
      { status: 500 }
    );
  }
}
