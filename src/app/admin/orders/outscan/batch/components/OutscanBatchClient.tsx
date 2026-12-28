'use client';

import React, { useState, useRef, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  ListChecks,
  ScanBarcode,
  UploadCloud,
  Package,
  Truck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Search,
  Volume2,
  VolumeX,
  Download,
  Trash2,
  RotateCcw,
  ClipboardPaste,
  Square,
  Sparkles,
  ArrowRight,
  Filter,
  ChevronLeft,
  ChevronRight,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useHeaderAggregates } from '@/hooks/useHeaderAggregates';
import {
  OutscanBarcodeType,
  OutscanStatusUpdateRequest,
} from '@/types/outscan';
import {
  outscanService,
  playSuccessBeep,
  playErrorBeep,
  isTransitionFailedMessage,
} from '@/services/outscan.service';

interface BatchResultItem {
  id: string;
  identifier: string;
  type: OutscanBarcodeType;
  status: 'SUCCESS' | 'FAILED';
  message: string;
  time: string;
  statusDate?: string;
  timestamp: number;
}

const formatLocalTime = (date: Date = new Date()): string => {
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const seconds = date.getSeconds().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const formattedHours = (hours % 12 || 12).toString().padStart(2, '0');
  return `${formattedHours}:${minutes}:${seconds} ${ampm}`;
};

const getTodayLocalDateStr = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatStatusDateTime = (selectedDate: string): string => {
  const now = new Date();
  const hours = now.getHours().toString().padStart(2, '0');
  const minutes = now.getMinutes().toString().padStart(2, '0');
  const seconds = now.getSeconds().toString().padStart(2, '0');
  const currentTime = `${hours}:${minutes}:${seconds}`;

  let datePart = selectedDate?.trim();
  if (!datePart) {
    const year = now.getFullYear();
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const day = now.getDate().toString().padStart(2, '0');
    datePart = `${year}-${month}-${day}`;
  }

  return `${datePart}T${currentTime}`;
};

