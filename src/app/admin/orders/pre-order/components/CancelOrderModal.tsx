'use client';

import React from 'react';
import { AlertCircle, X, Loader2, Ban } from 'lucide-react';
import { OrderExecutionItem } from '@/types/preorder';

interface CancelOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  executions: OrderExecutionItem[];
  cancelling: boolean;
}

export default function CancelOrderModal({
  isOpen,
  onClose,
  onConfirm,
  executions,
  cancelling,
}: CancelOrderModalProps) {
  if (!isOpen || executions.length === 0) return null;

  const count = executions.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200/60 dark:border-rose-900/40">
              <Ban size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cancel Pre-Order {count === 1 ? 'Execution' : 'Executions'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Permanent cancellation to status CANCELLED (15)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={cancelling}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        {/* Warning Information */}
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs space-y-2 text-rose-900 dark:text-rose-200">
          <div className="flex items-center gap-2 font-bold text-rose-800 dark:text-rose-300">
            <AlertCircle size={15} />
            Cancellation Flow & Cleanup:
          </div>
          <p className="text-[11px] leading-relaxed">
            The platform will automatically perform carrier deactivation and resets all notional or
            shortage allocations before transitioning directly to <strong>15 (CANCELLED)</strong>.
          </p>
        </div>

        {/* Target Executions List Preview */}
        <div className="max-h-36 overflow-y-auto rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5 scrollbar-thin">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Orders to cancel:
          </span>
          {executions.map((e) => (
            <div
              key={e.id ?? e.executionId}
              className="flex items-center justify-between text-[11px] py-1 border-b border-slate-200/50 dark:border-slate-800/50 last:border-0"
            >
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                {e.executionRefNo}
              </span>
              <span className="text-slate-500 truncate max-w-[180px]">
                {e.productName || `SKU #${e.productCode || e.productId}`}
              </span>
            </div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={cancelling}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            Keep Order
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={cancelling}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-sm transition-all hover:shadow disabled:opacity-50"
          >
            {cancelling ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Cancelling...
              </>
            ) : (
              <>
                <Ban size={14} /> Cancel {count === 1 ? 'Order' : `${count} Orders`}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
