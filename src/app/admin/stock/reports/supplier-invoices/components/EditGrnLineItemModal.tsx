'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Save, Loader2, Edit3, AlertCircle } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  SupplierInvoiceGrnItem,
  GrnItemUpdateRequestDto,
  computeLineTotals,
  formatCurrencyInr,
  round2,
} from './grnTypes';

interface EditGrnLineItemModalProps {
  item: SupplierInvoiceGrnItem | null;
  xUser: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditGrnLineItemModal({
  item,
  xUser,
  onClose,
  onSuccess,
}: EditGrnLineItemModalProps) {
  const [invoiceQty, setInvoiceQty] = useState('0');
  const [receivedQty, setReceivedQty] = useState('0');
  const [unitPrice, setUnitPrice] = useState('0');
  const [mrp, setMrp] = useState('');
  const [taxRate, setTaxRate] = useState('0');
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('PERCENTAGE');
  const [discountAmount, setDiscountAmount] = useState('0');

  const [lastPrice, setLastPrice] = useState<number | null>(null);
  const [priceDiffPct, setPriceDiffPct] = useState<number>(0);
  const [validatingPrice, setValidatingPrice] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const validateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerPriceValidation = (targetItem: SupplierInvoiceGrnItem, price: number) => {
    if (validateTimerRef.current) clearTimeout(validateTimerRef.current);

    const fallbackPrev =
      targetItem.previousPrice !== null && targetItem.previousPrice !== undefined
        ? Number(targetItem.previousPrice)
        : null;

    if (fallbackPrev && fallbackPrev > 0) {
      setLastPrice(fallbackPrev);
      setPriceDiffPct(((price - fallbackPrev) / fallbackPrev) * 100);
    } else {
      setLastPrice(null);
      setPriceDiffPct(0);
    }

    const supId = targetItem.supplierId ? Number(targetItem.supplierId) : 0;
    if (!supId || !targetItem.productId || Number.isNaN(price)) return;

    validateTimerRef.current = setTimeout(async () => {
      setValidatingPrice(true);
      try {
        const { data } = await axiosInstance.get('/stock/grn/validate-price', {
          params: {
            supplierId: supId,
            productId: targetItem.productId,
            currentPrice: price,
          },
        });
        const info = data?.data;
        if (info) {
          setLastPrice(info.lastPrice ?? fallbackPrev);
          setPriceDiffPct(info.percentageDifference || 0);
        }
      } catch {
        // ignore price validation failures
      } finally {
        setValidatingPrice(false);
      }
    }, 300);
  };

  useEffect(() => {
    if (!item) return;
    const baseUnit =
      item.correctedUnitPrice !== null &&
      item.correctedUnitPrice !== undefined &&
      Number(item.correctedUnitPrice) > 0
        ? Number(item.correctedUnitPrice)
        : Number(item.unitPrice) || 0;

    setInvoiceQty(String(Number(item.invoiceQty) || 0));
    setReceivedQty(String(Number(item.receivedQty) || 0));
    setUnitPrice(String(round2(baseUnit)));
    setMrp(item.mrp !== null && item.mrp !== undefined ? String(round2(Number(item.mrp))) : '');
    setTaxRate(String(round2(Number(item.taxPercentage) || 0)));
    setDiscountType(item.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE');
    setDiscountAmount(
      item.discountAmount !== null && item.discountAmount !== undefined
        ? String(round2(Number(item.discountAmount)))
        : '0'
    );
    setErrorMsg('');
    triggerPriceValidation(item, baseUnit);
  }, [item]);

  if (!item) return null;

  const invQ = Number(invoiceQty) || 0;
  const recQ = Number(receivedQty) || 0;
  const priceNum = Number(unitPrice) || 0;
  const taxNum = Number(taxRate) || 0;
  const discNum = Number(discountAmount) || 0;

  const calc = computeLineTotals({
    invoiceQty: invQ,
    unitPrice: priceNum,
    taxRate: taxNum,
    discountAmount: discNum,
    discountType,
  });

  const validate = (): string | null => {
    if (invoiceQty.trim() === '' || Number.isNaN(Number(invoiceQty)) || Number(invoiceQty) <= 0) {
      return 'Invoice Qty must be greater than 0.';
    }
    if (receivedQty.trim() === '' || Number.isNaN(Number(receivedQty)) || Number(receivedQty) < 0) {
      return 'Received Qty must be >= 0.';
    }
    if (unitPrice.trim() === '' || Number.isNaN(Number(unitPrice)) || Number(unitPrice) < 0) {
      return 'Unit Price must be >= 0.';
    }
    if (mrp.trim() !== '' && (Number.isNaN(Number(mrp)) || Number(mrp) < 0)) {
      return 'MRP must be >= 0.';
    }
    if (
      taxRate.trim() === '' ||
      Number.isNaN(Number(taxRate)) ||
      Number(taxRate) < 0 ||
      Number(taxRate) > 100
    ) {
      return 'Tax Rate must be between 0 and 100.';
    }
    if (Number.isNaN(Number(discountAmount || 0)) || Number(discountAmount || 0) < 0) {
      return 'Discount Amount must be >= 0.';
    }
    if (discountType === 'PERCENTAGE' && discNum > 100) {
      return 'Discount Percentage cannot exceed 100%.';
    }
    if (discountType === 'FIXED' && discNum > calc.grossBeforeDiscount) {
      return 'Fixed Discount Amount cannot exceed line gross value.';
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validate();
    if (validationErr) {
      setErrorMsg(validationErr);
      toast.error(validationErr);
      return;
    }

    const lineItemId = item.grnItemId || item.id;
    setSaving(true);
    setErrorMsg('');
    const toastId = toast.loading('Updating GRN line item...');

    const payload: GrnItemUpdateRequestDto = {
      invoiceQty: Number(invoiceQty),
      receivedQty: Number(receivedQty),
      unitPrice: round2(Number(unitPrice)),
      mrp: mrp.trim() !== '' ? round2(Number(mrp)) : null,
      taxRate: round2(Number(taxRate)),
      discountAmount: round2(Number(discountAmount || 0)),
      discountType,
    };

    try {
      const res = await axiosInstance.put(`/stock/grn/${item.grnId}/items/${lineItemId}`, payload);
      toast.success(res?.data?.message || 'GRN line item updated successfully!', {
        id: toastId,
      });
      onSuccess();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update GRN line item.';
      setErrorMsg(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Edit3 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit GRN Line Item
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {item.grnNumber} (GRN #{item.grnId}) &bull; Item #{item.grnItemId || item.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSave}
          className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-4 text-xs"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 font-semibold flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Read-only Product Context */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              {item.productName || `Product #${item.productId}`}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
              <span>SKU: {item.productCode || 'N/A'}</span>
              <span>Invoice: {item.invoiceNumber}</span>
              {item.hsnCode ? <span>HSN: {item.hsnCode}</span> : null}
              {item.brand ? <span>Brand: {item.brand}</span> : null}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Invoice Qty *
              </label>
              <input
                type="number"
                min="1"
                value={invoiceQty}
                onChange={(e) => setInvoiceQty(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Received Qty *
              </label>
              <input
                type="number"
                min="0"
                value={receivedQty}
                onChange={(e) => setReceivedQty(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono font-bold"
              />
              <p className="text-[10px] text-slate-400">
                Short supply: {Math.max(0, invQ - recQ)} &bull; Decreasing below allocated stock is
                rejected by server.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Unit Price (₹) *
                </label>
                {validatingPrice && (
                  <span className="text-[10px] text-blue-600 flex items-center gap-1">
                    <Loader2 size={10} className="animate-spin" /> Checking
                  </span>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                value={unitPrice}
                onChange={(e) => {
                  setUnitPrice(e.target.value);
                  triggerPriceValidation(item, Number(e.target.value) || 0);
                }}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono font-bold"
              />
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  Previous: {lastPrice ? `₹${lastPrice}` : 'No History'}
                </span>
                {priceDiffPct !== 0 && lastPrice ? (
                  <span
                    className={`font-bold ${
                      priceDiffPct > 0 ? 'text-amber-500' : 'text-emerald-500'
                    }`}
                  >
                    Diff:{' '}
                    {priceDiffPct > 0 ? `+${priceDiffPct.toFixed(2)}` : priceDiffPct.toFixed(2)}%
                  </span>
                ) : null}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                MRP (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                placeholder="Optional"
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Tax Rate (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Disc Type
                </label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'FIXED' | 'PERCENTAGE')}
                  className="w-full h-9 px-2.5 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold cursor-pointer"
                >
                  <option value="FIXED">FIXED (₹)</option>
                  <option value="PERCENTAGE">PERCENTAGE (%)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Disc Amt
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>

          {/* Live Calculation Strip */}
          <div className="bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/60 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-slate-500 font-bold uppercase text-[9px] block">Gross</span>
              <span className="font-mono font-bold">
                {formatCurrencyInr(calc.grossBeforeDiscount)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-bold uppercase text-[9px] block">Discount</span>
              <span className="font-mono font-bold">{formatCurrencyInr(calc.discountValue)}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold uppercase text-[9px] block">Txbl Val/Pc (Disc)</span>
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                {formatCurrencyInr(calc.discountedUnitPrice)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-bold uppercase text-[9px] block">Taxable</span>
              <span className="font-mono font-bold">{formatCurrencyInr(calc.taxableValue)}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold uppercase text-[9px] block">
                Tax ({taxNum}%)
              </span>
              <span className="font-mono font-bold">{formatCurrencyInr(calc.taxAmount)}</span>
            </div>
            <div>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold uppercase text-[9px] block">
                Line Total
              </span>
              <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                {formatCurrencyInr(calc.totalValue)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-all shadow-2xs disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{saving ? 'Saving...' : 'Update Line Item'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
