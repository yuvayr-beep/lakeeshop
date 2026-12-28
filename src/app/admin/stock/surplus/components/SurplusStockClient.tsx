'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PackagePlus,
  MapPin,
  Search,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  UploadCloud,
  Download,
  FileSpreadsheet,
  RotateCcw,
  X,
  Check,
  ChevronDown,
  Layers,
  Copy,
  Package,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  surplusStockService,
  ActiveStockLocation,
  SurplusProductSearchItem,
  SurplusStockResultItem,
  SurplusBulkUploadData,
} from '@/services/surplusStock.service';

type SurplusMode = 'single' | 'bulk';

const resolveProductSku = (p: SurplusProductSearchItem): string => {
  return p.defaultSku || p.sku || p.productCode || '';
};

export default function SurplusStockClient() {
  const [activeTab, setActiveTab] = useState<SurplusMode>('single');

  // --------------------------------------------------------------------------
  // Single Entry State
  // --------------------------------------------------------------------------
  const [locations, setLocations] = useState<ActiveStockLocation[]>([]);
  const [loadingLocations, setLoadingLocations] = useState<boolean>(true);
  const [selectedLocation, setSelectedLocation] = useState<ActiveStockLocation | null>(null);
  const [locationSearch, setLocationSearch] = useState<string>('');
  const [locationDropdownOpen, setLocationDropdownOpen] = useState<boolean>(false);
  const locationDropdownRef = useRef<HTMLDivElement>(null);

  // Product Search Dropdown State (strictly triggers API at >= 3 chars)
  const [productQuery, setProductQuery] = useState<string>('');
  const [productResults, setProductResults] = useState<SurplusProductSearchItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [productDropdownOpen, setProductDropdownOpen] = useState<boolean>(false);
  const [selectedProduct, setSelectedProduct] = useState<{
    id: number;
    sku: string;
    name: string;
    brandName?: string | null;
  } | null>(null);
  const productDropdownRef = useRef<HTMLDivElement>(null);

  // Quantity & Remarks (purchaseCost is intentionally omitted)
  const [quantity, setQuantity] = useState<string>('1');
  const [remarks, setRemarks] = useState<string>('');
  const [submittingSingle, setSubmittingSingle] = useState<boolean>(false);
  const [singleResult, setSingleResult] = useState<SurplusStockResultItem | null>(null);

  // --------------------------------------------------------------------------
  // Bulk Upload State
  // --------------------------------------------------------------------------
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingBulk, setUploadingBulk] = useState<boolean>(false);
  const [bulkResult, setBulkResult] = useState<SurplusBulkUploadData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Load Active Locations on mount
  const fetchLocations = async () => {
    setLoadingLocations(true);
    try {
      const list = await surplusStockService.getActiveLocations();
      setLocations(list);
    } catch (err: any) {
      console.error('Failed to fetch active locations:', err);
      toast.error(err?.response?.data?.message || 'Failed to load active warehouse locations.');
    } finally {
      setLoadingLocations(false);
    }
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  // Click-outside handlers for dropdowns
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        locationDropdownRef.current &&
        !locationDropdownRef.current.contains(e.target as Node)
      ) {
        setLocationDropdownOpen(false);
      }
      if (
        productDropdownRef.current &&
        !productDropdownRef.current.contains(e.target as Node)
      ) {
        setProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Filtered locations for location dropdown
  const filteredLocations = useMemo(() => {
    const q = locationSearch.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter((loc) => {
      const haystack = [
        loc.locationCode,
        loc.warehouseName,
        loc.zoneName,
        loc.rackNo,
        loc.shelfNo,
        loc.binNo,
        loc.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [locations, locationSearch]);

  // Debounced Product Search: ONLY executes API call after typing at least 3 characters
  useEffect(() => {
    if (!productDropdownOpen) return;

    const trimmed = productQuery.trim();
    // Skip re-searching if input still matches already selected product label
    if (
      selectedProduct &&
      (trimmed === selectedProduct.name || trimmed === selectedProduct.sku)
    ) {
      return;
    }

    if (trimmed.length < 3) {
      setProductResults([]);
      setLoadingProducts(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const items = await surplusStockService.searchProducts(trimmed);
        if (!cancelled) {
          setProductResults(items);
        }
      } catch (err) {
        console.error('Product search error:', err);
        if (!cancelled) {
          setProductResults([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingProducts(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [productQuery, productDropdownOpen, selectedProduct]);

  const handleSelectLocation = (loc: ActiveStockLocation) => {
    setSelectedLocation(loc);
    setLocationSearch(
      `${loc.locationCode}${loc.warehouseName ? ` — ${loc.warehouseName}` : ''}`
    );
    setLocationDropdownOpen(false);
  };

  const handleClearLocation = () => {
    setSelectedLocation(null);
    setLocationSearch('');
  };

  const handleSelectProduct = (item: SurplusProductSearchItem) => {
    const sku = resolveProductSku(item);
    const name = item.baseProductName || sku || `Product #${item.id}`;
    setSelectedProduct({
      id: item.id,
      sku,
      name,
      brandName: item.brandName,
    });
    setProductQuery(name);
    setProductDropdownOpen(false);
  };

  const handleClearProduct = () => {
    setSelectedProduct(null);
    setProductQuery('');
    setProductResults([]);
  };

  const handleResetSingle = () => {
    handleClearLocation();
    handleClearProduct();
    setQuantity('1');
    setRemarks('');
    setSingleResult(null);
  };

  const handleSubmitSingle = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedLocation) {
      toast.warning('Please select a warehouse location.');
      return;
    }
    if (!selectedProduct || !selectedProduct.id) {
      toast.warning('Please search and select a product.');
      return;
    }
    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0 || !Number.isInteger(parsedQty)) {
      toast.warning('Please enter a valid positive whole number quantity.');
      return;
    }

    setSubmittingSingle(true);
    setSingleResult(null);
    try {
      const res = await surplusStockService.createSurplusStock({
        locationId: selectedLocation.id,
        locationCode: selectedLocation.locationCode,
        productId: selectedProduct.id,
        sku: selectedProduct.sku,
        quantity: parsedQty,
        remarks: remarks.trim(),
      });

      if (res?.success !== false) {
        const resultData = res?.data || null;
        setSingleResult(resultData);
        toast.success(
          resultData?.message ||
            res?.message ||
            `Added ${parsedQty} surplus unit(s) for ${selectedProduct.sku} at ${selectedLocation.locationCode}.`
        );
      } else {
        toast.error(res?.message || 'Failed to add surplus stock.');
      }
    } catch (err: any) {
      console.error('Surplus stock creation error:', err);
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to create surplus stock entry.';
      toast.error(errMsg);
    } finally {
      setSubmittingSingle(false);
    }
  };

  // Bulk Upload Handlers
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const { blob, fileName } = await surplusStockService.downloadTemplate();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
      toast.success(`Downloaded ${fileName}`);
    } catch (err: any) {
      console.error('Template download failed:', err);
      toast.error(err?.message || 'Failed to download surplus stock template.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
      toast.warning('Please choose an Excel (.xlsx / .xls) file to upload.');
      return;
    }

    setUploadingBulk(true);
    setBulkResult(null);
    try {
      const res = await surplusStockService.uploadBulkFile(selectedFile);
      const data: SurplusBulkUploadData = res?.data || {
        totalRows: 0,
        successCount: 0,
        failureCount: 0,
        errors: [],
        results: [],
      };
      setBulkResult(data);

      if (data.failureCount > 0 && data.successCount === 0) {
        toast.error(
          `Processed ${data.totalRows} row(s): 0 succeeded, ${data.failureCount} failed.`
        );
      } else if (data.failureCount > 0) {
        toast.warning(
          `Processed ${data.totalRows} row(s): ${data.successCount} succeeded, ${data.failureCount} failed.`
        );
      } else {
        toast.success(
          `Successfully added surplus stock for ${data.successCount} row(s).`
        );
      }
    } catch (err: any) {
      console.error('Bulk upload error:', err);
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to process bulk surplus stock file.';
      toast.error(errMsg);
    } finally {
      setUploadingBulk(false);
    }
  };

  const handleResetBulk = () => {
    setSelectedFile(null);
    setBulkResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setActiveTab('single')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'single'
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <PackagePlus className="h-4 w-4" />
            <span>Single Surplus Entry</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bulk')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'bulk'
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Bulk Excel Upload</span>
          </button>
        </div>

        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-2">
          {activeTab === 'single'
            ? 'Assign surplus quantity directly to an active location and product SKU'
            : 'Download Excel template, fill surplus rows, and inspect upload summary'}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SINGLE SURPLUS STOCK ENTRY */}
      {/* ===================================================================== */}
      {activeTab === 'single' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSubmitSingle}
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-2xs space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <PackagePlus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Add Surplus Stock Details
                </h2>
              </div>

              <button
                type="button"
                onClick={handleResetSingle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. Warehouse Location Searchable Dropdown */}
              <div className="space-y-1.5 relative" ref={locationDropdownRef}>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Location <span className="text-rose-500">*</span>
                  </label>
                  {selectedLocation && (
                    <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                      ID: {selectedLocation.id} | {selectedLocation.locationCode}
                    </span>
                  )}
                </div>

                <div className="relative flex items-center">
                  <span className="absolute left-3 text-slate-400 pointer-events-none">
                    {loadingLocations ? (
                      <Loader2 size={14} className="animate-spin text-emerald-500" />
                    ) : (
                      <MapPin size={14} />
                    )}
                  </span>

                  <input
                    type="text"
                    value={locationSearch}
                    onChange={(e) => {
                      setLocationSearch(e.target.value);
                      if (selectedLocation) setSelectedLocation(null);
                      setLocationDropdownOpen(true);
                    }}
                    onFocus={() => setLocationDropdownOpen(true)}
                    placeholder={
                      loadingLocations
                        ? 'Loading active locations...'
                        : 'Select or search location code / warehouse...'
                    }
                    className="w-full text-xs font-semibold pl-9 pr-14 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />

                  <div className="absolute right-2.5 flex items-center gap-1">
                    {locationSearch && (
                      <button
                        type="button"
                        onClick={handleClearLocation}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                        title="Clear location"
                      >
                        <X size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLocationDropdownOpen((o) => !o)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>
                </div>

                {locationDropdownOpen && (
                  <div className="absolute left-0 top-full z-50 mt-1 w-full max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
                    {loadingLocations ? (
                      <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                        <Loader2 size={14} className="animate-spin text-emerald-500" />
                        <span>Loading active locations...</span>
                      </div>
                    ) : filteredLocations.length > 0 ? (
                      filteredLocations.map((loc) => {
                        const isSelected = selectedLocation?.id === loc.id;
                        const rackMeta = [
                          loc.rackNo ? `Rack ${loc.rackNo}` : null,
                          loc.shelfNo ? `Shelf ${loc.shelfNo}` : null,
                          loc.binNo ? `Bin ${loc.binNo}` : null,
                        ]
                          .filter(Boolean)
                          .join(' / ');

                        return (
                          <div
                            key={loc.id}
                            onClick={() => handleSelectLocation(loc)}
                            className={`p-2.5 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer flex items-center justify-between text-xs ${
                              isSelected ? 'bg-emerald-50 dark:bg-emerald-950/60 font-bold' : ''
                            }`}
                          >
                            <div className="space-y-0.5 max-w-[88%]">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 dark:text-white">
                                  {loc.locationCode}
                                </span>
                                {loc.warehouseName && (
                                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                    — {loc.warehouseName}
                                  </span>
                                )}
                              </div>
                              {(loc.zoneName || rackMeta || loc.description) && (
                                <div className="text-[10px] text-slate-400 truncate">
                                  {[loc.zoneName, rackMeta, loc.description]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </div>
                              )}
                            </div>
                            {isSelected && (
                              <Check size={14} className="text-emerald-600 shrink-0" />
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400">
                        No active locations matching &ldquo;{locationSearch}&rdquo;.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Product Search Dropdown (searches API only after 3+ chars) */}
              <div className="space-y-1.5 relative" ref={productDropdownRef}>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Product (Search by Name or SKU) <span className="text-rose-500">*</span>
                  </label>
                  {selectedProduct && (
                    <span className="text-[10px] font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md">
                      ID: {selectedProduct.id} | SKU: {selectedProduct.sku}
                    </span>
                  )}
                </div>

                <div className="relative flex items-center">
                  <span className="absolute left-3 text-slate-400 pointer-events-none">
                    {loadingProducts ? (
                      <Loader2 size={14} className="animate-spin text-blue-500" />
                    ) : (
                      <Search size={14} />
                    )}
                  </span>

                  <input
                    type="text"
                    value={productQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProductQuery(val);
                      if (selectedProduct && val !== selectedProduct.name) {
                        setSelectedProduct(null);
                      }
                      setProductDropdownOpen(true);
                    }}
                    onFocus={() => setProductDropdownOpen(true)}
                    placeholder="Type at least 3 characters (Name or SKU)..."
                    className="w-full text-xs font-semibold pl-9 pr-8 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />

                  {productQuery && (
                    <button
                      type="button"
                      onClick={handleClearProduct}
                      className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                      title="Clear product selection"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {productDropdownOpen && (
                  <div className="absolute left-0 top-full z-50 mt-1 w-full max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
                    {loadingProducts ? (
                      <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                        <Loader2 size={14} className="animate-spin text-blue-500" />
                        <span>Searching product catalog...</span>
                      </div>
                    ) : productQuery.trim().length < 3 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Type at least <strong>3 characters</strong> to search products by Name or SKU...
                      </div>
                    ) : productResults.length > 0 ? (
                      productResults.map((item) => {
                        const sku = resolveProductSku(item);
                        const isSelected = selectedProduct?.id === item.id;
                        return (
                          <div
                            key={item.id}
                            onClick={() => handleSelectProduct(item)}
                            className={`p-2.5 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors cursor-pointer flex items-center justify-between text-xs ${
                              isSelected ? 'bg-blue-50 dark:bg-blue-950/60 font-bold' : ''
                            }`}
                          >
                            <div className="space-y-0.5 max-w-[88%]">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {item.baseProductName || sku || `Product #${item.id}`}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                <span>ID: {item.id}</span>
                                <span>•</span>
                                <span>SKU: {sku || 'N/A'}</span>
                                {item.brandName && (
                                  <>
                                    <span>•</span>
                                    <span className="font-sans">{item.brandName}</span>
                                  </>
                                )}
                              </div>
                            </div>
                            {isSelected && <Check size={14} className="text-blue-600 shrink-0" />}
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400">
                        No products found matching &ldquo;{productQuery}&rdquo;.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Quantity */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Quantity <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="Enter surplus quantity..."
                  required
                  className="w-full text-xs font-semibold px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              {/* Selected Summary Read-Only Pill */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Resolved Identifiers
                </label>
                <div className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 min-h-[38px]">
                  <span>
                    Loc:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedLocation
                        ? `${selectedLocation.locationCode} (#${selectedLocation.id})`
                        : '-'}
                    </strong>
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span>
                    SKU:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedProduct
                        ? `${selectedProduct.sku} (#${selectedProduct.id})`
                        : '-'}
                    </strong>
                  </span>
                </div>
              </div>

              {/* 4. Remarks Textarea */}
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Remarks
                </label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter reason or audit notes for surplus stock addition..."
                  className="w-full text-xs font-medium px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="submit"
                disabled={submittingSingle || !selectedLocation || !selectedProduct}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {submittingSingle ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PackagePlus className="h-4 w-4" />
                )}
                <span>Add Surplus Stock</span>
              </button>
            </div>
          </form>

          {/* Single Submission Result Card */}
          {singleResult && (
            <div className="bg-emerald-50/60 dark:bg-emerald-950/20 rounded-3xl border border-emerald-200 dark:border-emerald-800 p-5 space-y-4">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold">
                  Surplus Stock Added Successfully
                </h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60">
                  <span className="text-[11px] text-slate-400 block">SKU</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {singleResult.sku}
                  </strong>
                </div>
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60">
                  <span className="text-[11px] text-slate-400 block">Location</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {singleResult.locationCode} (#{singleResult.locationId})
                  </strong>
                </div>
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60">
                  <span className="text-[11px] text-slate-400 block">Added Quantity</span>
                  <strong className="text-emerald-600 dark:text-emerald-400 text-sm">
                    {singleResult.addedQuantity}
                  </strong>
                </div>
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60">
                  <span className="text-[11px] text-slate-400 block">Created Units</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {singleResult.createdUnitIds?.length ?? 0}
                  </strong>
                </div>
              </div>

              {singleResult.createdUnitIds && singleResult.createdUnitIds.length > 0 && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500 font-semibold mr-1">Created Unit IDs:</span>
                    {singleResult.createdUnitIds.map((uid) => (
                      <span
                        key={uid}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold"
                      >
                        {uid}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(singleResult.createdUnitIds!.join(', '), 'single-uids')
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {copiedKey === 'single-uids' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copy IDs</span>
                  </button>
                </div>
              )}

              {singleResult.message && (
                <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                  {singleResult.message}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: BULK SURPLUS EXCEL UPLOAD */}
      {/* ===================================================================== */}
      {activeTab === 'bulk' && (
        <div className="space-y-5">
          {/* Upload & Template Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Bulk Surplus Stock Upload</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Download the Excel template, populate SKU, Location Code, Quantity &amp; Remarks, then upload.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {downloadingTemplate ? (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                ) : (
                  <Download className="h-4 w-4 text-emerald-600" />
                )}
                <span>Download Template</span>
              </button>
            </div>

            {/* Dropzone / File Input */}
            <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <UploadCloud className="h-6 w-6" />
              </div>

              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {selectedFile ? selectedFile.name : 'Choose surplus_stock_template.xlsx file'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {selectedFile
                    ? `${(selectedFile.size / 1024).toFixed(1)} KB ready to upload`
                    : 'Supports .xlsx / .xls spreadsheets'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedFile(f);
                    setBulkResult(null);
                  }}
                  className="hidden"
                  id="surplus-bulk-file"
                />
                <label
                  htmlFor="surplus-bulk-file"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer transition-colors"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{selectedFile ? 'Change File' : 'Browse Excel File'}</span>
                </label>

                {selectedFile && (
                  <button
                    type="button"
                    onClick={handleResetBulk}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleBulkUpload}
                  disabled={!selectedFile || uploadingBulk}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {uploadingBulk ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UploadCloud className="h-4 w-4" />
                  )}
                  <span>Upload &amp; Process</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bulk Upload Result Summary & Errors */}
          {bulkResult && (
            <div className="space-y-4">
              {/* Compact Inline Summary Strip Matching Theme Style */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                  <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                    <Layers size={16} className="text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Upload Summary
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Package className="h-3.5 w-3.5 text-blue-500" />
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Total Rows:
                    </span>
                    <span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      {bulkResult.totalRows}
                    </span>
                  </div>

                  <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Success Count:
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {bulkResult.successCount}
                    </span>
                  </div>

                  <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

                  <div className="flex items-center gap-1.5">
                    <XCircle className="h-3.5 w-3.5 text-rose-500" />
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Failure Count:
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        bulkResult.failureCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {bulkResult.failureCount}
                    </span>
                  </div>
                </div>
              </div>

              {/* Failed Reasons List */}
              {bulkResult.errors && bulkResult.errors.length > 0 && (
                <div className="bg-rose-50/70 dark:bg-rose-950/30 rounded-3xl border border-rose-200 dark:border-rose-900 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 font-bold text-xs uppercase tracking-wider">
                      <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                      <span>Failed Reasons ({bulkResult.errors.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(bulkResult.errors.join('\n'), 'bulk-errs')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                    >
                      {copiedKey === 'bulk-errs' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>Copy Errors</span>
                    </button>
                  </div>

                  <ul className="space-y-2">
                    {bulkResult.errors.map((errText, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 bg-white dark:bg-slate-900 rounded-xl border border-rose-200/80 dark:border-rose-900/60 px-3.5 py-2.5 text-xs"
                      >
                        <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-mono text-[10px] font-bold shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-rose-800 dark:text-rose-200 font-medium break-all">
                          {errText}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Successful Results Table */}
              {bulkResult.results && bulkResult.results.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Processed Rows ({bulkResult.results.length})
                    </h4>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          <th className="py-3 px-3.5">#</th>
                          <th className="py-3 px-3.5">SKU</th>
                          <th className="py-3 px-3.5">Product ID</th>
                          <th className="py-3 px-3.5">Location</th>
                          <th className="py-3 px-3.5 text-right">Added Qty</th>
                          <th className="py-3 px-3.5">Created Unit IDs</th>
                          <th className="py-3 px-3.5">Message</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {bulkResult.results.map((r, i) => (
                          <tr
                            key={`${r.sku}-${r.locationId}-${i}`}
                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-3 px-3.5 text-slate-400 font-mono">{i + 1}</td>
                            <td className="py-3 px-3.5 font-mono font-bold text-slate-900 dark:text-white">
                              {r.sku}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-slate-600 dark:text-slate-300">
                              {r.productId}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-slate-700 dark:text-slate-200">
                              {r.locationCode} (#{r.locationId})
                            </td>
                            <td className="py-3 px-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {r.addedQuantity}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {r.createdUnitIds && r.createdUnitIds.length > 0
                                ? r.createdUnitIds.join(', ')
                                : '-'}
                            </td>
                            <td className="py-3 px-3.5 text-slate-600 dark:text-slate-300">
                              {r.message || 'Added'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
