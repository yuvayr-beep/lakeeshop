'use client';

import React from 'react';
import { PackageCheck, X, Loader2, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { OrderExecutionItem, PreorderAllocateResultData } from '@/types/preorder';

export interface AllocateResultState {
  message: string;
  data?: PreorderAllocateResultData;
  isError?: boolean;
}

interface AllocateConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  executions: OrderExecutionItem[];
  allocating: boolean;
  result?: AllocateResultState | null;
}

export default function AllocateConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  executions,
  allocating,
  result,
}: AllocateConfirmModalProps) {
  if (!isOpen || (executions.length === 0 && !result)) return null;

  const count = executions.length;

  // Result View inside the same popup after API response
  if (result) {
    const data = result.data;
    const failures = Array.isArray(data?.failures) ? data.failures : [];
    const allocatedIds = Array.isArray(data?.allocatedExecutionIds)
      ? data.allocatedExecutionIds
      : [];
    const successCount = data?.successCount ?? allocatedIds.length;
    const failureCount = Math.max(data?.failureCount ?? 0, failures.length);
    const totalEligible = data?.totalEligible ?? successCount + failureCount;

    const hasFailures = Boolean(result.isError || failureCount > 0 || failures.length > 0);
    const hasSuccess = !result.isError && (successCount > 0 || allocatedIds.length > 0);

    const executionById = new Map<number, OrderExecutionItem>();
    executions.forEach((exec) => {
      const id = Number(exec.id ?? exec.executionId ?? 0);
      if (id > 0) executionById.set(id, exec);
    });

    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
        <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {hasSuccess && !hasFailures ? (
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200/60 dark:border-emerald-900/40">
                  <CheckCircle2 size={20} />
                </div>
              ) : hasSuccess && hasFailures ? (
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200/60 dark:border-amber-900/40">
                  <AlertTriangle size={20} />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200/60 dark:border-rose-900/40">
                  <XCircle size={20} />
                </div>
              )}

              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {hasSuccess && !hasFailures
                    ? 'Pre-Order Allocation Successful'
                    : hasSuccess && hasFailures
                      ? 'Pre-Order Allocation Completed with Errors'
                      : 'Pre-Order Allocation Failed'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {result.message || 'Preorder allocation response'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Summary Counts */}
          {data && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Total Eligible
                </span>
                <span className="text-base font-black text-slate-900 dark:text-white">
                  {totalEligible}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block">
                  Success
                </span>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                  {successCount}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 block">
                  Failed
                </span>
                <span className="text-base font-black text-rose-600 dark:text-rose-400">
                  {failureCount}
                </span>
              </div>
            </div>
          )}

          {/* Success Message & Allocated IDs */}
          {hasSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs space-y-2 text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 size={14} className="shrink-0" />
                <span>
                  Successfully allocated {successCount} pre-order{successCount === 1 ? '' : 's'}.
                </span>
              </div>
              {allocatedIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {allocatedIds.map((id) => {
                    const matched = executionById.get(Number(id));
                    return (
                      <span
                        key={id}
                        className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                      >
                        {matched?.executionRefNo ? `${matched.executionRefNo} (#${id})` : `#${id}`}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Error Message & Failures Breakdown */}
          {hasFailures && (
            <div className="space-y-2">
              {failures.length > 0 ? (
                <div className="max-h-56 overflow-y-auto rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 divide-y divide-rose-200/70 dark:divide-rose-900/50 scrollbar-thin">
                  {failures.map((fail, idx) => {
                    const failId = Number(fail.executionId ?? 0);
                    const matched = failId > 0 ? executionById.get(failId) : undefined;
                    const refLabel = fail.executionRefNo || matched?.executionRefNo;

                    return (
                      <div
                        key={`${fail.executionId ?? idx}-${idx}`}
                        className="p-3 space-y-1 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-mono font-bold text-rose-900 dark:text-rose-200">
                            <XCircle size={13} className="text-rose-600 shrink-0" />
                            <span>
                              {refLabel
                                ? `${refLabel} (#${fail.executionId})`
                                : fail.executionId
                                  ? `Execution #${fail.executionId}`
                                  : `Failure #${idx + 1}`}
                            </span>
                          </div>
                          {fail.packRefNo && (
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300">
                              Pack Ref: {fail.packRefNo}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 pl-5 break-words">
                          {fail.reason || 'Allocation failed'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                  <XCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-medium break-words">
                    {result.message || 'Pre-order allocation failed.'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 border border-teal-200/60 dark:border-teal-900/40">
              <PackageCheck size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Allocate {count === 1 ? 'Pre-Order' : 'Pre-Orders'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Allocating {count} {count === 1 ? 'execution' : 'executions'} for stock/fulfillment
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={allocating}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        {/* Info Notice */}
        <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 text-xs space-y-1 text-teal-900 dark:text-teal-200">
          <p className="font-bold text-teal-800 dark:text-teal-300">
            Pre-Order Allocation Confirmation
          </p>
          <p className="text-[11px] leading-relaxed">
            This will submit the selected execution ID{count === 1 ? '' : 's'} to allocate pre-order
            stock immediately.
          </p>
        </div>

        {/* Target Executions List Preview */}
        <div className="max-h-40 overflow-y-auto rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5 scrollbar-thin">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Target Executions ({count}):
          </span>
          {executions.map((e) => {
            const execId = e.id ?? e.executionId;
            return (
              <div
                key={execId}
                className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-200/50 dark:border-slate-800/50 last:border-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                    {e.executionRefNo}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">#{execId}</span>
                </div>
                <span className="text-slate-500 truncate max-w-[160px]">
                  {e.productName || `SKU #${e.productCode || e.productId}`}
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={allocating}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={allocating}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white rounded-xl shadow-sm transition-all hover:shadow disabled:opacity-50 cursor-pointer"
          >
            {allocating ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Allocating...
              </>
            ) : (
              <>
                <PackageCheck size={14} /> Confirm Allocate ({count})
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
