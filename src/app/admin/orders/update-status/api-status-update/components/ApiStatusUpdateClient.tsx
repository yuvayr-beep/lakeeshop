'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Download,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  FileSpreadsheet,
  Layers,
  Ban,
  CheckSquare,
  Calendar,
  KeyRound,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  apiStatusUpdateService,
  LapixTemplate,
  LapixBulkUploadResult,
  LapixLogItem,
} from '@/services/apiStatusUpdate.service';

const getTodayIso = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatExecutedDate = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const extractOrderIdFromUrl = (fullUrl?: string | null): string => {
  if (!fullUrl) return '-';
  try {
    const u = new URL(fullUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    return parts[parts.length - 1] || '-';
  } catch {
    const clean = String(fullUrl).split('?')[0].split('/').filter(Boolean);
    return clean[clean.length - 1] || '-';
  }
};

const extractReasonFromResponseBody = (responseBody?: string | null): string => {
  if (!responseBody) return '-';
  try {
    const parsed = JSON.parse(responseBody);
    if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim();
    }
  } catch {
    // Non-JSON response body
  }
  const stripped = String(responseBody).replace(/<[^>]*>/g, '').trim();
  if (!stripped) return '-';
  return stripped.length > 80 ? `${stripped.slice(0, 80)}...` : stripped;
};

const parseLogDetails = (log: LapixLogItem) => {
  const isPass = Number(log.responseStatus) === 200;
  let payload: any = {};
  if (log.requestPayload) {
    try {
      payload =
        typeof log.requestPayload === 'string'
          ? JSON.parse(log.requestPayload)
          : log.requestPayload;
    } catch {
      payload = {};
    }
  }

  const referenceId =
    payload?.referenceId || extractOrderIdFromUrl(log.fullUrl) || '-';
  const courier =
    payload?.courier_name || payload?.courierDetails?.courierName || '-';
  const trackingId =
    payload?.tracking_id || payload?.courierDetails?.awbNumber || '-';
  const reason = extractReasonFromResponseBody(log.responseBody);

  return {
    isPass,
    statusLabel: isPass ? 'PASS' : 'FAIL',
    referenceId: String(referenceId),
    courier: String(courier),
    trackingId: String(trackingId),
    reason,
  };
};

