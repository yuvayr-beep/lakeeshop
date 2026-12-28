'use client';
import React, { useState, useRef } from 'react';
import { X, Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, Loader2, Sparkles, PackagePlus } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { StocktakingSession } from '../types';
import { getCurrentUserId } from '../utils';

interface OpenStockReconcileModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: StocktakingSession;
  onSuccess: () => void;
}

export default function OpenStockReconcileModal({
  isOpen,
  onClose,
  session,
  onSuccess
}: OpenStockReconcileModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (!selected.name.endsWith('.xlsx') && !selected.name.endsWith('.xls')) {
        toast.error('Please upload an Excel file (.xlsx or .xls)');
        return;
      }
      setFile(selected);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const dropped = e.dataTransfer.files[0];
      if (!dropped.name.endsWith('.xlsx') && !dropped.name.endsWith('.xls')) {
        toast.error('Please upload an Excel file (.xlsx or .xls)');
        return;
      }
      setFile(dropped);
    }
  };

  const handleSubmitReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error('Please select the reviewed Excel spreadsheet.');
      return;
    }

    if (session.status !== 3) {
      toast.error('Session must be in Approved (3) status before uploading open stock.');
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await axiosInstance.post(
        `/stock/stocktaking-sessions/${session.id}/upload-open-stock`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Open stock reconciliation completed successfully! Inventory synchronized.');
        setIsSuccess(true);
        onSuccess();
      } else {
        toast.error(res.data?.message || 'Open stock upload failed.');
      }
    } catch (err: any) {
      console.error('Error during open stock reconciliation:', err);
      const msg = err.response?.data?.message || 'Failed to reconcile open stock.';
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-slate-50 dark:bg-slate-950 px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <PackagePlus size={18} />
            </div>
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Post-Stocktaking Open Stock Upload
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Session #{session.id} • Final Financial & Inventory Ledger Posting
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

        {isSuccess ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center animate-bounce">
              <CheckCircle2 size={36} />
            </div>
            <h4 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Reconciliation Completed!
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              All physical count variances have been reconciled into the ERP ledger. Surplus units are created under FIFO purchase valuation, shortages debited, and pending customer pre-orders automatically allocated.
            </p>
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-all"
            >
              Done & Return to Workspace
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitReconciliation} className="p-6 space-y-4">
            {/* Warning banner */}
            <div className="p-4 bg-amber-50 dark:bg-amber-955/20 border border-amber-200 dark:border-amber-900/30 rounded-xl flex items-start gap-3">
              <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="text-xs text-amber-800 dark:text-amber-300">
                <span className="font-bold block">Important Ledger Action</span>
                <span className="text-[11px] block mt-0.5 leading-relaxed">
                  Uploading the approved review sheet will adjust ERP stock quantities, create new inventory units, post inward/outward ledger entries, and trigger automatic pre-order allocation. <strong>This action cannot be undone.</strong>
                </span>
              </div>
            </div>

            {/* Drag and Drop Zone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-6 border-2 border-dashed rounded-2xl cursor-pointer text-center transition-all ${
                file
                  ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/10'
                  : 'border-slate-300 dark:border-slate-700 hover:border-[var(--primary)] bg-slate-50/50 dark:bg-slate-950'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                onChange={handleFileChange}
                className="hidden"
              />

              {file ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <FileSpreadsheet size={24} />
                  </div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {file.name}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {(file.size / 1024).toFixed(1)} KB • Click to change file
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <Upload size={24} />
                  </div>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Drag and drop reviewed Excel sheet here, or click to browse
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Supports <code>.xlsx</code> exported from the manager review screen
                  </span>
                </div>
              )}
            </div>

            {/* Automated Actions Checklist */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5">
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                Automated Reconciliation Sequence:
              </span>
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <Sparkles size={12} />
                <span>Excess Stock: Creates new inventory units with FIFO purchase cost</span>
              </div>
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <Sparkles size={12} />
                <span>Deficits: Marks units as MISSING and posts outward adjustment ledger</span>
              </div>
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <Sparkles size={12} />
                <span>Auto-Allocation: Instantly allocates newly added stock to pending pre-orders</span>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUploading || !file}
                className="px-5 py-2.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {isUploading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <PackagePlus size={14} />
                )}
                Reconcile & Upload Open Stock
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
