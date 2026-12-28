'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Search,
  Filter,
  Download,
  RefreshCw,
  Loader2,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Unlock,
  AlertTriangle,
  Building2,
  Package,
  Layers,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
} from 'lucide-react';
import {
  holdUnholdReportService,
  ActiveHoldOrderItem,
  ActiveHoldQueryParams,
  ClientSelectItem,
} from '@/services/holdUnholdReport.service';
import { toast } from 'sonner';

export function HoldUnholdReportClient() {
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [orders, setOrders] = useState<ActiveHoldOrderItem[]>([]);
  const [clients, setClients] = useState<ClientSelectItem[]>([]);

  // Filter States
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination (API is 0-indexed: page=0 is Page 1)
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(20);

  // Copy helper
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // Load clients list on mount
  useEffect(() => {
    const loadClients = async () => {
      const list = await holdUnholdReportService.getClientsList();
      setClients(list || []);
    };
    loadClients();
  }, []);

  // Fetch Active Holds
  const fetchActiveHolds = useCallback(async () => {
    setLoading(true);
    try {
      const params: ActiveHoldQueryParams = {
        clientName: selectedClient !== 'ALL' ? selectedClient : undefined,
        page: pageIndex,
        size: pageSize,
      };

      const data = await holdUnholdReportService.getActiveHolds(params);
      setOrders(data || []);

      if (!data || data.length === 0) {
        toast.info('No active held orders found for the selected criteria.');
      }
    } catch (err: any) {
      console.error('Failed to load active held orders:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to fetch hold report'
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [selectedClient, pageIndex, pageSize]);

  // Initial and reactive load
  useEffect(() => {
    fetchActiveHolds();
  }, [fetchActiveHolds]);

  // Download Excel Report
  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    const toastId = toast.loading('Generating Active Holds Excel report...');
    try {
      await holdUnholdReportService.downloadActiveHoldsExcel(
        selectedClient !== 'ALL' ? selectedClient : undefined
      );
      toast.success('Hold report downloaded successfully', { id: toastId });
    } catch (err: any) {
      console.error('Excel download error:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to download Excel report',
        { id: toastId }
      );
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Filter within loaded records by search query
  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const q = searchQuery.toLowerCase().trim();
    return orders.filter((item) => {
      const searchable = [
        item.client_name,
        item.client_order_no,
        item.order_ref_no,
        item.execution_ref_no,
        item.product_code,
        item.product_name,
        item.person_to_deliver,
        item.mobile,
        item.city,
        item.state,
        item.hold_remarks,
        item.po_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [orders, searchQuery]);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRef(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedRef(null), 2000);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* HEADER BANNER */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-500/10 via-rose-500/5 to-transparent border border-amber-200/70 dark:border-amber-900/40 text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center font-bold shadow-md shadow-amber-500/20 shrink-0">
            <ShieldAlert size={22} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Hold / Unhold Active Report</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                Metric: activeHolds
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Live audit and inspection of all executions currently on operational hold. Track hold reasons, consignee details, and download complete reports.
            </p>
          </div>
        </div>

        {/* Action Shortcuts */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Link
            href="/admin/orders/hold-unhold"
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 shadow-md shadow-amber-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Unlock size={14} />
            <span>Hold / Unhold Console</span>
          </Link>
        </div>
      </div>

      {/* FILTER & EXPORT BAR */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-amber-600 dark:text-amber-400" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Filter Active Held Orders
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-emerald-500/20 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {downloadingExcel ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={14} />
              )}
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPageIndex(0);
                fetchActiveHolds();
              }}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-blue-500/20 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Client Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Filter by Client
            </label>
            <div className="relative">
              <Building2 className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <select
                value={selectedClient}
                onChange={(e) => {
                  setSelectedClient(e.target.value);
                  setPageIndex(0);
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500 shadow-2xs"
              >
                <option value="ALL">All Clients (Metric-wide)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.clientName}>
                    {c.clientName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* In-table Search */}
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Search Within Active Results
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by Client Order No, Ref No, Consignee, Product, City, or Reason..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white transition-all focus:border-amber-500 focus:outline-none shadow-2xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* DATA TABLE CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-in fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Held Orders Log ({filteredOrders.length} records)
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
              Page {pageIndex + 1} (Size: {pageSize})
            </span>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              disabled={pageIndex === 0 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-3 py-1 text-xs font-bold font-mono text-slate-700 dark:text-slate-300">
              Page {pageIndex + 1}
            </span>
            <button
              type="button"
              onClick={() => setPageIndex((p) => p + 1)}
              disabled={orders.length < pageSize || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Table matching Old ERP columns */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto max-h-[560px]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-center">#</th>
                  <th className="py-2.5 px-3">SOURCE NAME</th>
                  <th className="py-2.5 px-3">CLIENT ORDER NO</th>
                  <th className="py-2.5 px-3">ORDER REF NO</th>
                  <th className="py-2.5 px-3">ORDER STATUS</th>
                  <th className="py-2.5 px-3 text-center">PREORDER</th>
                  <th className="py-2.5 px-3 text-center">AVAILABLE / QTY</th>
                  <th className="py-2.5 px-3">PRODUCT DETAILS</th>
                  <th className="py-2.5 px-3">CONSIGNEE & DESTINATION</th>
                  <th className="py-2.5 px-3">ORDER ENTER DATE</th>
                  <th className="py-2.5 px-3">REMARKS / HOLD REASON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="py-16 text-center text-slate-400">
                      <Loader2 size={24} className="animate-spin mx-auto mb-2 text-amber-600" />
                      Loading active held orders...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-16 text-center text-slate-400">
                      No held orders found for the selected criteria.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((item, idx) => {
                    const serialNum = pageIndex * pageSize + idx + 1;
                    const isPreorderStr =
                      item.is_preorder === 'Y' || item.is_preorder === '1' ? 'YES' : 'NO';

                    return (
                      <tr
                        key={item.execution_id || item.execution_ref_no || idx}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* 1. S.No */}
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                          {serialNum}
                        </td>

                        {/* 2. SOURCE NAME */}
                        <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                          {item.client_name || 'N/A'}
                        </td>

                        {/* 3. CLIENT ORDER NO */}
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span>{item.client_order_no || 'N/A'}</span>
                            {item.client_order_no && (
                              <button
                                type="button"
                                onClick={() =>
                                  copyToClipboard(item.client_order_no!, `co_${idx}`)
                                }
                                title="Copy Client Order No"
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              >
                                {copiedRef === `co_${idx}` ? (
                                  <Check size={11} className="text-emerald-500" />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 4. ORDER REF NO */}
                        <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold">{item.execution_ref_no || item.order_ref_no}</span>
                            {item.execution_ref_no && (
                              <button
                                type="button"
                                onClick={() =>
                                  copyToClipboard(item.execution_ref_no, `ex_${idx}`)
                                }
                                title="Copy Execution Ref No"
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              >
                                {copiedRef === `ex_${idx}` ? (
                                  <Check size={11} className="text-emerald-500" />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                            )}
                          </div>
                          {item.order_ref_no && item.order_ref_no !== item.execution_ref_no && (
                            <span className="block text-[10px] text-slate-400">
                              Ref: {item.order_ref_no}
                            </span>
                          )}
                        </td>

                        {/* 5. ORDER STATUS */}
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                            <ShieldAlert size={10} />
                            {item.pack_status || `Status ${item.execution_status || 'ON HOLD'}`}
                          </span>
                        </td>

                        {/* 6. PREORDER */}
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                              isPreorderStr === 'YES'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {isPreorderStr}
                          </span>
                        </td>

                        {/* 7. AVAILABLE / QTY */}
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {item.order_qty ?? item.pack_qty ?? 1}
                        </td>

                        {/* 8. PRODUCT DETAILS */}
                        <td className="py-2.5 px-3 max-w-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate" title={item.product_name}>
                            {item.product_name || 'Product'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {item.product_code || 'N/A'}
                          </span>
                        </td>

                        {/* 9. CONSIGNEE & DESTINATION */}
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-slate-800 dark:text-slate-200 block">
                            {item.person_to_deliver || 'Consignee'}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            {[item.city, item.state, item.zip].filter(Boolean).join(', ')}
                          </span>
                        </td>

                        {/* 10. ORDER ENTER DATE */}
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 text-[11px]">
                          {item.order_date
                            ? new Date(item.order_date).toLocaleDateString('en-GB')
                            : item.execution_created_at
                            ? new Date(item.execution_created_at).toLocaleDateString('en-GB')
                            : '-'}
                        </td>

                        {/* 11. REMARKS / HOLD REASON */}
                        <td className="py-2.5 px-3 max-w-xs">
                          <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium text-[11px] leading-relaxed">
                            <AlertTriangle size={11} className="shrink-0" />
                            {item.hold_remarks || 'Order placed on HOLD'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
          <span className="text-slate-500">
            Showing {filteredOrders.length} records on Page {pageIndex + 1}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              disabled={pageIndex === 0 || loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer font-bold"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>

            <span className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">
              Page {pageIndex + 1}
            </span>

            <button
              type="button"
              onClick={() => setPageIndex((p) => p + 1)}
              disabled={orders.length < pageSize || loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer font-bold"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