export default function OutscanBatchClient() {
  const { headerAggregates, refresh: refreshHeaderCounts } = useHeaderAggregates();
  const [refreshingCounts, setRefreshingCounts] = useState<boolean>(false);

  // Config States
  const [identifierType, setIdentifierType] = useState<OutscanBarcodeType>('PACK_REF_NO');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [rawText, setRawText] = useState<string>('');
  const [statusDate, setStatusDate] = useState<string>(() => getTodayLocalDateStr());
  const [remarks, setRemarks] = useState<string>('Out Scan Completed');
  const [stockStatus, setStockStatus] = useState<string>('OUTSCAN_DONE');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState<string>('');
  const [showAdvancedParams, setShowAdvancedParams] = useState<boolean>(false);

  // Execution States
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    currentIdentifier: string;
  }>({ current: 0, total: 0, currentIdentifier: '' });

  const isCancelledRef = useRef<boolean>(false);

  // Results State
  const [batchResults, setBatchResults] = useState<BatchResultItem[]>([]);

  // Filter & Table States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Parse identifiers from textarea: split by newlines, commas, or semicolons
  const parsedIdentifiers = useMemo(() => {
    if (!rawText.trim()) return [];
    const items = rawText
      .split(/[\r\n,;]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    // Filter duplicates while preserving order
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const item of items) {
      if (!seen.has(item)) {
        seen.add(item);
        unique.push(item);
      }
    }
    return unique;
  }, [rawText]);

  const rawItemCount = useMemo(() => {
    if (!rawText.trim()) return 0;
    return rawText
      .split(/[\r\n,;]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0).length;
  }, [rawText]);

  const duplicatesCount = rawItemCount - parsedIdentifiers.length;

  // Paste from clipboard handler
  const handlePasteClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        toast.error('Clipboard access not supported by your browser');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast.warning('Clipboard is empty');
        return;
      }
      setRawText((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      toast.success('Pasted from clipboard!');
    } catch {
      toast.error('Failed to read from clipboard. Please paste manually (Ctrl+V).');
    }
  };

  // Sample data loader for quick testing
  const handleLoadSample = () => {
    if (identifierType === 'PACK_REF_NO') {
      const sample = [
        'PKG2026110601',
        'PKG2026110602',
        'PKG2026110603',
        'PKG2026110604',
        'PKG2026110605',
      ].join('\n');
      setRawText(sample);
      toast.info('Loaded 5 sample Pack Reference Numbers');
    } else {
      const sample = [
        'AWB98765432101',
        'AWB98765432102',
        'AWB98765432103',
        'AWB98765432104',
        'AWB98765432105',
      ].join('\n');
      setRawText(sample);
      toast.info('Loaded 5 sample AWB Numbers');
    }
  };

  // Start Batch Outscan Execution
  const handleStartBatch = async () => {
    if (parsedIdentifiers.length === 0) {
      toast.warning('Please enter at least one Pack Reference or AWB number.');
      return;
    }

    setIsProcessing(true);
    isCancelledRef.current = false;
    setBatchResults([]);
    setStatusFilter('ALL');
    setSearchQuery('');
    setCurrentPage(1);
    setProgress({ current: 0, total: parsedIdentifiers.length, currentIdentifier: '' });

    const total = parsedIdentifiers.length;
    let successCount = 0;
    let failedCount = 0;

    const newResults: BatchResultItem[] = [];

    toast.info(`Starting batch outscan for ${total} items...`);

    for (let i = 0; i < total; i++) {
      if (isCancelledRef.current) {
        toast.warning(`Batch processing stopped by user at item ${i} of ${total}`);
        break;
      }

      const identifier = parsedIdentifiers[i];
      setProgress({
        current: i + 1,
        total,
        currentIdentifier: identifier,
      });

      const now = new Date();
      const statusDateStr = formatStatusDateTime(statusDate);

      const payload: OutscanStatusUpdateRequest = {
        type: identifierType,
        statusId: 7, // OUTSCAN_DONE
        items: [
          {
            identifier,
            statusDate: statusDateStr,
            remarks: remarks.trim() || 'Out Scan Completed',
            stockStatus: stockStatus.trim() || 'OUTSCAN_DONE',
            ...(evidenceFileUrl.trim() ? { evidenceFileUrl: evidenceFileUrl.trim() } : {}),
          },
        ],
      };

      try {
        const response = await outscanService.updateOutscanStatus(payload);
        const responseMsg = response?.message || '';
        const isFailedMsg = isTransitionFailedMessage(responseMsg);
        const isSuccess =
          response &&
          (response.success === true || (response as any).success === 'true') &&
          !isFailedMsg;

        if (isSuccess) {
          successCount++;
          if (soundEnabled) playSuccessBeep();

          const resultItem: BatchResultItem = {
            id: `${Date.now()}-${i}-${Math.random().toString(36).substr(2, 5)}`,
            identifier,
            type: identifierType,
            status: 'SUCCESS',
            message: responseMsg || 'Shipment outscanned successfully (Status 7).',
            time: formatLocalTime(now),
            statusDate: statusDateStr,
            timestamp: Date.now(),
          };
          newResults.unshift(resultItem);
          setBatchResults((prev) => [resultItem, ...prev]);
        } else {
          failedCount++;
          if (soundEnabled) playErrorBeep();

          const errorMsg =
            responseMsg ||
            'Outscan transition failed. Shipment may not exist or is already beyond target status.';
          const resultItem: BatchResultItem = {
            id: `${Date.now()}-${i}-${Math.random().toString(36).substr(2, 5)}`,
            identifier,
            type: identifierType,
            status: 'FAILED',
            message: errorMsg,
            time: formatLocalTime(now),
            statusDate: statusDateStr,
            timestamp: Date.now(),
          };
          newResults.unshift(resultItem);
          setBatchResults((prev) => [resultItem, ...prev]);
        }
      } catch (err: any) {
        failedCount++;
        if (soundEnabled) playErrorBeep();

        const errMsg = err.response?.data?.message || err.message || 'API request error.';
        const resultItem: BatchResultItem = {
          id: `${Date.now()}-${i}-${Math.random().toString(36).substr(2, 5)}`,
          identifier,
          type: identifierType,
          status: 'FAILED',
          message: errMsg,
          time: formatLocalTime(now),
          statusDate: statusDateStr,
          timestamp: Date.now(),
        };
        newResults.unshift(resultItem);
        setBatchResults((prev) => [resultItem, ...prev]);
      }
    }

    setIsProcessing(false);
    setProgress({ current: 0, total: 0, currentIdentifier: '' });

    setRefreshingCounts(true);
    try {
      await refreshHeaderCounts();
    } finally {
      setRefreshingCounts(false);
    }

    if (!isCancelledRef.current) {
      if (failedCount === 0) {
        toast.success(`Batch complete: All ${successCount} items outscanned successfully!`);
      } else {
        toast.info(
          `Batch finished: ${successCount} succeeded, ${failedCount} failed. Check results below.`
        );
      }
    }
  };

  // Stop / Cancel Execution
  const handleStopBatch = () => {
    isCancelledRef.current = true;
    setIsProcessing(false);
  };

  // Copy identifier helper
  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
    toast.success('Copied to clipboard');
  };

  // Retry Failed items: reload failed identifiers into textarea
  const handleRetryFailed = () => {
    const failedItems = batchResults
      .filter((r) => r.status === 'FAILED')
      .map((r) => r.identifier);

    if (failedItems.length === 0) {
      toast.info('No failed items to retry');
      return;
    }

    const uniqueFailed = Array.from(new Set(failedItems));
    setRawText(uniqueFailed.join('\n'));
    toast.success(`Loaded ${uniqueFailed.length} failed items into input for retry`);
  };

  // Export Results to CSV
  const handleExportCSV = () => {
    if (batchResults.length === 0) {
      toast.warning('No results to export');
      return;
    }

    const headers = ['#', 'Identifier', 'Type', 'Status', 'Status Date', 'API Response Message', 'Time'];
    const rows = batchResults.map((r, i) => [
      i + 1,
      `"${r.identifier.replace(/"/g, '""')}"`,
      r.type,
      r.status,
      `"${r.statusDate || ''}"`,
      `"${(r.message || '').replace(/"/g, '""')}"`,
      r.time,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Outscan_Batch_Results_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();

    toast.success('Batch results exported to CSV!');
  };

  // Summary Metrics
  const metrics = useMemo(() => {
    const total = batchResults.length;
    const success = batchResults.filter((r) => r.status === 'SUCCESS').length;
    const failed = batchResults.filter((r) => r.status === 'FAILED').length;
    const successRate = total > 0 ? Math.round((success / total) * 100) : 0;
    return { total, success, failed, successRate };
  }, [batchResults]);

  // Client-side Filtered Results
  const filteredResults = useMemo(() => {
    return batchResults.filter((item) => {
      // Status Filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      // Search Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesIdent = item.identifier.toLowerCase().includes(q);
        const matchesMsg = item.message.toLowerCase().includes(q);
        if (!matchesIdent && !matchesMsg) return false;
      }
      return true;
    });
  }, [batchResults, statusFilter, searchQuery]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredResults.length / pageSize));
  const paginatedResults = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredResults.slice(start, start + pageSize);
  }, [filteredResults, currentPage, pageSize]);

  return (
    <div className="space-y-6 pb-16">
      {/* ============================================================== */}
      {/* 1. TOP QUICK NAVIGATION & SETTINGS BAR */}
      {/* ============================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/orders/outscan/scan"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer"
          >
            <ScanBarcode size={14} className="text-blue-500" />
            <span>Scan 1-by-1</span>
          </Link>

          <Link
            href="/admin/orders/outscan/upload"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer"
          >
            <UploadCloud size={14} className="text-emerald-500" />
            <span>Outscan Upload (Excel/CSV)</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 text-xs font-bold">
            <ListChecks size={14} className="text-blue-600 dark:text-blue-400" />
            <span>Outscan Batch (Active)</span>
          </span>
        </div>

        {/* Right: Live Pending Outscan Count + Audio Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/70 dark:bg-violet-950/30 text-xs">
            <span className="font-semibold text-violet-700 dark:text-violet-300">
              Pend Outscan:{' '}
              <strong className="font-extrabold">
                {(headerAggregates.pendingOutscan ?? 0).toLocaleString()}
              </strong>
            </span>
            <span className="text-violet-300 dark:text-violet-700">|</span>
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              Prior:{' '}
              <strong className="font-extrabold">
                {(headerAggregates.pendingOutscanStockAvailable ?? 0).toLocaleString()}
              </strong>
            </span>
            <button
              type="button"
              onClick={async () => {
                setRefreshingCounts(true);
                try {
                  await refreshHeaderCounts();
                } finally {
                  setRefreshingCounts(false);
                }
              }}
              disabled={refreshingCounts}
              className="p-0.5 text-violet-600 dark:text-violet-300 hover:text-violet-800 cursor-pointer disabled:opacity-50"
              title="Refresh Outscan Counts"
            >
              <RefreshCw size={12} className={refreshingCounts ? 'animate-spin' : ''} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
              soundEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400'
            }`}
            title={soundEnabled ? 'Audio feedback enabled' : 'Audio feedback muted'}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{soundEnabled ? 'Sound On' : 'Sound Muted'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. BATCH INPUT CONTAINER CARD */}
      {/* ============================================================== */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <span>Batch Outscan Input</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Paste or type multiple Pack Reference Numbers or AWBs. Each item will be posted sequentially to the outscan API and updated live below.
            </p>
          </div>

          {/* Identifier Type Radio Selector */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setIdentifierType('PACK_REF_NO')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                identifierType === 'PACK_REF_NO'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Package size={13} />
              <span>Pack Ref No (Default)</span>
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setIdentifierType('AWB')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                identifierType === 'AWB'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Truck size={13} />
              <span>AWB Number</span>
            </button>
          </div>
        </div>

        {/* Textarea Input with Toolbar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <span>Enter Pack References or AWBs (1 per line or comma separated):</span>
              </label>

              {/* Status Date Input */}
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-2xs">
                <Calendar size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Date:</span>
                <input
                  type="date"
                  value={statusDate}
                  onChange={(e) => setStatusDate(e.target.value)}
                  disabled={isProcessing}
                  className="px-2 py-0.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all disabled:opacity-50 cursor-pointer"
                  title="Date passed in statusDate payload (time will automatically use current system time)"
                />
              </div>

              {parsedIdentifiers.length > 0 && (
                <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded-md font-extrabold text-[11px]">
                  {parsedIdentifiers.length} unique items
                </span>
              )}
              {duplicatesCount > 0 && (
                <span className="text-slate-400 dark:text-slate-500 font-medium text-[11px]">
                  ({duplicatesCount} duplicates ignored)
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAdvancedParams(!showAdvancedParams)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
                  showAdvancedParams || stockStatus !== 'OUTSCAN_DONE' || remarks !== 'Out Scan Completed' || evidenceFileUrl
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'
                }`}
                title="Configure stock status, remarks, or evidence file"
              >
                <Filter size={12} />
                <span>Options</span>
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handlePasteClipboard}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                title="Paste from clipboard"
              >
                <ClipboardPaste size={12} />
                <span>Paste</span>
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                title="Load 5 sample items for quick test"
              >
                <Sparkles size={12} />
                <span>Sample</span>
              </button>

              {rawText && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setRawText('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                  title="Clear textarea"
                >
                  <Trash2 size={12} />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {/* Optional Advanced Settings Row (Stock Status, Remarks, Evidence URL) */}
          {showAdvancedParams && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2.5 animate-in fade-in duration-150">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Stock Status
                </label>
                <input
                  type="text"
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value)}
                  disabled={isProcessing}
                  placeholder="e.g. OUTSCAN_DONE or DAMAGED"
                  className="w-full px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  disabled={isProcessing}
                  placeholder="e.g. Out Scan Completed"
                  className="w-full px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Evidence File URL (Optional)
                </label>
                <input
                  type="text"
                  value={evidenceFileUrl}
                  onChange={(e) => setEvidenceFileUrl(e.target.value)}
                  disabled={isProcessing}
                  placeholder="https://...mp4 or image"
                  className="w-full px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          )}

          <div className="relative">
            <textarea
              rows={6}
              disabled={isProcessing}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`e.g.\nPKG10029384\nPKG10029385\nPKG10029386\n(or paste comma/space separated values)`}
              className="w-full px-3.5 py-3 text-xs font-mono font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all disabled:opacity-60 resize-y"
            />
          </div>
        </div>

        {/* Live Progress Bar (Visible while batch processing) */}
        {isProcessing && (
          <div className="p-4 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl space-y-2 animate-in fade-in duration-200">
            <div className="flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-200">
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                <span>
                  Processing item {progress.current} of {progress.total}...
                </span>
                {progress.currentIdentifier && (
                  <span className="font-mono text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/60 px-2 py-0.5 rounded-md">
                    {progress.currentIdentifier}
                  </span>
                )}
              </span>
              <span>{Math.round((progress.current / progress.total) * 100)}%</span>
            </div>

            <div className="w-full h-2 bg-blue-200 dark:bg-blue-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all duration-200"
                style={{
                  width: `${Math.round((progress.current / progress.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {parsedIdentifiers.length > 0 ? (
              <span className="font-medium">
                Ready to submit{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {parsedIdentifiers.length}
                </strong>{' '}
                items sequentially as{' '}
                <strong className="text-blue-600 dark:text-blue-400">{identifierType}</strong>.
              </span>
            ) : (
              <span>Add or paste identifiers above to start batch outscan.</span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {isProcessing ? (
              <button
                type="button"
                onClick={handleStopBatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Square size={13} fill="currentColor" />
                <span>Stop Processing</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={parsedIdentifiers.length === 0}
                onClick={handleStartBatch}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
              >
                <ListChecks className="h-4 w-4" />
                <span>
                  Submit Batch Outscan ({parsedIdentifiers.length})
                </span>
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. BATCH SUMMARY METRIC CARDS */}
      {/* ============================================================== */}
      {batchResults.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 animate-in fade-in duration-200">
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Total Processed
            </span>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {metrics.total.toLocaleString()}
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/60 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1 mb-1">
              <CheckCircle2 size={13} />
              <span>Successful</span>
            </span>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {metrics.success.toLocaleString()}
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-red-200/80 dark:border-red-900/60 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-red-600 dark:text-red-400 uppercase tracking-wider flex items-center gap-1 mb-1">
              <AlertCircle size={13} />
              <span>Failed / Skipped</span>
            </span>
            <div className="text-2xl font-black text-red-600 dark:text-red-400">
              {metrics.failed.toLocaleString()}
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Success Rate
            </span>
            <div className="text-2xl font-black text-blue-600 dark:text-blue-400">
              {metrics.successRate}%
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. RESULTS TABLE & CONTROLS */}
      {/* ============================================================== */}
      {batchResults.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4 animate-in fade-in duration-200">
          {/* Header & Filter Controls Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            {/* Status Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                All ({metrics.total})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('SUCCESS');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === 'SUCCESS'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                }`}
              >
                Success ({metrics.success})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('FAILED');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === 'FAILED'
                    ? 'bg-red-600 text-white shadow-2xs'
                    : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100'
                }`}
              >
                Failed ({metrics.failed})
              </button>
            </div>

            {/* Right Search & Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter by identifier/msg..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 dark:text-slate-200 font-medium"
                />
              </div>

              {metrics.failed > 0 && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-xs font-bold transition-colors cursor-pointer"
                  title="Load failed items back into input textarea to retry"
                >
                  <RotateCcw size={13} />
                  <span>Retry Failed ({metrics.failed})</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                title="Download CSV report of results"
              >
                <Download size={13} />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setBatchResults([])}
                className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Clear all results"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[750px]">
                <thead>
                  <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-3 w-12 text-center">#</th>
                    <th className="py-3 px-4">Identifier</th>
                    <th className="py-3 px-3 text-center">Type</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4">API Response Message</th>
                    <th className="py-3 px-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                  {filteredResults.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                        No results matching your filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedResults.map((item, idx) => {
                      const rowNum = (currentPage - 1) * pageSize + idx + 1;
                      const isSuccess = item.status === 'SUCCESS';

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-3 px-3 text-center font-semibold text-slate-400">
                            {rowNum}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span>{item.identifier}</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(item.identifier, item.id)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                                title="Copy identifier"
                              >
                                {copiedKey === item.id ? (
                                  <Check size={12} className="text-emerald-600" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {item.type === 'PACK_REF_NO' ? 'PACK REF' : 'AWB'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {isSuccess ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                                <CheckCircle2 size={12} />
                                <span>SUCCESS</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950/70 dark:text-red-300 border border-red-200 dark:border-red-900/60">
                                <AlertCircle size={12} />
                                <span>FAILED</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-md">
                            <span
                              className={`line-clamp-2 ${!isSuccess ? 'text-red-600 dark:text-red-400 font-medium' : ''}`}
                              title={item.message}
                            >
                              {item.message}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-500 text-[11px] whitespace-nowrap">
                            <div>{item.time}</div>
                            {item.statusDate && (
                              <div className="text-[10px] text-slate-400 font-normal">
                                {item.statusDate}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {filteredResults.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-slate-50/50 dark:bg-slate-800 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="text-slate-500 dark:text-slate-400">
                  Showing {(currentPage - 1) * pageSize + 1} to{' '}
                  {Math.min(currentPage * pageSize, filteredResults.length)} of{' '}
                  {filteredResults.length} records
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium"
                  >
                    <option value={10}>10 per page</option>
                    <option value={15}>15 per page</option>
                    <option value={25}>25 per page</option>
                    <option value={50}>50 per page</option>
                  </select>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span className="px-2 font-bold text-slate-700 dark:text-slate-300">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
