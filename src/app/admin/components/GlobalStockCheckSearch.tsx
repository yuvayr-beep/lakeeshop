'use client';

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Search,
  Loader2,
  X,
  Package,
  AlertCircle,
  ExternalLink,
  Info,
  Layers,
  Warehouse,
  RefreshCw,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  ensureProductCatalogLoaded,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';
import { formatInvoicePrice } from '@/services/statusCheckReport.service';

interface ProductCatalogItem {
  id: number;
  baseProductName: string;
  productCode?: string;
  defaultSku?: string;
  sku?: string;
}

interface ProductDetails {
  id: number;
  baseProductName: string;
  defaultSku: string;
  brandName?: string;
  productTypeName?: string;
  modelName?: string;
  modelNumber?: string;
  categoryPath?: string;
  hsnCode?: string;
  taxPercentage?: number;
  costPrice?: number | null;
  mrp?: number | null;
}

interface HierarchicalStockItem {
  productId: number;
  productCode?: string;
  productName?: string;
  relationRole?: string;
  availableQty: number;
}

interface HierarchicalStockBreakdownDto {
  productId: number;
  productCode?: string;
  productName?: string;
  relationRole?: string;
  individualQty: number;
  totalQty: number;
  breakdown?: HierarchicalStockItem[];
}

const parseNdjson = <T = any,>(raw: unknown): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'object') {
    const obj = raw as Record<string, any>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.content)) return obj.content as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    return [obj as T];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return parseNdjson<T>(parsed);
    } catch {
      return trimmed
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter((item): item is T => item !== null);
    }
  }
  return [];
};

const parseStockData = (
  parsedJson: any,
  targetProductId: number
): HierarchicalStockBreakdownDto | null => {
  if (parsedJson === undefined || parsedJson === null) return null;

  let raw = parsedJson;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      const lines = parseNdjson(trimmed);
      if (lines.length > 0) {
        raw = lines[0];
      } else {
        const num = Number(trimmed);
        if (!Number.isNaN(num)) {
          return {
            productId: targetProductId,
            individualQty: num,
            totalQty: num,
          };
        }
        return null;
      }
    }
  }

  const rawObj =
    raw && typeof raw === 'object' && 'data' in raw && raw.data !== undefined && raw.data !== null
      ? raw.data
      : raw;

  if (typeof rawObj === 'number' && !Number.isNaN(rawObj)) {
    return {
      productId: targetProductId,
      individualQty: rawObj,
      totalQty: rawObj,
    };
  }

  if (typeof rawObj === 'string' && rawObj.trim() !== '' && !Number.isNaN(Number(rawObj))) {
    const num = Number(rawObj);
    return {
      productId: targetProductId,
      individualQty: num,
      totalQty: num,
    };
  }

  if (Array.isArray(rawObj)) {
    const totalQty = rawObj.reduce((sum, item) => sum + (Number(item?.availableQty) || 0), 0);
    const matching =
      rawObj.find((it) => Number(it?.productId) === Number(targetProductId)) || rawObj[0];
    return {
      productId: Number(matching?.productId || targetProductId),
      productCode: matching?.productCode,
      productName: matching?.productName,
      relationRole: matching?.relationRole || 'INDEPENDENT',
      individualQty: Number(matching?.availableQty) || totalQty,
      totalQty,
      breakdown: rawObj,
    };
  }

  if (rawObj && typeof rawObj === 'object') {
    const breakdownList = Array.isArray(rawObj.breakdown) ? rawObj.breakdown : [];
    const toNum = (v: unknown): number | null => {
      if (v === undefined || v === null || v === '') return null;
      const n = Number(v);
      return Number.isNaN(n) ? null : n;
    };

    const indCandidate =
      toNum(rawObj.individualQty) ??
      toNum(rawObj.availableQty) ??
      toNum(rawObj.availableStock) ??
      toNum(rawObj.quantity) ??
      toNum(rawObj.qty);

    const totalCandidate =
      toNum(rawObj.totalQty) ??
      toNum(rawObj.totalHierarchicalAvailableQty) ??
      toNum(rawObj.totalAvailableQty) ??
      toNum(rawObj.totalStock) ??
      indCandidate;

    if (indCandidate !== null || totalCandidate !== null || breakdownList.length > 0) {
      const breakdownTotal = breakdownList.reduce(
        (sum: number, item: any) => sum + (Number(item?.availableQty) || 0),
        0
      );
      const matchingItem =
        breakdownList.find((it: any) => Number(it?.productId) === Number(targetProductId)) ||
        breakdownList[0];
      const individualQty =
        indCandidate ?? (matchingItem ? Number(matchingItem.availableQty) || 0 : breakdownTotal);
      const totalQty =
        totalCandidate ?? (breakdownList.length > 0 ? breakdownTotal : individualQty);

      return {
        productId: Number(rawObj.productId || targetProductId),
        productCode: rawObj.productCode,
        productName: rawObj.productName,
        relationRole: rawObj.relationRole || matchingItem?.relationRole || 'INDEPENDENT',
        individualQty,
        totalQty,
        breakdown: breakdownList,
      };
    }
  }

  return null;
};

