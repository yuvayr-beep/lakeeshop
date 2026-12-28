'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  History,
  Search,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Eye,
  Calendar,
  Layers,
  Package,
  User,
  Clock,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Filter,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { InvoiceListBatchItem } from '@/types/invoiceList';
import { invoiceListService } from '@/services/invoiceList.service';
import { InvoiceListNavTabs } from '../../components/InvoiceListNavTabs';
import { BatchOrdersModal } from '../../components/BatchOrdersModal';

export const ListReportClient: React.FC = () => {
  // Date filters (defaults: last 30 days)
  const today = useMemo(() => new Date(), []);
  const defaultEndDate = useMemo(() => today.toISOString().split('T')[0], [today]);
  const defaultStartDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  }, []);

  const [startDate, setStartDate] = useState<string>(defaultStartDate);
  const [endDate, setEndDate] = useState<string>(defaultEndDate);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Data & Loading States
  const [batches, setBatches] = useState<InvoiceListBatchItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloadingBatchId, setDownloadingBatchId] = useState<number | null>(null);
  const [copiedBatchId, setCopiedBatchId] = useState<number | null>(null);

  // Modal View States
  const [selectedBatch, setSelectedBatch] = useState<InvoiceListBatchItem | null>(null);
  const [showOrdersModal, setShowOrdersModal] = useState<boolean>(false);

  // Pagination States
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // Fetch Batches
  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const data = await invoiceListService.getInvoiceListBatches({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setBatches(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to load invoice list batches:', err);
      toast.error('Failed to load invoice list batch history.');
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  // Quick Date Range Handlers
  const handleSetQuickDate = (days: number | 'today' | 'month') => {
    const end = new Date().toISOString().split('T')[0];
    let start = end;

    if (days === 'today') {
      start = end;
    } else if (days === 'month') {
      const d = new Date();
      d.setDate(1);
      start = d.toISOString().split('T')[0];
    } else if (typeof days === 'number') {
      const d = new Date();
      d.setDate(d.getDate() - days);
      start = d.toISOString().split('T')[0];
    }

    setStartDate(start);
    setEndDate(end);
  };

  // Re-download Batch Excel Action
  const handleRedownloadExcel = async (batch: InvoiceListBatchItem) => {
    setDownloadingBatchId(batch.batchId);
    try {
      const filename = await invoiceListService.downloadBatchExcel(
        batch.batchId,
        batch.batchNo
      );
      toast.success(`Downloaded: ${filename}`);
    } catch (err: any) {
      console.error('Re-download error:', err);
      toast.error(err.message || 'Failed to download batch Excel.');
    } finally {
      setDownloadingBatchId(null);
    }
  };

  // Copy Batch Number
  const handleCopyBatchNo = (batch: InvoiceListBatchItem) => {
    navigator.clipboard.writeText(batch.batchNo);
    setCopiedBatchId(batch.batchId);
    setTimeout(() => setCopiedBatchId(null), 2000);
    toast.success(`Copied: ${batch.batchNo}`);
  };

  // Filtered Batches
  const filteredBatches = useMemo(() => {
    if (!searchQuery.trim()) return batches;
    const q = searchQuery.toLowerCase().trim();
    return batches.filter((b) => {
      return (
        b.batchNo?.toLowerCase().includes(q) ||
        b.createdByName?.toLowerCase().includes(q) ||
        b.batchStatus?.toLowerCase().includes(q) ||
        String(b.batchId).includes(q)
      );
    });
  }, [batches, searchQuery]);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, pageSize]);

  // Paginated Batches
  const totalPages = Math.ceil(filteredBatches.length / pageSize) || 1;
  const paginatedBatches = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBatches.slice(start, start + pageSize);
  }, [filteredBatches, currentPage, pageSize]);

  // Summary Metrics
  const totalOrdersBatched = useMemo(() => {
    return batches.reduce((sum, b) => sum + (b.recordCount || 0), 0);
  }, [batches]);

  const avgOrdersPerBatch = useMemo(() => {
    if (batches.length === 0) return 0;
    return Math.round(totalOrdersBatched / batches.length);
  }, [batches, totalOrdersBatched]);

  const isFiltered =
    searchQuery.trim() !== '' ||
    startDate !== defaultStartDate ||
    endDate !== defaultEndDate;

  const handleResetFilters = () => {
    setSearchQuery('');
    setStartDate(defaultStartDate);
    setEndDate(defaultEndDate);
  };

  return (
    <div className="space-y-4">
      {/* Navigation Tabs */}
      <InvoiceListNavTabs batchCount={batches.length} />

      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-red-600 dark:text-red-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Batch Reports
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
                    (generated)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stats 2: Total Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Orders:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {totalOrdersBatched.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stats 3: Avg. Size */}
            <div className="flex items-center gap-1.5 shrink-0">
              <History size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg. Size:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {avgOrdersPerBatch} orders
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stats 4: Latest Batch */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Latest Batch:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400 font-mono">
                {batches[0]?.batchNo || 'None'}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {isFiltered && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Start Date */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          {/* End Date */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          {/* Quick Date Pills */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleSetQuickDate('today')}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-all cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleSetQuickDate(7)}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-all cursor-pointer"
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => handleSetQuickDate(30)}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-all cursor-pointer"
            >
              30 Days
            </button>
            <button
              type="button"
              onClick={() => handleSetQuickDate('month')}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-all cursor-pointer"
            >
              This Month
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search batch no, user..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Refresh Action Button */}
          <button
            type="button"
            onClick={fetchBatches}
            disabled={loading}
            className="flex items-center justify-center h-8 w-8 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs shrink-0 cursor-pointer"
            title="Refresh batch list"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABLE DATA SECTION */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">

        {/* Table Area */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-semibold">Loading batch history...</p>
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
            <AlertCircle className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No batches found in the selected date range
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try selecting a wider date range or clearing your search.
            </p>
            <button
              type="button"
              onClick={() => handleSetQuickDate(60)}
              className="mt-3 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Expand to Last 60 Days
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                  <th className="px-4 py-3 font-semibold uppercase text-center w-12">#</th>
                  <th className="px-4 py-3 font-semibold uppercase">BATCH NO</th>
                  <th className="px-4 py-3 font-semibold uppercase text-center">RECORD COUNT</th>
                  <th className="px-4 py-3 font-semibold uppercase">STATUS</th>
                  <th className="px-4 py-3 font-semibold uppercase">DOWNLOADED BY</th>
                  <th className="px-4 py-3 font-semibold uppercase">CREATED AT</th>
                  <th className="px-4 py-3 font-semibold uppercase text-right w-48">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {paginatedBatches.map((batch, idx) => {
                  const seq = (currentPage - 1) * pageSize + idx + 1;
                  const isCopied = copiedBatchId === batch.batchId;
                  const isDownloading = downloadingBatchId === batch.batchId;

                  return (
                    <tr
                      key={batch.batchId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Seq */}
                      <td className="px-4 py-3 text-center font-mono text-slate-400 text-[11px]">
                        {seq}
                      </td>

                      {/* Batch No */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                            {batch.batchNo}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyBatchNo(batch)}
                            className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer"
                            title="Copy batch number"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          ID: #{batch.batchId}
                        </div>
                      </td>

                      {/* Record Count */}
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/80 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300 font-mono">
                          <Package className="h-3 w-3" />
                          <span>{batch.recordCount} Orders</span>
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300/60 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          <span>{batch.batchStatus || 'COMPLETED'}</span>
                        </span>
                      </td>

                      {/* Downloaded By */}
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{batch.createdByName || `User #${batch.createdBy || 'System'}`}</span>
                        </div>
                      </td>

                      {/* Created At */}
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {batch.createdAt ? (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {new Date(batch.createdAt).toLocaleDateString()}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {new Date(batch.createdAt).toLocaleTimeString()}
                            </div>
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBatch(batch);
                              setShowOrdersModal(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                            title="Inspect orders included in this batch"
                          >
                            <Eye className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            <span>View Orders</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRedownloadExcel(batch)}
                            disabled={isDownloading}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 dark:bg-blue-950/80 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 px-2.5 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 transition-colors disabled:opacity-50 cursor-pointer"
                            title="Re-download original Excel picking sheet"
                          >
                            {isDownloading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">Excel</span>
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

        {/* Pagination Controls */}
        {filteredBatches.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-3">
              <span>
                Showing <strong className="font-semibold text-slate-900 dark:text-white">{(currentPage - 1) * pageSize + 1}</strong> to{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {Math.min(currentPage * pageSize, filteredBatches.length)}
                </strong>{' '}
                of <strong className="font-semibold text-slate-900 dark:text-white">{filteredBatches.length}</strong> batches
              </span>

              <div className="flex items-center gap-1.5 ml-2">
                <span className="text-[11px]">Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 py-1 font-semibold text-slate-800 dark:text-slate-200">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Orders in Batch Modal */}
      <BatchOrdersModal
        isOpen={showOrdersModal}
        onClose={() => setShowOrdersModal(false)}
        batch={selectedBatch}
      />
    </div>
  );
};
