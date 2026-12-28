'use client';

import React from 'react';
import {
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download,
  Printer,
  Clock,
  FileText,
} from 'lucide-react';
import { deliverPdfBlob } from '@/lib/pdfUtils';

export interface ReshipPrintItemStatus {
  executionId: number;
  executionRefNo: string;
  orderRefNo?: string | null;
  awbNumber?: string | null;
  shipMode?: string | null;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'WARNING' | 'FAILED';
  message: string;
  companionMerged?: boolean;
}

export interface ReshipBatchPrintJobState {
  active: boolean;
  finished: boolean;
  formatLabel: string;
  docType: string;
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  mergedFileName?: string;
  mergedBlob?: Blob | null;
  items: ReshipPrintItemStatus[];
}

interface ReshipPrintProgressModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobState: ReshipBatchPrintJobState | null;
}

const formatFileSize = (bytes?: number | null): string => {
  if (bytes === null || bytes === undefined || isNaN(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export function ReshipPrintProgressModal({
  isOpen,
  onClose,
  jobState,
}: ReshipPrintProgressModalProps) {
  if (!isOpen || !jobState) return null;

  const isRunning = jobState.active && !jobState.finished;
  const hasFailures = jobState.failed > 0;
  const hasPdf = Boolean(jobState.mergedBlob && jobState.mergedFileName);

  const progressPercentage =
    jobState.total > 0 ? Math.min(100, Math.round((jobState.processed / jobState.total) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Bar */}
        <div
          className={`px-6 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 ${
            jobState.finished && !hasFailures
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
              : jobState.finished && jobState.succeeded === 0
                ? 'bg-red-50/70 dark:bg-red-950/30'
                : 'bg-blue-50/70 dark:bg-blue-950/30'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-2xl flex items-center justify-center border shadow-2xs ${
                jobState.finished && !hasFailures
                  ? 'bg-emerald-100 text-emerald-600 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-400 dark:border-emerald-800'
                  : jobState.finished && jobState.succeeded === 0
                    ? 'bg-red-100 text-red-600 border-red-200 dark:bg-red-900/50 dark:text-red-400 dark:border-red-800'
                    : 'bg-blue-100 text-blue-600 border-blue-200 dark:bg-blue-900/50 dark:text-blue-400 dark:border-blue-800'
              }`}
            >
              {isRunning ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : jobState.finished && !hasFailures ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : jobState.finished && jobState.succeeded === 0 ? (
                <AlertCircle className="h-5 w-5" />
              ) : (
                <Printer className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Batch Reship Print — {jobState.formatLabel}</span>
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {jobState.docType}
                </span>
              </h3>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                {jobState.processed} / {jobState.total} order(s) processed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isRunning}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
            title={isRunning ? 'Wait for print job to finish' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto scrollbar-thin">
          {/* Status & Progress Banner */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                {isRunning && (
                  <>
                    <Clock className="h-3.5 w-3.5 text-blue-600 animate-pulse" />
                    <span>Generating reship PDFs (with SURFACE companion merge where applicable)...</span>
                  </>
                )}
                {jobState.finished && !hasFailures && (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    All reship print PDFs generated &amp; delivered!
                  </span>
                )}
                {jobState.finished && hasFailures && jobState.succeeded > 0 && (
                  <span className="text-amber-600 dark:text-amber-400">
                    Completed with {jobState.failed} failed item(s); PDF generated for {jobState.succeeded} item(s).
                  </span>
                )}
                {jobState.finished && jobState.succeeded === 0 && (
                  <span className="text-red-600 dark:text-red-400">
                    Failed to generate reship PDFs.
                  </span>
                )}
              </span>

              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {progressPercentage}%
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
              <div
                className={`h-full transition-all duration-300 rounded-full ${
                  jobState.finished && !hasFailures
                    ? 'bg-emerald-500'
                    : jobState.finished && jobState.succeeded === 0
                      ? 'bg-red-500'
                      : 'bg-blue-600'
                }`}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>

          {/* Key Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
              <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                Total Selected
              </p>
              <p className="text-base font-extrabold font-mono text-slate-900 dark:text-white mt-0.5">
                {jobState.total}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
              <p className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 tracking-wider">
                Succeeded
              </p>
              <p className="text-base font-extrabold font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
                {jobState.succeeded}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50">
              <p className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 tracking-wider">
                Failed
              </p>
              <p className="text-base font-extrabold font-mono text-rose-700 dark:text-rose-300 mt-0.5">
                {jobState.failed}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
              <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                PDF Size
              </p>
              <p className="text-base font-extrabold font-mono text-slate-900 dark:text-white mt-0.5">
                {jobState.mergedBlob ? formatFileSize(jobState.mergedBlob.size) : '-'}
              </p>
            </div>
          </div>

          {/* Ready PDF Filename Card */}
          {hasPdf && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 truncate">
                    {jobState.mergedFileName}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                    Generated PDF ready ({formatFileSize(jobState.mergedBlob?.size)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (jobState.mergedBlob && jobState.mergedFileName) {
                    deliverPdfBlob(jobState.mergedBlob, jobState.mergedFileName, { autoDownload: true });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF</span>
              </button>
            </div>
          )}

          {/* Per-item execution status table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-500">
                  <th className="py-2 px-3">Exec Ref / Order</th>
                  <th className="py-2 px-2">Mode</th>
                  <th className="py-2 px-3">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobState.items.map((item) => (
                  <tr key={item.executionId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-2 px-3">
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-100">
                        {item.executionRefNo || `#${item.executionId}`}
                      </div>
                      {item.orderRefNo && (
                        <div className="text-[10px] font-mono text-slate-400">
                          {item.orderRefNo} {item.awbNumber ? `• AWB: ${item.awbNumber}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {item.shipMode || '-'}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-1.5">
                        {item.status === 'PROCESSING' && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0" />
                        )}
                        {item.status === 'COMPLETED' && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        )}
                        {item.status === 'WARNING' && (
                          <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        )}
                        {item.status === 'FAILED' && (
                          <AlertCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                        )}
                        <span
                          className={`text-[11px] ${
                            item.status === 'FAILED'
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : item.status === 'WARNING'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.message}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isRunning}
            className="px-5 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl transition-colors cursor-pointer disabled:opacity-40"
          >
            {isRunning ? 'Processing...' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
