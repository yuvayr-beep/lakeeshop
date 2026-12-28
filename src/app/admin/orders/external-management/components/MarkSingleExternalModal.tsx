'use client';

import React, { useState } from 'react';
import {
  FileCheck2,
  X,
  Loader2,
  Truck,
  Store,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { externalFulfillmentService } from '@/services/externalFulfillment.service';
import { ExternalFulfillmentType, FulfillmentSource } from '@/types/externalFulfillment';

interface MarkSingleExternalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialType?: ExternalFulfillmentType;
}

export const MarkSingleExternalModal: React.FC<MarkSingleExternalModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialType = ExternalFulfillmentType.EXTERNAL_SUPPLIER,
}) => {
  const isSupplierFlow = initialType === ExternalFulfillmentType.EXTERNAL_SUPPLIER;

  const [executionIdInput, setExecutionIdInput] = useState<string>('');
  const [fulfillmentSource, setFulfillmentSource] = useState<number>(
    isSupplierFlow ? FulfillmentSource.EXTERNAL_VENDOR : FulfillmentSource.AMAZON
  );
  const [carrierCode, setCarrierCode] = useState<string>('');
  const [awbNumber, setAwbNumber] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanId = executionIdInput.trim();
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

      for (const target of resolved) {
        const res = await externalFulfillmentService.markExecutionExternal(target.executionId, {
          externalFulfillmentType: isSupplierFlow
            ? ExternalFulfillmentType.EXTERNAL_SUPPLIER
            : ExternalFulfillmentType.ECOMMERCE_DIRECT,
          fulfillmentSource: isSupplierFlow ? FulfillmentSource.EXTERNAL_VENDOR : fulfillmentSource,
          courierId: !isSupplierFlow && (carrierCode || awbNumber) ? 1 : undefined,
          awbNumber: !isSupplierFlow && awbNumber.trim() ? awbNumber.trim() : undefined,
          remarks: remarks.trim() || undefined,
        });

        if (resolved.length === 1) {
          toast.success(
            res?.message ||
              `Execution ${target.executionRefNo} (#${target.executionId}) marked as ${
                isSupplierFlow ? 'External Supply' : 'Marketplace Direct'
              } successfully!`
          );
        }
      }

      if (resolved.length > 1) {
        toast.success(
          `Marked ${resolved.length} executions for "${cleanId}" as ${
            isSupplierFlow ? 'External Supply' : 'Marketplace Direct'
          } successfully!`
        );
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to mark execution as external.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center font-bold text-sm shadow-md ${
                isSupplierFlow ? 'bg-blue-600 shadow-blue-500/20' : 'bg-amber-600 shadow-amber-500/20'
              }`}
            >
              {isSupplierFlow ? <Truck size={20} /> : <Store size={20} />}
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isSupplierFlow ? 'Mark Order for External Supply' : 'Mark Order as Marketplace Direct'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {isSupplierFlow
                  ? 'Vendor drop-ship via automated PO emails (Type 1)'
                  : 'Amazon MCF & Flipkart Direct fulfillment (Type 2)'}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Execution ID or Reference Number <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={executionIdInput}
              onChange={(e) => setExecutionIdInput(e.target.value)}
              placeholder={isSupplierFlow ? 'e.g. 130381 or EXE130381-P1' : 'e.g. 130389 or EXE45089'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-bold focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Only orders in <strong>ACCEPTED (Status 2)</strong> or unfulfilled pre-orders can be converted.
            </span>
          </div>

          {/* Marketplace Source Selection (Only for Marketplace Direct) */}
          {!isSupplierFlow && (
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
          )}

          {/* Optional Carrier Code & AWB (Only for Marketplace Direct) */}
          {!isSupplierFlow && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Carrier Code (Optional)
                </label>
                <input
                  type="text"
                  value={carrierCode}
                  onChange={(e) => setCarrierCode(e.target.value)}
                  placeholder="e.g. DELHIVERY or EKART"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:ring-1 focus:ring-amber-500 outline-none"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:ring-1 focus:ring-amber-500 outline-none"
                />
              </div>
            </div>
          )}

          {/* Remarks (Kept on both forms) */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                isSupplierFlow
                  ? 'e.g. Assigned to Supplier XYZ for direct dispatch'
                  : 'e.g. Dispatched via Amazon MCF network'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Note Info */}
          <div
            className={`p-3 rounded-xl text-[11px] flex items-start gap-2 ${
              isSupplierFlow
                ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 border border-blue-100 dark:border-blue-900/50'
                : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-100 dark:border-amber-900/50'
            }`}
          >
            <Info size={14} className="shrink-0 mt-0.5" />
            <span>
              {isSupplierFlow
                ? 'Assigns packRefNo and moves the order to Pending Supplier Dispatch for PO email.'
                : 'If AWB is provided, order moves directly to in-transit tracking.'}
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
              disabled={submitting || !executionIdInput.trim()}
              className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white font-bold transition-all shadow-md active:scale-95 cursor-pointer disabled:opacity-50 ${
                isSupplierFlow
                  ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                  : 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Marking...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>{isSupplierFlow ? 'Mark External Supply' : 'Mark Marketplace Direct'}</span>
                </>
              )}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
