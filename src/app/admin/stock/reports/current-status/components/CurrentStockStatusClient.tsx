'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  BarChart3, RefreshCw, Download, Search, X, Loader2, 
  ChevronLeft, ChevronRight, Filter, AlertCircle, 
  Boxes, Package, DollarSign, Tag, CheckCircle2, ArrowUpDown,
  Eye, Truck, Scale, Calendar, TrendingUp, ShieldAlert, ShieldCheck
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  ensureProductCatalogLoaded,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';

// Stock Status Item Interface with all new API fields & legacy fallbacks
interface StockStatusItem {
  productId: number;
  productCode: string;
  productName: string;
  brand?: string | null;
  supplierProductCode?: string;
  primaryCategory?: string;
  subCategory?: string;
  subSubCategory?: string;
  reorderLowQty?: number | null;
  reorderHighQty?: number | null;
  openStockUploaded?: string;
  productBlockStatus?: string;
  availableQty: number;
  parentProductCode?: string;
  hsnCode?: string;
  taxPercentage?: string | number;
  purchasePrice?: string | number;
  purchaseCost?: string | number;
  stockValue?: string | number;
  mrp?: string | number;
  lastPurchaseDate?: string;
  orders10d?: string;
  orders15d?: string;
  orders20d?: string;
  orders30d?: string;
  pendingStock?: string;
  averageCourierPrice: string | number;
  preferredShipmentMode?: string;
  dimensions?: string;
  volumetricWeight?: string | number;

  // Legacy fallbacks
  originalCost?: number;
  originalValue?: number;
  latestCost?: number;
  latestValue?: number;
}

// Product Search Dropdown Item Interface
interface ProductOption {
  id: number;
  baseProductName?: string;
  productName?: string;
  defaultSku?: string;
  skuCode?: string;
  productCode?: string;
}

// Brand Option Interface
interface BrandOption {
  brandId?: number;
  id?: number;
  brandName?: string;
  name?: string;
  displayName?: string;
  code?: string;
}

// Helper: Parse NDJSON or standard JSON response safely without throwing syntax errors on multiple lines
const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.result)) return raw.result;
    return [raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    // If standard JSON array [ ... ]
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    // Parse line-delimited JSON (NDJSON)
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const result: any[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed) {
          if (Array.isArray(parsed)) {
            result.push(...parsed);
          } else {
            result.push(parsed);
          }
        }
      } catch (e) {
        // Skip malformed individual line
      }
    }
    return result;
  }
  return [];
};

