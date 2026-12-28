'use client';

import React, { useState, useEffect } from 'react';
import {
  Truck,
  X,
  Loader2,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import { toast } from 'sonner';
import { externalFulfillmentService } from '@/services/externalFulfillment.service';

interface UpdateShippingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  executionId?: number | null;
  executionRefNo?: string | null;
  currentCourierName?: string | null;
  currentAwbNumber?: string | null;
}

export const UpdateShippingModal: React.FC<UpdateShippingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  executionId,
  executionRefNo,
  currentCourierName,
  currentAwbNumber,
}) => {
  const [courierName, setCourierName] = useState<string>('');
  const [awbNumber, setAwbNumber] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setCourierName(currentCourierName || '');
      setAwbNumber(currentAwbNumber || '');
    }
  }, [isOpen, currentCourierName, currentAwbNumber]);

  if (!isOpen || !executionId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!awbNumber.trim()) {
      toast.error('Please enter a valid AWB Tracking Number');
      return;
    }

    setSubmitting(true);
    try {
      await externalFulfillmentService.updateShipping(executionId, {
        awbNumber: awbNumber.trim(),
        courierId: 1, // Standard External Courier code
        externalCourierName: courierName.trim() || undefined,
      });

      toast.success(
        `Shipping details updated for ${executionRefNo || `Execution #${executionId}`}!`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to update shipping details.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const commonCouriers = ['Delhivery', 'Bluedart', 'Trackon', 'DTDC', 'Xpressbees', 'Shadowfax', 'Amazon Logistics'];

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
                Update External Shipping Details
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Target Execution: <strong className="font-mono text-blue-600 dark:text-blue-400">{executionRefNo || `#${executionId}`}</strong>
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

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              External Carrier Name <span className="text-slate-400 font-normal">(e.g. Delhivery, Bluedart, Trackon)</span>
            </label>
            <input
              type="text"
              value={courierName}
              onChange={(e) => setCourierName(e.target.value)}
              placeholder="Enter carrier name or select below"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            />
            
            {/* Quick Pill Suggestions */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[11px] font-semibold text-slate-400">Quick suggestions:</span>
              {commonCouriers.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setCourierName(c)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-all cursor-pointer ${
                    courierName.toLowerCase() === c.toLowerCase()
                      ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              AWB Tracking Number <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={awbNumber}
              onChange={(e) => setAwbNumber(e.target.value)}
              placeholder="e.g. DEL77889911 or TRACK100293"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-bold focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            />
          </div>

          <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-2xl flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-[11px] text-blue-900 dark:text-blue-200 font-medium">
              Submitting will automatically transition execution status to <strong>AWB_ASSIGNED (Status 5)</strong>, set <code>courierId = 1L</code> in courier-service, and preserve the carrier name in <code>external_courier_name</code>.
            </div>
          </div>

          {/* Footer Buttons */}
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
              disabled={submitting || !awbNumber.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <Truck size={14} />
                  <span>Assign Tracking & Move to In-Transit</span>
                </>
              )}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
