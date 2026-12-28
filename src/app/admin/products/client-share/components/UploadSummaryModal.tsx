'use client';
import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Copy,
  Check,
  FileSpreadsheet,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export interface UploadResultItem {
  key?: string;
  success?: boolean;
  message?: string;
  error?: string;
  [key: string]: any;
}

export interface UploadSummaryModalProps {
  open: boolean;
  onClose: () => void;
  fileName?: string;
  mode?: string;
  total: number;
  passed: number;
  failed: number;
  failedItems: UploadResultItem[];
  successfulItems?: UploadResultItem[];
}

export default function UploadSummaryModal({
  open,
  onClose,
  fileName = 'upload_file.xlsx',
  mode = 'add',
  total,
  passed,
  failed,
  failedItems = [],
  successfulItems = [],
}: UploadSummaryModalProps) {
  const [activeTab, setActiveTab] = useState<'failed' | 'passed'>(failed > 0 ? 'failed' : 'passed');
  const [copied, setCopied] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');

  if (!open) return null;

  const getModeLabel = (m: string) => {
    switch (m) {
      case 'add':
        return 'Bulk Add Product Shares';
      case 'approve':
        return 'Bulk Approve Shares';
      case 'block':
        return 'Bulk Block Shares';
      case 'unblock':
        return 'Bulk Unblock Shares';
      case 'priceChange':
        return 'Bulk Price Change';
      default:
        return 'Bulk Upload';
    }
  };

  const handleCopyErrors = () => {
    const errorText = failedItems
      .map((item, idx) => {
        const keyText = item.key ? `[${item.key}] ` : '';
        const msg = item.message || item.error || 'Failed to process row';
        return `${idx + 1}. ${keyText}${msg}`;
      })
      .join('\n');

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(errorText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const filteredFailed = failedItems.filter((item) => {
    if (!searchFilter.trim()) return true;
    const term = searchFilter.toLowerCase();
    const key = (item.key || '').toLowerCase();
    const msg = (item.message || item.error || '').toLowerCase();
    return key.includes(term) || msg.includes(term);
  });

  const filteredPassed = successfulItems.filter((item) => {
    if (!searchFilter.trim()) return true;
    const term = searchFilter.toLowerCase();
    const key = (item.key || '').toLowerCase();
    const msg = (item.message || '').toLowerCase();
    return key.includes(term) || msg.includes(term);
  });

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl ${
                failed > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-900/40'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/40'
              }`}
            >
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Upload Results Summary
                </h3>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {getModeLabel(mode)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-md">
                File:{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{fileName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          {/* Stat Cards: Total, Passed, Failed */}
          <div className="grid grid-cols-3 gap-3">
            {/* Total */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total
                </span>
                <p className="text-2xl font-black text-slate-800 dark:text-white mt-0.5 tabular-nums">
                  {total}
                </p>
              </div>
              <div className="p-2 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                <Layers size={18} />
              </div>
            </div>

            {/* Passed */}
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                  Pass
                </span>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                  {passed}
                </p>
              </div>
              <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={18} />
              </div>
            </div>

            {/* Failed */}
            <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider">
                  Failed
                </span>
                <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                  {failed}
                </p>
              </div>
              <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400">
                <XCircle size={18} />
              </div>
            </div>
          </div>

          {/* Status Message Alert */}
          {failed > 0 ? (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/40 flex items-start gap-2.5">
              <AlertTriangle
                size={16}
                className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
              />
              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed font-medium">
                {passed > 0
                  ? `Successfully applied ${passed} rows. However, ${failed} row${
                      failed > 1 ? 's' : ''
                    } encountered errors and could not be processed. Review the details below.`
                  : `All ${failed} row${
                      failed > 1 ? 's' : ''
                    } failed to process. Review the error details below.`}
              </p>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/40 flex items-center gap-2.5">
              <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                All {total} rows have been processed and saved successfully!
              </p>
            </div>
          )}

          {/* Details Section */}
          <div className="space-y-3">
            {/* Tabs for Failed vs Passed */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('failed')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === 'failed'
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <XCircle size={14} />
                  <span>Failed Rows ({failed})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('passed')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === 'passed'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <CheckCircle2 size={14} />
                  <span>Passed Rows ({passed})</span>
                </button>
              </div>

              {activeTab === 'failed' && failed > 0 && (
                <button
                  type="button"
                  onClick={handleCopyErrors}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check size={12} className="text-emerald-600" />
                      <span className="text-emerald-600">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy Errors</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Failed Rows List */}
            {activeTab === 'failed' && (
              <div className="space-y-2">
                {failedItems.length > 5 && (
                  <input
                    type="text"
                    placeholder="Filter failed rows by SKU or message..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-200"
                  />
                )}
                {filteredFailed.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400 font-medium">
                    {failed === 0
                      ? 'No failed rows! All records succeeded.'
                      : 'No rows match filter.'}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredFailed.map((item, idx) => (
                      <div
                        key={`fail-${idx}-${item.key || idx}`}
                        className="pt-2 first:pt-0 flex items-start gap-2.5 text-xs"
                      >
                        <div className="shrink-0 mt-0.5">
                          <XCircle size={14} className="text-rose-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          {item.key && (
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] mr-2">
                              {item.key}
                            </span>
                          )}
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            {item.message || item.error || 'Failed to process row'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Passed Rows List */}
            {activeTab === 'passed' && (
              <div className="space-y-2">
                {successfulItems.length > 5 && (
                  <input
                    type="text"
                    placeholder="Filter passed rows by SKU or message..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-200"
                  />
                )}
                {filteredPassed.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400 font-medium">
                    {passed === 0 ? 'No successful rows processed.' : 'No rows match filter.'}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPassed.map((item, idx) => (
                      <div
                        key={`pass-${idx}-${item.key || idx}`}
                        className="pt-2 first:pt-0 flex items-start gap-2.5 text-xs"
                      >
                        <div className="shrink-0 mt-0.5">
                          <CheckCircle2 size={14} className="text-emerald-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          {item.key && (
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] mr-2">
                              {item.key}
                            </span>
                          )}
                          <span className="text-slate-700 dark:text-slate-300">
                            {item.message || 'Updated successfully'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer with Close Button */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm hover:shadow transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
