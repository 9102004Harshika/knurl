import { NextRequest, NextResponse } from "next/server";
import { searchProducts } from "@/lib/search/elasticsearch";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q") ?? "";
    const category = sp.get("category") ?? undefined;
    const sort = sp.get("sort") ?? undefined;
    const minPrice = sp.get("minPrice") ? Number(sp.get("minPrice")) : undefined;
    const maxPrice = sp.get("maxPrice") ? Number(sp.get("maxPrice")) : undefined;
    const inStockOnly = sp.get("inStock") === "true";

    const result = await searchProducts(q, {
      category,
      sort,
      minPrice,
      maxPrice,
      inStockOnly,
    });

    return NextResponse.json(result, {
      headers: { "x-search-source": result.source },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Search failed" },
      { status: 500 }
    );
  }
}
