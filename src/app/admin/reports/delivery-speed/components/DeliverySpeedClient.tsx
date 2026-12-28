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
  Truck,
  Filter
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import DeliverySpeedGraphModal, {
  DeliverySpeedRow,
} from './DeliverySpeedGraphModal';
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

interface DeliverySpeedApiResponse {
  status: string;
  filters?: {
    target_date?: string;
    date_type_selected?: string;
    group_by_selected?: string;
  };
  columns?: string[];
  data?: DeliverySpeedRow[];
}

const COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444'];

export default function DeliverySpeedClient() {
  // Target Date State - defaults to current date (e.g. 2026-11-11)
  const [targetDate, setTargetDate] = useState<string>(() => {
    const now = new Date();
    return now.toISOString().split('T')[0];
  });

  // Date Type State: "" | "execution" | "dispatch" (Defaults to "dispatch")
  const [dateType, setDateType] = useState<string>('dispatch');

  // Group By State: "" | "client" | "courier" (Defaults to "client")
  const [groupBy, setGroupBy] = useState<string>('client');

  // Main Data States
  const [reportRows, setReportRows] = useState<DeliverySpeedRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [apiTargetDate, setApiTargetDate] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'matrix' | 'analytics'>('matrix');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);
  const [copiedEntity, setCopiedEntity] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('ALL'); // ALL, FULLY_DELIVERED, PARTIAL_DELIVERED, ZERO_DELIVERED

  // Sorting
  const [sortField, setSortField] = useState<'slno' | 'name' | 'total_orders' | 'total_delivered' | 'day10_percentage'>('total_orders');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // ---------------------------------------------------------------------------
  // FETCH DELIVERY SPEED REPORT (GET /reports/report/delivery?date=X&date_type=Y&group_by=Z)
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(
    async (
      selectedDate = targetDate,
      selectedDateType = dateType,
      selectedGroupBy = groupBy
    ) => {
      setLoading(true);
      setError(null);

      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
      const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";

      const queryParams: Record<string, string> = {
        date: selectedDate,
      };
      if (selectedDateType) queryParams.date_type = selectedDateType;
      if (selectedGroupBy) queryParams.group_by = selectedGroupBy;

      const queryString = new URLSearchParams(queryParams).toString();
      const requestUrl = `https://v2.lakeetech.com/reports/report/delivery?${queryString}`;

      const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;

      console.group('%c📊 [DELIVERY SPEED PERFORMANCE] Request & cURL', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', requestUrl);
      console.log('%cTarget Date:', 'color: #8b5cf6;', selectedDate);
      console.log('%cDate Type:', 'color: #f59e0b;', selectedDateType || '(none)');
      console.log('%cGroup By:', 'color: #ec4899;', selectedGroupBy || '(none)');
      console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();

      try {
        const response = await axiosInstance.get<DeliverySpeedApiResponse>(
          '/reports/report/delivery',
          {
            params: queryParams,
            headers: {
              accept: 'application/json',
            },
          }
        );

        console.group('%c✅ [DELIVERY SPEED PERFORMANCE] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
        console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
        console.log('%cFilters:', 'color: #8b5cf6;', response.data?.filters);
        console.log('%cColumns Count:', 'color: #f59e0b; font-weight: bold;', response.data?.columns?.length ?? 0);
        console.log('%cRecords Count:', 'color: #0ea5e9; font-weight: bold;', response.data?.data?.length ?? 0);
        console.log('\n%c📋 cURL Used:', 'color: #64748b;', curlCommand);
        console.groupEnd();

        const resData = response.data;
        const rows = Array.isArray(resData?.data) ? resData.data : [];
        const cols = Array.isArray(resData?.columns) ? resData.columns : [];

        setReportRows(rows);
        setColumns(cols);
        setApiTargetDate(resData?.filters?.target_date || selectedDate);

        setCurrentPage(1);
      } catch (err: any) {
        console.group('%c❌ [DELIVERY SPEED PERFORMANCE] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
        console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
        console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
        console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
        console.log(curlCommand);
        console.groupEnd();

        const errMsg =
          err.response?.data?.message || err.message || 'Failed to load Delivery Speed Performance Report.';
        setError(errMsg);
        toast.error(errMsg);
      } finally {
        setLoading(false);
      }
    },
    [targetDate, dateType, groupBy]
  );

  useEffect(() => {
    fetchReport(targetDate, dateType, groupBy);
  }, [fetchReport, targetDate, dateType, groupBy]);

  // Quick date presets
  const applyDatePreset = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const dateStr = d.toISOString().split('T')[0];
    setTargetDate(dateStr);
    fetchReport(dateStr, dateType, groupBy);
  };

  // Copy entity name handler
  const handleCopyEntity = (name: string) => {
    if (!name) return;
    navigator.clipboard.writeText(name);
    setCopiedEntity(name);
    toast.success(`Copied: ${name}`);
    setTimeout(() => setCopiedEntity(null), 2000);
  };

  // ---------------------------------------------------------------------------
  // FILTERING & SORTING
  // ---------------------------------------------------------------------------
  const filteredAndSortedRows = useMemo(() => {
    let result = [...reportRows];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((row) => {
        const name = (row.client_name || row.courier_name || '').toLowerCase();
        return name.includes(q) || String(row.slno).includes(q);
      });
    }

    // Delivery completion filter
    if (deliveryFilter !== 'ALL') {
      result = result.filter((row) => {
        const total = Number(row.total_orders) || 0;
        const delivered = Number(row.total_delivered) || 0;

        if (deliveryFilter === 'FULLY_DELIVERED') return total > 0 && delivered >= total;
        if (deliveryFilter === 'PARTIAL_DELIVERED') return delivered > 0 && delivered < total;
        if (deliveryFilter === 'ZERO_DELIVERED') return delivered === 0;
        return true;
      });
    }

    // Sorting
    result.sort((a, b) => {
      let valA: any;
      let valB: any;

      if (sortField === 'name') {
        valA = (a.client_name || a.courier_name || '').toLowerCase();
        valB = (b.client_name || b.courier_name || '').toLowerCase();
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      valA = Number(a[sortField]) || 0;
      valB = Number(b[sortField]) || 0;
      return sortOrder === 'asc' ? valA - valB : valB - valA;
    });

    return result;
  }, [reportRows, searchQuery, deliveryFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, currentPage, pageSize]);

  const handleSort = (field: 'slno' | 'name' | 'total_orders' | 'total_delivered' | 'day10_percentage') => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder(field === 'name' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (reportRows.length === 0) {
      toast.error('No delivery speed records to export.');
      return;
    }

    try {
      const exportRows = filteredAndSortedRows.map((row, idx) => {
        const entityLabel = groupBy === 'courier' ? 'Courier Partner' : 'Client Name';
        const rowObj: Record<string, any> = {
          '#': idx + 1,
          'Sl No': row.slno,
          [entityLabel]: row.client_name || row.courier_name || `Record #${row.slno}`,
          'Total Orders': row.total_orders,
          'Total Delivered': row.total_delivered,
          'Delivered %': `${
            row.total_orders > 0 ? ((row.total_delivered / row.total_orders) * 100).toFixed(2) : 0
          }%`,
        };

        for (let i = 1; i <= 10; i++) {
          rowObj[`Day ${i} Delivered`] = row[`day${i}_count`] ?? 0;
          rowObj[`Day ${i} %`] = `${row[`day${i}_percentage`] ?? 0}%`;
        }

        return rowObj;
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, 'Delivery Speed');

      const fileName = `Delivery_Speed_${apiTargetDate || targetDate}_${dateType || 'all'}_${groupBy || 'all'}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} delivery speed rows!`);
    } catch (err: any) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel report.');
    }
  };

  // ---------------------------------------------------------------------------
  // OVERALL KPIS & ANALYTICS COMPUTATION
  // ---------------------------------------------------------------------------
  const {
    totalTargetOrders,
    totalDeliveredOrders,
    overallDeliveryRate,
    inTransitCount,
    fullyDeliveredEntitiesCount,
    progressionData,
    pieData,
  } = useMemo(() => {
    const totalOrders = reportRows.reduce((s, r) => s + (Number(r.total_orders) || 0), 0);
    const delivered = reportRows.reduce((s, r) => s + (Number(r.total_delivered) || 0), 0);
    const overallRate = totalOrders > 0 ? ((delivered / totalOrders) * 100).toFixed(1) : '0';
    const pending = Math.max(0, totalOrders - delivered);

    const fullComplete = reportRows.filter(
      (r) => Number(r.total_orders) > 0 && Number(r.total_delivered) >= Number(r.total_orders)
    ).length;

    let prevCount = 0;
    const progression = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((dayNum) => {
      const cumCount = reportRows.reduce((s, r) => s + (Number(r[`day${dayNum}_count`]) || 0), 0);
      const cumPct = totalOrders > 0 ? Number(((cumCount / totalOrders) * 100).toFixed(1)) : 0;
      const incCount = dayNum === 1 ? cumCount : Math.max(0, cumCount - prevCount);
      prevCount = cumCount;

      return {
        day: `D${dayNum}`,
        cumulativeCount: cumCount,
        cumulativeRate: cumPct,
        incrementalCount: incCount,
      };
    });

    const d2Delivered = reportRows.reduce((s, r) => s + (Number(r.day2_count) || 0), 0);
    const d5Delivered = reportRows.reduce((s, r) => s + (Number(r.day5_count) || 0), 0);
    const d10Delivered = reportRows.reduce((s, r) => s + (Number(r.day10_count) || 0), 0);

    const pie = [
      { name: 'Day 1 - 2 (Express)', value: d2Delivered, color: '#10b981' },
      { name: 'Day 3 - 5 (Standard)', value: Math.max(0, d5Delivered - d2Delivered), color: '#3b82f6' },
      { name: 'Day 6 - 10 (Extended)', value: Math.max(0, d10Delivered - d5Delivered), color: '#f59e0b' },
      { name: 'In-Transit / Pending', value: pending, color: '#ef4444' },
    ].filter((p) => p.value > 0);

    return {
      totalTargetOrders: totalOrders,
      totalDeliveredOrders: delivered,
      overallDeliveryRate: overallRate,
      inTransitCount: pending,
      fullyDeliveredEntitiesCount: fullComplete,
      progressionData: progression,
      pieData: pie,
    };
  }, [reportRows]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">
      {/* Control Bar: Filters, Datepickers, Dropdowns & Inline Summary Statistics */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Delivery Speed
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Target Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalTargetOrders.toLocaleString()}{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  ({reportRows.length} {groupBy === 'courier' ? 'couriers' : 'clients'})
                </span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Truck size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Delivered:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {overallDeliveryRate}%{' '}
                <span className="text-[11px] font-normal text-slate-400">({totalDeliveredOrders.toLocaleString()} orders)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">In-Transit:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {inTransitCount.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Award size={14} className="text-teal-600 dark:text-teal-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">100% Entities:</span>
              <span className="font-bold text-teal-600 dark:text-teal-400">
                {fullyDeliveredEntitiesCount.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Calendar size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Target Date:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {apiTargetDate || targetDate}{' '}
                <span className="text-[11px] font-normal text-slate-400 capitalize">
                  ({dateType || 'All'} &bull; By {groupBy || 'All'})
                </span>
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Datepicker, date_type, and group_by */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Target Date Input */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
              <CalendarDays size={14} className="text-emerald-500" />
              <span className="text-[11px] font-bold text-slate-500">Target Date:</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            </div>

            {/* Date Type Dropdown (-- | execution | dispatch) */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1 rounded-xl">
              <Clock size={13} className="text-blue-500" />
              <span className="text-[11px] font-bold text-slate-500">Date Type:</span>
              <select
                value={dateType}
                onChange={(e) => setDateType(e.target.value)}
                className="text-xs bg-transparent font-semibold focus:outline-none text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="">-- (All)</option>
                <option value="execution">Execution Date</option>
                <option value="dispatch">Dispatch Date</option>
              </select>
            </div>

            {/* Group By Dropdown (-- | client | courier) */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1 rounded-xl">
              <Building2 size={13} className="text-purple-500" />
              <span className="text-[11px] font-bold text-slate-500">Group By:</span>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
                className="text-xs bg-transparent font-semibold focus:outline-none text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="">-- (None)</option>
                <option value="client">Client</option>
                <option value="courier">Courier Partner</option>
              </select>
            </div>

            {/* Apply Button */}
            <button
              onClick={() => fetchReport(targetDate, dateType, groupBy)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
              title="Apply Parameters & Reload Delivery Speed"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Apply</span>
            </button>

            {/* Quick Presets */}
            <div className="hidden xl:flex items-center gap-1 pl-2 border-l border-slate-200 dark:border-slate-800 text-[11px]">
              <span className="text-slate-400 font-medium mr-1">Presets:</span>
              <button
                type="button"
                onClick={() => applyDatePreset(0)}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset(1)}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset(4)}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                4D Ago
              </button>
            </div>
          </div>

          {/* Right: Actions, Tabs & Export */}
          <div className="flex items-center gap-2">
            {/* View Mode Tabs */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <button
                onClick={() => setActiveTab('matrix')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  activeTab === 'matrix'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Layers size={13} />
                <span>Delivery Matrix</span>
              </button>
              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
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
              title="Export Delivery Speed to Excel"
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
              placeholder={`Search by ${groupBy === 'courier' ? 'courier partner' : 'client name'}...`}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>

          {/* Delivery Completion Filter */}
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-slate-400" />
            <span className="text-[11px] font-semibold text-slate-400">Delivery Status:</span>
            <select
              value={deliveryFilter}
              onChange={(e) => {
                setDeliveryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Records ({reportRows.length})</option>
              <option value="FULLY_DELIVERED">100% Fully Delivered</option>
              <option value="PARTIAL_DELIVERED">Partially Delivered (&gt; 0%)</option>
              <option value="ZERO_DELIVERED">Zero Delivered (0%)</option>
            </select>
          </div>

          {/* Showing Count */}
          <div className="text-[11px] font-medium text-slate-400 ml-auto">
            Filtered: <span className="font-bold text-slate-700 dark:text-slate-200">{filteredAndSortedRows.length}</span> of {reportRows.length} records
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500">
            <RefreshCw size={36} className="animate-spin text-emerald-600 mb-3" />
            <p className="text-sm font-semibold">Loading Delivery Speed Performance Report...</p>
            <p className="text-xs text-slate-400 mt-1">
              Calculating cumulative Day 1 to Day 10 delivery milestones for {targetDate}
            </p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4 text-center">
            <AlertTriangle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Unable to Fetch Delivery Speed Data</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{error}</p>
            <button
              onClick={() => fetchReport(targetDate, dateType, groupBy)}
              className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Retry Load
            </button>
          </div>
        ) : filteredAndSortedRows.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-center px-4">
            <Truck size={44} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Delivery Records Found</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No orders match the selected target date {targetDate} with {dateType || 'default'} date type. Try selecting another date.
            </p>
          </div>
        ) : activeTab === 'matrix' ? (
          /* TAB 1: DELIVERY PROGRESSION MATRIX TABLE */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                  <tr>
                    {/* Sticky Sl No */}
                    <th
                      onClick={() => handleSort('slno')}
                      className="py-2.5 px-3 w-12 text-center sticky left-0 z-30 bg-slate-50 dark:bg-slate-950/90 cursor-pointer hover:text-emerald-600 transition-colors shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>#</span>
                        {sortField === 'slno' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Sticky Entity Name (Client or Courier) */}
                    <th
                      onClick={() => handleSort('name')}
                      className="py-2.5 px-4 min-w-[200px] sticky left-12 z-30 bg-slate-50 dark:bg-slate-950/90 cursor-pointer hover:text-emerald-600 transition-colors shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]"
                    >
                      <div className="flex items-center gap-1">
                        <span>{groupBy === 'courier' ? 'Courier Partner' : 'Client Name'}</span>
                        {sortField === 'name' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Total Orders Column */}
                    <th
                      onClick={() => handleSort('total_orders')}
                      className="py-2.5 px-3 text-right min-w-[95px] cursor-pointer hover:text-emerald-600 transition-colors bg-slate-100/60 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Orders</span>
                        {sortField === 'total_orders' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Total Delivered Column */}
                    <th
                      onClick={() => handleSort('total_delivered')}
                      className="py-2.5 px-3 text-right min-w-[105px] cursor-pointer hover:text-emerald-600 transition-colors bg-emerald-50/40 dark:bg-emerald-950/20"
                    >
                      <div className="flex items-center justify-end gap-1 text-emerald-700 dark:text-emerald-400">
                        <span>Delivered</span>
                        {sortField === 'total_delivered' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Day 1 to Day 10 Columns */}
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((dayNum) => (
                      <th
                        key={dayNum}
                        onClick={() => {
                          if (dayNum === 10) handleSort('day10_percentage');
                        }}
                        className="py-2 px-2 text-center min-w-[85px] border-l border-slate-100 dark:border-slate-800"
                      >
                        <div className="flex flex-col items-center">
                          <span className="text-[11px] font-bold">Day {dayNum}</span>
                          <span className="text-[9px] font-normal text-slate-400">
                            {dayNum === 1 ? 'Same Day' : dayNum === 2 ? 'Next Day' : `+${dayNum - 1}D`}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {paginatedRows.map((row, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;
                    const entityName = row.client_name || row.courier_name || `Record #${row.slno}`;
                    const totalOrd = Number(row.total_orders) || 0;
                    const totalDel = Number(row.total_delivered) || 0;
                    const deliveryRate = totalOrd > 0 ? ((totalDel / totalOrd) * 100).toFixed(1) : '0';

                    return (
                      <tr
                        key={`${row.slno}-${idx}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        {/* Sticky Index Cell */}
                        <td className="py-2.5 px-3 text-center text-slate-400 text-[11px] font-mono sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]">
                          {row.slno || rowNumber}
                        </td>

                        {/* Sticky Entity Name Cell */}
                        <td className="py-2.5 px-4 sticky left-12 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]">
                          <div className="flex items-center justify-between gap-2 max-w-[220px]">
                            <span
                              className="font-semibold text-slate-900 dark:text-slate-100 truncate text-xs"
                              title={entityName}
                            >
                              {entityName}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyEntity(entityName)}
                              className="text-slate-300 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                              title="Copy Name"
                            >
                              {copiedEntity === entityName ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Total Orders Cell */}
                        <td className="py-2.5 px-3 text-right bg-slate-50/40 dark:bg-slate-950/20">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {totalOrd.toLocaleString()}
                          </span>
                        </td>

                        {/* Total Delivered Cell */}
                        <td className="py-2.5 px-3 text-right bg-emerald-50/20 dark:bg-emerald-950/10">
                          <div className="flex flex-col items-end">
                            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              {totalDel.toLocaleString()}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {deliveryRate}%
                            </span>
                          </div>
                        </td>

                        {/* Day 1 to Day 10 Columns */}
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((dayNum) => {
                          const count = Number(row[`day${dayNum}_count`]) || 0;
                          const pct = Number(row[`day${dayNum}_percentage`]) || 0;
                          const isComplete = pct >= 100;
                          const isPartial = pct > 0 && pct < 100;

                          return (
                            <td
                              key={dayNum}
                              className="py-2.5 px-1.5 text-center border-l border-slate-100 dark:border-slate-800/60"
                            >
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  {count}
                                </span>
                                {isComplete ? (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60"
                                    title={`Day ${dayNum}: 100% (${count} delivered)`}
                                  >
                                    <CheckCircle2 size={9} />
                                    100%
                                  </span>
                                ) : isPartial ? (
                                  <span
                                    className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60"
                                    title={`Day ${dayNum}: ${pct}% (${count} delivered)`}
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
                of <span className="font-bold text-slate-800 dark:text-slate-200">{filteredAndSortedRows.length}</span> records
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
              {/* Cumulative Delivery Progression Curve (7 Cols) */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-emerald-600" />
                      Cumulative Delivery Progression (Day 1 to Day 10)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Fulfillment velocity showing percentage of consignments delivered day by day.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="deliveryCurveGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => [
                          `${val}% (${item.payload.cumulativeCount.toLocaleString()} delivered)`,
                          'Cumulative Delivered',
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
                        name="Cumulative Delivered %"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#deliveryCurveGrad)"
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
                      <PieChartIcon size={14} className="text-blue-600" />
                      Delivery Turnaround Timeframes
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Proportion of parcels delivered within express vs extended timelines.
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
                            (val / Math.max(1, totalTargetOrders)) *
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
                      <BarChart3 size={14} className="text-emerald-600" />
                      Incremental Consignments Delivered per Day (Day 1 - Day 10)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Volume of orders newly reaching customer delivery milestones on each elapsed calendar day.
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
                      <Bar dataKey="incrementalCount" fill="#10b981" radius={[4, 4, 0, 0]} name="Orders Delivered" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Standalone Graph Popup Modal */}
      <DeliverySpeedGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        data={reportRows}
        targetDate={apiTargetDate || targetDate}
        dateType={dateType}
        groupBy={groupBy}
      />
    </div>
  );
}
