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
  IndianRupee,
  ArrowUpRight,
  ArrowDownRight,
  TrendingDown,
  Filter
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import LoyltyTrendGraphModal, {
  BankTrendItem,
  PeriodInfo,
} from './LoyltyTrendGraphModal';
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

interface ClientOption {
  id: number;
  clientName: string;
  clientCode?: string;
}

interface LoyltyTrendApiResponse {
  status: string;
  clients?: number[];
  periods?: Record<string, PeriodInfo>;
  data?: Record<string, BankTrendItem>;
}

export interface ProcessedBankTrendItem extends BankTrendItem {
  _totalOrders: number;
  _totalAmount: number;
  [key: string]: any;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b'];

// Format currency
const formatINR = (val: number | string | null | undefined): string => {
  const num = Number(val) || 0;
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)} K`;
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function LoyltyTrendClient() {
  // Client selection state - by default select client ID 14
  const [selectedClientId, setSelectedClientId] = useState<number | string>(14);
  const [clientsList, setClientsList] = useState<ClientOption[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);

  // Main Report Data
  const [reportData, setReportData] = useState<Record<string, BankTrendItem>>({});
  const [periods, setPeriods] = useState<Record<string, PeriodInfo>>({});

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'matrix' | 'analytics'>('matrix');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);
  const [copiedBank, setCopiedBank] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [trendFilter, setTrendFilter] = useState<string>('ALL'); // ALL, GROWING_P1, DECLINING_P1, ACTIVE_P1, ZERO_P1

  // Sorting
  const [sortField, setSortField] = useState<'bank' | 'fn1' | 'amt1' | 'fn1p' | 'total_orders'>('fn1');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // ---------------------------------------------------------------------------
  // 1. FETCH CLIENT LIST FROM /client API
  // ---------------------------------------------------------------------------
  const fetchClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const response = await axiosInstance.get('/client', {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
        },
        transformResponse: [(data) => data],
      });

      const raw = response.data;
      let parsed: any[] = [];

      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          try {
            parsed = JSON.parse(trimmed);
          } catch {}
        } else {
          // ndjson
          const lines = trimmed.split('\n');
          for (const line of lines) {
            if (line.trim()) {
              try {
                parsed.push(JSON.parse(line));
              } catch {}
            }
          }
        }
      } else if (Array.isArray(raw)) {
        parsed = raw;
      }

      const clientOpts: ClientOption[] = [];
      parsed.forEach((c: any) => {
        if (c && (c.id !== undefined || c.client_id !== undefined)) {
          const id = c.id ?? c.client_id;
          const name = c.clientName || c.client_name || `Client #${id}`;
          const code = c.clientCode || c.client_code || '';
          clientOpts.push({ id, clientName: name, clientCode: code });
        }
      });

      // Ensure client 14 exists in list if not returned
      if (!clientOpts.some((c) => Number(c.id) === 14)) {
        clientOpts.push({
          id: 14,
          clientName: 'LOYLTY',
          clientCode: 'LOYLTY',
        });
      }

      clientOpts.sort((a, b) => a.clientName.localeCompare(b.clientName));
      setClientsList(clientOpts);
    } catch (err) {
      console.warn('Failed to fetch client list, using fallback:', err);
      setClientsList([
        { id: 14, clientName: 'LOYLTY', clientCode: 'LOYLTY' },
        { id: 1, clientName: 'AU Rewardz', clientCode: 'AUR' },
        { id: 2, clientName: 'AXIS BANK', clientCode: 'AXIS' },
      ]);
    } finally {
      setLoadingClients(false);
    }
  }, []);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  // ---------------------------------------------------------------------------
  // 2. FETCH LOYLTY TREND REPORT (GET /reports/report/loylty_trend?client_id=X)
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(async (clientIdParam = selectedClientId) => {
    setLoading(true);
    setError(null);

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
    const requestUrl = `https://v2.lakeetech.com/reports/report/loylty_trend?client_id=${encodeURIComponent(
      clientIdParam
    )}`;

    const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;

    console.group('%c📊 [LOYALTY 60-DAY PROGRAM TREND] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', requestUrl);
    console.log('%cClient ID:', 'color: #8b5cf6;', clientIdParam);
    console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();

    try {
      const response = await axiosInstance.get<LoyltyTrendApiResponse>(
        '/reports/report/loylty_trend',
        {
          params: {
            client_id: clientIdParam,
          },
          headers: {
            accept: 'application/json',
          },
        }
      );

      console.group('%c✅ [LOYALTY 60-DAY PROGRAM TREND] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
      console.log('%cClients:', 'color: #8b5cf6;', response.data?.clients);
      console.log('%cPeriods Count:', 'color: #f59e0b; font-weight: bold;', Object.keys(response.data?.periods || {}).length);
      console.log('%cBank Programs Count:', 'color: #0ea5e9; font-weight: bold;', Object.keys(response.data?.data || {}).length);
      console.log('\n%c📋 cURL Used:', 'color: #64748b;', curlCommand);
      console.groupEnd();

      const resData = response.data;
      setReportData(resData?.data || {});
      setPeriods(resData?.periods || {});

      setCurrentPage(1);
    } catch (err: any) {
      console.group('%c❌ [LOYALTY 60-DAY PROGRAM TREND] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
      console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
      console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();

      const errMsg =
        err.response?.data?.message || err.message || 'Failed to load Loyalty 60-Day Trend Report.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    fetchReport(selectedClientId);
  }, [fetchReport, selectedClientId]);

  // Selected client label
  const selectedClientObj = clientsList.find((c) => String(c.id) === String(selectedClientId));
  const selectedClientName = selectedClientObj?.clientName || `Client #${selectedClientId}`;

  // Copy bank name handler
  const handleCopyBank = (bank: string) => {
    if (!bank) return;
    navigator.clipboard.writeText(bank);
    setCopiedBank(bank);
    toast.success(`Copied: ${bank}`);
    setTimeout(() => setCopiedBank(null), 2000);
  };

  // ---------------------------------------------------------------------------
  // PROCESS ROWS & ENRICHMENT
  // ---------------------------------------------------------------------------
  const totalRow = reportData['Total'] || Object.values(reportData).find((d) => d.bank === 'Total');

  const bankRows = useMemo<ProcessedBankTrendItem[]>(() => {
    return Object.values(reportData)
      .filter((d) => d.bank !== 'Total')
      .map((item): ProcessedBankTrendItem => {
        const totalOrders =
          (Number(item.fn1) || 0) +
          (Number(item.fn2) || 0) +
          (Number(item.fn3) || 0) +
          (Number(item.fn4) || 0) +
          (Number(item.fn5) || 0) +
          (Number(item.fn6) || 0);

        const totalAmount =
          (Number(item.amt1) || 0) +
          (Number(item.amt2) || 0) +
          (Number(item.amt3) || 0) +
          (Number(item.amt4) || 0) +
          (Number(item.amt5) || 0) +
          (Number(item.amt6) || 0);

        return {
          ...item,
          _totalOrders: totalOrders,
          _totalAmount: totalAmount,
        };
      });
  }, [reportData]);

  // ---------------------------------------------------------------------------
  // FILTERING & SORTING
  // ---------------------------------------------------------------------------
  const filteredAndSortedRows = useMemo(() => {
    let result = [...bankRows];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((row) => (row.bank || '').toLowerCase().includes(q));
    }

    // Trend status filter
    if (trendFilter !== 'ALL') {
      result = result.filter((row) => {
        const p1Orders = Number(row.fn1) || 0;
        const p1Growth = Number(row.fn1p) || 0;

        if (trendFilter === 'GROWING_P1') return p1Growth > 0;
        if (trendFilter === 'DECLINING_P1') return p1Growth < 0;
        if (trendFilter === 'ACTIVE_P1') return p1Orders > 0;
        if (trendFilter === 'ZERO_P1') return p1Orders === 0;
        return true;
      });
    }

    // Sorting
    result.sort((a, b) => {
      let valA: any;
      let valB: any;

      if (sortField === 'bank') {
        valA = (a.bank || '').toLowerCase();
        valB = (b.bank || '').toLowerCase();
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      if (sortField === 'total_orders') {
        valA = a._totalOrders;
        valB = b._totalOrders;
      } else {
        valA = Number(a[sortField]) || 0;
        valB = Number(b[sortField]) || 0;
      }

      return sortOrder === 'asc' ? valA - valB : valB - valA;
    });

    return result;
  }, [bankRows, searchQuery, trendFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, currentPage, pageSize]);

  const handleSort = (field: 'bank' | 'fn1' | 'amt1' | 'fn1p' | 'total_orders') => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder(field === 'bank' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (bankRows.length === 0) {
      toast.error('No loyalty trend data available to export.');
      return;
    }

    try {
      const exportRows = filteredAndSortedRows.map((row, idx) => ({
        '#': idx + 1,
        'Bank Program': row.bank,
        'P1 Orders (01-Nov - 11-Nov)': row.fn1,
        'P1 Amount (₹)': row.amt1,
        'P1 Growth vs P2 (%)': `${row.fn1p ?? 0}%`,
        'P2 Orders (22-Oct - 31-Oct)': row.fn2,
        'P2 Amount (₹)': row.amt2,
        'P2 Growth vs P3 (%)': `${row.fn2p ?? 0}%`,
        'P3 Orders (12-Oct - 21-Oct)': row.fn3,
        'P3 Amount (₹)': row.amt3,
        'P3 Growth vs P4 (%)': `${row.fn3p ?? 0}%`,
        'P4 Orders (02-Oct - 11-Oct)': row.fn4,
        'P4 Amount (₹)': row.amt4,
        'P4 Growth vs P5 (%)': `${row.fn4p ?? 0}%`,
        'P5 Orders (22-Sep - 01-Oct)': row.fn5,
        'P5 Amount (₹)': row.amt5,
        'P5 Growth vs P6 (%)': `${row.fn5p ?? 0}%`,
        'P6 Orders (12-Sep - 21-Sep)': row.fn6,
        'P6 Amount (₹)': row.amt6,
        '60-Day Total Orders': row._totalOrders,
        '60-Day Total Amount (₹)': row._totalAmount,
      }));

      // Append Total summary row at the end
      if (totalRow) {
        exportRows.push({
          '#': exportRows.length + 1,
          'Bank Program': 'TOTAL (ALL PROGRAMS)',
          'P1 Orders (01-Nov - 11-Nov)': totalRow.fn1,
          'P1 Amount (₹)': totalRow.amt1,
          'P1 Growth vs P2 (%)': `${totalRow.fn1p ?? 0}%`,
          'P2 Orders (22-Oct - 31-Oct)': totalRow.fn2,
          'P2 Amount (₹)': totalRow.amt2,
          'P2 Growth vs P3 (%)': `${totalRow.fn2p ?? 0}%`,
          'P3 Orders (12-Oct - 21-Oct)': totalRow.fn3,
          'P3 Amount (₹)': totalRow.amt3,
          'P3 Growth vs P4 (%)': `${totalRow.fn3p ?? 0}%`,
          'P4 Orders (02-Oct - 11-Oct)': totalRow.fn4,
          'P4 Amount (₹)': totalRow.amt4,
          'P4 Growth vs P5 (%)': `${totalRow.fn4p ?? 0}%`,
          'P5 Orders (22-Sep - 01-Oct)': totalRow.fn5,
          'P5 Amount (₹)': totalRow.amt5,
          'P5 Growth vs P6 (%)': `${totalRow.fn5p ?? 0}%`,
          'P6 Orders (12-Sep - 21-Sep)': totalRow.fn6,
          'P6 Amount (₹)': totalRow.amt6,
          '60-Day Total Orders':
            (Number(totalRow.fn1) || 0) +
            (Number(totalRow.fn2) || 0) +
            (Number(totalRow.fn3) || 0) +
            (Number(totalRow.fn4) || 0) +
            (Number(totalRow.fn5) || 0) +
            (Number(totalRow.fn6) || 0),
          '60-Day Total Amount (₹)':
            (Number(totalRow.amt1) || 0) +
            (Number(totalRow.amt2) || 0) +
            (Number(totalRow.amt3) || 0) +
            (Number(totalRow.amt4) || 0) +
            (Number(totalRow.amt5) || 0) +
            (Number(totalRow.amt6) || 0),
        });
      }

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, 'Loyalty 60-Day Trend');

      const fileName = `Loylty_60Day_Program_Trend_Client_${selectedClientId}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} loyalty trend rows!`);
    } catch (err: any) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel report.');
    }
  };

  // ---------------------------------------------------------------------------
  // OVERALL KPIS & ANALYTICS COMPUTATION
  // ---------------------------------------------------------------------------
  const {
    currentP1Orders,
    currentP1Value,
    currentP1Growth,
    total60DayOrders,
    total60DayAmount,
    activeProgramsCount,
    chronologicalProgression,
  } = useMemo(() => {
    const p1Orders = totalRow ? Number(totalRow.fn1) || 0 : 0;
    const p1Val = totalRow ? Number(totalRow.amt1) || 0 : 0;
    const p1Growth = totalRow ? Number(totalRow.fn1p) || 0 : 0;

    let totalOrders = 0;
    let totalAmt = 0;

    for (let i = 1; i <= 6; i++) {
      totalOrders += totalRow ? Number(totalRow[`fn${i}`]) || 0 : 0;
      totalAmt += totalRow ? Number(totalRow[`amt${i}`]) || 0 : 0;
    }

    const activeCount = bankRows.filter((b) => Number(b.fn1) > 0).length;

    const progression = [6, 5, 4, 3, 2, 1].map((pNum) => {
      const pInfo = periods[String(pNum)] || {
        prs: totalRow ? totalRow[`prs${pNum}`] : '',
        pre: totalRow ? totalRow[`pre${pNum}`] : '',
      };

      const orders = totalRow ? Number(totalRow[`fn${pNum}`]) || 0 : 0;
      const amount = totalRow ? Number(totalRow[`amt${pNum}`]) || 0 : 0;
      const growth = pNum < 6 && totalRow ? Number(totalRow[`fn${pNum}p`]) || 0 : 0;

      return {
        periodLabel: `P${pNum}`,
        dateRange: `${pInfo.prs} - ${pInfo.pre}`,
        orders,
        amount,
        growth,
      };
    });

    return {
      currentP1Orders: p1Orders,
      currentP1Value: p1Val,
      currentP1Growth: p1Growth,
      total60DayOrders: totalOrders,
      total60DayAmount: totalAmt,
      activeProgramsCount: activeCount,
      chronologicalProgression: progression,
    };
  }, [totalRow, bankRows, periods]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">
      {/* Control Bar: Client Selection, Search & Inline Summary Statistics */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Loyalty 60-Day Trend
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">P1 Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                {currentP1Orders.toLocaleString()}
                {currentP1Growth >= 0 ? (
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center">
                    (<ArrowUpRight size={11} />+{currentP1Growth}% vs P2)
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center">
                    (<ArrowDownRight size={11} />{currentP1Growth}% vs P2)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <IndianRupee size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">P1 Value:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {formatINR(currentP1Value)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">60D Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {total60DayOrders.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <TrendingUp size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">60D Value:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {formatINR(total60DayAmount)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Active Programs:</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {activeProgramsCount} / {bankRows.length} Banks
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Client Selection Dropdown */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
              <Building2 size={14} className="text-blue-500" />
              <span className="text-[11px] font-bold text-slate-500">Client:</span>
              <select
                value={selectedClientId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedClientId(val);
                  fetchReport(val);
                }}
                disabled={loadingClients}
                className="text-xs bg-transparent font-bold focus:outline-none text-slate-800 dark:text-slate-200 cursor-pointer max-w-[220px]"
              >
                {clientsList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.clientName} (ID: {c.id})
                  </option>
                ))}
              </select>
            </div>

            {/* Reload Button */}
            <button
              onClick={() => fetchReport(selectedClientId)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
              title="Reload Loyalty Trend Analytics"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh Trend</span>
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
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Layers size={13} />
                <span>Program Matrix</span>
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
              title="Open Fullscreen Analytics Modal"
            >
              <Eye size={13} />
              <span className="hidden sm:inline">Graph Popup</span>
            </button>

            {/* Export Excel */}
            <button
              onClick={handleExportExcel}
              disabled={bankRows.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              title="Export 60-Day Trend to Excel"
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
              placeholder="Search bank prefix or loyalty program..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>

          {/* Trend Momentum Filter Dropdown */}
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-slate-400" />
            <span className="text-[11px] font-semibold text-slate-400">Momentum:</span>
            <select
              value={trendFilter}
              onChange={(e) => {
                setTrendFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Bank Programs ({bankRows.length})</option>
              <option value="GROWING_P1">Growing in P1 (+% vs P2)</option>
              <option value="DECLINING_P1">Declining in P1 (-% vs P2)</option>
              <option value="ACTIVE_P1">Active in P1 (&gt;0 Orders)</option>
              <option value="ZERO_P1">Zero in P1 (Dormant)</option>
            </select>
          </div>

          {/* Showing Count */}
          <div className="text-[11px] font-medium text-slate-400 ml-auto">
            Filtered: <span className="font-bold text-slate-700 dark:text-slate-200">{filteredAndSortedRows.length}</span> of {bankRows.length} programs
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500">
            <RefreshCw size={36} className="animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-semibold">Loading 60-Day Loyalty Trend Analytics...</p>
            <p className="text-xs text-slate-400 mt-1">
              Grouping loyalty program orders by bank prefix across six 10-day intervals for client #{selectedClientId}
            </p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4 text-center">
            <AlertTriangle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Unable to Fetch Loyalty Trend Data</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{error}</p>
            <button
              onClick={() => fetchReport(selectedClientId)}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Retry Load
            </button>
          </div>
        ) : filteredAndSortedRows.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-center px-4">
            <Building2 size={44} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Bank Program Records Found</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No loyalty trend data available for client #{selectedClientId}. Try selecting another client.
            </p>
          </div>
        ) : activeTab === 'matrix' ? (
          /* TAB 1: 60-DAY MULTI-PERIOD MATRIX TABLE */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                  <tr>
                    {/* Sticky Sl No */}
                    <th className="py-2.5 px-3 w-12 text-center sticky left-0 z-30 bg-slate-50 dark:bg-slate-950/90 shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]">
                      #
                    </th>

                    {/* Sticky Bank Prefix */}
                    <th
                      onClick={() => handleSort('bank')}
                      className="py-2.5 px-4 min-w-[150px] sticky left-12 z-30 bg-slate-50 dark:bg-slate-950/90 cursor-pointer hover:text-blue-600 transition-colors shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Bank Prefix</span>
                        {sortField === 'bank' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* 60-Day Cumulative Column */}
                    <th
                      onClick={() => handleSort('total_orders')}
                      className="py-2.5 px-3 text-right min-w-[110px] cursor-pointer hover:text-blue-600 transition-colors bg-blue-50/40 dark:bg-blue-950/20"
                    >
                      <div className="flex items-center justify-end gap-1 text-blue-700 dark:text-blue-400">
                        <span>60D Total</span>
                        {sortField === 'total_orders' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Period 1 to 6 Headers */}
                    {[1, 2, 3, 4, 5, 6].map((pNum) => {
                      const pInfo = periods[String(pNum)];
                      return (
                        <th
                          key={pNum}
                          onClick={() => {
                            if (pNum === 1) handleSort('fn1');
                          }}
                          className={`py-2 px-3 text-center min-w-[130px] border-l border-slate-100 dark:border-slate-800 ${
                            pNum === 1 ? 'bg-amber-50/40 dark:bg-amber-950/20 cursor-pointer hover:text-blue-600' : ''
                          }`}
                        >
                          <div className="flex flex-col items-center">
                            <span className="text-[11px] font-bold">
                              Period {pNum} {pNum === 1 ? '(Current)' : ''}
                            </span>
                            <span className="text-[9px] font-normal text-slate-400">
                              {pInfo ? `${pInfo.prs} - ${pInfo.pre}` : `P${pNum}`}
                            </span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {/* Highlighted Pinned TOTAL Row */}
                  {totalRow && (
                    <tr className="bg-slate-100/80 dark:bg-slate-800/60 font-bold border-b border-slate-200 dark:border-slate-700">
                      <td className="py-2.5 px-3 text-center text-slate-500 font-mono text-[11px] sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]">
                        &Sigma;
                      </td>
                      <td className="py-2.5 px-4 sticky left-12 z-10 bg-slate-100 dark:bg-slate-800 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]">
                        <span className="text-xs uppercase text-slate-900 dark:text-white font-extrabold tracking-wider">
                          TOTAL (ALL)
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right bg-blue-100/60 dark:bg-blue-950/40">
                        <div className="flex flex-col items-end">
                          <span className="font-mono text-xs text-blue-700 dark:text-blue-300">
                            {total60DayOrders.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-slate-500">{formatINR(total60DayAmount)}</span>
                        </div>
                      </td>

                      {[1, 2, 3, 4, 5, 6].map((pNum) => {
                        const count = Number(totalRow[`fn${pNum}`]) || 0;
                        const amt = Number(totalRow[`amt${pNum}`]) || 0;
                        const growth = pNum < 6 ? Number(totalRow[`fn${pNum}p`]) : null;

                        return (
                          <td
                            key={pNum}
                            className={`py-2.5 px-3 text-center border-l border-slate-200 dark:border-slate-700 ${
                              pNum === 1 ? 'bg-amber-100/50 dark:bg-amber-950/40' : ''
                            }`}
                          >
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="font-mono text-xs text-slate-900 dark:text-white">
                                {count.toLocaleString()}
                              </span>
                              <span className="text-[10px] text-slate-500 font-medium">
                                {formatINR(amt)}
                              </span>
                              {growth !== null && (
                                <span
                                  className={`inline-flex items-center text-[10px] font-bold ${
                                    growth >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {growth >= 0 ? `+${growth}%` : `${growth}%`}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  )}

                  {/* Standard Bank Rows */}
                  {paginatedRows.map((row, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;

                    return (
                      <tr
                        key={`${row.bank}-${idx}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        {/* Sticky Index Cell */}
                        <td className="py-2.5 px-3 text-center text-slate-400 text-[11px] font-mono sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 shadow-[1px_0_0_0_rgba(226,232,240,1)] dark:shadow-[1px_0_0_0_rgba(30,41,59,1)]">
                          {rowNumber}
                        </td>

                        {/* Sticky Bank Name Cell */}
                        <td className="py-2.5 px-4 sticky left-12 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]">
                          <div className="flex items-center justify-between gap-2 max-w-[160px]">
                            <span
                              className="font-bold text-slate-900 dark:text-slate-100 truncate text-xs"
                              title={row.bank}
                            >
                              {row.bank}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyBank(row.bank)}
                              className="text-slate-300 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                              title="Copy Bank Prefix"
                            >
                              {copiedBank === row.bank ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* 60D Total Cell */}
                        <td className="py-2.5 px-3 text-right bg-blue-50/20 dark:bg-blue-950/10">
                          <div className="flex flex-col items-end">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                              {row._totalOrders.toLocaleString()}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {formatINR(row._totalAmount)}
                            </span>
                          </div>
                        </td>

                        {/* Period 1 to 6 Cells */}
                        {[1, 2, 3, 4, 5, 6].map((pNum) => {
                          const count = Number((row as Record<string, any>)[`fn${pNum}`]) || 0;
                          const amt = Number((row as Record<string, any>)[`amt${pNum}`]) || 0;
                          const growth = pNum < 6 ? Number((row as Record<string, any>)[`fn${pNum}p`]) : null;

                          return (
                            <td
                              key={pNum}
                              className={`py-2.5 px-2.5 text-center border-l border-slate-100 dark:border-slate-800/60 ${
                                pNum === 1 ? 'bg-amber-50/20 dark:bg-amber-950/10' : ''
                              }`}
                            >
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                                  {count.toLocaleString()}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {amt > 0 ? formatINR(amt) : '₹0'}
                                </span>
                                {growth !== null && (
                                  <span
                                    className={`inline-flex items-center text-[10px] font-bold px-1 rounded ${
                                      growth > 0
                                        ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : growth < 0
                                        ? 'text-rose-700 bg-rose-50 dark:bg-rose-950/50 dark:text-rose-300'
                                        : 'text-slate-400'
                                    }`}
                                    title={`Growth vs P${pNum + 1}: ${growth}%`}
                                  >
                                    {growth > 0 ? `+${growth}%` : `${growth}%`}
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
                of <span className="font-bold text-slate-800 dark:text-slate-200">{filteredAndSortedRows.length}</span> bank programs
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
              {/* Chronological 60-Day Progression Area Chart (7 Cols) */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-blue-600" />
                      60-Day Orders Evolution (P6 &rarr; P1)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Total loyalty program order volume across all six 10-day intervals.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chronologicalProgression} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="loyltyProgAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="periodLabel" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => [
                          `${val.toLocaleString()} orders (${formatINR(item.payload.amount)})`,
                          `${item.payload.periodLabel} (${item.payload.dateRange})`,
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
                        dataKey="orders"
                        name="Total Orders"
                        stroke="#3b82f6"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#loyltyProgAreaGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Revenue Amount Bar Chart (5 Cols) */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <IndianRupee size={14} className="text-emerald-600" />
                      Revenue per 10-Day Period
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Monetary gross merchandise value (₹) per interval.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chronologicalProgression} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="periodLabel" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatINR(v)}
                      />
                      <Tooltip
                        formatter={(val: any) => [formatINR(val), 'Order Value']}
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="amount" fill="#10b981" radius={[4, 4, 0, 0]} name="Value (₹)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Top 6 Banks Evolution (12 Cols) */}
              <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Building2 size={14} className="text-indigo-600" />
                      Top 6 Bank Programs Volume Evolution
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Trajectory of highest volume banking partners across all six 10-day cycles.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[6, 5, 4, 3, 2, 1].map((pNum) => {
                        const item: Record<string, any> = { period: `P${pNum}` };
                        bankRows.slice(0, 6).forEach((b) => {
                          item[b.bank] = Number((b as Record<string, any>)[`fn${pNum}`]) || 0;
                        });
                        return item;
                      })}
                      margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                      {bankRows.slice(0, 6).map((b, idx) => (
                        <Bar
                          key={b.bank}
                          dataKey={b.bank}
                          fill={COLORS[idx % COLORS.length]}
                          radius={[3, 3, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Standalone Graph Popup Modal */}
      <LoyltyTrendGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        data={reportData}
        periods={periods}
        clientId={selectedClientId}
        clientName={selectedClientName}
      />
    </div>
  );
}
