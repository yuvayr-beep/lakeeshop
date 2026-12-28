'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  CheckCircle2, X, Printer, Barcode, Loader2, AlertCircle, 
  RefreshCw, Copy, Check, Clock, ChevronDown, Tag, 
  Package, Boxes, Info, ArrowRight, ShieldCheck
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';

export interface InvoiceBarcodeItem {
  grnId: number;
  invoiceNumber: string;
  productId: number;
  productCode: string;
  productName: string;
  brand: string;
  mrp: number;
  totalUnits: number;
  pendingUnits: number;
  printedUnits: number;
}

export interface BarcodeInvoiceContext {
  invoiceNumber: string;
  invoiceDate?: string;
  grnNumber?: string;
  grnDate?: string;
  warehouseName?: string;
  supplierName?: string;
  totalQty?: number;
  totalReceivedQty?: number;
  totalValue?: number;
  initialProductId?: number;
}

interface BarcodePrintModalProps {
  open: boolean;
  onClose: () => void;
  invoice: BarcodeInvoiceContext | null;
}

// Format Currency helper
const formatCurrency = (amount: number | undefined | null) => {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

// Format Date helper
const formatDateOnly = (dateStr: string | undefined | null) => {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

// Parse NDJSON / JSON array helper
const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.result)) return raw.result;
    return [raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseNdjson(parsed);
      } catch {}
    }
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }
  return [];
};

