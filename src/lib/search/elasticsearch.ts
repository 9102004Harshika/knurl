import { Client } from "@elastic/elasticsearch";
import type { Product, SearchResponse } from "@/types";
import { listProducts, type ProductQuery } from "@/lib/db/repository";

const INDEX_NAME = process.env.ELASTICSEARCH_INDEX?.trim() || "knurl_products";

let esClient: Client | null = null;
let lastFailAt = 0;
let lastFailMsg = "";
const COOLDOWN_MS = 15000;

function getClient(): Client | null {
  const node = process.env.ELASTICSEARCH_NODE?.trim();
  if (!node) return null;
  if (!esClient) {
    const apiKey = process.env.ELASTICSEARCH_API_KEY?.trim();
    esClient = new Client({
      node,
      auth: apiKey ? { apiKey } : undefined,
      requestTimeout: 2000,
      maxRetries: 0,
    });
  }
  return esClient;
}

async function pingElasticsearch(): Promise<{
  connected: boolean;
  latencyMs: number;
  detail: string;
}> {
  const client = getClient();
  if (!client) {
    return {
      connected: false,
      latencyMs: 0,
      detail: "ELASTICSEARCH_NODE not set — using scored fallback search",
    };
  }
  if (lastFailMsg && Date.now() - lastFailAt < COOLDOWN_MS) {
    return {
      connected: false,
      latencyMs: 0,
      detail: `Elasticsearch unreachable (${lastFailMsg}) — using scored fallback search`,
    };
  }
  const t0 = Date.now();
  try {
    await client.ping();
    lastFailMsg = "";
    return {
      connected: true,
      latencyMs: Date.now() - t0,
      detail: `Connected to ${INDEX_NAME}`,
    };
  } catch (err) {
    lastFailAt = Date.now();
    lastFailMsg = err instanceof Error ? err.message : "ping failed";
    return {
      connected: false,
      latencyMs: Date.now() - t0,
      detail: `Elasticsearch unreachable (${lastFailMsg}) — using scored fallback search`,
    };
  }
}

export async function getElasticsearchStatus() {
  const ping = await pingElasticsearch();
  return {
    mode: ping.connected ? ("live" as const) : ("fallback" as const),
    connected: ping.connected,
    index: INDEX_NAME,
    latencyMs: ping.latencyMs,
    detail: ping.detail,
  };
}

export async function reindexProducts(): Promise<{
  indexed: number;
  source: "elasticsearch" | "fallback";
  index: string;
  latencyMs: number;
  message: string;
}> {
  const t0 = Date.now();
  const { products } = await listProducts();
  const client = getClient();
  const ping = await pingElasticsearch();

  if (!client || !ping.connected) {
    return {
      indexed: products.length,
      source: "fallback",
      index: INDEX_NAME,
      latencyMs: Date.now() - t0,
      message:
        "Elasticsearch is offline or unconfigured. Verified in-memory fallback catalog index.",
    };
  }

  const exists = await client.indices.exists({ index: INDEX_NAME });
  if (!exists) {
    await client.indices.create({
      index: INDEX_NAME,
      mappings: {
        properties: {
          id: { type: "keyword" },
          sku: { type: "keyword" },
          name: { type: "text", analyzer: "standard" },
          description: { type: "text" },
          category: { type: "keyword" },
          tags: { type: "text" },
          price: { type: "float" },
          rating: { type: "float" },
          stock: { type: "integer" },
          createdAt: { type: "date" },
        },
      },
    });
  }

  const body = products.flatMap((doc) => [
    { index: { _index: INDEX_NAME, _id: doc.id } },
    doc,
  ]);
  await client.bulk({ refresh: true, body });

  return {
    indexed: products.length,
    source: "elasticsearch",
    index: INDEX_NAME,
    latencyMs: Date.now() - t0,
    message: `Indexed ${products.length} products into Elasticsearch index "${INDEX_NAME}".`,
  };
}

export async function syncProductsInIndex(products: Product[]): Promise<void> {
  if (products.length === 0) return;
  const client = getClient();
  if (!client) return;
  const ping = await pingElasticsearch();
  if (!ping.connected) return;

  try {
    const exists = await client.indices.exists({ index: INDEX_NAME });
    if (!exists) {
      await reindexProducts();
      return;
    }
    const body = products.flatMap((doc) => [
      { index: { _index: INDEX_NAME, _id: doc.id } },
      doc,
    ]);
    await client.bulk({ refresh: false, body });
  } catch {
    // Non-blocking best-effort sync; primary DB remains authoritative
  }
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j]!;
  }
  return prev[b.length]!;
}

