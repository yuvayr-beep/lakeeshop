'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Download,
  Copy,
  Check,
  Package,
  Truck,
  MapPin,
  Calendar,
  Layers,
  Loader2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WarehousePickingBatchItem,
  BatchOrderDetailItem,
} from '@/types/warehousePicking';
import { warehousePickingService } from '@/services/warehousePicking.service';

interface BatchOrdersViewModalProps {
  batch: WarehousePickingBatchItem | null;
  isOpen: boolean;
  onClose: () => void;
  onDownloadExcel?: (batchId: string | number, batchNo?: string) => Promise<void>;
}

export const BatchOrdersViewModal: React.FC<BatchOrdersViewModalProps> = ({
  batch,
  isOpen,
  onClose,
  onDownloadExcel,
}) => {
  const [orders, setOrders] = useState<BatchOrderDetailItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<boolean>(false);

  // Pagination inside modal
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 20;

  useEffect(() => {
    if (!isOpen || !batch) {
      setOrders([]);
      setSearchQuery('');
      setCurrentPage(1);
      return;
    }

    const fetchOrders = async () => {
      const batchIdentifier = batch.batchId ?? batch.id;
      if (!batchIdentifier) return;

      setLoading(true);
      try {
        const data = await warehousePickingService.getBatchOrders(batchIdentifier);
        setOrders(Array.isArray(data) ? data : []);
      } catch (err: any) {
        console.error('Failed to load batch orders:', err);
        toast.error('Failed to load orders for this batch.');
        setOrders([]);
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [isOpen, batch]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied to clipboard: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleExcelDownload = async () => {
    if (!batch) return;
    const batchIdentifier = batch.batchId ?? batch.id;
    if (!batchIdentifier) return;

    setDownloading(true);
    try {
      if (onDownloadExcel) {
        await onDownloadExcel(batchIdentifier, batch.batchNo);
      } else {
        const name = await warehousePickingService.downloadBatchExcel(
          batchIdentifier,
          batch.batchNo
        );
        toast.success(`Downloaded picking sheet: ${name}`);
      }
    } catch (err: any) {
      console.error('Download error:', err);
      toast.error(err.message || 'Failed to download batch Excel.');
    } finally {
      setDownloading(false);
    }
  };

  // Filtered orders by search query
  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const query = searchQuery.toLowerCase().trim();

    return orders.filter((o) => {
      const orderRef = (o.orderRefNo || o.clientOrderNo || '').toLowerCase();
      const awb = (o.awbNumber || '').toLowerCase();
      const courier = (o.courierName || o.courierCode || '').toLowerCase();
      const consignee = (o.consigneeName || '').toLowerCase();
      const city = (o.consigneeCity || '').toLowerCase();
      const state = (o.consigneeState || '').toLowerCase();
      const pincode = (o.consigneePincode || '').toLowerCase();
      const product = (o.productName || o.productCode || o.sku || '').toLowerCase();

      return (
        orderRef.includes(query) ||
        awb.includes(query) ||
        courier.includes(query) ||
        consignee.includes(query) ||
        city.includes(query) ||
        state.includes(query) ||
        pincode.includes(query) ||
        product.includes(query)
      );
    });
  }, [orders, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  if (!isOpen || !batch) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Layers size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                  Batch Orders Drilldown
                </h2>
                <div className="flex items-center gap-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-mono text-xs px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800 font-bold">
                  <span>{batch.batchNo || batch.batchId}</span>
                  <button
                    onClick={() => handleCopy(String(batch.batchNo || batch.batchId), 'batch_no')}
                    className="hover:text-blue-900 dark:hover:text-blue-100 transition-colors"
                    title="Copy Batch Number"
                  >
                    {copiedKey === 'batch_no' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                  </button>
                </div>
                <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 font-semibold">
                  {batch.recordCount ?? batch.orderCount ?? orders.length} Orders
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                <span>Created: {batch.createdAt ? new Date(batch.createdAt).toLocaleString('en-IN') : '-'}</span>
                {batch.createdByName && (
                  <span>&bull; By: {batch.createdByName}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExcelDownload}
              disabled={downloading}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
            >
              {downloading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={14} />
              )}
              <span>Re-Download Excel</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Search & Statistics Bar */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 min-w-[260px] max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Order Ref, AWB, Consignee, City, SKU..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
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

          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3">
            <span>
              Showing <strong className="text-slate-700 dark:text-slate-200">{filteredOrders.length}</strong> of{' '}
              <strong className="text-slate-700 dark:text-slate-200">{orders.length}</strong> orders
            </span>
          </div>
        </div>

        {/* Modal Table Body */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 size={32} className="animate-spin text-blue-500 mb-3" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Fetching itemized orders for batch {batch.batchNo || batch.batchId}...
              </p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                <AlertCircle size={28} />
              </div>
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No orders found in this batch
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                {searchQuery
                  ? 'No orders match your filter criteria. Try clearing the search query.'
                  : 'The server did not return itemized records for this picking batch.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 text-center w-12">#</th>
                    <th className="px-4 py-3">Order Ref / Client</th>
                    <th className="px-4 py-3">AWB & Courier</th>
                    <th className="px-4 py-3">Consignee & Destination</th>
                    <th className="px-4 py-3">Product / SKU Details</th>
                    <th className="px-4 py-3 text-center">Qty / Wt</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedOrders.map((ord, idx) => {
                    const rowNum = (currentPage - 1) * pageSize + idx + 1;
                    const orderRef = ord.orderRefNo || ord.clientOrderNo || String(ord.executionId || ord.id || '-');
                    const awb = ord.awbNumber || '-';
                    const courier = ord.courierName || ord.courierCode || '-';
                    const fullAddress = [
                      ord.consigneeAddress || ord.consigneeAddressLine1,
                      ord.consigneeAddressLine2,
                      ord.consigneeCity,
                      ord.consigneeState,
                      ord.consigneePincode,
                    ]
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <tr
                        key={ord.executionId || ord.id || idx}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 text-center text-slate-400 font-mono text-[11px]">
                          {rowNum}
                        </td>

                        {/* Order Ref & Client */}
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5 font-mono">
                              {orderRef}
                              <button
                                onClick={() => handleCopy(orderRef, `ord_${idx}`)}
                                className="text-slate-400 hover:text-slate-600 transition-colors"
                                title="Copy Order Ref"
                              >
                                {copiedKey === `ord_${idx}` ? (
                                  <Check size={11} className="text-emerald-500" />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                            </span>
                            {ord.clientName && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {ord.clientName}
                              </span>
                            )}
                            {ord.invoiceNumber && (
                              <span className="text-[10px] text-slate-400">
                                Inv: {ord.invoiceNumber}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* AWB & Courier */}
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            {awb !== '-' ? (
                              <span className="font-mono font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                                {awb}
                                <button
                                  onClick={() => handleCopy(awb, `awb_${idx}`)}
                                  className="text-slate-400 hover:text-blue-600 transition-colors"
                                  title="Copy AWB"
                                >
                                  {copiedKey === `awb_${idx}` ? (
                                    <Check size={11} className="text-emerald-500" />
                                  ) : (
                                    <Copy size={11} />
                                  )}
                                </button>
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">No AWB</span>
                            )}
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-slate-700 dark:text-slate-300 font-medium">
                                {courier}
                              </span>
                              {ord.shipMode && (
                                <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.2 rounded text-[10px] uppercase font-semibold">
                                  {ord.shipMode}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Consignee & Destination */}
                        <td className="px-4 py-3 max-w-[260px]">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 dark:text-white truncate">
                              {ord.consigneeName || '-'}
                            </span>
                            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              <MapPin size={11} className="shrink-0 text-slate-400" />
                              <span>
                                {[ord.consigneeCity, ord.consigneeState, ord.consigneePincode]
                                  .filter(Boolean)
                                  .join(', ') || fullAddress || '-'}
                              </span>
                            </div>
                            {ord.consigneeMobile && (
                              <span className="text-[10px] text-slate-400">
                                Ph: {ord.consigneeMobile}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Product / SKU Details */}
                        <td className="px-4 py-3 max-w-[280px]">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-800 dark:text-white line-clamp-1">
                              {ord.productName || ord.alternateProductName || '-'}
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                              {(ord.sku || ord.productCode) && (
                                <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded">
                                  SKU: {ord.sku || ord.productCode}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Qty / Wt */}
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <span className="font-bold text-slate-800 dark:text-white block">
                            {ord.quantity ?? 1} pcs
                          </span>
                          {(ord.weight || ord.totalWeight) && (
                            <span className="text-[10px] text-slate-400 block">
                              {ord.totalWeight ?? ord.weight} kg
                            </span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-4 py-3 text-center">
                          <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-bold text-[10px] px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 inline-block uppercase">
                            AWB Assigned
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Footer & Pagination */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Page <strong className="text-slate-800 dark:text-white">{currentPage}</strong> of{' '}
            <strong className="text-slate-800 dark:text-white">{totalPages}</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors flex items-center gap-1"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
            <button
              onClick={onClose}
              className="ml-3 px-4 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
