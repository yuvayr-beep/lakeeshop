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
  Package,
  Building2,
  Truck,
  X,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ClientShipModePendingItem,
  InvoicePrintLayoutFormat,
  InvoiceDocType,
} from '@/types/invoicePrint';
import { invoicePrintService } from '@/services/invoicePrint.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

export default function ClientShipModePrintClient() {
  // Main Data State
  const [items, setItems] = useState<ClientShipModePendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printingFormat, setPrintingFormat] = useState<string | null>(null);

  // Multiselect state (composite key: `${clientId}___${shipMode}`)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedShipModeFilter, setSelectedShipModeFilter] = useState('ALL');
  const [docType, setDocType] = useState<InvoiceDocType>('challan');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const getItemKey = (item: { clientId: number; shipMode: string }) =>
    `${item.clientId}___${item.shipMode}`;

  // Fetch Pending Counts by Client & Ship Mode
  const fetchPendingCounts = useCallback(async () => {
    setLoading(true);
    setError('');
    console.log(
      '%c📋 [/admin/orders/print/client-shipmode] Fetching client/shipmode pending counts...',
      'color: #3b82f6; font-weight: bold;'
    );
    try {
      const data = await invoicePrintService.getClientShipModePendingCounts();
      // Filter requirement: Display ONLY items having pendingCount > 0
      const filtered = (data || []).filter((item) => (item.pendingCount || 0) > 0);
      setItems(filtered);

      // Clear selection of items no longer present
      const validKeys = new Set(filtered.map(getItemKey));
      setSelectedKeys((prev) => prev.filter((k) => validKeys.has(k)));
    } catch (err: any) {
      console.error('Failed to fetch client & shipmode pending counts:', err);
      setError('Failed to load pending counts. Please check backend connection.');
      toast.error('Failed to load pending counts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPendingCounts();
  }, [fetchPendingCounts]);

  // Unique ship modes for dropdown
  const availableShipModes = useMemo(() => {
    const modes = new Set<string>();
    items.forEach((item) => {
      if (item.shipMode) modes.add(item.shipMode);
    });
    return Array.from(modes).sort();
  }, [items]);

  // Search & Filtered Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Ship Mode Filter
      if (selectedShipModeFilter !== 'ALL' && item.shipMode !== selectedShipModeFilter) {
        return false;
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = item.clientName?.toLowerCase().includes(q);
        const matchId = String(item.clientId).includes(q);
        const matchMode = item.shipMode?.toLowerCase().includes(q);
        const matchCount = String(item.pendingCount).includes(q);
        if (!matchName && !matchId && !matchMode && !matchCount) {
          return false;
        }
      }

      return true;
    });
  }, [items, searchQuery, selectedShipModeFilter]);

  // Total Pending Invoices across all items
  const totalAllPendingInvoices = useMemo(() => {
    return items.reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [items]);

  // Total Pending Invoices across filtered items
  const filteredPendingInvoices = useMemo(() => {
    return filteredItems.reduce((acc, item) => acc + (item.pendingCount || 0), 0);
  }, [filteredItems]);

  const isFiltered = searchQuery.trim() !== '' || selectedShipModeFilter !== 'ALL';

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, currentPage, itemsPerPage]);

  // Multiselect toggle handlers
  const handleToggleSelectItem = (item: ClientShipModePendingItem) => {
    const key = getItemKey(item);
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const isAllSelected = useMemo(() => {
    if (filteredItems.length === 0) return false;
    return filteredItems.every((item) => selectedKeys.includes(getItemKey(item)));
  }, [filteredItems, selectedKeys]);

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(filteredItems.map(getItemKey));
    }
  };

  // Selected items objects
  const selectedItems = useMemo(() => {
    const keySet = new Set(selectedKeys);
    return items.filter((item) => keySet.has(getItemKey(item)));
  }, [items, selectedKeys]);

  // Handle Print Action (Single item or Multiselect)
  const handlePrint = async (
    itemsToPrint: { clientId: number; shipMode: string }[],
    format: InvoicePrintLayoutFormat,
    labelDescription: string
  ) => {
    if (itemsToPrint.length === 0) {
      toast.warning('Please select at least one Client & Ship Mode to print');
      return;
    }

    const printKeys = itemsToPrint.map(getItemKey).join(',');
    console.log('%c===================================================', 'color: #6366f1; font-weight: bold;');
    console.log(
      `%c🖨️ [/admin/orders/print/client-shipmode] Triggering Print: ${labelDescription}`,
      'color: #6366f1; font-weight: bold; font-size: 13px;'
    );
    console.log('Action Parameters:', {
      items: itemsToPrint,
      format,
      docType,
      labelDescription,
    });
    console.log('%c===================================================', 'color: #6366f1; font-weight: bold;');

    const labelSummary =
      itemsToPrint.length === 1
        ? `Client #${itemsToPrint[0].clientId} (${itemsToPrint[0].shipMode})`
        : `${itemsToPrint.length} Client/Modes`;

    const toastId = toast.loading(`Generating ${labelDescription} for ${labelSummary}...`);
    setPrintingFormat(`${format}-${printKeys}`);

    try {
      await invoicePrintService.printClientShipModeInvoices(itemsToPrint, format, docType);
      console.log(
        `%c🎉 [/admin/orders/print/client-shipmode] ${labelDescription} generated successfully!`,
        'color: #10b981; font-weight: bold;'
      );
      toast.success(`${labelDescription} generated successfully!`, { id: toastId });
      // Re-fetch pending counts since printed items transition out of pending
      fetchPendingCounts();
    } catch (err: any) {
      console.error(
        `%c❌ [/admin/orders/print/client-shipmode] ${labelDescription} Print failed:`,
        'color: #ef4444; font-weight: bold;',
        err
      );
      const msg = err?.response?.data?.message || err?.message || 'Failed to print invoices';
      toast.error(msg, { id: toastId });
    } finally {
      setPrintingFormat(null);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Client & Ship Mode
              </h3>
            </div>

            {/* Stats 1: Invoices */}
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

            {/* Stats 2: Client & Modes */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Client/Modes:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {items.length}{' '}
                {isFiltered && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredItems.length} shown)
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
                {selectedKeys.length} selected
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stats 4: Doc Format Type */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
              <span className="font-bold uppercase text-amber-600 dark:text-amber-400">
                {docType}
              </span>
            </div>

            {/* Clear Filters Button */}
            {isFiltered && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedShipModeFilter('ALL');
                  }}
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
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by client name, client ID, or ship mode..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-colors"
            />
          </div>

          {/* Ship Mode Filter Dropdown */}
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Ship Mode:
            </span>
            <select
              value={selectedShipModeFilter}
              onChange={(e) => {
                setSelectedShipModeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Modes</option>
              {availableShipModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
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
              <span>{isAllSelected ? 'Deselect All' : 'Select All'}</span>
            </button>

            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {selectedKeys.length} selected for bulk print
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Button 1: 1x1 Thermal Label */}
            <button
              onClick={() => handlePrint(selectedItems, '1x1', '1x1 Thermal Label')}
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
              onClick={() => handlePrint(selectedItems, '1x4', '1x4 Sheet Format')}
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
              onClick={() => handlePrint(selectedItems, 'multi', 'Multi-Item Packing Slip')}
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
              onClick={() => handlePrint(selectedItems, 'thermal-4x6', '4x6 Thermal Label')}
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
      {/* TABLE DATA SECTION */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <Loader2 className="h-9 w-9 animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-semibold">Loading pending client & ship mode counts...</p>
            <p className="text-xs text-slate-400 mt-1">Retrieving pending counts from gateway</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-red-500">
            <AlertTriangle className="h-10 w-10 text-red-500 mb-2" />
            <p className="text-sm font-semibold">{error}</p>
            <button
              onClick={fetchPendingCounts}
              className="mt-3 px-4 py-2 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-8">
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
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
            <AlertCircle className="h-10 w-10 text-slate-400 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No records match your search query or filter
            </p>
            <p className="text-xs text-slate-400 mt-1">Try adjusting or clearing your filters.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedShipModeFilter('ALL');
              }}
              className="mt-3 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Clear filters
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
                  <th className="py-3 px-3 w-16 text-center">#</th>
                  <th className="py-3 px-3 font-semibold uppercase">Client</th>
                  <th className="py-3 px-3 w-36 text-center font-semibold uppercase">Ship Mode</th>
                  <th className="py-3 px-3 w-40 text-center font-semibold uppercase">
                    Pending Count
                  </th>
                  <th className="py-3 px-3 text-right font-semibold uppercase min-w-[390px]">
                    Print Actions (Per Row)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {paginatedItems.map((item, idx) => {
                  const itemKey = getItemKey(item);
                  const isSelected = selectedKeys.includes(itemKey);
                  const serialNumber = (currentPage - 1) * itemsPerPage + idx + 1;
                  const rowPrintKey = `${item.clientId}___${item.shipMode}`;

                  return (
                    <tr
                      key={itemKey}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-blue-50/50 dark:bg-slate-800/60' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectItem(item)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Serial Number */}
                      <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                        {serialNumber}
                      </td>

                      {/* Client Name */}
                      <td className="py-3 px-3">
                        <div
                          className="font-semibold text-slate-900 dark:text-white"
                          title={`Client ID: ${item.clientId}`}
                        >
                          {item.clientName}
                        </div>
                      </td>

                      {/* Ship Mode */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <Truck size={12} className="mr-1 inline" />
                          {item.shipMode}
                        </span>
                      </td>

                      {/* Pending Count */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center justify-center min-w-[28px] px-2.5 py-1 text-xs font-bold font-mono rounded-full border ${
                            item.pendingCount > 0
                              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800'
                              : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {item.pendingCount}
                        </span>
                      </td>

                      {/* Row Print Buttons */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          {/* 1x1 Thermal Label */}
                          <button
                            onClick={() =>
                              handlePrint(
                                [{ clientId: item.clientId, shipMode: item.shipMode }],
                                '1x1',
                                '1x1 Thermal Label'
                              )
                            }
                            disabled={Boolean(printingFormat)}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800 transition-colors disabled:opacity-40"
                            title="Print 1x1 Thermal Label (4x6 format)"
                          >
                            <Tag className="h-3.5 w-3.5" />
                            <span>1x1 Label</span>
                          </button>

                          {/* 1x4 Sheet Format */}
                          <button
                            onClick={() =>
                              handlePrint(
                                [{ clientId: item.clientId, shipMode: item.shipMode }],
                                '1x4',
                                '1x4 Sheet Format'
                              )
                            }
                            disabled={Boolean(printingFormat)}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-40"
                            title="Print 1x4 Sheet Format (4 invoices per sheet)"
                          >
                            <Grid className="h-3.5 w-3.5" />
                            <span>1x4 Sheet</span>
                          </button>

                          {/* Multi-Item Packing Slip */}
                          <button
                            onClick={() =>
                              handlePrint(
                                [{ clientId: item.clientId, shipMode: item.shipMode }],
                                'multi',
                                'Multi-Item Packing Slip'
                              )
                            }
                            disabled={Boolean(printingFormat)}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-40"
                            title="Print Multi-Item Consolidated Packing Slip"
                          >
                            {printingFormat === `multi-${rowPrintKey}` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                            <span>Multi Slip</span>
                          </button>

                          {/* 4x6 Zebra Industrial Thermal Label */}
                          <button
                            onClick={() =>
                              handlePrint(
                                [{ clientId: item.clientId, shipMode: item.shipMode }],
                                'thermal-4x6',
                                '4x6 Thermal Label'
                              )
                            }
                            disabled={Boolean(printingFormat)}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200 dark:border-amber-800 transition-colors disabled:opacity-40"
                            title="Print 4x6 Zebra Industrial Thermal Label PDF"
                          >
                            {printingFormat === `thermal-4x6-${rowPrintKey}` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Printer className="h-3.5 w-3.5" />
                            )}
                            <span>4x6 Thermal</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60">
                  <td colSpan={4} className="py-3 px-3 text-right text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 font-extrabold">
                    Total:
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span className="inline-flex items-center justify-center min-w-[32px] px-3 py-1 text-xs font-bold font-mono rounded-full border text-emerald-800 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-900/60 border-emerald-300 dark:border-emerald-700 shadow-2xs">
                      {filteredPendingInvoices}
                    </span>
                  </td>
                  <td className="py-3 px-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {filteredItems.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center space-x-2">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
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
              Showing {filteredItems.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredItems.length)} of {filteredItems.length}{' '}
              Client & Ship Mode entries
            </div>

            <div className="flex items-center space-x-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 py-1 font-bold">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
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
