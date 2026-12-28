'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  GitMerge,
  Loader2,
  AlertTriangle,
  ArrowRight,
  ArrowLeftRight,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  GroupedInvoice,
  GrnDetailDto,
  GrnMergeRequestDto,
  PendingMergeContext,
  formatCurrencyInr,
  formatDateShort,
} from './grnTypes';

interface MergeGrnModalProps {
  pendingMerge: PendingMergeContext | null;
  manualSourceGrn: GroupedInvoice | null;
  allGrns: GroupedInvoice[];
  xUser: string;
  onClose: () => void;
  onMerged: (mergedGrn?: GrnDetailDto | null) => void;
}

const toDetailDto = (grp: GroupedInvoice): GrnDetailDto => ({
  id: grp.grnId,
  grnNumber: grp.grnNumber,
  grnDate: grp.grnDate,
  warehouseId: grp.warehouseId,
  warehouseName: grp.warehouseName,
  supplierId: grp.supplierId ?? null,
  supplierName: grp.supplierName,
  supplierInvoiceNumber: grp.invoiceNumber,
  supplierInvoiceDate: grp.invoiceDate,
  invoiceTotalAmount: grp.grandTotal || grp.totalValue,
  invoiceDiscountAmount: grp.invoiceDiscountAmount ?? 0,
  invoiceDiscountType: grp.invoiceDiscountType ?? 'FIXED',
  remarks: grp.remarks ?? null,
  invoiceStatus: grp.invoiceStatus,
  isVerified: grp.verified,
  items: grp.items.map((it) => ({
    id: it.id,
    purchaseOrderItemId: it.purchaseOrderItemId ?? null,
    productId: it.productId,
    productCode: it.productCode,
    productName: it.productName,
    invoiceQty: it.invoiceQty,
    receivedQty: it.receivedQty,
    unitPrice: it.unitPrice,
    mrp: it.mrp ?? null,
    taxRate: it.taxPercentage,
    taxPercentage: it.taxPercentage,
    discountAmount: it.discountAmount ?? 0,
    discountType: it.discountType ?? 'FIXED',
    totalValue: it.totalValue,
  })),
});

