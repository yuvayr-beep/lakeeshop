'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, Copy, Check, Package, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { BulkAlternateAssignmentResponseDto } from '@/services/alternateStockAssign.service';
import { toast } from 'sonner';

interface AssignmentResultModalProps {
  open: boolean;
  onClose: () => void;
  result: BulkAlternateAssignmentResponseDto | null;
  onClearAndReset?: () => void;
}

export default function AssignmentResultModal({
  open,
  onClose,
  result,
  onClearAndReset,
}: AssignmentResultModalProps) {
  const [copiedPacks, setCopiedPacks] = useState(false);

  if (!result || !result.data) return null;

  const { successCount, failureCount, results } = result.data;
  const totalCount = results?.length || 0;

  // Extract all generated pack reference numbers
  const packRefNos = results
    ?.filter((r) => r.success && r.packRefNo)
    .map((r) => r.packRefNo as string) || [];

  const handleCopyPackRefs = () => {
    if (packRefNos.length === 0) return;
    navigator.clipboard.writeText(packRefNos.join('\n'));
    setCopiedPacks(true);
    toast.success(`Copied ${packRefNos.length} Pack Reference Number(s)`);
    setTimeout(() => setCopiedPacks(false), 2000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Alternate Stock Assignment Result"
      subtitle={result.message || 'Bulk execution completed'}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div>
            {packRefNos.length > 0 && (
              <button
                type="button"
                onClick={handleCopyPackRefs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-2xs"
              >
                {copiedPacks ? (
                  <Check size={14} className="text-emerald-500" />
                ) : (
                  <Copy size={14} />
                )}
                <span>Copy Pack Ref Nos ({packRefNos.length})</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onClearAndReset && (
              <button
                type="button"
                onClick={() => {
                  onClearAndReset();
                  onClose();
                }}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
              >
                Start New Batch
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer shadow-2xs"
            >
              Done
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3 text-center">
            <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Processed
            </span>
            <span className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {totalCount}
            </span>
          </div>

          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 text-center">
            <span className="block text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              Successful
            </span>
            <span className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {successCount}
            </span>
          </div>

          <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl p-3 text-center">
            <span className="block text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              Failed
            </span>
            <span className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
              {failureCount}
            </span>
          </div>
        </div>

        {/* Results Details Table */}
        <div className="border border-slate-200 dark:border-slate-700/60 rounded-xl overflow-hidden shadow-2xs">
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Execution Ref No</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Pack Ref No</th>
                  <th className="py-2.5 px-3">Message / Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((item, idx) => (
                  <tr
                    key={item.executionRefNo || idx}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {item.executionRefNo}
                    </td>
                    <td className="py-2.5 px-3">
                      {item.success ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          <CheckCircle2 size={11} /> SUCCESS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                          <XCircle size={11} /> FAILED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {item.packRefNo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-[11px]">
                          <Package size={12} />
                          {item.packRefNo}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-[11px]">None</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 text-[11px]">
                      {item.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
