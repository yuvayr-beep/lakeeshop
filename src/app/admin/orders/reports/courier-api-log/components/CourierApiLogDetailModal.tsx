'use client';

import React, { useState } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  ExternalLink, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  Layers, 
  Truck, 
  Terminal,
  FileCode2,
  Calendar
} from 'lucide-react';
import { CourierApiLogItem } from '@/types/courierApiLog';

interface CourierApiLogDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: CourierApiLogItem | null;
}

export const CourierApiLogDetailModal: React.FC<CourierApiLogDetailModalProps> = ({
  isOpen,
  onClose,
  log,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen || !log) return null;

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getStatusBadge = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'SUCCESS':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800 shadow-2xs">
            <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
            SUCCESS
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300/60 dark:border-rose-800 shadow-2xs">
            <AlertCircle size={13} className="text-rose-600 dark:text-rose-400" />
            FAILED
          </span>
        );
      case 'PROCESSING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300/60 dark:border-blue-800 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            PROCESSING
          </span>
        );
      case 'PENDING':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800 shadow-2xs">
            <Clock size={13} className="text-amber-600 dark:text-amber-400" />
            PENDING
          </span>
        );
    }
  };

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl overflow-hidden my-6 flex flex-col max-h-[90vh] animate-scale-in">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--primary-light-bg)] text-[var(--primary)] flex items-center justify-center font-bold shadow-2xs">
              <FileCode2 size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-bold text-slate-800 dark:text-white leading-tight">
                  AWB Assignment Log #{log.id}
                </h2>
                {getStatusBadge(log.apiStatus)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Order: <strong className="text-slate-700 dark:text-slate-300">{log.orderRefNo}</strong> • Mode: {log.assignmentMode}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
          {/* Key Parameters Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Order Ref No */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 relative group">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Order Ref No</span>
              <div className="flex items-center justify-between mt-1">
                <span className="text-xs font-mono font-bold text-slate-800 dark:text-white truncate">
                  {log.orderRefNo}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('orderRefNo', log.orderRefNo)}
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  title="Copy Order Ref No"
                >
                  {copiedKey === 'orderRefNo' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                </button>
              </div>
            </div>

            {/* AWB Number */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 relative group">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">AWB Number</span>
              <div className="flex items-center justify-between mt-1">
                <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 truncate">
                  {log.awbNumber || '-'}
                </span>
                {log.awbNumber && (
                  <button
                    type="button"
                    onClick={() => handleCopy('awbNumber', log.awbNumber!)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                    title="Copy AWB"
                  >
                    {copiedKey === 'awbNumber' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                  </button>
                )}
              </div>
            </div>

            {/* Courier Partner */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Courier Partner</span>
              <div className="mt-1 flex items-center gap-1.5">
                <Truck size={14} className="text-slate-400 shrink-0" />
                <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                  {log.courierName || `Courier #${log.courierId || '-'}`}
                </span>
              </div>
            </div>

            {/* Created Timestamp */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Timestamp</span>
              <div className="mt-1 flex items-center gap-1.5">
                <Calendar size={14} className="text-slate-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            </div>
          </div>

          {/* Technical IDs Bar */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4 flex-wrap">
              <div>
                <span className="text-slate-400 text-[11px] font-semibold">Execution ID: </span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  {log.executionId != null ? log.executionId : 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] font-semibold">Batch ID: </span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  {log.batchId != null ? log.batchId : 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] font-semibold">Assignment Mode: </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  {log.assignmentMode}
                </span>
              </div>
            </div>
          </div>

          {/* Error Message Alert (if failed) */}
          {log.errorMessage && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertCircle size={18} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-rose-900 dark:text-rose-200">Carrier API Error / Exception</h4>
                  <p className="font-mono text-[11px] text-rose-700 dark:text-rose-300 whitespace-pre-wrap break-all leading-relaxed">
                    {log.errorMessage}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* API Endpoint URL */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Terminal size={14} className="text-[var(--primary)]" />
                API Endpoint URL
              </label>
              {log.apiUrl && (
                <button
                  type="button"
                  onClick={() => handleCopy('apiUrl', log.apiUrl!)}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  {copiedKey === 'apiUrl' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                  <span>{copiedKey === 'apiUrl' ? 'Copied' : 'Copy URL'}</span>
                </button>
              )}
            </div>
            <div className="p-3 rounded-2xl bg-slate-900 text-emerald-400 font-mono text-xs break-all border border-slate-800 select-all">
              {log.apiUrl || 'No direct HTTP endpoint recorded (Offline / Manual allocation)'}
            </div>
          </div>

          {/* Payloads Inspection (if present) */}
          {(log.requestPayload || log.responsePayload || log.attributes) && (
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={14} className="text-[var(--primary)]" />
                Raw Payload Inspection
              </h4>

              {log.requestPayload && (
                <div>
                  <span className="text-[11px] font-semibold text-slate-400 block mb-1">Request Payload:</span>
                  <pre className="p-3.5 rounded-2xl bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-48 border border-slate-800 scrollbar-thin">
                    {typeof log.requestPayload === 'object'
                      ? JSON.stringify(log.requestPayload, null, 2)
                      : String(log.requestPayload)}
                  </pre>
                </div>
              )}

              {log.responsePayload && (
                <div>
                  <span className="text-[11px] font-semibold text-slate-400 block mb-1">Response Payload:</span>
                  <pre className="p-3.5 rounded-2xl bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-48 border border-slate-800 scrollbar-thin">
                    {typeof log.responsePayload === 'object'
                      ? JSON.stringify(log.responsePayload, null, 2)
                      : String(log.responsePayload)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
