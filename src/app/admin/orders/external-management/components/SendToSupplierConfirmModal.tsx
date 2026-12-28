'use client';

import React, { useState, useEffect } from 'react';
import {
  Send,
  X,
  Loader2,
  FileSpreadsheet,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Package,
  Layers,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import { externalFulfillmentService } from '@/services/externalFulfillment.service';
import { SendToSupplierParams, SupplierDispatchSummaryDto } from '@/types/externalFulfillment';

interface SendToSupplierConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onViewBatches?: () => void;
  pendingCount?: number;
  selectedExecutionIds?: number[];
  activeFilters?: {
    brandId?: string;
    brandName?: string;
    shipMode?: string;
    assignedDateFrom?: string;
    assignedDateTo?: string;
  };
}

type DispatchScope = 'selected' | 'filtered' | 'all';

export const SendToSupplierConfirmModal: React.FC<SendToSupplierConfirmModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onViewBatches,
  pendingCount = 0,
  selectedExecutionIds = [],
  activeFilters,
}) => {
  const [dispatching, setDispatching] = useState<boolean>(false);
  const [scope, setScope] = useState<DispatchScope>('all');
  const [summary, setSummary] = useState<SupplierDispatchSummaryDto | null>(null);

  const hasSelected = selectedExecutionIds.length > 0;
  const hasFilters = Boolean(
    (activeFilters?.brandId && activeFilters.brandId !== 'ALL') ||
    (activeFilters?.shipMode && activeFilters.shipMode !== 'ALL') ||
    activeFilters?.assignedDateFrom ||
    activeFilters?.assignedDateTo
  );

  useEffect(() => {
    if (isOpen) {
      setSummary(null);
      if (hasSelected) {
        setScope('selected');
      } else if (hasFilters) {
        setScope('filtered');
      } else {
        setScope('all');
      }
    }
  }, [isOpen, hasSelected, hasFilters]);

  if (!isOpen) return null;

  const handleDispatch = async () => {
    setDispatching(true);
    try {
      let params: SendToSupplierParams | undefined;

      if (scope === 'selected' && hasSelected) {
        params = { executionIds: selectedExecutionIds };
      } else if (scope === 'filtered' && activeFilters) {
        params = {
          brandId:
            activeFilters.brandId && activeFilters.brandId !== 'ALL'
              ? activeFilters.brandId
              : undefined,
          shipMode:
            activeFilters.shipMode && activeFilters.shipMode !== 'ALL'
              ? activeFilters.shipMode
              : undefined,
          assignedDateFrom: activeFilters.assignedDateFrom || undefined,
          assignedDateTo: activeFilters.assignedDateTo || undefined,
          pendingAwbOnly: true,
        };
      }

      const res = await externalFulfillmentService.sendOrdersToSupplier(params);
      const data = res?.data;

      if (data && typeof data === 'object' && 'batchesCreated' in data) {
        setSummary(data);
        if (data.batchesCreated > 0) {
          toast.success(
            `Dispatched ${data.totalOrdersBatched} order(s) across ${data.batchesCreated} batch(es)!`
          );
        } else if (data.skippedBrandsNoEmail?.length > 0) {
          toast.warning(
            `No emails dispatched. ${data.skippedBrandsNoEmail.length} brand(s) skipped due to missing email.`
          );
        } else {
          toast.info(res?.message || 'No eligible pending orders found for dispatch.');
        }
        onSuccess();
      } else {
        toast.success(res?.message || 'Pending orders sent to suppliers successfully!');
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message || err.message || 'Failed to dispatch orders to suppliers.';
      toast.error(msg);
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-blue-50/50 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20">
              <Send size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {summary ? 'Supplier Dispatch Summary' : 'Dispatch Batch POs to External Suppliers'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {summary
                  ? 'Batch generation and email dispatch report'
                  : 'Automated PO Excel generation, batch logging & email dispatch'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={dispatching}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Summary View After Dispatch */}
        {summary ? (
          <div className="p-6 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60">
                <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 block">
                  Orders Batched
                </span>
                <span className="text-2xl font-black text-blue-700 dark:text-blue-300">
                  {summary.totalOrdersBatched}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60">
                <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block">
                  Batches Created
                </span>
                <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {summary.batchesCreated}
                </span>
              </div>
            </div>

            {summary.batchNumbers && summary.batchNumbers.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                <span className="font-bold text-slate-700 dark:text-slate-200 block">
                  Batch Numbers Generated:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {summary.batchNumbers.map((bn) => (
                    <span
                      key={bn}
                      className="px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                    >
                      {bn}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {summary.emailsDispatched && summary.emailsDispatched.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Mail size={13} /> Emails Dispatched ({summary.emailsDispatched.length}):
                </span>
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 break-all">
                  {summary.emailsDispatched.join(', ')}
                </div>
              </div>
            )}

            {summary.skippedBrandsNoEmail && summary.skippedBrandsNoEmail.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 space-y-1 text-amber-800 dark:text-amber-200">
                <span className="font-bold flex items-center gap-1.5">
                  <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                  Skipped Brands (No Email Configured):
                </span>
                <div className="text-[11px] font-semibold">
                  {summary.skippedBrandsNoEmail.join(', ')}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
              {onViewBatches && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewBatches();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  <Layers size={14} />
                  <span>View Sent Batches</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Pre-Dispatch Confirmation Content */
          <div className="p-6 space-y-4 text-xs">
            <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Package className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">
                    Pending Supplier Orders
                  </span>
                  <span className="text-xl font-black text-slate-900 dark:text-white">
                    {scope === 'selected' && hasSelected
                      ? `${selectedExecutionIds.length} Selected`
                      : pendingCount > 0
                        ? `${pendingCount} Visible`
                        : 'All Eligible'}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold rounded-lg text-[11px]">
                Ready for PO Batch
              </span>
            </div>

            {/* Dispatch Scope Selector */}
            {(hasSelected || hasFilters) && (
              <div className="space-y-1.5">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Filter size={12} className="text-blue-600" /> Dispatch Scope:
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {hasSelected && (
                    <label
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        scope === 'selected'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 font-bold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="dispatchScope"
                        checked={scope === 'selected'}
                        onChange={() => setScope('selected')}
                        className="accent-blue-600"
                      />
                      <span>
                        Selected orders only ({selectedExecutionIds.length} execution
                        {selectedExecutionIds.length === 1 ? '' : 's'})
                      </span>
                    </label>
                  )}

                  {hasFilters && (
                    <label
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        scope === 'filtered'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 font-bold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="dispatchScope"
                        checked={scope === 'filtered'}
                        onChange={() => setScope('filtered')}
                        className="accent-blue-600"
                      />
                      <span className="truncate">
                        Matching active filters (
                        {[
                          activeFilters?.brandId && activeFilters.brandId !== 'ALL'
                            ? `Brand: ${activeFilters.brandName || `#${activeFilters.brandId}`}`
                            : null,
                          activeFilters?.shipMode && activeFilters.shipMode !== 'ALL'
                            ? `Mode: ${activeFilters.shipMode}`
                            : null,
                          activeFilters?.assignedDateFrom || activeFilters?.assignedDateTo
                            ? `Assigned: ${activeFilters.assignedDateFrom || '...'} to ${activeFilters.assignedDateTo || '...'}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                        )
                      </span>
                    </label>
                  )}

                  <label
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      scope === 'all'
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="dispatchScope"
                      checked={scope === 'all'}
                      onChange={() => setScope('all')}
                      className="accent-blue-600"
                    />
                    <span>All eligible pending supplier orders (no filters)</span>
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">
                Automated System Actions:
              </span>
              <ul className="space-y-2 text-slate-600 dark:text-slate-400 text-[11px]">
                <li className="flex items-start gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Groups eligible orders by <strong>Brand</strong> (<code>brandId</code>), saves a
                    13-column supplier PO Excel per batch, and logs it in{' '}
                    <strong>Sent Batches</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Mail className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Emails the PO Excel from <code>admin@lakeeshop.com</code> to each Brand&apos;s
                    configured primary <code>email</code> and <code>ccEmails</code>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <span>
                    Stamps <code>batchNo</code>, <code>emailSent</code>, and <code>packRefNo</code>{' '}
                    (if missing) so dispatched orders move to <strong>Awaiting Supplier AWB</strong>{' '}
                    without altering execution status.
                  </span>
                </li>
              </ul>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Ensure all target brands have valid primary and CC email addresses configured in
                Brand Master (<code>/admin/products/brand</code>).
              </span>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={dispatching}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDispatch}
                disabled={dispatching}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50"
              >
                {dispatching ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Dispatching to Suppliers...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Send Orders to Suppliers</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