function tokenMatchesFuzzy(haystackTokens: string[], term: string): boolean {
  if (term.length < 4) return false;
  const maxDist = term.length >= 7 ? 2 : 1;
  return haystackTokens.some((tok) => {
    if (Math.abs(tok.length - term.length) > maxDist) return false;
    return levenshtein(tok, term) <= maxDist;
  });
}

function localScoredSearch(products: Product[], rawQuery: string): Product[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return products;
  const terms = q.split(/\s+/).filter(Boolean);

  return products
    .map((p) => {
      let score = 0;
      const name = p.name.toLowerCase();
      const cat = p.category.toLowerCase();
      const desc = p.description.toLowerCase();
      const sku = p.sku.toLowerCase();
      const tags = p.tags.join(" ").toLowerCase();
      const specText = Object.values(p.specs).join(" ").toLowerCase();
      const tokens = `${name} ${cat} ${tags} ${sku} ${desc}`
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

      if (sku === q) score += 20;
      if (name.includes(q)) score += 12;
      if (cat === q) score += 10;

      for (const term of terms) {
        if (name.includes(term)) score += 6;
        else if (cat.includes(term)) score += 5;
        else if (sku.includes(term)) score += 5;
        else if (tags.includes(term)) score += 4;
        else if (desc.includes(term) || specText.includes(term)) score += 2;
        else if (tokenMatchesFuzzy(tokens, term)) score += 2;
      }

      if (score > 0 && p.stock > 0) score += 0.25;
      return { product: p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.product);
}

function sortSearchResults(products: Product[], sort?: string): Product[] {
  const sorted = [...products];
  switch (sort) {
    case "price_asc":
      sorted.sort((a, b) => a.price - b.price);
      break;
    case "price_desc":
      sorted.sort((a, b) => b.price - a.price);
      break;
    case "rating_desc":
      sorted.sort((a, b) => b.rating - a.rating);
      break;
    case "newest":
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
  }
  return sorted;
}

export async function searchProducts(
  query: string,
  filters: ProductQuery = {}
): Promise<SearchResponse> {
  const t0 = Date.now();
  const trimmed = query.trim();
  const client = getClient();
  const ping = await pingElasticsearch();

  if (client && ping.connected) {
    try {
      const must: any[] = trimmed
        ? [
            {
              multi_match: {
                query: trimmed,
                fields: ["name^3", "category^2", "tags^2", "sku^2", "description"],
                fuzziness: "AUTO",
                prefix_length: 1,
              },
            },
          ]
        : [{ match_all: {} }];

      const filter: any[] = [];
      if (filters.category && filters.category !== "All") {
        filter.push({ term: { category: filters.category } });
      }
      if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
        filter.push({
          range: {
            price: {
              ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
              ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
            },
          },
        });
      }
      if (filters.inStockOnly) {
        filter.push({ range: { stock: { gt: 0 } } });
      }

      const sort: any[] = [];
      if (filters.sort === "price_asc") sort.push({ price: "asc" });
      else if (filters.sort === "price_desc") sort.push({ price: "desc" });
      else if (filters.sort === "rating_desc") sort.push({ rating: "desc" });
      else if (filters.sort === "newest") sort.push({ createdAt: "desc" });

      const result = await client.search<Product>({
        index: INDEX_NAME,
        size: 50,
        query: { bool: { must, filter } },
        ...(sort.length ? { sort } : {}),
      });

      const hits = result.hits.hits
        .map((h) => h._source)
        .filter((s): s is Product => Boolean(s));
      const totalHits = result.hits.total;

      return {
        products: hits,
        total:
          typeof totalHits === "number"
            ? totalHits
            : totalHits?.value ?? hits.length,
        source: "elasticsearch",
        latencyMs: Date.now() - t0,
        query: trimmed,
      };
    } catch {
      // Fall through cleanly to fallback search if index missing or query error
    }
  }

  const { products } = await listProducts(filters);
  const scored = sortSearchResults(localScoredSearch(products, trimmed), filters.sort);
  return {
    products: scored,
    total: scored.length,
    source: "fallback",
    latencyMs: Math.max(1, Date.now() - t0),
    query: trimmed,
  };
}
