'use client';

import React, { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  PackagePlus,
  HelpCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { warehousePickingService } from '@/services/warehousePicking.service';

interface GeneratePickingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const GeneratePickingModal: React.FC<GeneratePickingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'ALL' | 'SPECIFIC'>('ALL');
  const [orderIdsInput, setOrderIdsInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    let orderIds: string[] | undefined = undefined;

    if (mode === 'SPECIFIC') {
      const rawTokens = orderIdsInput
        .split(/[\s,;\n\r]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (rawTokens.length === 0) {
        toast.error('Please enter at least one Order Execution ID.');
        return;
      }
      orderIds = rawTokens;
    }

    setLoading(true);
    try {
      const filename = await warehousePickingService.downloadPendingInvoiceList(orderIds);
      toast.success(
        `New picking batch generated successfully! Downloaded: ${filename}`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Failed to generate picking batch:', err);
      toast.error(err.message || 'Failed to generate picking list batch.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <PackagePlus size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-white">
                Generate Warehouse Picking List
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generates a new picking batch (ILB-...) and downloads the Excel sheet.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {/* Info Banner */}
          <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 rounded-2xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong className="font-semibold block mb-0.5">Batch Generation Notice:</strong>
              Executing this operation records a new official batch (e.g.{' '}
              <span className="font-mono font-bold text-amber-950 dark:text-amber-100">ILB-...</span>)
              and sets <code className="px-1 py-0.5 bg-amber-100 dark:bg-amber-900/40 rounded text-[11px] font-mono">invoice_list_date = NOW()</code> on all included order executions.
            </div>
          </div>

          {/* Selection Mode */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block uppercase tracking-wider">
              Select Orders to Include
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1.5 ${
                  mode === 'ALL'
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 ring-2 ring-blue-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">All Pending Orders</span>
                  <input
                    type="radio"
                    name="picking_mode"
                    checked={mode === 'ALL'}
                    onChange={() => setMode('ALL')}
                    className="text-blue-600"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Include all orders with assigned AWB (Status 6) awaiting picking.
                </p>
              </label>

              <label
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1.5 ${
                  mode === 'SPECIFIC'
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 ring-2 ring-blue-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Specific Execution IDs</span>
                  <input
                    type="radio"
                    name="picking_mode"
                    checked={mode === 'SPECIFIC'}
                    onChange={() => setMode('SPECIFIC')}
                    className="text-blue-600"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Target explicit Order Execution IDs for custom batch grouping.
                </p>
              </label>
            </div>
          </div>

          {/* Specific Order IDs Input */}
          {mode === 'SPECIFIC' && (
            <div className="space-y-2 animate-in fade-in duration-200">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Order Execution IDs</span>
                <span className="text-[11px] font-normal text-slate-400">
                  Comma, space, or newline separated
                </span>
              </label>
              <textarea
                rows={4}
                value={orderIdsInput}
                onChange={(e) => setOrderIdsInput(e.target.value)}
                placeholder="e.g. 1024, 1025, 1026&#10;1027&#10;1028"
                className="w-full p-3 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
          >
            {loading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <FileSpreadsheet size={15} />
            )}
            <span>Generate & Download Excel</span>
          </button>
        </div>
      </div>
    </div>
  );
};
