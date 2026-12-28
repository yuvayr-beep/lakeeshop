'use client';
import React, { useState } from 'react';
import { X, Layers, Plus, Loader2, Info } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { StocktakingEvent } from '../types';
import { getCurrentUserId } from '../utils';

interface CreateSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  event: StocktakingEvent;
}

export default function CreateSessionModal({
  isOpen,
  onClose,
  onSuccess,
  event
}: CreateSessionModalProps) {
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarks.trim()) {
      toast.error('Session zone description / remarks is required.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await axiosInstance.post('/stock/stocktaking-sessions', {
        eventId: event.id,
        remarks: remarks.trim()
      });

      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Counting session created successfully.');
        setRemarks('');
        onSuccess();
        onClose();
      } else {
        toast.error(res.data?.message || 'Failed to create counting session.');
      }
    } catch (err: any) {
      console.error('Error creating session:', err);
      const msg = err.response?.data?.message || 'Failed to create counting session.';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-slate-50 dark:bg-slate-950 px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--primary-light-bg)] flex items-center justify-center text-[var(--primary)]">
              <Layers size={16} />
            </div>
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                New Counting Session
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                Under: {event.eventName}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Zone / Rack Scope / Remarks *
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Bin Row A1 - A10, Finished Goods Bay 4, Auditor Team 2"
              rows={3}
              className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-medium"
              required
            />
          </div>

          <div className="p-3 bg-sky-50 dark:bg-sky-955/20 border border-sky-200 dark:border-sky-900/30 rounded-xl flex items-start gap-2.5 text-xs text-sky-800 dark:text-sky-300">
            <Info size={16} className="text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
            <span className="text-[11px] leading-relaxed">
              Counting sessions start in <strong>Draft (1)</strong>. Once created, floor auditors can log counts using barcode scanners, bulk Excel spreadsheets, or single entries.
            </span>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !remarks.trim()}
              className="px-5 py-2.5 text-xs font-bold text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Plus size={14} />
              )}
              Create Session
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
