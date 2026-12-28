'use client';

import React from 'react';
import {
  FileSpreadsheet,
  AlertTriangle,
  X,
  Loader2,
  Package,
  Building2,
  Truck,
  Hash,
  SlidersHorizontal,
} from 'lucide-react';
import {
  InvoiceListPreviewDto,
  InvoiceListFilterRequestDto,
} from '@/types/invoiceList';

interface ConfirmDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isDownloading: boolean;
  orders: InvoiceListPreviewDto[];
  filterPayload: InvoiceListFilterRequestDto;
}

export const ConfirmDownloadModal: React.FC<ConfirmDownloadModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isDownloading,
  orders,
  filterPayload,
}) => {
  if (!isOpen) return null;

  // Breakdown metrics
  const totalOrders = orders.length;
  const totalUnits = orders.reduce((sum, o) => sum + (o.quantity || 1), 0);
  const clientCount = new Set(orders.map((o) => o.clientName).filter(Boolean)).size;
  const courierCount = new Set(orders.map((o) => o.courierName).filter(Boolean)).size;

  const requestType = filterPayload?.requestType || 'ALL';
  const requestValues = filterPayload?.requestValue || [];
  const clientIds = filterPayload?.clientId || [];

  const isTargetedFilter = requestType !== 'ALL';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Download Invoice List & Create Batch
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Official Warehouse Picking Sheet Generation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDownloading}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="py-4 space-y-3.5 overflow-y-auto flex-1 pr-1">
          {/* Active Filter Scope Pill */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400">Filter Dimension:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100 font-mono">
                  {requestType}
                </span>
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                {isTargetedFilter ? `${requestValues.length} query identifiers` : 'All Unbatched Orders'}
              </span>
            </div>

            {/* Targeted Client Filter Scope */}
            {clientIds.length > 0 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                  <span className="text-slate-500 dark:text-slate-400">Targeted Clients:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {clientIds.length} Client{clientIds.length > 1 ? 's' : ''} Selected
                  </span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-mono">
                  IDs: {clientIds.join(', ')}
                </span>
              </div>
            )}

            {/* If targeted dimension, show sample values pill tags */}
            {isTargetedFilter && requestValues.length > 0 && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">
                  Query Values to Batch:
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {requestValues.slice(0, 15).map((val, idx) => (
                    <span
                      key={idx}
                      className="inline-block px-2 py-0.5 rounded font-mono text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
                    >
                      {val}
                    </span>
                  ))}
                  {requestValues.length > 15 && (
                    <span className="inline-block px-2 py-0.5 rounded font-mono text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      +{requestValues.length - 15} more
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Informational Alert */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="flex gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Permanent Batch Creation Notice</p>
                <p className="leading-relaxed">
                  Locking all <strong className="font-extrabold">{totalOrders} matched orders</strong> into a new permanent picking batch (<span className="font-mono font-semibold">ILB-YYYYMMDD-XXXXXX</span>).
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  • Orders will be marked as <code className="font-mono font-semibold">isInvoiceListPrinted = true</code>.
                  <br />
                  • Matched orders will clear automatically from the pending preview list.
                </p>
              </div>
            </div>
          </div>

          {/* Metric Overview Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                <Hash className="h-3 w-3" />
                <span>Orders</span>
              </div>
              <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5 font-mono">
                {totalOrders}
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                <Package className="h-3 w-3" />
                <span>Total Units</span>
              </div>
              <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
                {totalUnits.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                <Building2 className="h-3 w-3" />
                <span>Clients</span>
              </div>
              <div className="text-base font-bold text-purple-600 dark:text-purple-400 mt-0.5 font-mono">
                {clientCount}
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                <Truck className="h-3 w-3" />
                <span>Couriers</span>
              </div>
              <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5 font-mono">
                {courierCount}
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isDownloading}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDownloading || totalOrders === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-500/25 transition-all disabled:opacity-50 cursor-pointer"
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating Batch...</span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="h-4 w-4" />
                <span>Confirm & Download ({totalOrders})</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
