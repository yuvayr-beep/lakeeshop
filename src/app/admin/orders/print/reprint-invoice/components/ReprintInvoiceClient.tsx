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
  ChevronLeft,
  ChevronRight,
  Filter,
  Tag,
  Grid,
  Calendar,
  Building2,
  RotateCcw,
  Package,
  X,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoiceBatchItem,
  InvoiceBatchFilterParams,
  InvoicePrintLayoutFormat,
  InvoiceDocType,
} from '@/types/invoicePrint';
import { ClientItem, InvoiceGroup } from '@/types/invoiceGroup';
import { invoicePrintService } from '@/services/invoicePrint.service';
import { invoiceGroupService } from '@/services/invoiceGroup.service';

const PER_PAGE_OPTIONS: Array<number | 'ALL'> = [10, 15, 25, 50, 'ALL'];

export default function ReprintInvoiceClient() {
  // Main Data State
  const [batches, setBatches] = useState<InvoiceBatchItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [groups, setGroups] = useState<InvoiceGroup[]>([]);

  // Loading & Error State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printingAction, setPrintingAction] = useState<string | null>(null);

  // Today's date string YYYY-MM-DD (Local timezone)
  const todayStr = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  // Filters State (defaulting to current date)
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [docType, setDocType] = useState<InvoiceDocType>('challan');
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Multiselect State (based on batchId)
  const [selectedBatchIds, setSelectedBatchIds] = useState<number[]>([]);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number | 'ALL'>('ALL');

  // Fetch Lookups (Clients & Invoice Groups)
  const fetchLookups = useCallback(async () => {
    try {
      const [clientData, groupData] = await Promise.all([
        invoiceGroupService.getClients(),
        invoiceGroupService.getInvoiceGroups(),
      ]);
      setClients(clientData || []);
      setGroups(groupData || []);
    } catch (err) {
      console.error('Failed to load lookup dropdowns:', err);
    }
  }, []);

  // Fetch Created Invoice Batches
  const fetchBatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const filterParams: InvoiceBatchFilterParams = {};
      if (startDate) filterParams.startDate = startDate;
      if (endDate) filterParams.endDate = endDate;
      if (selectedGroupId && selectedGroupId !== 'ALL') filterParams.groupId = selectedGroupId;
      if (selectedClientId && selectedClientId !== 'ALL') filterParams.clientId = selectedClientId;

      const data = await invoicePrintService.getInvoiceBatchList(filterParams);
      const normalizedData: InvoiceBatchItem[] = (data || []).map((b: any, index: number) => {
        const idNum = Number(b.batchId ?? b.id ?? 0);
        return {
          ...b,
          batchId: idNum > 0 ? idNum : (b.batchId || b.id || index + 1),
          batchNo: b.batchNo ? String(b.batchNo) : String(b.batchId || b.id || ''),
        };
      });
      setBatches(normalizedData);

      // Clear selections that no longer exist
      const validIds = new Set(normalizedData.map((b) => b.batchId));
      setSelectedBatchIds((prev) => prev.filter((id) => validIds.has(id)));
    } catch (err: any) {
      console.error('Failed to fetch invoice batches:', err);
      setError('Failed to load invoice batches list. Please check backend connection.');
      toast.error('Failed to load invoice batches');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, selectedGroupId, selectedClientId]);

  useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  // Search and Date Filtering
  const filteredBatches = useMemo(() => {
    let list = batches;

    // Filter by date range client-side as well
    if (startDate) {
      list = list.filter((b) => {
        if (!b.createdAt) return true;
        const batchDate = b.createdAt.split('T')[0].split(' ')[0];
        return batchDate >= startDate;
      });
    }
    if (endDate) {
      list = list.filter((b) => {
        if (!b.createdAt) return true;
        const batchDate = b.createdAt.split('T')[0].split(' ')[0];
        return batchDate <= endDate;
      });
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(
      (b) =>
        b.batchNo?.toLowerCase().includes(q) ||
        b.groupName?.toLowerCase().includes(q) ||
        b.clientName?.toLowerCase().includes(q) ||
        String(b.batchId).includes(q)
    );
  }, [batches, startDate, endDate, searchQuery]);

  // Total record count across all batches
  const totalAllRecordCount = useMemo(() => {
    return batches.reduce((acc, b) => acc + (b.recordCount || 0), 0);
  }, [batches]);

  // Total record count across filtered batches
  const filteredRecordCount = useMemo(() => {
    return filteredBatches.reduce((acc, b) => acc + (b.recordCount || 0), 0);
  }, [filteredBatches]);

  const isFiltered = useMemo(() => {
    return Boolean(
      (startDate && startDate !== todayStr) ||
      (endDate && endDate !== todayStr) ||
      (selectedClientId && selectedClientId !== 'ALL') ||
      (selectedGroupId && selectedGroupId !== 'ALL') ||
      searchQuery.trim() !== ''
    );
  }, [startDate, endDate, selectedClientId, selectedGroupId, searchQuery, todayStr]);

  // Pagination
  const totalPages =
    itemsPerPage === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredBatches.length / itemsPerPage));
  const paginatedBatches = useMemo(() => {
    if (itemsPerPage === 'ALL') return filteredBatches;
    const start = (currentPage - 1) * itemsPerPage;
    return filteredBatches.slice(start, start + itemsPerPage);
  }, [filteredBatches, currentPage, itemsPerPage]);

  // Multiselect Handlers (keyed by batchId)
  const handleToggleSelectBatch = (batchId: number) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]
    );
  };

  const isAllSelected = useMemo(() => {
    if (filteredBatches.length === 0) return false;
    return filteredBatches.every((b) => selectedBatchIds.includes(b.batchId));
  }, [filteredBatches, selectedBatchIds]);

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedBatchIds([]);
    } else {
      setSelectedBatchIds(Array.from(new Set(filteredBatches.map((b) => b.batchId))));
    }
  };

  // Clear Filter Controls (Reset to Today's Date)
  const handleClearFilters = () => {
    setStartDate(todayStr);
    setEndDate(todayStr);
    setSelectedClientId('ALL');
    setSelectedGroupId('ALL');
    setSearchQuery('');
    setCurrentPage(1);
  };

  // Selected Batch Objects & Numbers helper
  const selectedBatches = useMemo(() => {
    return batches.filter((b) => selectedBatchIds.includes(b.batchId));
  }, [batches, selectedBatchIds]);

  // Handle Reprint Actions (thermal-4x6, 1x1, 1x4, multi)
  const handleReprintFormat = async (
    targetBatches: InvoiceBatchItem[],
    format: InvoicePrintLayoutFormat,
    formatLabel: string
  ) => {
    if (targetBatches.length === 0) {
      toast.warning('Please select at least one batch to reprint');
      return;
    }

    const batchIds = Array.from(
      new Set(
        targetBatches
          .map((b) => Number(b.batchId ?? (b as any).id))
          .filter((id) => !isNaN(id) && id > 0)
      )
    );
    const batchNos = Array.from(new Set(targetBatches.map((b) => b.batchNo).filter(Boolean)));
    const toastId = toast.loading(`Generating ${formatLabel} for ${batchIds.length || batchNos.length} batch(es)...`);
    setPrintingAction(`reprint-${format}-${batchNos.join(',')}`);

    try {
      await invoicePrintService.reprintInvoiceFormat(batchNos, format, docType, batchIds);
      toast.success(`${formatLabel} generated successfully!`, { id: toastId });
    } catch (err: any) {
      console.error(`Reprint ${format} error:`, err);
      const msg = err?.response?.data?.message || err?.message || `Failed to reprint ${formatLabel}`;
      toast.error(msg, { id: toastId });
    } finally {
      setPrintingAction(null);
    }
  };

  // Handle Print Packing Slip Action (PS)
  const handlePrintPackingSlip = async (targetBatches: InvoiceBatchItem[]) => {
    if (targetBatches.length === 0) {
      toast.warning('Please select at least one batch to print packing slips');
      return;
    }

    const batchIds = Array.from(new Set(targetBatches.map((b) => b.batchId || (b as any).id).filter(Boolean)));
    const toastId = toast.loading(`Generating Packing Slips (PS) for ${batchIds.length} batch(es)...`);
    setPrintingAction(`ps-${batchIds.join(',')}`);

    try {
      await invoicePrintService.printPackingSlipBatch(batchIds);
      toast.success('Packing Slips (PS) generated successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Print Packing Slip error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to print packing slips';
      toast.error(msg, { id: toastId });
    } finally {
      setPrintingAction(null);
    }
  };

  // Handle Download Invoice List Excel for Selected Batches
  const handleDownloadInvoiceList = async (targetBatches: InvoiceBatchItem[]) => {
    if (targetBatches.length === 0) {
      toast.warning('Please select at least one batch to download invoice list');
      return;
    }

    const batchIds = Array.from(new Set(targetBatches.map((b) => b.batchId || (b as any).id).filter(Boolean)));
    const toastId = toast.loading(`Downloading Invoice List for ${batchIds.length} batch(es)...`);
    setPrintingAction(`invoice-list-${batchIds.join(',')}`);

    try {
      await invoicePrintService.downloadReprintInvoiceList(batchIds);
      toast.success('Invoice List downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Download Invoice List error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to download invoice list';
      toast.error(msg, { id: toastId });
    } finally {
      setPrintingAction(null);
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
                Filter Created Batches
              </h3>
            </div>

            {/* Stats 1: Batches */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Batches:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {batches.length}{' '}
                {isFiltered ? (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredBatches.length} shown)
                  </span>
                ) : (
                  <span className="text-[11px] font-normal text-slate-400">
                    (ready)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stats 2: Total Invoices / Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <FileText size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Invoices:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {totalAllRecordCount.toLocaleString('en-IN')}{' '}
                {isFiltered && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredRecordCount.toLocaleString('en-IN')} shown)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stats 3: Selected */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckSquare size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Selected:</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {selectedBatchIds.length} batch(es)
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 4: Doc Type */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
              <span className="font-bold uppercase text-amber-600 dark:text-amber-400">
                {docType}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stats 4: Filter Status */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Status:</span>
              <span className="font-bold uppercase text-amber-600 dark:text-amber-400">
                {isFiltered ? 'Filtered' : "Today's Batches"}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {isFiltered && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {/* Start Date */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Client Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Client
            </label>
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Clients ({clients.length})</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.clientName} ({c.clientCode})
                </option>
              ))}
            </select>
          </div>

          {/* Invoice Group Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Invoice Group
            </label>
            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Groups ({groups.length})</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.groupName}
                </option>
              ))}
            </select>
          </div>

          {/* Search Box */}
          <div className="sm:col-span-2 md:col-span-4 lg:col-span-1">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Search Query
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search batch no, group..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Multiselect Actions & Clear Controls */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <button
              onClick={handleSelectAll}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
            >
              {isAllSelected ? (
                <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              <span>{isAllSelected ? 'Deselect All' : 'Select All'}</span>
            </button>

            <button
              onClick={handleClearFilters}
              className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>

            <button
              onClick={fetchBatches}
              disabled={loading}
              className="p-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh Batches"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 pl-2">
              {selectedBatchIds.length} batch(es) selected
            </span>
          </div>

          {/* Top Reprint Action Buttons for Multiselect (4x6, 1x1, 1x4, Multi, PS) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Doc Type Selector */}
            <div className="flex items-center space-x-1.5 mr-1">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Doc:
              </span>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as InvoiceDocType)}
                className="px-2.5 py-1.5 text-xs font-bold uppercase rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
              >
                <option value="challan">Challan</option>
                <option value="invoice">Invoice</option>
              </select>
            </div>

            {/* Button 1: 4x6 Thermal Label */}
            <button
              onClick={() => handleReprintFormat(selectedBatches, 'thermal-4x6', '4x6 Thermal Label')}
              disabled={selectedBatchIds.length === 0 || Boolean(printingAction)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-black dark:bg-indigo-600 dark:hover:bg-indigo-700 active:bg-slate-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingAction?.startsWith('reprint-thermal-4x6-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Printer className="h-4 w-4" />
              )}
              <span>4x6 Thermal ({selectedBatchIds.length})</span>
            </button>

            {/* Button 2: 1x1 Thermal Label */}
            <button
              onClick={() => handleReprintFormat(selectedBatches, '1x1', '1x1 Thermal Label')}
              disabled={selectedBatchIds.length === 0 || Boolean(printingAction)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingAction?.startsWith('reprint-1x1-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Tag className="h-4 w-4" />
              )}
              <span>1x1 Label ({selectedBatchIds.length})</span>
            </button>

            {/* Button 3: 1x4 Sheet Format */}
            <button
              onClick={() => handleReprintFormat(selectedBatches, '1x4', '1x4 Sheet Format')}
              disabled={selectedBatchIds.length === 0 || Boolean(printingAction)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingAction?.startsWith('reprint-1x4-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Grid className="h-4 w-4" />
              )}
              <span>1x4 Sheet ({selectedBatchIds.length})</span>
            </button>

            {/* Button 4: Multi-Item PDF */}
            <button
              onClick={() => handleReprintFormat(selectedBatches, 'multi', 'Multi-item PDF')}
              disabled={selectedBatchIds.length === 0 || Boolean(printingAction)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 active:bg-purple-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingAction?.startsWith('reprint-multi-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Layers className="h-4 w-4" />
              )}
              <span>Multi-item ({selectedBatchIds.length})</span>
            </button>

            {/* Button 5: PS (Packing Slip) */}
            <button
              onClick={() => handlePrintPackingSlip(selectedBatches)}
              disabled={selectedBatchIds.length === 0 || Boolean(printingAction)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingAction?.startsWith('ps-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>PS ({selectedBatchIds.length})</span>
            </button>

            {/* Button 6: Invoice List */}
            <button
              onClick={() => handleDownloadInvoiceList(selectedBatches)}
              disabled={selectedBatchIds.length === 0 || Boolean(printingAction)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 active:bg-teal-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Download Invoice List Excel for selected batch(es)"
            >
              {printingAction?.startsWith('invoice-list-') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              <span>Invoice List ({selectedBatchIds.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABLE DATA SECTION (MATCHING DOWNLOAD-LIST & PRINT-INVOICE DESIGN) */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <Loader2 className="h-9 w-9 animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-semibold">Loading created invoice batches...</p>
            <p className="text-xs text-slate-400 mt-1">Retrieving historical print batches from gateway</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-red-500">
            <AlertTriangle className="h-10 w-10 text-red-500 mb-2" />
            <p className="text-sm font-semibold">{error}</p>
            <button
              onClick={fetchBatches}
              className="mt-3 px-4 py-2 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : batches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 mb-4">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              No Created Batches Found
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
              Batches will be logged here once invoices are printed for the first time.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={fetchBatches}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Check for New Batches</span>
              </button>
            </div>
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
            <AlertCircle className="h-10 w-10 text-slate-400 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No invoice batches match your filter criteria
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try adjusting your date range, client, group, or search query.
            </p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-3 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                  <th className="py-3 px-3 w-12 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3 w-14 text-center">#</th>
                  <th className="py-3 px-3 font-semibold uppercase">Batch Number</th>
                  <th className="py-3 px-3 font-semibold uppercase">Invoice Group</th>
                  <th className="py-3 px-3 font-semibold uppercase">Client</th>
                  <th className="py-3 px-3 w-28 text-center font-semibold uppercase">Records</th>
                  <th className="py-3 px-3 w-40 text-center font-semibold uppercase">Created At</th>
                  <th className="py-3 px-3 text-right font-semibold uppercase">Reprint Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {paginatedBatches.map((batch, idx) => {
                  const rowKey = `${batch.batchId}_${batch.groupId || idx}`;
                  const isSelected = selectedBatchIds.includes(batch.batchId);
                  const serialNumber = itemsPerPage === 'ALL' ? idx + 1 : (currentPage - 1) * itemsPerPage + idx + 1;

                  return (
                    <tr
                      key={rowKey}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-blue-50/50 dark:bg-slate-800/60' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectBatch(batch.batchId)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Serial Number */}
                      <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                        {serialNumber}
                      </td>

                      {/* Batch Number */}
                      <td className="py-3 px-3">
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {batch.batchNo}
                        </span>
                      </td>

                      {/* Invoice Group */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {batch.groupName}
                        </div>
                      </td>

                      {/* Client Name */}
                      <td className="py-3 px-3">
                        <div className="text-slate-700 dark:text-slate-300 font-medium">
                          {batch.clientName}
                        </div>
                      </td>

                      {/* Record Count */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded-full border border-emerald-200 dark:border-emerald-800">
                          {batch.recordCount} Invoices
                        </span>
                      </td>

                      {/* Created At */}
                      <td className="py-3 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                        {batch.createdAt ? new Date(batch.createdAt).toLocaleString('en-IN') : 'N/A'}
                      </td>

                      {/* Per-Row Action Buttons */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {/* 4x6 Thermal */}
                          <button
                            onClick={() => handleReprintFormat([batch], 'thermal-4x6', '4x6 Thermal Label')}
                            disabled={Boolean(printingAction)}
                            className="px-2 py-1 text-[11px] font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                            title="Reprint 4x6 Thermal Label"
                          >
                            4x6
                          </button>

                          {/* 1x1 Label */}
                          <button
                            onClick={() => handleReprintFormat([batch], '1x1', '1x1 Thermal Label')}
                            disabled={Boolean(printingAction)}
                            className="px-2 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                            title="Reprint 1x1 Thermal Label"
                          >
                            1x1
                          </button>

                          {/* 1x4 Sheet */}
                          <button
                            onClick={() => handleReprintFormat([batch], '1x4', '1x4 Sheet Format')}
                            disabled={Boolean(printingAction)}
                            className="px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer"
                            title="Reprint 1x4 Sheet Format"
                          >
                            1x4
                          </button>

                          {/* Multi-item */}
                          <button
                            onClick={() => handleReprintFormat([batch], 'multi', 'Multi-item PDF')}
                            disabled={Boolean(printingAction)}
                            className="px-2 py-1 text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded border border-purple-200 dark:border-purple-800 transition-colors cursor-pointer"
                            title="Reprint Multi-item PDF"
                          >
                            Multi
                          </button>

                          {/* PS (Packing Slip) */}
                          <button
                            onClick={() => handlePrintPackingSlip([batch])}
                            disabled={Boolean(printingAction)}
                            className="px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded border border-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
                            title="Print PS (Packing Slip)"
                          >
                            PS
                          </button>

                          {/* Invoice List */}
                          <button
                            onClick={() => handleDownloadInvoiceList([batch])}
                            disabled={Boolean(printingAction)}
                            className="px-2 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/30 hover:bg-teal-100 dark:hover:bg-teal-900/50 rounded border border-teal-200 dark:border-teal-800 transition-colors cursor-pointer"
                            title="Download Invoice List Excel for this batch"
                          >
                            {printingAction === `invoice-list-${batch.batchId}` ? (
                              <Loader2 className="h-3 w-3 animate-spin inline mr-0.5" />
                            ) : null}
                            Invoice List
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {filteredBatches.length > 0 && (
                <tfoot className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/80 font-bold">
                  <tr>
                    <td
                      colSpan={5}
                      className="py-3 px-4 text-right text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 font-extrabold"
                    >
                      <span>Total Records</span>
                      <span className="ml-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 normal-case">
                        ({filteredBatches.length} {filteredBatches.length === 1 ? 'batch' : 'batches'}):
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded-full border border-emerald-200 dark:border-emerald-800">
                        {filteredRecordCount.toLocaleString('en-IN')} Invoices
                      </span>
                    </td>
                    <td colSpan={2} className="py-3 px-3"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {filteredBatches.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center space-x-2">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  const val = e.target.value;
                  setItemsPerPage(val === 'ALL' ? 'ALL' : Number(val));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {PER_PAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'ALL' ? 'All' : opt}
                  </option>
                ))}
              </select>
              <span>entries per page</span>
            </div>

            <div>
              Showing{' '}
              {filteredBatches.length === 0
                ? 0
                : itemsPerPage === 'ALL'
                ? 1
                : (currentPage - 1) * itemsPerPage + 1}{' '}
              to{' '}
              {itemsPerPage === 'ALL'
                ? filteredBatches.length
                : Math.min(currentPage * itemsPerPage, filteredBatches.length)}{' '}
              of {filteredBatches.length} Invoice Batches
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
