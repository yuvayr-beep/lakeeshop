'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Download,
  Loader2,
  Calendar,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  Copy,
  Check,
  Building2,
  Truck,
  X,
  FileCode2,
  Eye,
  Terminal,
  Activity,
  ArrowUpRight,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CourierApiLogItem,
  CourierApiLogFilterParams,
} from '@/types/courierApiLog';
import { courierApiLogService } from '@/services/courierApiLog.service';
import { CourierApiLogDetailModal } from './CourierApiLogDetailModal';

const ASSIGNMENT_MODES = [
  { value: 'ALL', label: 'All Assignment Modes' },
  { value: 'CARRIER_API_BATCH', label: 'Carrier API Batch' },
  { value: 'CARRIER_API_SINGLE', label: 'Carrier API Single' },
  { value: 'PRE_ALLOTTED_POOL', label: 'Pre-Allotted Pool' },
  { value: 'EXCEL_UPLOAD', label: 'Excel Upload' },
  { value: 'MANUAL_OVERRIDE', label: 'Manual Override' },
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'SUCCESS', label: 'Success', color: 'emerald' },
  { value: 'FAILED', label: 'Failed', color: 'rose' },
  { value: 'PENDING', label: 'Pending', color: 'amber' },
  { value: 'PROCESSING', label: 'Processing', color: 'blue' },
];

const LIMIT_OPTIONS = [25, 50, 100];

