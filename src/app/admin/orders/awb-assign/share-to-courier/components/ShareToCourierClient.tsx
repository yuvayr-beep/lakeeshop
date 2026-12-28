'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Truck,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Eye,
  Search,
  X,
  Loader2,
  Package,
  Layers,
  RotateCcw,
  Boxes,
  Filter,
} from 'lucide-react';
import {
  shareToCourierService,
  ShareToCourierConsolidationItem,
  ShareToCourierNdjsonItem,
  ShareToCourierFilterParams,
} from '@/services/shareToCourier.service';
import { toast } from 'sonner';

export const ShareToCourierClient: React.FC = () => {
  // Date Filters (default: 30 days prior to today)
  const today = useMemo(() => new Date(), []);
  const defaultEndDate = useMemo(() => today.toISOString().split('T')[0], [today]);
  const defaultStartDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  }, []);

  const [shipMode, setShipMode] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>(defaultStartDate);
  const [toDate, setToDate] = useState<string>(defaultEndDate);
  // reshipFilter: "ALL" (all separated), "0" (Regular), "1" (Normal Reship), "2" (Bulk Reship)
  const [reshipFilter, setReshipFilter] = useState<string>('ALL');

  // Search filter for consolidation list table
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');

  // Data & Loading States
  const [consolidationList, setConsolidationList] = useState<ShareToCourierConsolidationItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloadingGlobal, setDownloadingGlobal] = useState<boolean>(false);
  const [downloadingMulti, setDownloadingMulti] = useState<boolean>(false);
  const [downloadingRowKey, setDownloadingRowKey] = useState<string | null>(null);

  // Multi-select state
  const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);

  // Modal View States
  const [showViewModal, setShowViewModal] = useState<boolean>(false);
  const [activeCourier, setActiveCourier] = useState<ShareToCourierConsolidationItem | null>(null);
  const [ndjsonItems, setNdjsonItems] = useState<ShareToCourierNdjsonItem[]>([]);
  const [loadingNdjson, setLoadingNdjson] = useState<boolean>(false);
  const [modalSearchQuery, setModalSearchQuery] = useState<string>('');

  // Convert string filter state to ShareToCourierFilterParams
  const getFilterParams = useCallback((): ShareToCourierFilterParams => {
    let reshipVal: (0 | 1 | 2) | null = null;
    let isReshipVal: boolean | null = null;

    if (reshipFilter === '0') {
      reshipVal = 0;
      isReshipVal = false;
    } else if (reshipFilter === '1') {
      reshipVal = 1;
      isReshipVal = true;
    } else if (reshipFilter === '2') {
      reshipVal = 2;
      isReshipVal = true;
    }

    return {
      shipMode: shipMode !== 'ALL' ? shipMode : undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      reshipType: reshipVal,
      r: reshipVal,
      isReship: isReshipVal,
    };
  }, [shipMode, fromDate, toDate, reshipFilter]);

  // Fetch Consolidation List
  const fetchConsolidationData = useCallback(async () => {
    setLoading(true);
    try {
      const filters = getFilterParams();
      const data = await shareToCourierService.getConsolidationList(filters);
      setConsolidationList(data || []);
      // Clear selection on new fetch
      setSelectedRowKeys(new Set());
    } catch (err: any) {
      console.error('Error fetching share to courier consolidation:', err);
      toast.error('Failed to load courier consolidation report.');
      setConsolidationList([]);
    } finally {
      setLoading(false);
    }
  }, [getFilterParams]);

  useEffect(() => {
    fetchConsolidationData();
  }, [fetchConsolidationData]);

  // Client-side Filtered Consolidation List
  const filteredConsolidationList = useMemo(() => {
    if (!tableSearchQuery.trim()) return consolidationList;
    const q = tableSearchQuery.toLowerCase().trim();
    return consolidationList.filter(
      (item) =>
        (item.courierCode && item.courierCode.toLowerCase().includes(q)) ||
        (item.courierServiceName && item.courierServiceName.toLowerCase().includes(q)) ||
        (item.courierName && item.courierName.toLowerCase().includes(q)) ||
        (item.displayName && item.displayName.toLowerCase().includes(q)) ||
        (item.reshipCategory && item.reshipCategory.toLowerCase().includes(q)) ||
        (item.shipMode && item.shipMode.toLowerCase().includes(q))
    );
  }, [consolidationList, tableSearchQuery]);

  // Row Key Helper: compound key using courierServiceId, shipMode, and reshipType
  const getRowKey = useCallback((item: ShareToCourierConsolidationItem) => {
    const reshipVal = item.reshipType !== undefined ? item.reshipType : item.isReship ? 1 : 0;
    return `${item.courierServiceId}_${item.shipMode || ''}_${reshipVal}`;
  }, []);

  // Selected items
  const selectedItems = useMemo(() => {
    return filteredConsolidationList.filter((item) =>
      selectedRowKeys.has(getRowKey(item))
    );
  }, [filteredConsolidationList, selectedRowKeys, getRowKey]);

  const selectedCourierServiceIds = useMemo(() => {
    return Array.from(new Set(selectedItems.map((item) => item.courierServiceId)));
  }, [selectedItems]);

  const isAllSelected = useMemo(() => {
    return (
      filteredConsolidationList.length > 0 &&
      filteredConsolidationList.every((item) =>
        selectedRowKeys.has(getRowKey(item))
      )
    );
  }, [filteredConsolidationList, selectedRowKeys, getRowKey]);

  const isSomeSelected = useMemo(() => {
    return (
      filteredConsolidationList.some((item) =>
        selectedRowKeys.has(getRowKey(item))
      ) && !isAllSelected
    );
  }, [filteredConsolidationList, selectedRowKeys, isAllSelected, getRowKey]);

  // Aggregated Metric Counts across filtered consolidation items
  const metrics = useMemo(() => {
    let regularOrders = 0;
    let reshipOrders = 0;
    let bulkReshipOrders = 0;
    let totalPacks = 0;
    let totalOrders = 0;
    let totalQty = 0;

    filteredConsolidationList.forEach((item) => {
      const orders = Number(item.totalOrders) || 0;
      const packs = Number(item.totalPacks) || orders;
      const qty = Number(item.totalQty) || 0;

      totalOrders += orders;
      totalPacks += packs;
      totalQty += qty;

      if (item.reshipType === 1) {
        reshipOrders += orders;
      } else if (item.reshipType === 2) {
        bulkReshipOrders += orders;
      } else {
        regularOrders += orders;
      }
    });

    return {
      regularOrders,
      reshipOrders,
      bulkReshipOrders,
      totalPacks,
      totalOrders,
      totalQty,
    };
  }, [filteredConsolidationList]);

  // Sync indeterminate property on header checkbox
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isSomeSelected;
    }
  }, [isSomeSelected]);

  // Checkbox handlers
  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedRowKeys(new Set());
    } else {
      const next = new Set<string>();
      filteredConsolidationList.forEach((item) => {
        next.add(getRowKey(item));
      });
      setSelectedRowKeys(next);
    }
  };

  const handleToggleRow = (rowKey: string) => {
    const next = new Set(selectedRowKeys);
    if (next.has(rowKey)) {
      next.delete(rowKey);
    } else {
      next.add(rowKey);
    }
    setSelectedRowKeys(next);
  };

  // Global All Excel Download Handler
  const handleGlobalDownloadExcel = async () => {
    setDownloadingGlobal(true);
    const toastId = toast.loading('Downloading complete Share to Courier Excel report...');

    try {
      const filters = getFilterParams();
      console.log('%c[USER ACTION] Global Download All Clicked', 'color: #10b981; font-weight: bold;', {
        filters,
      });
      await shareToCourierService.downloadExcelReport(filters);
      toast.success('Excel report downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Global Excel download error:', err);
      toast.error(err.message || err.response?.data?.message || 'Failed to download Excel report.', { id: toastId });
    } finally {
      setDownloadingGlobal(false);
    }
  };

  // Bulk Selection Download Handler
  const handleMultiDownloadExcel = async () => {
    if (selectedItems.length === 0) {
      toast.warning('Please select at least one courier using the checkboxes.');
      return;
    }

    setDownloadingMulti(true);
    const toastId = toast.loading(`Preparing Excel export for ${selectedItems.length} selected row(s)...`);

    try {
      const filters = getFilterParams();

      // Check if all selected rows share the same reshipType
      const uniqueReshipTypes = Array.from(
        new Set(selectedItems.map((r) => (r.reshipType !== undefined ? r.reshipType : r.isReship ? 1 : 0)))
      );

      if (uniqueReshipTypes.length === 1) {
        // All rows have same reshipType: pass courierServiceIds and reshipType as single download
        const reshipType = uniqueReshipTypes[0];
        const courierServiceIds = Array.from(new Set(selectedItems.map((r) => r.courierServiceId)));
        
        console.log('%c[USER ACTION] Bulk Download (Uniform ReshipType):', 'color: #3b82f6; font-weight: bold;', {
          courierServiceIds,
          reshipType,
          filters,
        });

        await shareToCourierService.downloadExcelReport(
          filters,
          courierServiceIds,
          reshipType,
          {
            courierName: `${courierServiceIds.length}_couriers`,
          }
        );

        toast.success(`Excel report downloaded for ${selectedItems.length} selected row(s)!`, {
          id: toastId,
        });
      } else {
        // Selected rows span multiple reship categories: download separated Excel files for each category
        console.log('%c[USER ACTION] Bulk Download (Mixed ReshipTypes):', 'color: #8b5cf6; font-weight: bold;', {
          uniqueReshipTypes,
          filters,
        });

        for (const rType of uniqueReshipTypes) {
          const rowsForType = selectedItems.filter(
            (r) => (r.reshipType !== undefined ? r.reshipType : r.isReship ? 1 : 0) === rType
          );
          const courierServiceIds = Array.from(new Set(rowsForType.map((r) => r.courierServiceId)));
          const catLabel = rType === 2 ? 'Bulk_Reship' : rType === 1 ? 'Reship' : 'Regular';

          await shareToCourierService.downloadExcelReport(
            filters,
            courierServiceIds,
            rType,
            {
              courierName: `${courierServiceIds.length}_couriers_${catLabel}`,
            }
          );
        }

        toast.success(
          `Downloaded separated Excel reports for ${uniqueReshipTypes.length} categories (${selectedItems.length} rows)!`,
          { id: toastId }
        );
      }
    } catch (err: any) {
      console.error('Multi-Select Excel download error:', err);
      toast.error(
        err.message || err.response?.data?.message || 'Failed to download Excel report for selected couriers.',
        { id: toastId }
      );
    } finally {
      setDownloadingMulti(false);
    }
  };

  // Individual Excel Download Handler
  const handleRowDownloadExcel = async (
    item: ShareToCourierConsolidationItem,
    rowKey: string,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const effectiveReshipType = item.reshipType !== undefined ? item.reshipType : item.isReship ? 1 : 0;
    const displayName = item.displayName || item.courierServiceName || item.courierName || item.courierCode;

    console.log('%c[USER ACTION] Single Row Download Clicked', 'color: #3b82f6; font-weight: bold;', {
      courierServiceId: item.courierServiceId,
      courierCode: item.courierCode,
      courierName: item.courierName,
      courierServiceName: item.courierServiceName,
      shipMode: item.shipMode,
      reshipType: effectiveReshipType,
      reshipCategory: item.reshipCategory,
    });

    setDownloadingRowKey(rowKey);
    const toastId = toast.loading(`Downloading Excel report for ${displayName}...`);

    try {
      const filters = getFilterParams();
      const rowFilters = {
        ...filters,
        shipMode: filters.shipMode || (item.shipMode && item.shipMode !== 'ALL' ? item.shipMode : undefined),
      };

      await shareToCourierService.downloadExcelReport(
        rowFilters,
        item.courierServiceId,
        effectiveReshipType,
        item
      );
      toast.success(`Downloaded Excel report for ${displayName}!`, { id: toastId });
    } catch (err: any) {
      console.error('Individual Excel download error:', err);
      toast.error(
        err.message || err.response?.data?.message || 'Failed to download courier Excel report.',
        { id: toastId }
      );
    } finally {
      setDownloadingRowKey(null);
    }
  };

  // Individual View Handler (NDJSON Stream)
  const handleRowViewNdjson = async (item: ShareToCourierConsolidationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const effectiveReshipType = item.reshipType !== undefined ? item.reshipType : item.isReship ? 1 : 0;

    console.log('%c[USER ACTION] View Clicked', 'color: #8b5cf6; font-weight: bold;', {
      courierServiceId: item.courierServiceId,
      courierCode: item.courierCode,
      courierServiceName: item.courierServiceName,
      shipMode: item.shipMode,
      reshipType: effectiveReshipType,
    });

    setActiveCourier(item);
    setShowViewModal(true);
    setLoadingNdjson(true);
    setNdjsonItems([]);
    setModalSearchQuery('');

    try {
      const filters = getFilterParams();
      const rowFilters = {
        ...filters,
        shipMode: filters.shipMode || (item.shipMode && item.shipMode !== 'ALL' ? item.shipMode : undefined),
      };
      const items = await shareToCourierService.getIndividualNdjsonView(
        item.courierServiceId,
        rowFilters,
        effectiveReshipType
      );
      setNdjsonItems(items || []);
    } catch (err: any) {
      console.error('Individual NDJSON view error:', err);
      toast.error('Failed to load courier execution preview items.');
      setNdjsonItems([]);
    } finally {
      setLoadingNdjson(false);
    }
  };

  // Client-side Filtered NDJSON Modal List
  const filteredNdjsonItems = useMemo(() => {
    if (!modalSearchQuery.trim()) return ndjsonItems;
    const q = modalSearchQuery.toLowerCase().trim();
    return ndjsonItems.filter(
      (item) =>
        (item.city && item.city.toLowerCase().includes(q)) ||
        (item.pincode && item.pincode.toLowerCase().includes(q)) ||
        (item.mobile && item.mobile.toLowerCase().includes(q)) ||
        (item.packRefNo && item.packRefNo.toLowerCase().includes(q)) ||
        (item.orderRefNo && item.orderRefNo.toLowerCase().includes(q)) ||
        (item.clientName && item.clientName.toLowerCase().includes(q))
    );
  }, [ndjsonItems, modalSearchQuery]);

  // Reset Filters
  const handleClearFilters = () => {
    setShipMode('ALL');
    setReshipFilter('ALL');
    setTableSearchQuery('');
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-4">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS - TEMPLATE FORMAT) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        
        {/* Top Header: Inline Summary Statistics Bar matching current-status template */}
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Share to Courier
              </h3>
            </div>

            {/* Stat 1: Total Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {metrics.totalOrders.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 2: Regular */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-slate-600 dark:text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Regular:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {metrics.regularOrders.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 3: Normal Reship */}
            <div className="flex items-center gap-1.5 shrink-0">
              <RotateCcw size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Normal Reship:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {metrics.reshipOrders.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 4: Bulk Reship */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Bulk Reship:</span>
              <span className="font-bold text-[#991b1b] dark:text-purple-300">
                {metrics.bulkReshipOrders.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 5: Total Packs */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Truck size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Packs:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {metrics.totalPacks.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {(shipMode !== 'ALL' || reshipFilter !== 'ALL' || tableSearchQuery) && (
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

        {/* Filter Controls Row */}
        <div className="flex flex-wrap items-end gap-3 pt-1">
          {/* 1. Ship Mode Dropdown (SYSTEM removed) */}
          <div className="w-[120px] space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              Ship Mode
            </label>
            <select
              value={shipMode}
              onChange={(e) => setShipMode(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all cursor-pointer"
            >
              <option value="ALL">All Modes</option>
              <option value="DP">DP</option>
              <option value="SURFACE">SURFACE</option>
            </select>
          </div>

          {/* 2. From Date */}
          <div className="w-[140px] space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all"
            />
          </div>

          {/* 3. To Date */}
          <div className="w-[140px] space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all"
            />
          </div>

          {/* 4. Reship Category Dropdown (without brackets) */}
          <div className="w-[150px] space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              Reship Category
            </label>
            <select
              value={reshipFilter}
              onChange={(e) => setReshipFilter(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              <option value="0">Regular</option>
              <option value="1">Normal Reship</option>
              <option value="2">Bulk Reship</option>
            </select>
          </div>

          {/* 5. Search Courier Filter */}
          <div className="flex-1 min-w-[180px] space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              Search Courier / Code
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Filter name, code..."
                value={tableSearchQuery}
                onChange={(e) => setTableSearchQuery(e.target.value)}
                className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-medium transition-all"
              />
            </div>
          </div>

          {/* Actions: Refresh and Download All Excel */}
          <div className="flex items-center gap-1.5 h-10 shrink-0">
            <button
              type="button"
              onClick={fetchConsolidationData}
              disabled={loading}
              className="flex items-center justify-center h-10 w-10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-all shadow-2xs shrink-0 cursor-pointer disabled:opacity-50"
              title="Refresh courier consolidation list"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-blue-600' : ''} />
            </button>

            <button
              type="button"
              onClick={handleGlobalDownloadExcel}
              disabled={downloadingGlobal}
              className="flex items-center justify-center gap-1.5 h-10 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-600/50 text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              title="Download consolidated Excel report for all couriers"
            >
              {downloadingGlobal ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={15} />
              )}
              <span>Download All Excel</span>
            </button>
          </div>
        </div>

      </div>

      {/* Selected Items Floating Context Bar */}
      {selectedItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200 animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
              {selectedItems.length}
            </span>
            <span className="font-semibold">
              {selectedItems.length} row{selectedItems.length > 1 ? 's' : ''} selected
              {selectedCourierServiceIds.length !== selectedItems.length
                ? ` across ${selectedCourierServiceIds.length} courier service${selectedCourierServiceIds.length > 1 ? 's' : ''}`
                : ''}
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-[11px] text-slate-600 dark:text-slate-400">
              Service IDs:{' '}
              <code className="font-mono font-bold text-blue-700 dark:text-blue-300">
                {selectedCourierServiceIds.join(', ')}
              </code>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleMultiDownloadExcel}
              disabled={downloadingMulti}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {downloadingMulti ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Download Selected Excel
            </button>
            <button
              type="button"
              onClick={() => setSelectedRowKeys(new Set())}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* REPORT DATA TABLE SECTION (TEMPLATE FORMAT) */}
      {/* =================================================================== */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs overflow-hidden flex flex-col">
        {loading ? (
          <div className="py-24 text-center text-slate-400 space-y-3 flex-1 flex flex-col justify-center">
            <Loader2 className="animate-spin text-blue-600 mx-auto" size={32} />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Loading courier consolidation report...
            </p>
          </div>
        ) : filteredConsolidationList.length === 0 ? (
          <div className="py-24 text-center text-slate-400 space-y-2 flex-1 flex flex-col justify-center">
            <Truck size={40} className="mx-auto text-slate-300 dark:text-slate-700" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              No courier consolidation records found
            </p>
            <p className="text-[11px] text-slate-400">
              Try adjusting date range, ship mode, or reship category filters above to view courier assignment metrics.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto overflow-y-auto scrollbar-thin">
            <table className="w-full text-left border-collapse text-xs min-w-full whitespace-nowrap">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shadow-2xs">
                <tr className="bg-slate-50 dark:bg-slate-900 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {/* Multi-select Header Checkbox */}
                  <th className="py-2.5 px-3 w-10 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleToggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                      title={isAllSelected ? 'Deselect all rows' : 'Select all visible rows'}
                    />
                  </th>
                  <th className="py-2.5 px-3 w-12 text-center">#</th>
                  <th className="py-2.5 px-4 w-28">Courier Code</th>
                  <th className="py-2.5 px-4">Courier Name / Service</th>
                  <th className="py-2.5 px-3 text-center w-32">Reship Category</th>
                  <th className="py-2.5 px-3 text-center w-28">Ship Mode</th>
                  <th className="py-2.5 px-3 text-right w-24">Packs</th>
                  <th className="py-2.5 px-4 text-right w-28">Total Orders</th>
                  <th className="py-2.5 px-4 text-center w-36">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium whitespace-nowrap">
                {filteredConsolidationList.map((item, idx) => {
                  const rowKey = getRowKey(item);
                  const isSelected = selectedRowKeys.has(rowKey);
                  const isDownloadingThisRow = downloadingRowKey === rowKey;

                  const reshipType = item.reshipType !== undefined ? item.reshipType : item.isReship ? 1 : 0;
                  const isNormalReship = reshipType === 1;
                  const isBulkReship = reshipType === 2;

                  // Display Name handling
                  const displayName =
                    item.displayName ||
                    (item.courierName
                      ? `${item.courierName}${isBulkReship ? ' Bulk Reship' : isNormalReship ? ' Reship' : ''}`
                      : item.courierServiceName);

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => handleToggleRow(rowKey)}
                      className={`transition-colors cursor-pointer text-slate-800 dark:text-slate-200 whitespace-nowrap ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-50/90 dark:hover:bg-blue-950/60'
                          : isBulkReship
                          ? 'hover:bg-purple-50/40 dark:hover:bg-purple-950/30'
                          : isNormalReship
                          ? 'hover:bg-rose-50/40 dark:hover:bg-rose-950/30'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Row Checkbox */}
                      <td
                        className="py-2.5 px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(rowKey)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-extrabold text-blue-600 dark:text-blue-400">
                        {item.courierCode}
                      </td>

                      {/* Courier Name Column with Distinct Reship Styling */}
                      <td className="py-2.5 px-4">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`text-xs ${
                              isBulkReship
                                ? 'text-[#991b1b] dark:text-rose-300 font-extrabold'
                                : isNormalReship
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-slate-900 dark:text-white font-bold'
                            }`}
                          >
                            {displayName}
                          </span>
                          {item.courierServiceName &&
                            item.courierServiceName !== displayName && (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                                {item.courierServiceName}
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Reship Category Badge Column */}
                      <td className="py-2.5 px-3 text-center">
                        {isBulkReship ? (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                            <Boxes className="h-3 w-3 text-[#991b1b] dark:text-purple-400" />
                            Bulk Reship
                          </span>
                        ) : isNormalReship ? (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                            <RotateCcw className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                            Normal Reship
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            <Layers className="h-3 w-3 text-slate-500" />
                            Regular
                          </span>
                        )}
                      </td>

                      {/* Ship Mode */}
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60">
                          {item.shipMode}
                        </span>
                      </td>

                      {/* Total Packs */}
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-600 dark:text-slate-300">
                        {(item.totalPacks ?? item.totalOrders).toLocaleString('en-IN')}
                      </td>

                      {/* Total Orders */}
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                            isBulkReship
                              ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-900'
                              : isNormalReship
                              ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900'
                              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900'
                          }`}
                        >
                          {item.totalOrders.toLocaleString('en-IN')}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-2">
                          {/* Individual Download Button */}
                          <button
                            type="button"
                            disabled={isDownloadingThisRow}
                            onClick={(e) => handleRowDownloadExcel(item, rowKey, e)}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/80 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs disabled:opacity-50"
                            title={`Download Excel report for ${displayName}`}
                          >
                            {isDownloadingThisRow ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            <span>Download</span>
                          </button>

                          {/* Individual View Button */}
                          <button
                            type="button"
                            onClick={(e) => handleRowViewNdjson(item, e)}
                            className="px-2.5 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/80 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="View execution NDJSON stream details in popup modal"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* =================================================================== */}
        {/* SUMMARY / FOOTER BAR MATCHING TEMPLATE */}
        {/* =================================================================== */}
        <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-slate-50/50 dark:bg-slate-900/20 shrink-0">
          <div className="text-slate-500 dark:text-slate-400 font-medium">
            Showing <span className="font-bold text-blue-600 dark:text-blue-400">{filteredConsolidationList.length} Couriers</span> ({metrics.totalOrders.toLocaleString('en-IN')} total orders)
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold">
              <span>Total Packs:</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {metrics.totalPacks.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold">
              <span>Total Orders:</span>
              <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 text-xs font-extrabold shadow-2xs border border-blue-200 dark:border-blue-800">
                {metrics.totalOrders.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* =================================================================== */}
      {/* INDIVIDUAL VIEW POPUP MODAL (NDJSON PREVIEW DATA) */}
      {/* =================================================================== */}
      {showViewModal && activeCourier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20">
                  <Truck size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{activeCourier.displayName || activeCourier.courierServiceName}</span>
                    <span className="font-mono text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-900">
                      {activeCourier.courierCode}
                    </span>
                    {activeCourier.reshipType === 2 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                        Bulk Reship
                      </span>
                    ) : activeCourier.reshipType === 1 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                        Normal Reship
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        Regular
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                    Execution item details preview parsed from NDJSON stream &bull; Ship Mode: {activeCourier.shipMode}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowViewModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Sub-Bar Search & Count */}
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {filteredNdjsonItems.length} record(s) loaded
                </span>
                {ndjsonItems.length !== filteredNdjsonItems.length && (
                  <span className="text-[11px] font-semibold text-slate-400">
                    (filtered from {ndjsonItems.length})
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter City, Pincode, Mobile..."
                  value={modalSearchQuery}
                  onChange={(e) => setModalSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white transition-all focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Modal Body Table */}
            <div className="flex-1 overflow-y-auto p-5 scrollbar-thin">
              {loadingNdjson ? (
                <div className="py-20 text-center text-slate-500 dark:text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400" />
                    <span className="font-semibold text-xs">Streaming NDJSON execution records...</span>
                  </div>
                </div>
              ) : filteredNdjsonItems.length === 0 ? (
                <div className="py-20 text-center text-slate-400 dark:text-slate-500">
                  <Package className="h-9 w-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                  <span className="font-bold text-xs text-slate-600 dark:text-slate-400">No execution records found</span>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[750px]">
                      <thead>
                        <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          <th className="py-3 px-3 w-10 text-center">#</th>
                          <th className="py-3 px-3">City & Pincode</th>
                          <th className="py-3 px-3">Mobile Contact</th>
                          <th className="py-3 px-3 text-right">Weight (g)</th>
                          <th className="py-3 px-3 text-right">Rate (₹)</th>
                          <th className="py-3 px-3 text-center">Dimensions (L×B×H)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                        {filteredNdjsonItems.map((row, idx) => {
                          const modalRowKey = row.packRefNo
                            ? `${row.packRefNo}_${idx}`
                            : `ndjson_${idx}`;
                          return (
                            <tr key={modalRowKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                              <td className="py-3 px-3 text-center font-semibold text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                                <div>{row.city || 'N/A'}</div>
                                <div className="font-mono text-[11px] text-slate-400 font-bold">
                                  {row.pincode || 'N/A'}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                                <div>{row.mobile || 'N/A'}</div>
                                {row.alternateMobile && (
                                  <div className="text-[11px] text-slate-400">Alt: {row.alternateMobile}</div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                                {row.weight !== undefined && row.weight !== null ? `${row.weight.toLocaleString('en-IN')} g` : 'N/A'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {row.rate !== undefined && row.rate !== null ? `₹${row.rate.toLocaleString('en-IN')}` : 'N/A'}
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {row.length ?? 0} × {row.breadth ?? 0} × {row.height ?? 0}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowViewModal(false)}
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
};
