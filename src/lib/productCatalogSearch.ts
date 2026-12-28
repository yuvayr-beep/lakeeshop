import axiosInstance from '@/lib/axios';

export interface CatalogSearchProduct {
  id: number;
  productId?: number;
  productid?: number;
  baseProductName?: string;
  productName?: string;
  name?: string;
  defaultSku?: string;
  productCode?: string;
  skuCode?: string;
  sku?: string;
  supplierSkuCode?: string;
  eanCode?: string | null;
  modelNumber?: string | null;
  brand?: string | null;
  brandName?: string | null;
  mrp?: number | null;
  costPrice?: number | null;
  supplierPrice?: number | null;
  taxPercentage?: number | null;
  hsnCode?: string | null;
  [key: string]: any;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CATALOG_PAGE_SIZE = 10000;
const MAX_CATALOG_PAGES = 5;

let catalogCache: CatalogSearchProduct[] | null = null;
let catalogLoadedAt = 0;
let catalogInFlight: Promise<CatalogSearchProduct[]> | null = null;

/**
 * Safely parses JSON arrays, wrapped { data/content/items } objects, or NDJSON streams.
 * Never throws on an individual malformed NDJSON line.
 */
export function parseProductsNdjson<T = CatalogSearchProduct>(raw: unknown): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (obj.data && typeof obj.data === 'object') return parseProductsNdjson<T>(obj.data);
    if (Array.isArray(obj.content)) return obj.content as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.result)) return obj.result as T[];
    return [raw as T];
  }
  if (typeof raw !== 'string') {
    try {
      return [JSON.parse(JSON.stringify(raw)) as T];
    } catch {
      return [];
    }
  }
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      return parseProductsNdjson<T>(JSON.parse(trimmed));
    } catch {
      // Fall back to line-by-line NDJSON parsing below
    }
  }
  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as T];
      } catch {
        return [];
      }
    });
}

function getProductId(p: CatalogSearchProduct): number | null {
  const id = Number(p?.id ?? p?.productId ?? p?.productid ?? 0);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function mergeCatalogEntries(items: CatalogSearchProduct[]) {
  if (!items || items.length === 0) return;
  if (!catalogCache) {
    const map = new Map<number, CatalogSearchProduct>();
    for (const item of items) {
      const id = getProductId(item);
      if (id !== null) map.set(id, item);
    }
    catalogCache = Array.from(map.values());
    return;
  }
  const map = new Map<number, CatalogSearchProduct>();
  for (const existing of catalogCache) {
    const id = getProductId(existing);
    if (id !== null) map.set(id, existing);
  }
  for (const incoming of items) {
    const id = getProductId(incoming);
    if (id !== null) map.set(id, incoming);
  }
  catalogCache = Array.from(map.values());
}

/**
 * Lazily fetches and caches the active product catalog so product dropdown search
 * works instantaneously and case-insensitively even when backend filters are strict.
 */
export async function ensureProductCatalogLoaded(forceRefresh = false): Promise<CatalogSearchProduct[]> {
  const isFresh =
    catalogCache !== null && Date.now() - catalogLoadedAt < CACHE_TTL_MS;
  if (!forceRefresh && isFresh && catalogCache) {
    return catalogCache;
  }
  if (catalogInFlight && !forceRefresh) {
    return catalogInFlight;
  }

  catalogInFlight = (async () => {
    const collected = new Map<number, CatalogSearchProduct>();
    try {
      for (let page = 0; page < MAX_CATALOG_PAGES; page++) {
        const res = await axiosInstance.get<string>(
          `/prod/products?sortOrder=desc&page=${page}&size=${CATALOG_PAGE_SIZE}`,
          {
            headers: { Accept: 'application/x-ndjson, application/json, */*' },
            responseType: 'text',
            transformResponse: [(data) => data],
          }
        );
        const batch = parseProductsNdjson<CatalogSearchProduct>(res.data);
        for (const item of batch) {
          const id = getProductId(item);
          if (id !== null && !collected.has(id)) {
            collected.set(id, item);
          }
        }
        const headerTotalRaw =
          res.headers?.['x-total-count'] ??
          res.headers?.['x-total-elements'] ??
          res.headers?.['total-count'];
        const headerTotal = headerTotalRaw ? parseInt(String(headerTotalRaw), 10) : NaN;
        if (batch.length === 0) {
          break;
        }
        if (!Number.isNaN(headerTotal) && headerTotal > 0) {
          if (collected.size >= headerTotal) break;
        } else if (batch.length < CATALOG_PAGE_SIZE) {
          break;
        }
      }
      catalogCache = Array.from(collected.values());
      catalogLoadedAt = Date.now();
      return catalogCache;
    } catch (err) {
      console.warn('Background product catalog preload failed:', err);
      return catalogCache ?? [];
    } finally {
      catalogInFlight = null;
    }
  })();

  return catalogInFlight;
}

function getSearchHaystack(p: CatalogSearchProduct): string {
  return [
    p.baseProductName,
    p.productName,
    p.name,
    p.defaultSku,
    p.productCode,
    p.skuCode,
    p.sku,
    p.supplierSkuCode,
    p.eanCode,
    p.modelNumber,
    p.brandName,
    p.brand,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface PreparedProductSearch {
  q: string;
  tokens: string[];
  wordBoundaryRe: RegExp;
  tokenBoundaryRes: RegExp[];
}

/**
 * Precompiles lowercase query, whitespace-separated tokens, and word-boundary regexes
 * for fast case-insensitive product search and relevance ranking.
 */
export function prepareProductSearch(query: string): PreparedProductSearch | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const tokens = q.split(/\s+/).filter(Boolean);
  return {
    q,
    tokens,
    wordBoundaryRe: new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(q)}(?:$|[^a-z0-9])`, 'i'),
    tokenBoundaryRes:
      tokens.length > 1
        ? tokens.map((tok) => new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(tok)}(?:$|[^a-z0-9])`, 'i'))
        : [],
  };
}

