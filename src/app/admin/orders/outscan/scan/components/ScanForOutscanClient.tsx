'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  ScanBarcode,
  Package,
  Truck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Download,
  Copy,
  Check,
  Search,
  Volume2,
  VolumeX,
  UploadCloud,
  FileSpreadsheet,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  OutscanBarcodeType,
  OutscanScanRecord,
  OutscanStatusUpdateRequest,
} from '@/types/outscan';
import {
  outscanService,
  playSuccessBeep,
  playErrorBeep,
  isTransitionFailedMessage,
  sanitizeScanRecords,
} from '@/services/outscan.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

const formatLocalTime = (date: Date = new Date()): string => {
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const seconds = date.getSeconds().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const formattedHours = (hours % 12 || 12).toString().padStart(2, '0');
  return `${formattedHours}:${minutes}:${seconds} ${ampm}`;
};

export default function ScanForOutscanClient() {
  const [isMounted, setIsMounted] = useState<boolean>(false);

  // Type selection: default is PACK_REF_NO
  const [identifierType, setIdentifierType] = useState<OutscanBarcodeType>('PACK_REF_NO');
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Scan History
  const [scanHistory, setScanHistory] = useState<OutscanScanRecord[]>([]);
  const [lastScanResult, setLastScanResult] = useState<{
    status: 'SUCCESS' | 'FAILED';
    identifier: string;
    message: string;
  } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  // Load history on mount and sanitize existing records
  useEffect(() => {
    setIsMounted(true);
    const stored = outscanService.loadHistory();
    const sanitized = sanitizeScanRecords(stored);
    setScanHistory(sanitized);
    outscanService.saveHistory(sanitized);

    // Initial focus on the scan input
    setTimeout(() => {
      inputRef.current?.focus();
    }, 150);
  }, []);

  // Sync history to localStorage & cookies whenever it changes
  const updateScanHistory = (records: OutscanScanRecord[]) => {
    setScanHistory(records);
    outscanService.saveHistory(records);
  };

  // Keep focus on input after submit or type change
  const focusInput = () => {
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 50);
  };

  // Handle Form Submit / Barcode Scanner Enter
  const handleScanSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const cleanIdentifier = identifierInput.trim();
    if (!cleanIdentifier) {
      toast.error('Please scan or enter a barcode identifier.');
      focusInput();
      return;
    }

    setSubmitting(true);
    const now = new Date();
    const statusDateStr = now.toISOString().slice(0, 19);

    const payload: OutscanStatusUpdateRequest = {
      type: identifierType,
      statusId: 7, // OUTSCAN_DONE
      items: [
        {
          identifier: cleanIdentifier,
          statusDate: statusDateStr,
          remarks: 'Out Scan Completed',
          stockStatus: 'OUTSCAN_DONE',
        },
      ],
      typeAsString: identifierType,
    };

    console.log('%c===================================================', 'color: #3b82f6; font-weight: bold;');
    console.log('%c📦 [/admin/orders/outscan/scan] Submitting Outscan Transition', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('Payload:', payload);
    console.log('%c===================================================', 'color: #3b82f6; font-weight: bold;');

    try {
      const response = await outscanService.updateOutscanStatus(payload);

      // Determine true success: response.success must be explicitly true AND message must NOT indicate failure
      const responseMsg = response?.message || '';
      const isFailedMsg = isTransitionFailedMessage(responseMsg);
      const isSuccess =
        response &&
        (response.success === true || (response as any).success === 'true') &&
        !isFailedMsg;

      if (isSuccess) {
        if (soundEnabled) playSuccessBeep();

        const successMessage = responseMsg || 'Shipment outscanned successfully (Status 7).';
        toast.success(`[${cleanIdentifier}] Outscan Successful!`);

        setLastScanResult({
          status: 'SUCCESS',
          identifier: cleanIdentifier,
          message: successMessage,
        });

        const newRecord: OutscanScanRecord = {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          identifier: cleanIdentifier,
          type: identifierType,
          statusId: 7,
          stockStatus: 'OUTSCAN_DONE',
          remarks: 'Out Scan Completed',
          status: 'SUCCESS',
          message: successMessage,
          statusDate: statusDateStr,
          scannedAt: formatLocalTime(now),
          timestamp: Date.now(),
        };

        const updated = [newRecord, ...scanHistory];
        updateScanHistory(updated);
        setIdentifierInput('');
      } else {
        if (soundEnabled) playErrorBeep();

        const errorMsg =
          responseMsg ||
          'Outscan transition failed. Shipments may not exist or are already in or beyond target status.';
        toast.error(`[${cleanIdentifier}] Failed: ${errorMsg}`);

        setLastScanResult({
          status: 'FAILED',
          identifier: cleanIdentifier,
          message: errorMsg,
        });

        const newRecord: OutscanScanRecord = {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          identifier: cleanIdentifier,
          type: identifierType,
          statusId: 7,
          stockStatus: 'OUTSCAN_DONE',
          remarks: 'Out Scan Completed',
          status: 'FAILED',
          message: errorMsg,
          statusDate: statusDateStr,
          scannedAt: formatLocalTime(now),
          timestamp: Date.now(),
        };

        const updated = [newRecord, ...scanHistory];
        updateScanHistory(updated);
      }
    } catch (err: any) {
      if (soundEnabled) playErrorBeep();

      const errMsg = err.response?.data?.message || err.message || 'Network error updating outscan status.';
      toast.error(`[${cleanIdentifier}] Error: ${errMsg}`);

      setLastScanResult({
        status: 'FAILED',
        identifier: cleanIdentifier,
        message: errMsg,
      });

      const newRecord: OutscanScanRecord = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        identifier: cleanIdentifier,
        type: identifierType,
        statusId: 7,
        stockStatus: 'OUTSCAN_DONE',
        remarks: 'Out Scan Completed',
        status: 'FAILED',
        message: errMsg,
        statusDate: statusDateStr,
        scannedAt: formatLocalTime(now),
        timestamp: Date.now(),
      };

      const updated = [newRecord, ...scanHistory];
      updateScanHistory(updated);
    } finally {
      setSubmitting(false);
      focusInput();
    }
  };

  // Clear all scan history
  const handleClearHistory = () => {
    if (scanHistory.length === 0) return;
    if (window.confirm('Are you sure you want to clear all scanned history from this session?')) {
      outscanService.clearHistory();
      setScanHistory([]);
      setLastScanResult(null);
      toast.info('Scan history cleared.');
      focusInput();
    }
  };

  // Delete single record
  const handleDeleteRecord = (id: string) => {
    const updated = scanHistory.filter((item) => item.id !== id);
    updateScanHistory(updated);
    toast.info('Record removed from local list.');
  };

  // Re-scan a failed item
  const handleRescan = (item: OutscanScanRecord) => {
    setIdentifierType(item.type);
    setIdentifierInput(item.identifier);
    focusInput();
  };

  // Copy identifier
  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(val);
    toast.success(`Copied: ${val}`);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === val ? null : prev));
    }, 1500);
  };

  // Export history to CSV
  const handleExportCSV = () => {
    if (scanHistory.length === 0) {
      toast.error('No scan history to export.');
      return;
    }

    const headers = ['#', 'Identifier', 'Type', 'Target Status', 'Result Status', 'Response Message', 'Stock Status', 'Status Date', 'Scanned Time'];
    const rows = scanHistory.map((item, idx) => [
      idx + 1,
      `"${item.identifier}"`,
      item.type,
      '7 (OUTSCAN_DONE)',
      isItemSuccess(item) ? 'SUCCESS' : 'FAILED',
      `"${item.message.replace(/"/g, '""')}"`,
      item.stockStatus,
      item.statusDate,
      item.scannedAt,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Scan_For_Outscan_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Exported scan history to CSV.');
  };

  // Helper to determine true item success status
  const isItemSuccess = (item: OutscanScanRecord): boolean => {
    if (item.status !== 'SUCCESS') return false;
    if (isTransitionFailedMessage(item.message)) return false;
    return true;
  };

  // Filtered & Paginated records
  const filteredRecords = useMemo(() => {
    return scanHistory.filter((item) => {
      const isSuccess = isItemSuccess(item);
      if (statusFilter === 'SUCCESS' && !isSuccess) return false;
      if (statusFilter === 'FAILED' && isSuccess) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          item.identifier.toLowerCase().includes(q) ||
          item.message.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scanHistory, statusFilter, searchQuery]);

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  // Metric stats
  const totalScans = scanHistory.length;
  const successCount = scanHistory.filter((s) => isItemSuccess(s)).length;
  const failedCount = scanHistory.filter((s) => !isItemSuccess(s)).length;

  if (!isMounted) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <span className="text-xs font-semibold">Initializing Scan for Outscan...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fadeIn w-full pb-20">
      {/* =================================================================== */}
      {/* SCANNER CONTROL BAR (WITH INLINE SUMMARY STATISTICS LIKE PRINT-INVOICE) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Heading + Inline Summary Statistics + Audio / Upload Actions */}
          <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <ScanBarcode size={16} className="text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Outscan Counts
                </h3>
              </div>

              {/* Stats 1: Total Scanned Today */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Package size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Scanned Today:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {totalScans}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    (Session)
                  </span>
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stats 2: Successful Outscans */}
              <div className="flex items-center gap-1.5 shrink-0">
                <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Successful Outscans:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {successCount}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    (Status 7 Done)
                  </span>
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

              {/* Stats 3: Failed / Errors */}
              <div className="flex items-center gap-1.5 shrink-0">
                <AlertCircle size={14} className="text-rose-600 dark:text-rose-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Failed / Errors:</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {failedCount}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    (Need Review)
                  </span>
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

              {/* Stats 4: Active Identifier Mode */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Truck size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Active Identifier Mode:</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {identifierType === 'PACK_REF_NO' ? 'Pack Ref Number' : 'AWB Number'}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    (Synced via Local Cookies)
                  </span>
                </span>
              </div>
            </div>

            {/* Right Tools: Sound Toggle + Outscan Upload Shortcut */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className={`p-1.5 px-2.5 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  soundEnabled
                    ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/60 dark:border-blue-900 dark:text-blue-300'
                    : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                }`}
                title={soundEnabled ? 'Beep sound is ON (click to mute)' : 'Beep sound is MUTED (click to enable)'}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>{soundEnabled ? 'Audio ON' : 'Muted'}</span>
              </button>

              <Link
                href="/admin/orders/outscan/upload"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <UploadCloud size={14} />
                <span>Outscan Upload</span>
              </Link>

              <Link
                href="/admin/orders/outscan/manifest"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet size={14} />
                <span>Courier Manifest</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Identifier Type Selection Radios & Barcode Input */}
        <div className="space-y-3 pt-1">
          {/* Radio Selection Row */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Barcode Mode:
            </span>
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-800/60 gap-1">
              <label
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  identifierType === 'PACK_REF_NO'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <input
                  type="radio"
                  name="barcodeType"
                  value="PACK_REF_NO"
                  checked={identifierType === 'PACK_REF_NO'}
                  onChange={() => {
                    setIdentifierType('PACK_REF_NO');
                    focusInput();
                  }}
                  className="sr-only"
                />
                <Package size={13} />
                <span>Pack Ref No (Default)</span>
              </label>

              <label
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  identifierType === 'AWB'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <input
                  type="radio"
                  name="barcodeType"
                  value="AWB"
                  checked={identifierType === 'AWB'}
                  onChange={() => {
                    setIdentifierType('AWB');
                    focusInput();
                  }}
                  className="sr-only"
                />
                <Truck size={13} />
                <span>Airwaybill (AWB)</span>
              </label>
            </div>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              Target Status ID: <strong className="text-slate-600 dark:text-slate-300">7 (OUTSCAN_DONE)</strong>
            </span>
          </div>

          {/* Barcode Input Form */}
          <form onSubmit={handleScanSubmit} className="flex flex-col sm:flex-row items-stretch gap-2.5">
            <div className="relative flex-1">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <ScanBarcode size={18} />
              </div>
              <input
                ref={inputRef}
                type="text"
                value={identifierInput}
                onChange={(e) => setIdentifierInput(e.target.value)}
                placeholder={
                  identifierType === 'PACK_REF_NO'
                    ? 'Scan or enter Pack Reference Number (e.g. 2610005312)...'
                    : 'Scan or enter Airwaybill Number (AWB)...'
                }
                autoFocus
                disabled={submitting}
                className="w-full pl-10 pr-9 py-2.5 text-xs font-mono font-bold rounded-xl border border-blue-500/50 focus:border-blue-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs transition-all"
              />
              {identifierInput && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifierInput('');
                    focusInput();
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !identifierInput.trim()}
              className="h-10 px-5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Truck size={15} />}
              <span>{submitting ? 'Outscanning...' : 'Scan / Outscan'}</span>
            </button>
          </form>

          {/* Feedback Banner */}
          {lastScanResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 animate-in fade-in duration-150 ${
                lastScanResult.status === 'SUCCESS'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {lastScanResult.status === 'SUCCESS' ? (
                  <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle size={16} className="text-red-600 dark:text-red-400 shrink-0" />
                )}
                <div>
                  <span className="font-bold">
                    {lastScanResult.status === 'SUCCESS' ? 'Outscan Successful' : 'Outscan Failed'}:{' '}
                    <span className="font-mono">{lastScanResult.identifier}</span>
                  </span>
                  <span className="opacity-90 ml-2">({lastScanResult.message})</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLastScanResult(null)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 opacity-60 hover:opacity-100"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* RESULTS DATA TABLE (MATCHING /admin/orders/print/print-invoice) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 w-full">
        {/* Table Action / Search Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            {/* Search Box */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search scanned identifier..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Status ({scanHistory.length})</option>
              <option value="SUCCESS">Success Only ({successCount})</option>
              <option value="FAILED">Failed Only ({failedCount})</option>
            </select>
          </div>

          {/* Action Buttons: Export CSV & Clear History */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={scanHistory.length === 0}
              className="inline-flex items-center space-x-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-xl shadow-2xs transition-all cursor-pointer"
              title="Export scanned history to CSV"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleClearHistory}
              disabled={scanHistory.length === 0}
              className="inline-flex items-center space-x-1.5 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900 disabled:opacity-40 rounded-xl transition-colors cursor-pointer"
              title="Clear all session scan history"
            >
              <Trash2 size={14} />
              <span>Clear History</span>
            </button>
          </div>
        </div>

        {/* Results Table */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="p-3 pl-4 w-12 text-center">#</th>
                  <th className="p-3">Scanned Identifier</th>
                  <th className="p-3 text-center">Type</th>
                  <th className="p-3 text-center">Target Status</th>
                  <th className="p-3">Result Status</th>
                  <th className="p-3">Response Message</th>
                  <th className="p-3 text-center">Scan Time</th>
                  <th className="p-3 pr-4 text-center w-24">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedRecords.length > 0 ? (
                  paginatedRecords.map((item, idx) => {
                    const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                    const isCopied = copiedKey === item.identifier;

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                          idx === 0 && currentPage === 1 ? 'bg-blue-50/30 dark:bg-blue-950/20' : ''
                        }`}
                      >
                        <td className="p-3 pl-4 text-center font-bold text-slate-400">
                          {globalIdx}
                        </td>
                        <td className="p-3 font-mono font-bold text-slate-800 dark:text-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span>{item.identifier}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.identifier)}
                              className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              title="Copy identifier"
                            >
                              {isCopied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono ${
                              item.type === 'PACK_REF_NO'
                                ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900'
                                : 'bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-900'
                            }`}
                          >
                            {item.type}
                          </span>
                        </td>
                        <td className="p-3 text-center font-mono">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            7 (OUTSCAN_DONE)
                          </span>
                        </td>
                        <td className="p-3">
                          {isItemSuccess(item) ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                              <CheckCircle2 size={12} />
                              <span>SUCCESS</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
                              <AlertCircle size={12} />
                              <span>FAILED</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-600 dark:text-slate-300 text-xs max-w-xs truncate" title={item.message}>
                          {item.message}
                        </td>
                        <td className="p-3 text-center text-slate-400 font-mono text-[11px] whitespace-nowrap">
                          {item.scannedAt}
                        </td>
                        <td className="p-3 pr-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {!isItemSuccess(item) && (
                              <button
                                type="button"
                                onClick={() => handleRescan(item)}
                                className="p-1 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors cursor-pointer"
                                title="Load into input to retry"
                              >
                                <RefreshCw size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
                              title="Delete from list"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="py-14 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <ScanBarcode size={32} className="text-slate-300 dark:text-slate-700" />
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                          {scanHistory.length === 0 ? 'No Barcodes Scanned Yet' : 'No Scans Match Filter'}
                        </p>
                        <p className="text-[11px] max-w-sm">
                          {scanHistory.length === 0
                            ? 'Select your barcode identifier mode above and scan package barcodes with your physical scanner.'
                            : `Try adjusting your search query "${searchQuery}" or status filter.`}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination Footer (Matching /admin/orders/print/print-invoice) */}
        {filteredRecords.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center space-x-2">
              <span>Show</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
              >
                {PER_PAGE_OPTIONS.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
              <span>entries per page</span>
            </div>

            <div>
              Showing {filteredRecords.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, filteredRecords.length)} of {filteredRecords.length}{' '}
              Scanned Records
            </div>

            <div className="flex items-center space-x-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 py-1 font-bold">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
