'use client';

import React, { useState, useMemo } from 'react';
import {
  FileCheck,
  AlertOctagon,
  CheckCircle2,
  ArrowRight,
  Trash2,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { BatchUploadResponse } from '@/types/batchOrder';
import { DeleteBatchModal } from './DeleteBatchModal';
import {
  FixDateFormatModal,
  getErrorReasonText,
  isDateFormatFailure,
} from './FixDateFormatModal';

interface Step2ReviewCountProps {
  batchId: number;
  uploadData: BatchUploadResponse | null;
  onNext: () => void;
  onAbort: () => void;
  onSelectBatch?: (batchId: number) => void;
  templateId?: number | null;
  clientId?: number | null;
  onUpdateUploadData?: (data: Partial<BatchUploadResponse>) => void;
}

export const Step2ReviewCount: React.FC<Step2ReviewCountProps> = ({
  batchId,
  uploadData,
  onNext,
  onAbort,
  onSelectBatch,
  templateId,
  clientId,
  onUpdateUploadData,
}) => {
  const [showAbortModal, setShowAbortModal] = useState<boolean>(false);
  const [showFixDateModal, setShowFixDateModal] = useState<boolean>(false);

  // Local overrides when dates are re-parsed successfully
  const [localPassRows, setLocalPassRows] = useState<number | null>(null);
  const [localFailRows, setLocalFailRows] = useState<number | null>(null);
  const [localFailures, setLocalFailures] = useState<any[] | null>(null);

  const totalRows = uploadData?.totalRows ?? 0;
  const passRows = localPassRows !== null ? localPassRows : (uploadData?.savedRows ?? 0);
  const failRows = localFailRows !== null ? localFailRows : (uploadData?.failedRows ?? 0);
  const failRowsList = localFailures !== null ? localFailures : (uploadData?.failures || []);
  const batchIds = uploadData?.batchIds || (batchId ? [batchId] : []);
  const effectiveTemplateId = templateId || uploadData?.templateId || null;

  // Identify date-related failure rows
  const dateFailures = useMemo(() => {
    return failRowsList.filter((f: any) => {
      const text = getErrorReasonText(f);
      return isDateFormatFailure(text);
    });
  }, [failRowsList]);

  // Extract sample supplied values from detected date errors
  const sampleSupplied = useMemo(() => {
    for (const f of dateFailures) {
      const text = getErrorReasonText(f);
      const match = text.match(/supplied[:\s]+['"]?([^'",\)]+)['"]?/i);
      if (match) return match[1].trim();
    }
    return '';
  }, [dateFailures]);

  const handleDateReparseSuccess = (updatedSummary?: any) => {
    const remainingFailures = failRowsList.filter(
      (f: any) => !isDateFormatFailure(getErrorReasonText(f))
    );
    const dateResolvedCount = failRowsList.length - remainingFailures.length;
    const newPass =
      updatedSummary?.passRows ?? Math.min(totalRows, passRows + dateResolvedCount);
    const newFail = updatedSummary?.failRows ?? remainingFailures.length;

    setLocalPassRows(newPass);
    setLocalFailRows(newFail);
    setLocalFailures(remainingFailures);

    if (onUpdateUploadData) {
      onUpdateUploadData({
        savedRows: newPass,
        failedRows: newFail,
        failures: remainingFailures,
      });
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Header with Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
            <FileCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Parsed Reship Record Summary
            </h2>
            <p className="text-xs text-slate-500">
              {batchIds.length > 1
                ? `${batchIds.length} Program Batches generated from order file (Batch IDs: ${batchIds.join(', ')})`
                : `Batch #${batchId} parsing counts and initial validation check`}
            </p>
          </div>
        </div>

        {/* Action Controls at End of Header */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onAbort}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-all cursor-pointer"
          >
            Save (&amp;) Exit
          </button>
          <button
            type="button"
            onClick={() => setShowAbortModal(true)}
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-bold text-red-600 shadow-2xs hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-400 transition-all cursor-pointer"
          >
            Abort
          </button>
          <button
            type="button"
            onClick={onNext}
            className="rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition-all cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>

      {/* Duplicate Batch Warning Banner */}
      {uploadData?.duplicateBatchId && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertOctagon className="h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <span className="font-bold">Duplicate Batch Notice:</span> Existing Batch reference #{uploadData.duplicateBatchId} detected for this client.
          </div>
        </div>
      )}

      {/* Multiple Program Batches Breakdown */}
      {batchIds.length > 1 && (
        <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-4 dark:border-purple-900/60 dark:bg-purple-950/30 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600 text-white font-extrabold text-xs shadow-xs">
                {batchIds.length}
              </div>
              <div>
                <h3 className="text-xs font-bold text-purple-900 dark:text-purple-100">
                  Multiple Program Batches Generated
                </h3>
                <p className="text-[11px] text-purple-700 dark:text-purple-300">
                  This client order file contains multiple programs. The system partitioned the orders into {batchIds.length} separate batches.
                </p>
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/60 px-2.5 py-1 rounded-full border border-purple-200 dark:border-purple-800 self-start sm:self-auto">
              {batchIds.length} Programs Handled
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {batchIds.map((bId) => {
              const isSelected = bId === batchId;
              return (
                <button
                  key={bId}
                  type="button"
                  onClick={() => onSelectBatch?.(bId)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all ${
                    isSelected
                      ? 'bg-purple-600 text-white shadow-sm ring-2 ring-purple-500/40 cursor-default'
                      : 'bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer'
                  }`}
                >
                  <span>Batch #{bId}</span>
                  {isSelected && (
                    <span className="text-[9px] uppercase font-sans font-extrabold bg-purple-800 px-1 py-0.5 rounded text-purple-100">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
            Total Reship Records
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {totalRows}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Parsed Pass Count</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {passRows}
          </div>
        </div>

        <div className="rounded-xl border border-red-100 bg-red-50/50 p-4 dark:border-red-900/40 dark:bg-red-950/20">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
            <AlertOctagon className="h-3.5 w-3.5" />
            <span>Parsed Fail Count</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-red-600 dark:text-red-400">
            {failRows}
          </div>
        </div>
      </div>

      {/* Date Parsing Error Alert Banner & Quick Action */}
      {dateFailures.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/40 p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400 rounded-xl shrink-0 mt-0.5">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-amber-900 dark:text-amber-100">
                    Date Format Parsing Failures Detected ({dateFailures.length} row{dateFailures.length > 1 ? 's' : ''} affected)
                  </h4>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-amber-200 dark:bg-amber-800/80 text-amber-900 dark:text-amber-100 rounded-full">
                    Action Required
                  </span>
                </div>
                <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-1 leading-relaxed">
                  The order file contains date/datetime values
                  {sampleSupplied ? (
                    <>
                      {' '}(e.g. <code className="font-bold text-amber-900 dark:text-amber-100">&apos;{sampleSupplied}&apos;</code>)
                    </>
                  ) : null}{' '}
                  that don&apos;t match the template pattern.
                  You can update the template date format and re-parse Batch #{batchId} immediately without re-uploading the file.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setShowFixDateModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white px-4 py-2 text-xs font-bold shadow-md shadow-amber-600/20 transition-all cursor-pointer"
              >
                <Calendar className="h-4 w-4" />
                <span>Fix Date Format &amp; Re-validate</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Failed Row Numbers List */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Parsing Failure Row Numbers ({failRowsList.length})
          </label>
          {failRowsList.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFixDateModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 hover:underline cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Edit Date Formats &amp; Re-parse</span>
            </button>
          )}
        </div>

        <div className="min-h-[50px] rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {failRowsList.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {failRowsList.map((f: any, idx: number) => {
                const rowNum =
                  typeof f === 'object' && f !== null
                    ? f.rowNo ?? f.rowNumber ?? f.row_no ?? f.row ?? idx + 1
                    : f;
                const reasonText = getErrorReasonText(f);
                const isDateErr = isDateFormatFailure(reasonText);

                const rowNumDisplay =
                  typeof rowNum === 'object' && rowNum !== null
                    ? JSON.stringify(rowNum)
                    : String(rowNum);
                const reasonDisplay =
                  typeof reasonText === 'object' && reasonText !== null
                    ? JSON.stringify(reasonText)
                    : String(reasonText);

                return (
                  <span
                    key={idx}
                    onClick={() => isDateErr && setShowFixDateModal(true)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-semibold border transition-all ${
                      isDateErr
                        ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900 cursor-pointer hover:ring-2 hover:ring-amber-500/40'
                        : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900'
                    }`}
                    title={
                      isDateErr
                        ? `${reasonDisplay} (Click to fix date format)`
                        : reasonDisplay || undefined
                    }
                  >
                    {isDateErr && (
                      <Calendar className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <span>Row #{rowNumDisplay}</span>
                    {reasonDisplay ? (
                      <span className="font-normal opacity-90">({reasonDisplay})</span>
                    ) : null}
                  </span>
                );
              })}
            </div>
          ) : (
            <span className="text-slate-400 italic">
              No parsing row failures detected. All rows imported successfully.
            </span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setShowAbortModal(true)}
          className="flex items-center gap-1.5 rounded-xl border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Trash2 className="h-4 w-4" />
          Abort Batch
        </button>
        <button
          type="button"
          onClick={onNext}
          className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition-all"
        >
          <span>Proceed to Validation Wizard</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Delete / Abort Batch Modal */}
      <DeleteBatchModal
        isOpen={showAbortModal}
        onClose={() => setShowAbortModal(false)}
        onSuccess={onAbort}
        batchId={batchId}
        title={`Abort Batch #${uploadData?.batchNo || `202600${batchId}`}?`}
        actionLabel="Abort Batch"
      />

      {/* Fix Date Format & Re-validate Modal */}
      <FixDateFormatModal
        isOpen={showFixDateModal}
        onClose={() => setShowFixDateModal(false)}
        batchId={batchId}
        templateId={effectiveTemplateId}
        clientId={clientId}
        failures={failRowsList}
        onSuccess={handleDateReparseSuccess}
      />
    </div>
  );
};
