'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  Filter,
  Download,
  Calendar,
  RefreshCw,
  Loader2,
  FileSpreadsheet,
  Package,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import {
  alternateStockAssignService,
  OrderExecutionDetailDto,
  AlternateExecutionsQueryParams,
} from '@/services/alternateStockAssign.service';
import { toast } from 'sonner';

export default function AlternateHistoryTab() {
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [executions, setExecutions] = useState<OrderExecutionDetailDto[]>([]);

  // Filter states
  const [stockAssignDateFrom, setStockAssignDateFrom] = useState<string>('');
  const [stockAssignDateTo, setStockAssignDateTo] = useState<string>('');
  const [orderDateFrom, setOrderDateFrom] = useState<string>('');
  const [orderDateTo, setOrderDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 20;

  // Fetch executions
  const fetchExecutions = useCallback(async () => {
    setLoading(true);
    try {
      const params: AlternateExecutionsQueryParams = {
        isAlternate: true,
        stockAssignDateFrom: stockAssignDateFrom || undefined,
        stockAssignDateTo: stockAssignDateTo || undefined,
        orderDateFrom: orderDateFrom || undefined,
        orderDateTo: orderDateTo || undefined,
      };

      const data = await alternateStockAssignService.getAlternateExecutions(params);
      setExecutions(data || []);
      setCurrentPage(1);

      if (!data || data.length === 0) {
        toast.info('No alternate execution records found for the selected criteria.');
      }
    } catch (err: any) {
      console.error('Failed to load alternate executions:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to fetch alternate executions.'
      );
      setExecutions([]);
    } finally {
      setLoading(false);
    }
  }, [stockAssignDateFrom, stockAssignDateTo, orderDateFrom, orderDateTo]);

  // Initial load
  useEffect(() => {
    fetchExecutions();
  }, [fetchExecutions]);

  // Download Excel
  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    const toastId = toast.loading('Generating alternate executions Excel report...');
    try {
      const params: AlternateExecutionsQueryParams = {
        isAlternate: true,
        stockAssignDateFrom: stockAssignDateFrom || undefined,
        stockAssignDateTo: stockAssignDateTo || undefined,
        orderDateFrom: orderDateFrom || undefined,
        orderDateTo: orderDateTo || undefined,
      };
      await alternateStockAssignService.downloadAlternateExecutionsExcel(params);
      toast.success('Excel report downloaded successfully.', { id: toastId });
    } catch (err: any) {
      console.error('Excel export error:', err);
      toast.error('Failed to download Excel report.', { id: toastId });
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Filtered list by search query
  const filteredExecutions = useMemo(() => {
    if (!searchQuery.trim()) return executions;
    const q = searchQuery.toLowerCase().trim();
    return executions.filter((item) => {
      const searchable = [
        item.executionRefNo,
        item.clientOrderNo,
        item.customerName,
        item.originalProductCode,
        item.originalProductName,
        item.alternateProductCode,
        item.alternateProductName,
        item.packRefNo,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [executions, searchQuery]);

  // Paginated items
  const totalPages = Math.ceil(filteredExecutions.length / itemsPerPage) || 1;
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredExecutions.slice(start, start + itemsPerPage);
  }, [filteredExecutions, currentPage]);

  return (
    <div className="space-y-6">
      {/* FILTER & EXPORT HEADER CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Filter Alternate Execution Records
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Query past orders where substitute SKUs were assigned, inspect pack reference numbers, and export to Excel.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {downloadingExcel ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={14} />
              )}
              <span>Export Excel Report</span>
            </button>
          </div>
        </div>

        {/* Filter controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Stock Assign Date From
            </label>
            <input
              type="date"
              value={stockAssignDateFrom}
              onChange={(e) => setStockAssignDateFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Stock Assign Date To
            </label>
            <input
              type="date"
              value={stockAssignDateTo}
              onChange={(e) => setStockAssignDateTo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Order Date From
            </label>
            <input
              type="date"
              value={orderDateFrom}
              onChange={(e) => setOrderDateFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Order Date To
            </label>
            <input
              type="date"
              value={orderDateTo}
              onChange={(e) => setOrderDateTo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Action button row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="relative w-64 sm:w-80">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by SKU, Order Ref, Customer..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white transition-all focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {(stockAssignDateFrom || stockAssignDateTo || orderDateFrom || orderDateTo || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setStockAssignDateFrom('');
                  setStockAssignDateTo('');
                  setOrderDateFrom('');
                  setOrderDateTo('');
                  setSearchQuery('');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}

            <button
              type="button"
              onClick={fetchExecutions}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              <span>Apply Filters</span>
            </button>
          </div>
        </div>
      </div>

      {/* DATA TABLE */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Alternate Orders Log ({filteredExecutions.length} Total Records)
          </span>
          <span className="text-slate-500 font-mono text-[11px]">
            Page {currentPage} of {totalPages}
          </span>
        </div>

        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-700/60">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Execution Ref No</th>
                  <th className="py-2.5 px-3">Client Order No</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Original Product</th>
                  <th className="py-2.5 px-3">Alternate Assigned SKU</th>
                  <th className="py-2.5 px-3">Pack Ref No</th>
                  <th className="py-2.5 px-3">Assign Date</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <Loader2 size={24} className="animate-spin mx-auto mb-2 text-blue-600" />
                      Loading alternate orders stream...
                    </td>
                  </tr>
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      No alternate order records found.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((item, idx) => (
                    <tr
                      key={item.executionRefNo || idx}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                        {(currentPage - 1) * itemsPerPage + idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {item.executionRefNo}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {item.clientOrderNo || 'N/A'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {item.customerName || 'N/A'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                          {item.originalProductName || 'Original Product'}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {item.originalProductCode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[11px]">
                          <Shuffle size={11} className="text-amber-600" />
                          {item.alternateProductCode || item.alternateProductName || 'Alternate SKU'}
                        </span>
                        {item.alternateProductName && item.alternateProductCode && (
                          <span className="block text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">
                            {item.alternateProductName}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        {item.packRefNo ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 font-bold">
                            <Package size={11} />
                            {item.packRefNo}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">None</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        {item.stockAssignDate
                          ? new Date(item.stockAssignDate).toLocaleDateString()
                          : 'N/A'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          ASSIGNED
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredExecutions.length)} of{' '}
              {filteredExecutions.length} records
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-3 py-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