/**
 * Scores a product match using exact, prefix, word-boundary, and multi-token rules.
 * Returns `null` when the product does not match all search tokens.
 */
export function scorePreparedProductMatch(
  prepared: PreparedProductSearch,
  target: { name: string; sku: string; haystack: string }
): number | null {
  const { q, tokens, wordBoundaryRe, tokenBoundaryRes } = prepared;
  const nameLower = target.name.trim().toLowerCase();
  const skuLower = target.sku.trim().toLowerCase();
  const haystackLower = target.haystack.toLowerCase();

  const matchesAllTokens =
    haystackLower.includes(q) || tokens.every((tok) => haystackLower.includes(tok));
  if (!matchesAllTokens) return null;

  // Prioritize exact, prefix, standalone word/token matches (e.g. "(102)" for "102"),
  // and multi-keyword hits where all tokens match distinct words (e.g. "pigeon 102")
  if (skuLower === q || nameLower === q) {
    return 100;
  }
  if (skuLower.startsWith(q) || nameLower.startsWith(q)) {
    return 85;
  }
  if (wordBoundaryRe.test(nameLower) || wordBoundaryRe.test(skuLower)) {
    return 75;
  }
  if (tokens.length > 1) {
    const allWordBoundaries = tokenBoundaryRes.every((re) => re.test(haystackLower));
    const startsWithFirstToken = nameLower.startsWith(tokens[0]);
    return (allWordBoundaries ? 70 : 50) + (startsWithFirstToken ? 10 : 0);
  }
  if (nameLower.includes(q) || skuLower.includes(q)) {
    return 60;
  }
  return 40;
}

/**
 * Filters and ranks products completely case-insensitively.
 * Supports substring queries (e.g. "102" matching "(102)", "pigeon" matching "PIGEON")
 * as well as multi-word token matching (e.g. "pigeon 102").
 */
export function filterProductsCaseInsensitive(
  products: CatalogSearchProduct[],
  query: string,
  limit = 300
): CatalogSearchProduct[] {
  const prepared = prepareProductSearch(query);
  if (!prepared) return products.slice(0, limit);

  const scored: Array<{ item: CatalogSearchProduct; score: number; name: string }> = [];

  for (const item of products) {
    const name = String(item.baseProductName || item.productName || item.name || '').trim();
    const sku = String(
      item.defaultSku || item.productCode || item.skuCode || item.sku || item.supplierSkuCode || ''
    ).trim();
    const score = scorePreparedProductMatch(prepared, {
      name,
      sku,
      haystack: getSearchHaystack(item),
    });
    if (score === null) continue;

    scored.push({ item, score, name });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });

  return scored.slice(0, limit).map((s) => s.item);
}

