'use client';

import React, { useState, useEffect } from 'react';
import { X, Loader2, Layers, Save, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { InvoiceGroup } from '@/types/invoiceGroup';
import { invoiceGroupService } from '@/services/invoiceGroup.service';

interface GroupHeaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingGroup: InvoiceGroup | null;
  defaultSequenceNo?: number;
  onSaved: (savedGroup: InvoiceGroup, isEdit: boolean) => void;
}

export default function GroupHeaderModal({
  isOpen,
  onClose,
  editingGroup,
  defaultSequenceNo = 0,
  onSaved,
}: GroupHeaderModalProps) {
  const isEdit = Boolean(editingGroup?.id);

  const [groupName, setGroupName] = useState('');
  const [sequenceNo, setSequenceNo] = useState<string>('0');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingGroup) {
      setGroupName(editingGroup.groupName || '');
      setSequenceNo(String(editingGroup.sequenceNo ?? 0));
      setRemarks(editingGroup.remarks || '');
    } else {
      setGroupName('');
      setSequenceNo(String(defaultSequenceNo ?? 0));
      setRemarks('');
    }
  }, [isOpen, editingGroup, defaultSequenceNo]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = groupName.trim();
    if (!trimmedName) {
      toast.warning('Group Name is required.');
      return;
    }

    const parsedSeq = sequenceNo.trim() === '' ? 0 : Number(sequenceNo);
    if (Number.isNaN(parsedSeq)) {
      toast.warning('Sequence No must be a valid number.');
      return;
    }

    setSaving(true);
    try {
      if (isEdit && editingGroup) {
        const updated = await invoiceGroupService.updateInvoiceGroup(editingGroup.id, {
          groupName: trimmedName,
          sequenceNo: parsedSeq,
          remarks: remarks.trim(),
          details: (editingGroup.details || []).map((d) => ({
            id: d.id,
            clientId: d.clientId,
            programId: d.programId ?? 0,
            courierServiceId: d.courierServiceId ?? 0,
            shipMode: d.shipMode,
          })),
        });
        toast.success(`Invoice group "${trimmedName}" updated successfully.`);
        onSaved(updated, true);
      } else {
        const created = await invoiceGroupService.createInvoiceGroup({
          groupName: trimmedName,
          sequenceNo: parsedSeq,
          remarks: remarks.trim(),
          details: [],
        });
        toast.success(`Invoice group "${trimmedName}" created successfully.`);
        onSaved(created, false);
      }
      onClose();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        `Failed to ${isEdit ? 'update' : 'create'} invoice group.`;
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isEdit ? 'Edit Invoice Group' : 'Add Invoice Group'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isEdit
                  ? 'Update group name, sequence order, or remarks'
                  : 'Create a new invoice print group header'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="pt-4 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Group Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. BLUEDART DP"
              autoFocus
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Sequence No
            </label>
            <input
              type="number"
              value={sequenceNo}
              onChange={(e) => setSequenceNo(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Remarks
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional description or print priority notes..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-blue-500/20 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{isEdit ? 'Updating...' : 'Creating...'}</span>
                </>
              ) : (
                <>
                  {isEdit ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{isEdit ? 'Update Group' : 'Create Group'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
