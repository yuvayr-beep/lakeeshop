'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Clock,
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
  Phone,
  User,
  X,
  Truck,
  Layers,
  AlertTriangle,
  CalendarClock,
  Sparkles,
  Tag,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { preorderReportService } from '@/services/preorderReport.service';
import { PreorderReportItem } from '@/types/preorderReport';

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

// Status badge styling helper
const getStatusBadgeStyle = (statusName?: string | null) => {
  const s = (statusName || '').toUpperCase();
  if (s.includes('DELIVERED') || s.includes('COMPLETED')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
  }
  if (s.includes('OUTSCAN') || s.includes('DISPATCH') || s.includes('SHIPPED')) {
    return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800';
  }
  if (s.includes('PACK') || s.includes('ASSIGN')) {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
  }
  if (s.includes('CANCEL') || s.includes('FAIL') || s.includes('REJECT')) {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
  }
  if (s.includes('HOLD')) {
    return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800';
  }
  return 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
};

// Preorder Type label helper
const getPreorderTypeLabel = (type?: number | string | null): string => {
  if (type === 1 || type === '1') return 'Advance Preorder';
  if (type === 2 || type === '2') return 'Warehouse Shortage';
  if (!type) return 'Preorder';
  return `Type ${type}`;
};

export function PreorderReportClient() {
  // Default date range: 1st of current month up to today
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
  const [orders, setOrders] = useState<PreorderReportItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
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
  const fetchPreorders = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      toast.warning('Please select both From and To dates.');
      return;
    }

    setLoading(true);
    try {
      const data = await preorderReportService.getPreorderOrders({
        orderDateFrom: dateFrom,
        orderDateTo: dateTo,
        isPreorder: true,
      });

      setOrders(data || []);
      setCurrentPage(1);

      if (!data || data.length === 0) {
        toast.info(`No preorder executions found between ${dateFrom} and ${dateTo}.`);
      } else {
        toast.success(`Loaded ${data.length} preorder executions.`);
      }
    } catch (err: any) {
      console.error('Failed to fetch preorders:', err);
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Failed to fetch preorder report';
      toast.error(msg);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  // Initial load
  useEffect(() => {
    fetchPreorders();
  }, [fetchPreorders]);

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

  // Available Preorder Types from loaded data
  const typeOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.preorderType !== undefined && o.preorderType !== null) {
        set.add(String(o.preorderType));
      }
    });
    return Array.from(set).sort();
  }, [orders]);

  // Available Execution Statuses from loaded data
  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.executionStatusName) set.add(o.executionStatusName.trim());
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

      // Preorder Type filter
      if (selectedType !== 'ALL' && String(o.preorderType) !== selectedType) {
        return false;
      }

      // Status filter
      if (selectedStatus !== 'ALL' && o.executionStatusName !== selectedStatus) {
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
          o.packRefNo,
          o.shortageReasonName,
          o.shortageReasonCode,
          o.preorderDate,
          o.executionStatusName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return searchable.includes(q);
      }

      return true;
    });
  }, [orders, selectedClient, selectedType, selectedStatus, selectedShipMode, searchQuery]);

  // KPI Statistics (Theme Style matching current-status, cancelled orders, alternate report)
  const stats = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const totalQty = filteredOrders.reduce((sum, o) => sum + (o.executionQty || o.orderedQty || 0), 0);
    const totalValue = filteredOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const uniqueClients = new Set(filteredOrders.map((o) => o.clientName).filter(Boolean)).size;
    const uniqueSkus = new Set(filteredOrders.map((o) => o.productCode || o.productId).filter(Boolean)).size;

    return {
      totalOrders,
      totalQty,
      totalValue,
      uniqueClients,
      uniqueSkus,
    };
  }, [filteredOrders]);

  const isAnyFilterActive =
    searchQuery.trim() !== '' ||
    selectedClient !== 'ALL' ||
    selectedType !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    selectedShipMode !== 'ALL';

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedClient('ALL');
    setSelectedType('ALL');
    setSelectedStatus('ALL');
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
    const toastId = toast.loading('Preparing Preorder Orders Excel spreadsheet...');

    try {
      const exportRows = filteredOrders.map((o, idx) => ({
        '#': idx + 1,
        'Execution Ref No': o.executionRefNo || '',
        'Order Ref No': o.orderRefNo || '',
        'Client Order No': o.clientOrderNo || '',
        'Order Date': o.orderDate || '',
        'Order Date Time': o.orderDateTime || '',
        'Preorder Date': o.preorderDate || '',
        'Preorder Type': getPreorderTypeLabel(o.preorderType),
        'Shortage Reason': o.shortageReasonName || o.shortageReasonCode || '',
        'Client Name': o.clientName || '',
        'Business Unit': o.businessUnitName || '',
        'Product Code (SKU)': o.productCode || '',
        'Product Name': o.productName || '',
        'Brand': o.brandName || '',
        'Execution Qty': o.executionQty ?? 1,
        'Ordered Qty': o.orderedQty ?? 1,
        'Unit Price (INR)': Number(o.clientUnitPrice) || 0,
        'Total Amount (INR)': Number(o.totalAmount) || 0,
        'Execution Status': o.executionStatusName || `STATUS_${o.executionStatus}`,
        'Ship Mode': o.shipMode || '',
        'Courier Name': o.courierName || '',
        'AWB Number': o.awbNumber || '',
        'Pack Ref No': o.packRefNo || '',
        'Customer Name': [o.customerFirstName, o.customerLastName].filter(Boolean).join(' ') || '',
        'Customer Mobile': o.mobile || '',
        'City': o.city || '',
        'State': o.state || '',
        'Pincode': o.pincode || '',
        'Stock Assign Date': o.stockAssignDate || '',
        'Invoice Print Date': o.invoicePrintDate || '',
        'Outscan Date': o.outscanDate || '',
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);

      // Auto-size column widths
      const colWidths = Object.keys(exportRows[0] || {}).map((key) => {
        const maxLen = Math.max(
          key.length,
          ...exportRows.slice(0, 100).map((r: any) => String(r[key] ?? '').length)
        );
        return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
      });
      ws['!cols'] = colWidths;

      XLSX.utils.book_append_sheet(wb, ws, 'Preorder Orders');
      const filename = `Preorder_Orders_Report_${dateFrom}_to_${dateTo}.xlsx`;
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
              <CalendarClock size={16} className="text-amber-500 dark:text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Preorder Orders
              </h3>
            </div>

            {/* Stats 1: Preorder Count */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-amber-500 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Preorders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalOrders.toLocaleString('en-IN')}{' '}
                <span className="text-[11px] font-normal text-slate-400">orders</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Preorder Units / Qty */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Preorder Units:</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {stats.totalQty.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Total Preorder Value */}
            <div className="flex items-center gap-1.5 shrink-0">
              <IndianRupee size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Value:</span>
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

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 5: Unique SKUs */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-cyan-600 dark:text-cyan-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Preorder SKUs:</span>
              <span className="font-bold text-cyan-600 dark:text-cyan-400">
                {stats.uniqueSkus} SKUs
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
                  className="w-full h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
              <div className="relative">
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
            </div>
          </div>

          {/* 2. Search Keywords */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Search Keywords</span>
              {searchQuery && (
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">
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
                placeholder="SKU, Product, Order Ref, Customer, City..."
                className="w-full h-10 pl-9 pr-8 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all"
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

          {/* 3. Client & Preorder Type Dropdowns */}
          <div className="grid grid-cols-2 gap-2">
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
                className="w-full h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-medium"
              >
                <option value="ALL">All Clients ({clientOptions.length})</option>
                {clientOptions.map((client) => (
                  <option key={client} value={client}>
                    {client}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Preorder Type
              </label>
              <select
                value={selectedType}
                onChange={(e) => {
                  setSelectedType(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-10 px-2.5 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-medium"
              >
                <option value="ALL">All Types</option>
                <option value="1">Advance Preorder (Type 1)</option>
                <option value="2">Warehouse Shortage (Type 2)</option>
                {typeOptions
                  .filter((t) => t !== '1' && t !== '2')
                  .map((t) => (
                    <option key={t} value={t}>
                      Type {t}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* 4. Action Buttons (Apply & Export) */}
          <div className="flex items-center gap-2">
            <button
              onClick={fetchPreorders}
              disabled={loading}
              className="flex-1 h-10 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Loading...</span>
                </>
              ) : (
                <>
                  <RefreshCw size={15} />
                  <span>Apply Filters</span>
                </>
              )}
            </button>

            <button
              onClick={handleExportExcel}
              disabled={exporting || filteredOrders.length === 0}
              title="Export Preorder Orders to Excel (.xlsx)"
              className="h-10 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
            >
              {exporting ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Download size={15} />
              )}
              <span className="hidden sm:inline">Excel</span>
            </button>
          </div>
        </div>

        {/* Quick Date Presets Row */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
          <span className="text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1 mr-1">
            <Clock size={12} /> Presets:
          </span>
          <button
            onClick={() => applyDatePreset('today')}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 dark:hover:text-amber-300 transition-colors font-medium cursor-pointer"
          >
            Today
          </button>
          <button
            onClick={() => applyDatePreset('yesterday')}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 dark:hover:text-amber-300 transition-colors font-medium cursor-pointer"
          >
            Yesterday
          </button>
          <button
            onClick={() => applyDatePreset('last7')}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 dark:hover:text-amber-300 transition-colors font-medium cursor-pointer"
          >
            Last 7 Days
          </button>
          <button
            onClick={() => applyDatePreset('thisMonth')}
            className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800/60 cursor-pointer"
          >
            This Month
          </button>
          <button
            onClick={() => applyDatePreset('last30')}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 dark:hover:text-amber-300 transition-colors font-medium cursor-pointer"
          >
            Last 30 Days
          </button>

          {/* Status filter inline in preset line */}
          {statusOptions.length > 0 && (
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-slate-400 text-[11px]">Status:</span>
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 px-2 text-[11px] bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
              >
                <option value="ALL">All Statuses ({statusOptions.length})</option>
                {statusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Ship mode filter inline */}
          {shipModeOptions.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 text-[11px]">Ship Mode:</span>
              <select
                value={selectedShipMode}
                onChange={(e) => {
                  setSelectedShipMode(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 px-2 text-[11px] bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
              >
                <option value="ALL">All Modes ({shipModeOptions.length})</option>
                {shipModeOptions.map((sm) => (
                  <option key={sm} value={sm}>
                    {sm}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* ORDERS DATA TABLE CONTAINER                                          */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Table Header Bar */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
              Preorder Execution Records
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60">
              {filteredOrders.length}
            </span>
          </div>

          {/* Page size selector */}
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        {/* Scrollable Table Area */}
        <div className="flex-1 overflow-auto min-h-0 relative">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3">
              <Loader2 size={32} className="animate-spin text-amber-500" />
              <span className="text-xs font-semibold text-slate-500">
                Fetching Preorder Orders for {dateFrom} to {dateTo}...
              </span>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <CalendarClock size={28} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  No Preorder Orders Found
                </h4>
                <p className="text-xs text-slate-500 max-w-sm">
                  {isAnyFilterActive
                    ? 'No records match the active search or filter criteria. Try adjusting or clearing your filters.'
                    : `No preorder executions were recorded between ${dateFrom} and ${dateTo}.`}
                </p>
              </div>
              {isAnyFilterActive && (
                <button
                  onClick={handleClearFilters}
                  className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-xs z-10 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-3.5 text-center w-12">#</th>
                  <th className="py-3 px-3.5 min-w-[170px]">Order & Execution</th>
                  <th className="py-3 px-3.5 min-w-[160px]">Preorder Details</th>
                  <th className="py-3 px-3.5 min-w-[150px]">Client & Channel</th>
                  <th className="py-3 px-3.5 min-w-[210px]">Product (SKU)</th>
                  <th className="py-3 px-3.5 text-center min-w-[90px]">Qty & Price</th>
                  <th className="py-3 px-3.5 min-w-[150px]">Customer</th>
                  <th className="py-3 px-3.5 min-w-[140px]">Status & Logistics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-normal">
                {paginatedOrders.map((order, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const customerFullName = [order.customerFirstName, order.customerLastName]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <tr
                      key={order.id || order.executionRefNo || idx}
                      className="hover:bg-amber-50/20 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* 1. Global Index */}
                      <td className="py-3 px-3.5 text-center text-slate-400 font-mono text-[11px]">
                        {globalIdx}
                      </td>

                      {/* 2. Order & Execution Numbers */}
                      <td className="py-3 px-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                          <span className="font-mono text-xs">{order.executionRefNo}</span>
                          <button
                            onClick={() => handleCopy(order.executionRefNo, `exec_${globalIdx}`)}
                            title="Copy Execution Ref No"
                            className="text-slate-400 hover:text-amber-600 transition-colors cursor-pointer"
                          >
                            {copiedKey === `exec_${globalIdx}` ? (
                              <Check size={12} className="text-emerald-600" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </div>

                        {order.clientOrderNo && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="text-[10px] uppercase font-bold text-slate-400">
                              Client:
                            </span>
                            <span className="font-mono text-slate-700 dark:text-slate-300">
                              {order.clientOrderNo}
                            </span>
                            <button
                              onClick={() => handleCopy(order.clientOrderNo!, `clord_${globalIdx}`)}
                              title="Copy Client Order No"
                              className="text-slate-400 hover:text-amber-600 transition-colors cursor-pointer"
                            >
                              {copiedKey === `clord_${globalIdx}` ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        )}

                        {order.orderRefNo && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            Ref: {order.orderRefNo}
                          </div>
                        )}

                        <div className="text-[10px] text-slate-400 flex items-center gap-1 pt-0.5">
                          <Calendar size={11} />
                          <span>{order.orderDate || order.createdAt?.slice(0, 10)}</span>
                          {order.orderDateTime && (
                            <span className="text-slate-400 font-mono">
                              {order.orderDateTime.slice(11, 16)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 3. Preorder Details */}
                      <td className="py-3 px-3.5 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              order.preorderType === 1 || order.preorderType === '1'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                : 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800'
                            }`}
                          >
                            {getPreorderTypeLabel(order.preorderType)}
                          </span>
                        </div>

                        {order.preorderDate && (
                          <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1">
                            <Clock size={11} className="text-amber-500 shrink-0" />
                            <span>Preorder: {order.preorderDate}</span>
                          </div>
                        )}

                        {order.shortageReasonName && (
                          <div className="text-[10px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                            <AlertTriangle size={11} className="shrink-0" />
                            <span className="truncate max-w-[140px]" title={order.shortageReasonName}>
                              {order.shortageReasonName}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 4. Client & Channel */}
                      <td className="py-3 px-3.5 space-y-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <Building2 size={13} className="text-amber-500 shrink-0" />
                          <span className="truncate max-w-[140px]" title={order.clientName || 'N/A'}>
                            {order.clientName || 'N/A'}
                          </span>
                        </div>
                        {order.businessUnitName && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {order.businessUnitName}
                          </div>
                        )}
                        {order.shipMode && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 uppercase tracking-wide">
                            {order.shipMode}
                          </span>
                        )}
                      </td>

                      {/* 5. Product (SKU) Details */}
                      <td className="py-3 px-3.5 space-y-1">
                        <div className="flex items-center gap-1 font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                          <span className="truncate max-w-[170px]" title={order.productCode || 'N/A'}>
                            {order.productCode || 'N/A'}
                          </span>
                          {order.productCode && (
                            <button
                              onClick={() => handleCopy(order.productCode!, `sku_${globalIdx}`)}
                              title="Copy SKU"
                              className="text-slate-400 hover:text-amber-600 transition-colors cursor-pointer shrink-0"
                            >
                              {copiedKey === `sku_${globalIdx}` ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          )}
                        </div>

                        <div
                          className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2"
                          title={order.productName || ''}
                        >
                          {order.productName || 'N/A'}
                        </div>

                        {order.brandName && (
                          <div className="text-[10px] text-slate-400 font-medium">
                            Brand: {order.brandName}
                          </div>
                        )}
                      </td>

                      {/* 6. Qty & Pricing */}
                      <td className="py-3 px-3.5 text-center space-y-1">
                        <div className="font-bold text-slate-800 dark:text-slate-100 text-xs">
                          {order.executionQty ?? order.orderedQty ?? 1}{' '}
                          <span className="text-[10px] font-normal text-slate-400">pcs</span>
                        </div>
                        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(order.totalAmount)}
                        </div>
                        {order.clientUnitPrice !== undefined && order.clientUnitPrice !== null && (
                          <div className="text-[10px] text-slate-400">
                            @{formatCurrency(order.clientUnitPrice)}
                          </div>
                        )}
                      </td>

                      {/* 7. Customer Info */}
                      <td className="py-3 px-3.5 space-y-1 text-slate-600 dark:text-slate-300">
                        {customerFullName ? (
                          <div className="font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <User size={12} className="text-slate-400 shrink-0" />
                            <span className="truncate max-w-[130px]" title={customerFullName}>
                              {customerFullName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">No name</span>
                        )}

                        {order.mobile && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 font-mono">
                            <Phone size={11} className="text-slate-400 shrink-0" />
                            <span>{order.mobile}</span>
                          </div>
                        )}

                        {(order.city || order.state) && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                            {[order.city, order.state].filter(Boolean).join(', ')}
                            {order.pincode ? ` - ${order.pincode}` : ''}
                          </div>
                        )}
                      </td>

                      {/* 8. Status & Logistics */}
                      <td className="py-3 px-3.5 space-y-1.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeStyle(
                            order.executionStatusName
                          )}`}
                        >
                          {order.executionStatusName || `STATUS_${order.executionStatus}`}
                        </span>

                        {order.packRefNo && (
                          <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500">
                            <span>Pack: {order.packRefNo}</span>
                            <button
                              onClick={() => handleCopy(order.packRefNo!, `pack_${globalIdx}`)}
                              title="Copy Pack Ref No"
                              className="text-slate-400 hover:text-amber-600 cursor-pointer"
                            >
                              {copiedKey === `pack_${globalIdx}` ? (
                                <Check size={10} className="text-emerald-600" />
                              ) : (
                                <Copy size={10} />
                              )}
                            </button>
                          </div>
                        )}

                        {order.courierName && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                            <Truck size={12} className="text-slate-400 shrink-0" />
                            <span className="truncate max-w-[120px]" title={order.courierName}>
                              {order.courierName}
                            </span>
                          </div>
                        )}

                        {order.awbNumber && (
                          <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500">
                            <span>AWB: {order.awbNumber}</span>
                            <button
                              onClick={() => handleCopy(order.awbNumber!, `awb_${globalIdx}`)}
                              title="Copy AWB"
                              className="text-slate-400 hover:text-amber-600 cursor-pointer"
                            >
                              {copiedKey === `awb_${globalIdx}` ? (
                                <Check size={10} className="text-emerald-600" />
                              ) : (
                                <Copy size={10} />
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Table Footer / Pagination */}
        {filteredOrders.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs text-slate-500">
            <div>
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * pageSize + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * pageSize, filteredOrders.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {filteredOrders.length}
              </span>{' '}
              preorder executions
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-medium transition-colors cursor-pointer"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>

              <div className="px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Page {currentPage} of {totalPages}
              </div>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-medium transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
