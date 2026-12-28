'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RefreshCw,
  Search,
  Calendar,
  Layers,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  FileSpreadsheet,
  PieChart as PieChartIcon,
  TrendingUp,
  SlidersHorizontal,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Award,
  Zap,
  BarChart3,
  Package,
  CalendarDays,
  Filter
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import CohortDispatchGraphModal, {
  CohortDispatchRow,
} from './CohortDispatchGraphModal';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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

interface CohortDispatchApiResponse {
  status: string;
  filters?: {
    order_date?: string;
  };
  columns?: string[];
  data?: CohortDispatchRow[];
}

const COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444'];

export default function CohortDispatchClient() {
  // Default to current date (e.g. 2026-11-11)
  const [orderDate, setOrderDate] = useState<string>(() => {
    const now = new Date();
    return now.toISOString().split('T')[0];
  });

  // Main Data States
  const [reportRows, setReportRows] = useState<CohortDispatchRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [apiOrderDate, setApiOrderDate] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'matrix' | 'analytics'>('matrix');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);
  const [copiedClient, setCopiedClient] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [complianceFilter, setComplianceFilter] = useState<string>('ALL'); // ALL, DAY1_100, DAY3_100, DAY7_100, PENDING

  // Sorting
  const [sortField, setSortField] = useState<'slno' | 'client_name' | 'total_orders' | 'day1_percentage' | 'day7_percentage'>('total_orders');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // ---------------------------------------------------------------------------
  // FETCH COHORT DISPATCH REPORT (GET /reports/report/cohort_dispatch?order_date=YYYY-MM-DD)
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(
    async (selectedDate = orderDate) => {
      setLoading(true);
      setError(null);

      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
      const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
      const requestUrl = `https://v2.lakeetech.com/reports/report/cohort_dispatch?order_date=${encodeURIComponent(
        selectedDate
      )}`;

      const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;

      console.group('%c📊 [COHORT DISPATCH SPEED] Request & cURL', 'color: #6366f1; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', requestUrl);
      console.log('%cOrder Date Cohort:', 'color: #8b5cf6;', selectedDate);
      console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();

      try {
        const response = await axiosInstance.get<CohortDispatchApiResponse>(
          '/reports/report/cohort_dispatch',
          {
            params: {
              order_date: selectedDate,
            },
            headers: {
              accept: 'application/json',
            },
          }
        );

        console.group('%c✅ [COHORT DISPATCH SPEED] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
        console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
        console.log('%cFilters:', 'color: #8b5cf6;', response.data?.filters);
        console.log('%cColumns Count:', 'color: #f59e0b; font-weight: bold;', response.data?.columns?.length ?? 0);
        console.log('%cClients Count:', 'color: #0ea5e9; font-weight: bold;', response.data?.data?.length ?? 0);
        console.log('\n%c📋 cURL Used:', 'color: #64748b;', curlCommand);
        console.groupEnd();

        const resData = response.data;
        const rows = Array.isArray(resData?.data) ? resData.data : [];
        const cols = Array.isArray(resData?.columns) ? resData.columns : [];

        setReportRows(rows);
        setColumns(cols);
        setApiOrderDate(resData?.filters?.order_date || selectedDate);

        setCurrentPage(1);
      } catch (err: any) {
        console.group('%c❌ [COHORT DISPATCH SPEED] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
        console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
        console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
        console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
        console.log(curlCommand);
        console.groupEnd();

        const errMsg =
          err.response?.data?.message || err.message || 'Failed to load Cohort Dispatch Speed Report.';
        setError(errMsg);
        toast.error(errMsg);
      } finally {
        setLoading(false);
      }
    },
    [orderDate]
  );

  useEffect(() => {
    fetchReport(orderDate);
  }, [fetchReport, orderDate]);

  // Quick date presets
  const applyDatePreset = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const dateStr = d.toISOString().split('T')[0];
    setOrderDate(dateStr);
    fetchReport(dateStr);
  };

  // Copy client name handler
  const handleCopyClient = (name: string) => {
    if (!name) return;
    navigator.clipboard.writeText(name);
    setCopiedClient(name);
    toast.success(`Copied client name: ${name}`);
    setTimeout(() => setCopiedClient(null), 2000);
  };

  // ---------------------------------------------------------------------------
  // FILTERING & SORTING
  // ---------------------------------------------------------------------------
  const filteredAndSortedRows = useMemo(() => {
    let result = [...reportRows];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (row) =>
          (row.client_name || '').toLowerCase().includes(q) ||
          String(row.slno).includes(q)
      );
    }

    // Compliance filter
    if (complianceFilter !== 'ALL') {
      result = result.filter((row) => {
        const d1Pct = Number(row.day1_percentage) || 0;
        const d3Pct = Number(row.day3_percentage) || 0;
        const d7Pct = Number(row.day7_percentage) || 0;

        if (complianceFilter === 'DAY1_100') return d1Pct >= 100;
        if (complianceFilter === 'DAY3_100') return d3Pct >= 100;
        if (complianceFilter === 'DAY7_100') return d7Pct >= 100;
        if (complianceFilter === 'PENDING') return d7Pct < 100;
        return true;
      });
    }

    // Sorting
    result.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (valA === null || valA === undefined) valA = 0;
      if (valB === null || valB === undefined) valB = 0;

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }

      valA = String(valA).toLowerCase();
      valB = String(valB).toLowerCase();
      return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
    });

    return result;
  }, [reportRows, searchQuery, complianceFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, currentPage, pageSize]);

  const handleSort = (field: 'slno' | 'client_name' | 'total_orders' | 'day1_percentage' | 'day7_percentage') => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder(field === 'client_name' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (reportRows.length === 0) {
      toast.error('No cohort dispatch data available to export.');
      return;
    }

    try {
      const exportRows = filteredAndSortedRows.map((row, idx) => ({
        '#': idx + 1,
        'Sl No': row.slno,
        'Client Name': row.client_name,
        'Total Child Orders': row.total_orders,
        'Day 1 Count': row.day1_count,
        'Day 1 %': `${row.day1_percentage}%`,
        'Day 2 Count': row.day2_count,
        'Day 2 %': `${row.day2_percentage}%`,
        'Day 3 Count': row.day3_count,
        'Day 3 %': `${row.day3_percentage}%`,
        'Day 4 Count': row.day4_count,
        'Day 4 %': `${row.day4_percentage}%`,
        'Day 5 Count': row.day5_count,
        'Day 5 %': `${row.day5_percentage}%`,
        'Day 6 Count': row.day6_count,
        'Day 6 %': `${row.day6_percentage}%`,
        'Day 7 Count': row.day7_count,
        'Day 7 %': `${row.day7_percentage}%`,
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, 'Cohort Dispatch Speed');

      const fileName = `Cohort_Dispatch_Speed_${apiOrderDate || orderDate}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} cohort client rows!`);
    } catch (err: any) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel report.');
    }
  };

  // ---------------------------------------------------------------------------
  // OVERALL KPIS & ANALYTICS COMPUTATION
  // ---------------------------------------------------------------------------
  const {
    totalCohortOrders,
    day1Dispatched,
    day1OverallPct,
    day3OverallPct,
    day7OverallPct,
    undispatchedCount,
    progressionData,
    pieData,
  } = useMemo(() => {
    const totalOrders = reportRows.reduce((s, r) => s + (Number(r.total_orders) || 0), 0);
    const d1Count = reportRows.reduce((s, r) => s + (Number(r.day1_count) || 0), 0);
    const d3Count = reportRows.reduce((s, r) => s + (Number(r.day3_count) || 0), 0);
    const d7Count = reportRows.reduce((s, r) => s + (Number(r.day7_count) || 0), 0);

    const d1Pct = totalOrders > 0 ? ((d1Count / totalOrders) * 100).toFixed(1) : '0';
    const d3Pct = totalOrders > 0 ? ((d3Count / totalOrders) * 100).toFixed(1) : '0';
    const d7Pct = totalOrders > 0 ? ((d7Count / totalOrders) * 100).toFixed(1) : '0';
    const pending = Math.max(0, totalOrders - d7Count);

    let prevCount = 0;
    const progression = [1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
      const cumCount = reportRows.reduce((s, r) => s + (Number(r[`day${dayNum}_count`]) || 0), 0);
      const cumPct = totalOrders > 0 ? Number(((cumCount / totalOrders) * 100).toFixed(1)) : 0;
      const incCount = dayNum === 1 ? cumCount : Math.max(0, cumCount - prevCount);
      prevCount = cumCount;

      return {
        day: `Day ${dayNum}`,
        cumulativeCount: cumCount,
        cumulativeRate: cumPct,
        incrementalCount: incCount,
      };
    });

    const day2to3Count = Math.max(0, d3Count - d1Count);
    const day4to7Count = Math.max(0, d7Count - d3Count);

    const pie = [
      { name: 'Day 1 (Same Day)', value: d1Count, color: '#10b981' },
      { name: 'Day 2 - 3 (Prompt)', value: day2to3Count, color: '#3b82f6' },
      { name: 'Day 4 - 7 (Extended)', value: day4to7Count, color: '#f59e0b' },
      { name: 'Unfulfilled (> Day 7)', value: pending, color: '#ef4444' },
    ].filter((p) => p.value > 0);

    return {
      totalCohortOrders: totalOrders,
      day1Dispatched: d1Count,
      day1OverallPct: d1Pct,
      day3OverallPct: d3Pct,
      day7OverallPct: d7Pct,
      undispatchedCount: pending,
      progressionData: progression,
      pieData: pie,
    };
  }, [reportRows]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">
      {/* Control Bar: Filters, Date Picker & Inline Summary Statistics */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Cohort Dispatch
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Cohort Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalCohortOrders.toLocaleString()}{' '}
                <span className="text-[11px] font-normal text-slate-400">({reportRows.length} clients)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Zap size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Day 1:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {day1OverallPct}%{' '}
                <span className="text-[11px] font-normal text-slate-400">({day1Dispatched.toLocaleString()} units)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <TrendingUp size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Day 3:</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {day3OverallPct}%
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Award size={14} className="text-teal-600 dark:text-teal-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Day 7:</span>
              <span className="font-bold text-teal-600 dark:text-teal-400">
                {day7OverallPct}%
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Calendar size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Cohort Date:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {apiOrderDate || orderDate}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Datepicker and Quick Presets */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Order Date Input */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
              <CalendarDays size={14} className="text-indigo-500" />
              <span className="text-[11px] font-bold text-slate-500">Order Date:</span>
              <input
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyDatePreset(0)}
                className="px-2 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset(1)}
                className="px-2 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset(4)}
                className="px-2 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                4D Ago
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset(7)}
                className="px-2 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                7D Ago
              </button>
            </div>

            {/* Fetch Button */}
            <button
              onClick={() => fetchReport(orderDate)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
              title="Apply Date & Reload Cohort"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Load Cohort</span>
            </button>
          </div>

          {/* Right: Actions, Tabs & Export */}
          <div className="flex items-center gap-2">
            {/* View Mode Tabs */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <button
                onClick={() => setActiveTab('matrix')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  activeTab === 'matrix'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Layers size={13} />
                <span>Cohort Matrix</span>
              </button>
              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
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
              title="Open Fullscreen Analytics Modal"
            >
              <Eye size={13} />
              <span className="hidden sm:inline">Graph Popup</span>
            </button>

            {/* Export Excel */}
            <button
              onClick={handleExportExcel}
              disabled={reportRows.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              title="Export Cohort Matrix to Excel"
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
              placeholder="Search by client name..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>

          {/* Compliance Filter Dropdown */}
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-slate-400" />
            <span className="text-[11px] font-semibold text-slate-400">Clearance:</span>
            <select
              value={complianceFilter}
              onChange={(e) => {
                setComplianceFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Clients ({reportRows.length})</option>
              <option value="DAY1_100">100% on Day 1 (Instant Clear)</option>
              <option value="DAY3_100">100% by Day 3 (Prompt)</option>
              <option value="DAY7_100">100% by Day 7 (Week Complete)</option>
              <option value="PENDING">&lt; 100% by Day 7 (Backlogged)</option>
            </select>
          </div>

          {/* Showing Count */}
          <div className="text-[11px] font-medium text-slate-400 ml-auto">
            Filtered: <span className="font-bold text-slate-700 dark:text-slate-200">{filteredAndSortedRows.length}</span> of {reportRows.length} Clients
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500">
            <RefreshCw size={36} className="animate-spin text-indigo-600 mb-3" />
            <p className="text-sm font-semibold">Loading Cohort Dispatch Speed Report...</p>
            <p className="text-xs text-slate-400 mt-1">
              Analyzing child order dispatch timeline from Day 1 to Day 7 for cohort {orderDate}
            </p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4 text-center">
            <AlertTriangle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Unable to Fetch Cohort Dispatch Data</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{error}</p>
            <button
              onClick={() => fetchReport(orderDate)}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Retry Load
            </button>
          </div>
        ) : filteredAndSortedRows.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-center px-4">
            <Package size={44} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Orders Found for this Cohort Date</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No orders were placed on {orderDate}. Try picking another date from the presets above.
            </p>
          </div>
        ) : activeTab === 'matrix' ? (
          /* TAB 1: COHORT PROGRESSION MATRIX TABLE */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                  <tr>
                    {/* Sticky Sl No */}
                    <th
                      onClick={() => handleSort('slno')}
                      className="py-2.5 px-3 w-12 text-center sticky left-0 z-30 bg-slate-50 dark:bg-slate-950/90 cursor-pointer hover:text-indigo-600 transition-colors shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>#</span>
                        {sortField === 'slno' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Sticky Client Name */}
                    <th
                      onClick={() => handleSort('client_name')}
                      className="py-2.5 px-4 min-w-[200px] sticky left-12 z-30 bg-slate-50 dark:bg-slate-950/90 cursor-pointer hover:text-indigo-600 transition-colors shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Client Name</span>
                        {sortField === 'client_name' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Total Orders Column */}
                    <th
                      onClick={() => handleSort('total_orders')}
                      className="py-2.5 px-3 text-right min-w-[110px] cursor-pointer hover:text-indigo-600 transition-colors bg-indigo-50/40 dark:bg-indigo-950/20"
                    >
                      <div className="flex items-center justify-end gap-1 text-indigo-700 dark:text-indigo-400">
                        <span>Total Orders</span>
                        {sortField === 'total_orders' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Day 1 to Day 7 Columns */}
                    {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => (
                      <th
                        key={dayNum}
                        onClick={() => {
                          if (dayNum === 1) handleSort('day1_percentage');
                          if (dayNum === 7) handleSort('day7_percentage');
                        }}
                        className={`py-2 px-2.5 text-center min-w-[95px] border-l border-slate-100 dark:border-slate-800 ${
                          dayNum === 1 || dayNum === 7 ? 'cursor-pointer hover:text-indigo-600' : ''
                        }`}
                      >
                        <div className="flex flex-col items-center">
                          <span className="text-[11px] font-bold">Day {dayNum}</span>
                          <span className="text-[9px] font-normal text-slate-400">
                            {dayNum === 1 ? 'Same Day' : dayNum === 7 ? 'Week 1' : `T+${dayNum - 1}`}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {paginatedRows.map((row, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;

                    return (
                      <tr
                        key={`${row.slno}-${idx}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        {/* Sticky Index Cell */}
                        <td className="py-2.5 px-3 text-center text-slate-400 text-[11px] font-mono sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]">
                          {row.slno || rowNumber}
                        </td>

                        {/* Sticky Client Name Cell */}
                        <td className="py-2.5 px-4 sticky left-12 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]">
                          <div className="flex items-center justify-between gap-2 max-w-[220px]">
                            <span
                              className="font-semibold text-slate-900 dark:text-slate-100 truncate text-xs"
                              title={row.client_name}
                            >
                              {row.client_name}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyClient(row.client_name)}
                              className="text-slate-300 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                              title="Copy Client Name"
                            >
                              {copiedClient === row.client_name ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Total Orders Cell */}
                        <td className="py-2.5 px-3 text-right bg-indigo-50/20 dark:bg-indigo-950/10">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {(Number(row.total_orders) || 0).toLocaleString()}
                          </span>
                        </td>

                        {/* Day 1 to Day 7 Cells */}
                        {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                          const count = Number(row[`day${dayNum}_count`]) || 0;
                          const pct = Number(row[`day${dayNum}_percentage`]) || 0;
                          const isComplete = pct >= 100;
                          const isPartial = pct > 0 && pct < 100;

                          return (
                            <td
                              key={dayNum}
                              className="py-2.5 px-2 text-center border-l border-slate-100 dark:border-slate-800/60"
                            >
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  {count}
                                </span>
                                {isComplete ? (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60"
                                    title={`Day ${dayNum}: 100% (${count} orders)`}
                                  >
                                    <CheckCircle2 size={9} />
                                    100%
                                  </span>
                                ) : isPartial ? (
                                  <span
                                    className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60"
                                    title={`Day ${dayNum}: ${pct}% (${count} orders)`}
                                  >
                                    {pct}%
                                  </span>
                                ) : (
                                  <span className="text-slate-300 dark:text-slate-600 text-[10px] font-mono">
                                    0%
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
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
                  {Math.min(currentPage * pageSize, filteredAndSortedRows.length)}
                </span>{' '}
                of <span className="font-bold text-slate-800 dark:text-slate-200">{filteredAndSortedRows.length}</span> clients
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
              {/* Cumulative Progression Curve (7 Cols) */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-indigo-600" />
                      Cumulative Clearance Progression (Day 1 to Day 7)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Progression of all child orders placed on {orderDate} dispatched day by day.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cohortRateGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => [
                          `${val}% (${item.payload.cumulativeCount.toLocaleString()} orders)`,
                          'Cumulative Dispatched',
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                      <Area
                        type="monotone"
                        dataKey="cumulativeRate"
                        name="Cumulative Dispatched %"
                        stroke="#6366f1"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#cohortRateGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Turnover Velocity Ratio Donut (5 Cols) */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <PieChartIcon size={14} className="text-emerald-600" />
                      Turnaround Velocity Stages
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Breakdown of fulfillment speed buckets.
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
                        formatter={(val: any, name: any) => [
                          `${val.toLocaleString()} orders (${(
                            (val / Math.max(1, totalCohortOrders)) *
                            100
                          ).toFixed(1)}%)`,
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

              {/* Incremental Daily Volume Bar Chart (12 Cols) */}
              <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <BarChart3 size={14} className="text-indigo-600" />
                      Daily Incremental Order Clearance
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Volume of orders dispatched on each specific day following placement.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                      <Bar dataKey="incrementalCount" fill="#6366f1" radius={[4, 4, 0, 0]} name="Orders Cleared" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Standalone Graph Popup Modal */}
      <CohortDispatchGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        data={reportRows}
        orderDate={apiOrderDate || orderDate}
      />
    </div>
  );
}
