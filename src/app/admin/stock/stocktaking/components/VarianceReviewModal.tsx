'use client';
import React, { useState } from 'react';
import { X, ShieldCheck, Download, CheckCircle2, AlertTriangle, Loader2, FileSpreadsheet, ArrowRight } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { StocktakingSession, StocktakingEvent, SESSION_STATUSES } from '../types';
import { downloadBlob, getCurrentUserId } from '../utils';

interface VarianceReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: StocktakingSession;
  event?: StocktakingEvent | null;
  onSessionUpdated: () => void;
  onOpenReconcile?: () => void;
}

export default function VarianceReviewModal({
  isOpen,
  onClose,
  session,
  event,
  onSessionUpdated,
  onOpenReconcile
}: VarianceReviewModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [approving, setApproving] = useState(false);

  if (!isOpen) return null;

  const statusInfo = SESSION_STATUSES[session.status] || { label: 'Unknown', badge: 'bg-slate-100 text-slate-700' };

  // Export Frozen Counts & Variance Review Sheet
  const handleDownloadReviewSheet = async () => {
    setDownloading(true);
    try {
      const res = await axiosInstance.get(`/stock/stocktaking-sessions/${session.id}/export`, {
        responseType: 'blob'
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      downloadBlob(blob, `stocktaking_session_${session.id}_review.xlsx`);
      toast.success('Variance review sheet exported successfully.');
    } catch (err) {
      console.error('Failed to export review sheet:', err);
      toast.error('Failed to export variance review sheet.');
    } finally {
      setDownloading(false);
    }
  };

  // Manager Approve & Sign-Off
  const handleApproveSession = async () => {
    setApproving(true);
    try {
      const res = await axiosInstance.patch(`/stock/stocktaking-sessions/${session.id}/status?status=3`, null);
      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Session officially approved and signed off!');
        onSessionUpdated();
      } else {
        toast.error(res.data?.message || 'Failed to approve session.');
      }
    } catch (err: any) {
      console.error('Error approving session:', err);
      const msg = err.response?.data?.message || 'Failed to approve session.';
      toast.error(msg);
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-slate-50 dark:bg-slate-950 px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Manager Variance Review & Sign-Off
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Session #{session.id} • {session.remarks || 'Counting Session'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Status & Scope Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 font-semibold">Event:</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {event?.eventName || `Event #${session.eventId}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 font-semibold">Current Session Status:</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusInfo.badge}`}>
                {statusInfo.label}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 font-semibold">Zone / Description:</span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {session.remarks || 'N/A'}
              </span>
            </div>
          </div>

          {/* Step 1: Download Review Sheet */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet size={16} className="text-emerald-600" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Step 1: Export Frozen Review Sheet (.xlsx)
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Downloads the official audit sheet with System Qty, Physical Qty, and calculated Variances (physical count - system count).
            </p>
            <button
              onClick={handleDownloadReviewSheet}
              disabled={downloading}
              className="mt-2 w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-all flex items-center justify-center gap-2"
            >
              {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Download Review Sheet (.xlsx)
            </button>
          </div>

          {/* Step 2: Sign Off & Approval */}
          {session.status === 2 && (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-955/20 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <h6 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Step 2: Sign Off & Approve Session
                  </h6>
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5 leading-relaxed">
                    By approving, management officially verifies the physical counts and variance justifications. This unlocks the final <strong>Open Stock Upload Reconciliation</strong>.
                  </p>
                </div>
              </div>

              <button
                onClick={handleApproveSession}
                disabled={approving}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {approving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                Sign Off & Approve Session
              </button>
            </div>
          )}

          {/* Step 3: Approved & Ready for Open Stock Upload */}
          {session.status === 3 && (
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-955/20 space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  Session Approved & Ready for Reconciliation
                </span>
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                Management sign-off is complete. You can now upload the reviewed Excel sheet to execute automated ledger adjustment, surplus inventory creation, and pre-order fulfillment.
              </p>

              {onOpenReconcile && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenReconcile();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-md transition-all flex items-center justify-center gap-2"
                >
                  <ArrowRight size={14} />
                  Proceed to Open Stock Upload
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 dark:bg-slate-950 px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
