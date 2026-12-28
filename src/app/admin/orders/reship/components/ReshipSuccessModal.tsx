'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  X,
  Copy,
  Check,
  Truck,
  Hash,
  Package,
  Barcode,
  MapPin,
  Phone,
} from 'lucide-react';
import { CourierItem, ReshipSubmitResponse } from '@/services/orderExceptions.service';
import { toast } from 'sonner';

interface ReshipSuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ReshipSubmitResponse['data'] | null;
  courierList?: any[];
  onProceedToWorkflow?: () => void;
}

export function ReshipSuccessModal({
  isOpen,
  onClose,
  data,
  courierList = [],
  onProceedToWorkflow,
}: ReshipSuccessModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen || !data) return null;

  // Resolve Courier Name from courierId matching courier API
  const matchedCourier = data.courierId
    ? courierList.find((c) => c.id === data.courierId)
    : null;
  const courierDisplayName =
    matchedCourier?.courierName ||
    data.courierName ||
    (data.courierId ? `Courier #${data.courierId}` : 'Standard Dispatch');

  const handleCopy = (text: string, key: string, label: string) => {
    if (!text || text === 'N/A') return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied ${label}: ${text}`);
    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  const handleCopyAll = () => {
    const summary = [
      `Execution Ref No: ${data.executionRefNo || 'N/A'}`,
      `Courier: ${courierDisplayName}`,
      `AWB Number: ${data.awbNumber || 'N/A'}`,
      `Pack Ref No: ${data.packRefNo || 'N/A'}`,
    ].join('\n');

    navigator.clipboard.writeText(summary);
    toast.success('All dispatch details copied to clipboard');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-emerald-50/50 dark:bg-emerald-950/20">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Reshipment Booked Successfully!
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                The replacement order has been generated with dispatch references.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body: 4 Requested Fields */}
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* 1. Execution Ref No */}
            <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                  <Hash size={13} />
                  Execution Ref No
                </span>
                {data.executionRefNo && (
                  <button
                    type="button"
                    onClick={() => handleCopy(data.executionRefNo || '', 'execRef', 'Execution Ref')}
                    className="text-slate-400 hover:text-blue-600 transition-colors flex items-center gap-1 cursor-pointer lowercase font-medium"
                  >
                    {copiedKey === 'execRef' ? (
                      <span className="text-emerald-600 flex items-center gap-0.5">
                        <Check size={11} /> copied
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5">
                        <Copy size={11} /> copy
                      </span>
                    )}
                  </button>
                )}
              </div>
              <p className="text-sm font-black font-mono text-slate-900 dark:text-white select-all break-all">
                {data.executionRefNo || 'N/A'}
              </p>
            </div>

            {/* 2. Courier (Resolved from Courier API via courierId) */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <Truck size={13} />
                  Courier
                </span>
                {data.courierId && (
                  <span className="text-[10px] text-slate-400 font-mono">
                    ID: {data.courierId}
                  </span>
                )}
              </div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate" title={courierDisplayName}>
                {courierDisplayName}
              </p>
            </div>

            {/* 3. AWB Number */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 text-purple-600 dark:text-purple-400">
                  <Barcode size={13} />
                  AWB Number
                </span>
                {data.awbNumber && (
                  <button
                    type="button"
                    onClick={() => handleCopy(data.awbNumber || '', 'awb', 'AWB Number')}
                    className="text-slate-400 hover:text-purple-600 transition-colors flex items-center gap-1 cursor-pointer lowercase font-medium"
                  >
                    {copiedKey === 'awb' ? (
                      <span className="text-emerald-600 flex items-center gap-0.5">
                        <Check size={11} /> copied
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5">
                        <Copy size={11} /> copy
                      </span>
                    )}
                  </button>
                )}
              </div>
              <p className="text-sm font-black font-mono text-slate-900 dark:text-white select-all truncate" title={data.awbNumber || 'N/A'}>
                {data.awbNumber || 'N/A'}
              </p>
            </div>

            {/* 4. Pack Ref No */}
            <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <Package size={13} />
                  Pack Ref No
                </span>
                {data.packRefNo && (
                  <button
                    type="button"
                    onClick={() => handleCopy(data.packRefNo || '', 'packRef', 'Pack Ref')}
                    className="text-slate-400 hover:text-amber-600 transition-colors flex items-center gap-1 cursor-pointer lowercase font-medium"
                  >
                    {copiedKey === 'packRef' ? (
                      <span className="text-emerald-600 flex items-center gap-0.5">
                        <Check size={11} /> copied
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5">
                        <Copy size={11} /> copy
                      </span>
                    )}
                  </button>
                )}
              </div>
              <p className="text-sm font-black font-mono text-slate-900 dark:text-white select-all">
                {data.packRefNo || 'N/A'}
              </p>
            </div>
          </div>

          {/* Delivery Destination Summary (if present) */}
          {(data.city || data.state || data.pincode || data.mobile) && (
            <div className="p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <MapPin size={13} className="text-slate-400 shrink-0" />
                <span className="font-medium truncate">
                  {[data.city, data.state, data.pincode].filter(Boolean).join(', ')}
                </span>
              </div>
              {data.mobile && (
                <div className="flex items-center gap-1 font-mono text-[11px] text-slate-500">
                  <Phone size={11} />
                  <span>{data.mobile}</span>
                </div>
              )}
            </div>
          )}

          {/* Workflow Guide Notice */}
          <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 space-y-1">
            <span className="font-bold flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
              <CheckCircle2 size={13} /> Next Workflow Steps Ready:
            </span>
            <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80">
              Execution #{data.id || data.executionId} is created (Status 4: Courier Assigned). You can now generate carrier AWB online, re-assign courier if needed, or print the single-reship invoice with 'R' watermark.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCopyAll}
            className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Copy size={13} />
            <span>Copy Details</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onProceedToWorkflow) {
                onProceedToWorkflow();
              }
            }}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <span>Proceed to Workflow</span>
            <span className="text-sm font-black">&rarr;</span>
          </button>
        </div>
      </div>
    </div>
  );
}