export function getFreshCachedCatalog(): CatalogSearchProduct[] | null {
  if (catalogCache !== null && Date.now() - catalogLoadedAt < CACHE_TTL_MS) {
    return catalogCache;
  }
  return null;
}

/**
 * Case-insensitive product search combining cached catalog matching and live backend
 * queries across /prod/products (name, sku, case variants) and /prod/products/search.
 */
export async function searchCatalogProductsFlexible(
  query: string,
  options?: { minLength?: number; limit?: number }
): Promise<CatalogSearchProduct[]> {
  const minLength = options?.minLength ?? 3;
  const limit = options?.limit ?? 150;
  const queryStr = query.trim();

  if (queryStr.length < minLength) return [];

  // 1. Instant case-insensitive search from fresh in-memory catalog cache
  const freshCache = getFreshCachedCatalog();
  if (freshCache && freshCache.length > 0) {
    const cachedMatches = filterProductsCaseInsensitive(freshCache, queryStr, limit);
    if (cachedMatches.length > 0) {
      return cachedMatches;
    }
  }

  const fetchEndpoint = async (url: string): Promise<CatalogSearchProduct[]> => {
    const res = await axiosInstance.get<string>(url, {
      headers: { Accept: 'application/x-ndjson, application/json, */*' },
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    return parseProductsNdjson<CatalogSearchProduct>(res.data);
  };

  // 2. Live API queries across name, sku, /search, and upper/lower case variants
  const endpoints = new Set<string>([
    `/prod/products?name=${encodeURIComponent(queryStr)}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`,
    `/prod/products?sku=${encodeURIComponent(queryStr)}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`,
    `/prod/products/search?q=${encodeURIComponent(queryStr)}&page=0&size=200&_t=${Date.now()}`,
  ]);

  const upper = queryStr.toUpperCase();
  const lower = queryStr.toLowerCase();
  if (upper !== queryStr) {
    endpoints.add(
      `/prod/products?name=${encodeURIComponent(upper)}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`
    );
    endpoints.add(
      `/prod/products?sku=${encodeURIComponent(upper)}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`
    );
  }
  if (lower !== queryStr) {
    endpoints.add(
      `/prod/products?name=${encodeURIComponent(lower)}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`
    );
  }

  // For multi-keyword queries (e.g. "pigeon 102"), also query by the first keyword/brand
  // so live results include candidates even before full catalog preload completes
  const searchTokens = queryStr.split(/\s+/).filter((t) => t.length >= 3);
  if (searchTokens.length > 1) {
    const primaryTok = searchTokens[0];
    endpoints.add(
      `/prod/products?name=${encodeURIComponent(primaryTok)}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`
    );
    if (primaryTok.toUpperCase() !== primaryTok) {
      endpoints.add(
        `/prod/products?name=${encodeURIComponent(primaryTok.toUpperCase())}&sortOrder=desc&page=0&size=500&_t=${Date.now()}`
      );
    }
  }

  const catalogPromise = freshCache ? Promise.resolve(freshCache) : ensureProductCatalogLoaded();
  const liveSettled = await Promise.allSettled(
    Array.from(endpoints).map((url) => fetchEndpoint(url))
  );

  const livePool = new Map<number, CatalogSearchProduct>();
  const freshLiveItems: CatalogSearchProduct[] = [];
  for (const res of liveSettled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      for (const p of res.value) {
        const id = getProductId(p);
        if (id !== null && !livePool.has(id)) {
          livePool.set(id, p);
          freshLiveItems.push(p);
        }
      }
    }
  }

  if (freshLiveItems.length > 0) {
    mergeCatalogEntries(freshLiveItems);
  }

  const liveMatches = filterProductsCaseInsensitive(
    Array.from(livePool.values()),
    queryStr,
    limit
  );
  if (liveMatches.length > 0 && freshCache) {
    return liveMatches;
  }

  // 3. Merge with full catalog (covers cases where backend skips substrings like "102" in "(102)" or casing)
  const catalogProducts = await catalogPromise;
  const fullPool = new Map<number, CatalogSearchProduct>();
  for (const p of catalogProducts) {
    const id = getProductId(p);
    if (id !== null) fullPool.set(id, p);
  }
  for (const [id, p] of livePool.entries()) {
    fullPool.set(id, p);
  }

  return filterProductsCaseInsensitive(Array.from(fullPool.values()), queryStr, limit);
}
