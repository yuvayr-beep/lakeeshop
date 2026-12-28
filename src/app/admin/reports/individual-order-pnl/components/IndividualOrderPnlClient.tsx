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
  TrendingDown,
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
  Filter,
  IndianRupee,
  Receipt,
  Percent,
  FileText,
  DollarSign,
  Maximize2
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import OrderPnlGraphModal, {
  OrderProfitItem,
  OrderProfitSummary,
} from './OrderPnlGraphModal';
import SearchableClientSelect, { ClientOption } from './SearchableClientSelect';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine
} from 'recharts';

interface OrderProfitApiResponse {
  status: string;
  filters?: {
    fromdate?: string;
    todate?: string;
    month?: number | string;
    year?: number | string;
    client_id?: number | string | null;
  };
  summary?: OrderProfitSummary;
  data?: OrderProfitItem[];
}

// Helpers
const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatINR = (val: number | string | null | undefined): string => {
  const num = Number(val) || 0;
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  let formatted = '';
  if (absNum >= 10000000) formatted = `₹${(absNum / 10000000).toFixed(2)} Cr`;
  else if (absNum >= 100000) formatted = `₹${(absNum / 100000).toFixed(2)} L`;
  else if (absNum >= 1000) formatted = `₹${(absNum / 1000).toFixed(1)} K`;
  else formatted = `₹${absNum.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  return isNegative ? `-${formatted}` : formatted;
};

const formatINRCompact = (val: number | string | null | undefined): string => {
  const num = Number(val) || 0;
  const isNegative = num < 0;
  const abs = Math.abs(num);
  if (abs >= 100000) return `${isNegative ? '-' : ''}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${isNegative ? '-' : ''}₹${(abs / 1000).toFixed(1)}K`;
  return `${isNegative ? '-' : ''}₹${abs.toFixed(0)}`;
};

const MONTH_OPTIONS = [
  { value: 1, label: '01 - January' },
  { value: 2, label: '02 - February' },
  { value: 3, label: '03 - March' },
  { value: 4, label: '04 - April' },
  { value: 5, label: '05 - May' },
  { value: 6, label: '06 - June' },
  { value: 7, label: '07 - July' },
  { value: 8, label: '08 - August' },
  { value: 9, label: '09 - September' },
  { value: 10, label: '10 - October' },
  { value: 11, label: '11 - November' },
  { value: 12, label: '12 - December' }
];

export default function IndividualOrderPnlClient() {
  const todayStr = useMemo(() => getTodayDateString(), []);
  const currentMonthNum = useMemo(() => new Date().getMonth() + 1, []);
  const currentYearNum = useMemo(() => new Date().getFullYear(), []);

  // Filter Mode: 'date_range' | 'month_year'
  const [queryMode, setQueryMode] = useState<'date_range' | 'month_year'>('date_range');

  // Date Range Filters (Defaults to current date)
  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);

  // Month / Year Filters
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthNum);
  const [selectedYear, setSelectedYear] = useState<number>(currentYearNum);

  // Client Selection State
  const [selectedClientId, setSelectedClientId] = useState<number | string | null>(null);
  const [clientsList, setClientsList] = useState<ClientOption[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);

  // Data States
  const [items, setItems] = useState<OrderProfitItem[]>([]);
  const [summary, setSummary] = useState<OrderProfitSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // View States
  const [activeTab, setActiveTab] = useState<'table' | 'analytics'>('table');
  const [graphModalOpen, setGraphModalOpen] = useState<boolean>(false);

  // Search & Secondary Filtering
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [profitFilter, setProfitFilter] = useState<'ALL' | 'PROFIT' | 'LOSS' | 'BREAKEVEN'>('ALL');
  const [commentFilter, setCommentFilter] = useState<string>('ALL');

  // Sorting
  const [sortField, setSortField] = useState<string>('order_date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // cURL command string & copy state
  const [currentCurlCommand, setCurrentCurlCommand] = useState<string>('');
  const [copiedCurl, setCopiedCurl] = useState<boolean>(false);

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

      clientOpts.sort((a, b) => a.clientName.localeCompare(b.clientName));
      setClientsList(clientOpts);
    } catch (err) {
      console.warn('Failed to fetch client list, using fallback defaults:', err);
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
  // 2. FETCH INDIVIDUAL ORDER P&L REPORT
  // ---------------------------------------------------------------------------
  const fetchReport = useCallback(
    async (
      overrideMode?: 'date_range' | 'month_year',
      overrideFromDate?: string,
      overrideToDate?: string,
      overrideMonth?: number,
      overrideYear?: number,
      overrideClientId?: number | string | null
    ) => {
      setLoading(true);
      setError(null);

      const mode = overrideMode ?? queryMode;
      const fDate = overrideFromDate ?? fromDate;
      const tDate = overrideToDate ?? toDate;
      const m = overrideMonth ?? selectedMonth;
      const y = overrideYear ?? selectedYear;
      const cId = overrideClientId !== undefined ? overrideClientId : selectedClientId;

      const params = new URLSearchParams();
      if (mode === 'date_range') {
        params.append('fromdate', fDate);
        params.append('todate', tDate);
      } else {
        params.append('month', String(m));
        params.append('year', String(y));
      }

      if (cId !== null && cId !== '' && cId !== 'ALL') {
        params.append('client_id', String(cId));
      }

      const queryString = params.toString();
      const requestUrl = `https://v2.lakeetech.com/reports/report/order_profit?${queryString}`;

      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
      const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
      const curlCommand = `curl -X 'GET' \\\n  '${requestUrl}' \\\n  -H 'accept: application/json' \\\n ${authHeader}`;
      setCurrentCurlCommand(curlCommand);

      try {
        const response = await axiosInstance.get(`/reports/report/order_profit?${queryString}`);
        const result: OrderProfitApiResponse = response.data;

        // Log cURL and response
        console.groupCollapsed(
          `%c[Individual Order P&L API] %cGET %c/reports/report/order_profit?${queryString}`,
          'color: #0284c7; font-weight: bold;',
          'background: #0284c7; color: white; padding: 2px 6px; border-radius: 4px; font-weight: bold;',
          'color: #64748b; font-weight: normal;'
        );
        console.log('%cGenerated cURL Request:\n', 'color: #10b981; font-weight: bold;', curlCommand);
        console.log('%cAPI Response Payload:\n', 'color: #6366f1; font-weight: bold;', result);
        console.groupEnd();

        if (result && result.status === 'success') {
          setItems(Array.isArray(result.data) ? result.data : []);
          setSummary(result.summary || null);
          setCurrentPage(1);
        } else {
          setItems([]);
          setSummary(null);
          setError('Unexpected API response format.');
        }
      } catch (err: any) {
        console.error('Error fetching order profit report:', err);
        const errMsg = err?.response?.data?.message || err?.message || 'Failed to fetch Individual Order P&L report';
        setError(errMsg);
        toast.error(errMsg);
      } finally {
        setLoading(false);
      }
    },
    [queryMode, fromDate, toDate, selectedMonth, selectedYear, selectedClientId]
  );

  // Initial fetch on mount
  useEffect(() => {
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preset Date Handlers
  const applyPreset = (preset: 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'sampleOct1') => {
    const now = new Date();
    const formatD = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    setQueryMode('date_range');

    if (preset === 'today') {
      const str = formatD(now);
      setFromDate(str);
      setToDate(str);
      fetchReport('date_range', str, str, undefined, undefined, selectedClientId);
    } else if (preset === 'yesterday') {
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      const str = formatD(yest);
      setFromDate(str);
      setToDate(str);
      fetchReport('date_range', str, str, undefined, undefined, selectedClientId);
    } else if (preset === 'last7') {
      const past7 = new Date(now);
      past7.setDate(now.getDate() - 6);
      const startStr = formatD(past7);
      const endStr = formatD(now);
      setFromDate(startStr);
      setToDate(endStr);
      fetchReport('date_range', startStr, endStr, undefined, undefined, selectedClientId);
    } else if (preset === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      const startStr = formatD(firstDay);
      const endStr = formatD(now);
      setFromDate(startStr);
      setToDate(endStr);
      fetchReport('date_range', startStr, endStr, undefined, undefined, selectedClientId);
    } else if (preset === 'sampleOct1') {
      const str = '2026-10-01';
      setFromDate(str);
      setToDate(str);
      fetchReport('date_range', str, str, undefined, undefined, selectedClientId);
    }
  };

  // Copy cURL to clipboard
  const handleCopyCurl = () => {
    if (!currentCurlCommand) return;
    navigator.clipboard.writeText(currentCurlCommand);
    setCopiedCurl(true);
    toast.success('cURL command copied to clipboard');
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  // Unique comment statuses
  const availableComments = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.comments && item.comments.trim()) {
        set.add(item.comments.trim());
      }
    });
    return Array.from(set).sort();
  }, [items]);

  // ---------------------------------------------------------------------------
  // 3. FILTERING & SORTING DATA
  // ---------------------------------------------------------------------------
  const filteredAndSortedItems = useMemo(() => {
    let result = [...items];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((row) => {
        return (
          (row.order_ref_no || '').toLowerCase().includes(q) ||
          (row.client_order_no || '').toLowerCase().includes(q) ||
          (row.client_name || '').toLowerCase().includes(q) ||
          (row.product_code || '').toLowerCase().includes(q) ||
          (row.item_name || '').toLowerCase().includes(q) ||
          (row.client_product_code || '').toLowerCase().includes(q) ||
          (row.invoice_number || '').toLowerCase().includes(q) ||
          (row.awb_no || '').toLowerCase().includes(q) ||
          (row.pack_ref_no || '').toLowerCase().includes(q)
        );
      });
    }

    // Profit filter
    if (profitFilter === 'PROFIT') {
      result = result.filter((row) => (Number(row.net_profit) || 0) > 0);
    } else if (profitFilter === 'LOSS') {
      result = result.filter((row) => (Number(row.net_profit) || 0) < 0);
    } else if (profitFilter === 'BREAKEVEN') {
      result = result.filter((row) => (Number(row.net_profit) || 0) === 0);
    }

    // Comment filter
    if (commentFilter !== 'ALL') {
      result = result.filter((row) => (row.comments || '').trim() === commentFilter);
    }

    // Sorting
    result.sort((a: any, b: any) => {
      let valA = a[sortField];
      let valB = b[sortField];

      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (typeof valA === 'string' && typeof valB === 'string') {
        const cmp = valA.localeCompare(valB);
        return sortOrder === 'asc' ? cmp : -cmp;
      }

      const numA = Number(valA) || 0;
      const numB = Number(valB) || 0;
      return sortOrder === 'asc' ? numA - numB : numB - numA;
    });

    return result;
  }, [items, searchQuery, profitFilter, commentFilter, sortField, sortOrder]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedItems.length / pageSize));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedItems.slice(start, start + pageSize);
  }, [filteredAndSortedItems, currentPage, pageSize]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  // ---------------------------------------------------------------------------
  // 4. EXCEL EXPORT
  // ---------------------------------------------------------------------------
  const handleExportExcel = () => {
    if (items.length === 0) {
      toast.error('No order profit data available to export.');
      return;
    }

    try {
      const exportRows: Record<string, any>[] = filteredAndSortedItems.map((item, idx) => {
        const sharePrice = Number(item.share_price) || 0;
        const netProfit = Number(item.net_profit) || 0;
        const marginPct = sharePrice > 0 ? ((netProfit / sharePrice) * 100).toFixed(2) : '0.00';

        return {
          '#': idx + 1,
          'Order Ref No': item.order_ref_no || '',
          'Order Date': item.order_date || '',
          'Client Name': item.client_name || '',
          'Client Order No': item.client_order_no || '',
          'Product Code': item.product_code || '',
          'Item Name': item.item_name || '',
          'Client Product Code': item.client_product_code || '',
          'Client Product Name': item.client_product_name || '',
          'Qty': Number(item.qty) || 0,
          'Tax %': Number(item.tax_percent) || 0,
          'Share Price (Revenue)': sharePrice,
          'Lakee Price': Number(item.lakee_price) || 0,
          'Cost Price': Number(item.cost_price) || 0,
          'Avg Courier Price': Number(item.av_cou_price) || 0,
          'Actual Courier Price': Number(item.actual_cou_price) || 0,
          'Derived Courier Price': Number(item.derived_cou_price) || 0,
          'Applied Courier Price': Number(item.courier_price_applied) || 0,
          'Gross Profit': Number(item.profit) || 0,
          'GST Leakage': Number(item.gst_leakage) || 0,
          'Net Profit': netProfit,
          'Net Margin %': `${marginPct}%`,
          'Status / Comments': item.comments || '',
          'Invoiced': item.invoiced ? 'YES' : 'NO',
          'Invoice Number': item.invoice_number || '',
          'AWB Number': item.awb_no || '',
          'Pack Ref No': item.pack_ref_no || ''
        };
      });

      // Add summary row at the bottom if summary exists
      if (summary) {
        exportRows.push({
          '#': 'TOTAL',
          'Order Ref No': `Total: ${summary.total_orders} Orders`,
          'Order Date': '',
          'Client Name': '',
          'Client Order No': '',
          'Product Code': '',
          'Item Name': '',
          'Client Product Code': '',
          'Client Product Name': '',
          'Qty': items.reduce((acc, r) => acc + (Number(r.qty) || 0), 0),
          'Tax %': 0,
          'Share Price (Revenue)': Number(summary.total_share_price) || 0,
          'Lakee Price': Number(summary.total_lakee_price) || 0,
          'Cost Price': Number(summary.total_cost_price) || 0,
          'Avg Courier Price': 0,
          'Actual Courier Price': 0,
          'Derived Courier Price': 0,
          'Applied Courier Price': Number(summary.total_courier_price) || 0,
          'Gross Profit': Number(summary.total_gross_profit) || 0,
          'GST Leakage': Number(summary.total_gst_leakage) || 0,
          'Net Profit': Number(summary.total_net_profit) || 0,
          'Net Margin %': `${summary.average_net_margin_percent}%`,
          'Status / Comments': '',
          'Invoiced': '',
          'Invoice Number': '',
          'AWB Number': '',
          'Pack Ref No': ''
        });
      }

      const worksheet = XLSX.utils.json_to_sheet(exportRows);

      // Set column widths
      worksheet['!cols'] = [
        { wch: 6 },  // #
        { wch: 15 }, // Order Ref
        { wch: 12 }, // Date
        { wch: 18 }, // Client Name
        { wch: 16 }, // Client Order No
        { wch: 20 }, // Product Code
        { wch: 35 }, // Item Name
        { wch: 20 }, // Client Prod Code
        { wch: 30 }, // Client Prod Name
        { wch: 8 },  // Qty
        { wch: 8 },  // Tax %
        { wch: 14 }, // Share Price
        { wch: 14 }, // Lakee Price
        { wch: 14 }, // Cost Price
        { wch: 12 }, // Avg Cou
        { wch: 12 }, // Act Cou
        { wch: 12 }, // Der Cou
        { wch: 14 }, // Applied Cou
        { wch: 14 }, // Gross Profit
        { wch: 12 }, // GST Leakage
        { wch: 14 }, // Net Profit
        { wch: 12 }, // Margin %
        { wch: 14 }, // Status
        { wch: 10 }, // Invoiced
        { wch: 16 }, // Invoice No
        { wch: 18 }, // AWB No
        { wch: 16 }, // Pack Ref No
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Individual Order PnL');

      const dateTag = queryMode === 'date_range' ? `${fromDate}_to_${toDate}` : `M${selectedMonth}_${selectedYear}`;
      const fileName = `Order_PnL_Report_${dateTag}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      toast.success(`Exported ${exportRows.length} rows to ${fileName}`);
    } catch (err) {
      console.error('Export Excel failed:', err);
      toast.error('Failed to export Excel file');
    }
  };

  // Financial metrics for embedded charts
  const financialMetrics = useMemo(() => {
    if (!summary) return [];
    return [
      { category: 'Revenue', amount: Number(summary.total_share_price) || 0, fill: '#3b82f6' },
      { category: 'Cost Price', amount: Number(summary.total_cost_price) || 0, fill: '#64748b' },
      { category: 'Courier', amount: Number(summary.total_courier_price) || 0, fill: '#f59e0b' },
      { category: 'Gross Profit', amount: Number(summary.total_gross_profit) || 0, fill: '#10b981' },
      { category: 'GST Leakage', amount: Number(summary.total_gst_leakage) || 0, fill: '#d97706' },
      { category: 'Net Profit', amount: Number(summary.total_net_profit) || 0, fill: Number(summary.total_net_profit) >= 0 ? '#059669' : '#dc2626' }
    ];
  }, [summary]);

  const distributionData = useMemo(() => {
    let profitableCount = 0;
    let lossCount = 0;
    let breakevenCount = 0;

    items.forEach((item) => {
      const net = Number(item.net_profit) || 0;
      if (net > 0) profitableCount++;
      else if (net < 0) lossCount++;
      else breakevenCount++;
    });

    return [
      { name: 'Profitable', count: profitableCount, value: profitableCount, color: '#10b981' },
      { name: 'Loss-Making', count: lossCount, value: lossCount, color: '#ef4444' },
      { name: 'Break-Even', count: breakevenCount, value: breakevenCount, color: '#94a3b8' }
    ].filter((d) => d.count > 0);
  }, [items]);

  const currentFilterLabel = useMemo(() => {
    if (queryMode === 'date_range') {
      return `${fromDate} to ${toDate}`;
    }
    const monthName = MONTH_OPTIONS.find((m) => m.value === selectedMonth)?.label.split(' - ')[1] || `Month ${selectedMonth}`;
    return `${monthName} ${selectedYear}`;
  }, [queryMode, fromDate, toDate, selectedMonth, selectedYear]);

  return (
    <div className="flex flex-col h-full space-y-4">
      
      {/* ---------------------------------------------------------------------
          FILTER & CONTROLS TOOLBAR (WITH INLINE SUMMARY STATISTICS)
      --------------------------------------------------------------------- */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Order P&amp;L
              </h3>
            </div>

            {summary && (
              <>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Package size={14} className="text-blue-600 dark:text-blue-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Orders:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {summary.total_orders?.toLocaleString()}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <DollarSign size={14} className="text-blue-600 dark:text-blue-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Revenue:</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">
                    {formatINR(summary.total_share_price)}{' '}
                    <span className="text-[11px] font-normal text-slate-400">(Lakee: {formatINRCompact(summary.total_lakee_price)})</span>
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <Receipt size={14} className="text-slate-500 dark:text-slate-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Cost:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {formatINR(summary.total_cost_price)}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <Truck size={14} className="text-amber-600 dark:text-amber-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Courier:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {formatINR(summary.total_courier_price)}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <TrendingUp size={14} className="text-emerald-600 dark:text-emerald-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Gross Profit:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {formatINR(summary.total_gross_profit)}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <AlertTriangle size={14} className="text-orange-600 dark:text-orange-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">GST Leakage:</span>
                  <span className="font-bold text-orange-600 dark:text-orange-400">
                    {formatINR(summary.total_gst_leakage)}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  {Number(summary.total_net_profit) >= 0 ? (
                    <TrendingUp size={14} className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <TrendingDown size={14} className="text-rose-600 dark:text-rose-400" />
                  )}
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Net Profit:</span>
                  <span
                    className={`font-bold ${
                      Number(summary.total_net_profit) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatINR(summary.total_net_profit)}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <Percent size={14} className="text-purple-600 dark:text-purple-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Margin:</span>
                  <span
                    className={`font-bold ${
                      Number(summary.average_net_margin_percent) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {summary.average_net_margin_percent}%
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
        
        {/* Top Filter Row: Mode Selector, Date/Month inputs, Client Selector, Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          
          <div className="flex flex-wrap items-center gap-3">
            {/* Mode Switcher Tabs */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setQueryMode('date_range')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  queryMode === 'date_range'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Calendar size={13} />
                <span>Date Range</span>
              </button>
              <button
                type="button"
                onClick={() => setQueryMode('month_year')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  queryMode === 'month_year'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CalendarDays size={13} />
                <span>Month / Year</span>
              </button>
            </div>

            {/* Inputs for Date Range Mode */}
            {queryMode === 'date_range' && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">From:</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="text-xs bg-transparent border-0 text-slate-900 dark:text-white font-medium focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">To:</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="text-xs bg-transparent border-0 text-slate-900 dark:text-white font-medium focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Inputs for Month/Year Mode */}
            {queryMode === 'month_year' && (
              <div className="flex items-center gap-2">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 font-medium text-slate-900 dark:text-white focus:outline-none"
                >
                  {MONTH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 font-medium text-slate-900 dark:text-white focus:outline-none"
                >
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Searchable Client Dropdown */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 hidden lg:inline">Client:</span>
              <SearchableClientSelect
                clients={clientsList}
                selectedClientId={selectedClientId}
                onChange={(id) => setSelectedClientId(id)}
                loading={loadingClients}
              />
            </div>

            {/* Fetch / Apply Button */}
            <button
              onClick={() => fetchReport()}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>{loading ? 'Loading...' : 'Apply Filter'}</span>
            </button>
          </div>

          {/* Action Buttons: Presets, cURL, Excel, Graphs */}
          <div className="flex items-center gap-2 ml-auto">
            {/* View Switcher: Table vs Analytics */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab('table')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  activeTab === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
                title="Table View"
              >
                <Layers size={13} />
                <span className="hidden sm:inline">Table</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
                title="Analytics View"
              >
                <BarChart3 size={13} />
                <span className="hidden sm:inline">Analytics</span>
              </button>
            </div>

            {/* Open Full-Screen Graphs Modal */}
            <button
              onClick={() => setGraphModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition-all shadow-xs"
              title="Open Fullscreen Charts"
            >
              <PieChartIcon size={13} />
              <span className="hidden md:inline">Full Charts</span>
            </button>

            {/* Copy cURL */}
            <button
              onClick={handleCopyCurl}
              className="flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium transition-all shadow-xs"
              title="Copy cURL Command"
            >
              {copiedCurl ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              <span className="hidden lg:inline">{copiedCurl ? 'Copied' : 'cURL'}</span>
            </button>

            {/* Export Excel */}
            <button
              onClick={handleExportExcel}
              disabled={items.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              title="Export Report to Excel"
            >
              <FileSpreadsheet size={13} />
              <span>Export</span>
            </button>
          </div>

        </div>

        {/* Quick Date Presets Row (visible in date range mode) */}
        {queryMode === 'date_range' && (
          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/60 overflow-x-auto text-[11px]">
            <span className="text-slate-400 font-medium mr-1 flex items-center gap-1">
              <Clock size={11} /> Quick Presets:
            </span>
            <button
              type="button"
              onClick={() => applyPreset('today')}
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyPreset('yesterday')}
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => applyPreset('last7')}
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyPreset('thisMonth')}
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset('sampleOct1')}
              className="px-2 py-0.5 rounded-lg bg-amber-100/70 dark:bg-amber-900/30 hover:bg-amber-200/70 text-amber-800 dark:text-amber-300 font-semibold"
            >
              Sample (2026-10-01)
            </button>
          </div>
        )}

      </div>



      {/* ---------------------------------------------------------------------
          MAIN CONTENT AREA (TABLE OR EMBEDDED ANALYTICS)
      --------------------------------------------------------------------- */}
      {activeTab === 'analytics' ? (
        /* Embedded Analytics View */
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            
            {/* Left: Financial Flow Chart */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <IndianRupee size={16} className="text-blue-600" />
                    Revenue & Cost Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Share Price vs Product Cost vs Courier vs Profit & Leakage.
                  </p>
                </div>
                <button
                  onClick={() => setGraphModalOpen(true)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300"
                  title="Expand"
                >
                  <Maximize2 size={13} />
                </button>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={financialMetrics} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatINRCompact(v)}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                      formatter={(val: any) => [formatINR(val), 'Amount']}
                    />
                    <ReferenceLine y={0} stroke="#94a3b8" />
                    <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                      {financialMetrics.map((entry, idx) => (
                        <Cell key={`cell-fm-${idx}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right: Profit vs Loss Order Distribution */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
              <div className="mb-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <PieChartIcon size={16} className="text-emerald-600" />
                  Order Profitability Distribution
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Profitable orders vs Loss-making orders.
                </p>
              </div>

              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {distributionData.map((entry, index) => (
                        <Cell key={`cell-dist-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                      formatter={(val: any, name: any) => [`${val} orders`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-auto pt-3 border-t border-slate-100 dark:border-slate-800">
                {distributionData.map((d) => (
                  <div key={d.name} className="text-center p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-[10px] font-bold text-slate-500 block truncate">{d.name}</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 block">
                      {d.count.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      ) : (
        /* Detailed Matrix Table View */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col flex-1 overflow-hidden min-h-[460px]">
          
          {/* Table Header Filter Toolbar */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
            
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px] max-w-sm">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search ref #, client, product, AWB..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-all shadow-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <Search size={11} className="hidden" />
                  <span className="text-xs">✕</span>
                </button>
              )}
            </div>

            {/* Profit Filter Badges */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setProfitFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                  profitFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfitFilter('PROFIT');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                  profitFilter === 'PROFIT'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                Profitable
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfitFilter('LOSS');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                  profitFilter === 'LOSS'
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                }`}
              >
                Loss-Making
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfitFilter('BREAKEVEN');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                  profitFilter === 'BREAKEVEN'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Break-even
              </button>
            </div>

            {/* Comment / Status Filter Dropdown */}
            {availableComments.length > 0 && (
              <select
                value={commentFilter}
                onChange={(e) => {
                  setCommentFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="ALL">All Statuses ({availableComments.length})</option>
                {availableComments.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}

            {/* Row Count Badge */}
            <div className="text-[11px] font-medium text-slate-400 ml-auto">
              Filtered: <span className="font-bold text-slate-700 dark:text-slate-200">{filteredAndSortedItems.length}</span> of {items.length} orders
            </div>

          </div>

          {/* Table Container */}
          <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[600px] relative">
            <table className="w-full text-left text-xs border-collapse">
              
              {/* Sticky Table Header */}
              <thead className="sticky top-0 z-20 bg-slate-100/95 dark:bg-slate-950/95 backdrop-blur-sm text-[11px] text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800 shadow-xs">
                <tr>
                  {/* Sl No */}
                  <th className="py-3 px-3 text-center w-12 sticky left-0 z-30 bg-slate-100 dark:bg-slate-950">
                    #
                  </th>

                  {/* Order Ref & Date */}
                  <th
                    onClick={() => handleSort('order_ref_no')}
                    className="py-3 px-3 min-w-[130px] sticky left-12 z-30 bg-slate-100 dark:bg-slate-950 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <div className="flex items-center gap-1">
                      <span>Order Ref / Date</span>
                      {sortField === 'order_ref_no' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* Client & Order No */}
                  <th
                    onClick={() => handleSort('client_name')}
                    className="py-3 px-3 min-w-[140px] cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <div className="flex items-center gap-1">
                      <span>Client & Order #</span>
                      {sortField === 'client_name' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* Product Code & Item Name */}
                  <th className="py-3 px-3 min-w-[200px]">Product / Item Name</th>

                  {/* Qty & Tax */}
                  <th className="py-3 px-2 text-center w-14">Qty</th>
                  <th className="py-3 px-2 text-center w-14">Tax %</th>

                  {/* Share Price (Revenue) */}
                  <th
                    onClick={() => handleSort('share_price')}
                    className="py-3 px-3 text-right min-w-[100px] cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    <div className="flex items-center justify-end gap-1 text-blue-600 dark:text-blue-400">
                      <span>Share Price</span>
                      {sortField === 'share_price' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* Lakee Price */}
                  <th className="py-3 px-3 text-right min-w-[95px]">Lakee Price</th>

                  {/* Cost Price */}
                  <th
                    onClick={() => handleSort('cost_price')}
                    className="py-3 px-3 text-right min-w-[95px] cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Cost Price</span>
                      {sortField === 'cost_price' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* Courier Breakdown: Applied / Fallbacks */}
                  <th className="py-3 px-3 text-center min-w-[150px] bg-amber-50/40 dark:bg-amber-950/20 border-l border-r border-slate-200 dark:border-slate-800">
                    <div className="flex flex-col items-center">
                      <span className="text-amber-700 dark:text-amber-300 font-bold">Courier Applied</span>
                      <span className="text-[9px] text-slate-400 font-normal">Avg / Act / Der</span>
                    </div>
                  </th>

                  {/* Gross Profit */}
                  <th
                    onClick={() => handleSort('profit')}
                    className="py-3 px-3 text-right min-w-[95px] cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Gross Profit</span>
                      {sortField === 'profit' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* GST Leakage */}
                  <th
                    onClick={() => handleSort('gst_leakage')}
                    className="py-3 px-3 text-right min-w-[95px] cursor-pointer hover:text-orange-600"
                  >
                    <div className="flex items-center justify-end gap-1 text-orange-600 dark:text-orange-400">
                      <span>GST Leak</span>
                      {sortField === 'gst_leakage' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* Net Profit */}
                  <th
                    onClick={() => handleSort('net_profit')}
                    className="py-3 px-3 text-right min-w-[105px] cursor-pointer bg-slate-200/50 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-end gap-1 font-bold">
                      <span>Net Profit</span>
                      {sortField === 'net_profit' && (
                        <span>{sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</span>
                      )}
                    </div>
                  </th>

                  {/* Net Margin % */}
                  <th className="py-3 px-2 text-right w-16">Margin %</th>

                  {/* Status / Comments */}
                  <th className="py-3 px-3 min-w-[100px]">Status</th>

                  {/* Invoiced & Numbers */}
                  <th className="py-3 px-3 min-w-[130px]">Invoice / AWB</th>
                </tr>
              </thead>

              {/* Table Body */}
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                
                {/* -------------------------------------------------------------
                    PINNED TOTAL SUMMARY ROW
                ------------------------------------------------------------- */}
                {summary && (
                  <tr className="bg-slate-100/90 dark:bg-slate-800/90 font-bold border-b-2 border-slate-300 dark:border-slate-700 sticky top-10 z-10">
                    <td className="py-2.5 px-3 text-center sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 text-[10px] text-blue-600 uppercase tracking-wider">
                      TOTAL
                    </td>
                    <td className="py-2.5 px-3 sticky left-12 z-20 bg-slate-100 dark:bg-slate-800">
                      <span className="font-mono text-xs text-slate-900 dark:text-white">
                        {summary.total_orders?.toLocaleString()} Orders
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 text-[11px]">All Clients</td>
                    <td className="py-2.5 px-3 text-slate-500 text-[11px]">—</td>
                    <td className="py-2.5 px-2 text-center text-slate-700 dark:text-slate-300 font-mono">
                      {items.reduce((acc, r) => acc + (Number(r.qty) || 0), 0)}
                    </td>
                    <td className="py-2.5 px-2 text-center text-slate-500">—</td>
                    <td className="py-2.5 px-3 text-right font-mono text-blue-600 dark:text-blue-400">
                      {formatINR(summary.total_share_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatINR(summary.total_lakee_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatINR(summary.total_cost_price)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-amber-600 dark:text-amber-400 bg-amber-100/50 dark:bg-amber-950/40 border-l border-r border-slate-200 dark:border-slate-800">
                      {formatINR(summary.total_courier_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                      {formatINR(summary.total_gross_profit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-orange-600 dark:text-orange-400">
                      {formatINR(summary.total_gst_leakage)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono text-xs ${
                        Number(summary.total_net_profit) >= 0
                          ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-100/60 dark:bg-emerald-950/40'
                          : 'text-rose-700 dark:text-rose-300 bg-rose-100/60 dark:bg-rose-950/40'
                      }`}
                    >
                      {formatINR(summary.total_net_profit)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono text-[11px] ${
                        Number(summary.average_net_margin_percent) >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {summary.average_net_margin_percent}%
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">—</td>
                    <td className="py-2.5 px-3 text-slate-500">—</td>
                  </tr>
                )}

                {/* Loading / Error / Empty States */}
                {loading && (
                  <tr>
                    <td colSpan={16} className="py-16 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw size={22} className="animate-spin text-blue-500" />
                        <span className="text-xs font-medium">Loading Individual Order Profitability data...</span>
                      </div>
                    </td>
                  </tr>
                )}

                {!loading && error && (
                  <tr>
                    <td colSpan={16} className="py-16 text-center text-rose-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <AlertTriangle size={24} />
                        <span className="text-xs font-semibold">{error}</span>
                        <button
                          onClick={() => fetchReport()}
                          className="mt-1 px-3 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg text-xs font-bold"
                        >
                          Retry Query
                        </button>
                      </div>
                    </td>
                  </tr>
                )}

                {!loading && !error && filteredAndSortedItems.length === 0 && (
                  <tr>
                    <td colSpan={16} className="py-16 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <Package size={24} className="text-slate-300" />
                        <span className="text-xs font-medium">No order profitability records found</span>
                        <span className="text-[11px] text-slate-400">
                          Try changing the date range, month/year, or client filter.
                        </span>
                      </div>
                    </td>
                  </tr>
                )}

                {/* Data Rows */}
                {!loading &&
                  !error &&
                  paginatedItems.map((row, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;
                    const sharePrice = Number(row.share_price) || 0;
                    const netProfit = Number(row.net_profit) || 0;
                    const grossProfit = Number(row.profit) || 0;
                    const gstLeakage = Number(row.gst_leakage) || 0;
                    const marginPercent = sharePrice > 0 ? ((netProfit / sharePrice) * 100).toFixed(1) : '0.0';

                    const isDelivered = (row.comments || '').toLowerCase().includes('delivered');
                    const isInProgress = (row.comments || '').toLowerCase().includes('progress');

                    return (
                      <tr
                        key={`${row.order_ref_no}-${idx}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* Sl No */}
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px] sticky left-0 z-10 bg-white dark:bg-slate-900">
                          {rowNumber}
                        </td>

                        {/* Order Ref & Date */}
                        <td className="py-2.5 px-3 sticky left-12 z-10 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800">
                          <div className="flex flex-col">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                              {row.order_ref_no || '—'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {row.order_date || '—'}
                            </span>
                          </div>
                        </td>

                        {/* Client Name & Client Order No */}
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[130px]">
                              {row.client_name || '—'}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 truncate max-w-[130px]">
                              {row.client_order_no || '—'}
                            </span>
                          </div>
                        </td>

                        {/* Product Code & Item Name */}
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col max-w-xs">
                            <span className="font-mono text-[10px] font-bold text-blue-600 dark:text-blue-400 truncate">
                              {row.product_code || '—'}
                            </span>
                            <span
                              className="text-[11px] text-slate-700 dark:text-slate-300 truncate"
                              title={row.item_name}
                            >
                              {row.item_name || '—'}
                            </span>
                          </div>
                        </td>

                        {/* Qty */}
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {row.qty || 1}
                        </td>

                        {/* Tax % */}
                        <td className="py-2.5 px-2 text-center text-slate-500 font-mono text-[11px]">
                          {row.tax_percent !== undefined ? `${row.tax_percent}%` : '—'}
                        </td>

                        {/* Share Price (Revenue) */}
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                          {formatINR(sharePrice)}
                        </td>

                        {/* Lakee Price */}
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300">
                          {formatINR(row.lakee_price)}
                        </td>

                        {/* Cost Price */}
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-200">
                          {formatINR(row.cost_price)}
                        </td>

                        {/* Courier Breakdown: Applied / Fallbacks */}
                        <td className="py-2.5 px-3 text-center bg-amber-50/20 dark:bg-amber-950/10 border-l border-r border-slate-100 dark:border-slate-800">
                          <div className="flex flex-col items-center">
                            <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-xs">
                              {formatINR(row.courier_price_applied)}
                            </span>
                            <span className="text-[9px] text-slate-400 font-mono">
                              Avg:{Number(row.av_cou_price) || 0} | Act:{Number(row.actual_cou_price) || 0}
                            </span>
                          </div>
                        </td>

                        {/* Gross Profit */}
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-medium ${
                            grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatINR(grossProfit)}
                        </td>

                        {/* GST Leakage */}
                        <td className="py-2.5 px-3 text-right font-mono text-orange-600 dark:text-orange-400">
                          {formatINR(gstLeakage)}
                        </td>

                        {/* Net Profit */}
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold text-xs ${
                            netProfit >= 0
                              ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/20'
                              : 'text-rose-600 dark:text-rose-400 bg-rose-50/30 dark:bg-rose-950/20'
                          }`}
                        >
                          {formatINR(netProfit)}
                        </td>

                        {/* Margin % */}
                        <td
                          className={`py-2.5 px-2 text-right font-mono text-[10px] font-bold ${
                            netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {marginPercent}%
                        </td>

                        {/* Status / Comments */}
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isDelivered
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isInProgress
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {row.comments || '—'}
                          </span>
                        </td>

                        {/* Invoice & Tracking */}
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col">
                            {row.invoiced ? (
                              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 font-semibold truncate max-w-[120px]">
                                Inv: {row.invoice_number || 'Yes'}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Not Invoiced</span>
                            )}
                            {row.awb_no && (
                              <span className="text-[9px] font-mono text-slate-400 truncate max-w-[120px]" title={row.awb_no}>
                                AWB: {row.awb_no}
                              </span>
                            )}
                          </div>
                        </td>

                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>

          {/* Table Footer with Pagination Controls */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50 text-xs">
            
            {/* Page Size Selector */}
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={250}>250</option>
              </select>
            </div>

            {/* Pagination Buttons */}
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-slate-400 mr-2">
                Page <span className="font-bold text-slate-700 dark:text-slate-200">{currentPage}</span> of{' '}
                <span className="font-bold text-slate-700 dark:text-slate-200">{totalPages}</span>
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                title="Previous Page"
              >
                <ChevronLeft size={14} />
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                title="Next Page"
              >
                <ChevronRight size={14} />
              </button>
            </div>

          </div>

        </div>
      )}

      {/* ---------------------------------------------------------------------
          FULL-SCREEN GRAPH MODAL
      --------------------------------------------------------------------- */}
      <OrderPnlGraphModal
        isOpen={graphModalOpen}
        onClose={() => setGraphModalOpen(false)}
        summary={summary}
        items={items}
        filterLabel={currentFilterLabel}
      />

    </div>
  );
}
