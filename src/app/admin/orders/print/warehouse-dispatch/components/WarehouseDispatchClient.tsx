'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ScanLine,
  Printer,
  Package,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Loader2,
  Volume2,
  VolumeX,
  FileText,
  ChevronLeft,
  ChevronRight,
  Filter,
  Truck,
  ExternalLink,
  History,
  Barcode,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WarehouseDispatchQueueItem,
  KioskScanHistoryItem,
  InvoiceDocType,
} from '@/types/invoicePrint';
import { invoicePrintService } from '@/services/invoicePrint.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

// Web Audio API tone generator for packing station sound feedback
const playKioskSound = (type: 'success' | 'error', enabled: boolean) => {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.1); // D6
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.setValueAtTime(180, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch {
    // Ignore audio autoplay restrictions
  }
};

export default function WarehouseDispatchClient() {
  // Scanner Input State
  const [scanInput, setScanInput] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [docType, setDocType] = useState<InvoiceDocType>('invoice'); // default invoice for Warehouse Dispatch
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Live Queue & Metrics State
  const [liveQueueCount, setLiveQueueCount] = useState<number>(0);
  const [queueOrders, setQueueOrders] = useState<WarehouseDispatchQueueItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [dispatchedSessionCount, setDispatchedSessionCount] = useState<number>(0);

  // Scan History & Last Result Banner
  const [lastScanResult, setLastScanResult] = useState<{
    status: 'SUCCESS' | 'ERROR';
    identifier: string;
    message: string;
    blobUrl?: string;
    fileName?: string;
  } | null>(null);
  const [scanHistory, setScanHistory] = useState<KioskScanHistoryItem[]>([]);

  // Search & Filter within Queue Preview Table
  const [queueSearch, setQueueSearch] = useState('');
  const [selectedShipModeFilter, setSelectedShipModeFilter] = useState('ALL');

  // Pagination for Queue Preview Table
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const scanInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus input on mount and keep focused
  useEffect(() => {
    scanInputRef.current?.focus();
  }, []);

  const keepFocus = () => {
    setTimeout(() => {
      scanInputRef.current?.focus();
    }, 100);
  };

  // Fetch Live Queue Count (Endpoint 2.4.1)
  const fetchLiveCount = useCallback(async () => {
    try {
      const count = await invoicePrintService.getWarehouseDispatchPendingCount();
      setLiveQueueCount(count);
    } catch (err) {
      console.warn('Failed to fetch warehouse dispatch live queue count:', err);
    }
  }, []);

  // Fetch Preview Orders in Queue (Endpoint 2.4.2)
  const fetchQueuePreview = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const items = await invoicePrintService.getWarehouseDispatchPreview();
      setQueueOrders(Array.isArray(items) ? items : []);
    } catch (err) {
      console.warn('Failed to fetch warehouse dispatch preview queue:', err);
      toast.error('Failed to load queue preview orders');
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  // Initial load & periodic poll
  useEffect(() => {
    fetchLiveCount();
    fetchQueuePreview();

    // Auto-poll live queue count every 30 seconds
    const interval = setInterval(() => {
      fetchLiveCount();
    }, 30000);
    return () => clearInterval(interval);
  }, [fetchLiveCount, fetchQueuePreview]);

  // Handle Scan & Print Single Kiosk Order (Endpoint 2.4.3)
  const handleProcessScan = async (rawIdentifier?: string) => {
    const targetIdentifier = (rawIdentifier || scanInput).trim();
    if (!targetIdentifier) {
      toast.warning('Please scan or enter an AWB, Pack Ref, or Order Ref barcode');
      keepFocus();
      return;
    }

    setIsScanning(true);
    setLastScanResult(null);

    const toastId = toast.loading(`Scanning & verifying #${targetIdentifier}...`);

    try {
      const { blobUrl, fileName } = await invoicePrintService.printWarehouseDispatchSingle(
        targetIdentifier,
        docType
      );

      // Play success chime
      playKioskSound('success', soundEnabled);

      toast.success(`Dispatch generated for #${targetIdentifier}!`, { id: toastId });

      // Automatically open unified 2-page print stream in new tab for browser printing
      const pdfWindow = window.open(blobUrl, '_blank');
      if (!pdfWindow) {
        // Fallback trigger download
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
      }

      setLastScanResult({
        status: 'SUCCESS',
        identifier: targetIdentifier,
        message: 'Unified 2-page stream printed successfully (Page 1: Packing Slip, Page 2: 4x6 Thermal Shipping Invoice)',
        blobUrl,
        fileName,
      });

      // Update Session & Live Counters
      setDispatchedSessionCount((prev) => prev + 1);
      setLiveQueueCount((prev) => Math.max(0, prev - 1));

      // Append to history
      setScanHistory((prev) => [
        {
          id: `${Date.now()}-${targetIdentifier}`,
          timestamp: new Date().toLocaleTimeString(),
          identifier: targetIdentifier,
          status: 'SUCCESS',
          message: 'Dispatch stream generated & sent to printer',
          docType,
          fileName,
        },
        ...prev.slice(0, 49),
      ]);

      // Remove from queue preview if present
      setQueueOrders((prev) =>
        prev.filter(
          (o) =>
            o.awbNumber !== targetIdentifier &&
            o.packRefNo !== targetIdentifier &&
            o.orderRefNo !== targetIdentifier &&
            o.executionId !== Number(targetIdentifier)
        )
      );

      // Reset scan input
      setScanInput('');
    } catch (err: any) {
      const errorMsg =
        err?.message ||
        'Order is excluded or not eligible for dispatch kiosk. Please check details.';

      playKioskSound('error', soundEnabled);
      toast.error(errorMsg, { id: toastId, duration: 6000 });

      setLastScanResult({
        status: 'ERROR',
        identifier: targetIdentifier,
        message: errorMsg,
      });

      setScanHistory((prev) => [
        {
          id: `${Date.now()}-${targetIdentifier}`,
          timestamp: new Date().toLocaleTimeString(),
          identifier: targetIdentifier,
          status: 'ERROR',
          message: errorMsg,
          docType,
        },
        ...prev.slice(0, 49),
      ]);
    } finally {
      setIsScanning(false);
      keepFocus();
    }
  };

  // Re-open/print a previously generated PDF
  const handleReopenPdf = (blobUrl: string, fileName?: string) => {
    const pdfWindow = window.open(blobUrl, '_blank');
    if (!pdfWindow) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName || 'Dispatch_Document.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  // Available Ship Modes in current Queue
  const availableShipModes = useMemo(() => {
    const set = new Set<string>();
    queueOrders.forEach((o) => {
      if (o.shipMode) set.add(o.shipMode);
    });
    return Array.from(set).sort();
  }, [queueOrders]);

  // Filtered Queue Orders
  const filteredQueueOrders = useMemo(() => {
    return queueOrders.filter((order) => {
      if (selectedShipModeFilter !== 'ALL' && order.shipMode !== selectedShipModeFilter) {
        return false;
      }
      if (queueSearch.trim()) {
        const q = queueSearch.toLowerCase().trim();
        const matchAwb = order.awbNumber?.toLowerCase().includes(q);
        const matchPack = order.packRefNo?.toLowerCase().includes(q);
        const matchOrderRef = order.orderRefNo?.toLowerCase().includes(q);
        const matchClient = order.clientName?.toLowerCase().includes(q);
        const matchProduct = order.productName?.toLowerCase().includes(q);
        if (!matchAwb && !matchPack && !matchOrderRef && !matchClient && !matchProduct) {
          return false;
        }
      }
      return true;
    });
  }, [queueOrders, queueSearch, selectedShipModeFilter]);

  // Pagination for Queue
  const totalPages = Math.max(1, Math.ceil(filteredQueueOrders.length / itemsPerPage));
  const paginatedQueueOrders = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredQueueOrders.slice(start, start + itemsPerPage);
  }, [filteredQueueOrders, currentPage, itemsPerPage]);

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* KIOSK BARCODE SCANNER PACK STATION CARD */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 shrink-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 shrink-0 shadow-2xs">
              <Barcode className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Warehouse Dispatch Pack Station
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  KIOSK ACTIVE
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Scan AWB barcode or Pack Ref to generate unified 2-page print stream (Page 1: Packing Slip, Page 2: 4x6 Thermal Shipping Invoice).
              </p>
            </div>
          </div>

          {/* Quick Settings: Doc Type & Sound Toggle */}
          <div className="flex items-center space-x-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                soundEnabled
                  ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400'
              }`}
              title={soundEnabled ? 'Audio feedback enabled (double chime on success, buzz on error)' : 'Audio muted'}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span className="hidden md:inline">{soundEnabled ? 'Audio Chime ON' : 'Audio OFF'}</span>
            </button>

            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                Doc Type:
              </span>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as InvoiceDocType)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="invoice">Invoice</option>
                <option value="challan">Challan</option>
              </select>
            </div>
          </div>
        </div>

        {/* Big Barcode Scan Box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleProcessScan();
          }}
          className="space-y-2"
        >
          <div className="relative flex items-center">
            <ScanLine className="absolute left-4 top-1/2 -translate-y-1/2 h-6 w-6 text-indigo-500 animate-pulse pointer-events-none" />
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              disabled={isScanning}
              placeholder="Scan or enter barcode (AWB, Pack Ref, Order Ref, Execution Ref) & press Enter..."
              className="w-full pl-14 sm:pl-16 pr-36 py-3.5 text-sm sm:text-base font-mono font-bold tracking-wider rounded-2xl border-2 border-indigo-200 dark:border-indigo-900/60 bg-slate-50/60 dark:bg-slate-800/40 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-inner"
            />
            <div className="absolute right-2 flex items-center space-x-1.5">
              {scanInput && (
                <button
                  type="button"
                  onClick={() => {
                    setScanInput('');
                    keepFocus();
                  }}
                  className="px-2 py-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={!scanInput.trim() || isScanning}
                className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isScanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4" />
                )}
                <span>Scan & Print</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1 pt-0.5">
            <span className="flex items-center gap-1.5">
              <Sparkles size={13} className="text-indigo-500" />
              <span>
                Hardware barcode scanner supported: scans automatically submit with Enter key.
              </span>
            </span>
            <span className="text-[11px] font-mono">
              Excluded product check (e.g. powerbank) enforced automatically.
            </span>
          </div>
        </form>

        {/* Last Scan Result Feedback Banner */}
        {lastScanResult && (
          <div
            className={`p-4 rounded-2xl border transition-all animate-fadeIn ${
              lastScanResult.status === 'SUCCESS'
                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {lastScanResult.status === 'SUCCESS' ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">
                      {lastScanResult.status === 'SUCCESS'
                        ? 'Dispatch Order Verified & Printed'
                        : 'Dispatch Scan Rejected'}
                    </span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-900/60 font-bold border border-current/10">
                      #{lastScanResult.identifier}
                    </span>
                  </div>
                  <p className="text-xs mt-0.5 leading-relaxed opacity-90">
                    {lastScanResult.message}
                  </p>
                </div>
              </div>

              {lastScanResult.status === 'SUCCESS' && lastScanResult.blobUrl && (
                <button
                  type="button"
                  onClick={() =>
                    handleReopenPdf(lastScanResult.blobUrl!, lastScanResult.fileName)
                  }
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 rounded-xl border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100/50 transition-colors shadow-2xs shrink-0 cursor-pointer"
                >
                  <ExternalLink size={13} />
                  <span>Re-open PDF Stream</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* INLINE SUMMARY STATISTICS CONTROL BAR (MATCHING /admin/orders/print/print-invoice) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {/* Heading */}
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Dispatch Kiosk Summary
              </h3>
            </div>

            {/* Stats 1: Live Queue Count (Endpoint 2.4.1) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Live Queue:</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {liveQueueCount} in Queue
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stats 2: Preview Orders (Endpoint 2.4.2) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Orders Previewed:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {queueOrders.length}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stats 3: Dispatched This Session */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Session Dispatched:</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {dispatchedSessionCount} orders
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stats 4: Doc Format */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
              <span className="font-bold uppercase text-amber-600 dark:text-amber-400">
                {docType}
              </span>
            </div>
          </div>

          {/* Refresh Action Buttons */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => {
                fetchLiveCount();
                fetchQueuePreview();
              }}
              disabled={loadingQueue}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingQueue ? 'animate-spin text-blue-600' : ''}`} />
              <span>Refresh Queue</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* QUEUE PREVIEW TABLE SECTION (ENDPOINT 2.4.2) */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Orders in Kiosk Queue Preview (Up to 200)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pack station ready orders. Operators can scan barcodes or click dispatch directly.
              </p>
            </div>
          </div>

          {/* Queue Filter Controls */}
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {/* Search Box */}
            <div className="relative flex-1 sm:w-64 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={queueSearch}
                onChange={(e) => {
                  setQueueSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search AWB, pack ref, client..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Ship Mode Filter */}
            {availableShipModes.length > 0 && (
              <select
                value={selectedShipModeFilter}
                onChange={(e) => {
                  setSelectedShipModeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-2.5 py-1.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="ALL">All Modes</option>
                {availableShipModes.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {loadingQueue ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-3" />
            <p className="text-sm font-semibold">Loading orders in dispatch queue...</p>
            <p className="text-xs text-slate-400 mt-1">Retrieving eligible kiosk orders from gateway</p>
          </div>
        ) : queueOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 mb-3">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Warehouse Dispatch Queue Empty
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              All queue orders have been dispatched or no new orders are pending for pack stations.
            </p>
            <button
              type="button"
              onClick={() => {
                fetchLiveCount();
                fetchQueuePreview();
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Check Again</span>
            </button>
          </div>
        ) : filteredQueueOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              No orders match your filter criteria
            </p>
            <button
              type="button"
              onClick={() => {
                setQueueSearch('');
                setSelectedShipModeFilter('ALL');
              }}
              className="mt-2 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Clear search filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                  <th className="py-3 px-3 w-14 text-center">#</th>
                  <th className="py-3 px-3 font-semibold uppercase">AWB Number</th>
                  <th className="py-3 px-3 font-semibold uppercase">Pack / Order Ref</th>
                  <th className="py-3 px-3 font-semibold uppercase">Client Name</th>
                  <th className="py-3 px-3 font-semibold uppercase">Product Details</th>
                  <th className="py-3 px-3 w-32 text-center font-semibold uppercase">Ship Mode</th>
                  <th className="py-3 px-3 text-right font-semibold uppercase min-w-[140px]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {paginatedQueueOrders.map((order, idx) => {
                  const sNo = (currentPage - 1) * itemsPerPage + idx + 1;
                  const scanId = order.awbNumber || order.packRefNo || order.orderRefNo || String(order.executionId);

                  return (
                    <tr
                      key={`${order.executionId}-${idx}`}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                        {sNo}
                      </td>

                      {/* AWB Number */}
                      <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <span>{order.awbNumber || '-'}</span>
                          {order.courierCode && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                              {order.courierCode}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Pack / Order Ref */}
                      <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {order.packRefNo || '-'}
                        </div>
                        <div className="text-[11px] text-slate-400">{order.orderRefNo || ''}</div>
                      </td>

                      {/* Client Name */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {order.clientName || 'General Client'}
                        </div>
                        {order.clientId && (
                          <div className="text-[11px] font-mono text-slate-400">
                            Client ID: {order.clientId}
                          </div>
                        )}
                      </td>

                      {/* Product Details */}
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                        <div className="font-medium text-slate-900 dark:text-white line-clamp-1">
                          {order.productName || 'Packing Goods'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Qty: <span className="font-bold">{order.quantity || 1}</span>
                          {order.productCode && ` • SKU: ${order.productCode}`}
                        </div>
                      </td>

                      {/* Ship Mode */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <Truck size={12} className="mr-1 inline" />
                          {order.shipMode || 'SURFACE'}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleProcessScan(scanId)}
                          disabled={isScanning}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow-2xs transition-all disabled:opacity-40 cursor-pointer"
                          title="Print merged 2-page dispatch document"
                        >
                          <Printer size={13} />
                          <span>Dispatch</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {filteredQueueOrders.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center space-x-2">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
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
              <span>orders per page</span>
            </div>

            <div>
              Showing {filteredQueueOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredQueueOrders.length)} of{' '}
              {filteredQueueOrders.length} Queue Orders
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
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
                type="button"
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

      {/* =================================================================== */}
      {/* RECENT SESSION SCAN HISTORY */}
      {/* =================================================================== */}
      {scanHistory.length > 0 && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Session Dispatch Activity Log ({scanHistory.length})
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setScanHistory([])}
              className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
            >
              Clear Log
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold uppercase border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 px-3 w-24">Time</th>
                  <th className="py-2 px-3">Scanned Identifier</th>
                  <th className="py-2 px-3 w-28 text-center">Result</th>
                  <th className="py-2 px-3">Details / Response</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-[11px]">
                {scanHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-2 px-3 text-slate-400">{item.timestamp}</td>
                    <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">
                      #{item.identifier}
                    </td>
                    <td className="py-2 px-3 text-center font-sans">
                      {item.status === 'SUCCESS' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          SUCCESS
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          REJECTED
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 font-sans text-slate-600 dark:text-slate-300">
                      {item.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
