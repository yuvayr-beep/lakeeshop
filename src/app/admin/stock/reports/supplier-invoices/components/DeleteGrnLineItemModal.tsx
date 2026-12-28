'use client';

import React, { useState, useEffect } from 'react';
import { X, Trash2, Loader2, AlertCircle } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { SupplierInvoiceGrnItem, formatCurrencyInr } from './grnTypes';

interface DeleteGrnLineItemModalProps {
  item: SupplierInvoiceGrnItem | null;
  xUser: string;
  force?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function DeleteGrnLineItemModal({
  item,
  xUser,
  force = false,
  onClose,
  onSuccess,
}: DeleteGrnLineItemModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
  }, [item]);

  if (!item) return null;

  const lineItemId = item.grnItemId || item.id;
  const grnId = item.grnId;

  const handleDelete = async () => {
    if (!grnId || !lineItemId) {
      const msg = 'Missing GRN ID or line item ID.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setDeleting(true);
    setErrorMsg('');
    const toastId = toast.loading(
      force
        ? `Force deleting item #${lineItemId} from GRN #${grnId}...`
        : `Deleting item #${lineItemId} from GRN #${grnId}...`
    );

    const endpoint = force
      ? `/stock/grn/${grnId}/items/${lineItemId}/force`
      : `/stock/grn/${grnId}/items/${lineItemId}`;

    try {
      const res = await axiosInstance.delete(endpoint);
      toast.success(
        res?.data?.message ||
          (force
            ? 'GRN line item force deleted successfully!'
            : 'GRN line item deleted successfully!'),
        {
          id: toastId,
        }
      );
      onSuccess();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to delete GRN line item.';
      setErrorMsg(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <Trash2 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {force ? 'Force Delete GRN Line Item' : 'Delete GRN Line Item'}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {item.grnNumber} (GRN #{grnId}) &bull; Item #{lineItemId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 font-semibold flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {force ? (
              <>
                Are you sure you want to <strong>force delete</strong> this line item from invoice{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {item.invoiceNumber}
                </strong>
                ? This removes the item from the GRN without checking or modifying stock.
              </>
            ) : (
              <>
                Are you sure you want to delete this line item from invoice{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {item.invoiceNumber}
                </strong>
                ? This action removes the item from the GRN and recalculates invoice totals.
              </>
            )}
          </p>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              {item.productName || `Product #${item.productId}`}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
              <span>SKU: {item.productCode || 'N/A'}</span>
              <span>Inv Qty: {item.invoiceQty}</span>
              <span>Rec Qty: {item.receivedQty}</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                Total: {formatCurrencyInr(item.totalValue)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex items-center gap-1.5 px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs transition-all shadow-2xs disabled:opacity-50 cursor-pointer"
            >
              {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              <span>{deleting ? 'Deleting...' : 'Delete Item'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
