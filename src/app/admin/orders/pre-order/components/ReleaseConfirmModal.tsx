'use client';

import React from 'react';
import { RotateCcw, AlertTriangle, X, Loader2 } from 'lucide-react';
import { OrderExecutionItem } from '@/types/preorder';

interface ReleaseConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  executions: OrderExecutionItem[];
  releasing: boolean;
}

export default function ReleaseConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  executions,
  releasing,
}: ReleaseConfirmModalProps) {
  if (!isOpen || executions.length === 0) return null;

  const count = executions.length;
  const hasType1 = executions.some((e) => e.preorderType === 1);
  const hasType2 = executions.some((e) => e.preorderType === 2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-200/60 dark:border-blue-900/40">
              <RotateCcw size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Release Pre-Order Reservation
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Releasing {count} {count === 1 ? 'order' : 'orders'} back to ACCEPTED (2)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={releasing}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        {/* Warning / Flow Explanation */}
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs space-y-2 text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
            <AlertTriangle size={15} />
            Important Pre-Order Release Rules:
          </div>
          <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed">
            {hasType1 && (
              <li>
                <strong>Type 1 (Advance Pre-Orders):</strong> Courier booking/AWB will be cancelled
                and order reverts to <strong>ACCEPTED (2)</strong> for standard FIFO inventory
                assignment.
              </li>
            )}
            {hasType2 && (
              <li>
                <strong>Type 2 (Warehouse Shortage):</strong> Assigned courier/invoice will be
                cancelled and reset to <strong>ACCEPTED (2)</strong>.
              </li>
            )}
            {!hasType1 && !hasType2 && (
              <li>
                Reservations will be released and orders returned to <strong>ACCEPTED (2)</strong>.
              </li>
            )}
          </ul>
        </div>

        {/* Target Executions List Preview */}
        <div className="max-h-36 overflow-y-auto rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5 scrollbar-thin">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Target Executions:
          </span>
          {executions.map((e) => (
            <div
              key={e.id ?? e.executionId}
              className="flex items-center justify-between text-[11px] py-1 border-b border-slate-200/50 dark:border-slate-800/50 last:border-0"
            >
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                {e.executionRefNo}
              </span>
              <span className="text-slate-500 truncate max-w-[180px]">
                {e.productName || `SKU #${e.productId || e.productCode}`}
              </span>
            </div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={releasing}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={releasing}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm transition-all hover:shadow disabled:opacity-50"
          >
            {releasing ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Releasing...
              </>
            ) : (
              <>
                <RotateCcw size={14} /> Confirm Release ({count})
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
