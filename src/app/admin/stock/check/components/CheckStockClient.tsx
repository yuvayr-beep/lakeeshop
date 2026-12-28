'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  Barcode,
  Loader2,
  CheckCircle2,
  RotateCcw,
  Info,
  Layers,
  Package,
  QrCode,
  Warehouse,
  Clock,
  Users,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  ensureProductCatalogLoaded,
  filterProductsCaseInsensitive,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';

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
  brandName: string;
  productTypeName: string;
  modelName: string;
  modelNumber: string;
  categoryPath: string;
  mrp?: number;
  costPrice?: number;
  hsnCode?: string;
  taxPercentage?: number;
  preferredShipmentMode?: string;
}

interface InventoryUnit {
  inventoryUnitId: number;
  productId: number;
  productCode: string;
  productName: string;
  locationId: number;
  locationCode: string;
  barcode: string;
  inventoryStatus: number;
  serialNumber: string | null;
  receivedDate: string;
  grnId: number | null;
  grnNumber: string | null;
  supplierInvoiceNumber: string | null;
  supplierName: string | null;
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

interface PreorderItem {
  id?: number;
  clientName?: string;
  clientOrderNo?: string;
  orderRefNo?: string;
  orderedQty?: number;
  awbNumber?: string | null;
  courierId?: number | string | null;
  courierName?: string | null;
}

interface ClientShareItem {
  clientShareId?: number;
  clientId: number;
  clientSkuCode?: string;
  transferPrice?: number | null;
  validFrom?: string | null;
  shareStatus?: string;
  status?: boolean;
}

interface SupplierShareItem {
  id?: number;
  supplierId: number;
  supplierSkuCode?: string;
  supplierPrice?: number | null;
  shareStatus?: string;
  status?: boolean;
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

export default function CheckStockClient() {
  // Modes: 'catalog' (search from catalog dropdown) vs 'barcode' (scan barcode)
  const [mode, setMode] = useState<'catalog' | 'barcode'>('catalog');

  // Shared catalogs & master lookups
  const [productsList, setProductsList] = useState<ProductCatalogItem[]>([]);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(true);
  const [clientMap, setClientMap] = useState<Record<number, string>>({});
  const [supplierMap, setSupplierMap] = useState<Record<number, string>>({});

  // Autocomplete Dropdown State (for Catalog Mode)
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<ProductCatalogItem | null>(null);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState<boolean>(false);

  // Barcode Mode State
  const [barcodeSearch, setBarcodeSearch] = useState<string>('');
  const [scannedUnit, setScannedUnit] = useState<InventoryUnit | null>(null);

  // Fetched Product Details & Stock Information (same model as /admin/stock/adjust)
  const [productDetails, setProductDetails] = useState<ProductDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [stockInfo, setStockInfo] = useState<HierarchicalStockBreakdownDto | null>(null);
  const [loadingStock, setLoadingStock] = useState<boolean>(false);

  // Client Shared & Verified Suppliers (from /admin/products/list -> ProductViewScreen)
  const [clientShares, setClientShares] = useState<ClientShareItem[]>([]);
  const [clientSharesLoading, setClientSharesLoading] = useState<boolean>(false);
  const [supplierShares, setSupplierShares] = useState<SupplierShareItem[]>([]);
  const [supplierSharesLoading, setSupplierSharesLoading] = useState<boolean>(false);

  // PreOrder Details (from /admin/stock/receive)
  const [preorders, setPreorders] = useState<PreorderItem[]>([]);
  const [loadingPreorders, setLoadingPreorders] = useState<boolean>(false);

  // Initial master data: products, clients map, suppliers map
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setLoadingInitial(true);
        const [prodRes, clientRes, supplierRes] = await Promise.allSettled([
          axiosInstance.get('/prod/products', {
            headers: { Accept: 'application/x-ndjson' },
          }),
          axiosInstance.get('/client', {
            headers: { Accept: 'application/x-ndjson' },
          }),
          axiosInstance.get('/vendor/suppliers', {
            headers: { Accept: 'application/x-ndjson' },
          }),
        ]);

        if (prodRes.status === 'fulfilled') {
          setProductsList(parseNdjson<ProductCatalogItem>(prodRes.value.data));
        } else {
          toast.error('Failed to load initial products list.');
        }

        if (clientRes.status === 'fulfilled') {
          const parsedClients = parseNdjson<any>(clientRes.value.data);
          const cMap: Record<number, string> = {};
          parsedClients.forEach((c) => {
            if (c && c.id) {
              cMap[c.id] = c.clientName || c.legalName || c.clientCode || `Client #${c.id}`;
            }
          });
          setClientMap(cMap);
        }

        if (supplierRes.status === 'fulfilled') {
          const parsedSuppliers = parseNdjson<any>(supplierRes.value.data);
          const sMap: Record<number, string> = {};
          parsedSuppliers.forEach((s) => {
            if (s && s.id) {
              sMap[s.id] = s.name || s.legalName || s.supplierCode || `Supplier #${s.id}`;
            }
          });
          setSupplierMap(sMap);
        }
      } catch (err) {
        console.error('Failed to load initial setup data:', err);
        toast.error('Failed to load initial setup data.');
      } finally {
        setLoadingInitial(false);
      }
    };
    fetchInitialData();
    ensureProductCatalogLoaded().catch(() => {});
  }, []);

  // Debounced search for catalog products (min 3 chars, case-insensitive, multi-keyword)
  useEffect(() => {
    const queryStr = catalogSearch.trim();
    if (!queryStr || queryStr.length < 3) return;
    if (selectedCatalogItem && selectedCatalogItem.baseProductName === catalogSearch) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingCatalog(true);
      try {
        const results = await searchCatalogProductsFlexible(queryStr, {
          minLength: 3,
          limit: 50,
        });

        if (!cancelled && results && results.length > 0) {
          setProductsList((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const newItems = results.filter((p) => p && p.id && !existingIds.has(p.id));
            return [...prev, ...(newItems as ProductCatalogItem[])];
          });
        }
      } catch (err) {
        console.warn('Catalog dynamic search error:', err);
      } finally {
        if (!cancelled) setIsSearchingCatalog(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [catalogSearch, selectedCatalogItem]);

  // Filter list for dropdown search
  const filteredProducts = useMemo(() => {
    const query = catalogSearch.trim();
    if (query.length < 3) return [];
    return filterProductsCaseInsensitive(productsList, query, 30) as ProductCatalogItem[];
  }, [productsList, catalogSearch]);

  // Fetch Stock Availability (/stock/summary/{id}/breakdown with fallback to /stock/availability/{id})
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
    } catch (err) {
      console.warn(
        `[CheckStock] Error fetching stock from /stock/summary/${productId}/breakdown:`,
        err
      );
      try {
        const availRes = await axiosInstance.get(`/stock/availability/${productId}`);
        const parsed = parseStockData(availRes.data, productId);
        if (parsed) {
          setStockInfo(parsed);
          return;
        }
      } catch (fallbackErr) {
        console.warn(`[CheckStock] Fallback error for product ${productId}:`, fallbackErr);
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

  // Fetch PreOrder Details (/order/executions/product/{productId}/preorders)
  const fetchPreorders = useCallback(async (productId: number) => {
    setLoadingPreorders(true);
    try {
      const preorderRes = await axiosInstance.get(
        `/order/executions/product/${productId}/preorders`,
        {
          headers: { Accept: 'application/x-ndjson, application/json' },
        }
      );
      setPreorders(parseNdjson<PreorderItem>(preorderRes.data));
    } catch (err) {
      console.warn('Failed to fetch preorders:', err);
      setPreorders([]);
    } finally {
      setLoadingPreorders(false);
    }
  }, []);

  // Fetch Client Shared & Verified Suppliers by SKU (from /admin/products/list -> ProductViewScreen)
  const fetchProductShares = useCallback(async (sku?: string | null) => {
    if (!sku || !sku.trim()) {
      setClientShares([]);
      setSupplierShares([]);
      return;
    }

    const encodedSku = encodeURIComponent(sku.trim());
    setClientSharesLoading(true);
    setSupplierSharesLoading(true);

    const [clientShareRes, supplierShareRes] = await Promise.allSettled([
      axiosInstance.get(`/prod/client-product-share?sku=${encodedSku}`, {
        headers: { Accept: 'application/x-ndjson, application/json' },
      }),
      axiosInstance.get(`/prod/supplier-product-share?sku=${encodedSku}`, {
        headers: { Accept: 'application/x-ndjson, application/json' },
      }),
    ]);

    if (clientShareRes.status === 'fulfilled') {
      setClientShares(parseNdjson<ClientShareItem>(clientShareRes.value.data));
    } else {
      console.warn('Error fetching client product share data:', clientShareRes.reason);
      setClientShares([]);
    }
    setClientSharesLoading(false);

    if (supplierShareRes.status === 'fulfilled') {
      setSupplierShares(parseNdjson<SupplierShareItem>(supplierShareRes.value.data));
    } else {
      console.warn('Error fetching supplier product share data:', supplierShareRes.reason);
      setSupplierShares([]);
    }
    setSupplierSharesLoading(false);
  }, []);

  // Fetch all details for selected product
  const fetchAllProductData = useCallback(
    async (productId: number, fallbackSku?: string) => {
      setLoadingDetails(true);
      try {
        const [prodRes] = await Promise.all([
          axiosInstance.get(`/prod/products/${productId}`),
          fetchStockAvailability(productId),
          fetchPreorders(productId),
        ]);

        let resolvedDetails: ProductDetails | null = null;
        if (prodRes?.data?.success && prodRes?.data?.data) {
          resolvedDetails = prodRes.data.data;
        } else if (prodRes?.data && prodRes.data.id) {
          resolvedDetails = prodRes.data;
        } else {
          toast.error('Product details not found.');
        }

        setProductDetails(resolvedDetails);
        const skuToQuery = resolvedDetails?.defaultSku || fallbackSku;
        await fetchProductShares(skuToQuery);
      } catch (err) {
        console.error('Error fetching product details:', err);
        toast.error('Error fetching product metadata.');
      } finally {
        setLoadingDetails(false);
      }
    },
    [fetchStockAvailability, fetchPreorders, fetchProductShares]
  );

  const handleSelectCatalogItem = useCallback(
    (item: ProductCatalogItem) => {
      setSelectedCatalogItem(item);
      setCatalogSearch(item.baseProductName);
      setIsFocused(false);
      fetchAllProductData(item.id, item.defaultSku || item.sku || item.productCode);
    },
    [fetchAllProductData]
  );

  // Auto-populate and fetch stock when redirected from topbar Check Stock popup (?q=...&productId=...)
  const searchParams = useSearchParams();
  const lastAutoStockParamRef = useRef<string>('');

  useEffect(() => {
    if (loadingInitial) return;
    const qParam = (searchParams.get('q') || '').trim();
    const productIdRaw = (searchParams.get('productId') || '').trim();
    const key = `${productIdRaw}::${qParam}`;
    if ((!qParam && !productIdRaw) || lastAutoStockParamRef.current === key) return;
    lastAutoStockParamRef.current = key;

    const pid = Number(productIdRaw);
    if (productIdRaw && !Number.isNaN(pid) && pid > 0) {
      setSelectedCatalogItem({
        id: pid,
        baseProductName: qParam || `Product #${pid}`,
        defaultSku: qParam,
      });
      if (qParam) setCatalogSearch(qParam);
      setIsFocused(false);
      fetchAllProductData(pid, qParam || undefined);
      return;
    }

    if (qParam.length >= 3) {
      setCatalogSearch(qParam);
      setSelectedCatalogItem(null);
      searchCatalogProductsFlexible(qParam, { minLength: 3, limit: 30 })
        .then((results) => {
          const items = results as ProductCatalogItem[];
          if (items.length > 0) {
            setProductsList((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const added = items.filter((p) => p && p.id && !existingIds.has(p.id));
              return added.length > 0 ? [...prev, ...added] : prev;
            });
            const lowerQ = qParam.toLowerCase();
            const exact =
              items.find(
                (p) =>
                  p.defaultSku?.toLowerCase() === lowerQ ||
                  p.sku?.toLowerCase() === lowerQ ||
                  p.productCode?.toLowerCase() === lowerQ ||
                  p.baseProductName?.toLowerCase() === lowerQ
              ) || (items.length === 1 ? items[0] : null);
            if (exact) {
              handleSelectCatalogItem(exact);
            } else {
              setIsFocused(true);
            }
          }
        })
        .catch(() => {});
    }
  }, [loadingInitial, searchParams, fetchAllProductData, handleSelectCatalogItem]);

  const handleSearchBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeSearch.trim()) return;

    setLoadingDetails(true);
    setScannedUnit(null);
    setProductDetails(null);
    setStockInfo(null);
    setPreorders([]);
    setClientShares([]);
    setSupplierShares([]);

    try {
      const { data } = await axiosInstance.get(`/stock/units?barcode=${barcodeSearch.trim()}`);
      const units = parseNdjson<InventoryUnit>(data);
      if (units.length > 0) {
        const unit = units[0];
        setScannedUnit(unit);
        await fetchAllProductData(unit.productId, unit.productCode);
        toast.success('Unit scanned and matched successfully!');
      } else {
        toast.error('No inventory unit found matching this barcode.');
      }
    } catch (err) {
      console.error('Barcode lookup error:', err);
      toast.error('Error searching barcode.');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleReset = () => {
    setCatalogSearch('');
    setSelectedCatalogItem(null);
    setBarcodeSearch('');
    setScannedUnit(null);
    setProductDetails(null);
    setStockInfo(null);
    setLoadingStock(false);
    setPreorders([]);
    setClientShares([]);
    setSupplierShares([]);
  };

  const totalPreorderQty = useMemo(() => {
    return preorders.reduce((sum, po) => sum + (Number(po.orderedQty) || 0), 0);
  }, [preorders]);

  if (loadingInitial) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="animate-spin text-[var(--primary)]" size={32} />
        <span className="text-sm text-slate-500 font-bold">Loading Check Stock workbench...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full pb-12">
      {/* Mode Switcher + Refresh Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl flex gap-1 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setMode('catalog');
              handleReset();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
              mode === 'catalog'
                ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-md scale-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-800'
            }`}
          >
            <Package size={15} />
            Search Catalog Product
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('barcode');
              handleReset();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
              mode === 'barcode'
                ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-md scale-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-800'
            }`}
          >
            <Barcode size={15} />
            Scan Barcode
          </button>
        </div>

        {productDetails && (
          <button
            type="button"
            onClick={() => fetchAllProductData(productDetails.id, productDetails.defaultSku)}
            disabled={loadingDetails || loadingStock}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loadingDetails || loadingStock ? 'animate-spin' : ''} />
            <span>Refresh Stock Data</span>
          </button>
        )}
      </div>

      {/* Top 2-Column Layout (Same model as /admin/stock/adjust + PreOrder Details from /admin/stock/receive) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Search Form, Product Details & Stock Information */}
        <div className="space-y-6">
          {mode === 'catalog' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between rounded-t-2xl">
                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Search size={14} className="text-[var(--primary)]" />
                  Product Search
                </h6>
                {(selectedCatalogItem || catalogSearch) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-[10px] text-slate-500 hover:text-[var(--primary)] font-bold flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <RotateCcw size={10} />
                    Reset
                  </button>
                )}
              </div>
              <div className="p-5">
                <div className="relative">
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                    Lookup Product *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={catalogSearch}
                      onFocus={() => setIsFocused(true)}
                      onBlur={() => setTimeout(() => setIsFocused(false), 200)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (filteredProducts.length > 0) {
                            handleSelectCatalogItem(filteredProducts[0]);
                          }
                        }
                      }}
                      onChange={(e) => {
                        setCatalogSearch(e.target.value);
                        setIsFocused(true);
                        if (selectedCatalogItem) {
                          setSelectedCatalogItem(null);
                          setProductDetails(null);
                          setStockInfo(null);
                          setPreorders([]);
                          setClientShares([]);
                          setSupplierShares([]);
                        }
                      }}
                      placeholder="Type product name, code or SKU..."
                      className="w-full h-10 pl-3 pr-8 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-semibold"
                    />
                    {isSearchingCatalog ? (
                      <span className="absolute right-3 top-3 text-slate-400 animate-spin">
                        <Loader2 size={15} />
                      </span>
                    ) : selectedCatalogItem ? (
                      <span className="absolute right-3 top-3 text-emerald-500">
                        <CheckCircle2 size={15} />
                      </span>
                    ) : null}
                  </div>
                  {isFocused && filteredProducts.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-60 overflow-y-auto scrollbar-thin">
                      {filteredProducts.map((p) => (
                        <button
                          key={`catalog-p-${p.id}`}
                          type="button"
                          onMouseDown={() => handleSelectCatalogItem(p)}
                          className="w-full text-left px-4 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 last:border-b-0 cursor-pointer"
                        >
                          <div className="font-semibold">{p.baseProductName}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>Code: {p.productCode || p.defaultSku}</span>
                            {(p.sku || p.defaultSku) && <span>SKU: {p.sku || p.defaultSku}</span>}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between rounded-t-2xl">
                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Barcode size={14} className="text-[var(--primary)]" />
                  Scan Barcode
                </h6>
                {(scannedUnit || barcodeSearch) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-[10px] text-slate-500 hover:text-[var(--primary)] font-bold flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <RotateCcw size={10} />
                    Reset
                  </button>
                )}
              </div>
              <form onSubmit={handleSearchBarcode} className="p-5">
                <div className="relative">
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                    Barcode Scan *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={barcodeSearch}
                      onChange={(e) => setBarcodeSearch(e.target.value)}
                      placeholder="Scan/input unique barcode ID..."
                      className="flex-1 h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-mono"
                    />
                    <button
                      type="submit"
                      className="px-4 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer"
                    >
                      Search
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* LOADING details */}
          {loadingDetails && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center gap-2">
              <Loader2 className="animate-spin text-[var(--primary)]" size={24} />
              <span className="text-xs text-slate-400 font-bold">
                Fetching product specifications & stock...
              </span>
            </div>
          )}

          {/* PRODUCT DETAILS & STOCK INFORMATION (Same model as /admin/stock/adjust) */}
          {productDetails && !loadingDetails && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Info size={14} className="text-[var(--primary)]" />
                  <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Product Details
                  </h6>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  ID: #{productDetails.id}
                </span>
              </div>
              <div className="p-5 space-y-4">
                {/* Available Stock Stat Card */}
                <div
                  className={`p-4 rounded-xl border flex items-center justify-between transition-all ${
                    loadingStock
                      ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                      : stockInfo && stockInfo.totalQty > 0
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-red-50/70 dark:bg-red-955/25 border-red-200 dark:border-red-900/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        loadingStock
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                          : stockInfo && stockInfo.totalQty > 0
                            ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400'
                            : 'bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400'
                      }`}
                    >
                      <Package size={22} />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Available Stock
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        {loadingStock ? (
                          <span className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold animate-pulse">
                            <Loader2 size={13} className="animate-spin text-[var(--primary)]" />
                            Checking stock availability...
                          </span>
                        ) : stockInfo ? (
                          <>
                            <span
                              className={`text-lg font-black tabular-nums tracking-tight ${
                                stockInfo.totalQty > 0
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {stockInfo.totalQty} {stockInfo.totalQty === 1 ? 'unit' : 'units'}
                            </span>
                            {stockInfo.totalQty === 0 ? (
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300 border border-red-200 dark:border-red-800">
                                Out of Stock
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                In Stock
                              </span>
                            )}
                            {stockInfo.relationRole && (
                              <span className="px-2 py-0.5 text-[9px] font-black rounded uppercase tracking-wider bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                {stockInfo.relationRole}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-slate-400 font-semibold">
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
                        <Warehouse size={13} className="text-[var(--primary)]" />
                        Stock Information
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                        Total Avail: {stockInfo.totalQty}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                      {stockInfo.breakdown.map((item, idx) => (
                        <div
                          key={`breakdown-${item.productId || idx}`}
                          className="px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-100/50 dark:hover:bg-slate-900/30"
                        >
                          <div className="truncate max-w-[220px]">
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
                            <span className="font-bold tabular-nums text-slate-800 dark:text-slate-100 px-2 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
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
                      {productDetails.defaultSku}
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
                    <div className="flex items-center gap-1 mt-1 text-xs font-bold text-[var(--primary)] bg-[var(--primary-light-bg)] p-2 rounded-xl border border-[var(--primary)]/30">
                      <Layers size={13} className="text-[var(--primary)]" />
                      <span>{productDetails.categoryPath}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* UNIT SPECIFICATION (For scanned barcode items) */}
          {mode === 'barcode' && scannedUnit && !loadingDetails && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <QrCode size={14} className="text-[var(--primary)]" />
                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Scanned Unit Profile
                </h6>
              </div>
              <div className="p-5 grid grid-cols-2 gap-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Inventory Unit ID
                  </span>
                  <span className="font-bold text-slate-800 dark:text-white font-mono mt-0.5 block">
                    {scannedUnit.inventoryUnitId}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Current Location
                  </span>
                  <span className="mt-0.5 block">
                    <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 rounded font-bold uppercase text-[10px]">
                      {scannedUnit.locationCode}
                    </span>
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Supplier
                  </span>
                  <span
                    className="font-bold text-slate-800 dark:text-white mt-0.5 block truncate"
                    title={scannedUnit.supplierName || ''}
                  >
                    {scannedUnit.supplierName || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Invoice Number
                  </span>
                  <span className="font-mono mt-0.5 block">
                    {scannedUnit.supplierInvoiceNumber || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Goods Receipt Code
                  </span>
                  <span className="font-mono mt-0.5 block">{scannedUnit.grnNumber || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                    Received Date
                  </span>
                  <span className="mt-0.5 block">
                    {scannedUnit.receivedDate
                      ? new Date(scannedUnit.receivedDate).toLocaleDateString()
                      : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: PreOrder Details (from /admin/stock/receive) */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <Clock size={14} className="text-red-500 animate-pulse" />
                PreOrder Details
              </span>
              <span className="bg-red-50 text-red-600 dark:bg-red-950/20 dark:text-red-400 text-[10px] font-bold px-2 py-0.5 rounded-full">
                Total Qty: {totalPreorderQty}
              </span>
            </div>

            {!productDetails && !loadingDetails ? (
              <div className="p-8 text-center space-y-2">
                <Info size={20} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Select a product or scan a barcode to check pre-orders, client sharing, and
                  verified suppliers.
                </p>
              </div>
            ) : loadingPreorders ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2 text-slate-400 text-xs">
                <Loader2 size={16} className="animate-spin text-[var(--primary)]" />
                Loading Preorders...
              </div>
            ) : preorders.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No preorders for selected product.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-96 scrollbar-thin">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/50 border-b border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Source / Client</th>
                      <th className="py-2.5 px-3">Order Ref</th>
                      <th className="py-2.5 px-3 text-center">Qty</th>
                      <th className="py-2.5 px-3">AWB / Courier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                    {preorders.map((po, idx) => (
                      <tr
                        key={`pre-${po.id || idx}`}
                        className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2.5 px-3">
                          <div
                            className="font-semibold truncate max-w-[160px]"
                            title={po.clientName}
                          >
                            {po.clientName || '-'}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                            {po.clientOrderNo || '-'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          {po.orderRefNo || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">{po.orderedQty ?? 0}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono text-[11px]">{po.awbNumber || 'No AWB'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {po.courierName || po.courierId || 'No Courier'}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom 2-Column Row: Client Shared (Left) & Verified Suppliers (Right) from /admin/products/list */}
      {productDetails && !loadingDetails && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Box: Client Shared Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="text-[var(--primary)]" size={18} />
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  Client Shared
                </h2>
              </div>
              {clientShares.length > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {clientShares.length} {clientShares.length === 1 ? 'record' : 'records'}
                </span>
              )}
            </div>

            <div className="overflow-x-auto overflow-y-auto max-h-[260px] scrollbar-thin rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold">
                    <th className="py-2.5 px-3">Client Name</th>
                    <th className="py-2.5 px-3">Client SKU Code</th>
                    <th className="py-2.5 px-3">Transfer Price</th>
                    <th className="py-2.5 px-3">Valid From</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {clientSharesLoading ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        <RefreshCw
                          size={16}
                          className="animate-spin inline-block mr-2 text-[var(--primary)]"
                        />
                        Loading client shared records...
                      </td>
                    </tr>
                  ) : clientShares.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No client sharing records found for this product.
                      </td>
                    </tr>
                  ) : (
                    clientShares.map((row, idx) => {
                      const clientName =
                        clientMap[row.clientId] ||
                        (row.clientId === 0 ? 'General / Default' : `Client #${row.clientId}`);
                      const statusText = row.shareStatus || (row.status ? 'APPROVED' : 'INACTIVE');
                      const isApproved = statusText === 'APPROVED' || statusText === 'ACTIVE';
                      const isPending = statusText === 'DRAFT' || statusText === 'PENDING';

                      return (
                        <tr
                          key={row.clientShareId || idx}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300">
                            <div
                              className="flex items-center gap-1.5 min-w-[130px]"
                              title={clientName}
                            >
                              <UserCheck size={13} className="text-slate-400 flex-shrink-0" />
                              <span className="truncate">{clientName}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {row.clientSkuCode || '-'}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-[var(--primary)] whitespace-nowrap">
                            {row.transferPrice !== undefined && row.transferPrice !== null
                              ? `₹${Number(row.transferPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                              : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px] whitespace-nowrap">
                            {row.validFrom || '-'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                isApproved
                                  ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                  : isPending
                                    ? 'bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {statusText}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Box: Verified Suppliers Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Warehouse className="text-[var(--primary)]" size={18} />
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  Verified Suppliers
                </h2>
              </div>
              {supplierShares.length > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {supplierShares.length} {supplierShares.length === 1 ? 'record' : 'records'}
                </span>
              )}
            </div>

            <div className="overflow-x-auto overflow-y-auto max-h-[260px] scrollbar-thin rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold">
                    <th className="py-2.5 px-3">Supplier Name</th>
                    <th className="py-2.5 px-3">Supplier SKU</th>
                    <th className="py-2.5 px-3">Price</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {supplierSharesLoading ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        <RefreshCw
                          size={16}
                          className="animate-spin inline-block mr-2 text-[var(--primary)]"
                        />
                        Loading verified suppliers...
                      </td>
                    </tr>
                  ) : supplierShares.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        No supplier records found for this product.
                      </td>
                    </tr>
                  ) : (
                    supplierShares.map((row, idx) => {
                      const supplierName =
                        supplierMap[row.supplierId] ||
                        (row.supplierId === 0
                          ? 'General / Main Supplier'
                          : `Supplier #${row.supplierId}`);
                      const statusText = row.shareStatus || (row.status ? 'APPROVED' : 'INACTIVE');
                      const isApproved = statusText === 'APPROVED' || statusText === 'ACTIVE';
                      const isPending = statusText === 'DRAFT' || statusText === 'PENDING';

                      return (
                        <tr
                          key={row.id || idx}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300">
                            <div
                              className="flex items-center gap-1.5 min-w-[130px]"
                              title={supplierName}
                            >
                              <Warehouse size={13} className="text-slate-400 flex-shrink-0" />
                              <span className="truncate">{supplierName}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {row.supplierSkuCode || '-'}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-white whitespace-nowrap">
                            {row.supplierPrice !== undefined && row.supplierPrice !== null
                              ? `₹${Number(row.supplierPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                              : '-'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                isApproved
                                  ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                  : isPending
                                    ? 'bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {statusText}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