export default function BarcodePrintModal({ open, onClose, invoice }: BarcodePrintModalProps) {
  const [items, setItems] = useState<InvoiceBarcodeItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Printing action states
  const [printingUnprintedAll, setPrintingUnprintedAll] = useState<boolean>(false);
  const [printingProductId, setPrintingProductId] = useState<number | null>(null);
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  // Thermal format options
  const [selectedFormat, setSelectedFormat] = useState<string>('THERMAL_50x15');

  // Product reprint modal state
  const [reprintTargetItem, setReprintTargetItem] = useState<InvoiceBarcodeItem | null>(null);
  const [reprintQty, setReprintQty] = useState<number>(1);
  const [isReprinting, setIsReprinting] = useState<boolean>(false);

  // Invoice reprint all modal state
  const [showReprintAllModal, setShowReprintAllModal] = useState<boolean>(false);
  const [reprintAllQty, setReprintAllQty] = useState<number>(1);
  const [isReprintingAll, setIsReprintingAll] = useState<boolean>(false);

  // Helper to open / download PDF
  const handlePdfBlob = useCallback((blobData: any, defaultFilename: string) => {
    const blob = new Blob([blobData], { type: 'application/pdf' });
    const blobUrl = window.URL.createObjectURL(blob);

    const pdfWindow = window.open(blobUrl, '_blank');
    if (!pdfWindow) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', defaultFilename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.info('Barcode PDF downloaded (popup was blocked by browser).');
    }
  }, []);

  // Fetch summary for invoice
  const fetchBarcodeSummary = useCallback(async (silent = false) => {
    if (!invoice?.invoiceNumber) return;
    if (!silent) setLoading(true);
    setError(null);

    try {
      const res = await axiosInstance.get(
        `/stock/barcodes/invoice/${encodeURIComponent(invoice.invoiceNumber)}/summary`,
        {
          headers: {
            Accept: 'application/json, application/x-ndjson, */*',
          },
        }
      );

      const parsed = parseNdjson(res.data) as InvoiceBarcodeItem[];
      const sorted = [...parsed].sort((a, b) =>
        (a.productName || '').trim().localeCompare((b.productName || '').trim(), undefined, {
          sensitivity: 'base',
          numeric: true,
        })
      );
      setItems(sorted);
    } catch (err: any) {
      console.error('Error fetching barcode summary:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to load barcode summary';
      setError(msg);
      toast.error(msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [invoice?.invoiceNumber]);

  useEffect(() => {
    if (open && invoice?.invoiceNumber) {
      fetchBarcodeSummary();
    } else {
      setItems([]);
      setError(null);
      setReprintTargetItem(null);
      setShowReprintAllModal(false);
    }
  }, [open, invoice?.invoiceNumber, fetchBarcodeSummary]);

  // Derived statistics
  const summaryStats = useMemo(() => {
    let totalUnits = 0;
    let totalPending = 0;
    let totalPrinted = 0;

    items.forEach((item) => {
      totalUnits += item.totalUnits || 0;
      totalPending += item.pendingUnits || 0;
      totalPrinted += item.printedUnits || 0;
    });

    return {
      totalUnits: totalUnits || invoice?.totalQty || 0,
      totalPending,
      totalPrinted,
      totalProducts: items.length,
    };
  }, [items, invoice?.totalQty]);

  // Print all unprinted barcodes across invoice
  const handlePrintUnprintedAll = async () => {
    if (!invoice?.invoiceNumber) return;
    setPrintingUnprintedAll(true);
    const toastId = toast.loading(`Generating unprinted barcodes (${summaryStats.totalPending} stickers)...`);

    try {
      const res = await axiosInstance.get(
        `/stock/barcodes/invoice/${encodeURIComponent(invoice.invoiceNumber)}/pdf`,
        {
          params: {
            format: selectedFormat,
            reprint: false,
          },
          headers: {
            Accept: 'application/pdf, application/json, */*',
          },
          responseType: 'blob',
        }
      );

      handlePdfBlob(res.data, `Invoice_${invoice.invoiceNumber}_Unprinted_Barcodes.pdf`);
      toast.success(`Generated barcodes for Invoice ${invoice.invoiceNumber}!`, { id: toastId });
      // Refresh summary to update counts
      await fetchBarcodeSummary(true);
    } catch (err: any) {
      console.error('Failed to print unprinted barcodes:', err);
      toast.error(err?.response?.data?.message || 'Failed to print invoice barcodes', { id: toastId });
    } finally {
      setPrintingUnprintedAll(false);
    }
  };

  // Reprint all barcodes across invoice
  const handleReprintAllSubmit = async () => {
    if (!invoice?.invoiceNumber) return;
    setIsReprintingAll(true);
    const toastId = toast.loading('Generating reprint for all invoice barcodes...');

    try {
      const params: Record<string, any> = {
        format: selectedFormat,
        reprint: true,
      };
      if (reprintAllQty && reprintAllQty > 0) {
        params.reprintQty = reprintAllQty;
      }

      const res = await axiosInstance.get(
        `/stock/barcodes/invoice/${encodeURIComponent(invoice.invoiceNumber)}/pdf`,
        {
          params,
          headers: {
            Accept: 'application/pdf, application/json, */*',
          },
          responseType: 'blob',
        }
      );

      handlePdfBlob(res.data, `Invoice_${invoice.invoiceNumber}_Reprint_Barcodes.pdf`);
      toast.success(`Reprinted barcodes for Invoice ${invoice.invoiceNumber}!`, { id: toastId });
      setShowReprintAllModal(false);
      await fetchBarcodeSummary(true);
    } catch (err: any) {
      console.error('Failed to reprint invoice barcodes:', err);
      toast.error(err?.response?.data?.message || 'Failed to reprint barcodes', { id: toastId });
    } finally {
      setIsReprintingAll(false);
    }
  };

  // Print single product unprinted barcodes
  const handlePrintProduct = async (item: InvoiceBarcodeItem) => {
    setPrintingProductId(item.productId);
    const toastId = toast.loading(`Generating barcode for ${item.productCode || item.productName}...`);

    try {
      const res = await axiosInstance.get(
        `/stock/barcodes/grn/${item.grnId}/product/${item.productId}/pdf`,
        {
          params: {
            format: selectedFormat,
            reprint: false,
          },
          headers: {
            Accept: 'application/pdf, application/json, */*',
          },
          responseType: 'blob',
        }
      );

      handlePdfBlob(res.data, `GRN_${item.grnId}_Prod_${item.productId}_Barcodes.pdf`);
      toast.success(`Barcode printed for ${item.productCode}!`, { id: toastId });
      await fetchBarcodeSummary(true);
    } catch (err: any) {
      console.error('Failed to print product barcode:', err);
      toast.error(err?.response?.data?.message || 'Failed to generate product barcode', { id: toastId });
    } finally {
      setPrintingProductId(null);
    }
  };

  // Open single product reprint dialog
  const handleOpenReprintProduct = (item: InvoiceBarcodeItem) => {
    setReprintTargetItem(item);
    setReprintQty(1);
  };

  // Submit single product reprint
  const handleReprintProductSubmit = async () => {
    if (!reprintTargetItem) return;
    setIsReprinting(true);
    const toastId = toast.loading(`Reprinting ${reprintQty} sticker(s) for ${reprintTargetItem.productCode}...`);

    try {
      const params: Record<string, any> = {
        format: selectedFormat,
        reprint: true,
      };
      if (reprintQty && reprintQty > 0) {
        params.reprintQty = reprintQty;
      }

      const res = await axiosInstance.get(
        `/stock/barcodes/grn/${reprintTargetItem.grnId}/product/${reprintTargetItem.productId}/pdf`,
        {
          params,
          headers: {
            Accept: 'application/pdf, application/json, */*',
          },
          responseType: 'blob',
        }
      );

      handlePdfBlob(
        res.data,
        `GRN_${reprintTargetItem.grnId}_Prod_${reprintTargetItem.productId}_Reprint_${reprintQty}.pdf`
      );
      toast.success(`Reprinted ${reprintQty} sticker(s) for ${reprintTargetItem.productCode}!`, { id: toastId });
      setReprintTargetItem(null);
      await fetchBarcodeSummary(true);
    } catch (err: any) {
      console.error('Failed to reprint product barcode:', err);
      toast.error(err?.response?.data?.message || 'Failed to reprint barcode', { id: toastId });
    } finally {
      setIsReprinting(false);
    }
  };

  const handleCopySku = (sku: string) => {
    navigator.clipboard.writeText(sku);
    setCopiedSku(sku);
    setTimeout(() => setCopiedSku(null), 1500);
    toast.success('Copied to clipboard!');
  };

  if (!open || !invoice) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-6xl flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* =================================================================== */}
        {/* MODAL HEADER */}
        {/* =================================================================== */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 shadow-2xs">
              <CheckCircle2 size={22} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Stock Inward Summary & Barcode Printing
                </h2>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800">
                  {invoice.invoiceNumber}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Print barcode stickers for inwarded products. Supports thermal 50x15 printer and reprints.
              </p>
            </div>
          </div>

          {/* Top Actions */}
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {/* Format Selector */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className="text-[10px] uppercase font-bold text-slate-400">Format:</span>
              <select
                value={selectedFormat}
                onChange={(e) => setSelectedFormat(e.target.value)}
                className="bg-transparent font-mono text-[11px] font-bold focus:outline-none cursor-pointer"
              >
                <option value="THERMAL_50x15" className="bg-white dark:bg-slate-900">Thermal 50x15</option>
                <option value="THERMAL_50x25" className="bg-white dark:bg-slate-900">Thermal 50x25</option>
              </select>
            </div>

            {/* Print Unprinted Barcodes (Primary Button) */}
            <button
              onClick={handlePrintUnprintedAll}
              disabled={loading || printingUnprintedAll || summaryStats.totalPending === 0}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs ${
                summaryStats.totalPending > 0
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700'
              }`}
              title={
                summaryStats.totalPending > 0
                  ? `Print all ${summaryStats.totalPending} unprinted barcode stickers`
                  : 'All barcodes for this invoice are already printed'
              }
            >
              {printingUnprintedAll ? (
                <Loader2 size={15} className="animate-spin text-white" />
              ) : (
                <Printer size={15} className="stroke-[2.2]" />
              )}
              <span>
                {summaryStats.totalPending > 0
                  ? `Print Unprinted Barcodes (${summaryStats.totalPending} Stickers)`
                  : 'All Barcodes Printed'}
              </span>
            </button>

            {/* Reprint All Option */}
            <button
              onClick={() => {
                setReprintAllQty(1);
                setShowReprintAllModal(true);
              }}
              disabled={loading || items.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 transition-all shadow-2xs"
              title="Reprint barcodes for all items in this invoice"
            >
              <RefreshCw size={13} />
              <span className="hidden sm:inline">Reprint All</span>
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* =================================================================== */}
        {/* INVOICE METADATA SUMMARY CARD (Styled from sample screenshot) */}
        {/* =================================================================== */}
        <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {/* 1. INVOICE NUMBER */}
            <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Invoice Number
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <p className="font-mono text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {invoice.invoiceNumber}
                </p>
                <button
                  onClick={() => handleCopySku(invoice.invoiceNumber)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  title="Copy Invoice Number"
                >
                  {copiedSku === invoice.invoiceNumber ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
              </div>
            </div>

            {/* 2. INVOICE DATE */}
            <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Invoice Date
              </p>
              <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                {formatDateOnly(invoice.invoiceDate || invoice.grnDate)}
              </p>
            </div>

            {/* 3. SUPPLIER / WAREHOUSE */}
            <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Supplier / Warehouse
              </p>
              <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-0.5 truncate" title={invoice.supplierName || invoice.warehouseName}>
                {invoice.supplierName || invoice.warehouseName || 'Warehouse Inward'}
              </p>
            </div>

            {/* 4. PO / GRN NUMBER */}
            <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                PO / GRN Number
              </p>
              <p className="font-mono text-xs sm:text-sm font-extrabold text-purple-700 dark:text-purple-300 mt-0.5 truncate" title={invoice.grnNumber}>
                {invoice.grnNumber || 'N/A'}
              </p>
            </div>

            {/* 5. TOTAL INWARD UNITS */}
            <div className="col-span-2 sm:col-span-1 p-3 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 rounded-2xl shadow-2xs flex flex-col justify-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Total Inward Units
              </p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-base sm:text-lg font-mono font-black text-emerald-600 dark:text-emerald-400">
                  {summaryStats.totalUnits} Units
                </span>
                <span className="text-[10px] font-bold text-emerald-700/80 dark:text-emerald-400/80">
                  ({summaryStats.totalPrinted} printed / {summaryStats.totalPending} pending)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* BANNER: INWARDED PRODUCTS LIST */}
        {/* =================================================================== */}
        <div className="px-6 pt-4 shrink-0">
          <div className="bg-gradient-to-r from-sky-500 via-cyan-500 to-blue-600 dark:from-sky-700 dark:via-cyan-800 dark:to-blue-900 text-white px-4 py-2.5 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <div className="flex items-center gap-2">
              <Boxes size={18} className="text-white shrink-0" />
              <h3 className="text-xs sm:text-sm font-extrabold tracking-wide uppercase">
                Inwarded Products List
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-white/20 text-white backdrop-blur-xs">
                {items.length} Product{items.length === 1 ? '' : 's'}
              </span>
            </div>

            <p className="text-[11px] text-sky-100 font-medium italic flex items-center gap-1">
              <Info size={13} className="shrink-0 text-sky-200" />
              Click Print Barcode for a product, paste stickers, then proceed to the next product
            </p>
          </div>
        </div>

        {/* =================================================================== */}
        {/* PRODUCTS TABLE / BODY */}
        {/* =================================================================== */}
        <div className="flex-1 overflow-x-auto overflow-y-auto p-6 pt-3 scrollbar-thin">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <Loader2 size={36} className="animate-spin text-emerald-600 dark:text-emerald-400" />
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Fetching invoice barcode printing summary...
              </p>
            </div>
          ) : error ? (
            <div className="py-16 text-center text-red-500 space-y-3 px-4">
              <AlertCircle size={36} className="mx-auto text-red-500" />
              <p className="text-xs font-bold text-red-700 dark:text-red-400">{error}</p>
              <button
                onClick={() => fetchBarcodeSummary()}
                className="px-4 py-2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold border border-red-200 dark:border-red-900 hover:bg-red-100"
              >
                Retry
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-20 text-center text-slate-400 space-y-2">
              <Package size={40} className="mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                No inwarded barcode products found for this invoice.
              </p>
              <p className="text-[11px] text-slate-400">
                Invoice {invoice.invoiceNumber} might have no items registered in the barcode system yet.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs bg-white dark:bg-slate-900">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-3 text-center w-12">S.No</th>
                    <th className="py-3 px-4">Item Code</th>
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-3 text-right">Inward Qty</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-800 dark:text-slate-200">
                  {items.map((item, idx) => {
                    const isPending = (item.pendingUnits || 0) > 0;
                    const isPrinting = printingProductId === item.productId;

                    return (
                      <tr 
                        key={item.productId || idx} 
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors ${
                          invoice.initialProductId === item.productId ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                        }`}
                      >
                        {/* S.NO */}
                        <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-400 text-xs">
                          {idx + 1}
                        </td>

                        {/* ITEM CODE */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-xs">
                              {item.productCode || 'N/A'}
                            </span>
                            {item.productCode && (
                              <button
                                onClick={() => handleCopySku(item.productCode)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                title="Copy SKU"
                              >
                                {copiedSku === item.productCode ? (
                                  <Check size={12} className="text-emerald-500" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* PRODUCT NAME & DETAILS */}
                        <td className="py-3.5 px-4 min-w-[240px]">
                          <div>
                            <p className="font-bold text-slate-900 dark:text-slate-100 text-xs leading-snug">
                              {item.productName || 'Product Title Unavailable'}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                              {item.brand && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/60">
                                  {item.brand}
                                </span>
                              )}
                              {item.mrp > 0 && (
                                <span className="font-mono text-slate-500 dark:text-slate-400 text-[10px]">
                                  MRP: <span className="font-bold">{formatCurrency(item.mrp)}</span>
                                </span>
                              )}
                              <span className="font-mono text-slate-400 text-[10px]">
                                ID: #{item.productId}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* INWARD QTY */}
                        <td className="py-3.5 px-3 text-right">
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                            {item.totalUnits} Pcs
                          </span>
                        </td>

                        {/* STATUS */}
                        <td className="py-3.5 px-4 text-center">
                          {isPending ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <Clock size={12} className="stroke-[2.5]" />
                                <span>Unprinted ({item.pendingUnits})</span>
                              </span>
                              {item.printedUnits > 0 && (
                                <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                                  {item.printedUnits} already printed
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 size={12} className="stroke-[2.5]" />
                              <span>Printed ({item.printedUnits})</span>
                            </span>
                          )}
                        </td>

                        {/* ACTION */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            {/* If there are unprinted units, show primary print button */}
                            {isPending ? (
                              <button
                                onClick={() => handlePrintProduct(item)}
                                disabled={isPrinting}
                                className="flex items-center gap-1 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-2xs hover:shadow-xs transition-all active:scale-95 disabled:opacity-50"
                                title={`Print ${item.pendingUnits} barcode sticker(s)`}
                              >
                                {isPrinting ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Barcode size={14} className="stroke-[2.2]" />
                                )}
                                <span>Print Barcode ({item.pendingUnits})</span>
                              </button>
                            ) : null}

                            {/* Reprint button for this product */}
                            <button
                              onClick={() => handleOpenReprintProduct(item)}
                              disabled={isPrinting}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                                isPending
                                  ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95'
                              }`}
                              title={`Reprint barcodes for ${item.productCode}`}
                            >
                              <RefreshCw size={12} />
                              <span>{isPending ? 'Reprint' : `Reprint Barcode (${item.printedUnits})`}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* =================================================================== */}
        {/* FOOTER */}
        {/* =================================================================== */}
        <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <span className="font-semibold">Format:</span>
            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{selectedFormat}</span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>Total Stickers: <strong className="text-slate-800 dark:text-slate-200">{summaryStats.totalUnits}</strong></span>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl transition-all shadow-2xs"
          >
            Close
          </button>
        </div>

        {/* =================================================================== */}
        {/* SUB-MODAL: REPRINT PRODUCT QUANTITY SELECTOR */}
        {/* =================================================================== */}
        {reprintTargetItem && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-100">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Barcode size={18} className="text-emerald-600 dark:text-emerald-400" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Reprint Barcode Stickers
                  </h4>
                </div>
                <button
                  onClick={() => setReprintTargetItem(null)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl space-y-1 text-xs border border-slate-200/60 dark:border-slate-800">
                <p className="font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                  {reprintTargetItem.productName}
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>SKU: {reprintTargetItem.productCode}</span>
                  <span>Total Inward: {reprintTargetItem.totalUnits}</span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Select Reprint Quantity:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={reprintQty}
                    onChange={(e) => setReprintQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-center"
                  />
                  <span className="text-xs font-bold text-slate-500">Stickers</span>
                </div>

                {/* Preset quick buttons */}
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 5, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setReprintQty(num)}
                      className={`flex-1 py-1 text-[11px] font-mono font-bold rounded-lg border transition-all ${
                        reprintQty === num
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-300'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setReprintQty(reprintTargetItem.totalUnits || 1)}
                    className="flex-1 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-800"
                  >
                    All ({reprintTargetItem.totalUnits})
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setReprintTargetItem(null)}
                  className="px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleReprintProductSubmit}
                  disabled={isReprinting}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 transition-all"
                >
                  {isReprinting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Printer size={14} />
                  )}
                  <span>Reprint Now</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* SUB-MODAL: REPRINT ALL INVOICE ITEMS QUANTITY SELECTOR */}
        {/* =================================================================== */}
        {showReprintAllModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-100">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Printer size={18} className="text-emerald-600 dark:text-emerald-400" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Reprint All Invoice Barcodes
                  </h4>
                </div>
                <button
                  onClick={() => setShowReprintAllModal(false)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl space-y-1 text-xs border border-slate-200/60 dark:border-slate-800">
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  Invoice #{invoice.invoiceNumber}
                </p>
                <p className="text-[11px] text-slate-500">
                  This will generate reprint stickers for all products in this invoice.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Reprint Qty per Product (Optional):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={reprintAllQty}
                    onChange={(e) => setReprintAllQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-center"
                  />
                  <span className="text-xs font-bold text-slate-500">Stickers</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowReprintAllModal(false)}
                  className="px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleReprintAllSubmit}
                  disabled={isReprintingAll}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 transition-all"
                >
                  {isReprintingAll ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Printer size={14} />
                  )}
                  <span>Reprint All</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