// Helper: Format Currency (INR)
const formatCurrency = (val: number | string | null | undefined): string => {
  if (val === null || val === undefined || val === '') return '₹0.00';
  const num = Number(val);
  if (isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

export default function CurrentStockStatusClient() {
  // Main Data States
  const [reportData, setReportData] = useState<StockStatusItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Pagination & View Mode States (0-indexed backend page, 1-indexed UI page)
  const [page, setPage] = useState<number>(0);
  const [size, setSize] = useState<number>(20);
  const [viewAll, setViewAll] = useState<boolean>(false);
  const [hasNextPage, setHasNextPage] = useState<boolean>(false);

  // Selected Filters
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductOption | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string>('');

  // Product Search Dropdown States
  const [productSearchQuery, setProductSearchQuery] = useState<string>('');
  const [productOptions, setProductOptions] = useState<ProductOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [showProductDropdown, setShowProductDropdown] = useState<boolean>(false);

  // Brand Dropdown States
  const [brandSearchQuery, setBrandSearchQuery] = useState<string>('');
  const [brandOptions, setBrandOptions] = useState<BrandOption[]>([]);
  const [loadingBrands, setLoadingBrands] = useState<boolean>(false);
  const [showBrandDropdown, setShowBrandDropdown] = useState<boolean>(false);

  // Export State
  const [exporting, setExporting] = useState<boolean>(false);

  // Sorting Table Columns
  const [sortField, setSortField] = useState<keyof StockStatusItem | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Single Product Detail Modal State
  const [selectedViewProduct, setSelectedViewProduct] = useState<StockStatusItem | null>(null);
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  // Refs for click outside dropdowns
  const productDropdownRef = useRef<HTMLDivElement>(null);
  const brandDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(event.target as Node)) {
        setShowProductDropdown(false);
      }
      if (brandDropdownRef.current && !brandDropdownRef.current.contains(event.target as Node)) {
        setShowBrandDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ---------------------------------------------------------------------------
  // 1. FETCH MAIN REPORT DATA (GET /stock/reports/current-status/page)
  // ---------------------------------------------------------------------------
  const fetchReportData = useCallback(async () => {
    setLoading(true);
    setError('');

    // Build Query Parameters (supports both productid and productId)
    const params = new URLSearchParams();
    if (!viewAll) {
      params.append('page', String(page));
      params.append('size', String(size));
    }

    if (selectedProductId) {
      params.append('productid', String(selectedProductId));
      params.append('productId', String(selectedProductId));
    }
    if (selectedBrand.trim()) {
      params.append('brand', selectedBrand.trim());
    }

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const endpointUrl = viewAll
      ? `/stock/reports/current-status${queryString}`
      : `/stock/reports/current-status/page${queryString}`;

    console.log('====================================');
    console.log(`[API REQUEST] GET ${endpointUrl} (${viewAll ? 'UNPAGINATED ALL PRODUCTS' : 'PAGINATED'})`);
    console.log('cURL command for Swagger:');
    console.log(
      `curl -X 'GET' \\\n  'https://v2.lakeetech.com${endpointUrl}' \\\n  -H 'accept: application/x-ndjson' \\\n  -H 'Authorization: Bearer YOUR_TOKEN_HERE'`
    );
    console.log('====================================');

    try {
      // Use responseType: 'text' to prevent Axios from crashing when parsing line-delimited NDJSON
      const res = await axiosInstance.get(endpointUrl, {
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
      });
      console.log(`[API RESPONSE] GET ${endpointUrl}:`, res.data);

      const parsed = parseNdjson(res.data) as StockStatusItem[];
      setReportData(parsed);

      // Check pagination boundary if in paginated mode
      setHasNextPage(!viewAll && parsed.length >= size);
    } catch (err: any) {
      console.error('Failed to fetch Current Stock Status Report:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to load report data.';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [viewAll, page, size, selectedProductId, selectedBrand]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  // ---------------------------------------------------------------------------
  // 2. PRODUCT SEARCH DROPDOWN API (min 3 chars, case-insensitive, multi-keyword)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    ensureProductCatalogLoaded().catch(() => {});
  }, []);

  useEffect(() => {
    const queryStr = productSearchQuery.trim();
    if (!queryStr || queryStr.length < 3) {
      setProductOptions([]);
      setLoadingProducts(false);
      return;
    }

    let cancelled = false;
    const delayDebounce = setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const parsed = (await searchCatalogProductsFlexible(queryStr, {
          minLength: 3,
          limit: 150,
        })) as ProductOption[];
        if (!cancelled) {
          setProductOptions(parsed);
          setShowProductDropdown(true);
        }
      } catch (err) {
        console.error('Failed to load products for filter:', err);
        if (!cancelled) setProductOptions([]);
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(delayDebounce);
    };
  }, [productSearchQuery]);

  // ---------------------------------------------------------------------------
  // 3. BRAND LIST API (from admin/products/brand pattern)
  // ---------------------------------------------------------------------------
  const fetchBrands = useCallback(async () => {
    setLoadingBrands(true);
    try {
      const res = await axiosInstance.get('/prod/brands', {
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
      });
      const parsed = parseNdjson(res.data) as BrandOption[];
      setBrandOptions(parsed);
    } catch (err) {
      console.warn('Failed to fetch brands list:', err);
      setBrandOptions([]);
    } finally {
      setLoadingBrands(false);
    }
  }, []);

  useEffect(() => {
    fetchBrands();
  }, [fetchBrands]);

  // Filtered Brands based on search query
  const filteredBrands = useMemo(() => {
    if (!brandSearchQuery.trim()) return brandOptions;
    const q = brandSearchQuery.toLowerCase();
    return brandOptions.filter((b) => {
      const name = b.brandName || b.name || b.displayName || b.code || '';
      return name.toLowerCase().includes(q);
    });
  }, [brandOptions, brandSearchQuery]);

  // ---------------------------------------------------------------------------
  // 4. EXCEL DOWNLOAD HANDLER (GET /stock/reports/current-status/excel)
  // ---------------------------------------------------------------------------
  const handleExportExcel = async () => {
    setExporting(true);
    const toastId = toast.loading('Generating & downloading Excel report...');

    const params = new URLSearchParams();
    if (selectedProductId) {
      params.append('productid', String(selectedProductId));
      params.append('productId', String(selectedProductId));
    }
    if (selectedBrand.trim()) {
      params.append('brand', selectedBrand.trim());
    }

    const excelUrl = `/stock/reports/current-status/excel${params.toString() ? `?${params.toString()}` : ''}`;

    console.log('====================================');
    console.log(`[API REQUEST] EXCEL DOWNLOAD: GET ${excelUrl}`);
    console.log('cURL command for Swagger:');
    console.log(
      `curl -X 'GET' \\\n  'https://v2.lakeetech.com${excelUrl}' \\\n  -H 'accept: */*' \\\n  -H 'Authorization: Bearer YOUR_TOKEN_HERE'`
    );
    console.log('====================================');

    try {
      const res = await axiosInstance.get(excelUrl, {
        responseType: 'blob',
        headers: { Accept: '*/*' },
      });

      let filename = `current_stock_status_report_${Date.now()}.xlsx`;
      const disposition = res.headers ? (res.headers['content-disposition'] || res.headers['Content-Disposition']) : null;
      if (disposition && disposition.includes('filename=')) {
        const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
        if (matches && matches[1]) {
          filename = matches[1].replace(/['"]/g, '').trim();
        }
      }

      const contentType = (res.headers && res.headers['content-type']) ? String(res.headers['content-type']) : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const blob = new Blob([res.data], { type: contentType });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      toast.success('Excel report downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Failed to download Excel report:', err);
      toast.error('Failed to download Excel report.', { id: toastId });
    } finally {
      setExporting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. SINGLE PRODUCT VIEW HANDLER (GET /stock/reports/current-status?productId={id})
  // ---------------------------------------------------------------------------
  const handleViewProduct = async (item: StockStatusItem) => {
    setSelectedViewProduct(item);
    setShowDetailModal(true);
    setLoadingDetail(true);

    const queryParams = new URLSearchParams();
    queryParams.append('productId', String(item.productId));
    queryParams.append('productid', String(item.productId));
    const endpointUrl = `/stock/reports/current-status?${queryParams.toString()}`;

    console.log('====================================');
    console.log(`[API REQUEST] SINGLE PRODUCT VIEW: GET ${endpointUrl}`);
    console.log('cURL command for Swagger:');
    console.log(
      `curl -X 'GET' \\\n  'https://v2.lakeetech.com/stock/reports/current-status?productId=${item.productId}' \\\n  -H 'accept: application/x-ndjson' \\\n  -H 'Authorization: Bearer YOUR_TOKEN_HERE'`
    );
    console.log('====================================');

    try {
      const res = await axiosInstance.get(endpointUrl, {
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
      });
      console.log(`[API RESPONSE] SINGLE PRODUCT VIEW:`, res.data);
      const parsed = parseNdjson(res.data) as StockStatusItem[];
      if (parsed && parsed.length > 0) {
        setSelectedViewProduct(parsed[0]);
      }
    } catch (err: any) {
      console.warn('Failed to fetch refreshed single product details, using cached row item:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 6. SORTING & STATISTICS CALCULATIONS
  // ---------------------------------------------------------------------------
  const handleSort = (field: keyof StockStatusItem) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const processedData = useMemo(() => {
    if (!sortField) return reportData;
    return [...reportData].sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];
      if (valA === null || valA === undefined || valA === '') return sortDirection === 'asc' ? 1 : -1;
      if (valB === null || valB === undefined || valB === '') return sortDirection === 'asc' ? -1 : 1;

      const numA = Number(valA);
      const numB = Number(valB);
      if (!isNaN(numA) && !isNaN(numB) && typeof valA !== 'boolean' && typeof valB !== 'boolean') {
        return sortDirection === 'asc' ? numA - numB : numB - numA;
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortDirection === 'asc' ? (valA < valB ? -1 : 1) : (valA > valB ? -1 : 1);
    });
  }, [reportData, sortField, sortDirection]);

  // Statistics Summary (handles both new API stockValue/purchaseCost/purchasePrice and legacy fields)
  const stats = useMemo(() => {
    let totalQty = 0;
    let totalOrigVal = 0;
    let totalLatestVal = 0;
    let countWithStock = 0;

    reportData.forEach((item) => {
      const qty = Number(item.availableQty) || 0;
      totalQty += qty;

      const stockVal =
        item.stockValue !== undefined && item.stockValue !== null && item.stockValue !== ''
          ? Number(item.stockValue) || 0
          : Number(item.latestValue) || Number(item.originalValue) || (Number(item.purchaseCost || 0) * qty);

      const origVal =
        item.originalValue !== undefined && item.originalValue !== null
          ? Number(item.originalValue) || 0
          : item.purchasePrice !== undefined && item.purchasePrice !== null && item.purchasePrice !== ''
          ? (Number(item.purchasePrice) || 0) * qty
          : stockVal;

      totalOrigVal += origVal;
      totalLatestVal += stockVal;

      if (qty > 0) countWithStock++;
    });

    return {
      totalItems: reportData.length,
      countWithStock,
      totalQty,
      totalOrigVal,
      totalLatestVal,
    };
  }, [reportData]);

  // Clear All Filters
  const handleClearFilters = () => {
    setSelectedProductId(null);
    setSelectedProduct(null);
    setSelectedBrand('');
    setProductSearchQuery('');
    setBrandSearchQuery('');
    setPage(0);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-2.5 2xl:space-y-4">

      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl 2xl:rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 2xl:p-4 shadow-2xs space-y-2.5 2xl:space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-2.5 2xl:pb-3">
          {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Stock Reports
              </h3>
            </div>

            {/* Stats 1: Products */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Products:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalItems} <span className="text-[11px] font-normal text-slate-400">({stats.countWithStock} in stock)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Available Qty */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Available Qty:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.totalQty.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Original Valuation */}
            <div className="flex items-center gap-1.5 shrink-0">
              <DollarSign size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Original Valuation:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {formatCurrency(stats.totalOrigVal)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 4: Latest Valuation */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Tag size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Latest Valuation:</span>
              <span className="font-bold text-violet-600 dark:text-violet-400">
                {formatCurrency(stats.totalLatestVal)}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {(selectedProductId || selectedBrand || viewAll) && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  onClick={handleClearFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] gap-3 2xl:gap-4 items-end">
          
          {/* --------------------------------------------------------------- */}
          {/* 1. PRODUCT SEARCH & SELECT DROPDOWN */}
          {/* --------------------------------------------------------------- */}
          <div className="space-y-1.5 relative" ref={productDropdownRef}>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>1. Select Product</span>
              {selectedProductId && (
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">
                  ID: {selectedProductId}
                </span>
              )}
            </label>

            {selectedProduct ? (
              <div className="h-10 px-3 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700 rounded-xl flex items-center justify-between text-xs">
                <div className="truncate font-semibold text-blue-950 dark:text-blue-100 pr-2">
                  <span className="font-bold">{selectedProduct.productName || selectedProduct.baseProductName}</span>
                  <span className="text-[11px] text-blue-700 dark:text-blue-300 ml-1.5 font-mono">
                    ({selectedProduct.defaultSku || selectedProduct.productCode || selectedProduct.skuCode})
                  </span>
                </div>
                <button
                  onClick={() => {
                    setSelectedProduct(null);
                    setSelectedProductId(null);
                    setProductSearchQuery('');
                    setPage(0);
                  }}
                  className="p-1 hover:bg-blue-200/50 dark:hover:bg-blue-900/50 rounded-lg text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={productSearchQuery}
                  onChange={(e) => {
                    setProductSearchQuery(e.target.value);
                    setShowProductDropdown(true);
                  }}
                  onFocus={() => setShowProductDropdown(true)}
                  placeholder="Search product by name or SKU..."
                  className="w-full h-10 pl-9 pr-9 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 transition-all"
                />
                {loadingProducts && (
                  <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-blue-600" />
                )}
              </div>
            )}

            {/* Product Dropdown Results Popup */}
            {showProductDropdown && !selectedProduct && productOptions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 scrollbar-thin">
                {productOptions.map((prod) => (
                  <div
                    key={prod.id}
                    onClick={() => {
                      setSelectedProduct(prod);
                      setSelectedProductId(prod.id);
                      setShowProductDropdown(false);
                      setPage(0);
                    }}
                    className="p-2.5 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 cursor-pointer transition-colors flex items-center justify-between"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {prod.productName || prod.baseProductName}
                      </p>
                      <span className="inline-block text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        SKU: {prod.defaultSku || prod.productCode || prod.skuCode || 'N/A'}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                      ID: {prod.id}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* --------------------------------------------------------------- */}
          {/* 2. BRAND SEARCH & SELECT DROPDOWN */}
          {/* --------------------------------------------------------------- */}
          <div className="space-y-1.5 relative" ref={brandDropdownRef}>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2. Select Brand
            </label>

            {selectedBrand ? (
              <div className="h-10 px-3 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl flex items-center justify-between text-xs">
                <div className="truncate font-bold text-amber-950 dark:text-amber-100 pr-2">
                  Brand: {selectedBrand}
                </div>
                <button
                  onClick={() => {
                    setSelectedBrand('');
                    setBrandSearchQuery('');
                    setPage(0);
                  }}
                  className="p-1 hover:bg-amber-200/50 dark:hover:bg-amber-900/50 rounded-lg text-amber-700 dark:text-amber-300 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={brandSearchQuery}
                  onChange={(e) => {
                    setBrandSearchQuery(e.target.value);
                    setShowBrandDropdown(true);
                  }}
                  onFocus={() => setShowBrandDropdown(true)}
                  placeholder="Search brand (e.g. Bajaj, Samsung)..."
                  className="w-full h-10 pl-9 pr-9 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all"
                />
                {loadingBrands && (
                  <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-amber-600" />
                )}
              </div>
            )}

            {/* Brand Dropdown Results Popup */}
            {showBrandDropdown && !selectedBrand && filteredBrands.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 scrollbar-thin">
                {filteredBrands.map((b, idx) => {
                  const bName = b.brandName || b.name || b.displayName || b.code || '';
                  if (!bName) return null;
                  return (
                    <div
                      key={b.brandId || b.id || idx}
                      onClick={() => {
                        setSelectedBrand(bName);
                        setShowBrandDropdown(false);
                        setPage(0);
                      }}
                      className="p-2.5 hover:bg-amber-50/60 dark:hover:bg-amber-950/40 cursor-pointer transition-colors flex items-center justify-between"
                    >
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {bName}
                      </span>
                      <CheckCircle2 size={14} className="text-amber-500 opacity-0 hover:opacity-100" />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* --------------------------------------------------------------- */}
          {/* 3. REFRESH & EXPORT EXCEL ACTIONS */}
          {/* --------------------------------------------------------------- */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-transparent select-none hidden lg:block">
              Actions
            </label>
            <div className="flex items-center gap-1.5 h-10">
              <button
                type="button"
                onClick={fetchReportData}
                disabled={loading}
                className="flex items-center justify-center h-10 w-10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-all shadow-2xs shrink-0 cursor-pointer disabled:opacity-50"
                title="Refresh Report Data"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin text-blue-600' : ''} />
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exporting}
                className="flex items-center justify-center gap-1.5 h-10 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap cursor-pointer"
              >
                {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                <span>Export Excel</span>
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* =================================================================== */}
      {/* REPORT DATA TABLE SECTION */}
      {/* =================================================================== */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs overflow-hidden flex flex-col">
        
        {loading ? (
          <div className="py-24 text-center text-slate-400 space-y-3 flex-1 flex flex-col justify-center">
            <RefreshCw className="animate-spin text-blue-600 mx-auto" size={32} />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {viewAll ? 'Fetching all products...' : 'Fetching stock status report data...'}
            </p>
          </div>
        ) : error ? (
          <div className="py-20 text-center text-red-500 space-y-3 px-4 flex-1 flex flex-col justify-center">
            <AlertCircle size={36} className="mx-auto text-red-500" />
            <p className="text-xs font-bold text-red-700 dark:text-red-400">{error}</p>
            <button
              onClick={fetchReportData}
              className="px-4 py-2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold border border-red-200 dark:border-red-900 hover:bg-red-100 cursor-pointer"
            >
              Retry Request
            </button>
          </div>
        ) : processedData.length === 0 ? (
          <div className="py-24 text-center text-slate-400 space-y-2 flex-1 flex flex-col justify-center">
            <Boxes size={40} className="mx-auto text-slate-300 dark:text-slate-700" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              No stock status records found
            </p>
            <p className="text-[11px] text-slate-400">
              Try clearing selected product/brand filters or choosing another view mode.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto overflow-y-auto scrollbar-thin">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shadow-2xs">
                <tr className="bg-slate-50 dark:bg-slate-900 text-[10px] 2xl:text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-tight">
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 whitespace-nowrap cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('productId')}>
                    <div className="flex items-center gap-1">
                      <span>ID</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 whitespace-nowrap cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('productCode')}>
                    <div className="flex items-center gap-1">
                      <span>Code / SKU</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 min-w-[160px] cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('productName')}>
                    <div className="flex items-center gap-1">
                      <span>Product Name</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('brand')}>
                    <div className="flex items-center gap-1">
                      <span>Brand</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 text-right cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('availableQty')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Avail. Qty</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 text-right cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('averageCourierPrice')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Avg Courier</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 text-right cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('purchasePrice')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Orig. Cost</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 text-right cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('originalValue')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Orig. Value</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 text-right cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('purchaseCost')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Latest Cost</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  <th className="py-2 px-2 2xl:py-2.5 2xl:px-3 text-right cursor-pointer hover:text-slate-800 dark:hover:text-white" onClick={() => handleSort('stockValue')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Latest Value</span>
                      <ArrowUpDown size={11} />
                    </div>
                  </th>
                  {/* Sticky Action Column for View Icon */}
                  <th className="sticky right-0 z-20 bg-slate-50 dark:bg-slate-900 py-2 px-2 2xl:py-2.5 2xl:px-3 whitespace-nowrap text-center border-l border-slate-100 dark:border-slate-800">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                {processedData.map((row) => {
                  const purchasePriceVal = row.purchasePrice ?? row.originalCost;
                  const purchaseCostVal = row.purchaseCost ?? row.latestCost;
                  const stockValueVal = row.stockValue ?? row.latestValue;
                  const originalValueVal =
                    row.originalValue !== undefined && row.originalValue !== null
                      ? row.originalValue
                      : purchasePriceVal !== undefined && purchasePriceVal !== null
                      ? Number(purchasePriceVal) * Number(row.availableQty || 0)
                      : stockValueVal;

                  return (
                    <tr
                      key={row.productId}
                      className="group hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors text-slate-800 dark:text-slate-200"
                    >
                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 font-mono font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        #{row.productId}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 font-mono text-[10px] 2xl:text-[11px] font-bold whitespace-nowrap">
                        {row.productCode ? (
                          <span className="px-1.5 2xl:px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 whitespace-nowrap">
                            {row.productCode}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">N/A</span>
                        )}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 font-bold text-slate-900 dark:text-slate-100 min-w-[160px] max-w-[230px] 2xl:max-w-[320px] whitespace-normal leading-snug" title={row.productName}>
                        <span className="line-clamp-2">{row.productName}</span>
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 whitespace-nowrap">
                        {row.brand ? (
                          <span className="px-1.5 2xl:px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/50 whitespace-nowrap">
                            {row.brand}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Unbranded</span>
                        )}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 text-right whitespace-nowrap">
                        <span className={`px-1.5 2xl:px-2 py-0.5 rounded-full font-bold text-[11px] 2xl:text-xs ${
                          Number(row.availableQty) > 0 
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-900/50'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200/60 dark:border-slate-700'
                        }`}>
                          {row.availableQty}
                        </span>
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrency(row.averageCourierPrice)}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrency(purchasePriceVal)}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatCurrency(originalValueVal)}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrency(purchaseCostVal)}
                      </td>

                      <td className="py-1.5 px-2 2xl:py-2 2xl:px-3 text-right font-mono font-bold text-violet-700 dark:text-violet-300 whitespace-nowrap">
                        {formatCurrency(stockValueVal)}
                      </td>

                      {/* Sticky Action Cell: View Button */}
                      <td className="sticky right-0 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 py-1.5 px-2 2xl:py-2 2xl:px-3 text-center whitespace-nowrap border-l border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => handleViewProduct(row)}
                          className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/60 dark:hover:bg-blue-900/80 text-blue-700 dark:text-blue-300 font-bold text-[11px] shadow-2xs transition-all cursor-pointer"
                          title={`View full stock report details for ${row.productName}`}
                        >
                          <Eye size={13} />
                          <span className="hidden 2xl:inline">View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* =================================================================== */}
        {/* PAGINATION / VIEW FOOTER BAR */}
        {/* =================================================================== */}
        <div className="p-2.5 2xl:p-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 2xl:gap-3 text-xs bg-slate-50/50 dark:bg-slate-900/20 shrink-0">
          <div className="text-slate-500 dark:text-slate-400 font-medium">
            {viewAll ? (
              <span>Showing <span className="font-bold text-blue-600 dark:text-blue-400">All {reportData.length} Products</span></span>
            ) : (
              <span>Showing page <span className="font-bold text-slate-800 dark:text-slate-100">{page + 1}</span> ({reportData.length} records loaded)</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Rows Per Page Selector */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Rows per page:</span>
              <select
                value={viewAll ? 'ALL' : size}
                onChange={(e) => {
                  if (e.target.value === 'ALL') {
                    setViewAll(true);
                  } else {
                    setViewAll(false);
                    setSize(Number(e.target.value));
                  }
                  setPage(0);
                }}
                className="h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer text-slate-800 dark:text-slate-200 shadow-2xs"
              >
                <option value={10}>10 rows</option>
                <option value={20}>20 rows</option>
                <option value={50}>50 rows</option>
                <option value={100}>100 rows</option>
                <option value="ALL">✨ All Products</option>
              </select>
            </div>

            {!viewAll && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  disabled={page === 0 || loading}
                  className="flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-xl font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  <ChevronLeft size={16} /> Previous
                </button>

                <span className="px-3 py-1 bg-slate-200/60 dark:bg-slate-800 rounded-lg font-bold font-mono text-slate-700 dark:text-slate-300">
                  Page {page + 1}
                </span>

                <button
                  onClick={() => setPage((prev) => prev + 1)}
                  disabled={!hasNextPage || loading}
                  className="flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-xl font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* =================================================================== */}
      {/* PRODUCT FULL DETAILS POPUP MODAL */}
      {/* =================================================================== */}
      {showDetailModal && selectedViewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-slate-50/50 dark:bg-slate-800 gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20 shrink-0 mt-0.5">
                  <Package size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1" title={selectedViewProduct.productName}>
                    {selectedViewProduct.productName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
                      ID: #{selectedViewProduct.productId}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                      SKU: {selectedViewProduct.productCode}
                    </span>
                    {selectedViewProduct.productBlockStatus === 'BLOCKED' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300 border border-red-300 dark:border-red-800">
                        <ShieldAlert size={12} />
                        BLOCKED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                        <ShieldCheck size={12} />
                        ACTIVE
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {loadingDetail && (
                  <div className="flex items-center gap-1 text-[11px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/60 px-2 py-1 rounded-lg">
                    <Loader2 size={13} className="animate-spin" />
                    <span>Syncing...</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body: Organized Detail Sections */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-thin text-xs">
              
              {/* Section 1: Inventory & Stock */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-bold border-b border-slate-200/60 dark:border-slate-800 pb-2">
                  <Boxes size={15} className="text-emerald-600 dark:text-emerald-400" />
                  <span className="uppercase tracking-wider text-[11px]">Inventory & Stock Status</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Available Qty</span>
                    <span className={`text-base font-extrabold ${Number(selectedViewProduct.availableQty) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {Number(selectedViewProduct.availableQty).toLocaleString('en-IN')} units
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Stock Value</span>
                    <span className="text-base font-extrabold text-violet-700 dark:text-violet-300">
                      {formatCurrency(selectedViewProduct.stockValue)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Pending Stock</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.pendingStock || 'N/A'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Open Stock Uploaded</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.openStockUploaded || 'NO'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Reorder Low Qty</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.reorderLowQty !== null && selectedViewProduct.reorderLowQty !== undefined ? selectedViewProduct.reorderLowQty : 'N/A'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Reorder High Qty</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.reorderHighQty !== null && selectedViewProduct.reorderHighQty !== undefined ? selectedViewProduct.reorderHighQty : 'N/A'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 sm:col-span-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Last Purchase Date</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.lastPurchaseDate ? selectedViewProduct.lastPurchaseDate : 'No recorded date'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Financials & Pricing */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-bold border-b border-slate-200/60 dark:border-slate-800 pb-2">
                  <DollarSign size={15} className="text-indigo-600 dark:text-indigo-400" />
                  <span className="uppercase tracking-wider text-[11px]">Pricing, Costs & Taxes</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Purchase Price (Tax Excl)</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      {formatCurrency(selectedViewProduct.purchasePrice)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Purchase Cost (Landed)</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      {formatCurrency(selectedViewProduct.purchaseCost)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Maximum Retail Price (MRP)</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(selectedViewProduct.mrp)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Avg Courier Price</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      {formatCurrency(selectedViewProduct.averageCourierPrice)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Tax Percentage</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.taxPercentage ? `${selectedViewProduct.taxPercentage}%` : '0.00%'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">HSN Code</span>
                    <span className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.hsnCode || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 3: Categories & Brand Information */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-bold border-b border-slate-200/60 dark:border-slate-800 pb-2">
                  <Tag size={15} className="text-amber-600 dark:text-amber-400" />
                  <span className="uppercase tracking-wider text-[11px]">Categorization & Hierarchy</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Brand</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.brand || 'Unbranded'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Primary Category</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.primaryCategory || 'N/A'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Sub Category</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.subCategory || 'N/A'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Sub-Sub Category</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.subSubCategory || 'N/A'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Parent Product Code</span>
                    <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.parentProductCode || 'NIL'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Supplier Product Code</span>
                    <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedViewProduct.supplierProductCode || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 4: Shipping, Dimensions & Velocity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Logistics */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-800/40 space-y-3">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-bold border-b border-slate-200/60 dark:border-slate-800 pb-2">
                    <Truck size={15} className="text-blue-600 dark:text-blue-400" />
                    <span className="uppercase tracking-wider text-[11px]">Logistics & Dimensions</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 font-medium">Preferred Shipment Mode:</span>
                      <span className="px-2 py-0.5 rounded-md font-extrabold text-[10px] bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                        {selectedViewProduct.preferredShipmentMode || 'N/A'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 font-medium">Dimensions (L × W × H):</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {selectedViewProduct.dimensions ? `${selectedViewProduct.dimensions} cm` : 'N/A'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 font-medium">Volumetric Weight:</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {selectedViewProduct.volumetricWeight ? `${selectedViewProduct.volumetricWeight} kg` : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Velocity */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-800/40 space-y-3">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-bold border-b border-slate-200/60 dark:border-slate-800 pb-2">
                    <TrendingUp size={15} className="text-violet-600 dark:text-violet-400" />
                    <span className="uppercase tracking-wider text-[11px]">Demand & Order Trends</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Orders (10 Days)</span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {selectedViewProduct.orders10d || 'N/A'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Orders (15 Days)</span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {selectedViewProduct.orders15d || 'N/A'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Orders (20 Days)</span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {selectedViewProduct.orders20d || 'N/A'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Orders (30 Days)</span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {selectedViewProduct.orders30d || 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
