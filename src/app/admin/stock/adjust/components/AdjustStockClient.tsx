'use client';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Sliders, Search, Barcode, Plus, Loader2, CheckCircle2,
  RotateCcw, Info, Layers, Tag, ShieldAlert, Package, QrCode,
  AlertCircle, AlertTriangle, Warehouse
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  ensureProductCatalogLoaded,
  filterProductsCaseInsensitive,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';

// Interfaces
interface ProductCatalogItem {
  id: number;
  baseProductName: string;
  productCode: string;
  sku: string;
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
  hsnCode?: string;
  taxPercentage?: number;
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

interface AdjustmentType {
  code: number;
  name: string;
  description: string;
  status: boolean;
}

const ALLOWED_ADJUSTMENT_TYPES: AdjustmentType[] = [
  { code: 4, name: 'SOLD', description: 'SOLD', status: true },
  { code: 5, name: 'Lost or Missing', description: 'Lost or Missing', status: true },
];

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

export default function AdjustStockClient() {
  // Modes: 'catalog' (search from catalog dropdown) vs 'barcode' (scan barcode)
  const [mode, setMode] = useState<'catalog' | 'barcode'>('catalog');

  // Shared catalogs & metadata
  const [productsList, setProductsList] = useState<ProductCatalogItem[]>([]);
  const [adjustmentTypes, setAdjustmentTypes] = useState<AdjustmentType[]>(ALLOWED_ADJUSTMENT_TYPES);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Autocomplete Dropdown State (for Catalog Mode)
  const [catalogSearch, setCatalogSearch] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<ProductCatalogItem | null>(null);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState(false);

  // Barcode Mode State
  const [barcodeSearch, setBarcodeSearch] = useState('');
  const [scannedUnit, setScannedUnit] = useState<InventoryUnit | null>(null);

  // Fetched Details
  const [productDetails, setProductDetails] = useState<ProductDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Available Stock State (Fetched via API from /admin/stock/receive: /stock/summary/${productId}/breakdown)
  const [stockInfo, setStockInfo] = useState<HierarchicalStockBreakdownDto | null>(null);
  const [loadingStock, setLoadingStock] = useState(false);

  // Adjust Form State
  const [quantity, setQuantity] = useState<number | ''>(1);
  const [newStatus, setNewStatus] = useState<string>(String(ALLOWED_ADJUSTMENT_TYPES[0].code));
  const [remarks, setRemarks] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Parse NDJSON helper
  const parseNdjson = (text: string) => {
    if (!text) return [];
    return text
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter((item) => item !== null);
  };

  // Parse Stock Data helper
  const parseStockData = (parsedJson: any, targetProductId: number): HierarchicalStockBreakdownDto | null => {
    if (parsedJson === undefined || parsedJson === null) return null;

    let raw = parsedJson;
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw);
      } catch {
        const lines = parseNdjson(raw);
        if (lines.length > 0) raw = lines[0];
      }
    }

    const rawObj = (raw && typeof raw === 'object' && 'data' in raw && typeof raw.data === 'object' && raw.data !== null)
      ? raw.data
      : raw;

    if (typeof rawObj === 'number') {
      return {
        productId: targetProductId,
        individualQty: rawObj,
        totalQty: rawObj,
      };
    }

    if (typeof raw === 'number') {
      return {
        productId: targetProductId,
        individualQty: raw,
        totalQty: raw,
      };
    }

    if (rawObj && typeof rawObj === 'object') {
      const individualQty = typeof rawObj.individualQty === 'number'
        ? rawObj.individualQty
        : (typeof rawObj.availableQty === 'number' ? rawObj.availableQty : 0);
      const totalQty = typeof rawObj.totalQty === 'number'
        ? rawObj.totalQty
        : individualQty;

      return {
        productId: Number(rawObj.productId || targetProductId),
        productCode: rawObj.productCode,
        productName: rawObj.productName,
        relationRole: rawObj.relationRole || 'INDEPENDENT',
        individualQty,
        totalQty,
        breakdown: Array.isArray(rawObj.breakdown) ? rawObj.breakdown : [],
      };
    }

    return null;
  };

  // Fetch initial products (adjustment status dropdown is restricted to SOLD = 4 and Lost or Missing = 5)
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setLoadingInitial(true);
        const prodRes = await axiosInstance.get('/prod/products', {
          headers: { Accept: 'application/x-ndjson' }
        });
        setProductsList(parseNdjson(prodRes.data));
        setAdjustmentTypes(ALLOWED_ADJUSTMENT_TYPES);
        setNewStatus(String(ALLOWED_ADJUSTMENT_TYPES[0].code));
      } catch (err) {
        console.error('Failed to load initial data:', err);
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
            const newItems = results.filter((p: any) => p && p.id && !existingIds.has(p.id));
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

  // Fetch stock availability for a product using the exact API from screen /admin/stock/receive:
  // GET /stock/summary/${productId}/breakdown
  const fetchStockAvailability = async (productId: number) => {
    setLoadingStock(true);
    try {
      // 1. Primary: Use API from /admin/stock/receive (/stock/summary/${productId}/breakdown)
      const res = await axiosInstance.get(`/stock/summary/${productId}/breakdown`);
      const payload = res?.data?.data || res?.data;
      const breakdownList: HierarchicalStockItem[] = Array.isArray(payload?.breakdown)
        ? payload.breakdown
        : (Array.isArray(payload) ? payload : []);

      let totalQty = 0;
      let individualQty = 0;
      let relationRole = payload?.relationRole || 'INDEPENDENT';

      if (breakdownList.length > 0) {
        // Sum availableQty across all items in breakdown, matching /admin/stock/receive logic exactly
        totalQty = breakdownList.reduce((sum, item) => sum + (Number(item.availableQty) || 0), 0);
        const matchingItem = breakdownList.find((it) => Number(it.productId) === Number(productId)) || breakdownList[0];
        individualQty = Number(matchingItem?.availableQty) || totalQty;
        relationRole = matchingItem?.relationRole || relationRole;
      } else if (typeof payload?.totalQty === 'number') {
        totalQty = payload.totalQty;
        individualQty = typeof payload?.individualQty === 'number' ? payload.individualQty : totalQty;
        relationRole = payload?.relationRole || relationRole;
      } else if (typeof payload?.availableQty === 'number') {
        totalQty = payload.availableQty;
        individualQty = totalQty;
      }

      // 2. Fallback check if 0 was returned from breakdown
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
      console.warn(`[AdjustStock] Error fetching stock from /stock/summary/${productId}/breakdown:`, err);
      // Fallback attempt to /stock/availability/${productId}
      try {
        const availRes = await axiosInstance.get(`/stock/availability/${productId}`);
        const parsed = parseStockData(availRes.data, productId);
        if (parsed) {
          setStockInfo(parsed);
          return;
        }
      } catch (fallbackErr) {
        console.warn(`[AdjustStock] Fallback error for product ${productId}:`, fallbackErr);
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
  };

  // Fetch full details and stock availability of selected product
  const fetchProductDetails = async (productId: number) => {
    setLoadingDetails(true);
    try {
      const [prodRes] = await Promise.all([
        axiosInstance.get(`/prod/products/${productId}`),
        fetchStockAvailability(productId),
      ]);
      if (prodRes?.data?.success && prodRes?.data?.data) {
        setProductDetails(prodRes.data.data);
      } else if (prodRes?.data && prodRes.data.id) {
        setProductDetails(prodRes.data);
      } else {
        toast.error('Product details not found.');
      }
    } catch (err) {
      console.error('Error fetching product details:', err);
      toast.error('Error fetching product metadata.');
    } finally {
      setLoadingDetails(false);
    }
  };

  // Handle autocomplete item select
  const handleSelectCatalogItem = (item: ProductCatalogItem) => {
    setSelectedCatalogItem(item);
    setCatalogSearch(item.baseProductName);
    setIsFocused(false);
    fetchProductDetails(item.id);
  };

  // Handle Barcode lookup
  const handleSearchBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeSearch.trim()) return;

    setLoadingDetails(true);
    setScannedUnit(null);
    setProductDetails(null);
    setStockInfo(null);

    try {
      const { data } = await axiosInstance.get(`/stock/units?barcode=${barcodeSearch.trim()}`);
      if (data && data.length > 0) {
        const unit = data[0] as InventoryUnit;
        setScannedUnit(unit);
        // Automatically fetch product metadata and stock availability for the unit
        await fetchProductDetails(unit.productId);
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

  // Reset forms & lookups
  const handleReset = () => {
    setCatalogSearch('');
    setSelectedCatalogItem(null);
    setBarcodeSearch('');
    setScannedUnit(null);
    setProductDetails(null);
    setStockInfo(null);
    setLoadingStock(false);
    setQuantity(1);
    setRemarks('');
    if (adjustmentTypes.length > 0) {
      setNewStatus(String(adjustmentTypes[0].code));
    }
  };

  // Stock status and validation helpers
  const availableStockCount = stockInfo ? stockInfo.totalQty : null;
  const isOutOfStock = stockInfo !== null && stockInfo.totalQty <= 0;
  const isExceedingStock = mode === 'catalog' && availableStockCount !== null && availableStockCount > 0 && typeof quantity === 'number' && quantity > availableStockCount;
  const isZeroOrNegative = typeof quantity === 'number' && quantity < 1;
  const isBlank = quantity === '';
  const hasValidationError = isOutOfStock || isExceedingStock || isZeroOrNegative || isBlank;

  // Submit stock adjustment
  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productDetails) {
      toast.warning('Please select a product first.');
      return;
    }

    if (stockInfo !== null && stockInfo.totalQty <= 0) {
      toast.error('Cannot submit adjustment: Product has 0 available units in stock.');
      return;
    }

    const numQuantity = Number(quantity);
    if (!numQuantity || numQuantity < 1) {
      toast.error('Adjustment quantity must be at least 1 unit.');
      return;
    }

    if (mode === 'catalog' && stockInfo !== null && numQuantity > stockInfo.totalQty) {
      toast.error(`Adjustment quantity (${numQuantity}) cannot exceed available stock (${stockInfo.totalQty} units).`);
      return;
    }

    const selectedStatusCode = Number(newStatus);
    if (selectedStatusCode !== 4 && selectedStatusCode !== 5) {
      toast.error('Please select a valid adjustment status (SOLD or Lost or Missing).');
      return;
    }

    setIsSubmitting(true);
    try {
      const body: Record<string, any> = {
        productId: productDetails.id,
        quantity: numQuantity,
        newStatus: selectedStatusCode,
        remarks: remarks.trim()
      };

      // If unit-level barcode scanned, append matching unit ID
      if (mode === 'barcode' && scannedUnit) {
        body.inventoryUnitId = scannedUnit.inventoryUnitId;
      }

      const { data } = await axiosInstance.post('/stock/adjustments', body);

      if (data?.success) {
        toast.success('Stock adjustment processed successfully.');
        handleReset();
      } else {
        toast.error(data?.message || 'Failed to adjust stock status.');
      }
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.message || 'API request failed.';
      toast.error(`Error: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="animate-spin text-[var(--primary)]" size={32} />
        <span className="text-sm text-slate-500 font-bold">Loading stock adjuster...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Mode Switcher */}
      <div className="flex justify-start">
        <div className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl flex gap-1 border border-slate-200 dark:border-slate-700">
          <button
            onClick={() => { setMode('catalog'); handleReset(); }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 flex items-center gap-2 ${
              mode === 'catalog'
                ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-md scale-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-800'
            }`}
          >
            <Package size={15} />
            Search Catalog Product
          </button>
          <button
            onClick={() => { setMode('barcode'); handleReset(); }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 flex items-center gap-2 ${
              mode === 'barcode'
                ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-md scale-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-800'
            }`}
          >
            <Barcode size={15} />
            Scan Barcode
          </button>
        </div>
      </div>

      {/* 50/50 Panel Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Search Form and Product Details */}
        <div className="space-y-6">
          {mode === 'catalog' ? (
            // CATALOG MODE SEARCH
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between rounded-t-2xl">
                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Search size={14} className="text-[var(--primary)]" />
                  Product Search
                </h6>
                {(selectedCatalogItem || catalogSearch) && (
                  <button
                    onClick={handleReset}
                    className="text-[10px] text-slate-500 hover:text-[var(--primary)] font-bold flex items-center gap-1 transition-all"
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
                  {/* Dropdown Options */}
                  {isFocused && filteredProducts.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-60 overflow-y-auto scrollbar-thin">
                      {filteredProducts.map((p) => (
                        <button
                          key={`catalog-p-${p.id}`}
                          type="button"
                          onMouseDown={() => handleSelectCatalogItem(p)}
                          className="w-full text-left px-4 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                        >
                          <div className="font-semibold">{p.baseProductName}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>Code: {p.productCode}</span>
                            {p.sku && <span>SKU: {p.sku}</span>}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            // BARCODE MODE SEARCH
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between rounded-t-2xl">
                <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Barcode size={14} className="text-[var(--primary)]" />
                  Scan Barcode
                </h6>
                {(scannedUnit || barcodeSearch) && (
                  <button
                    onClick={handleReset}
                    className="text-[10px] text-slate-500 hover:text-[var(--primary)] font-bold flex items-center gap-1 transition-all"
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
                      className="px-4 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center"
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
              <span className="text-xs text-slate-400 font-bold">Fetching product specifications & stock...</span>
            </div>
          )}

          {/* PRODUCT SPECIFICATION DISPLAY */}
          {productDetails && !loadingDetails && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-950 px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Info size={14} className="text-[var(--primary)]" />
                  <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Product Details
                  </h6>
                </div>
              </div>
              <div className="p-5 space-y-4">
                {/* Available Stock Stat Card */}
                <div className={`p-4 rounded-xl border flex items-center justify-between transition-all ${
                  loadingStock
                    ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                    : stockInfo && stockInfo.totalQty > 0
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                      : 'bg-red-50/70 dark:bg-red-955/25 border-red-200 dark:border-red-900/50'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      loadingStock
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        : stockInfo && stockInfo.totalQty > 0
                          ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400'
                    }`}>
                      <Package size={22} />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Available Stock
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        {loadingStock ? (
                          <span className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold animate-pulse">
                            <Loader2 size={13} className="animate-spin text-[var(--primary)]" />
                            Checking stock availability...
                          </span>
                        ) : stockInfo ? (
                          <>
                            <span className={`text-lg font-black tabular-nums tracking-tight ${
                              stockInfo.totalQty > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-400'
                            }`}>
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
                          <span className="text-xs text-slate-400 font-semibold">Not Available</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {stockInfo && stockInfo.totalQty > 0 && mode === 'catalog' && (
                    <button
                      type="button"
                      onClick={() => setQuantity(stockInfo.totalQty)}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all flex items-center gap-1.5"
                      title="Set adjustment quantity to maximum available units"
                    >
                      Adjust Max ({stockInfo.totalQty})
                    </button>
                  )}
                </div>

                {/* Stock Information / Breakdown (as in /admin/stock/receive) */}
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
                        <div key={`breakdown-${item.productId || idx}`} className="px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-100/50 dark:hover:bg-slate-900/30">
                          <div className="truncate max-w-[200px]">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate" title={item.productName || productDetails.baseProductName}>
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
                  <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Product Name</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-0.5 block">{productDetails.baseProductName}</span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Product Code / SKU</span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono block mt-0.5">{productDetails.defaultSku}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Brand</span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">{productDetails.brandName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Model Name</span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">{productDetails.modelName || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Model Number</span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">{productDetails.modelNumber || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Product Type</span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">{productDetails.productTypeName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Tax Rate</span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mt-0.5">{productDetails.taxPercentage ? `${productDetails.taxPercentage}%` : 'N/A'}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">Category Hierarchy</span>
                  <div className="flex items-center gap-1 mt-1 text-xs font-bold text-[var(--primary)] bg-[var(--primary-light-bg)] p-2 rounded-xl border border-[var(--primary)]/30">
                    <Layers size={13} className="text-[var(--primary)]" />
                    <span>{productDetails.categoryPath}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* UNIT SPECIFICATION (For scanned items) */}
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
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">Inventory Unit ID</span>
                  <span className="font-bold text-slate-800 dark:text-white font-mono mt-0.5 block">{scannedUnit.inventoryUnitId}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">Current Location</span>
                  <span className="mt-0.5 block">
                    <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 rounded font-bold uppercase text-[10px]">
                      {scannedUnit.locationCode}
                    </span>
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">Supplier</span>
                  <span className="font-bold text-slate-800 dark:text-white mt-0.5 block truncate" title={scannedUnit.supplierName || ''}>
                    {scannedUnit.supplierName || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">Invoice Number</span>
                  <span className="font-mono mt-0.5 block">{scannedUnit.supplierInvoiceNumber || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">Goods Receipt Code</span>
                  <span className="font-mono mt-0.5 block">{scannedUnit.grnNumber || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase block">Received Date</span>
                  <span className="mt-0.5 block">{scannedUnit.receivedDate ? new Date(scannedUnit.receivedDate).toLocaleDateString() : 'N/A'}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Update Adjustment Details Form */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 rounded-t-2xl">
              <ShieldAlert size={15} className="text-[var(--primary)]" />
              <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Submit Stock Adjustment
              </h6>
            </div>

            <form onSubmit={handleSubmitAdjustment} className="p-5 space-y-4">
              {/* Product selection safeguard warning */}
              {!productDetails && (
                <div className="p-4 bg-amber-50 dark:bg-amber-955/20 border border-amber-200 dark:border-amber-900/30 rounded-xl flex items-start gap-3">
                  <Info size={18} className="text-amber-600 dark:text-amber-450 mt-0.5 flex-shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300 block">Selection Required</span>
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 block mt-0.5">
                      Please look up a product or scan a unit barcode using the left-hand panel before entering adjustment details.
                    </span>
                  </div>
                </div>
              )}

              {/* Out of Stock Warning */}
              {productDetails && isOutOfStock && (
                <div className="p-4 bg-red-50 dark:bg-red-955/25 border border-red-200 dark:border-red-900/40 rounded-xl flex items-start gap-3">
                  <AlertCircle size={18} className="text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-red-800 dark:text-red-300 block">Product Out of Stock</span>
                    <span className="text-[11px] text-red-600 dark:text-red-400 block mt-0.5">
                      This product currently has 0 available units in inventory. Stock cannot be adjusted for out-of-stock items.
                    </span>
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                    Adjustment Quantity *
                  </label>
                  {loadingStock ? (
                    <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 animate-pulse">
                      <Loader2 size={11} className="animate-spin text-[var(--primary)]" />
                      Checking stock...
                    </span>
                  ) : stockInfo !== null ? (
                    <span className={`text-[11px] font-bold ${
                      stockInfo.totalQty > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}>
                      Available Stock: {stockInfo.totalQty} {stockInfo.totalQty === 1 ? 'unit' : 'units'}
                    </span>
                  ) : null}
                </div>

                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={stockInfo && stockInfo.totalQty > 0 ? stockInfo.totalQty : undefined}
                    value={quantity}
                    disabled={!productDetails || mode === 'barcode' || isOutOfStock}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setQuantity('');
                        return;
                      }
                      const parsed = parseInt(val, 10);
                      setQuantity(isNaN(parsed) ? '' : parsed);
                    }}
                    onBlur={() => {
                      if (quantity === '' || (typeof quantity === 'number' && quantity < 1)) {
                        setQuantity(1);
                      }
                    }}
                    placeholder={isOutOfStock ? '0' : '1'}
                    className={`w-full h-10 px-3 pr-16 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-bold transition-all disabled:opacity-50 ${
                      isExceedingStock || (isOutOfStock && productDetails)
                        ? 'border-red-500 focus:border-red-500 ring-1 ring-red-500/50 bg-red-50/20 dark:bg-red-955/20'
                        : 'border-slate-200 dark:border-slate-800 focus:border-[var(--primary)]'
                    }`}
                  />

                  {mode === 'catalog' && stockInfo && stockInfo.totalQty > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuantity(stockInfo.totalQty)}
                      disabled={!productDetails}
                      className="absolute right-1.5 top-1.5 px-2.5 py-1 text-[10px] font-black rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900 border border-emerald-300 dark:border-emerald-800 transition-all uppercase tracking-wider"
                      title="Set to max available stock"
                    >
                      MAX
                    </button>
                  )}
                </div>

                {/* Validation and helper hints */}
                {isExceedingStock && (
                  <div className="mt-1.5 text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>Adjustment quantity cannot exceed available stock ({stockInfo?.totalQty} units).</span>
                  </div>
                )}

                {isZeroOrNegative && !isBlank && (
                  <div className="mt-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle size={13} className="shrink-0" />
                    <span>Quantity must be at least 1 unit.</span>
                  </div>
                )}

                {mode === 'barcode' && (
                  <span className="text-[10px] text-slate-400 block mt-1 italic">
                    Quantity is locked to 1 for unique barcode unit adjustments.
                  </span>
                )}
              </div>

              {/* New Status */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                  New Status / Adjustment Type *
                </label>
                <select
                  value={newStatus}
                  disabled={!productDetails || isOutOfStock}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-semibold disabled:opacity-50"
                >
                  {adjustmentTypes.map((type) => (
                    <option key={`adj-type-${type.code}`} value={String(type.code)}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                  Remarks / Reason
                </label>
                <textarea
                  value={remarks}
                  disabled={!productDetails || isOutOfStock}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Provide adjustment reason details..."
                  rows={4}
                  className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 disabled:opacity-50"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !productDetails || hasValidationError}
                  className="w-full h-11 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Plus size={15} />
                  )}
                  Submit Stock Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
