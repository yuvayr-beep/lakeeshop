'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart3,
  RefreshCw,
  Download,
  Search,
  Calendar,
  AlertTriangle,
  Clock,
  Layers,
  Package,
  Boxes,
  IndianRupee,
  ChevronLeft,
  ChevronRight,
  Filter,
  Eye,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  FileSpreadsheet,
  PieChart as PieChartIcon
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import StagnantGraphModal, { StagnantItem } from './StagnantGraphModal';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';

interface StagnantSummary {
  total_stagnant_products: number;
  total_stagnant_qty: number;
  total_stagnant_value: number;
}

interface StagnantApiResponse {
  status: string;
  filters?: {
    fromdate?: string;
    todate?: string;
    today?: string;
  };
  summary?: StagnantSummary;
  data?: StagnantItem[];
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#f97316', '#ef4444'];

// Helper to format currency
const formatCurrency = (val: number | string | null | undefined): string => {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

// Helper to format ISO date
const formatDate = (dateStr: string | null | undefined): string => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr || '-';
  }
};

export default function StagnantInventoryReportClient() {
  // Date States - default to month range e.g. 2026-11-01 to 2026-11-15
  const [fromdate, setFromdate] = useState<string>('2026-11-01');
  const [todate, setTodate] = useState<string>('2026-11-15');

  // Main Data States
  const [reportItems, setReportItems] = useState<StagnantItem[]>([]);
  const [summary, setSummary] = useState<StagnantSummary>({
    total_stagnant_products: 0,
    total_stagnant_qty: 0,
    total_stagnant_value: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'list' | 'analytics'>('list');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [agingFilter, setAgingFilter] = useState<string>('ALL'); // ALL, 0-15, 16-30, 31-60, 61-90, 90+
  const [qtyFilter, setQtyFilter] = useState<string>('ALL'); // ALL, >0, >10, >50

  // Sorting
  const [sortField, setSortField] = useState<keyof StagnantItem>('stagnant_days');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // ---------------------------------------------------------------------------
  // FETCH STAGNANT INVENTORY REPORT (GET /reports/report/stagnant)
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(async (fromDateParam = fromdate, toDateParam = todate) => {
    setLoading(true);
    setError(null);

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
    const requestUrl = `https://v2.lakeetech.com/reports/report/stagnant?fromdate=${encodeURIComponent(fromDateParam)}&todate=${encodeURIComponent(toDateParam)}`;

    const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;

    console.group('%c📊 [STAGNANT INVENTORY REPORT] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', requestUrl);
    console.log('%cFrom Date:', 'color: #8b5cf6;', fromDateParam);
    console.log('%cTo Date:', 'color: #8b5cf6;', toDateParam);
    console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();

    try {
      const response = await axiosInstance.get<StagnantApiResponse>('/reports/report/stagnant', {
        params: {
          fromdate: fromDateParam,
          todate: toDateParam,
        },
        headers: {
          accept: 'application/json',
        },
      });

      console.group('%c✅ [STAGNANT INVENTORY REPORT] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
      console.log('%cSummary:', 'color: #f59e0b; font-weight: bold;', response.data?.summary);
      console.log('%cRecord Count:', 'color: #0ea5e9; font-weight: bold;', response.data?.data?.length ?? 0);
      console.log('\n%c📋 cURL Used:', 'color: #64748b;', curlCommand);
      console.groupEnd();

      const resData = response.data;
      const items = Array.isArray(resData?.data) ? resData.data : [];

      setReportItems(items);
      if (resData?.summary) {
        setSummary(resData.summary);
      } else {
        const totalQty = items.reduce((acc, curr) => acc + (Number(curr.available_qty) || 0), 0);
        const totalVal = items.reduce((acc, curr) => acc + (Number(curr.stock_value) || 0), 0);
        setSummary({
          total_stagnant_products: items.length,
          total_stagnant_qty: totalQty,
          total_stagnant_value: totalVal,
        });
      }

      setCurrentPage(1);
    } catch (err: any) {
      console.group('%c❌ [STAGNANT INVENTORY REPORT] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
      console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
      console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();

      const errMsg = err.response?.data?.message || err.message || 'Failed to load Stagnant Inventory Report.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
    }
  }, [fromdate, todate]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Handle Preset Date Selection
  const applyPreset = (preset: 'thisMonth' | '30days' | '60days' | '90days') => {
    const today = new Date();
    const toStr = today.toISOString().split('T')[0];
    let fromStr = '';

    if (preset === 'thisMonth') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      fromStr = firstDay.toISOString().split('T')[0];
    } else if (preset === '30days') {
      const past = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      fromStr = past.toISOString().split('T')[0];
    } else if (preset === '60days') {
      const past = new Date(today.getTime() - 60 * 24 * 60 * 60 * 1000);
      fromStr = past.toISOString().split('T')[0];
    } else if (preset === '90days') {
      const past = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
      fromStr = past.toISOString().split('T')[0];
    }

    setFromdate(fromStr);
    setTodate(toStr);
    fetchReport(fromStr, toStr);
  };

  // Copy SKU handler
  const handleCopySku = (sku: string) => {
    if (!sku) return;
    navigator.clipboard.writeText(sku);
    setCopiedSku(sku);
    toast.success(`Copied SKU: ${sku}`);
    setTimeout(() => setCopiedSku(null), 2000);
  };

  // ---------------------------------------------------------------------------
  // FILTERING & SORTING
  // ---------------------------------------------------------------------------
  const filteredAndSortedItems = useMemo(() => {
    let result = [...reportItems];

    // Search query filter (product_name, product_code, product_id)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (item) =>
          (item.product_name || '').toLowerCase().includes(q) ||
          (item.product_code || '').toLowerCase().includes(q) ||
          String(item.product_id).includes(q)
      );
    }

    // Aging range filter
    if (agingFilter !== 'ALL') {
      result = result.filter((item) => {
        const days = Number(item.stagnant_days) || 0;
        if (agingFilter === '0-15') return days >= 0 && days <= 15;
        if (agingFilter === '16-30') return days >= 16 && days <= 30;
        if (agingFilter === '31-60') return days >= 31 && days <= 60;
        if (agingFilter === '61-90') return days >= 61 && days <= 90;
        if (agingFilter === '90+') return days > 90;
        return true;
      });
    }

    // Available quantity filter
    if (qtyFilter !== 'ALL') {
      result = result.filter((item) => {
        const qty = Number(item.available_qty) || 0;
        if (qtyFilter === '>0') return qty > 0;
        if (qtyFilter === '>10') return qty > 10;
        if (qtyFilter === '>50') return qty > 50;
        return true;
      });
    }

    // Sorting
    result.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (valA === null || valA === undefined) valA = '';
      if (valB === null || valB === undefined) valB = '';

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }

      valA = String(valA).toLowerCase();
      valB = String(valB).toLowerCase();
      return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
    });

    return result;
  }, [reportItems, searchQuery, agingFilter, qtyFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedItems.length / pageSize));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedItems.slice(start, start + pageSize);
  }, [filteredAndSortedItems, currentPage, pageSize]);

  const handleSort = (field: keyof StagnantItem) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (reportItems.length === 0) {
      toast.error('No stagnant inventory records to export.');
      return;
    }

    try {
      const exportRows = filteredAndSortedItems.map((item, idx) => ({
        '#': idx + 1,
        'Product ID': item.product_id,
        'SKU Code': item.product_code,
        'Product Name': item.product_name,
        'Available Qty': item.available_qty,
        'Stock Value': item.stock_value,
        'Stagnant Days': item.stagnant_days,
        'Stagnant Since Date': item.stagnant_since_date || '-',
        'Last Received Date': item.last_received_date || '-',
        'Last Order Date': item.last_order_date || '-',
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, 'Stagnant Inventory');

      const fileName = `Stagnant_Inventory_Report_${fromdate}_to_${todate}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} stagnant inventory rows!`);
    } catch (err: any) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel report.');
    }
  };

  // ---------------------------------------------------------------------------
  // ANALYTICS DATA COMPUTATIONS
  // ---------------------------------------------------------------------------
  const { agingChartData, pieData, top10ByQty, averageDays, severeCount } = useMemo(() => {
    const buckets = [
      { name: '0-15 Days', min: 0, max: 15, count: 0, qty: 0, color: '#10b981' },
      { name: '16-30 Days', min: 16, max: 30, count: 0, qty: 0, color: '#3b82f6' },
      { name: '31-60 Days', min: 31, max: 60, count: 0, qty: 0, color: '#f59e0b' },
      { name: '61-90 Days', min: 61, max: 90, count: 0, qty: 0, color: '#f97316' },
      { name: '90+ Days', min: 91, max: Infinity, count: 0, qty: 0, color: '#ef4444' },
    ];

    let totalDays = 0;
    let criticalItems = 0;

    reportItems.forEach((item) => {
      const days = Number(item.stagnant_days) || 0;
      const qty = Number(item.available_qty) || 0;
      totalDays += days;
      if (days > 60) criticalItems += 1;

      const b = buckets.find((bucket) => days >= bucket.min && days <= bucket.max);
      if (b) {
        b.count += 1;
        b.qty += qty;
      }
    });

    const agingData = buckets.map((b) => ({
      name: b.name,
      Products: b.count,
      Quantity: b.qty,
      fill: b.color,
    }));

    const pie = buckets
      .filter((b) => b.count > 0)
      .map((b) => ({
        name: b.name,
        value: b.count,
        qty: b.qty,
        color: b.color,
      }));

    const top10 = [...reportItems]
      .sort((a, b) => (Number(b.available_qty) || 0) - (Number(a.available_qty) || 0))
      .slice(0, 10)
      .map((item) => ({
        sku: item.product_code || `ID:${item.product_id}`,
        name: item.product_name || item.product_code,
        quantity: Number(item.available_qty) || 0,
        days: Number(item.stagnant_days) || 0,
      }));

    const avg = reportItems.length > 0 ? Math.round(totalDays / reportItems.length) : 0;

    return {
      agingChartData: agingData,
      pieData: pie,
      top10ByQty: top10,
      averageDays: avg,
      severeCount: criticalItems,
    };
  }, [reportItems]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">
      {/* Control Bar: Filters, Datepickers, Presets & Inline Summary Statistics */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Stagnant Inventory
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Stagnant Products:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {(summary.total_stagnant_products || reportItems.length).toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Stagnant Qty:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {(summary.total_stagnant_qty || reportItems.reduce((s, i) => s + (Number(i.available_qty) || 0), 0)).toLocaleString()} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <IndianRupee size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Stagnant Value:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summary.total_stagnant_value)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Stagnant:</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {averageDays} Days
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <AlertTriangle size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Severe (&gt;60D):</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {severeCount.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Datepicker and Search */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* From Date */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
              <Calendar size={13} className="text-slate-400" />
              <span className="text-[11px] font-bold text-slate-500">From:</span>
              <input
                type="date"
                value={fromdate}
                onChange={(e) => setFromdate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            </div>

            {/* To Date */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
              <Calendar size={13} className="text-slate-400" />
              <span className="text-[11px] font-bold text-slate-500">To:</span>
              <input
                type="date"
                value={todate}
                onChange={(e) => setTodate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            </div>

            {/* Fetch Button */}
            <button
              onClick={() => fetchReport(fromdate, todate)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Apply Date</span>
            </button>

            {/* Quick Presets */}
            <div className="hidden xl:flex items-center gap-1 pl-2 border-l border-slate-200 dark:border-slate-800 text-[11px]">
              <span className="text-slate-400 font-medium mr-1">Presets:</span>
              <button
                onClick={() => applyPreset('thisMonth')}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                This Month
              </button>
              <button
                onClick={() => applyPreset('30days')}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                Last 30D
              </button>
              <button
                onClick={() => applyPreset('60days')}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                Last 60D
              </button>
            </div>
          </div>

          {/* Right: Actions, Tabs & Export */}
          <div className="flex items-center gap-2">
            {/* View Mode Tabs */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <button
                onClick={() => setActiveTab('list')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  activeTab === 'list'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Layers size={13} />
                <span>List View</span>
              </button>
              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <BarChart3 size={13} />
                <span>Analytics & Graphs</span>
              </button>
            </div>

            {/* Quick Graph Modal Button */}
            <button
              onClick={() => setGraphModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-purple-200 dark:border-purple-800/80 bg-purple-50/70 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 rounded-xl text-xs font-bold transition-all shadow-xs"
              title="Open Fullscreen Graph Popup"
            >
              <Eye size={13} />
              <span className="hidden sm:inline">Graph Popup</span>
            </button>

            {/* Export Excel */}
            <button
              onClick={handleExportExcel}
              disabled={reportItems.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              title="Export Stagnant Report to Excel"
            >
              <FileSpreadsheet size={13} />
              <span className="hidden sm:inline">Export Excel</span>
            </button>
          </div>
        </div>

        {/* Secondary Filter Row: Search & Sub-filters */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/60">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[220px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by SKU code, product name, or ID..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>

          {/* Aging Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400">Aging:</span>
            <select
              value={agingFilter}
              onChange={(e) => {
                setAgingFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Durations</option>
              <option value="0-15">0 - 15 Days (Mild)</option>
              <option value="16-30">16 - 30 Days (Moderate)</option>
              <option value="31-60">31 - 60 Days (Noticeable)</option>
              <option value="61-90">61 - 90 Days (High)</option>
              <option value="90+">90+ Days (Critical)</option>
            </select>
          </div>

          {/* Qty Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400">Qty:</span>
            <select
              value={qtyFilter}
              onChange={(e) => {
                setQtyFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Stock</option>
              <option value=">0">&gt; 0 Units</option>
              <option value=">10">&gt; 10 Units</option>
              <option value=">50">&gt; 50 Units</option>
            </select>
          </div>

          {/* Showing Count */}
          <div className="text-[11px] font-medium text-slate-400 ml-auto">
            Filtered: <span className="font-bold text-slate-700 dark:text-slate-200">{filteredAndSortedItems.length}</span> of {reportItems.length} SKUs
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500">
            <RefreshCw size={36} className="animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-semibold">Loading Stagnant Inventory Report...</p>
            <p className="text-xs text-slate-400 mt-1">Querying dormant product catalog across warehouse network</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4 text-center">
            <AlertTriangle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Unable to Fetch Stagnant Data</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{error}</p>
            <button
              onClick={() => fetchReport(fromdate, todate)}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Retry Load
            </button>
          </div>
        ) : filteredAndSortedItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-center px-4">
            <Boxes size={44} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Stagnant Inventory Found</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No products match the selected criteria for {fromdate} to {todate}. Try extending the date range or clearing filters.
            </p>
          </div>
        ) : activeTab === 'list' ? (
          /* TAB 1: PRODUCT LIST TABLE */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center">#</th>
                    <th
                      onClick={() => handleSort('product_code')}
                      className="py-2.5 px-3 cursor-pointer hover:text-blue-600 transition-colors"
                    >
                      <div className="flex items-center gap-1">
                        <span>Product SKU</span>
                        {sortField === 'product_code' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('product_name')}
                      className="py-2.5 px-3 cursor-pointer hover:text-blue-600 transition-colors"
                    >
                      <div className="flex items-center gap-1">
                        <span>Product Name</span>
                        {sortField === 'product_name' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('available_qty')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-blue-600 transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Available Units</span>
                        {sortField === 'available_qty' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('stock_value')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-blue-600 transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Stock Value</span>
                        {sortField === 'stock_value' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th className="py-2.5 px-3">Last Received</th>
                    <th className="py-2.5 px-3">Last Order</th>
                    <th className="py-2.5 px-3">Stagnant Since</th>
                    <th
                      onClick={() => handleSort('stagnant_days')}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-blue-600 transition-colors"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Stagnant Days</span>
                        {sortField === 'stagnant_days' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {paginatedItems.map((item, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;
                    const days = Number(item.stagnant_days) || 0;

                    // Days aging badge style
                    let badgeColor = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
                    if (days > 90) {
                      badgeColor = 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800/50 font-bold';
                    } else if (days > 60) {
                      badgeColor = 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 border-orange-200 dark:border-orange-800/50 font-bold';
                    } else if (days > 30) {
                      badgeColor = 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800/50';
                    } else if (days > 15) {
                      badgeColor = 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800/50';
                    }

                    return (
                      <tr key={`${item.product_id}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 text-center text-slate-400 text-[11px] font-mono">
                          {rowNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                              {item.product_code || `ID:${item.product_id}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySku(item.product_code)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                              title="Copy SKU Code"
                            >
                              {copiedSku === item.product_code ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                            </button>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">ID: {item.product_id}</span>
                        </td>
                        <td className="py-2.5 px-3 max-w-md">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-2" title={item.product_name}>
                            {item.product_name}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-mono">
                            {(Number(item.available_qty) || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-800 dark:text-slate-200 font-mono">
                          {formatCurrency(item.stock_value)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                          {formatDate(item.last_received_date)}
                        </td>
                        <td className="py-2.5 px-3 text-[11px]">
                          {item.last_order_date ? (
                            <span className="text-slate-700 dark:text-slate-300">{formatDate(item.last_order_date)}</span>
                          ) : (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-400">
                              No Orders Recorded
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                          {formatDate(item.stagnant_since_date)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs border ${badgeColor}`}>
                            <Clock size={11} />
                            {days} Days
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="shrink-0 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-500 text-[11px]">
                Showing <span className="font-bold text-slate-800 dark:text-slate-200">{(currentPage - 1) * pageSize + 1}</span> to{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {Math.min(currentPage * pageSize, filteredAndSortedItems.length)}
                </span>{' '}
                of <span className="font-bold text-slate-800 dark:text-slate-200">{filteredAndSortedItems.length}</span> entries
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 text-[11px] text-slate-500">
                  <span>Per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs focus:outline-none"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="text-[11px] font-bold px-2">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* TAB 2: ANALYTICS & CHARTS VIEW */
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Aging Buckets Bar Chart (7 Cols) */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Layers size={14} className="text-blue-600" />
                      Stagnation Aging Distribution (Products vs Quantity)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Units and catalog items grouped by dormancy duration.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={agingChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                      <Bar dataKey="Products" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Product Count" />
                      <Bar dataKey="Quantity" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Total Units" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Stagnation Ratio Donut (5 Cols) */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <PieChartIcon size={14} className="text-emerald-600" />
                      Dormancy Tier Ratio
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Proportion of products by aging tier.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={4}
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`pie-cell-${index}`} fill={entry.color || COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => [
                          `${val} Products (${item.payload.qty} units)`,
                          name,
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Top 10 Stagnant Items by Units (12 Cols) */}
              <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <AlertTriangle size={14} className="text-amber-500" />
                      Top 10 Most Stagnant Products by Inventory Units
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Specific items holding the highest dormant stock volume.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={top10ByQty}
                      margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis
                        dataKey="sku"
                        type="category"
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        width={130}
                      />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => [
                          `${val} Units (${item.payload.days} days stagnant)`,
                          item.payload.name,
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                        }}
                      />
                      <Bar dataKey="quantity" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Units" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Standalone Graph Popup Modal */}
      <StagnantGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        data={filteredAndSortedItems}
        summary={summary}
        fromdate={fromdate}
        todate={todate}
      />
    </div>
  );
}
