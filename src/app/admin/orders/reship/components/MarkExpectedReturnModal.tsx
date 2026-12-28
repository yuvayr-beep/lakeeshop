'use client';

import React, { useState, useEffect } from 'react';
import { X, RotateCcw, Send, Loader2, AlertCircle } from 'lucide-react';
import { expectedReturnService, ExecutionTransitionItem } from '@/services/expectedReturn.service';
import { isTransitionFailedMessage } from '@/services/outscan.service';
import { toast } from 'sonner';

interface MarkExpectedReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  executionId: number | null;
  executionRefNo?: string | null;
  orderRefNo?: string | null;
  description?: string;
  onSuccess: () => Promise<void> | void;
}

const getLocalDateTimeValue = (): string => {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
};

export function MarkExpectedReturnModal({
  isOpen,
  onClose,
  executionId,
  executionRefNo,
  orderRefNo,
  description,
  onSuccess,
}: MarkExpectedReturnModalProps) {
  const [statusDate, setStatusDate] = useState<string>(getLocalDateTimeValue);
  const [stockStatus, setStockStatus] = useState<string>('AVAILABLE');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('Expected return initiated by operator');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setStatusDate(getLocalDateTimeValue());
      setStockStatus('AVAILABLE');
      setEvidenceFileUrl('');
      setRemarks('Expected return initiated by operator');
    }
  }, [isOpen, executionId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!executionId) {
      toast.error('No valid Execution ID found for this order');
      return;
    }
    if (!remarks.trim()) {
      toast.error('Please enter transition remarks');
      return;
    }

    setSubmitting(true);
    try {
      const transitionItem: ExecutionTransitionItem = {
        identifier: String(executionId),
        statusDate: statusDate ? new Date(statusDate).toISOString() : new Date().toISOString(),
        remarks: remarks.trim() || 'Expected return initiated by operator',
        stockStatus: stockStatus.trim() || 'AVAILABLE',
        evidenceFileUrl: evidenceFileUrl.trim() || null,
      };

      const res = await expectedReturnService.transitionExecutions([transitionItem], 12);
      const transitionFailed =
        !res || (!res.success && !res.status) || isTransitionFailedMessage(res.message);
      if (!transitionFailed) {
        toast.success(
          res.message || 'Execution successfully transitioned to Expected Return (Status #12)!'
        );
        onClose();
        await onSuccess();
      } else {
        toast.error(res?.message || 'Failed to transition execution to Expected Return');
      }
    } catch (err: any) {
      console.error('Mark Expected Return error:', err);
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to transition execution to Expected Return';
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-amber-50/70 dark:bg-amber-950/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/60 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
              <RotateCcw size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Mark As Expected Return (Status #12)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {description || 'Transition execution from OUTSCAN_DONE to EXPECTING_RETURN and re-check reship eligibility.'}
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
          {/* Read-only Summary */}
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Target Execution ID
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                #{executionId ?? 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Execution / Order Ref
              </span>
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400 truncate block">
                {executionRefNo || orderRefNo || 'N/A'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Status Transition Date *
              </label>
              <input
                type="datetime-local"
                value={statusDate}
                onChange={(e) => setStatusDate(e.target.value)}
                required
                className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Stock Status *
              </label>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value)}
                className="w-full text-xs font-semibold px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="AVAILABLE">AVAILABLE (Normal Return Stock)</option>
                <option value="DAMAGED">DAMAGED (Damaged Condition)</option>
                <option value="UNAVAILABLE">UNAVAILABLE (Cannot Restock)</option>
                <option value="IN_INSPECTION">IN_INSPECTION (Quality Check Required)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Evidence File URL (Optional)
            </label>
            <input
              type="text"
              value={evidenceFileUrl}
              onChange={(e) => setEvidenceFileUrl(e.target.value)}
              placeholder="https://.../rto_proof.mp4"
              className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Transition Remarks *
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              required
              placeholder="Enter reason for expected return..."
              className="w-full text-xs font-semibold px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0 text-amber-600" />
            <span>
              Calls <code className="font-mono font-bold">POST /order/execution/transition</code> (Status #12) and re-checks eligibility.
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
              disabled={submitting || !executionId}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 shadow-md shadow-amber-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <Send size={14} />
                  <span>Mark As Expected Return</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
