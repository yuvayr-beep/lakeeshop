'use client';

import React, { useState, useMemo } from 'react';
import {
  FileCheck2,
  X,
  Loader2,
  CheckCircle2,
  Truck,
  Info,
  ListPlus,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  externalFulfillmentService,
  SAMPLE_REAL_ORDER_IDS,
} from '@/services/externalFulfillment.service';
import { ExternalFulfillmentType, FulfillmentSource } from '@/types/externalFulfillment';

interface MarkSupplierOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newIds?: string[]) => void;
}

export const MarkSupplierOrderModal: React.FC<MarkSupplierOrderModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'single' | 'batch'>('batch');

  // Single mode state
  const [singleIdInput, setSingleIdInput] = useState<string>('');

  // Batch mode state
  const [batchTextarea, setBatchTextarea] = useState<string>('');

  // Shared remarks
  const [remarks, setRemarks] = useState<string>('');

  // Submission & Progress states
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    currentId: string;
  } | null>(null);

  // Parse batch IDs from textarea
  const parsedBatchIds = useMemo(() => {
    if (!batchTextarea.trim()) return [];
    const rawTokens = batchTextarea.split(/[\r\n,;\s]+/);
    const set = new Set<string>();
    rawTokens.forEach((t) => {
      const clean = t.trim();
      if (clean) set.add(clean);
    });
    return Array.from(set);
  }, [batchTextarea]);

  if (!isOpen) return null;

  // One-click helper to fill the 13 sample real order IDs
  const handleLoadSampleIds = () => {
    setBatchTextarea(SAMPLE_REAL_ORDER_IDS.join('\n'));
    setRemarks('Assigned for External Supplier drop-ship');
    toast.info(`Loaded ${SAMPLE_REAL_ORDER_IDS.length} real sample order IDs`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'single') {
      const cleanId = singleIdInput.trim();
      if (!cleanId) {
        toast.error('Please enter an Order Ref, Execution Ref, or Execution ID');
        return;
      }

      setSubmitting(true);
      try {
        const { resolved, errors: resolveErrors } =
          await externalFulfillmentService.resolveExecutionIds([cleanId]);
        if (resolveErrors.length > 0 || resolved.length === 0) {
          toast.error(resolveErrors[0]?.message || `Execution not found for "${cleanId}"`);
          return;
        }

        const successfulRefs: string[] = [];
        for (const target of resolved) {
          const res = await externalFulfillmentService.markExecutionExternal(target.executionId, {
            externalFulfillmentType: ExternalFulfillmentType.EXTERNAL_SUPPLIER,
            fulfillmentSource: FulfillmentSource.EXTERNAL_VENDOR,
            courierId: 1,
            remarks: remarks.trim() || undefined,
          });

          successfulRefs.push(target.executionRefNo || String(target.executionId));
          if (resolved.length === 1) {
            toast.success(
              res?.message ||
                `Execution ${target.executionRefNo} (#${target.executionId}) marked as External Supply successfully!`
            );
          }
        }

        if (resolved.length > 1) {
          toast.success(
            `Marked ${successfulRefs.length} executions for "${cleanId}" as External Supply successfully!`
          );
        }

        setSingleIdInput('');
        setRemarks('');
        onSuccess(successfulRefs);
        onClose();
      } catch (err: any) {
        const msg = err.response?.data?.message || err.message || 'Failed to mark execution.';
        toast.error(msg);
      } finally {
        setSubmitting(false);
      }
    } else {
      // Batch Mode
      if (parsedBatchIds.length === 0) {
        toast.error('Please enter at least one Order Ref, Execution Ref, or Execution ID');
        return;
      }

      setSubmitting(true);
      let successCount = 0;
      let failCount = 0;
      const successfulIds: string[] = [];
      const errors: string[] = [];

      const { resolved, errors: resolveErrors } =
        await externalFulfillmentService.resolveExecutionIds(parsedBatchIds);
      resolveErrors.forEach((e) => {
        failCount++;
        errors.push(`${e.input}: ${e.message}`);
      });

      for (let i = 0; i < resolved.length; i++) {
        const target = resolved[i];
        setProgress({
          current: i + 1,
          total: resolved.length,
          currentId: `${target.executionRefNo} (#${target.executionId})`,
        });

        try {
          await externalFulfillmentService.markExecutionExternal(target.executionId, {
            externalFulfillmentType: ExternalFulfillmentType.EXTERNAL_SUPPLIER,
            fulfillmentSource: FulfillmentSource.EXTERNAL_VENDOR,
            courierId: 1,
            remarks: remarks.trim() || undefined,
          });
          successCount++;
          successfulIds.push(target.executionRefNo || String(target.executionId));
        } catch (err: any) {
          failCount++;
          const msg = err.response?.data?.message || err.message || 'Error';
          errors.push(`${target.input} (#${target.executionId}): ${msg}`);
        }
      }

      setSubmitting(false);
      setProgress(null);

      if (failCount === 0) {
        toast.success(`Successfully marked all ${successCount} orders as External Supply!`);
      } else if (successCount > 0) {
        toast.info(`Marked ${successCount} orders successfully; ${failCount} failed.`);
      } else {
        toast.error(errors[0] || `Failed to mark orders. Check console for details.`);
      }

      if (successCount > 0) {
        setBatchTextarea('');
        setRemarks('');
        onSuccess(successfulIds);
        onClose();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20">
              <Truck size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Mark Orders for External Supply
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Vendor Drop-Ship PO flow (Single or Batch Order intake)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Toggle Tabs (Single vs Batch) */}
        <div className="p-4 pb-0 bg-slate-50/30 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('batch')}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-2 cursor-pointer ${
              mode === 'batch'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            <ListPlus size={14} />
            <span>Mark Batch Orders (Multiple)</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('single')}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-2 cursor-pointer ${
              mode === 'single'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileCheck2 size={14} />
            <span>Mark Single Order</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* SINGLE MODE */}
          {mode === 'single' && (
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Execution Reference Numbers <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={singleIdInput}
                onChange={(e) => setSingleIdInput(e.target.value)}
                placeholder="e.g. ZK23640776, ZK23640776-01-P1, or 162170"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Accepts Order Ref, Execution Ref, Client Order No, or numeric Execution ID (resolved
                via status-check).
              </span>
            </div>
          )}

          {/* BATCH MODE */}
          {mode === 'batch' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Execution Reference Numbers <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    {parsedBatchIds.length} orders detected
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadSampleIds}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                    title="Load 13 sample real order IDs"
                  >
                    <Sparkles size={11} /> Load 13 Samples
                  </button>
                </div>
              </div>

              <textarea
                rows={5}
                required
                value={batchTextarea}
                onChange={(e) => setBatchTextarea(e.target.value)}
                placeholder={
                  'Paste multiple IDs (one per line, comma or space separated):\ne.g.\nZK07371088-165010287-P1\nZK07371105-165010286-P1\nZK07371090-165010288-P1'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all custom-scrollbar leading-relaxed"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Accepts Order Ref (e.g. <code>ZK23640776</code>), Execution Ref (e.g.{' '}
                <code>ZK23640776-01-P1</code>), or numeric Execution IDs (resolved via
                status-check).
              </span>
            </div>
          )}

          {/* Common Remarks Field */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Assigned to Supplier for direct drop-ship dispatch"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            />
          </div>

          {/* Progress / Status Notice */}
          {progress && (
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between font-bold text-xs text-blue-700 dark:text-blue-300">
                <span className="flex items-center gap-1.5">
                  <Loader2 size={13} className="animate-spin" /> Submitting order {progress.current}{' '}
                  of {progress.total}...
                </span>
                <span>{Math.round((progress.current / progress.total) * 100)}%</span>
              </div>
              <div className="w-full h-1.5 bg-blue-200 dark:bg-blue-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${(progress.current / progress.total) * 100}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate block">
                {progress.currentId}
              </span>
            </div>
          )}

          {/* Workflow Note */}
          <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-xl text-blue-800 dark:text-blue-300 text-[11px] flex items-start gap-2">
            <Info size={14} className="text-blue-600 shrink-0 mt-0.5" />
            <span>
              Orders will be marked with <strong>External Supplier (Type 1)</strong> and moved to{' '}
              <strong>Pending Supplier Dispatch</strong> for PO email compilation.
            </span>
          </div>

          {/* Buttons */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                (mode === 'single' ? !singleIdInput.trim() : parsedBatchIds.length === 0)
              }
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {mode === 'batch'
                      ? `Converting ${progress ? `${progress.current}/${progress.total}` : ''}...`
                      : 'Converting...'}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>
                    {mode === 'batch'
                      ? `Mark ${parsedBatchIds.length || ''} Batch Orders`
                      : 'Mark External Supply'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