export default function ApiStatusUpdateClient() {
  // Templates
  const [templates, setTemplates] = useState<LapixTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('0');

  // Upload form
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active batch upload summary & verify logs
  const [uploadResult, setUploadResult] = useState<LapixBulkUploadResult | null>(null);
  const [verifyLogs, setVerifyLogs] = useState<LapixLogItem[]>([]);
  const [loadingVerifyLogs, setLoadingVerifyLogs] = useState<boolean>(false);
  const [verifySearch, setVerifySearch] = useState<string>('');
  const [verifyPage, setVerifyPage] = useState<number>(1);
  const verifyPageSize = 25;

  // Batch Wise API Logs section
  const [fromDate, setFromDate] = useState<string>(() => getTodayIso());
  const [toDate, setToDate] = useState<string>(() => getTodayIso());
  const [allLogs, setAllLogs] = useState<LapixLogItem[]>([]);
  const [loadingAllLogs, setLoadingAllLogs] = useState<boolean>(false);
  const [expandedBatches, setExpandedBatches] = useState<Record<string, boolean>>({});
  const [batchSearchMap, setBatchSearchMap] = useState<Record<string, string>>({});
  const [batchPageMap, setBatchPageMap] = useState<Record<string, number>>({});
  const [templateNameCache, setTemplateNameCache] = useState<Record<string, string>>({});

  // Load templates on mount
  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      const list = await apiStatusUpdateService.getTemplates();
      setTemplates(list);
      const cache: Record<string, string> = {};
      for (const t of list) {
        if (t?.id !== undefined && t?.name) {
          cache[String(t.id)] = t.name;
        }
      }
      setTemplateNameCache((prev) => ({ ...prev, ...cache }));
    } catch (err: any) {
      console.error('Failed to load LAPIX templates:', err);
      toast.error(err?.message || 'Failed to load templates.');
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  // Load Batch Wise Logs
  const fetchLogsByRange = useCallback(
    async (f: string, t: string) => {
      if (!f || !t) {
        toast.warning('Please select both From Date and To Date.');
        return;
      }
      setLoadingAllLogs(true);
      try {
        const list = await apiStatusUpdateService.getLogsByDateRange(f, t, 0, 10000);
        setAllLogs(list);
        setExpandedBatches({});
        setBatchPageMap({});
      } catch (err: any) {
        console.error('Failed to load LAPIX logs:', err);
        toast.error(err?.message || 'Failed to load batch-wise API logs.');
        setAllLogs([]);
      } finally {
        setLoadingAllLogs(false);
      }
    },
    []
  );

  useEffect(() => {
    loadTemplates();
    fetchLogsByRange(getTodayIso(), getTodayIso());
  }, [loadTemplates, fetchLogsByRange]);

  // Group logs by batchId (preserving latest order returned by API)
  const groupedBatches = useMemo(() => {
    const groups = new Map<string, LapixLogItem[]>();
    for (const row of allLogs) {
      const bKey = row.batchId !== undefined && row.batchId !== null ? String(row.batchId) : 'UNKNOWN';
      const existing = groups.get(bKey);
      if (existing) {
        existing.push(row);
      } else {
        groups.set(bKey, [row]);
      }
    }
    return Array.from(groups.entries()).map(([batchId, logs]) => ({
      batchId,
      logs,
      templateId: logs[0]?.templateId,
      executedDate: formatExecutedDate(logs[0]?.executedAt),
    }));
  }, [allLogs]);

  // Resolve missing template names via GET /templates/{id} (mirrors UploadOrderStatusApi.php)
  useEffect(() => {
    const missingIds = Array.from(
      new Set(
        groupedBatches
          .map((g) => g.templateId)
          .filter(
            (tid): tid is number =>
              tid !== undefined &&
              tid !== null &&
              !templateNameCache[String(tid)]
          )
      )
    );
    if (missingIds.length === 0) return;

    let cancelled = false;
    (async () => {
      const resolved: Record<string, string> = {};
      await Promise.all(
        missingIds.map(async (tid) => {
          const tpl = await apiStatusUpdateService.getTemplateById(tid);
          if (tpl?.name) {
            resolved[String(tid)] = tpl.name;
          }
        })
      );
      if (!cancelled && Object.keys(resolved).length > 0) {
        setTemplateNameCache((prev) => ({ ...prev, ...resolved }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [groupedBatches, templateNameCache]);

  // Handle Upload Submit
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedTemplateId || selectedTemplateId === '0') {
      toast.error('Please select template.');
      return;
    }
    if (!selectedFile) {
      toast.error('Upload file does not exist.');
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Uploaded file is not proper Excel (.xlsx) file format.');
      return;
    }
    if (selectedFile.size <= 0) {
      toast.error('Empty file found.');
      return;
    }

    // Validate workbook has header + at least 1 data row (matching PHP check)
    try {
      const buf = await selectedFile.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = firstSheet ? XLSX.utils.sheet_to_json(firstSheet, { header: 1 }) : [];
      if (!rows || rows.length === 0) {
        toast.error('No data in uploaded file.');
        return;
      }
      if (rows.length < 2) {
        toast.error('Only header found in file uploaded.');
        return;
      }
    } catch {
      toast.error('Uploaded file is not proper Excel file format.');
      return;
    }

    setUploading(true);
    try {
      const res = await apiStatusUpdateService.executeBulkUpload(selectedTemplateId, selectedFile);
      setUploadResult(res);
      toast.success('File uploaded successfully.');

      // Fetch Verify Upload Status File logs for today's date & batchId
      const today = getTodayIso();
      setLoadingVerifyLogs(true);
      try {
        const bLogs = await apiStatusUpdateService.getBatchLogs(res.batchId, today, today);
        setVerifyLogs(bLogs);
        setVerifyPage(1);
      } catch (logErr: any) {
        console.warn('Failed to fetch immediate batch verification logs:', logErr);
      } finally {
        setLoadingVerifyLogs(false);
      }

      // Refresh Batch Wise API Logs list
      fetchLogsByRange(fromDate, toDate);
    } catch (err: any) {
      console.error('Bulk upload failed:', err);
      toast.error(err?.message || 'Bulk upload failed.');
    } finally {
      setUploading(false);
    }
  };

  // Handle Abort / Reset (matches UploadOrderStatusApi.php?reset=1)
  const handleAbortReset = () => {
    setSelectedTemplateId('0');
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadResult(null);
    setVerifyLogs([]);
    setVerifySearch('');
    setVerifyPage(1);
    toast.info('Reset upload session.');
  };

  // Filtered & paginated Verify Upload Status File rows
  const filteredVerifyLogs = useMemo(() => {
    const q = verifySearch.trim().toLowerCase();
    if (!q) return verifyLogs;
    return verifyLogs.filter((log) => {
      const orderId = extractOrderIdFromUrl(log.fullUrl).toLowerCase();
      const status = Number(log.responseStatus) === 200 ? 'pass' : 'fail';
      const reason = extractReasonFromResponseBody(log.responseBody).toLowerCase();
      return orderId.includes(q) || status.includes(q) || reason.includes(q);
    });
  }, [verifyLogs, verifySearch]);

  const verifyTotalPages = Math.max(1, Math.ceil(filteredVerifyLogs.length / verifyPageSize));
  const paginatedVerifyLogs = useMemo(() => {
    const start = (verifyPage - 1) * verifyPageSize;
    return filteredVerifyLogs.slice(start, start + verifyPageSize);
  }, [filteredVerifyLogs, verifyPage]);

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* TOP SECTION: UPLOAD CARD + UPLOAD SUMMARY (Side-by-side when active) */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Upload Card */}
        <form
          onSubmit={handleUploadSubmit}
          className={`${
            uploadResult ? 'lg:col-span-7' : 'lg:col-span-12'
          } bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Order Status Update API
              </h2>
            </div>

            {(selectedTemplateId === '18' || selectedTemplateId === '19') && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <KeyRound className="h-3 w-3" />
                Zillion Token Auto-Auth Enabled
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Select Template */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Select Template to Upload <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={loadTemplates}
                  disabled={loadingTemplates}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingTemplates ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                disabled={loadingTemplates}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 shadow-2xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="0">
                  {loadingTemplates ? 'Loading templates...' : 'Select'}
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Excel File Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Upload your process file (.xlsx) <span className="text-rose-500">*</span>
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-l-xl file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleAbortReset}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Abort</span>
            </button>

            <button
              type="submit"
              disabled={uploading || selectedTemplateId === '0' || !selectedFile}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{uploading ? 'Uploading...' : 'Upload'}</span>
            </button>
          </div>
        </form>

        {/* Summary Card (Matches Theme Compact Style) */}
        {uploadResult && (
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Summary
                </h3>
              </div>
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                Batch ID: {uploadResult.batchId}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div className="flex items-center gap-1.5">
                <CheckSquare className="h-4 w-4 text-blue-600" />
                <span className="text-slate-500 font-medium">Total Count:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400 text-sm tabular-nums">
                  {uploadResult.total}
                </span>
              </div>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-800" />

              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-slate-500 font-medium">Pass Count:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                  {uploadResult.successCount}
                </span>
              </div>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-800" />

              <div className="flex items-center gap-1.5">
                <XCircle className="h-4 w-4 text-rose-600" />
                <span className="text-slate-500 font-medium">Fail Count:</span>
                <span className="font-bold text-rose-600 dark:text-rose-400 text-sm tabular-nums">
                  {uploadResult.failureCount}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* VERIFY UPLOAD STATUS FILE TABLE (When Batch Uploaded) */}
      {/* ===================================================================== */}
      {uploadResult && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Verify Upload Status File (Batch #{uploadResult.batchId})
              </h3>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={verifySearch}
                onChange={(e) => {
                  setVerifySearch(e.target.value);
                  setVerifyPage(1);
                }}
                placeholder="Search Order ID, Status, Reason..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/75 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingVerifyLogs ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-slate-500">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto mb-1 text-blue-600" />
                      Loading verification logs...
                    </td>
                  </tr>
                ) : paginatedVerifyLogs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-400">
                      No verification logs found for Batch #{uploadResult.batchId}.
                    </td>
                  </tr>
                ) : (
                  paginatedVerifyLogs.map((log, i) => {
                    const orderId = extractOrderIdFromUrl(log.fullUrl);
                    const isPass = Number(log.responseStatus) === 200;
                    const reason = extractReasonFromResponseBody(log.responseBody);
                    return (
                      <tr
                        key={`${log.id ?? i}-${orderId}`}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {orderId}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isPass
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                            }`}
                          >
                            {isPass ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                        <td
                          className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-lg truncate"
                          title={log.responseBody || reason}
                        >
                          {reason}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredVerifyLogs.length > verifyPageSize && (
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>
                Page <strong>{verifyPage}</strong> of <strong>{verifyTotalPages}</strong>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setVerifyPage((p) => Math.max(1, p - 1))}
                  disabled={verifyPage === 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyPage((p) => Math.min(verifyTotalPages, p + 1))}
                  disabled={verifyPage === verifyTotalPages}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* BATCH WISE API LOGS (Date Range Filter + Accordion List) */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        {/* Filter Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Batch Wise API Logs
              </h3>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {groupedBatches.length} Batches • {allLogs.length} Logs
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                From Date
              </label>
              <div className="relative">
                <Calendar className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                To Date
              </label>
              <div className="relative">
                <Calendar className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => fetchLogsByRange(fromDate, toDate)}
              disabled={loadingAllLogs}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 h-[34px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {loadingAllLogs ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              <span>Filter</span>
            </button>
          </div>
        </div>

        {/* Batch Accordions */}
        {loadingAllLogs ? (
          <div className="py-12 text-center text-xs text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
            Loading batch-wise API logs...
          </div>
        ) : groupedBatches.length === 0 ? (
          <div className="py-10 text-center text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl">
            No logs found for {fromDate} to {toDate}.
          </div>
        ) : (
          <div className="space-y-3">
            {groupedBatches.map((batch) => {
              const isOpen = Boolean(expandedBatches[batch.batchId]);
              const tplName =
                batch.templateId !== undefined && batch.templateId !== null
                  ? templateNameCache[String(batch.templateId)] || `Template #${batch.templateId}`
                  : '-';
              const searchVal = (batchSearchMap[batch.batchId] || '').trim().toLowerCase();
              const filteredRows = searchVal
                ? batch.logs.filter((log) => {
                    const parsed = parseLogDetails(log);
                    return (
                      String(log.id).toLowerCase().includes(searchVal) ||
                      parsed.referenceId.toLowerCase().includes(searchVal) ||
                      parsed.statusLabel.toLowerCase().includes(searchVal) ||
                      parsed.courier.toLowerCase().includes(searchVal) ||
                      parsed.trackingId.toLowerCase().includes(searchVal) ||
                      parsed.reason.toLowerCase().includes(searchVal)
                    );
                  })
                : batch.logs;

              const currentBatchPage = batchPageMap[batch.batchId] || 1;
              const pageSize = 25;
              const totalBatchPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
              const paginatedRows = filteredRows.slice(
                (currentBatchPage - 1) * pageSize,
                currentBatchPage * pageSize
              );

              return (
                <div
                  key={batch.batchId}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  {/* Accordion Header */}
                  <div
                    onClick={() =>
                      setExpandedBatches((prev) => ({
                        ...prev,
                        [batch.batchId]: !prev[batch.batchId],
                      }))
                    }
                    className="px-4 py-3 bg-slate-50/90 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        Batch ID : {batch.batchId}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        Date : {batch.executedDate}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        Template : {tplName}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        Count : {batch.logs.length}
                      </span>

                      <a
                        href={apiStatusUpdateService.getDownloadCsvUrl(
                          batch.batchId,
                          fromDate,
                          toDate
                        )}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Download CSV"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-semibold transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="text-[11px]">CSV</span>
                      </a>
                    </div>
                  </div>

                  {/* Accordion Body */}
                  {isOpen && (
                    <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="relative w-full sm:w-72">
                          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={batchSearchMap[batch.batchId] || ''}
                            onChange={(e) => {
                              setBatchSearchMap((prev) => ({
                                ...prev,
                                [batch.batchId]: e.target.value,
                              }));
                              setBatchPageMap((prev) => ({ ...prev, [batch.batchId]: 1 }));
                            }}
                            placeholder="Search ID, Reference ID, Courier, Tracking..."
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                          />
                        </div>
                        <span className="text-[11px] text-slate-500">
                          Showing {paginatedRows.length} of {filteredRows.length} entries
                        </span>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                              <th className="py-2.5 px-3">ID</th>
                              <th className="py-2.5 px-3">Reference ID</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-3">Courier</th>
                              <th className="py-2.5 px-3">Tracking ID</th>
                              <th className="py-2.5 px-3">Executed At</th>
                              <th className="py-2.5 px-3">Reason</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {paginatedRows.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 text-center text-slate-400">
                                  No matching entries.
                                </td>
                              </tr>
                            ) : (
                              paginatedRows.map((log, rIdx) => {
                                const d = parseLogDetails(log);
                                return (
                                  <tr
                                    key={`${log.id ?? rIdx}-${batch.batchId}`}
                                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                  >
                                    <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">
                                      {log.id}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                                      {d.referenceId}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                          d.isPass
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                            : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                                        }`}
                                      >
                                        {d.statusLabel}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                                      {d.courier}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                                      {d.trackingId}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                      {log.executedAt || '-'}
                                    </td>
                                    <td
                                      className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-xs truncate"
                                      title={log.responseBody || d.reason}
                                    >
                                      {d.reason}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>

                      {totalBatchPages > 1 && (
                        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                          <span>
                            Page <strong>{currentBatchPage}</strong> of{' '}
                            <strong>{totalBatchPages}</strong>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setBatchPageMap((prev) => ({
                                  ...prev,
                                  [batch.batchId]: Math.max(1, currentBatchPage - 1),
                                }))
                              }
                              disabled={currentBatchPage === 1}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBatchPageMap((prev) => ({
                                  ...prev,
                                  [batch.batchId]: Math.min(
                                    totalBatchPages,
                                    currentBatchPage + 1
                                  ),
                                }))
                              }
                              disabled={currentBatchPage === totalBatchPages}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
