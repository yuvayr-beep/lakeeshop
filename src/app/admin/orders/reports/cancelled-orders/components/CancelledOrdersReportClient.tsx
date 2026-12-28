'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  XCircle,
  Search,
  Filter,
  Download,
  RefreshCw,
  Loader2,
  Calendar,
  Building2,
  Package,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  Clock,
  Phone,
  User,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { cancelledOrdersService } from '@/services/cancelledOrders.service';
import { CancelledOrderItem } from '@/types/cancelledOrders';

// Helper to format date YYYY-MM-DD
const formatDateIso = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper for Indian Currency formatting
const formatCurrency = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || isNaN(amount)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
};

export function CancelledOrdersReportClient() {
  // Default to 1st of current month up to today
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return formatDateIso(firstDay);
  });
  const [dateTo, setDateTo] = useState<string>(() => {
    return formatDateIso(new Date());
  });

  // State
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [orders, setOrders] = useState<CancelledOrderItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [selectedShipMode, setSelectedShipMode] = useState<string>('ALL');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Copy helper
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Fetch Report Data
  const fetchCancelledOrders = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      toast.warning('Please select both From and To dates.');
      return;
    }

    setLoading(true);
    try {
      const data = await cancelledOrdersService.getCancelledOrders({
        orderDateFrom: dateFrom,
        orderDateTo: dateTo,
      });

      setOrders(data || []);
      setCurrentPage(1);

      if (!data || data.length === 0) {
        toast.info(`No cancelled orders found between ${dateFrom} and ${dateTo}.`);
      } else {
        toast.success(`Loaded ${data.length} cancelled order executions.`);
      }
    } catch (err: any) {
      console.error('Failed to fetch cancelled orders:', err);
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Failed to fetch cancelled orders report';
      toast.error(msg);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  // Initial load
  useEffect(() => {
    fetchCancelledOrders();
  }, [fetchCancelledOrders]);

  // Date Range Presets
  const applyDatePreset = (preset: 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'last30') => {
    const now = new Date();
    if (preset === 'today') {
      const today = formatDateIso(now);
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === 'yesterday') {
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      const yestStr = formatDateIso(yest);
      setDateFrom(yestStr);
      setDateTo(yestStr);
    } else if (preset === 'last7') {
      const past = new Date(now);
      past.setDate(now.getDate() - 6);
      setDateFrom(formatDateIso(past));
      setDateTo(formatDateIso(now));
    } else if (preset === 'thisMonth') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(formatDateIso(first));
      setDateTo(formatDateIso(now));
    } else if (preset === 'last30') {
      const past = new Date(now);
      past.setDate(now.getDate() - 29);
      setDateFrom(formatDateIso(past));
      setDateTo(formatDateIso(now));
    }
  };

  // Available Clients from loaded data
  const clientOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.clientName) set.add(o.clientName.trim());
    });
    return Array.from(set).sort();
  }, [orders]);

  // Available Ship Modes from loaded data
  const shipModeOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.shipMode) set.add(o.shipMode.trim());
    });
    return Array.from(set).sort();
  }, [orders]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Client filter
      if (selectedClient !== 'ALL' && o.clientName !== selectedClient) {
        return false;
      }

      // Ship Mode filter
      if (selectedShipMode !== 'ALL' && o.shipMode !== selectedShipMode) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const searchable = [
          o.executionRefNo,
          o.orderRefNo,
          o.clientOrderNo,
          o.productCode,
          o.productName,
          o.brandName,
          o.customerFirstName,
          o.customerLastName,
          o.mobile,
          o.city,
          o.state,
          o.pincode,
          o.clientName,
          o.businessUnitName,
          o.courierName,
          o.awbNumber,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return searchable.includes(q);
      }

      return true;
    });
  }, [orders, selectedClient, selectedShipMode, searchQuery]);

  // KPI Statistics (Theme Style matching current-status)
  const stats = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const totalQty = filteredOrders.reduce((sum, o) => sum + (o.executionQty || o.orderedQty || 0), 0);
    const totalValue = filteredOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const uniqueClients = new Set(filteredOrders.map((o) => o.clientName).filter(Boolean)).size;

    return {
      totalOrders,
      totalQty,
      totalValue,
      uniqueClients,
    };
  }, [filteredOrders]);

  const isAnyFilterActive =
    searchQuery.trim() !== '' || selectedClient !== 'ALL' || selectedShipMode !== 'ALL';

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedClient('ALL');
    setSelectedShipMode('ALL');
    setCurrentPage(1);
  };

  // Pagination logic
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  // Excel Export
  const handleExportExcel = () => {
    if (filteredOrders.length === 0) {
      toast.warning('No records to export');
      return;
    }

    setExporting(true);
    const toastId = toast.loading('Preparing Cancelled Orders Excel spreadsheet...');

    try {
      const exportRows = filteredOrders.map((o, idx) => ({
        '#': idx + 1,
        'Execution Ref No': o.executionRefNo || '',
        'Order Ref No': o.orderRefNo || '',
        'Client Order No': o.clientOrderNo || '',
        'Order Date': o.orderDate || '',
        'Order Date Time': o.orderDateTime || '',
        'Cancelled / Closed At': o.closedAt || '',
        'Client Name': o.clientName || '',
        'Business Unit': o.businessUnitName || '',
        'Product Code': o.productCode || '',
        'Product Name': o.productName || '',
        'Brand': o.brandName || '',
        'Execution Qty': o.executionQty ?? 1,
        'Ordered Qty': o.orderedQty ?? 1,
        'Unit Price (INR)': Number(o.clientUnitPrice) || 0,
        'Total Amount (INR)': Number(o.totalAmount) || 0,
        'Ship Mode': o.shipMode || '',
        'Courier Name': o.courierName || '',
        'AWB Number': o.awbNumber || '',
        'Customer Name': [o.customerFirstName, o.customerLastName].filter(Boolean).join(' ') || '',
        'Customer Mobile': o.mobile || '',
        'City': o.city || '',
        'State': o.state || '',
        'Pincode': o.pincode || '',
        'Execution Status': o.executionStatusName || 'CANCELLED',
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);

      // Auto-size column widths
      const colWidths = Object.keys(exportRows[0] || {}).map((key) => {
        const maxLen = Math.max(
          key.length,
          ...exportRows.slice(0, 100).map((r: any) => String(r[key] ?? '').length)
        );
        return { wch: Math.min(Math.max(maxLen + 3, 10), 45) };
      });
      ws['!cols'] = colWidths;

      XLSX.utils.book_append_sheet(wb, ws, 'Cancelled Orders');
      const filename = `Cancelled_Orders_Report_${dateFrom}_to_${dateTo}.xlsx`;
      XLSX.writeFile(wb, filename);

      toast.success(`Exported ${filteredOrders.length} records to ${filename}`, { id: toastId });
    } catch (err: any) {
      console.error('Failed to export excel:', err);
      toast.error('Failed to export Excel spreadsheet', { id: toastId });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-4 animate-fadeIn pb-12">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS - THEME STYLE)    */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-rose-600 dark:text-rose-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Cancelled Orders
              </h3>
            </div>

            {/* Stats 1: Cancelled Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Cancelled:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalOrders.toLocaleString('en-IN')}{' '}
                <span className="text-[11px] font-normal text-slate-400">orders</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Cancelled Units / Qty */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Cancelled Units:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {stats.totalQty.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Total Cancelled Value */}
            <div className="flex items-center gap-1.5 shrink-0">
              <IndianRupee size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Cancelled Value:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {formatCurrency(stats.totalValue)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 4: Impacted Clients */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Clients Impacted:</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {stats.uniqueClients} clients
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {isAnyFilterActive && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  onClick={handleClearFilters}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          {/* 1. Date Range: From & To */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Calendar size={13} className="text-slate-400" />
              <span>Order Date Range</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
              <div className="relative">
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
            </div>
          </div>

          {/* 2. Search Product / Order */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Search Keywords</span>
              {searchQuery && (
                <span className="text-[10px] text-rose-600 dark:text-rose-400 font-mono">
                  Active
                </span>
              )}
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Order Ref, Client Order No, SKU, Customer..."
                className="w-full h-10 pl-9 pr-8 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800 dark:text-slate-100 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* 3. Client Filter */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Client Partner
            </label>
            <select
              value={selectedClient}
              onChange={(e) => {
                setSelectedClient(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800 dark:text-slate-100 font-medium"
            >
              <option value="ALL">All Clients ({clientOptions.length})</option>
              {clientOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Ship Mode Filter & Action Buttons */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Ship Mode &amp; Actions
            </label>
            <div className="flex items-center gap-2">
              <select
                value={selectedShipMode}
                onChange={(e) => {
                  setSelectedShipMode(e.target.value);
                  setCurrentPage(1);
                }}
                className="flex-1 h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800 dark:text-slate-100 font-medium"
              >
                <option value="ALL">All Ship Modes ({shipModeOptions.length})</option>
                {shipModeOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <button
                onClick={fetchCancelledOrders}
                disabled={loading}
                className="h-10 px-3.5 inline-flex items-center justify-center space-x-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                title="Refresh Report Data"
              >
                {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                <span className="hidden sm:inline">Apply</span>
              </button>

              <button
                onClick={handleExportExcel}
                disabled={exporting || loading || filteredOrders.length === 0}
                className="h-10 px-3.5 inline-flex items-center justify-center space-x-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800/60 rounded-xl transition-all disabled:opacity-50 cursor-pointer"
                title="Download Excel (.xlsx)"
              >
                {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                <span className="hidden sm:inline">Export</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Date Presets Footer */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Presets:
          </span>
          {[
            { label: 'Today', preset: 'today' as const },
            { label: 'Yesterday', preset: 'yesterday' as const },
            { label: 'Last 7 Days', preset: 'last7' as const },
            { label: 'This Month', preset: 'thisMonth' as const },
            { label: 'Last 30 Days', preset: 'last30' as const },
          ].map((item) => (
            <button
              key={item.preset}
              onClick={() => applyDatePreset(item.preset)}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. DATA TABLE                                                       */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Order / Execution Ref</th>
                <th className="py-3 px-4">Client &amp; BU</th>
                <th className="py-3 px-4">Order Dates</th>
                <th className="py-3 px-4">Product Details</th>
                <th className="py-3 px-4 text-center">Qty</th>
                <th className="py-3 px-4 text-right">Amount (₹)</th>
                <th className="py-3 px-4">Customer &amp; Location</th>
                <th className="py-3 px-4">Ship Mode</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-20 text-center text-slate-500">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto text-rose-600 mb-2" />
                    <p className="text-xs font-semibold">Loading cancelled orders...</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Fetching from /order/executions</p>
                  </td>
                </tr>
              ) : paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    <XCircle className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-semibold">No cancelled orders found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Try adjusting the date range or search filters above.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order, idx) => {
                  const rowNumber = (currentPage - 1) * pageSize + idx + 1;
                  const customerFullName = [order.customerFirstName, order.customerLastName]
                    .filter(Boolean)
                    .join(' ')
                    .trim();

                  return (
                    <tr
                      key={order.id || order.executionRefNo || idx}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Row Index */}
                      <td className="py-3.5 px-4 text-slate-400 font-mono text-[11px]">
                        {rowNumber}
                      </td>

                      {/* Order / Execution Ref */}
                      <td className="py-3.5 px-4 font-mono">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                          <span>{order.executionRefNo}</span>
                          <button
                            onClick={() => handleCopy(order.executionRefNo, `exec-${order.id}`)}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                            title="Copy Execution Ref No"
                          >
                            {copiedKey === `exec-${order.id}` ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                          <span>Ref: {order.orderRefNo || '—'}</span>
                          {order.clientOrderNo && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[140px]" title={order.clientOrderNo}>
                                {order.clientOrderNo}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Client & BU */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 text-slate-400 flex-shrink-0" />
                          <span className="truncate max-w-[140px]" title={order.clientName || ''}>
                            {order.clientName || '—'}
                          </span>
                        </div>
                        {order.businessUnitName && order.businessUnitName !== order.clientName && (
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[140px]">
                            {order.businessUnitName}
                          </div>
                        )}
                      </td>

                      {/* Order Date & Time */}
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div className="font-medium">{order.orderDate || '—'}</div>
                        {order.orderDateTime && (
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Clock className="h-3 w-3" />
                            <span>
                              {order.orderDateTime.includes('T')
                                ? order.orderDateTime.split('T')[1].slice(0, 8)
                                : ''}
                            </span>
                          </div>
                        )}
                        {order.closedAt && (
                          <div className="text-[10px] text-rose-500 font-semibold mt-0.5">
                            Cancelled: {order.closedAt.slice(0, 10)}
                          </div>
                        )}
                      </td>

                      {/* Product Details */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div
                          className="font-semibold text-slate-900 dark:text-white line-clamp-1"
                          title={order.productName || ''}
                        >
                          {order.productName || '—'}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 font-mono">
                          <span>{order.productCode || '—'}</span>
                          {order.brandName && (
                            <>
                              <span>•</span>
                              <span className="font-sans font-semibold text-slate-600 dark:text-slate-400">
                                {order.brandName}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Quantity */}
                      <td className="py-3.5 px-4 text-center font-bold text-slate-800 dark:text-slate-200">
                        {order.executionQty || order.orderedQty || 1}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-slate-900 dark:text-white">
                        <div>{formatCurrency(Number(order.totalAmount))}</div>
                        {order.clientUnitPrice && (
                          <div className="text-[11px] text-slate-400 font-normal">
                            @ {formatCurrency(Number(order.clientUnitPrice))}
                          </div>
                        )}
                      </td>

                      {/* Customer Details */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate flex items-center gap-1">
                          <User className="h-3 w-3 text-slate-400 flex-shrink-0" />
                          <span className="truncate">{customerFullName || '—'}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          {order.mobile && (
                            <span className="flex items-center gap-0.5">
                              <Phone className="h-2.5 w-2.5 text-slate-400" />
                              {order.mobile}
                            </span>
                          )}
                          {(order.city || order.state) && (
                            <span className="truncate">
                              {[order.city, order.state].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </div>
                        {order.pincode && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            PIN: {order.pincode}
                          </div>
                        )}
                      </td>

                      {/* Ship Mode & Courier */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {order.shipMode || '—'}
                        </span>
                        {order.courierName && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {order.courierName}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/40">
                          <XCircle className="h-3 w-3 text-rose-500" />
                          <span>{order.executionStatusName || 'CANCELLED'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* =================================================================== */}
        {/* 3. PAGINATION BAR                                                  */}
        {/* =================================================================== */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Show</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              {[10, 25, 50, 100].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span>entries per page</span>
            <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>
            <span>
              Showing {filteredOrders.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, filteredOrders.length)} of {filteredOrders.length} records
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="px-3 py-1 font-semibold text-slate-700 dark:text-slate-200">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
