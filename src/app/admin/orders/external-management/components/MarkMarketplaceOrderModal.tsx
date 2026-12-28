'use client';

import React, { useState, useMemo } from 'react';
import {
  FileCheck2,
  X,
  Loader2,
  CheckCircle2,
  Store,
  Info,
  ListPlus,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  externalFulfillmentService,
  SAMPLE_REAL_ORDER_IDS,
} from '@/services/externalFulfillment.service';
import { ExternalFulfillmentType, FulfillmentSource } from '@/types/externalFulfillment';

interface MarkMarketplaceOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newIds?: string[]) => void;
}

export const MarkMarketplaceOrderModal: React.FC<MarkMarketplaceOrderModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'single' | 'batch'>('batch');
  const [singleIdInput, setSingleIdInput] = useState<string>('');
  const [batchTextarea, setBatchTextarea] = useState<string>('');
  const [fulfillmentSource, setFulfillmentSource] = useState<number>(FulfillmentSource.AMAZON);
  const [carrierCode, setCarrierCode] = useState<string>('');
  const [awbNumber, setAwbNumber] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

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

  const handleLoadSampleIds = () => {
    setBatchTextarea(SAMPLE_REAL_ORDER_IDS.slice(0, 5).join('\n'));
    setCarrierCode('AMAZON_LOGISTICS');
    setAwbNumber('AMZ-MCF-998811');
    setRemarks('Dispatched via Amazon MCF');
    toast.info('Loaded 5 sample order IDs for Marketplace Direct testing');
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
        const { resolved, errors: resolveErrors } = await externalFulfillmentService.resolveExecutionIds([cleanId]);
        if (resolveErrors.length > 0 || resolved.length === 0) {
          toast.error(resolveErrors[0]?.message || `Execution not found for "${cleanId}"`);
          return;
        }

        const successfulRefs: string[] = [];
        for (const target of resolved) {
          const res = await externalFulfillmentService.markExecutionExternal(target.executionId, {
            externalFulfillmentType: ExternalFulfillmentType.ECOMMERCE_DIRECT,
            fulfillmentSource,
            courierId: carrierCode || awbNumber ? 1 : undefined,
            awbNumber: awbNumber.trim() || undefined,
            remarks: remarks.trim() || undefined,
          });
          successfulRefs.push(target.executionRefNo || String(target.executionId));
          if (resolved.length === 1) {
            toast.success(
              res?.message ||
                `Execution ${target.executionRefNo} (#${target.executionId}) marked as Marketplace Direct successfully!`
            );
          }
        }

        if (resolved.length > 1) {
          toast.success(`Marked ${successfulRefs.length} executions as Marketplace Direct successfully!`);
        }

        setSingleIdInput('');
        setCarrierCode('');
        setAwbNumber('');
        setRemarks('');
        onSuccess(successfulRefs);
        onClose();
      } catch (err: any) {
        const msg =
          err.response?.data?.message ||
          err.message ||
          'Failed to mark execution as marketplace direct.';
        toast.error(msg);
      } finally {
        setSubmitting(false);
      }
    } else {
      // Batch mode
      if (parsedBatchIds.length === 0) {
        toast.error('Please enter at least one Order Ref, Execution Ref, or Execution ID');
        return;
      }

      setSubmitting(true);
      let successCount = 0;
      let failCount = 0;
      const successfulIds: string[] = [];
      let firstError = '';

      const { resolved, errors: resolveErrors } = await externalFulfillmentService.resolveExecutionIds(parsedBatchIds);
      if (resolveErrors.length > 0) {
        failCount += resolveErrors.length;
        firstError = resolveErrors[0].message;
      }

      for (let i = 0; i < resolved.length; i++) {
        const target = resolved[i];
        setProgress({ current: i + 1, total: resolved.length });

        try {
          await externalFulfillmentService.markExecutionExternal(target.executionId, {
            externalFulfillmentType: ExternalFulfillmentType.ECOMMERCE_DIRECT,
            fulfillmentSource,
            courierId: carrierCode || awbNumber ? 1 : undefined,
            awbNumber: awbNumber.trim() ? `${awbNumber.trim()}-${i + 1}` : undefined,
            remarks: remarks.trim() || undefined,
          });
          successCount++;
          successfulIds.push(target.executionRefNo || String(target.executionId));
        } catch (err: any) {
          failCount++;
          if (!firstError) {
            firstError = err.response?.data?.message || err.message || 'Failed to mark order.';
          }
        }
      }

      setSubmitting(false);
      setProgress(null);

      if (failCount === 0) {
        toast.success(`Successfully marked all ${successCount} orders as Marketplace Direct!`);
      } else if (successCount > 0) {
        toast.info(`Marked ${successCount} orders successfully; ${failCount} failed.`);
      } else {
        toast.error(firstError || `Failed to mark orders.`);
      }

      if (successCount > 0) {
        setBatchTextarea('');
        setCarrierCode('');
        setAwbNumber('');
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
            <div className="w-10 h-10 rounded-2xl bg-amber-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-amber-500/20">
              <Store size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Mark Order as Marketplace Direct
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Amazon MCF & Flipkart Direct fulfillment (Type 2)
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

        {/* Mode Toggle Tabs */}
        <div className="p-4 pb-0 bg-slate-50/30 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('batch')}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-2 cursor-pointer ${
              mode === 'batch'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            <ListPlus size={14} />
            <span>Mark Batch Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('single')}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-2 cursor-pointer ${
              mode === 'single'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileCheck2 size={14} />
            <span>Mark Single Order</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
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
                placeholder="e.g. ZK07371088-165010287-P1 or 165010287"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-bold focus:ring-2 focus:ring-amber-500 outline-none transition-all"
              />
            </div>
          )}

          {mode === 'batch' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Execution Reference Numbers <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                    {parsedBatchIds.length} orders
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadSampleIds}
                    className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles size={11} /> Load Samples
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                required
                value={batchTextarea}
                onChange={(e) => setBatchTextarea(e.target.value)}
                placeholder={
                  'Paste multiple IDs (one per line, comma or space separated):\ne.g.\nZK07371088-165010287-P1\nZK07371105-165010286-P1'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:ring-2 focus:ring-amber-500 outline-none transition-all custom-scrollbar leading-relaxed"
              />
            </div>
          )}

          {/* Marketplace Source Selector */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Marketplace Source
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFulfillmentSource(FulfillmentSource.AMAZON)}
                className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  fulfillmentSource === FulfillmentSource.AMAZON
                    ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/10 font-bold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                }`}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                <span>Amazon MCF (Source 3)</span>
              </button>

              <button
                type="button"
                onClick={() => setFulfillmentSource(FulfillmentSource.FLIPKART)}
                className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  fulfillmentSource === FulfillmentSource.FLIPKART
                    ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/10 font-bold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                }`}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                <span>Flipkart Direct (Source 4)</span>
              </button>
            </div>
          </div>

          {/* Optional Courier & AWB */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Carrier Code (Optional)
              </label>
              <input
                type="text"
                value={carrierCode}
                onChange={(e) => setCarrierCode(e.target.value)}
                placeholder="e.g. DELHIVERY"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                AWB Tracking No (Optional)
              </label>
              <input
                type="text"
                value={awbNumber}
                onChange={(e) => setAwbNumber(e.target.value)}
                placeholder="e.g. AMZ-MCF-998877"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Fulfilled via Amazon MCF warehouse stock"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
            />
          </div>

          {progress && (
            <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300">
              <span className="flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" /> Submitting order {progress.current}{' '}
                of {progress.total}...
              </span>
              <span>{Math.round((progress.current / progress.total) * 100)}%</span>
            </div>
          )}

          {/* Workflow Note */}
          <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50 rounded-xl text-amber-800 dark:text-amber-300 text-[11px] flex items-start gap-2">
            <Info size={14} className="text-amber-600 shrink-0 mt-0.5" />
            <span>
              If AWB tracking is provided, orders move directly to{' '}
              <strong>Active Shipments (Status 5)</strong>.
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
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold transition-all shadow-md shadow-amber-500/20 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>
                    {mode === 'batch'
                      ? `Mark ${parsedBatchIds.length || ''} Batch Orders`
                      : 'Mark Marketplace Direct'}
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
