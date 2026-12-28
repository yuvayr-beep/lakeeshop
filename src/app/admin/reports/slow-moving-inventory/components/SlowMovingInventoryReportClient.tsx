'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart3,
  RefreshCw,
  Search,
  Calendar,
  AlertTriangle,
  Layers,
  Package,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Eye,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  FileSpreadsheet,
  PieChart as PieChartIcon,
  ShoppingCart,
  TrendingDown,
  Percent,
  SlidersHorizontal,
  Filter
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import SlowMovingGraphModal, { SlowMovingItem, SlowMovingSummary } from './SlowMovingGraphModal';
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

interface SlowMovingApiResponse {
  status: string;
  filters?: {
    fromdate?: string;
    todate?: string;
    percentage_threshold?: number;
  };
  summary?: SlowMovingSummary;
  data?: SlowMovingItem[];
}

const COLORS = ['#ef4444', '#f97316', '#f59e0b', '#3b82f6', '#10b981'];

export default function SlowMovingInventoryReportClient() {
  // Date and Percentage Threshold States
  const [fromdate, setFromdate] = useState<string>('2026-11-01');
  const [todate, setTodate] = useState<string>('2026-11-15');
  const [percentageThreshold, setPercentageThreshold] = useState<number>(50);

  // Main Data States
  const [reportItems, setReportItems] = useState<SlowMovingItem[]>([]);
  const [summary, setSummary] = useState<SlowMovingSummary>({
    total_slow_moving_products: 0,
    total_open_stock: 0,
    total_purchased_stock: 0,
    total_stock: 0,
    total_orders_qty: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'list' | 'analytics'>('list');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [velocityFilter, setVelocityFilter] = useState<string>('ALL'); // ALL, 0, 0.1-10, 10.1-25, 25.1-50
  const [stockFilter, setStockFilter] = useState<string>('ALL'); // ALL, >0, >10, >50, zero_sold

  // Sorting (Default by sales_percentage asc: slowest moving first)
  const [sortField, setSortField] = useState<keyof SlowMovingItem>('sales_percentage');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // ---------------------------------------------------------------------------
  // FETCH SLOW MOVING INVENTORY REPORT (GET /reports/report/slow_moving)
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(
    async (
      fromDateParam = fromdate,
      toDateParam = todate,
      pctParam = percentageThreshold
    ) => {
      setLoading(true);
      setError(null);

      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
      const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
      const requestUrl = `https://v2.lakeetech.com/reports/report/slow_moving?fromdate=${encodeURIComponent(
        fromDateParam
      )}&todate=${encodeURIComponent(toDateParam)}&percentage=${encodeURIComponent(pctParam)}`;

      const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;

      console.group('%c📊 [SLOW MOVING INVENTORY REPORT] Request & cURL', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', requestUrl);
      console.log('%cFrom Date:', 'color: #8b5cf6;', fromDateParam);
      console.log('%cTo Date:', 'color: #8b5cf6;', toDateParam);
      console.log('%cPercentage Threshold:', 'color: #ec4899;', `${pctParam}%`);
      console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();

      try {
        const response = await axiosInstance.get<SlowMovingApiResponse>('/reports/report/slow_moving', {
          params: {
            fromdate: fromDateParam,
            todate: toDateParam,
            percentage: pctParam,
          },
          headers: {
            accept: 'application/json',
          },
        });

        console.group('%c✅ [SLOW MOVING INVENTORY REPORT] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
        console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
        console.log('%cFilters Returned:', 'color: #8b5cf6;', response.data?.filters);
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
          const totalOpen = items.reduce((acc, curr) => acc + (Number(curr.open_stock) || 0), 0);
          const totalPurchased = items.reduce((acc, curr) => acc + (Number(curr.stock_purchased) || 0), 0);
          const totalStk = items.reduce((acc, curr) => acc + (Number(curr.total_stock) || 0), 0);
          const totalOrders = items.reduce((acc, curr) => acc + (Number(curr.orders_qty) || 0), 0);
          setSummary({
            total_slow_moving_products: items.length,
            total_open_stock: totalOpen,
            total_purchased_stock: totalPurchased,
            total_stock: totalStk,
            total_orders_qty: totalOrders,
          });
        }

        setCurrentPage(1);
      } catch (err: any) {
        console.group('%c❌ [SLOW MOVING INVENTORY REPORT] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
        console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
        console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
        console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
        console.log(curlCommand);
        console.groupEnd();

        const errMsg = err.response?.data?.message || err.message || 'Failed to load Slow Moving Inventory Report.';
        setError(errMsg);
        toast.error(errMsg);
      } finally {
        setLoading(false);
      }
    },
    [fromdate, todate, percentageThreshold]
  );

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
    fetchReport(fromStr, toStr, percentageThreshold);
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

    // Velocity / Sales Percentage tier filter
    if (velocityFilter !== 'ALL') {
      result = result.filter((item) => {
        const rate = Number(item.sales_percentage) || 0;
        if (velocityFilter === '0') return rate === 0;
        if (velocityFilter === '0.1-10') return rate > 0 && rate <= 10;
        if (velocityFilter === '10.1-25') return rate > 10 && rate <= 25;
        if (velocityFilter === '25.1-50') return rate > 25 && rate <= 50;
        return true;
      });
    }

    // Stock Quantity filter
    if (stockFilter !== 'ALL') {
      result = result.filter((item) => {
        const totalStk = Number(item.total_stock) || 0;
        const orders = Number(item.orders_qty) || 0;
        if (stockFilter === '>0') return totalStk > 0;
        if (stockFilter === '>10') return totalStk > 10;
        if (stockFilter === '>50') return totalStk > 50;
        if (stockFilter === 'zero_sold') return orders === 0;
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
  }, [reportItems, searchQuery, velocityFilter, stockFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedItems.length / pageSize));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedItems.slice(start, start + pageSize);
  }, [filteredAndSortedItems, currentPage, pageSize]);

  const handleSort = (field: keyof SlowMovingItem) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      // For sales_percentage default asc (slowest first); for total_stock or orders default desc
      setSortOrder(field === 'sales_percentage' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (reportItems.length === 0) {
      toast.error('No slow moving inventory records to export.');
      return;
    }

    try {
      const exportRows = filteredAndSortedItems.map((item, idx) => ({
        '#': idx + 1,
        'Product ID': item.product_id,
        'SKU Code': item.product_code,
        'Product Name': item.product_name,
        'Opening Stock': item.open_stock,
        'Stock Purchased': item.stock_purchased,
        'Total Stock': item.total_stock,
        'Orders Qty (Sold)': item.orders_qty,
        'Sales Percentage (%)': `${Number(item.sales_percentage || 0).toFixed(2)}%`,
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, 'Slow Moving Inventory');

      const fileName = `Slow_Moving_Inventory_Report_${fromdate}_to_${todate}_thresh_${percentageThreshold}pct.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} slow moving inventory rows!`);
    } catch (err: any) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel report.');
    }
  };

  // ---------------------------------------------------------------------------
  // ANALYTICS DATA COMPUTATIONS
  // ---------------------------------------------------------------------------
  const { velocityChartData, pieData, top10ByStock, zeroSalesCount, overallSellThrough } = useMemo(() => {
    const buckets = [
      { name: '0% (No Sales)', min: 0, max: 0, count: 0, stock: 0, orders: 0, color: '#ef4444' },
      { name: '0.1% - 10%', min: 0.001, max: 10, count: 0, stock: 0, orders: 0, color: '#f97316' },
      { name: '10.1% - 25%', min: 10.001, max: 25, count: 0, stock: 0, orders: 0, color: '#f59e0b' },
      { name: '25.1% - 40%', min: 25.001, max: 40, count: 0, stock: 0, orders: 0, color: '#3b82f6' },
      { name: `40.1% - ${percentageThreshold}%`, min: 40.001, max: percentageThreshold, count: 0, stock: 0, orders: 0, color: '#10b981' },
    ];

    let zeroSales = 0;
    let totalStockAll = 0;
    let totalOrdersAll = 0;

    reportItems.forEach((item) => {
      const rate = Number(item.sales_percentage) || 0;
      const stock = Number(item.total_stock) || 0;
      const orders = Number(item.orders_qty) || 0;

      totalStockAll += stock;
      totalOrdersAll += orders;

      if (rate === 0) {
        zeroSales += 1;
        buckets[0].count += 1;
        buckets[0].stock += stock;
        buckets[0].orders += orders;
      } else {
        const b = buckets.slice(1).find((bucket) => rate > bucket.min && rate <= bucket.max);
        if (b) {
          b.count += 1;
          b.stock += stock;
          b.orders += orders;
        }
      }
    });

    const velocityData = buckets.map((b) => ({
      name: b.name,
      Products: b.count,
      TotalStock: b.stock,
      OrdersSold: b.orders,
    }));

    const pie = buckets
      .filter((b) => b.count > 0)
      .map((b) => ({
        name: b.name,
        value: b.count,
        stock: b.stock,
        color: b.color,
      }));

    const top10 = [...reportItems]
      .sort((a, b) => (Number(b.total_stock) || 0) - (Number(a.total_stock) || 0))
      .slice(0, 10)
      .map((item) => ({
        sku: item.product_code || `ID:${item.product_id}`,
        name: item.product_name || item.product_code,
        totalStock: Number(item.total_stock) || 0,
        orders: Number(item.orders_qty) || 0,
        salesPct: Number(item.sales_percentage) || 0,
      }));

    const sellThrough = totalStockAll > 0 ? ((totalOrdersAll / totalStockAll) * 100).toFixed(2) : '0.00';

    return {
      velocityChartData: velocityData,
      pieData: pie,
      top10ByStock: top10,
      zeroSalesCount: zeroSales,
      overallSellThrough: sellThrough,
    };
  }, [reportItems, percentageThreshold]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">
      {/* Control Bar: Filters, Datepickers, Percentage Threshold & Inline Summary Statistics */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Slow Moving Inventory
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Slow Moving SKUs:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {(summary.total_slow_moving_products || reportItems.length).toLocaleString()}{' '}
                <span className="text-[11px] font-normal text-slate-400">(&le; {percentageThreshold}% rate)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Opening:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {(summary.total_open_stock || 0).toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Inwarded:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {(summary.total_purchased_stock || 0).toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <AlertTriangle size={14} className="text-orange-600 dark:text-orange-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Stock:</span>
              <span className="font-bold text-orange-600 dark:text-orange-400">
                {(summary.total_stock || 0).toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <ShoppingCart size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Orders Sold:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {(summary.total_orders_qty || 0).toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <TrendingDown size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Zero Sales:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {zeroSalesCount.toLocaleString()}{' '}
                <span className="text-[11px] font-normal text-slate-400">({overallSellThrough}% sell-through)</span>
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Datepickers, Percentage, and Apply Button */}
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

            {/* Percentage Threshold Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
              <Percent size={13} className="text-amber-500" />
              <span className="text-[11px] font-bold text-slate-500">Max Sales %:</span>
              <input
                type="number"
                min={1}
                max={100}
                value={percentageThreshold}
                onChange={(e) => setPercentageThreshold(Math.max(1, Math.min(100, Number(e.target.value) || 50)))}
                className="w-12 bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none text-right font-mono"
              />
              <span className="text-xs font-bold text-slate-400">%</span>
            </div>

            {/* Percentage Quick Pills */}
            <div className="hidden lg:flex items-center gap-1 text-[11px]">
              {[10, 25, 50, 75].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    setPercentageThreshold(pct);
                    fetchReport(fromdate, todate, pct);
                  }}
                  className={`px-2 py-1 rounded-lg font-bold transition-colors ${
                    percentageThreshold === pct
                      ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  &le;{pct}%
                </button>
              ))}
            </div>

            {/* Apply Button */}
            <button
              onClick={() => fetchReport(fromdate, todate, percentageThreshold)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Apply Filter</span>
            </button>

            {/* Quick Presets */}
            <div className="hidden xl:flex items-center gap-1 pl-2 border-l border-slate-200 dark:border-slate-800 text-[11px]">
              <span className="text-slate-400 font-medium mr-1">Date:</span>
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
                    ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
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
                    ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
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
              title="Export Slow Moving Report to Excel"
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
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>

          {/* Velocity Tier Filter */}
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-slate-400" />
            <span className="text-[11px] font-semibold text-slate-400">Velocity:</span>
            <select
              value={velocityFilter}
              onChange={(e) => {
                setVelocityFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Rates (&le; {percentageThreshold}%)</option>
              <option value="0">0% (Zero Orders)</option>
              <option value="0.1-10">0.1% - 10% (Critically Slow)</option>
              <option value="10.1-25">10.1% - 25% (Low Velocity)</option>
              <option value="25.1-50">25.1% - 50% (Moderate)</option>
            </select>
          </div>

          {/* Stock Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400">Stock Qty:</span>
            <select
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Stock Levels</option>
              <option value=">0">&gt; 0 Units Total</option>
              <option value=">10">&gt; 10 Units Total</option>
              <option value=">50">&gt; 50 Units Total</option>
              <option value="zero_sold">0 Orders Sold</option>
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
            <RefreshCw size={36} className="animate-spin text-amber-600 mb-3" />
            <p className="text-sm font-semibold">Loading Slow Moving Inventory Report...</p>
            <p className="text-xs text-slate-400 mt-1">Analyzing low turnover stock across warehouse inventory</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4 text-center">
            <AlertTriangle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Unable to Fetch Slow Moving Data</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{error}</p>
            <button
              onClick={() => fetchReport(fromdate, todate, percentageThreshold)}
              className="mt-4 px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Retry Load
            </button>
          </div>
        ) : filteredAndSortedItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-center px-4">
            <Boxes size={44} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Slow Moving Inventory Found</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No products match the selected criteria for {fromdate} to {todate} (Threshold: &le; {percentageThreshold}%). Try adjusting the threshold or date range.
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
                      className="py-2.5 px-3 cursor-pointer hover:text-amber-600 transition-colors"
                    >
                      <div className="flex items-center gap-1">
                        <span>Product SKU</span>
                        {sortField === 'product_code' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('product_name')}
                      className="py-2.5 px-3 cursor-pointer hover:text-amber-600 transition-colors"
                    >
                      <div className="flex items-center gap-1">
                        <span>Product Name</span>
                        {sortField === 'product_name' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('open_stock')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-amber-600 transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Opening Stock</span>
                        {sortField === 'open_stock' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('stock_purchased')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-amber-600 transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Purchased Stock</span>
                        {sortField === 'stock_purchased' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('total_stock')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-amber-600 transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Total Stock</span>
                        {sortField === 'total_stock' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('orders_qty')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-amber-600 transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Orders Qty</span>
                        {sortField === 'orders_qty' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('sales_percentage')}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-amber-600 transition-colors min-w-[130px]"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Sales %</span>
                        {sortField === 'sales_percentage' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {paginatedItems.map((item, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;
                    const pct = Number(item.sales_percentage) || 0;

                    // Sales percentage badge styling
                    let badgeColor = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
                    let barColor = 'bg-emerald-500';

                    if (pct === 0) {
                      badgeColor = 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800/50 font-bold';
                      barColor = 'bg-red-500';
                    } else if (pct <= 10) {
                      badgeColor = 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 border-orange-200 dark:border-orange-800/50 font-bold';
                      barColor = 'bg-orange-500';
                    } else if (pct <= 25) {
                      badgeColor = 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800/50';
                      barColor = 'bg-amber-500';
                    } else if (pct <= 40) {
                      badgeColor = 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800/50';
                      barColor = 'bg-blue-500';
                    }

                    return (
                      <tr key={`${item.product_id}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 text-center text-slate-400 text-[11px] font-mono">
                          {rowNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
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
                          <span className="text-slate-600 dark:text-slate-400 font-mono text-xs">
                            {(Number(item.open_stock) || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="text-slate-600 dark:text-slate-400 font-mono text-xs">
                            {(Number(item.stock_purchased) || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-mono">
                            {(Number(item.total_stock) || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {(Number(item.orders_qty) || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border ${badgeColor}`}>
                              {pct.toFixed(2)}%
                            </span>
                            {/* Mini progress bar relative to threshold */}
                            <div className="w-16 h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${barColor}`}
                                style={{
                                  width: `${Math.min(100, (pct / Math.max(1, percentageThreshold)) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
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
              {/* Velocity Breakdown Bar Chart (7 Cols) */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Layers size={14} className="text-amber-600" />
                      Sales Velocity Distribution (Products vs Stock Units)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Comparison of SKU count and total stock volume across turnover tiers.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={velocityChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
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
                      <Bar dataKey="Products" fill="#f59e0b" radius={[4, 4, 0, 0]} name="SKU Count" />
                      <Bar dataKey="TotalStock" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Stock Units" />
                      <Bar dataKey="OrdersSold" fill="#10b981" radius={[4, 4, 0, 0]} name="Orders Sold" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Turnover Velocity Ratio Donut (5 Cols) */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <PieChartIcon size={14} className="text-rose-600" />
                      Turnover Velocity Ratio
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Proportion of products categorized by conversion speed.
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
                          `${val} Products (${item.payload.stock} units)`,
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

              {/* Top 10 Slow Moving Items by Stock (12 Cols) */}
              <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <AlertTriangle size={14} className="text-amber-500" />
                      Top 10 Slow Moving Products by Total Stock Volume
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Highest stock holding items with sluggish customer demand.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={top10ByStock}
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
                          `${val} Units in Stock (Sold: ${item.payload.orders}, Sales Rate: ${item.payload.salesPct}%)`,
                          item.payload.name,
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                        }}
                      />
                      <Bar dataKey="totalStock" fill="#f59e0b" radius={[0, 4, 4, 0]} name="Total Stock Units" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Standalone Graph Popup Modal */}
      <SlowMovingGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        data={filteredAndSortedItems}
        summary={summary}
        fromdate={fromdate}
        todate={todate}
        percentageThreshold={percentageThreshold}
      />
    </div>
  );
}
