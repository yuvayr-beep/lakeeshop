'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  History,
  FileText,
  FileSpreadsheet,
  Printer,
  Search,
  Filter,
  RefreshCw,
  Loader2,
  Calendar,
  Building2,
  Layers,
  ChevronLeft,
  ChevronRight,
  Eye,
  Download,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Tag,
  Package,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoiceBatchItem,
  InvoiceBatchFilterParams,
} from '@/types/invoicePrint';
import {
  InvoiceListBatchItem,
  InvoiceListBatchFilterParams,
  InvoiceListPreviewDto,
} from '@/types/invoiceList';
import { ClientItem, InvoiceGroup } from '@/types/invoiceGroup';
import { batchesHistoryService } from '@/services/batchesHistory.service';
import { invoiceGroupService } from '@/services/invoiceGroup.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

export default function BatchesHistoryClient() {
  // Active Tab: 'PRINT_BATCHES' vs 'LIST_BATCHES'
  const [activeTab, setActiveTab] = useState<'PRINT_BATCHES' | 'LIST_BATCHES'>('PRINT_BATCHES');

  // Print Batches State (Endpoint 5.1 & 5.2)
  const [printBatches, setPrintBatches] = useState<InvoiceBatchItem[]>([]);
  const [loadingPrint, setLoadingPrint] = useState(false);
  const [startDatePrint, setStartDatePrint] = useState('');
  const [endDatePrint, setEndDatePrint] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL');
  const [searchPrint, setSearchPrint] = useState('');

  // Invoice List Batches State (Endpoints 5.3, 5.4, 5.5)
  const [listBatches, setListBatches] = useState<InvoiceListBatchItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [startDateList, setStartDateList] = useState('');
  const [endDateList, setEndDateList] = useState('');
  const [searchList, setSearchList] = useState('');

  // Dropdown Lookups
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [groups, setGroups] = useState<InvoiceGroup[]>([]);

  // Action Loading States
  const [downloadingPsId, setDownloadingPsId] = useState<number | null>(null);
  const [downloadingExcelId, setDownloadingExcelId] = useState<number | null>(null);

  // View Orders Modal State (Endpoint 5.4)
  const [viewingBatch, setViewingBatch] = useState<InvoiceListBatchItem | null>(null);
  const [batchOrders, setBatchOrders] = useState<InvoiceListPreviewDto[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [modalSearch, setModalSearch] = useState('');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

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
      console.warn('Failed to load lookups:', err);
    }
  }, []);

  // Fetch Print Batches (Endpoint 5.1)
  const fetchPrintBatches = useCallback(async () => {
    setLoadingPrint(true);
    try {
      const params: InvoiceBatchFilterParams = {};
      if (startDatePrint) params.startDate = startDatePrint;
      if (endDatePrint) params.endDate = endDatePrint;
      if (selectedGroupId && selectedGroupId !== 'ALL') params.groupId = selectedGroupId;
      if (selectedClientId && selectedClientId !== 'ALL') params.clientId = selectedClientId;

      const data = await batchesHistoryService.getPrintBatches(params);
      setPrintBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch print batches:', err);
      toast.error('Failed to load print batches history');
    } finally {
      setLoadingPrint(false);
    }
  }, [startDatePrint, endDatePrint, selectedGroupId, selectedClientId]);

  // Fetch Invoice List Batches (Endpoint 5.3)
  const fetchListBatches = useCallback(async () => {
    setLoadingList(true);
    try {
      const filters: InvoiceListBatchFilterParams = {};
      if (startDateList) filters.startDate = startDateList;
      if (endDateList) filters.endDate = endDateList;

      const data = await batchesHistoryService.getInvoiceListBatches(filters);
      setListBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch invoice list batches:', err);
      toast.error('Failed to load invoice list batches');
    } finally {
      setLoadingList(false);
    }
  }, [startDateList, endDateList]);

  // Initial Load
  useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  useEffect(() => {
    if (activeTab === 'PRINT_BATCHES') {
      fetchPrintBatches();
    } else {
      fetchListBatches();
    }
    setCurrentPage(1);
  }, [activeTab, fetchPrintBatches, fetchListBatches]);

  // Handle Download Batch Packing Slips (Endpoint 5.2)
  const handleDownloadPackingSlips = async (batchId: number) => {
    setDownloadingPsId(batchId);
    const toastId = toast.loading(`Generating Packing Slips for batch #${batchId}...`);
    try {
      await batchesHistoryService.downloadBatchPackingSlips(batchId);
      toast.success(`Packing Slips downloaded for batch #${batchId}!`, { id: toastId });
    } catch (err: any) {
      console.error('Download PS error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to download packing slips';
      toast.error(msg, { id: toastId });
    } finally {
      setDownloadingPsId(null);
    }
  };

  // Handle Re-download Batch Excel (Endpoint 5.5)
  const handleDownloadBatchExcel = async (batchId: number, batchNo?: string) => {
    setDownloadingExcelId(batchId);
    const toastId = toast.loading(`Downloading Excel spreadsheet for batch #${batchNo || batchId}...`);
    try {
      const fileName = await batchesHistoryService.downloadBatchExcel(batchId, batchNo);
      toast.success(`Excel downloaded: ${fileName}`, { id: toastId });
    } catch (err: any) {
      console.error('Download Excel error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to download batch Excel';
      toast.error(msg, { id: toastId });
    } finally {
      setDownloadingExcelId(null);
    }
  };

  // Handle View Orders in Batch (Endpoint 5.4)
  const handleOpenViewOrders = async (batch: InvoiceListBatchItem) => {
    setViewingBatch(batch);
    setLoadingOrders(true);
    setModalSearch('');
    try {
      const orders = await batchesHistoryService.getOrdersByBatchId(batch.batchId);
      setBatchOrders(Array.isArray(orders) ? orders : []);
    } catch (err: any) {
      console.error('View Orders error:', err);
      toast.error('Failed to load orders for this batch');
      setBatchOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  // Filtered Print Batches
  const filteredPrintBatches = useMemo(() => {
    if (!searchPrint.trim()) return printBatches;
    const q = searchPrint.toLowerCase().trim();
    return printBatches.filter(
      (b) =>
        b.batchNo?.toLowerCase().includes(q) ||
        b.groupName?.toLowerCase().includes(q) ||
        b.clientName?.toLowerCase().includes(q) ||
        String(b.batchId).includes(q)
    );
  }, [printBatches, searchPrint]);

  // Filtered List Batches
  const filteredListBatches = useMemo(() => {
    if (!searchList.trim()) return listBatches;
    const q = searchList.toLowerCase().trim();
    return listBatches.filter(
      (b) =>
        b.batchNo?.toLowerCase().includes(q) ||
        b.batchStatus?.toLowerCase().includes(q) ||
        String(b.batchId).includes(q) ||
        (b.createdByName && b.createdByName.toLowerCase().includes(q))
    );
  }, [listBatches, searchList]);

  // Filtered Batch Orders within Modal
  const filteredBatchOrders = useMemo(() => {
    if (!modalSearch.trim()) return batchOrders;
    const q = modalSearch.toLowerCase().trim();
    return batchOrders.filter(
      (o) =>
        o.awbNumber?.toLowerCase().includes(q) ||
        o.orderRefNo?.toLowerCase().includes(q) ||
        o.packRefNo?.toLowerCase().includes(q) ||
        o.consigneeName?.toLowerCase().includes(q) ||
        o.productName?.toLowerCase().includes(q) ||
        String(o.executionId).includes(q)
    );
  }, [batchOrders, modalSearch]);

  // Tab 1 Pagination
  const totalPagesPrint = Math.max(1, Math.ceil(filteredPrintBatches.length / itemsPerPage));
  const paginatedPrintBatches = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredPrintBatches.slice(start, start + itemsPerPage);
  }, [filteredPrintBatches, currentPage, itemsPerPage]);

  // Tab 2 Pagination
  const totalPagesList = Math.max(1, Math.ceil(filteredListBatches.length / itemsPerPage));
  const paginatedListBatches = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredListBatches.slice(start, start + itemsPerPage);
  }, [filteredListBatches, currentPage, itemsPerPage]);

  // Total record counts
  const totalPrintInvoices = useMemo(
    () => printBatches.reduce((acc, b) => acc + (b.recordCount || 0), 0),
    [printBatches]
  );
  const totalListRecords = useMemo(
    () => listBatches.reduce((acc, b) => acc + (b.recordCount || 0), 0),
    [listBatches]
  );

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* VIEW SWITCHER TABS & SUMMARY STATISTICS CONTROL BAR */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Tab Navigation Buttons */}
          <div className="flex items-center space-x-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => {
                setActiveTab('PRINT_BATCHES');
                setCurrentPage(1);
              }}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'PRINT_BATCHES'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Printer size={15} />
              <span>Print Batches ({printBatches.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('LIST_BATCHES');
                setCurrentPage(1);
              }}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'LIST_BATCHES'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileSpreadsheet size={15} />
              <span>Invoice List Batches ({listBatches.length})</span>
            </button>
          </div>

          {/* Refresh Action */}
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'PRINT_BATCHES') fetchPrintBatches();
              else fetchListBatches();
            }}
            disabled={loadingPrint || loadingList}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingPrint || loadingList ? 'animate-spin text-indigo-600' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Inline Summary Metrics */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
            <Filter size={16} className="text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              {activeTab === 'PRINT_BATCHES' ? 'Print Batches Summary' : 'List Batches Summary'}
            </h3>
          </div>

          {activeTab === 'PRINT_BATCHES' ? (
            <>
              {/* Stat 1: Total Batches */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Layers size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Batches:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {printBatches.length}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 2: Total Invoices */}
              <div className="flex items-center gap-1.5 shrink-0">
                <FileText size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Invoices:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {totalPrintInvoices.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

              {/* Stat 3: Packing Slips Available */}
              <div className="flex items-center gap-1.5 shrink-0">
                <CheckCircle2 size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">With Packing Slip:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">
                  {printBatches.filter((b) => b.hasPackingSlip).length} batches
                </span>
              </div>
            </>
          ) : (
            <>
              {/* Stat 1: Total List Batches */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Layers size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">List Batches:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {listBatches.length}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 2: Total Orders Streamed */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Orders Processed:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {totalListRecords.toLocaleString('en-IN')}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: HISTORICAL PRINT BATCHES (ENDPOINTS 5.1 & 5.2) */}
      {/* =================================================================== */}
      {activeTab === 'PRINT_BATCHES' && (
        <div className="space-y-4">
          {/* Filters Bar for Print Batches */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {/* Search Box */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Search
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchPrint}
                    onChange={(e) => setSearchPrint(e.target.value)}
                    placeholder="Batch No, Client, Group..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Start Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDatePrint}
                  onChange={(e) => setStartDatePrint(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* End Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDatePrint}
                  onChange={(e) => setEndDatePrint(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Client Filter */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Client
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="ALL">All Clients</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.clientName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Invoice Group Filter */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Invoice Group
                </label>
                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="ALL">All Groups</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.groupName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Print Batches Table */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
            {loadingPrint ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-3" />
                <p className="text-sm font-semibold">Loading print batches history...</p>
              </div>
            ) : filteredPrintBatches.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
                <FileText className="h-10 w-10 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  No print batches found
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Batches will appear here once invoices are printed for the first time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                      <th className="py-3 px-3 w-14 text-center">#</th>
                      <th className="py-3 px-3 font-semibold uppercase">Batch Number</th>
                      <th className="py-3 px-3 font-semibold uppercase">Invoice Group</th>
                      <th className="py-3 px-3 font-semibold uppercase">Client Account</th>
                      <th className="py-3 px-3 w-28 text-center font-semibold uppercase">Invoices</th>
                      <th className="py-3 px-3 w-28 text-center font-semibold uppercase">Packing Slip</th>
                      <th className="py-3 px-3 w-36 text-center font-semibold uppercase">Created At</th>
                      <th className="py-3 px-3 text-right font-semibold uppercase min-w-[140px]">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {paginatedPrintBatches.map((batch, idx) => {
                      const sNo = (currentPage - 1) * itemsPerPage + idx + 1;
                      const isDownloadingThisPs = downloadingPsId === batch.batchId;

                      return (
                        <tr
                          key={batch.batchId}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                            {sNo}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                            {batch.batchNo}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                            {batch.groupName}
                          </td>
                          <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                            {batch.clientName}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800">
                              {batch.recordCount} Invoices
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {batch.hasPackingSlip ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                READY
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[11px]">None</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                            {batch.createdAt
                              ? new Date(batch.createdAt).toLocaleString('en-IN')
                              : 'N/A'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDownloadPackingSlips(batch.batchId)}
                              disabled={isDownloadingThisPs}
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-40 cursor-pointer"
                              title="Download batch packing slips (PS)"
                            >
                              {isDownloadingThisPs ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Download size={13} />
                              )}
                              <span>Packing Slips (PS)</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination for Tab 1 */}
            {filteredPrintBatches.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center space-x-2">
                  <span>Show</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
                  >
                    {PER_PAGE_OPTIONS.map((num) => (
                      <option key={num} value={num}>
                        {num}
                      </option>
                    ))}
                  </select>
                  <span>batches per page</span>
                </div>

                <div>
                  Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
                  {Math.min(currentPage * itemsPerPage, filteredPrintBatches.length)} of{' '}
                  {filteredPrintBatches.length} Print Batches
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
                    Page {currentPage} of {totalPagesPrint}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPagesPrint, p + 1))}
                    disabled={currentPage === totalPagesPrint}
                    className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: INVOICE LIST BATCHES (ENDPOINTS 5.3, 5.4, 5.5) */}
      {/* =================================================================== */}
      {activeTab === 'LIST_BATCHES' && (
        <div className="space-y-4">
          {/* Filters Bar for Invoice List Batches */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {/* Search Box */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Search
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchList}
                    onChange={(e) => setSearchList(e.target.value)}
                    placeholder="Batch No, Status, User..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Start Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDateList}
                  onChange={(e) => setStartDateList(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* End Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDateList}
                  onChange={(e) => setEndDateList(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* List Batches Table */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                <Loader2 className="h-8 w-8 animate-spin text-blue-600 mb-3" />
                <p className="text-sm font-semibold">Loading invoice list batches...</p>
              </div>
            ) : filteredListBatches.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
                <FileSpreadsheet className="h-10 w-10 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  No invoice list batches found
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Generated Excel picking batches will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                      <th className="py-3 px-3 w-14 text-center">#</th>
                      <th className="py-3 px-3 font-semibold uppercase">Batch Number</th>
                      <th className="py-3 px-3 w-28 text-center font-semibold uppercase">Orders Count</th>
                      <th className="py-3 px-3 w-28 text-center font-semibold uppercase">Batch Status</th>
                      <th className="py-3 px-3 w-36 text-center font-semibold uppercase">Created At</th>
                      <th className="py-3 px-3 font-semibold uppercase">Created By</th>
                      <th className="py-3 px-3 text-right font-semibold uppercase min-w-[200px]">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {paginatedListBatches.map((batch, idx) => {
                      const sNo = (currentPage - 1) * itemsPerPage + idx + 1;
                      const isDownloadingExcel = downloadingExcelId === batch.batchId;

                      return (
                        <tr
                          key={batch.batchId}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                            {sNo}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                            {batch.batchNo}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800">
                              {batch.recordCount} Orders
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {batch.batchStatus || 'CREATED'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                            {batch.createdAt
                              ? new Date(batch.createdAt).toLocaleString('en-IN')
                              : 'N/A'}
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                            {batch.createdByName || (batch.createdBy ? `User #${batch.createdBy}` : '-')}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* View Orders in Batch (Endpoint 5.4) */}
                              <button
                                type="button"
                                onClick={() => handleOpenViewOrders(batch)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                                title="View orders in batch"
                              >
                                <Eye size={13} />
                                <span>View Orders</span>
                              </button>

                              {/* Re-download Batch Excel (Endpoint 5.5) */}
                              <button
                                type="button"
                                onClick={() => handleDownloadBatchExcel(batch.batchId, batch.batchNo)}
                                disabled={isDownloadingExcel}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded-lg border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-40 cursor-pointer"
                                title="Re-download original batch Excel spreadsheet"
                              >
                                {isDownloadingExcel ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <FileSpreadsheet size={13} />
                                )}
                                <span>Excel</span>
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

            {/* Pagination for Tab 2 */}
            {filteredListBatches.length > 0 && (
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
                  <span>batches per page</span>
                </div>

                <div>
                  Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
                  {Math.min(currentPage * itemsPerPage, filteredListBatches.length)} of{' '}
                  {filteredListBatches.length} List Batches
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
                    Page {currentPage} of {totalPagesList}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPagesList, p + 1))}
                    disabled={currentPage === totalPagesList}
                    className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW ORDERS IN BATCH MODAL (ENDPOINT 5.4) */}
      {/* =================================================================== */}
      {viewingBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="relative w-full max-w-4xl max-h-[85vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-scaleIn">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Batch Orders: #{viewingBatch.batchNo}</span>
                    <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-mono">
                      {batchOrders.length} orders
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Inspecting orders belonging to batch ID: {viewingBatch.batchId}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBatchExcel(viewingBatch.batchId, viewingBatch.batchNo)}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded-xl border border-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet size={13} />
                  <span>Download Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingBatch(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Search Bar */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Filter by AWB, order ref, consignee, product..."
                  className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Modal Orders Table */}
            <div className="flex-1 overflow-y-auto p-4">
              {loadingOrders ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600 mb-3" />
                  <p className="text-sm font-semibold">Loading orders in batch...</p>
                </div>
              ) : filteredBatchOrders.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-xs">
                  No orders match your filter criteria.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                        <th className="py-2.5 px-3 w-12 text-center">#</th>
                        <th className="py-2.5 px-3">AWB Number</th>
                        <th className="py-2.5 px-3">Order / Pack Ref</th>
                        <th className="py-2.5 px-3">Consignee Name</th>
                        <th className="py-2.5 px-3">Product Name</th>
                        <th className="py-2.5 px-3 text-center">Qty</th>
                        <th className="py-2.5 px-3 text-center">Mode</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {filteredBatchOrders.map((order, oIdx) => (
                        <tr
                          key={`${order.executionId}-${oIdx}`}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                        >
                          <td className="py-2.5 px-3 text-center font-mono text-slate-400 text-[11px]">
                            {oIdx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">
                            {order.awbNumber || '-'}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            <div className="text-slate-900 dark:text-white font-medium">
                              {order.packRefNo || '-'}
                            </div>
                            <div className="text-[10px] text-slate-400">{order.orderRefNo}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {order.consigneeName || '-'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {order.consigneeCity || ''} {order.consigneePincode || ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                            <div className="line-clamp-1">{order.productName || 'Product'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold">
                            {order.quantity || 1}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                              {order.shipMode || 'SURFACE'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewingBatch(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
