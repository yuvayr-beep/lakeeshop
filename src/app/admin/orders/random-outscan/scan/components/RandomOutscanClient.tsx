'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileBarChart2,
  Loader2,
  Package,
  ScanBarcode,
  Search,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import { randomOutscanService } from '@/services/randomOutscan.service';
import { playErrorBeep, playSuccessBeep } from '@/services/outscan.service';
import { RandomOutscanItem } from '@/types/randomOutscan';

const SESSION_STORAGE_KEY = 'lakee_random_outscan_session_v1';

interface LocalScanEntry extends RandomOutscanItem {
  localKey: string;
  apiMessage?: string;
}

const formatTimestamp = (value?: string | null): string => {
  if (!value) return '-';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

export default function RandomOutscanClient() {
  const [packRefInput, setPackRefInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoScanAt10, setAutoScanAt10] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [records, setRecords] = useState<LocalScanEntry[]>([]);
  const [lastResult, setLastResult] = useState<{
    isSuccess: boolean;
    packRefNo: string;
    scanStatus: string;
    message: string;
    courierName?: string | null;
    productName?: string | null;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setRecords(parsed);
      }
    } catch {
      // Ignore corrupt sessionStorage
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, []);

  const persistRecords = (next: LocalScanEntry[]) => {
    setRecords(next);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const focusScanner = () => {
    setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
  };

  const performScan = async (rawRef: string) => {
    const cleanRef = rawRef.trim();
    if (!cleanRef) {
      toast.error('Please scan or enter a Pack Ref No.');
      focusScanner();
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      const response = await randomOutscanService.scanPackRef(cleanRef);
      const data = response?.data;
      const scanStatus = (data?.scanStatus || (response?.success ? 'SCANNED' : 'FAILED')).toUpperCase();
      const isScannedOk = Boolean(response?.success) && scanStatus === 'SCANNED';
      const displayMsg = data?.remarks || response?.message || scanStatus;

      if (isScannedOk) {
        if (soundEnabled) playSuccessBeep();
        toast.success(`[${cleanRef}] ${displayMsg}`);
      } else {
        if (soundEnabled) playErrorBeep();
        toast.warning(`[${cleanRef}] ${displayMsg}`);
      }

      setLastResult({
        isSuccess: isScannedOk,
        packRefNo: data?.packRefNo || cleanRef,
        scanStatus,
        message: displayMsg,
        courierName: data?.courierName,
        productName: data?.productName,
      });

      const entry: LocalScanEntry = {
        ...(data || {
          id: Date.now(),
          packRefNo: cleanRef,
          scanStatus,
          remarks: displayMsg,
          scannedAt: new Date().toISOString(),
        }),
        localKey: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        apiMessage: response?.message,
      };

      persistRecords([entry, ...records]);
      setPackRefInput('');
    } catch (err: any) {
      if (soundEnabled) playErrorBeep();
      const errMsg =
        err?.response?.data?.message || err?.message || 'Failed to submit random outscan';
      toast.error(`[${cleanRef}] ${errMsg}`);
      setLastResult({
        isSuccess: false,
        packRefNo: cleanRef,
        scanStatus: 'ERROR',
        message: errMsg,
      });
    } finally {
      setSubmitting(false);
      focusScanner();
    }
  };

  const handleInputChange = (val: string) => {
    setPackRefInput(val);
    if (autoScanAt10 && val.trim().length === 10 && !submitting) {
      performScan(val);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performScan(packRefInput);
  };

  const stats = useMemo(() => {
    const total = records.length;
    const scanned = records.filter((r) => (r.scanStatus || '').toUpperCase() === 'SCANNED').length;
    const failed = total - scanned;
    const totalQty = records.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    return { total, scanned, failed, totalQty };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) =>
      [
        r.packRefNo,
        r.courierName,
        r.shipMode,
        r.awbNumber,
        r.productCode,
        r.productName,
        r.clientName,
        r.scanStatus,
        r.remarks,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [records, searchQuery]);

  const handleExportSessionExcel = () => {
    if (filteredRecords.length === 0) {
      toast.error('No scanned rows to export.');
      return;
    }
    const rows = filteredRecords.map((r, idx) => ({
      'S.No': filteredRecords.length - idx,
      'Pack Ref No': r.packRefNo || '-',
      'Scan Status': r.scanStatus || '-',
      Remarks: r.remarks || '-',
      'Courier Name': r.courierName || '-',
      'Ship Mode': r.shipMode || '-',
      'AWB Number': r.awbNumber || '-',
      Client: r.clientName || '-',
      'Product Code': r.productCode || '-',
      'Product Name': r.productName || '-',
      Quantity: r.quantity ?? '-',
      'Execution Status': r.executionStatusName || '-',
      'Scanned By': r.scannedByName || '-',
      'Scanned At': formatTimestamp(r.scannedAt),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Random Outscan');
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Random_Outscan_Session_${today}.xlsx`);
    toast.success(`Exported ${rows.length} scanned rows`);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* Unified Summary & Scanner Control Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3.5 shrink-0">
        {/* Inline Summary Counts Row */}
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <ScanBarcode size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Random Scanned Summary
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Scanned Count:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{stats.total}</span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Success:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{stats.scanned}</span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <AlertCircle size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Not Found / Issues:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">{stats.failed}</span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Truck size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Qty:</span>
              <span className="font-bold text-violet-600 dark:text-violet-400">{stats.totalQty} units</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/orders/random-outscan/report"
              prefetch={false}
              className="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <FileBarChart2 size={14} className="text-blue-600 dark:text-blue-400" />
              Open Report
            </Link>
          </div>
        </div>

        {/* Scanner Form & Action Controls */}
        <form onSubmit={handleSubmit} className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <ScanBarcode size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-600 dark:text-blue-400" />
            <input
              ref={inputRef}
              type="text"
              value={packRefInput}
              onChange={(e) => handleInputChange(e.target.value)}
              disabled={submitting}
              placeholder="Scan or enter Pack Ref No (e.g. 2612143964)..."
              className="w-full h-11 pl-10 pr-10 text-sm font-mono font-bold rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 disabled:opacity-60"
            />
            {packRefInput && !submitting && (
              <button
                type="button"
                onClick={() => {
                  setPackRefInput('');
                  focusScanner();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="flex items-center gap-2 px-3 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoScanAt10}
                onChange={(e) => setAutoScanAt10(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Auto-scan (10 chars)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <ScanBarcode size={15} />}
              {submitting ? 'Scanning...' : 'Scan Pack Ref'}
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`h-11 w-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                soundEnabled
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400'
              }`}
              title={soundEnabled ? 'Sound Beep Enabled' : 'Sound Muted'}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            <button
              type="button"
              onClick={handleExportSessionExcel}
              disabled={filteredRecords.length === 0}
              className="h-11 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Download Session Scans Excel"
            >
              <Download size={14} />
              Excel
            </button>

            <button
              type="button"
              onClick={() => {
                persistRecords([]);
                setLastResult(null);
                toast.info('Cleared session scan list');
                focusScanner();
              }}
              disabled={records.length === 0}
              className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 disabled:opacity-40 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Clear Session Scan List"
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </form>

        {/* Last Scan Feedback Banner */}
        {lastResult && (
          <div
            className={`px-3.5 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              lastResult.isSuccess
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {lastResult.isSuccess ? (
                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <span className="font-mono font-bold">{lastResult.packRefNo}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/80 dark:bg-slate-900/60 border border-current/20">
                {lastResult.scanStatus}
              </span>
              <span className="font-medium truncate">{lastResult.message}</span>
            </div>
            {(lastResult.courierName || lastResult.productName) && (
              <div className="text-[11px] font-medium opacity-85 truncate max-w-xl">
                {lastResult.courierName ? `${lastResult.courierName} • ` : ''}
                {lastResult.productName || ''}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scanned Table Card */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
            Scanned Shipments ({filteredRecords.length})
          </span>
          <div className="relative w-64">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter scanned rows..."
              className="w-full h-8 pl-8 pr-3 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 text-slate-400 px-4">
            <ScanBarcode size={40} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              No shipments scanned yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Scan or enter a Pack Ref No above to begin random outscan verification.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto scrollbar-thin">
            <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 text-center w-14">S.No</th>
                  <th className="py-2.5 px-3">Pack Ref No</th>
                  <th className="py-2.5 px-3">Courier Name</th>
                  <th className="py-2.5 px-3">Ship Mode</th>
                  <th className="py-2.5 px-3">AWB No</th>
                  <th className="py-2.5 px-3">Item Name</th>
                  <th className="py-2.5 px-3">Item Code</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3">Client</th>
                  <th className="py-2.5 px-3">Status / Remarks</th>
                  <th className="py-2.5 px-3">Scanned At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredRecords.map((row, idx) => {
                  const isOk = (row.scanStatus || '').toUpperCase() === 'SCANNED';
                  return (
                    <tr
                      key={row.localKey}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                        {filteredRecords.length - idx}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                        {row.packRefNo}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-100">
                        {row.courierName || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        {row.shipMode ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                            {row.shipMode}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                        {row.awbNumber || '-'}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs truncate text-slate-700 dark:text-slate-200" title={row.productName || ''}>
                        {row.productName || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                        {row.productCode || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-100">
                        {row.quantity ?? '-'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">
                        {row.clientName || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isOk
                                ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {row.scanStatus || 'SCANNED'}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.remarks || ''}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">
                        {formatTimestamp(row.scannedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