export default function MergeGrnModal({
  pendingMerge,
  manualSourceGrn,
  allGrns,
  xUser,
  onClose,
  onMerged,
}: MergeGrnModalProps) {
  const isOpen = Boolean(pendingMerge || manualSourceGrn);
  const isConflictMode = Boolean(pendingMerge);

  const [selectedOtherGrnId, setSelectedOtherGrnId] = useState<string>('');
  const [swapDirection, setSwapDirection] = useState<boolean>(false);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState<string>('');
  const [supplierInvoiceDate, setSupplierInvoiceDate] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [merging, setMerging] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Eligible candidate GRNs for manual merge: unverified (invoiceStatus === 0), different grnId, same warehouse & supplier (when known)
  const candidateGrns = useMemo(() => {
    if (!manualSourceGrn) return [];
    return allGrns.filter((g) => {
      if (!g.grnId || g.grnId === manualSourceGrn.grnId) return false;
      if (g.invoiceStatus !== 0 || g.verified) return false;
      if (
        manualSourceGrn.warehouseId &&
        g.warehouseId &&
        g.warehouseId !== manualSourceGrn.warehouseId
      ) {
        return false;
      }
      if (
        manualSourceGrn.supplierId &&
        g.supplierId &&
        g.supplierId !== manualSourceGrn.supplierId
      ) {
        return false;
      }
      if (
        (!manualSourceGrn.supplierId || !g.supplierId) &&
        manualSourceGrn.supplierName &&
        g.supplierName &&
        manualSourceGrn.supplierName !== '—' &&
        g.supplierName !== '—' &&
        manualSourceGrn.supplierName.toLowerCase() !== g.supplierName.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [manualSourceGrn, allGrns]);

  useEffect(() => {
    setErrorMsg('');
    setSwapDirection(false);

    if (pendingMerge) {
      setSupplierInvoiceNumber(
        pendingMerge.suggestedInvoiceNumber || pendingMerge.targetGrn.supplierInvoiceNumber || ''
      );
      const rawDate =
        pendingMerge.suggestedInvoiceDate ||
        pendingMerge.targetGrn.supplierInvoiceDate ||
        pendingMerge.sourceGrn.invoiceDate ||
        '';
      setSupplierInvoiceDate(rawDate ? rawDate.split('T')[0] : '');
      setRemarks(
        pendingMerge.suggestedRemarks ||
          `Merged ${pendingMerge.sourceGrn.grnNumber} into ${pendingMerge.targetGrn.grnNumber}`
      );
      setSelectedOtherGrnId('');
    } else if (manualSourceGrn) {
      const firstCandidate = candidateGrns[0];
      setSelectedOtherGrnId(firstCandidate ? String(firstCandidate.grnId) : '');
      setSupplierInvoiceNumber(
        firstCandidate?.invoiceNumber && firstCandidate.invoiceNumber !== 'N/A'
          ? firstCandidate.invoiceNumber
          : manualSourceGrn.invoiceNumber !== 'N/A'
            ? manualSourceGrn.invoiceNumber
            : ''
      );
      const rawDate = firstCandidate?.invoiceDate || manualSourceGrn.invoiceDate || '';
      setSupplierInvoiceDate(rawDate ? rawDate.split('T')[0] : '');
      setRemarks(
        firstCandidate ? `Merged ${manualSourceGrn.grnNumber} into ${firstCandidate.grnNumber}` : ''
      );
    }
  }, [pendingMerge, manualSourceGrn, candidateGrns]);

  if (!isOpen) return null;

  let sourceDto: GrnDetailDto | null = null;
  let targetDto: GrnDetailDto | null = null;

  if (pendingMerge) {
    const s = toDetailDto(pendingMerge.sourceGrn);
    const t = pendingMerge.targetGrn;
    sourceDto = swapDirection ? t : s;
    targetDto = swapDirection ? s : t;
  } else if (manualSourceGrn) {
    const s = toDetailDto(manualSourceGrn);
    const selectedOther = candidateGrns.find((g) => String(g.grnId) === selectedOtherGrnId);
    const t = selectedOther ? toDetailDto(selectedOther) : null;
    sourceDto = swapDirection ? t : s;
    targetDto = swapDirection ? s : t;
  }

  const targetIsVerified = Boolean(
    targetDto && (targetDto.invoiceStatus === 1 || targetDto.isVerified === true)
  );
  const targetIsCancelled = Boolean(targetDto && targetDto.invoiceStatus === 2);
  const sourceIsVerified = Boolean(
    sourceDto && (sourceDto.invoiceStatus === 1 || sourceDto.isVerified === true)
  );
  const sourceIsCancelled = Boolean(sourceDto && sourceDto.invoiceStatus === 2);

  const warehouseMismatch = Boolean(
    sourceDto?.warehouseId &&
    targetDto?.warehouseId &&
    sourceDto.warehouseId !== targetDto.warehouseId
  );
  const supplierMismatch = Boolean(
    sourceDto?.supplierId && targetDto?.supplierId && sourceDto.supplierId !== targetDto.supplierId
  );

  const cannotMergeReason =
    !sourceDto || !targetDto
      ? 'Select a second unverified GRN to merge with.'
      : sourceDto.id === targetDto.id
        ? 'Source and Target GRN cannot be the same.'
        : targetIsVerified || sourceIsVerified
          ? 'Verified GRNs (invoiceStatus = 1) are locked and cannot be merged.'
          : targetIsCancelled || sourceIsCancelled
            ? 'Cancelled/merged GRNs (invoiceStatus = 2) cannot be merged.'
            : warehouseMismatch
              ? 'Both GRNs must belong to the same warehouse to merge.'
              : supplierMismatch
                ? 'Both GRNs must belong to the same supplier to merge.'
                : '';

  const handleConfirmMerge = async () => {
    if (!sourceDto || !targetDto || cannotMergeReason) return;

    setMerging(true);
    setErrorMsg('');
    const toastId = toast.loading(`Merging ${sourceDto.grnNumber} into ${targetDto.grnNumber}...`);

    const payload: GrnMergeRequestDto = {
      targetGrnId: targetDto.id,
      sourceGrnId: sourceDto.id,
      supplierInvoiceNumber: supplierInvoiceNumber.trim() || undefined,
      supplierInvoiceDate: supplierInvoiceDate || undefined,
      invoiceTotalAmount: null,
      remarks: remarks.trim() || `Merged ${sourceDto.grnNumber} into ${targetDto.grnNumber}`,
    };

    try {
      const res = await axiosInstance.post('/stock/grn/merge', payload);
      const mergedGrn: GrnDetailDto | null = res?.data?.data || null;
      toast.success(
        res?.data?.message ||
          `Merged ${sourceDto.grnNumber} into ${targetDto.grnNumber} successfully!`,
        { id: toastId }
      );
      onMerged(mergedGrn);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to merge GRNs.';
      setErrorMsg(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setMerging(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !merging) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <GitMerge size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isConflictMode
                  ? 'Duplicate Invoice Detected — Merge GRNs'
                  : 'Merge Unverified GRNs'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Moves all items, inventory ledgers, documents, and logs from the source GRN into the
                surviving target GRN.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={merging}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-5 text-xs">
          {/* Conflict Prompt Banner */}
          {pendingMerge && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle
                size={18}
                className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
              />
              <div className="space-y-1">
                <p className="font-bold">
                  An active GRN (
                  <span className="font-mono">{pendingMerge.targetGrn.grnNumber}</span>) already
                  exists with invoice number{' '}
                  <span className="font-mono">
                    {pendingMerge.targetGrn.supplierInvoiceNumber || supplierInvoiceNumber}
                  </span>
                  . Do you want to merge these GRNs?
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Items and stock records from{' '}
                  <span className="font-mono font-bold">{sourceDto?.grnNumber}</span> will be moved
                  into <span className="font-mono font-bold">{targetDto?.grnNumber}</span>, and the
                  source GRN will be soft-deleted (
                  <code className="font-mono">invoiceStatus = 2</code>).
                </p>
              </div>
            </div>
          )}

          {/* Manual Mode GRN Selector */}
          {!isConflictMode && manualSourceGrn && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Select Partner Unverified GRN (Same Supplier &amp; Warehouse) *
                </label>
                <span className="text-[10px] text-slate-400">
                  {candidateGrns.length} eligible GRN(s) in current view
                </span>
              </div>
              {candidateGrns.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs">
                  No other unverified GRNs for the same supplier &amp; warehouse were found in the
                  currently loaded report range. Adjust your date filters or click{' '}
                  <strong>Edit Header</strong> on a dummy GRN and enter the existing invoice number
                  to trigger merge automatically.
                </div>
              ) : (
                <select
                  value={selectedOtherGrnId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedOtherGrnId(id);
                    const chosen = candidateGrns.find((g) => String(g.grnId) === id);
                    if (chosen) {
                      setSupplierInvoiceNumber(
                        chosen.invoiceNumber !== 'N/A'
                          ? chosen.invoiceNumber
                          : manualSourceGrn.invoiceNumber
                      );
                      setRemarks(`Merged ${manualSourceGrn.grnNumber} into ${chosen.grnNumber}`);
                    }
                  }}
                  className="w-full h-10 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                >
                  {candidateGrns.map((g) => (
                    <option key={g.grnId} value={g.grnId}>
                      {g.grnNumber} — Inv: {g.invoiceNumber} ({g.itemCount} items,{' '}
                      {formatCurrencyInr(g.grandTotal || g.totalValue)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Error / Validation Alert */}
          {(cannotMergeReason || errorMsg) && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0" />
              <span>{errorMsg || cannotMergeReason}</span>
            </div>
          )}

          {/* Side-by-Side Comparison */}
          {sourceDto && targetDto && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Merge Direction Preview
                </span>
                {!isConflictMode && (
                  <button
                    type="button"
                    onClick={() => setSwapDirection((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight size={12} />
                    <span>Swap Source &amp; Target</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                {/* SOURCE GRN */}
                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/15 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300">
                      Source GRN (Will be Soft-Deleted)
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">ID #{sourceDto.id}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-400 block text-[10px]">GRN Number</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                        {sourceDto.grnNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">GRN Date</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {formatDateShort(sourceDto.grnDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Invoice Number</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                        {sourceDto.supplierInvoiceNumber || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Total Amount</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                        {formatCurrencyInr(sourceDto.invoiceTotalAmount)}
                      </span>
                    </div>
                  </div>

                  {sourceDto.items && sourceDto.items.length > 0 && (
                    <div className="border-t border-rose-200/60 dark:border-rose-900/40 pt-2">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1.5">
                        Line Items ({sourceDto.items.length})
                      </span>
                      <div className="max-h-32 overflow-y-auto space-y-1 scrollbar-thin pr-1">
                        {sourceDto.items.map((it, idx) => (
                          <div
                            key={`src-it-${it.id || idx}`}
                            className="flex items-center justify-between text-[11px] bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-rose-100 dark:border-rose-900/40"
                          >
                            <div className="truncate pr-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {it.productName || `Product #${it.productId}`}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 ml-1.5">
                                ({it.receivedQty}/{it.invoiceQty} qty @ ₹{it.unitPrice})
                              </span>
                            </div>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              {formatCurrencyInr(it.totalValue)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* TARGET GRN */}
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/15 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <ArrowRight size={10} /> Target GRN (Surviving)
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 flex items-center gap-1.5">
                      ID #{targetDto.id}
                      {targetIsVerified && (
                        <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">
                          VERIFIED
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-400 block text-[10px]">GRN Number</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                        {targetDto.grnNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">GRN Date</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {formatDateShort(targetDto.grnDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Invoice Number</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {targetDto.supplierInvoiceNumber || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Current Total</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {formatCurrencyInr(targetDto.invoiceTotalAmount)}
                      </span>
                    </div>
                  </div>

                  {targetDto.items && targetDto.items.length > 0 && (
                    <div className="border-t border-emerald-200/60 dark:border-emerald-900/40 pt-2">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1.5">
                        Existing Line Items ({targetDto.items.length})
                      </span>
                      <div className="max-h-32 overflow-y-auto space-y-1 scrollbar-thin pr-1">
                        {targetDto.items.map((it, idx) => (
                          <div
                            key={`tgt-it-${it.id || idx}`}
                            className="flex items-center justify-between text-[11px] bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-900/40"
                          >
                            <div className="truncate pr-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {it.productName || `Product #${it.productId}`}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 ml-1.5">
                                ({it.receivedQty}/{it.invoiceQty} qty @ ₹{it.unitPrice})
                              </span>
                            </div>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              {formatCurrencyInr(it.totalValue)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Optional Merged Header Overrides */}
          {sourceDto && targetDto && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Final Invoice Number (Optional)
                </label>
                <input
                  type="text"
                  value={supplierInvoiceNumber}
                  onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Final Invoice Date (Optional)
                </label>
                <input
                  type="date"
                  value={supplierInvoiceDate}
                  onChange={(e) => setSupplierInvoiceDate(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Merge Remarks
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Reason / notes for GRN merge..."
                  className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 shrink-0">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
            <span>Total will be recalculated automatically from all merged line items.</span>
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={merging}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs transition-all"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmMerge}
              disabled={merging || Boolean(cannotMergeReason)}
              className="flex items-center gap-1.5 px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs transition-all shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {merging ? <Loader2 size={14} className="animate-spin" /> : <GitMerge size={14} />}
              <span>{merging ? 'Merging...' : 'Confirm Merge'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
