'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Download,
  Loader2,
  Calendar,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  Copy,
  Check,
  Eye,
  FileSpreadsheet,
  PackagePlus,
  Boxes,
  Package,
  TrendingUp,
  User,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WarehousePickingBatchItem,
  WarehousePickingBatchFilterParams,
} from '@/types/warehousePicking';
import { warehousePickingService } from '@/services/warehousePicking.service';
import { BatchOrdersViewModal } from './BatchOrdersViewModal';
import { GeneratePickingModal } from './GeneratePickingModal';

export const WarehousePickingClient: React.FC = () => {
  // Date Presets
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const defaultFromDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  }, []);

  // Filter States
  const [startDate, setStartDate] = useState<string>(defaultFromDate);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Table Data & Loading States
  const [batches, setBatches] = useState<WarehousePickingBatchItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloadingBatchId, setDownloadingBatchId] = useState<string | number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Pagination for Batches
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // Modal States
  const [selectedBatchForOrders, setSelectedBatchForOrders] = useState<WarehousePickingBatchItem | null>(null);
  const [showGenerateModal, setShowGenerateModal] = useState<boolean>(false);

  // Fetch Historical Batches
  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const filters: WarehousePickingBatchFilterParams = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      const list = await warehousePickingService.getBatches(filters);
      setBatches(Array.isArray(list) ? list : []);
    } catch (err: any) {
      console.error('Failed to load warehouse picking batches:', err);
      toast.error('Failed to load picking batches.');
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  // Handle Quick Date Presets
  const handleDatePreset = (preset: 'today' | 'yesterday' | '7days' | '30days') => {
    const now = new Date();
    const end = now.toISOString().split('T')[0];

    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().split('T')[0];
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === '7days') {
      const d7 = new Date();
      d7.setDate(d7.getDate() - 7);
      setStartDate(d7.toISOString().split('T')[0]);
      setEndDate(end);
    } else if (preset === '30days') {
      const d30 = new Date();
      d30.setDate(d30.getDate() - 30);
      setStartDate(d30.toISOString().split('T')[0]);
      setEndDate(end);
    }
  };

  // Copy to clipboard
  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Re-download batch Excel
  const handleRedownloadExcel = async (batchId: string | number, batchNo?: string) => {
    setDownloadingBatchId(batchId);
    try {
      const filename = await warehousePickingService.downloadBatchExcel(batchId, batchNo);
      toast.success(`Downloaded picking sheet: ${filename}`);
    } catch (err: any) {
      console.error('Failed to download batch Excel:', err);
      toast.error(err.message || 'Failed to download picking list Excel.');
    } finally {
      setDownloadingBatchId(null);
    }
  };

  // Filtered Batches
  const filteredBatches = useMemo(() => {
    if (!searchQuery.trim()) return batches;
    const query = searchQuery.toLowerCase().trim();

    return batches.filter((b) => {
      const batchNo = String(b.batchNo || b.batchId || '').toLowerCase();
      const user = String(b.createdByName || b.createdBy || '').toLowerCase();
      const status = String(b.batchStatus || b.status || '').toLowerCase();

      return batchNo.includes(query) || user.includes(query) || status.includes(query);
    });
  }, [batches, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const totalBatches = batches.length;
    const totalOrders = batches.reduce((sum, b) => {
      const count = Number(b.recordCount ?? b.orderCount ?? b.totalOrders ?? 0);
      return sum + (isNaN(count) ? 0 : count);
    }, 0);
    const avgOrders = totalBatches > 0 ? Math.round(totalOrders / totalBatches) : 0;
    const latestBatch = batches.length > 0 ? batches[0] : null;

    return {
      totalBatches,
      totalOrders,
      avgOrders,
      latestBatch,
    };
  }, [batches]);

  // Date Formatting Helper
  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  // Pagination Slice
  const totalPages = Math.max(1, Math.ceil(filteredBatches.length / pageSize));
  const paginatedBatches = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBatches.slice(start, start + pageSize);
  }, [filteredBatches, currentPage, pageSize]);

  return (
    <div className="space-y-6 pb-12">
      {/* Filter and Action Bar (With Inline Summary Statistics) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Warehouse Picking
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Batches:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalBatches.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Orders Picked:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.totalOrders.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <TrendingUp size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Orders / Batch:</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {stats.avgOrders.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Latest Batch:</span>
              <span className="font-bold font-mono text-slate-800 dark:text-slate-100">
                {stats.latestBatch?.batchNo || stats.latestBatch?.batchId || 'None'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date Range Inputs & Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <Calendar size={15} className="text-slate-400 ml-1.5" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
              />
              <span className="text-slate-400 text-xs font-semibold px-1">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
              />
            </div>

            {/* Date Preset Buttons */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
              <button
                onClick={() => handleDatePreset('today')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
              >
                Today
              </button>
              <button
                onClick={() => handleDatePreset('yesterday')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
              >
                Yesterday
              </button>
              <button
                onClick={() => handleDatePreset('7days')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
              >
                7 Days
              </button>
              <button
                onClick={() => handleDatePreset('30days')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
              >
                30 Days
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchBatches()}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              title="Refresh Batches"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>

            <button
              onClick={() => setShowGenerateModal(true)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all"
            >
              <PackagePlus size={16} />
              <span>Generate New Picking List</span>
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative pt-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by Batch ID, User, or Status..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Batches Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5 w-12 text-center">#</th>
                <th className="px-5 py-3.5">Batch Number / ID</th>
                <th className="px-5 py-3.5 text-center">Orders Picked</th>
                <th className="px-5 py-3.5">Generated Timestamp</th>
                <th className="px-5 py-3.5">Generated By</th>
                <th className="px-5 py-3.5 text-center">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-20 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 size={28} className="animate-spin text-blue-500" />
                      <span className="text-xs font-medium">Loading picking list batches...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedBatches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                        <Boxes size={24} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-1">
                        No Picking Batches Found
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-4">
                        {searchQuery
                          ? 'No batches match your filter criteria.'
                          : 'No invoice list picking batches have been generated in this date range.'}
                      </p>
                      <button
                        onClick={() => setShowGenerateModal(true)}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <PackagePlus size={14} />
                        <span>Generate First Batch</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedBatches.map((batch, index) => {
                  const rowIdx = (currentPage - 1) * pageSize + index + 1;
                  const batchNo = String(batch.batchNo || batch.batchId);
                  const isDownloading = downloadingBatchId === (batch.batchId || batch.id);
                  const orderCount = Number(batch.recordCount ?? batch.orderCount ?? batch.totalOrders ?? 0);

                  return (
                    <tr
                      key={batch.batchId || batch.id || index}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-5 py-4 text-center text-slate-400 font-mono text-[11px]">
                        {rowIdx}
                      </td>

                      {/* Batch Identifier */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                            {batchNo}
                          </span>
                          <button
                            onClick={() => handleCopy(batchNo, `b_${index}`)}
                            className="text-slate-400 hover:text-slate-600 transition-colors"
                            title="Copy Batch ID"
                          >
                            {copiedKey === `b_${index}` ? (
                              <Check size={12} className="text-emerald-500" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Orders Picked */}
                      <td className="px-5 py-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <Package size={12} />
                          <span>{orderCount} Orders</span>
                        </span>
                      </td>

                      {/* Generated Timestamp */}
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                        {formatDateTime(batch.createdAt || batch.createdDate)}
                      </td>

                      {/* Generated By */}
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <User size={13} className="text-slate-400 shrink-0" />
                          <span>{batch.createdByName || batch.createdBy || 'System'}</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 size={12} />
                          <span>{batch.batchStatus || batch.status || 'GENERATED'}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View Orders Action */}
                          <button
                            onClick={() => setSelectedBatchForOrders(batch)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            title="Inspect itemized orders in batch"
                          >
                            <Eye size={13} />
                            <span>View Orders</span>
                          </button>

                          {/* Re-Download Excel Action */}
                          <button
                            onClick={() => handleRedownloadExcel(batch.batchId ?? batch.id ?? '', batch.batchNo)}
                            disabled={isDownloading}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                            title="Re-download picking sheet without duplicate batch"
                          >
                            {isDownloading ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Download size={13} />
                            )}
                            <span>Re-Download</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Bar */}
        {filteredBatches.length > 0 && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Showing <strong className="text-slate-700 dark:text-slate-200">{paginatedBatches.length}</strong> of{' '}
              <strong className="text-slate-700 dark:text-slate-200">{filteredBatches.length}</strong> batches
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>

              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 px-2">
                {currentPage} / {totalPages}
              </span>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* View Orders Modal */}
      <BatchOrdersViewModal
        batch={selectedBatchForOrders}
        isOpen={Boolean(selectedBatchForOrders)}
        onClose={() => setSelectedBatchForOrders(null)}
        onDownloadExcel={handleRedownloadExcel}
      />

      {/* Generate Picking Modal */}
      <GeneratePickingModal
        isOpen={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        onSuccess={fetchBatches}
      />
    </div>
  );
};
