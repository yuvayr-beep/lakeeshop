'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart3,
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
  Flame,
  Award,
  Filter
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import FirstDayDispatchGraphModal, {
  FirstDayDispatchRow,
  FirstDayDispatchFilters,
} from './FirstDayDispatchGraphModal';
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

export interface EnrichedFirstDayDispatchRow extends FirstDayDispatchRow {
  _avgRate: number | null;
  _activeDays: number;
  _perfectDays: number;
  _isPerfect: boolean;
  _isSubpar: boolean;
  _isInactive: boolean;
  [dateKey: string]: any;
}

interface FirstDayDispatchApiResponse {
  status: string;
  filters?: FirstDayDispatchFilters;
  columns?: string[];
  data?: FirstDayDispatchRow[];
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#94a3b8'];

// Helper to format date header (e.g. "2026-11-05" -> { date: "05 Nov", day: "Thu" })
const formatDateHeader = (dStr: string) => {
  try {
    const parts = dStr.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return {
        date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        day: d.toLocaleDateString('en-GB', { weekday: 'short' }),
      };
    }
    return { date: dStr, day: '' };
  } catch {
    return { date: dStr, day: '' };
  }
};

export default function FirstDayDispatchClient() {
  // Period State: 7 or 30 (Defaults to 7)
  const [period, setPeriod] = useState<7 | 30>(7);

  // Main Data States
  const [reportRows, setReportRows] = useState<FirstDayDispatchRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [apiFilters, setApiFilters] = useState<FirstDayDispatchFilters>({
    period_days: 7,
    dispatch_day_limit: 1,
    start_date: '',
    end_date: '',
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'matrix' | 'analytics'>('matrix');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);
  const [copiedClient, setCopiedClient] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [performanceFilter, setPerformanceFilter] = useState<string>('ALL'); // ALL, PERFECT, SUBPAR, ACTIVE, INACTIVE

  // Sorting
  const [sortField, setSortField] = useState<'slno' | 'client_name' | 'avg_rate'>('slno');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // ---------------------------------------------------------------------------
  // FETCH FIRST DAY DISPATCH REPORT (GET /reports/report/first_day_dispatch?period=X)
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(
    async (selectedPeriod = period) => {
      setLoading(true);
      setError(null);

      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
      const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
      const requestUrl = `https://v2.lakeetech.com/reports/report/first_day_dispatch?period=${encodeURIComponent(
        selectedPeriod
      )}`;

      const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;

      console.group('%c📊 [FIRST DAY DISPATCH REPORT] Request & cURL', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', requestUrl);
      console.log('%cPeriod Days:', 'color: #8b5cf6;', `${selectedPeriod} Days`);
      console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();

      try {
        const response = await axiosInstance.get<FirstDayDispatchApiResponse>(
          '/reports/report/first_day_dispatch',
          {
            params: {
              period: selectedPeriod,
            },
            headers: {
              accept: 'application/json',
            },
          }
        );

        console.group('%c✅ [FIRST DAY DISPATCH REPORT] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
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
        if (resData?.filters) {
          setApiFilters(resData.filters);
        }

        setCurrentPage(1);
      } catch (err: any) {
        console.group('%c❌ [FIRST DAY DISPATCH REPORT] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
        console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
        console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
        console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
        console.log(curlCommand);
        console.groupEnd();

        const errMsg =
          err.response?.data?.message || err.message || 'Failed to load First Day Dispatch Report.';
        setError(errMsg);
        toast.error(errMsg);
      } finally {
        setLoading(false);
      }
    },
    [period]
  );

  useEffect(() => {
    fetchReport(period);
  }, [fetchReport, period]);

  // Date column list extracted from API response
  const dateColumns = useMemo(() => {
    return columns.filter((col) => col !== 'slno' && col !== 'client_name');
  }, [columns]);

  // Copy client name handler
  const handleCopyClient = (name: string) => {
    if (!name) return;
    navigator.clipboard.writeText(name);
    setCopiedClient(name);
    toast.success(`Copied client name: ${name}`);
    setTimeout(() => setCopiedClient(null), 2000);
  };

  // ---------------------------------------------------------------------------
  // CLIENT ROW ENRICHMENT (Compute client averages & activity)
  // ---------------------------------------------------------------------------
  const enrichedRows: EnrichedFirstDayDispatchRow[] = useMemo(() => {
    return reportRows.map((row) => {
      let sumRate = 0;
      let activeDays = 0;
      let perfectDays = 0;
      let hasSubPar = false;

      dateColumns.forEach((d) => {
        const val = row[d];
        if (val !== null && val !== undefined && !isNaN(Number(val))) {
          const rate = Number(val);
          sumRate += rate;
          activeDays += 1;
          if (rate >= 100) {
            perfectDays += 1;
          } else {
            hasSubPar = true;
          }
        }
      });

      const avgRate = activeDays > 0 ? Number((sumRate / activeDays).toFixed(1)) : null;
      const isPerfect = activeDays > 0 && perfectDays === activeDays;
      const isSubpar = hasSubPar;
      const isInactive = activeDays === 0;

      return {
        ...row,
        _avgRate: avgRate,
        _activeDays: activeDays,
        _perfectDays: perfectDays,
        _isPerfect: isPerfect,
        _isSubpar: isSubpar,
        _isInactive: isInactive,
      };
    });
  }, [reportRows, dateColumns]);

  // ---------------------------------------------------------------------------
  // FILTERING & SORTING
  // ---------------------------------------------------------------------------
  const filteredAndSortedRows = useMemo(() => {
    let result = [...enrichedRows];

    // Search query filter (client_name or slno)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (row) =>
          (row.client_name || '').toLowerCase().includes(q) ||
          String(row.slno).includes(q)
      );
    }

    // Performance status filter
    if (performanceFilter !== 'ALL') {
      result = result.filter((row) => {
        if (performanceFilter === 'PERFECT') return row._isPerfect;
        if (performanceFilter === 'SUBPAR') return row._isSubpar;
        if (performanceFilter === 'ACTIVE') return !row._isInactive;
        if (performanceFilter === 'INACTIVE') return row._isInactive;
        return true;
      });
    }

    // Sorting
    result.sort((a, b) => {
      if (sortField === 'slno') {
        const numA = Number(a.slno) || 0;
        const numB = Number(b.slno) || 0;
        return sortOrder === 'asc' ? numA - numB : numB - numA;
      }

      if (sortField === 'client_name') {
        const strA = (a.client_name || '').toLowerCase();
        const strB = (b.client_name || '').toLowerCase();
        return sortOrder === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
      }

      if (sortField === 'avg_rate') {
        const rateA = a._avgRate !== null ? a._avgRate : -1;
        const rateB = b._avgRate !== null ? b._avgRate : -1;
        return sortOrder === 'asc' ? rateA - rateB : rateB - rateA;
      }

      return 0;
    });

    return result;
  }, [enrichedRows, searchQuery, performanceFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, currentPage, pageSize]);

  const handleSort = (field: 'slno' | 'client_name' | 'avg_rate') => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder(field === 'avg_rate' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (reportRows.length === 0) {
      toast.error('No dispatch data available to export.');
      return;
    }

    try {
      const exportRows = filteredAndSortedRows.map((row, idx) => {
        const rowObj: Record<string, any> = {
          '#': idx + 1,
          'Sl No': row.slno,
          'Client Name': row.client_name,
        };

        dateColumns.forEach((d) => {
          const val = row[d];
          rowObj[d] = val !== null && val !== undefined ? `${val}%` : 'N/A';
        });

        rowObj['Average Dispatch Rate'] =
          row._avgRate !== null ? `${row._avgRate}%` : 'No Activity';
        rowObj['Active Days'] = row._activeDays;

        return rowObj;
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, 'First Day Dispatch');

      const fileName = `First_Day_Dispatch_Report_${period}Days_${apiFilters.start_date || ''}_to_${
        apiFilters.end_date || ''
      }.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} client dispatch rows!`);
    } catch (err: any) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel report.');
    }
  };

  // ---------------------------------------------------------------------------
  // OVERALL KPIS & ANALYTICS COMPUTATION
  // ---------------------------------------------------------------------------
  const {
    overallAvgRate,
    activeClientCount,
    perfectClientCount,
    dailyTrendData,
    pieData,
    subparClientCount,
  } = useMemo(() => {
    let sumActiveRate = 0;
    let totalClientActiveDays = 0;
    let perfectClientDays = 0;
    let partialClientDays = 0;
    let idleClientDays = 0;

    const dailyTrend = dateColumns.map((dateStr) => {
      let sumDateRate = 0;
      let validDateCount = 0;
      let perfectCount = 0;
      let partialCount = 0;

      reportRows.forEach((row) => {
        const val = row[dateStr];
        if (val !== null && val !== undefined && !isNaN(Number(val))) {
          const rate = Number(val);
          sumDateRate += rate;
          validDateCount += 1;
          sumActiveRate += rate;
          totalClientActiveDays += 1;
          if (rate >= 100) {
            perfectCount += 1;
            perfectClientDays += 1;
          } else {
            partialCount += 1;
            partialClientDays += 1;
          }
        } else {
          idleClientDays += 1;
        }
      });

      const avgRate = validDateCount > 0 ? Number((sumDateRate / validDateCount).toFixed(1)) : 0;

      return {
        date: dateStr,
        displayDate: formatDateHeader(dateStr).date,
        dayName: formatDateHeader(dateStr).day,
        avgDispatchRate: avgRate,
        activeClients: validDateCount,
        perfectClients: perfectCount,
        partialClients: partialCount,
      };
    });

    const overallRate =
      totalClientActiveDays > 0 ? (sumActiveRate / totalClientActiveDays).toFixed(1) : '0.0';

    const activeClients = enrichedRows.filter((r) => !r._isInactive).length;
    const perfectClients = enrichedRows.filter((r) => r._isPerfect).length;
    const subparClients = enrichedRows.filter((r) => r._isSubpar).length;

    const pie = [
      { name: '100% Same Day', value: perfectClientDays, color: '#10b981' },
      { name: '< 100% Partial', value: partialClientDays, color: '#f59e0b' },
      { name: 'No Orders / Dispatches', value: idleClientDays, color: '#94a3b8' },
    ].filter((p) => p.value > 0);

    return {
      overallAvgRate: overallRate,
      activeClientCount: activeClients,
      perfectClientCount: perfectClients,
      subparClientCount: subparClients,
      dailyTrendData: dailyTrend,
      pieData: pie,
    };
  }, [reportRows, dateColumns, enrichedRows]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">
      {/* Control Bar: Filters, Period Selector & Inline Summary Statistics */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter First Day Dispatch
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <TrendingUp size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Same-Day:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {overallAvgRate}% <span className="text-[11px] font-normal text-slate-400">({period}D)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Clients:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {reportRows.length.toLocaleString()}{' '}
                <span className="text-[11px] font-normal text-slate-400">({activeClientCount} active)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Award size={14} className="text-teal-600 dark:text-teal-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">100% Clients:</span>
              <span className="font-bold text-teal-600 dark:text-teal-400">
                {perfectClientCount.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Delayed Days:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {subparClientCount.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Calendar size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Tracking Period:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {apiFilters.start_date
                  ? `${formatDateHeader(apiFilters.start_date).date} - ${formatDateHeader(apiFilters.end_date || '').date}`
                  : `${period} Days`}{' '}
                <span className="text-[11px] font-normal text-slate-400">({dateColumns.length} days)</span>
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Period Toggles (7 Days vs 30 Days) */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Clock size={14} className="text-emerald-500" />
              Duration:
            </span>

            {/* Period Switcher Buttons */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setPeriod(7);
                  fetchReport(7);
                }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  period === 7
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <span>Past 7 Days</span>
                <span className="text-[10px] opacity-80">(Default)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPeriod(30);
                  fetchReport(30);
                }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all ${
                  period === 30
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <span>Past 30 Days</span>
              </button>
            </div>

            {/* Refresh Button */}
            <button
              onClick={() => fetchReport(period)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors shadow-xs"
              title="Refresh Report Data"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin text-emerald-600' : ''} />
              <span>Refresh</span>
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
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Layers size={13} />
                <span>Matrix View</span>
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
              title="Export Dispatch Matrix to Excel"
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
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>

          {/* Performance Filter Dropdown */}
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-slate-400" />
            <span className="text-[11px] font-semibold text-slate-400">Compliance:</span>
            <select
              value={performanceFilter}
              onChange={(e) => {
                setPerformanceFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium focus:outline-none text-slate-700 dark:text-slate-300"
            >
              <option value="ALL">All Clients ({reportRows.length})</option>
              <option value="PERFECT">100% Perfect SLA ({perfectClientCount})</option>
              <option value="SUBPAR">Has &lt;100% Days ({subparClientCount})</option>
              <option value="ACTIVE">Active in Period ({activeClientCount})</option>
              <option value="INACTIVE">No Orders (Rest)</option>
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
            <RefreshCw size={36} className="animate-spin text-emerald-600 mb-3" />
            <p className="text-sm font-semibold">Loading First Day Dispatch Report...</p>
            <p className="text-xs text-slate-400 mt-1">
              Calculating same-day order dispatch performance across past {period} days
            </p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4 text-center">
            <AlertTriangle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Unable to Fetch Dispatch Data</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{error}</p>
            <button
              onClick={() => fetchReport(period)}
              className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Retry Load
            </button>
          </div>
        ) : filteredAndSortedRows.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-center px-4">
            <Building2 size={44} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Client Dispatch Records Found</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No clients match the current search or compliance filter. Try clearing filters or switching periods.
            </p>
          </div>
        ) : activeTab === 'matrix' ? (
          /* TAB 1: MATRIX / HEATMAP TABLE VIEW */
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

                    {/* Sticky Client Name */}
                    <th
                      onClick={() => handleSort('client_name')}
                      className="py-2.5 px-4 min-w-[200px] sticky left-12 z-30 bg-slate-50 dark:bg-slate-950/90 cursor-pointer hover:text-emerald-600 transition-colors shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.4)]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Client Name</span>
                        {sortField === 'client_name' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Summary Average Column */}
                    <th
                      onClick={() => handleSort('avg_rate')}
                      className="py-2.5 px-3 text-center min-w-[110px] cursor-pointer hover:text-emerald-600 transition-colors bg-emerald-50/40 dark:bg-emerald-950/20"
                    >
                      <div className="flex items-center justify-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <span>Avg Dispatch</span>
                        {sortField === 'avg_rate' && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </div>
                    </th>

                    {/* Dynamic Date Columns */}
                    {dateColumns.map((dateStr) => {
                      const { date, day } = formatDateHeader(dateStr);
                      return (
                        <th
                          key={dateStr}
                          className="py-2 px-2.5 text-center min-w-[85px] border-l border-slate-100 dark:border-slate-800"
                        >
                          <div className="flex flex-col items-center">
                            <span className="text-[11px] font-bold">{date}</span>
                            <span className="text-[9px] font-normal text-slate-400 capitalize">{day}</span>
                          </div>
                        </th>
                      );
                    })}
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

                        {/* Client Average Column */}
                        <td className="py-2.5 px-3 text-center bg-emerald-50/20 dark:bg-emerald-950/10">
                          {row._avgRate !== null ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                                row._avgRate >= 100
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                                  : row._avgRate >= 80
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
                              }`}
                            >
                              {row._avgRate}%
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 text-xs font-mono">-</span>
                          )}
                        </td>

                        {/* Dynamic Daily Values */}
                        {dateColumns.map((dateStr) => {
                          const val = row[dateStr];

                          if (val === null || val === undefined) {
                            return (
                              <td
                                key={dateStr}
                                className="py-2.5 px-2 text-center border-l border-slate-100 dark:border-slate-800/60"
                              >
                                <span className="text-slate-300 dark:text-slate-600 font-mono text-[11px]">
                                  -
                                </span>
                              </td>
                            );
                          }

                          const rateNum = Number(val);
                          const isPerfect = rateNum >= 100;
                          const isWarning = rateNum < 100 && rateNum >= 80;

                          return (
                            <td
                              key={dateStr}
                              className="py-2.5 px-2 text-center border-l border-slate-100 dark:border-slate-800/60"
                            >
                              {isPerfect ? (
                                <span
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60"
                                  title={`${row.client_name} - ${dateStr}: 100% same-day dispatched`}
                                >
                                  <CheckCircle2 size={10} className="text-emerald-600 dark:text-emerald-400" />
                                  100%
                                </span>
                              ) : isWarning ? (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60"
                                  title={`${row.client_name} - ${dateStr}: ${rateNum}% dispatched`}
                                >
                                  {rateNum}%
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60"
                                  title={`${row.client_name} - ${dateStr}: ${rateNum}% dispatched`}
                                >
                                  {rateNum}%
                                </span>
                              )}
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
              {/* Daily Average Dispatch Rate Trend (7 Cols) */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <TrendingUp size={14} className="text-emerald-600" />
                      Daily Same-Day Dispatch Performance Trend
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Average fulfillment rate (%) across all operating clients over past {period} days.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="mainRateGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any) => [`${val}%`, 'Daily Dispatch Rate']}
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
                        dataKey="avgDispatchRate"
                        name="Avg Same-Day Dispatch %"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#mainRateGrad)"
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
                      Client-Days Fulfillment Distribution
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Overall breakdown across all daily client checkpoints.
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
                        formatter={(val: any, name: any) => [`${val.toLocaleString()} client-days`, name]}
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

              {/* Stacked Daily Client Fulfillment Counts (12 Cols) */}
              <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Building2 size={14} className="text-emerald-600" />
                      Daily Client Count: 100% Same-Day vs Incomplete Dispatches
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Number of enterprise clients with successful same-day order clearing each calendar date.
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                      <Bar dataKey="perfectClients" fill="#10b981" radius={[4, 4, 0, 0]} name="100% Same-Day" stackId="a" />
                      <Bar dataKey="partialClients" fill="#f59e0b" radius={[4, 4, 0, 0]} name="< 100% Partial" stackId="a" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Standalone Graph Popup Modal */}
      <FirstDayDispatchGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        data={reportRows}
        columns={columns}
        filters={{
          ...apiFilters,
          period_days: period,
        }}
      />
    </div>
  );
}
