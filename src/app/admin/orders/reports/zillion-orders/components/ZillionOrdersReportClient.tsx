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
  Clock,
  Layers,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShoppingBag,
  ExternalLink,
} from 'lucide-react';
import {
  zillionOrdersService,
  ZillionOrderItem,
  ZillionOrdersQueryParams,
} from '@/services/zillionOrders.service';
import ZillionTimelineModal from './ZillionTimelineModal';
import { toast } from 'sonner';

// Helper to get today's date formatted as YYYY-MM-DD
const getTodayStr = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: 'ALL' },
  { label: 'PASS', value: 'PASS' },
  { label: 'FAIL', value: 'FAIL' },
  { label: 'RECEIVED', value: 'RECEIVED' },
  { label: 'CREATED', value: 'CREATED' },
  { label: 'CANCELLED', value: 'CANCELLED' },
];

export function ZillionOrdersReportClient() {
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [orders, setOrders] = useState<ZillionOrderItem[]>([]);

  // Filter States (default: current date)
  const [startDate, setStartDate] = useState<string>(getTodayStr());
  const [endDate, setEndDate] = useState<string>(getTodayStr());
  const [status, setStatus] = useState<string>('PASS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination (1-indexed)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Timeline modal state
  const [timelineModalOpen, setTimelineModalOpen] = useState<boolean>(false);
  const [selectedZillionOrderId, setSelectedZillionOrderId] = useState<number | string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | string | null>(null);

  // Fetch orders from API
  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params: ZillionOrdersQueryParams = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        status: status && status !== 'ALL' ? status : undefined,
        page: currentPage,
        size: pageSize,
      };

      const data = await zillionOrdersService.getZillionOrders(params);
      setOrders(data || []);

      if (!data || data.length === 0) {
        toast.info('No Zillion order records found for the selected criteria.');
      }
    } catch (err: any) {
      console.error('Failed to load Zillion orders:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to fetch Zillion orders'
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, status, currentPage, pageSize]);

  // Initial load
  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Quick Date Helpers
  const handleSetQuickDate = (type: 'today' | 'yesterday' | 'week' | 'month') => {
    const today = new Date();
    const todayStr = getTodayStr();

    if (type === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (type === 'yesterday') {
      const y = new Date();
      y.setDate(today.getDate() - 1);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (type === 'week') {
      const w = new Date();
      w.setDate(today.getDate() - 7);
      const wStr = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`;
      setStartDate(wStr);
      setEndDate(todayStr);
    } else if (type === 'month') {
      const mStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
      setStartDate(mStr);
      setEndDate(todayStr);
    }
    setCurrentPage(1);
  };

  // Excel Download Action
  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    const toastId = toast.loading('Generating Zillion Orders Excel report...');
    try {
      const params: ZillionOrdersQueryParams = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        status: status && status !== 'ALL' ? status : undefined,
      };
      await zillionOrdersService.downloadZillionOrdersExcel(params);
      toast.success('Excel report downloaded successfully', { id: toastId });
    } catch (err: any) {
      console.error('Excel export error:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to export Excel report',
        { id: toastId }
      );
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Filter within loaded results by search query
  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const q = searchQuery.toLowerCase().trim();
    return orders.filter((item) => {
      const searchable = [
        item.orderId,
        item.partnerOrderNumber,
        item.empName,
        item.firstName,
        item.lastName,
        item.mobileNo,
        item.phone,
        item.emailId,
        item.skuName,
        item.name,
        item.city,
        item.state,
        item.pincode,
        item.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [orders, searchQuery]);

  // Open timeline modal for an order
  const handleOpenTimeline = (zId: number | string, ordId?: number | string) => {
    setSelectedZillionOrderId(zId);
    setSelectedOrderId(ordId || zId);
    setTimelineModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* FILTER & CONTROL CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:bg-blue-950 dark:text-blue-400 flex items-center justify-center font-bold">
              <ShoppingBag size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Zillion Order Report Filters
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Query, view timeline events, and export order execution details from Zillion
              </p>
            </div>
          </div>

          {/* Quick presets */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => handleSetQuickDate('today')}
              className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleSetQuickDate('yesterday')}
              className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => handleSetQuickDate('week')}
              className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => handleSetQuickDate('month')}
              className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              This Month
            </button>
          </div>
        </div>

        {/* Filter Input Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {/* Start Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Start Date
            </label>
            <div className="relative">
              <Calendar className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 shadow-2xs"
              />
            </div>
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              End Date
            </label>
            <div className="relative">
              <Calendar className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 shadow-2xs"
              />
            </div>
          </div>

          {/* Status Dropdown */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Status Filter
            </label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 shadow-2xs"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Page Size */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Records Per Page
            </label>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 shadow-2xs"
            >
              <option value={10}>10 records</option>
              <option value={25}>25 records</option>
              <option value={50}>50 records</option>
              <option value={100}>100 records</option>
            </select>
          </div>
        </div>

        {/* Action Controls & In-Table Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="relative w-64 sm:w-80">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Order ID, Customer, SKU, City..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white transition-all focus:border-blue-500 focus:outline-none shadow-2xs"
            />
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
              <span>Download Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentPage(1);
                fetchOrders();
              }}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-blue-500/20 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              <span>Apply & Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* DATA TABLE CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-in fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Orders Listing ({filteredOrders.length} records)
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
              Page {currentPage} (Size: {pageSize})
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-3 py-1 text-xs font-bold font-mono text-slate-700 dark:text-slate-300">
              Page {currentPage}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => p + 1)}
              disabled={orders.length < pageSize || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Table matching Old ERP columns */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-center">S.No</th>
                  <th className="py-2.5 px-3 text-center">TL</th>
                  <th className="py-2.5 px-3">Order ID</th>
                  <th className="py-2.5 px-3">Created Date</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Mobile Number</th>
                  <th className="py-2.5 px-3">Email ID</th>
                  <th className="py-2.5 px-3">Product Code</th>
                  <th className="py-2.5 px-3">Product Name</th>
                  <th className="py-2.5 px-3 text-center">Quantity</th>
                  <th className="py-2.5 px-3 text-right">Price</th>
                  <th className="py-2.5 px-3">Order Status</th>
                  <th className="py-2.5 px-3">Shipping First Name</th>
                  <th className="py-2.5 px-3">Shipping Last Name</th>
                  <th className="py-2.5 px-3">Shipping Phone</th>
                  <th className="py-2.5 px-3">Shipping Pincode</th>
                  <th className="py-2.5 px-3">Shipping City</th>
                  <th className="py-2.5 px-3">Shipping State</th>
                  <th className="py-2.5 px-3">Shipping Address 1</th>
                  <th className="py-2.5 px-3">Shipping Address 2</th>
                  <th className="py-2.5 px-3">Shipping Landmark</th>
                  <th className="py-2.5 px-3">Order Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={22} className="py-16 text-center text-slate-400">
                      <Loader2 size={24} className="animate-spin mx-auto mb-2 text-blue-600" />
                      Fetching Zillion orders...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={22} className="py-16 text-center text-slate-400">
                      No Zillion orders found for the selected parameters.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((item, idx) => {
                    const serialNumber = (currentPage - 1) * pageSize + idx + 1;
                    const statusStr = (item.status || (item.orderStatusId === 0 ? 'Pending' : `Status ${item.orderStatusId}`)).toUpperCase();
                    const isPass = statusStr === 'PASS';
                    const isFail = statusStr === 'FAIL' || statusStr.includes('CANCEL');

                    return (
                      <tr
                        key={item.zillionOrderId || item.orderId || idx}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* 1. S.No */}
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                          {serialNumber}
                        </td>

                        {/* 2. TL Action Button */}
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenTimeline(
                                item.zillionOrderId || item.orderId,
                                item.orderId
                              )
                            }
                            title="View Timeline Audit"
                            className="p-1 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white transition-all cursor-pointer shadow-2xs"
                          >
                            <Clock size={13} />
                          </button>
                        </td>

                        {/* 3. Order ID */}
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.orderId || item.zillionOrderId}
                        </td>

                        {/* 4. Created Date */}
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 text-[11px]">
                          {item.createdDate
                            ? new Date(item.createdDate).toLocaleDateString('en-GB')
                            : '-'}
                        </td>

                        {/* 5. Name */}
                        <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                          {item.empName || '-'}
                        </td>

                        {/* 6. Mobile Number */}
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                          {item.mobileNo || '-'}
                        </td>

                        {/* 7. Email ID */}
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                          {item.emailId || item.email || '-'}
                        </td>

                        {/* 8. Product Code */}
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400 text-[11px]">
                          {item.skuName || '-'}
                        </td>

                        {/* 9. Product Name */}
                        <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200 max-w-xs truncate" title={item.name}>
                          {item.name || '-'}
                        </td>

                        {/* 10. Quantity */}
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {item.quantity ?? '-'}
                        </td>

                        {/* 11. Price */}
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {item.productPrice ? `₹${item.productPrice}` : '-'}
                        </td>

                        {/* 12. Order Status */}
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              isPass
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                : isFail
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {item.status || (item.orderStatusId === 0 ? 'Pending' : `Status ${item.orderStatusId}`)}
                          </span>
                        </td>

                        {/* 13. Shipping First Name */}
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          {item.firstName || '-'}
                        </td>

                        {/* 14. Shipping Last Name */}
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          {item.lastName || '-'}
                        </td>

                        {/* 15. Shipping Phone */}
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                          {item.phone || '-'}
                        </td>

                        {/* 16. Shipping Pincode */}
                        <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                          {item.pincode || '-'}
                        </td>

                        {/* 17. Shipping City */}
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          {item.city || '-'}
                        </td>

                        {/* 18. Shipping State */}
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          {item.state || '-'}
                        </td>

                        {/* 19. Shipping Address 1 */}
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-xs truncate" title={item.address1}>
                          {item.address1 || '-'}
                        </td>

                        {/* 20. Shipping Address 2 */}
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-xs truncate" title={item.address2}>
                          {item.address2 || '-'}
                        </td>

                        {/* 21. Shipping Landmark */}
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                          {item.landmark || '-'}
                        </td>

                        {/* 22. Order Ref */}
                        <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                          {item.partnerOrderNumber || '-'}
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
            Showing {filteredOrders.length} records on Page {currentPage}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1 || loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer font-bold"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>

            <span className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">
              Page {currentPage}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => p + 1)}
              disabled={orders.length < pageSize || loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer font-bold"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* TIMELINE MODAL */}
      <ZillionTimelineModal
        open={timelineModalOpen}
        onClose={() => {
          setTimelineModalOpen(false);
          setSelectedZillionOrderId(null);
          setSelectedOrderId(null);
        }}
        zillionOrderId={selectedZillionOrderId}
        orderId={selectedOrderId}
      />
    </div>
  );
}
