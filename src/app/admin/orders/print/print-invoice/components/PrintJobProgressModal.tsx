'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download,
  Printer,
  RefreshCw,
  Clock,
  FileText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { PdfPrintJobResponse } from '@/types/invoicePrint';
import { invoicePrintService } from '@/services/invoicePrint.service';
import { toast } from 'sonner';

interface PrintJobProgressModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialJob: PdfPrintJobResponse | null;
  labelDescription?: string;
  onCompleted?: () => void;
}

const formatFileSize = (bytes?: number | null): string => {
  if (bytes === null || bytes === undefined || isNaN(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('en-IN');
  } catch {
    return iso;
  }
};

export function PrintJobProgressModal({
  isOpen,
  onClose,
  initialJob,
  labelDescription = 'Invoice Print Job',
  onCompleted,
}: PrintJobProgressModalProps) {
  const [jobData, setJobData] = useState<PdfPrintJobResponse | null>(initialJob);
  const [pollingError, setPollingError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [showRawResponse, setShowRawResponse] = useState<boolean>(false);

  const autoTriggeredRef = useRef<string | null>(null);
  const completedNotifiedRef = useRef<string | null>(null);

  const handleDownload = useCallback(
    async (targetJobId: string, filename?: string | null) => {
      try {
        setIsDownloading(true);
        await invoicePrintService.downloadGroupPrintJobPdf(targetJobId, filename);
        toast.success(`Downloaded ${filename || `invoice_${targetJobId}.pdf`}`);
      } catch (err: any) {
        console.error('Download print job PDF error:', err);
        const msg = err?.message || 'Failed to download generated PDF';
        toast.error(msg);
      } finally {
        setIsDownloading(false);
      }
    },
    []
  );

  const fetchJobStatus = useCallback(
    async (jobId: string, manual = false) => {
      if (manual) setIsRefreshing(true);
      try {
        const latest = await invoicePrintService.getGroupPrintJobStatus(jobId);
        setJobData(latest);
        setPollingError(null);

        const upperStatus = String(latest.status || '').toUpperCase();
        if (upperStatus === 'COMPLETED') {
          if (completedNotifiedRef.current !== jobId) {
            completedNotifiedRef.current = jobId;
            onCompleted?.();
          }
          if (autoTriggeredRef.current !== jobId) {
            autoTriggeredRef.current = jobId;
            await handleDownload(jobId, latest.filename);
          }
        }
        return latest;
      } catch (err: any) {
        console.error('Error checking print job status:', err);
        setPollingError(err?.message || 'Failed to fetch job status');
        return null;
      } finally {
        if (manual) setIsRefreshing(false);
      }
    },
    [handleDownload, onCompleted]
  );

  useEffect(() => {
    if (!isOpen || !initialJob?.jobId) {
      setJobData(null);
      setPollingError(null);
      return;
    }

    setJobData(initialJob);
    setPollingError(null);
    autoTriggeredRef.current = null;
    completedNotifiedRef.current = null;

    let active = true;
    let timerId: NodeJS.Timeout | null = null;

    const poll = async () => {
      if (!active) return;
      const latest = await fetchJobStatus(initialJob.jobId, false);
      if (!active) return;
      const upperStatus = String(latest?.status || '').toUpperCase();
      if (upperStatus !== 'COMPLETED' && upperStatus !== 'FAILED') {
        timerId = setTimeout(poll, 1500);
      }
    };

    const initialStatus = String(initialJob.status || '').toUpperCase();
    if (initialStatus === 'COMPLETED') {
      completedNotifiedRef.current = initialJob.jobId;
      onCompleted?.();
      autoTriggeredRef.current = initialJob.jobId;
      handleDownload(initialJob.jobId, initialJob.filename);
    } else if (initialStatus !== 'FAILED') {
      timerId = setTimeout(poll, 800);
    }

    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [isOpen, initialJob, fetchJobStatus, handleDownload, onCompleted]);

  if (!isOpen || !initialJob) return null;

  const current = jobData || initialJob;
  const upperStatus = String(current.status || 'QUEUED').toUpperCase();
  const totalChunks = current.totalChunks ?? 0;
  const completedChunks = current.completedChunks ?? 0;

  let progress = 0;
  if (upperStatus === 'COMPLETED') {
    progress = 100;
  } else if (totalChunks > 0) {
    progress = Math.min(99, Math.max(0, (completedChunks / totalChunks) * 100));
  } else if (upperStatus === 'PROCESSING') {
    progress = 25;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 ${
                upperStatus === 'COMPLETED'
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : upperStatus === 'FAILED'
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  : 'bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400'
              }`}
            >
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {labelDescription} — Print Job Status
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {current.jobId}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Pill + Progress Bar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>Current Status:</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                upperStatus === 'COMPLETED'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : upperStatus === 'FAILED'
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                  : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300'
              }`}
            >
              {upperStatus === 'COMPLETED' && <CheckCircle2 className="h-3.5 w-3.5" />}
              {upperStatus === 'FAILED' && <AlertCircle className="h-3.5 w-3.5" />}
              {upperStatus !== 'COMPLETED' && upperStatus !== 'FAILED' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              <span>{upperStatus}</span>
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
              <span>
                {upperStatus === 'COMPLETED'
                  ? 'PDF Generation Completed'
                  : upperStatus === 'FAILED'
                  ? 'PDF Generation Failed'
                  : 'Generating PDF Chunks...'}
              </span>
              <span>{progress.toFixed(0)}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  upperStatus === 'COMPLETED'
                    ? 'bg-emerald-500'
                    : upperStatus === 'FAILED'
                    ? 'bg-rose-500'
                    : 'bg-indigo-600'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Job Response Details Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Format</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {current.format || '-'}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Doc Type</span>
            <span className="font-bold uppercase text-slate-900 dark:text-white">
              {current.docType || '-'}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Group IDs</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 break-all">
              {current.groupIds || '-'}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">
              Total Invoices
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {current.totalInvoices ?? 0}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Chunks</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {completedChunks} / {totalChunks}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">File Size</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {formatFileSize(current.fileSizeBytes)}
            </span>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Filename</span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mt-0.5 break-all">
              <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{current.filename || '-'}</span>
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Created At</span>
            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
              {formatDateTime(current.createdAt)}
            </span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">
              Completed At
            </span>
            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
              {formatDateTime(current.completedAt)}
            </span>
          </div>
        </div>

        {/* Error Display (Job FAILED or Polling Error) */}
        {(current.errorMessage || pollingError) && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold">
                {upperStatus === 'FAILED' ? 'Print Job Failed' : 'Status Check Error'}
              </p>
              <p className="break-words">{current.errorMessage || pollingError}</p>
            </div>
          </div>
        )}

        {/* Raw JSON Response Toggle */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRawResponse((prev) => !prev)}
            className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800/50 text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>Job Status Response Payload</span>
            {showRawResponse ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {showRawResponse && (
            <pre className="p-3 text-[11px] font-mono bg-slate-950 text-emerald-300 overflow-x-auto max-h-48">
              {JSON.stringify(current, null, 2)}
            </pre>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => fetchJobStatus(current.jobId, true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Status</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Close
            </button>

            {upperStatus === 'COMPLETED' && (
              <button
                type="button"
                onClick={() => handleDownload(current.jobId, current.filename)}
                disabled={isDownloading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{isDownloading ? 'Downloading...' : 'Download PDF'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
