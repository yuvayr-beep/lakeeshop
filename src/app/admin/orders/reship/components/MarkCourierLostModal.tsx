'use client';

import React, { useState, useEffect } from 'react';
import { X, PackageX, Clock, Loader2, ShieldAlert } from 'lucide-react';
import { courierLostService } from '@/services/courierLost.service';
import { toast } from 'sonner';

interface MarkCourierLostModalProps {
  isOpen: boolean;
  onClose: () => void;
  executionRefNo: string;
  orderRefNo?: string | null;
  onSuccess: () => Promise<void> | void;
}

const PRESET_REMARKS = [
  'Courier lost',
  'Lost in transit',
  'Untraceable at courier hub',
  'Courier confirmed shipment loss',
  'Package missing after dispatch',
  'Damaged and lost by courier partner',
];

export function MarkCourierLostModal({
  isOpen,
  onClose,
  executionRefNo,
  orderRefNo,
  onSuccess,
}: MarkCourierLostModalProps) {
  const [targetRefNo, setTargetRefNo] = useState<string>(executionRefNo);
  const [statusDate, setStatusDate] = useState<string>(() => new Date().toISOString());
  const [remarks, setRemarks] = useState<string>('Courier lost');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setTargetRefNo(executionRefNo);
      setStatusDate(new Date().toISOString());
      setRemarks('Courier lost');
    }
  }, [isOpen, executionRefNo]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const refNo = targetRefNo.trim();
    if (!refNo) {
      toast.error('Target Execution Ref No is required.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await courierLostService.markExecutionAsLost(
        refNo,
        remarks.trim() || 'Courier lost',
        statusDate.trim() || new Date().toISOString()
      );

      if (res && res.success === false) {
        toast.error(res.message || 'Failed to mark execution as LOST.');
        return;
      }

      toast.success(res?.message || 'Execution successfully marked as LOST');
      onClose();
      await onSuccess();
    } catch (err: any) {
      console.error('Mark Courier Lost error:', err);
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to mark execution as LOST.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-rose-50/70 dark:bg-rose-950/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-900/60 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
              <PackageX size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Mark as Courier Lost (Status #14)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Record shipment as LOST by courier partner and re-check reship eligibility.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Target Execution Ref No *
              </label>
              {orderRefNo && (
                <span className="text-[10px] font-mono text-slate-400">
                  Order: {orderRefNo}
                </span>
              )}
            </div>
            <input
              type="text"
              value={targetRefNo}
              onChange={(e) => setTargetRefNo(e.target.value)}
              required
              placeholder="e.g. ZK22615077-138224-P1"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Status Date (ISO Timestamp) *
              </label>
              <button
                type="button"
                onClick={() => setStatusDate(new Date().toISOString())}
                className="text-[10px] text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer flex items-center gap-1"
              >
                <Clock size={11} />
                <span>Reset to Now</span>
              </button>
            </div>
            <input
              type="text"
              value={statusDate}
              onChange={(e) => setStatusDate(e.target.value)}
              required
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Audit Remarks *
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              required
              placeholder="e.g. Courier lost"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_REMARKS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRemarks(preset)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all cursor-pointer ${
                    remarks === preset
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 text-[11px] text-rose-800 dark:text-rose-300 flex items-center gap-2">
            <ShieldAlert size={14} className="shrink-0 text-rose-600" />
            <span>
              Calls <code className="font-mono font-bold">POST /order/execution/lost/{'{executionRefNo}'}</code> and re-checks eligibility.
            </span>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !targetRefNo.trim()}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 shadow-md shadow-rose-600/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <PackageX size={14} />
                  <span>Mark as Lost</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
