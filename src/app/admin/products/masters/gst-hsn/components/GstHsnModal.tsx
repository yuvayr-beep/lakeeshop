'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Save, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { gstHsnService } from '@/services/gstHsn.service';
import { GstHsnItem } from '@/types/gstHsn';

interface GstHsnModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  item?: GstHsnItem | null;
}

export default function GstHsnModal({ open, onClose, onSuccess, item }: GstHsnModalProps) {
  const isEdit = Boolean(item);
  const [hsnCode, setHsnCode] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setHsnCode(item?.hsnCode || '');
      setDescription(item?.description || '');
    }
  }, [open, item]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = hsnCode.trim();
    const trimmedDesc = description.trim();

    if (!trimmedCode) {
      toast.error('HSN / SAC Code is required');
      return;
    }
    if (!trimmedDesc) {
      toast.error('Description is required');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(isEdit ? 'Updating GST HSN/SAC record...' : 'Creating GST HSN/SAC record...');

    try {
      if (isEdit && item) {
        await gstHsnService.update(item.id, {
          hsnCode: trimmedCode,
          description: trimmedDesc,
        });
        toast.success('GST HSN/SAC updated successfully', { id: toastId });
      } else {
        await gstHsnService.create({
          hsnCode: trimmedCode,
          description: trimmedDesc,
        });
        toast.success('GST HSN/SAC created successfully', { id: toastId });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Error saving GST HSN/SAC:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to save GST HSN/SAC record';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
        onClick={() => !saving && onClose()}
      />

      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl flex flex-col max-h-[90vh] border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                {isEdit ? 'Edit GST HSN/SAC Record' : 'Create GST HSN/SAC Record'}
              </h2>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isEdit ? `Editing record #${item?.id} (${item?.hsnCode})` : 'Register a new HSN/SAC code in the GST portal catalog'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              HSN / SAC Code <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="e.g. 01011010 or 73239110"
              className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter official GST HSN/SAC description..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-medium resize-y"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-slate-600 dark:text-slate-300 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-xl flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {isEdit ? 'Update HSN/SAC' : 'Save HSN/SAC'}
          </button>
        </div>
      </div>
    </div>
  );
}
