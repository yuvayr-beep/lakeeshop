'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Printer,
  FileText,
  Layers,
  RefreshCw,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  CheckSquare,
  Square,
  Filter,
  Tag,
  Grid,
  Package,
  X,
  AlertCircle,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PendingInvoiceGroupItem,
  InvoicePrintLayoutFormat,
  InvoiceDocType,
  PdfPrintJobResponse,
} from '@/types/invoicePrint';
import { invoicePrintService } from '@/services/invoicePrint.service';
import { PrintJobProgressModal } from './PrintJobProgressModal';

export default function PrintInvoiceClient() {
  // Main Data State
  const [pendingGroups, setPendingGroups] = useState<PendingInvoiceGroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printingFormat, setPrintingFormat] = useState<string | null>(null);

  // Multiselect state (stores item keys like "34:IND" or "34:PWB")
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [docType, setDocType] = useState<InvoiceDocType>('challan');

  // Async Print Job Modal State
  const [activePrintJob, setActivePrintJob] = useState<PdfPrintJobResponse | null>(null);
  const [activePrintLabel, setActivePrintLabel] = useState<string>('Invoice Print Job');
  const [showPrintJobModal, setShowPrintJobModal] = useState<boolean>(false);

  // Helper to generate a unique key per group item including its subgroup / groupKey
  const getItemKey = useCallback((group: PendingInvoiceGroupItem): string => {
    return group.groupKey || (group.subGroup ? `${group.groupId}:${group.subGroup}` : String(group.groupId));
  }, []);

  // Fetch Pending Invoice Counts
  const fetchPendingCounts = useCallback(async () => {
    setLoading(true);
    setError('');
    console.log(
      '%c📋 [/admin/orders/print/print-invoice] Fetching pending invoice counts...',
      'color: #3b82f6; font-weight: bold;'
    );
    try {
      const data = await invoicePrintService.getPendingCounts();
      // Filter out any groups where pendingCount is 0 or less
      const groups = (Array.isArray(data) ? data : []).filter(
        (item) => (item.pendingCount || 0) > 0
      );
      setPendingGroups(groups);

      // Clear selection of items no longer in list
      const validKeys = new Set(
        groups.map((g) => g.groupKey || (g.subGroup ? `${g.groupId}:${g.subGroup}` : String(g.groupId)))
      );
      setSelectedKeys((prev) => prev.filter((key) => validKeys.has(key)));
    } catch (err: any) {
      console.error('Failed to fetch pending invoice counts:', err);
      setError('Failed to load pending invoice counts. Please check backend connection.');
      toast.error('Failed to load pending invoice counts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPendingCounts();
  }, [fetchPendingCounts]);

  // Search Filtering
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return pendingGroups;
    const q = searchQuery.toLowerCase().trim();
    return pendingGroups.filter(
      (g) =>
        g.groupName?.toLowerCase().includes(q) ||
        g.subGroup?.toLowerCase().includes(q) ||
        String(g.groupId).includes(q) ||
        String(g.pendingCount).includes(q)
    );
  }, [pendingGroups, searchQuery]);

  // Split into Standard / General (IND & BULK) vs Power Bank (PWB)
  const standardGroups = useMemo(() => {
    return filteredGroups.filter((g) => g.subGroup !== 'PWB');
  }, [filteredGroups]);

  const pwbGroups = useMemo(() => {
    return filteredGroups.filter((g) => g.subGroup === 'PWB');
  }, [filteredGroups]);

  // Summary counts across all groups
  const totalAllPendingInvoices = useMemo(() => {
    return pendingGroups.reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [pendingGroups]);

  const allStandardPendingCount = useMemo(() => {
    return pendingGroups
      .filter((g) => g.subGroup !== 'PWB')
      .reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [pendingGroups]);

  const allPwbPendingCount = useMemo(() => {
    return pendingGroups
      .filter((g) => g.subGroup === 'PWB')
      .reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [pendingGroups]);

  // Summary counts across filtered groups
  const filteredPendingInvoices = useMemo(() => {
    return filteredGroups.reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [filteredGroups]);

  const standardPendingTotal = useMemo(() => {
    return standardGroups.reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [standardGroups]);

  const pwbPendingTotal = useMemo(() => {
    return pwbGroups.reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [pwbGroups]);

  // Summary count of invoices for currently selected groups
  const selectedInvoicesCount = useMemo(() => {
    if (selectedKeys.length === 0) return 0;
    return pendingGroups
      .filter((g) => selectedKeys.includes(getItemKey(g)))
      .reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [pendingGroups, selectedKeys, getItemKey]);

  const isFiltered = searchQuery.trim() !== '';

  // Multiselect toggle handlers
  const handleToggleSelectGroup = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const isAllSelected = useMemo(() => {
    if (filteredGroups.length === 0) return false;
    return filteredGroups.every((g) => selectedKeys.includes(getItemKey(g)));
  }, [filteredGroups, selectedKeys, getItemKey]);

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(filteredGroups.map(getItemKey));
    }
  };

  const isAllStandardSelected = useMemo(() => {
    if (standardGroups.length === 0) return false;
    return standardGroups.every((g) => selectedKeys.includes(getItemKey(g)));
  }, [standardGroups, selectedKeys, getItemKey]);

  const handleSelectAllStandard = () => {
    const standardKeys = standardGroups.map(getItemKey);
    if (isAllStandardSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !standardKeys.includes(k)));
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...standardKeys])));
    }
  };

  const isAllPwbSelected = useMemo(() => {
    if (pwbGroups.length === 0) return false;
    return pwbGroups.every((g) => selectedKeys.includes(getItemKey(g)));
  }, [pwbGroups, selectedKeys, getItemKey]);

  const handleSelectAllPwb = () => {
    const pwbKeys = pwbGroups.map(getItemKey);
    if (isAllPwbSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !pwbKeys.includes(k)));
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...pwbKeys])));
    }
  };

  // Handle Print Action (Single Group or Multiselect)
  const handlePrint = async (
    keysToPrint: string[],
    format: InvoicePrintLayoutFormat,
    labelDescription: string
  ) => {
    if (keysToPrint.length === 0) {
      toast.warning('Please select at least one Invoice Group to print');
      return;
    }

    // Clean keysToPrint to extract pure numeric IDs (e.g. "34:PWB" -> "34", "51:PWB" -> "51")
    const cleanGroupIds = Array.from(
      new Set(
        keysToPrint
          .map((k) => {
            const str = String(k).trim();
            if (str.includes(':')) return str.split(':')[0].trim();
            const matched = str.match(/^\d+/);
            return matched ? matched[0] : str;
          })
          .filter(Boolean)
      )
    );

    console.log(
      '%c===================================================',
      'color: #6366f1; font-weight: bold;'
    );
    console.log(
      `%c🖨️ [/admin/orders/print/print-invoice] Triggering Print: ${labelDescription}`,
      'color: #6366f1; font-weight: bold; font-size: 13px;'
    );
    console.log('Action Parameters:', {
      keys: keysToPrint,
      cleanGroupIds,
      format,
      docType,
      labelDescription,
    });
    console.log(
      '%c===================================================',
      'color: #6366f1; font-weight: bold;'
    );

    const singleGroup =
      keysToPrint.length === 1
        ? pendingGroups.find(
            (g) => getItemKey(g) === keysToPrint[0] || String(g.groupId) === cleanGroupIds[0]
          )
        : null;
    const singleGroupName = singleGroup?.groupName;
    const targetLabel = singleGroupName
      ? `for ${singleGroupName}`
      : `for ${keysToPrint.length} Groups`;
    const isAsyncJobFormat = format === '1x4' || format === '1x1';
    const toastId = toast.loading(
      isAsyncJobFormat
        ? `Submitting ${labelDescription} print job ${targetLabel}...`
        : `Generating ${labelDescription} ${targetLabel}...`
    );
    const printKeyTracker = `${format}-${keysToPrint.join(',')}`;
    setPrintingFormat(printKeyTracker);

    try {
      if (isAsyncJobFormat) {
        const jobData = await invoicePrintService.submitGroupPrintJob(keysToPrint, format, docType);
        console.log(
          `%c🎉 [/admin/orders/print/print-invoice] ${labelDescription} print job queued:`,
          'color: #10b981; font-weight: bold;',
          jobData
        );
        toast.success(`Print job submitted (${jobData.jobId})`, { id: toastId });
        setActivePrintJob(jobData);
        setActivePrintLabel(labelDescription);
        setShowPrintJobModal(true);
      } else {
        await invoicePrintService.printInvoices(keysToPrint, format, docType);
        console.log(
          `%c🎉 [/admin/orders/print/print-invoice] ${labelDescription} generated successfully!`,
          'color: #10b981; font-weight: bold;'
        );
        toast.success(`${labelDescription} generated successfully!`, { id: toastId });
        fetchPendingCounts();
      }
    } catch (err: any) {
      console.error(
        `%c❌ [/admin/orders/print/print-invoice] ${labelDescription} Print failed:`,
        'color: #ef4444; font-weight: bold;',
        err
      );
      const msg =
        err?.message ||
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (err?.response?.status
          ? `HTTP ${err.response.status}: ${err.response.statusText || 'Print failed'}`
          : null) ||
        'Failed to print invoices';
      toast.error(msg, { id: toastId });
    } finally {
      setPrintingFormat(null);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS LIKE DOWNLOAD-LIST) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-red-600 dark:text-red-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Pending Invoices
              </h3>
            </div>

            {/* Stats 1: Invoices Total */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Invoices:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalAllPendingInvoices}{' '}
                {isFiltered ? (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredPendingInvoices} shown)
                  </span>
                ) : (
                  <span className="text-[11px] font-normal text-slate-400">(ready)</span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stats 2: Standard Invoices */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Standard:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {allStandardPendingCount}{' '}
                {isFiltered && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({standardPendingTotal} shown)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stats 3: Power Bank (PWB) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Zap size={14} className="text-amber-500 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Power Bank (PWB):
              </span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {allPwbPendingCount}{' '}
                {isFiltered && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({pwbPendingTotal} shown)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stats 4: Selected */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckSquare size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Selected:</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {selectedKeys.length} items
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 5: Doc Format Type */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
              <span className="font-bold uppercase text-violet-600 dark:text-violet-400">
                {docType}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {isFiltered && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Controls & Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by group name, subgroup, or ID..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-colors"
            />
          </div>

          {/* Doc Type Selector */}
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Doc Type:
            </span>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as InvoiceDocType)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="challan">Challan</option>
              <option value="invoice">Invoice</option>
            </select>
          </div>

          {/* Refresh Action Button */}
          <button
            type="button"
            onClick={fetchPendingCounts}
            disabled={loading}
            className="flex items-center justify-center h-9 w-9 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs shrink-0 cursor-pointer"
            title="Refresh Pending Counts"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>

        {/* Top Print Buttons for Multiselect */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <button
              onClick={handleSelectAll}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors"
            >
              {isAllSelected ? (
                <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              <span>{isAllSelected ? 'Deselect All' : 'Select All (Both Tables)'}</span>
            </button>

            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {selectedKeys.length} item(s) selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Button 1: 1x1 Thermal Label */}
            <button
              onClick={() => handlePrint(selectedKeys, '1x1', '1x1 Thermal Label')}
              disabled={selectedKeys.length === 0 || Boolean(printingFormat)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {printingFormat?.startsWith('1x1-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Tag className="h-4 w-4" />
              )}
              <span>1x1 Thermal Label ({selectedKeys.length})</span>
            </button>

            {/* Button 2: 1x4 Sheet Format */}
            <button
              onClick={() => handlePrint(selectedKeys, '1x4', '1x4 Sheet Format')}
              disabled={selectedKeys.length === 0 || Boolean(printingFormat)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {printingFormat?.startsWith('1x4-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Grid className="h-4 w-4" />
              )}
              <span>1x4 Sheet Format ({selectedKeys.length})</span>
            </button>

            {/* Button 3: Multi-Item Packing Slip */}
            <button
              onClick={() => handlePrint(selectedKeys, 'multi', 'Multi-Item Packing Slip')}
              disabled={selectedKeys.length === 0 || Boolean(printingFormat)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {printingFormat?.startsWith('multi-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>Multi-Item Slip ({selectedKeys.length})</span>
            </button>

            {/* Button 4: 4x6 Zebra Industrial Thermal Label */}
            <button
              onClick={() => handlePrint(selectedKeys, 'thermal-4x6', '4x6 Thermal Label')}
              disabled={selectedKeys.length === 0 || Boolean(printingFormat)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:bg-amber-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              title="Print 4x6 Zebra Industrial Thermal Label PDF"
            >
              {printingFormat?.startsWith('thermal-4x6-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Printer className="h-4 w-4" />
              )}
              <span>4x6 Thermal ({selectedKeys.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SPLIT TABLES: STANDARD / GENERAL vs POWER BANK (PWB)               */}
      {/* =================================================================== */}
      {loading ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-24 text-slate-500">
          <Loader2 className="h-9 w-9 animate-spin text-blue-600 mb-3" />
          <p className="text-sm font-semibold">Loading pending invoice groups...</p>
          <p className="text-xs text-slate-400 mt-1">Retrieving eligible groups from gateway</p>
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-16 text-center text-red-500">
          <AlertTriangle className="h-10 w-10 text-red-500 mb-2" />
          <p className="text-sm font-semibold">{error}</p>
          <button
            onClick={fetchPendingCounts}
            className="mt-3 px-4 py-2 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : pendingGroups.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-20 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 mb-4">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            No Pending Invoices Found
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
            All created invoices have already been printed.
          </p>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={fetchPendingCounts}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Check for Pending Invoices</span>
            </button>
          </div>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-16 text-center text-slate-500">
          <AlertCircle className="h-10 w-10 text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No invoice groups match your search query
          </p>
          <p className="text-xs text-slate-400 mt-1">Try adjusting or clearing your search term.</p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Clear search filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* =============================================================== */}
          {/* TABLE 1: STANDARD / GENERAL INVOICES (IND & BULK)                */}
          {/* =============================================================== */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
            {/* Table Header Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  <Package className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Standard / General Invoices
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Individual (IND) & Bulk Shipments
                  </p>
                </div>
              </div>

              {/* Total Count Badge */}
              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <span className="font-mono text-sm">{standardPendingTotal}</span> Pending
                  <span className="text-[11px] font-normal text-blue-500">
                    ({standardGroups.length} groups)
                  </span>
                </span>
              </div>
            </div>

            {standardGroups.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No Pending Standard Invoices
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  All standard orders are already printed.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                      <th className="py-2.5 px-2.5 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={isAllStandardSelected}
                          onChange={handleSelectAllStandard}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          title="Select / Deselect all standard groups"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-10 text-center">#</th>
                      <th className="py-2.5 px-3 font-semibold uppercase">Invoice Group Name</th>
                      <th className="py-2.5 px-2.5 w-24 text-center font-semibold uppercase">
                        Pending Count
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold uppercase min-w-[260px]">
                        Print Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {standardGroups.map((group, idx) => {
                      const itemKey = getItemKey(group);
                      const isSelected = selectedKeys.includes(itemKey);

                      return (
                        <tr
                          key={itemKey}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-blue-50/50 dark:bg-slate-800/60' : ''
                          }`}
                        >
                          {/* Checkbox */}
                          <td className="py-2.5 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectGroup(itemKey)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>

                          {/* Serial Number */}
                          <td className="py-2.5 px-2 text-center font-mono text-slate-400 text-[11px]">
                            {idx + 1}
                          </td>

                          {/* Group Name */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center space-x-2">
                              <span
                                className="font-semibold text-slate-900 dark:text-white"
                                title={`Group ID: ${group.groupId}${group.subGroup ? ` (${group.subGroup})` : ''}`}
                              >
                                {group.groupName}
                              </span>
                              {group.subGroup === 'BULK' && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                  BULK
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Pending Count (NUMBERS ONLY) */}
                          <td className="py-2.5 px-2.5 text-center">
                            <span
                              className={`inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 text-xs font-bold font-mono rounded-full border ${
                                group.pendingCount > 0
                                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800'
                                  : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {group.pendingCount}
                            </span>
                          </td>

                          {/* Row Print Buttons */}
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* 1x1 Thermal Label */}
                              <button
                                onClick={() => handlePrint([itemKey], '1x1', '1x1 Thermal Label')}
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800 transition-colors disabled:opacity-40"
                                title="Print 1x1 Thermal Label (4x6 format)"
                              >
                                {printingFormat === `1x1-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Tag className="h-3.5 w-3.5" />
                                )}
                                <span>1x1</span>
                              </button>

                              {/* 1x4 Sheet Format */}
                              <button
                                onClick={() => handlePrint([itemKey], '1x4', '1x4 Sheet Format')}
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-40"
                                title="Print 1x4 Sheet Format (4 invoices per sheet)"
                              >
                                {printingFormat === `1x4-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Grid className="h-3.5 w-3.5" />
                                )}
                                <span>1x4</span>
                              </button>

                              {/* Multi-Item Packing Slip */}
                              <button
                                onClick={() =>
                                  handlePrint([itemKey], 'multi', 'Multi-Item Packing Slip')
                                }
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-40"
                                title="Print Multi-Item Consolidated Packing Slip"
                              >
                                {printingFormat === `multi-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileText className="h-3.5 w-3.5" />
                                )}
                                <span>Multi</span>
                              </button>

                              {/* 4x6 Zebra Industrial Thermal Label */}
                              <button
                                onClick={() =>
                                  handlePrint([itemKey], 'thermal-4x6', '4x6 Thermal Label')
                                }
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200 dark:border-amber-800 transition-colors disabled:opacity-40"
                                title="Print 4x6 Zebra Industrial Thermal Label PDF"
                              >
                                {printingFormat === `thermal-4x6-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Printer className="h-3.5 w-3.5" />
                                )}
                                <span>4x6</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {/* Table Footer Total Straight Under Pending Count */}
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 font-semibold">
                      <td
                        colSpan={3}
                        className="py-2.5 px-3 text-right text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 font-extrabold"
                      >
                        Total:
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        <span className="inline-flex items-center justify-center min-w-[30px] px-2.5 py-0.5 text-xs font-bold font-mono rounded-full border text-emerald-800 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-900/60 border-emerald-300 dark:border-emerald-700 shadow-2xs">
                          {standardPendingTotal}
                        </span>
                      </td>
                      <td className="py-2.5 px-3"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* TABLE 2: POWER BANK INVOICES (PWB)                              */}
          {/* =============================================================== */}
          <div className="rounded-3xl border border-amber-200/80 dark:border-amber-900/50 bg-white p-5 shadow-2xs dark:bg-slate-900 space-y-4">
            {/* Table Header Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 dark:border-amber-900/40 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Power Bank Invoices
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800 uppercase">
                      PWB
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Battery / Hazardous Cargo Special Handling
                  </p>
                </div>
              </div>

              {/* Total Count Badge */}
              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <span className="font-mono text-sm">{pwbPendingTotal}</span> Pending
                  <span className="text-[11px] font-normal text-amber-500">
                    ({pwbGroups.length} groups)
                  </span>
                </span>
              </div>
            </div>

            {pwbGroups.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-8 w-8 text-amber-500 mx-auto mb-2 opacity-80" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No Pending Power Bank Invoices
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  No shipments requiring separate PWB handling at this time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-amber-200/80 dark:border-amber-900/50 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-amber-200/80 bg-amber-50/60 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 font-semibold uppercase">
                      <th className="py-2.5 px-2.5 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={isAllPwbSelected}
                          onChange={handleSelectAllPwb}
                          className="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                          title="Select / Deselect all PWB groups"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-10 text-center">#</th>
                      <th className="py-2.5 px-3 font-semibold uppercase">Invoice Group Name</th>
                      <th className="py-2.5 px-2.5 w-24 text-center font-semibold uppercase">
                        Pending Count
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold uppercase min-w-[260px]">
                        Print Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100/70 bg-white dark:divide-amber-900/30 dark:bg-slate-900">
                    {pwbGroups.map((group, idx) => {
                      const itemKey = getItemKey(group);
                      const isSelected = selectedKeys.includes(itemKey);

                      return (
                        <tr
                          key={itemKey}
                          className={`hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors ${
                            isSelected ? 'bg-amber-50/70 dark:bg-amber-950/40' : ''
                          }`}
                        >
                          {/* Checkbox */}
                          <td className="py-2.5 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectGroup(itemKey)}
                              className="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                            />
                          </td>

                          {/* Serial Number */}
                          <td className="py-2.5 px-2 text-center font-mono text-slate-400 text-[11px]">
                            {idx + 1}
                          </td>

                          {/* Group Name */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center space-x-2">
                              <span
                                className="font-semibold text-slate-900 dark:text-white"
                                title={`Group ID: ${group.groupId} (PWB)`}
                              >
                                {group.groupName}
                              </span>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <Zap className="h-3 w-3" /> PWB
                              </span>
                            </div>
                          </td>

                          {/* Pending Count (NUMBERS ONLY) */}
                          <td className="py-2.5 px-2.5 text-center">
                            <span
                              className={`inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 text-xs font-bold font-mono rounded-full border ${
                                group.pendingCount > 0
                                  ? 'text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700'
                                  : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {group.pendingCount}
                            </span>
                          </td>

                          {/* Row Print Buttons */}
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* 1x1 Thermal Label */}
                              <button
                                onClick={() => handlePrint([itemKey], '1x1', '1x1 Thermal Label')}
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800 transition-colors disabled:opacity-40"
                                title="Print 1x1 Thermal Label (4x6 format)"
                              >
                                {printingFormat === `1x1-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Tag className="h-3.5 w-3.5" />
                                )}
                                <span>1x1</span>
                              </button>

                              {/* 1x4 Sheet Format */}
                              <button
                                onClick={() => handlePrint([itemKey], '1x4', '1x4 Sheet Format')}
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-40"
                                title="Print 1x4 Sheet Format (4 invoices per sheet)"
                              >
                                {printingFormat === `1x4-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Grid className="h-3.5 w-3.5" />
                                )}
                                <span>1x4</span>
                              </button>

                              {/* Multi-Item Packing Slip */}
                              <button
                                onClick={() =>
                                  handlePrint([itemKey], 'multi', 'Multi-Item Packing Slip')
                                }
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-40"
                                title="Print Multi-Item Consolidated Packing Slip"
                              >
                                {printingFormat === `multi-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileText className="h-3.5 w-3.5" />
                                )}
                                <span>Multi</span>
                              </button>

                              {/* 4x6 Zebra Industrial Thermal Label */}
                              <button
                                onClick={() =>
                                  handlePrint([itemKey], 'thermal-4x6', '4x6 Thermal Label')
                                }
                                disabled={Boolean(printingFormat)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200 dark:border-amber-800 transition-colors disabled:opacity-40"
                                title="Print 4x6 Zebra Industrial Thermal Label PDF"
                              >
                                {printingFormat === `thermal-4x6-${itemKey}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Printer className="h-3.5 w-3.5" />
                                )}
                                <span>4x6</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {/* Table Footer Total Straight Under Pending Count */}
                  <tfoot>
                    <tr className="border-t-2 border-amber-200/80 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/40 font-semibold">
                      <td
                        colSpan={3}
                        className="py-2.5 px-3 text-right text-xs uppercase tracking-wider text-amber-900 dark:text-amber-200 font-extrabold"
                      >
                        Total:
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        <span className="inline-flex items-center justify-center min-w-[30px] px-2.5 py-0.5 text-xs font-bold font-mono rounded-full border text-amber-900 dark:text-amber-100 bg-amber-100/90 dark:bg-amber-900/60 border-amber-300 dark:border-amber-700 shadow-2xs">
                          {pwbPendingTotal}
                        </span>
                      </td>
                      <td className="py-2.5 px-3"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* BOTTOM OF SCREEN: GRANDTOTAL SUMMARY CARD                           */}
      {/* =================================================================== */}
      {pendingGroups.length > 0 && (
        <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 font-medium">Standard / General:</span>
              <span className="font-bold text-slate-900 dark:text-white font-mono text-sm">
                {(isFiltered ? standardPendingTotal : allStandardPendingCount).toLocaleString()}
              </span>
            </div>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 font-medium">Power Bank (PWB):</span>
              <span className="font-bold text-amber-600 dark:text-amber-400 font-mono text-sm">
                {(isFiltered ? pwbPendingTotal : allPwbPendingCount).toLocaleString()}
              </span>
            </div>
            {selectedInvoicesCount > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {selectedInvoicesCount.toLocaleString()} Invoices Selected ({selectedKeys.length} group{selectedKeys.length === 1 ? '' : 's'})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 px-5 py-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xs">
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
              Grandtotal :
            </span>
            <span className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 font-mono tracking-tight">
              {(isFiltered ? filteredPendingInvoices : totalAllPendingInvoices).toLocaleString()}
            </span>
            <span className="text-sm font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Invoices
            </span>
          </div>
        </div>
      )}

      {/* Async Print Job Progress & Download Modal */}
      <PrintJobProgressModal
        isOpen={showPrintJobModal}
        onClose={() => setShowPrintJobModal(false)}
        initialJob={activePrintJob}
        labelDescription={activePrintLabel}
        onCompleted={fetchPendingCounts}
      />
    </div>
  );
}