export default function GlobalStockCheckSearch() {
  const [searchInput, setSearchInput] = useState<string>('');
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  const [searchingProducts, setSearchingProducts] = useState<boolean>(false);
  const [matchingProducts, setMatchingProducts] = useState<ProductCatalogItem[]>([]);
  const [suggestions, setSuggestions] = useState<ProductCatalogItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState<boolean>(false);

  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [loadingStock, setLoadingStock] = useState<boolean>(false);
  const [productDetails, setProductDetails] = useState<ProductDetails | null>(null);
  const [stockInfo, setStockInfo] = useState<HierarchicalStockBreakdownDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string>('');

  const fullCheckStockHref = useMemo(() => {
    const params = new URLSearchParams();
    const q = (lastSearchedQuery || searchInput).trim();
    if (q) params.set('q', q);
    if (productDetails?.id) params.set('productId', String(productDetails.id));
    const qs = params.toString();
    return qs ? `/admin/stock/check?${qs}` : '/admin/stock/check';
  }, [lastSearchedQuery, searchInput, productDetails?.id]);

  const modalInputRef = useRef<HTMLInputElement>(null);
  const skipNextSuggestRef = useRef<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  useEffect(() => {
    if (!modalOpen) return;
    ensureProductCatalogLoaded().catch(() => {});
  }, [modalOpen]);

  const searchCatalogProducts = useCallback(
    async (queryStr: string): Promise<ProductCatalogItem[]> => {
      const results = await searchCatalogProductsFlexible(queryStr, {
        minLength: 3,
        limit: 30,
      });
      return results as ProductCatalogItem[];
    },
    []
  );

  // Debounced live autocomplete inside modal
  useEffect(() => {
    if (!modalOpen) return;
    if (skipNextSuggestRef.current) {
      skipNextSuggestRef.current = false;
      return;
    }

    const q = searchInput.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const results = await searchCatalogProducts(q);
        if (!cancelled) {
          setSuggestions(results.slice(0, 15));
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchInput, modalOpen, searchCatalogProducts]);

  const fetchStockAvailability = useCallback(async (productId: number) => {
    setLoadingStock(true);
    try {
      const res = await axiosInstance.get(`/stock/summary/${productId}/breakdown`);
      const payload = res?.data?.data || res?.data;
      const breakdownList: HierarchicalStockItem[] = Array.isArray(payload?.breakdown)
        ? payload.breakdown
        : Array.isArray(payload)
          ? payload
          : [];

      let totalQty = 0;
      let individualQty = 0;
      let relationRole = payload?.relationRole || 'INDEPENDENT';

      if (breakdownList.length > 0) {
        totalQty = breakdownList.reduce((sum, item) => sum + (Number(item.availableQty) || 0), 0);
        const matchingItem =
          breakdownList.find((it) => Number(it.productId) === Number(productId)) ||
          breakdownList[0];
        individualQty = Number(matchingItem?.availableQty) || totalQty;
        relationRole = matchingItem?.relationRole || relationRole;
      } else if (typeof payload?.totalQty === 'number') {
        totalQty = payload.totalQty;
        individualQty =
          typeof payload?.individualQty === 'number' ? payload.individualQty : totalQty;
        relationRole = payload?.relationRole || relationRole;
      } else if (typeof payload?.availableQty === 'number') {
        totalQty = payload.availableQty;
        individualQty = totalQty;
      }

      if (totalQty === 0 && breakdownList.length === 0) {
        try {
          const availRes = await axiosInstance.get(`/stock/availability/${productId}`);
          const parsed = parseStockData(availRes.data, productId);
          if (parsed && parsed.totalQty > 0) {
            totalQty = parsed.totalQty;
            individualQty = parsed.individualQty;
            relationRole = parsed.relationRole || relationRole;
            if (parsed.breakdown && parsed.breakdown.length > 0) {
              breakdownList.push(...parsed.breakdown);
            }
          }
        } catch {
          // ignore fallback error
        }
      }

      setStockInfo({
        productId,
        totalQty,
        individualQty,
        relationRole,
        breakdown: breakdownList,
      });
    } catch {
      try {
        const availRes = await axiosInstance.get(`/stock/availability/${productId}`);
        const parsed = parseStockData(availRes.data, productId);
        if (parsed) {
          setStockInfo(parsed);
          return;
        }
      } catch {
        // ignore fallback error
      }

      setStockInfo({
        productId,
        individualQty: 0,
        totalQty: 0,
        relationRole: 'INDEPENDENT',
        breakdown: [],
      });
    } finally {
      setLoadingStock(false);
    }
  }, []);

  const fetchProductDetailsAndStock = useCallback(
    async (productId: number) => {
      setLoadingDetails(true);
      setErrorMsg('');
      setProductDetails(null);
      setStockInfo(null);

      try {
        const [prodRes] = await Promise.all([
          axiosInstance.get(`/prod/products/${productId}`),
          fetchStockAvailability(productId),
        ]);

        let resolvedDetails: ProductDetails | null = null;
        if (prodRes?.data?.success && prodRes?.data?.data) {
          resolvedDetails = prodRes.data.data;
        } else if (prodRes?.data && prodRes.data.id) {
          resolvedDetails = prodRes.data;
        }

        if (!resolvedDetails) {
          setErrorMsg('Product details not found.');
          toast.error('Product details not found.');
        } else {
          setProductDetails(resolvedDetails);
        }
      } catch (err: any) {
        const msg =
          err?.response?.data?.message || err?.message || 'Failed to fetch product details.';
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoadingDetails(false);
      }
    },
    [fetchStockAvailability]
  );

  const handleSelectProduct = useCallback(
    (item: ProductCatalogItem) => {
      skipNextSuggestRef.current = true;
      setShowSuggestions(false);
      setSuggestions([]);
      setSearchInput(item.defaultSku || item.sku || item.baseProductName || '');
      fetchProductDetailsAndStock(item.id);
    },
    [fetchProductDetailsAndStock]
  );

  const handleSearch = useCallback(
    async (queryParam?: string) => {
      const query = (queryParam !== undefined ? queryParam : searchInput).trim();
      if (!query) {
        toast.error('Please enter a SKU code or product name.');
        return;
      }

      setModalOpen(true);
      setShowSuggestions(false);
      setLastSearchedQuery(query);
      setSearchingProducts(true);
      setErrorMsg('');
      setProductDetails(null);
      setStockInfo(null);
      setMatchingProducts([]);

      try {
        const results = await searchCatalogProducts(query);
        if (results.length === 0) {
          setErrorMsg(`No product found matching "${query}".`);
          toast.error('No matching product found.');
          return;
        }

        const lowerQ = query.toLowerCase();
        const exactSkuMatch = results.find(
          (p) =>
            p.defaultSku?.toLowerCase() === lowerQ ||
            p.sku?.toLowerCase() === lowerQ ||
            p.productCode?.toLowerCase() === lowerQ
        );

        if (exactSkuMatch) {
          setMatchingProducts(results.length > 1 ? results : []);
          await fetchProductDetailsAndStock(exactSkuMatch.id);
          return;
        }

        if (results.length === 1) {
          await fetchProductDetailsAndStock(results[0].id);
          return;
        }

        const exactNameMatch = results.find((p) => p.baseProductName?.toLowerCase() === lowerQ);
        setMatchingProducts(results);
        if (exactNameMatch) {
          await fetchProductDetailsAndStock(exactNameMatch.id);
        }
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to search products.';
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setSearchingProducts(false);
      }
    },
    [searchInput, searchCatalogProducts, fetchProductDetailsAndStock]
  );

  const isInStock = Boolean(stockInfo && stockInfo.totalQty > 0);

  return (
    <>
      {/* Desktop Topbar Inline Check Stock Search Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
        className="hidden md:flex items-center gap-1 2xl:gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl pl-2 pr-1 py-0.5 2xl:pl-2.5 2xl:pr-1 2xl:py-1 focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500 transition-all"
      >
        <Package size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Check Stock (SKU / Name)"
          aria-label="Check Available Stock"
          className="w-24 lg:w-28 xl:w-32 2xl:w-44 bg-transparent text-[11px] 2xl:text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
        />
        {searchInput && (
          <button
            type="button"
            onClick={() => setSearchInput('')}
            className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
            title="Clear"
          >
            <X size={13} />
          </button>
        )}
        <button
          type="submit"
          disabled={searchingProducts || loadingDetails}
          className="px-2 py-0.5 2xl:px-2.5 2xl:py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] 2xl:text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
          title="Check Available Stock"
        >
          {searchingProducts || loadingDetails ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <span>Stock</span>
          )}
        </button>
      </form>

      {/* Mobile Check Stock Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setModalOpen(true);
          setTimeout(() => modalInputRef.current?.focus(), 40);
        }}
        className="flex md:hidden items-center justify-center w-9 h-9 rounded-xl text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 transition-all cursor-pointer"
        title="Check Available Stock"
        aria-label="Check Available Stock"
      >
        <Package size={16} />
      </button>

      {/* Portal Popup Modal */}
      {mounted &&
        modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-5 md:p-8 bg-slate-900/65 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setModalOpen(false);
              }
            }}
          >
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
              {/* Modal Header */}
              <div className="px-5 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Package size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        Check Available Stock
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Search by SKU code or product name
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={fullCheckStockHref}
                      onClick={() => setModalOpen(false)}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
                    >
                      <ExternalLink size={13} />
                      <span>Full Check Stock</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      aria-label="Close Check Stock Popup"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Search Form inside Popup */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSearch();
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="relative flex-1">
                    <Search
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      size={16}
                    />
                    <input
                      ref={modalInputRef}
                      type="text"
                      value={searchInput}
                      onFocus={() => setShowSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                      onChange={(e) => {
                        setSearchInput(e.target.value);
                        setShowSuggestions(true);
                      }}
                      placeholder="Enter SKU code or product name..."
                      autoFocus
                      className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 pl-10 pr-9 py-2 text-xs font-semibold focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all"
                    />
                    {loadingSuggestions ? (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                        <Loader2 size={14} className="animate-spin" />
                      </span>
                    ) : searchInput ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          setSuggestions([]);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    ) : null}

                    {/* Autocomplete dropdown */}
                    {showSuggestions && suggestions.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-56 overflow-y-auto scrollbar-thin">
                        {suggestions.map((p) => (
                          <button
                            key={`stock-suggest-${p.id}`}
                            type="button"
                            onMouseDown={() => handleSelectProduct(p)}
                            className="w-full text-left px-3.5 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 last:border-b-0 cursor-pointer"
                          >
                            <div className="font-semibold truncate">{p.baseProductName}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2 font-mono">
                              <span>
                                SKU: {p.defaultSku || p.sku || p.productCode || `#${p.id}`}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={searchingProducts || loadingDetails}
                    className="h-9 px-5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-2xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {searchingProducts || loadingDetails ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Search size={14} />
                    )}
                    <span>Check Stock</span>
                  </button>
                </form>
              </div>

              {/* Scrollable Body */}
              <div className="p-5 overflow-y-auto flex-1 space-y-4 scrollbar-thin">
                {(searchingProducts || loadingDetails) && (
                  <div className="py-14 flex flex-col items-center justify-center gap-3 text-slate-500">
                    <Loader2 size={28} className="animate-spin text-emerald-600" />
                    <p className="text-xs font-semibold">
                      Checking product details &amp; available stock
                      {lastSearchedQuery ? (
                        <>
                          {' '}
                          for{' '}
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            {lastSearchedQuery}
                          </span>
                        </>
                      ) : null}
                      ...
                    </p>
                  </div>
                )}

                {!searchingProducts && !loadingDetails && errorMsg && (
                  <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Matching Products Picker when multiple matches are returned */}
                {!searchingProducts && !loadingDetails && matchingProducts.length > 1 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Matching Products ({matchingProducts.length})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Click a product to view stock
                      </span>
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
                      {matchingProducts.map((item) => {
                        const isSelected = productDetails?.id === item.id;
                        return (
                          <button
                            key={`match-prod-${item.id}`}
                            type="button"
                            onClick={() => handleSelectProduct(item)}
                            className={`w-full text-left px-4 py-2.5 text-xs flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/30'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                {item.baseProductName}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                SKU: {item.defaultSku || item.sku || item.productCode || 'N/A'}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isSelected ? 'Selected' : 'View Stock'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!searchingProducts &&
                  !loadingDetails &&
                  !errorMsg &&
                  !productDetails &&
                  matchingProducts.length === 0 && (
                    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2.5">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <Package size={24} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                        Search Product Stock Availability
                      </h4>
                      <p className="text-xs text-slate-400 max-w-md mx-auto">
                        Enter a SKU code or product name above to check available stock and product
                        details.
                      </p>
                    </div>
                  )}

                {/* Product Details Card (Only Card Displayed) */}
                {!searchingProducts && !loadingDetails && productDetails && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                    <div className="bg-slate-50 dark:bg-slate-950/60 px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Info size={14} className="text-emerald-600 dark:text-emerald-400" />
                        <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          Product Details
                        </h6>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-400">
                          ID: #{productDetails.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => fetchStockAvailability(productDetails.id)}
                          disabled={loadingStock}
                          className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer disabled:opacity-50"
                          title="Refresh Available Stock"
                        >
                          <RefreshCw size={12} className={loadingStock ? 'animate-spin' : ''} />
                        </button>
                      </div>
                    </div>

                    <div className="p-5 space-y-4">
                      {/* Available Stock Stat Card (Larger & Green if > 0, Red if 0) */}
                      <div
                        className={`p-5 rounded-2xl border-2 flex items-center justify-between transition-all ${
                          loadingStock
                            ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                            : isInStock
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700/70'
                              : 'bg-red-50/90 dark:bg-red-950/30 border-red-300 dark:border-red-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <div
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                              loadingStock
                                ? 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                                : isInStock
                                  ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-red-100 dark:bg-red-900/60 text-red-600 dark:text-red-400'
                            }`}
                          >
                            <Package size={28} />
                          </div>
                          <div>
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                              Available Stock
                            </span>
                            <div className="flex flex-wrap items-center gap-2.5 mt-1">
                              {loadingStock ? (
                                <span className="flex items-center gap-1.5 text-sm text-slate-500 font-semibold animate-pulse">
                                  <Loader2 size={15} className="animate-spin text-emerald-600" />
                                  Checking stock availability...
                                </span>
                              ) : stockInfo ? (
                                <>
                                  <span
                                    className={`text-2xl sm:text-3xl font-black tabular-nums tracking-tight leading-none ${
                                      isInStock
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-red-600 dark:text-red-400'
                                    }`}
                                  >
                                    {stockInfo.totalQty}{' '}
                                    {stockInfo.totalQty === 1 ? 'unit' : 'units'}
                                  </span>
                                  {isInStock ? (
                                    <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                      In Stock
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300 border border-red-300 dark:border-red-700">
                                      Out of Stock
                                    </span>
                                  )}
                                  {stockInfo.relationRole && (
                                    <span className="px-2 py-0.5 text-[10px] font-black rounded uppercase tracking-wider bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                      {stockInfo.relationRole}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-sm text-slate-400 font-semibold">
                                  Not Available
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Stock Information / Breakdown */}
                      {stockInfo && stockInfo.breakdown && stockInfo.breakdown.length > 0 && (
                        <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                          <div className="px-3.5 py-2.5 bg-slate-100/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                              <Warehouse
                                size={13}
                                className="text-emerald-600 dark:text-emerald-400"
                              />
                              Stock Information
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                isInStock
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 border-red-300 dark:border-red-800'
                              }`}
                            >
                              Total Avail: {stockInfo.totalQty}
                            </span>
                          </div>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                            {stockInfo.breakdown.map((item, idx) => (
                              <div
                                key={`breakdown-${item.productId || idx}`}
                                className="px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-100/50 dark:hover:bg-slate-900/30"
                              >
                                <div className="truncate max-w-[260px]">
                                  <span
                                    className="font-semibold text-slate-800 dark:text-slate-200 block truncate"
                                    title={item.productName || productDetails.baseProductName}
                                  >
                                    {item.productName || productDetails.baseProductName}
                                  </span>
                                  <span className="text-[9px] text-slate-400 font-mono block mt-0.5">
                                    {item.productCode || productDetails.defaultSku}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2.5 shrink-0">
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                    {item.relationRole || 'INDEPENDENT'}
                                  </span>
                                  <span
                                    className={`font-bold tabular-nums px-2 py-0.5 bg-white dark:bg-slate-800 border rounded-lg text-xs ${
                                      Number(item.availableQty) > 0
                                        ? 'text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                                        : 'text-red-600 dark:text-red-400 border-red-200 dark:border-red-800'
                                    }`}
                                  >
                                    {item.availableQty}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                          Product Name
                        </span>
                        <span className="text-sm font-bold text-slate-800 dark:text-white mt-0.5 block">
                          {productDetails.baseProductName}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Product Code / SKU
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono block mt-0.5">
                            {productDetails.defaultSku || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Brand
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                            {productDetails.brandName || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Model Name
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                            {productDetails.modelName || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Model Number
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                            {productDetails.modelNumber || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Product Type
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                            {productDetails.productTypeName || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Cost Price
                          </span>
                          <span className="text-xs font-mono font-extrabold text-blue-600 dark:text-blue-400 block mt-0.5">
                            {formatInvoicePrice(productDetails.costPrice)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            MRP
                          </span>
                          <span className="text-xs font-mono font-extrabold text-slate-700 dark:text-slate-200 block mt-0.5">
                            {formatInvoicePrice(productDetails.mrp)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Tax Rate / HSN
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                            {productDetails.taxPercentage !== undefined &&
                            productDetails.taxPercentage !== null
                              ? `${productDetails.taxPercentage}%`
                              : 'N/A'}
                            {productDetails.hsnCode ? ` (HSN: ${productDetails.hsnCode})` : ''}
                          </span>
                        </div>
                      </div>

                      {productDetails.categoryPath && (
                        <div>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                            Category Hierarchy
                          </span>
                          <div className="flex items-center gap-1.5 mt-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
                            <Layers
                              size={13}
                              className="text-emerald-600 dark:text-emerald-400 shrink-0"
                            />
                            <span>{productDetails.categoryPath}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
