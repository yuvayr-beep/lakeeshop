'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Printer,
  Search,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FileText,
  Layers,
  FileCheck,
  FileSpreadsheet,
  Volume2,
  VolumeX,
  ExternalLink,
  History,
  RotateCcw,
  Sparkles,
  Barcode,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoicePrintLayoutFormat,
  InvoiceDocType,
  SingleOrderPrintHistoryItem,
} from '@/types/invoicePrint';
import { invoicePrintService } from '@/services/invoicePrint.service';

// Web Audio API tone generator for packing station sound feedback
const playTone = (type: 'success' | 'error', enabled: boolean) => {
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

interface FormatCardOption {
  format: InvoicePrintLayoutFormat;
  title: string;
  badge: string;
  description: string;
  icon: React.ElementType;
  primaryColor: string;
}

const FORMAT_OPTIONS: FormatCardOption[] = [
  {
    format: 'thermal-4x6',
    title: '4x6 Thermal Label',
    badge: 'Standard / Recommended',
    description: 'Compact 4" x 6" thermal label with client packing details and courier barcode.',
    icon: Printer,
    primaryColor: 'indigo',
  },
  {
    format: '1x1',
    title: '1x1 Thermal Label',
    badge: 'Single Sticker',
    description: 'Ultra-compact single 1x1 thermal sticker format for micro-labels or pouch attachment.',
    icon: FileText,
    primaryColor: 'blue',
  },
  {
    format: '1x4',
    title: '1x4 A4 Sheet',
    badge: 'A4 4-Per-Sheet',
    description: 'Standard A4 4-up sheet layout suitable for office laser & inkjet printers.',
    icon: Layers,
    primaryColor: 'emerald',
  },
  {
    format: 'multi',
    title: 'Multi-Item PDF',
    badge: 'Itemized Breakdown',
    description: 'Expanded format with full SKU itemization, batch details, and invoice breakdowns.',
    icon: FileCheck,
    primaryColor: 'purple',
  },
];

export default function SingleOrderPrintClient() {
  const [identifier, setIdentifier] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<InvoicePrintLayoutFormat>('thermal-4x6');
  const [docType, setDocType] = useState<InvoiceDocType>('invoice');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Loading & State
  const [printingFormat, setPrintingFormat] = useState<InvoicePrintLayoutFormat | null>(null);
  const [sessionPrintedCount, setSessionPrintedCount] = useState<number>(0);

  // Last Result Banner
  const [lastResult, setLastResult] = useState<{
    status: 'SUCCESS' | 'ERROR';
    identifier: string;
    format: InvoicePrintLayoutFormat;
    docType: InvoiceDocType;
    message: string;
    blobUrl?: string;
    fileName?: string;
  } | null>(null);

  // Session History
  const [history, setHistory] = useState<SingleOrderPrintHistoryItem[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const keepFocus = () => {
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  };

  // Main Print Trigger
  const handlePrint = async (overrideFormat?: InvoicePrintLayoutFormat) => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      toast.warning('Please enter or scan an Order Identifier (AWB, Order Ref, Pack Ref, etc.)');
      keepFocus();
      return;
    }

    const formatToUse = overrideFormat || selectedFormat;
    setPrintingFormat(formatToUse);
    setLastResult(null);

    const toastId = toast.loading(`Generating ${formatToUse} invoice for #${cleanId}...`);

    try {
      const { blobUrl, fileName } = await invoicePrintService.printSingleOrderNormal(
        cleanId,
        formatToUse,
        docType
      );

      playTone('success', soundEnabled);
      toast.success(`Generated ${formatToUse} PDF for #${cleanId}!`, { id: toastId });

      // Automatically open in new tab
      const pdfWindow = window.open(blobUrl, '_blank');
      if (!pdfWindow) {
        // Fallback trigger direct download
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
      }

      setLastResult({
        status: 'SUCCESS',
        identifier: cleanId,
        format: formatToUse,
        docType,
        message: `Order invoice PDF (${formatToUse}) generated successfully and streamed to browser.`,
        blobUrl,
        fileName,
      });

      setSessionPrintedCount((prev) => prev + 1);

      // Append to history
      setHistory((prev) => [
        {
          id: `${Date.now()}-${cleanId}`,
          timestamp: new Date().toLocaleTimeString(),
          identifier: cleanId,
          format: formatToUse,
          docType,
          status: 'SUCCESS',
          message: 'Generated & sent to browser',
          fileName,
          blobUrl,
        },
        ...prev.slice(0, 49),
      ]);

      // Reset input for next scan
      setIdentifier('');
    } catch (err: any) {
      const errorMsg =
        err?.message || 'Failed to print order invoice. Check if order exists or has already been printed.';

      playTone('error', soundEnabled);
      toast.error(errorMsg, { id: toastId, duration: 6000 });

      setLastResult({
        status: 'ERROR',
        identifier: cleanId,
        format: formatToUse,
        docType,
        message: errorMsg,
      });

      setHistory((prev) => [
        {
          id: `${Date.now()}-${cleanId}`,
          timestamp: new Date().toLocaleTimeString(),
          identifier: cleanId,
          format: formatToUse,
          docType,
          status: 'ERROR',
          message: errorMsg,
        },
        ...prev.slice(0, 49),
      ]);
    } finally {
      setPrintingFormat(null);
      keepFocus();
    }
  };

  const handleReopenPdf = (blobUrl: string, fileName?: string) => {
    const pdfWindow = window.open(blobUrl, '_blank');
    if (!pdfWindow) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName || 'Single_Order_Print.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* SINGLE ORDER SEARCH & BARCODE INPUT CARD */}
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
                  Single Order Search & Print Station
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                  FIRST PRINT MODE
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                First print for any single order across any client, mode, or product. Scan or enter identifier to generate PDF.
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
              title={soundEnabled ? 'Audio feedback enabled' : 'Audio muted'}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span className="hidden md:inline">{soundEnabled ? 'Audio ON' : 'Audio OFF'}</span>
            </button>

            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                Doc Type:
              </span>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as InvoiceDocType)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="invoice">Invoice</option>
                <option value="challan">Challan</option>
              </select>
            </div>
          </div>
        </div>

        {/* Big Search / Scan Input Box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handlePrint();
          }}
          className="space-y-2"
        >
          <div className="relative flex items-center">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-6 w-6 text-indigo-500 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={Boolean(printingFormat)}
              placeholder="Scan or enter order identifier (AWB, Order Ref, Pack Ref, Execution ID) & press Enter..."
              className="w-full pl-14 sm:pl-16 pr-36 py-3.5 text-sm sm:text-base font-mono font-bold tracking-wider rounded-2xl border-2 border-indigo-200 dark:border-indigo-900/60 bg-slate-50/60 dark:bg-slate-800/40 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-inner"
            />
            <div className="absolute right-2 flex items-center space-x-1.5">
              {identifier && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('');
                    keepFocus();
                  }}
                  className="px-2 py-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={!identifier.trim() || Boolean(printingFormat)}
                className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {printingFormat ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4" />
                )}
                <span>Print Single</span>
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
              Endpoint: <code className="text-indigo-600 dark:text-indigo-400 font-bold">POST /courier/invoice/print/single/normal</code>
            </span>
          </div>
        </form>

        {/* Format Cards & 1-Click Print Buttons */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Select Print Format or Click to Print
            </span>
            <span className="text-[11px] text-slate-400">
              Active Format: <strong className="uppercase text-indigo-600 dark:text-indigo-400">{selectedFormat}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FORMAT_OPTIONS.map((item) => {
              const isSelected = selectedFormat === item.format;
              const isCurrentlyPrinting = printingFormat === item.format;
              const Icon = item.icon;

              return (
                <div
                  key={item.format}
                  onClick={() => setSelectedFormat(item.format)}
                  className={`group relative p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`p-1.5 rounded-xl ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
                          }`}
                        >
                          <Icon size={16} />
                        </div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {item.title}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        {item.badge}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  {/* 1-Click Action Button */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                    <span className="text-[10px] font-mono text-slate-400">
                      format={item.format}
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(printingFormat) || !identifier.trim()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFormat(item.format);
                        handlePrint(item.format);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-600'
                      }`}
                    >
                      {isCurrentlyPrinting ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Printer size={12} />
                      )}
                      <span>Print {item.format}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Last Scan / Print Feedback Banner */}
        {lastResult && (
          <div
            className={`p-4 rounded-2xl border transition-all animate-fadeIn ${
              lastResult.status === 'SUCCESS'
                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {lastResult.status === 'SUCCESS' ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">
                      {lastResult.status === 'SUCCESS'
                        ? 'Single Order Invoice Printed'
                        : 'Print Request Failed'}
                    </span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-900/60 font-bold border border-current/10">
                      #{lastResult.identifier}
                    </span>
                    <span className="font-mono uppercase text-[10px] px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-900/60 font-semibold border border-current/10">
                      {lastResult.format}
                    </span>
                  </div>
                  <p className="text-xs mt-0.5 leading-relaxed opacity-90">
                    {lastResult.message}
                  </p>
                </div>
              </div>

              {lastResult.status === 'SUCCESS' && lastResult.blobUrl && (
                <button
                  type="button"
                  onClick={() =>
                    handleReopenPdf(lastResult.blobUrl!, lastResult.fileName)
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
                Single Order Print Summary
              </h3>
            </div>

            {/* Stat 1: Target Identifier */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Search size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Target Identifier:</span>
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                {identifier.trim() ? `#${identifier.trim()}` : 'Awaiting Scan'}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stat 2: Active Format */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Layout Format:</span>
              <span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">
                {selectedFormat}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stat 3: Doc Format */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
              <span className="font-bold uppercase text-amber-600 dark:text-amber-400">
                {docType}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stat 4: Session Printed Count */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Session Printed:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {sessionPrintedCount} orders
              </span>
            </div>
          </div>

          {/* Quick Clear / Reset Action */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => {
                setIdentifier('');
                setLastResult(null);
                keepFocus();
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Search</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SESSION PRINT AUDIT ACTIVITY LOG */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Session Print Activity Log ({history.length})
            </h4>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
            >
              Clear Log
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="py-10 text-center text-slate-400 dark:text-slate-500 text-xs">
            <Printer className="h-8 w-8 mx-auto mb-2 opacity-40" />
            <p className="font-semibold">No orders printed yet this session.</p>
            <p className="text-[11px] mt-0.5">
              Enter or scan an order identifier above to execute your first print.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold uppercase border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 px-3 w-24">Time</th>
                  <th className="py-2.5 px-3">Order Identifier</th>
                  <th className="py-2.5 px-3 w-32">Format</th>
                  <th className="py-2.5 px-3 w-24">Doc Type</th>
                  <th className="py-2.5 px-3 w-28 text-center">Status</th>
                  <th className="py-2.5 px-3">Details / Response</th>
                  <th className="py-2.5 px-3 text-right w-24">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-[11px]">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 text-slate-400">{item.timestamp}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      #{item.identifier}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {item.format}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-sans uppercase font-bold text-slate-500">
                      {item.docType}
                    </td>
                    <td className="py-2.5 px-3 text-center font-sans">
                      {item.status === 'SUCCESS' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          SUCCESS
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          FAILED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-600 dark:text-slate-300">
                      {item.message}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {item.status === 'SUCCESS' && item.blobUrl && (
                        <button
                          type="button"
                          onClick={() => handleReopenPdf(item.blobUrl!, item.fileName)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          <ExternalLink size={12} />
                          <span>PDF</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
