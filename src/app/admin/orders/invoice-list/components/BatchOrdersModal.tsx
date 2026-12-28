'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  Search,
  Loader2,
  Package,
  Building2,
  Truck,
  MapPin,
  Calendar,
  Layers,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { InvoiceListBatchItem, InvoiceListPreviewDto } from '@/types/invoiceList';
import { invoiceListService } from '@/services/invoiceList.service';

interface BatchOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: InvoiceListBatchItem | null;
}

export const BatchOrdersModal: React.FC<BatchOrdersModalProps> = ({
  isOpen,
  onClose,
  batch,
}) => {
  const [orders, setOrders] = useState<InvoiceListPreviewDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [copiedBatchNo, setCopiedBatchNo] = useState<boolean>(false);

  const fetchBatchOrders = useCallback(async (batchId: number) => {
    setLoading(true);
    try {
      const data = await invoiceListService.getOrdersByBatchId(batchId);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to fetch batch orders:', err);
      toast.error('Failed to load orders for this batch.');
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && batch?.batchId) {
      setSearchQuery('');
      fetchBatchOrders(batch.batchId);
    } else {
      setOrders([]);
    }
  }, [isOpen, batch, fetchBatchOrders]);

  const handleCopyBatchNo = () => {
    if (batch?.batchNo) {
      navigator.clipboard.writeText(batch.batchNo);
      setCopiedBatchNo(true);
      setTimeout(() => setCopiedBatchNo(false), 2000);
      toast.success('Batch number copied to clipboard');
    }
  };

  const handleDownloadExcel = async () => {
    if (!batch?.batchId) return;
    setDownloadingExcel(true);
    try {
      const filename = await invoiceListService.downloadBatchExcel(
        batch.batchId,
        batch.batchNo
      );
      toast.success(`Downloaded: ${filename}`);
    } catch (err: any) {
      console.error('Download batch error:', err);
      toast.error(err.message || 'Failed to download batch Excel');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const q = searchQuery.toLowerCase().trim();
    return orders.filter((o) => {
      return (
        o.clientOrderNo?.toLowerCase().includes(q) ||
        o.clientName?.toLowerCase().includes(q) ||
        o.orderRefNo?.toLowerCase().includes(q) ||
        o.packRefNo?.toLowerCase().includes(q) ||
        o.productCode?.toLowerCase().includes(q) ||
        o.productName?.toLowerCase().includes(q) ||
        o.awbNumber?.toLowerCase().includes(q) ||
        o.courierName?.toLowerCase().includes(q) ||
        o.consigneeName?.toLowerCase().includes(q) ||
        o.consigneeCity?.toLowerCase().includes(q) ||
        o.consigneePincode?.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery]);

  if (!isOpen || !batch) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="flex flex-col w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Batch Orders
                </h3>
                <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                  <span>{batch.batchNo}</span>
                  <button
                    type="button"
                    onClick={handleCopyBatchNo}
                    className="text-slate-400 hover:text-blue-600 transition-colors ml-0.5 cursor-pointer"
                    title="Copy batch number"
                  >
                    {copiedBatchNo ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/60">
                  {batch.batchStatus || 'COMPLETED'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Created on{' '}
                {batch.createdAt ? new Date(batch.createdAt).toLocaleString() : 'N/A'}{' '}
                {batch.createdByName ? `by ${batch.createdByName}` : ''} •{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {batch.recordCount} Orders
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-all disabled:opacity-50 cursor-pointer"
              title="Download Excel picking sheet for this batch"
            >
              {downloadingExcel ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Re-download Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search & Summary Bar */}
        <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by order no, client, product, AWB..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Showing:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {filteredOrders.length} of {orders.length} orders
            </span>
          </div>
        </div>

        {/* Orders Table Container */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-500">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600 mb-3" />
              <p className="text-sm font-medium">Loading orders in batch {batch.batchNo}...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
              <AlertCircle className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {orders.length === 0
                  ? 'No orders found in this batch.'
                  : 'No orders match your search criteria.'}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-2 text-xs text-blue-600 hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                    <th className="px-3 py-2.5 font-semibold uppercase text-center w-12">#</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">CLIENT & ORDER</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-center w-14">QTY</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">COURIER & AWB</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">CONSIGNEE & DESTINATION</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-right">WEIGHT / RATE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {filteredOrders.map((row, idx) => (
                    <tr
                      key={row.executionId || idx}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* 1. Seq */}
                      <td className="px-3 py-2.5 text-center font-mono text-slate-400 text-[11px]">
                        {idx + 1}
                      </td>

                      {/* 2. Client & Order */}
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {row.clientName || '-'}
                        </div>
                        <div className="font-mono text-blue-600 dark:text-blue-400 font-medium">
                          {row.clientOrderNo || '-'}
                        </div>
                        {row.orderRefNo && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            Ref: {row.orderRefNo}
                          </div>
                        )}
                      </td>

                      {/* 3. Product */}
                      <td className="px-3 py-2.5 max-w-[240px]">
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {row.productCode || '-'}
                        </div>
                        <div className="font-medium text-slate-900 dark:text-white truncate" title={row.productName}>
                          {row.productName || '-'}
                        </div>
                      </td>

                      {/* 4. Qty */}
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900 dark:text-white">
                        {row.quantity ?? 1}
                      </td>

                      {/* 5. Courier & AWB */}
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 text-slate-400" />
                          <span>{row.courierName || row.courierCode || '-'}</span>
                          {row.shipMode && (
                            <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase">
                              {row.shipMode}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-slate-700 dark:text-slate-300 font-semibold mt-0.5">
                          {row.awbNumber || '-'}
                        </div>
                      </td>

                      {/* 6. Consignee & Destination */}
                      <td className="px-3 py-2.5 max-w-[240px]">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {row.consigneeName || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-red-400 shrink-0" />
                          <span>
                            {[row.consigneeCity, row.consigneeState, row.consigneePincode]
                              .filter(Boolean)
                              .join(', ') || '-'}
                          </span>
                        </div>
                      </td>

                      {/* 7. Weight / Rate */}
                      <td className="px-3 py-2.5 text-right font-mono text-[11px]">
                        <div className="text-slate-700 dark:text-slate-300">
                          {row.weight || row.totalWeight ? `${row.weight || row.totalWeight} kg` : '-'}
                        </div>
                        {row.totalRate ? (
                          <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            ₹{Number(row.totalRate).toFixed(2)}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Bottom Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div>
            Total Orders in Batch: <strong className="font-mono text-slate-800 dark:text-slate-200">{orders.length}</strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