export const CourierApiLogClient: React.FC = () => {
  // Date Presets
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const defaultFromDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  }, []);

  // Filter States
  const [fromDate, setFromDate] = useState<string>(defaultFromDate);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [selectedCourierId, setSelectedCourierId] = useState<string>('ALL');
  const [assignmentMode, setAssignmentMode] = useState<string>('ALL');
  const [apiStatus, setApiStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dropdown Data
  const [couriers, setCouriers] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [loadingCouriers, setLoadingCouriers] = useState<boolean>(false);

  // Table Data & Pagination
  const [logs, setLogs] = useState<CourierApiLogItem[]>([]);
  const [totalRecords, setTotalRecords] = useState<number>(0);
  const [page, setPage] = useState<number>(0); // 0-based
  const [limit, setLimit] = useState<number>(50);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);

  // Modal State
  const [selectedLog, setSelectedLog] = useState<CourierApiLogItem | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Load Couriers for dropdown
  useEffect(() => {
    const loadCouriers = async () => {
      setLoadingCouriers(true);
      try {
        const list = await courierApiLogService.getCourierPartners();
        setCouriers(list);
      } catch (err) {
        console.error('Failed to load couriers:', err);
      } finally {
        setLoadingCouriers(false);
      }
    };
    loadCouriers();
  }, []);

  // Fetch API Logs
  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const filters: CourierApiLogFilterParams = {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        courierId: selectedCourierId === 'ALL' ? undefined : selectedCourierId,
        assignmentMode: assignmentMode === 'ALL' ? undefined : assignmentMode,
        apiStatus: apiStatus === 'ALL' ? undefined : apiStatus,
        search: searchQuery.trim() || undefined,
        page,
        limit,
      };

      const res = await courierApiLogService.getApiLogs(filters);
      setLogs(res.items || []);
      setTotalRecords(res.totalRecords || 0);
    } catch (err: any) {
      console.error('Failed to fetch courier API logs:', err);
      toast.error('Failed to load courier API logs.');
      setLogs([]);
      setTotalRecords(0);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, selectedCourierId, assignmentMode, apiStatus, searchQuery, page, limit]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Reset page to 0 when major filters change
  const handleFilterChange = () => {
    setPage(0);
  };

  const handleResetFilters = () => {
    setFromDate(defaultFromDate);
    setToDate(todayStr);
    setSelectedCourierId('ALL');
    setAssignmentMode('ALL');
    setApiStatus('ALL');
    setSearchQuery('');
    setPage(0);
  };

  // Excel Download
  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    const toastId = toast.loading('Generating Courier API Log Audit Excel...');
    try {
      await courierApiLogService.downloadExcelReport({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        courierId: selectedCourierId === 'ALL' ? undefined : selectedCourierId,
        assignmentMode: assignmentMode === 'ALL' ? undefined : assignmentMode,
        apiStatus: apiStatus === 'ALL' ? undefined : apiStatus,
        search: searchQuery.trim() || undefined,
      });
      toast.success('Audit report spreadsheet downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Failed to download excel audit report:', err);
      toast.error(err.message || 'Failed to download report spreadsheet.', { id: toastId });
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Copy helper
  const handleCopyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Quick stats calculation from currently loaded logs / totalRecords
  const stats = useMemo(() => {
    let success = 0;
    let failed = 0;
    let pending = 0;
    logs.forEach((item) => {
      const st = String(item.apiStatus || '').toUpperCase();
      if (st === 'SUCCESS') success++;
      else if (st === 'FAILED') failed++;
      else pending++;
    });
    return {
      success,
      failed,
      pending,
    };
  }, [logs]);

  // Helper date formatting
  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  // Mode badge styling
  const getModeBadge = (mode: string) => {
    switch (mode) {
      case 'CARRIER_API_BATCH':
        return 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'CARRIER_API_SINGLE':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      case 'PRE_ALLOTTED_POOL':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'EXCEL_UPLOAD':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'MANUAL_OVERRIDE':
        return 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800';
      default:
        return 'bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalRecords / limit));
  const startIdx = totalRecords === 0 ? 0 : page * limit + 1;
  const endIdx = Math.min((page + 1) * limit, totalRecords);

  return (
    <div className="space-y-6 pb-12">
      {/* Filter and Control Bar (With Inline Summary Statistics) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Courier API Logs
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Activity size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Attempts:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalRecords.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Page Successes:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.success.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <AlertCircle size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Page Failures:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {stats.failed.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">In-Flight / Queued:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {stats.pending.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
        {/* Top Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {/* From Date */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                handleFilterChange();
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          </div>

          {/* To Date */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                handleFilterChange();
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          </div>

          {/* Courier Partner */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Carrier Partner</label>
            <select
              value={selectedCourierId}
              onChange={(e) => {
                setSelectedCourierId(e.target.value);
                handleFilterChange();
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <option value="ALL">All Couriers</option>
              {couriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.code ? `(${c.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Assignment Mode */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Assignment Mode</label>
            <select
              value={assignmentMode}
              onChange={(e) => {
                setAssignmentMode(e.target.value);
                handleFilterChange();
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              {ASSIGNMENT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* API Status */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">API Status</label>
            <select
              value={apiStatus}
              onChange={(e) => {
                setApiStatus(e.target.value);
                handleFilterChange();
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Presets / Clear */}
          <div className="flex items-end gap-1.5">
            <button
              type="button"
              onClick={handleResetFilters}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              title="Reset all filters"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Bottom Search & Action Buttons Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/60">
          <div className="relative w-full sm:w-96">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                handleFilterChange();
              }}
              placeholder="Search Order Ref No, Execution ID, AWB..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  handleFilterChange();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
              title="Refresh Logs"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin text-blue-600' : ''} />
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            >
              {downloadingExcel ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>Download Excel Audit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse min-w-[1100px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="p-4 w-12 text-center">#</th>
                <th className="p-4">Execution / Batch</th>
                <th className="p-4">Order Ref No</th>
                <th className="p-4">Carrier Partner</th>
                <th className="p-4">Assignment Mode</th>
                <th className="p-4">AWB Number</th>
                <th className="p-4">Target API URL</th>
                <th className="p-4 text-center">API Status</th>
                <th className="p-4">Timestamp</th>
                <th className="p-4 text-center w-24">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-20 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
                      <span className="text-xs font-semibold">Loading Courier API & Audit Logs...</span>
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-20 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Terminal size={36} className="text-slate-300 dark:text-slate-700" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No API Logs Found</p>
                      <p className="text-xs text-slate-400">
                        No carrier AWB assignment logs match your search filters or selected date range.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                logs.map((log, index) => {
                  const sno = page * limit + index + 1;
                  const isSuccess = String(log.apiStatus).toUpperCase() === 'SUCCESS';
                  const isFailed = String(log.apiStatus).toUpperCase() === 'FAILED';

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* S.No */}
                      <td className="p-4 text-center font-bold text-slate-400">{sno}</td>

                      {/* Execution / Batch */}
                      <td className="p-4">
                        <div className="flex flex-col">
                          <span className="font-mono text-xs font-bold text-slate-800 dark:text-white">
                            #{log.executionId ?? log.id}
                          </span>
                          {log.batchId && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              Batch: #{log.batchId}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Order Ref No */}
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                            {log.orderRefNo}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(`order-${log.id}`, log.orderRefNo)}
                            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                            title="Copy Order Ref No"
                          >
                            {copiedKey === `order-${log.id}` ? (
                              <Check size={12} className="text-emerald-500" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Courier Partner */}
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <Truck size={14} className="text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {log.courierName || `Courier #${log.courierId ?? '-'}`}
                          </span>
                        </div>
                      </td>

                      {/* Assignment Mode */}
                      <td className="p-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${getModeBadge(
                            log.assignmentMode
                          )}`}
                        >
                          {log.assignmentMode}
                        </span>
                      </td>

                      {/* AWB Number */}
                      <td className="p-4">
                        {log.awbNumber ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                              {log.awbNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`awb-${log.id}`, log.awbNumber!)}
                              className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                              title="Copy AWB Number"
                            >
                              {copiedKey === `awb-${log.id}` ? (
                                <Check size={12} className="text-emerald-500" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono text-xs">-</span>
                        )}
                      </td>

                      {/* Target API URL */}
                      <td className="p-4 max-w-[200px]">
                        <span
                          className="font-mono text-[11px] text-slate-500 dark:text-slate-400 block truncate"
                          title={log.apiUrl || 'Internal / No HTTP'}
                        >
                          {log.apiUrl || '-'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="p-4 text-center whitespace-nowrap">
                        {isSuccess ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800">
                            <CheckCircle2 size={12} className="text-emerald-600" />
                            SUCCESS
                          </span>
                        ) : isFailed ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300/60 dark:border-rose-800 cursor-help"
                            title={log.errorMessage || 'Failed carrier assignment'}
                          >
                            <AlertCircle size={12} className="text-rose-600" />
                            FAILED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                            <Clock size={12} className="text-amber-600" />
                            {log.apiStatus}
                          </span>
                        )}
                      </td>

                      {/* Timestamp */}
                      <td className="p-4 text-slate-500 dark:text-slate-400 whitespace-nowrap text-[11px]">
                        {formatDateTime(log.createdAt)}
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Inspect Log & Audit Details"
                        >
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalRecords > 0 && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Showing <strong>{startIdx}</strong> to <strong>{endIdx}</strong> of <strong>{totalRecords}</strong> records
              </span>

              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(0);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                {LIMIT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} per page
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>

              <span className="px-3 text-xs font-bold text-slate-700 dark:text-slate-300">
                Page {page + 1} of {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Log Detail Modal */}
      <CourierApiLogDetailModal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        log={selectedLog}
      />
    </div>
  );
};
