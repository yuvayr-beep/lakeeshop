'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, Search, Loader2, Save, AlertCircle, Package } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  ensureProductCatalogLoaded,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';
import {
  GroupedInvoice,
  GrnItemRequestDto,
  computeLineTotals,
  formatCurrencyInr,
  round2,
} from './grnTypes';

interface ProductSearchResult {
  id: number;
  baseProductName?: string;
  productName?: string;
  defaultSku?: string;
  skuCode?: string;
  productCode?: string;
  mrp?: number | null;
  costPrice?: number | null;
  taxPercentage?: number | null;
}

interface StagedGrnItem extends GrnItemRequestDto {
  productName: string;
  productCode: string;
  lineTotal: number;
}

interface AddGrnItemsModalProps {
  grn: GroupedInvoice | null;
  xUser: string;
  onClose: () => void;
  onSuccess: () => void;
}

const parseProductsNdjson = (raw: unknown): ProductSearchResult[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as ProductSearchResult[];
  if (typeof raw === 'object') {
    const obj = raw as Record<string, any>;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.content)) return obj.content;
    return [obj as ProductSearchResult];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return parseProductsNdjson(parsed);
    } catch {
      return trimmed
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
  }
  return [];
};

export default function AddGrnItemsModal({
  grn,
  xUser,
  onClose,
  onSuccess,
}: AddGrnItemsModalProps) {
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState<ProductSearchResult[]>([]);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductSearchResult | null>(null);

  const [purchaseOrderItemId, setPurchaseOrderItemId] = useState('');
  const [invoiceQty, setInvoiceQty] = useState('1');
  const [receivedQty, setReceivedQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [taxRate, setTaxRate] = useState('18');
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('PERCENTAGE');
  const [discountAmount, setDiscountAmount] = useState('0');

  const [stagedItems, setStagedItems] = useState<StagedGrnItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!grn) return;
    setProductQuery('');
    setProductResults([]);
    setSelectedProduct(null);
    setPurchaseOrderItemId('');
    setInvoiceQty('1');
    setReceivedQty('1');
    setUnitPrice('');
    setMrp('');
    setTaxRate('18');
    setDiscountType('PERCENTAGE');
    setDiscountAmount('0');
    setStagedItems([]);
    setErrorMsg('');
  }, [grn]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Preload catalog & debounced case-insensitive product search
  useEffect(() => {
    if (grn) {
      ensureProductCatalogLoaded().catch(() => {});
    }
  }, [grn]);

  useEffect(() => {
    if (!grn) return;
    const q = productQuery.trim();
    if (q.length < 3 || selectedProduct) {
      setProductResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingProducts(true);
      try {
        const merged = await searchCatalogProductsFlexible(q, {
          minLength: 3,
          limit: 100,
        });
        if (!cancelled) {
          setProductResults(merged as ProductSearchResult[]);
          setShowDropdown(true);
        }
      } catch {
        if (!cancelled) setProductResults([]);
      } finally {
        if (!cancelled) setSearchingProducts(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [productQuery, selectedProduct, grn]);

  if (!grn) return null;

  const handleSelectProduct = (prod: ProductSearchResult) => {
    setSelectedProduct(prod);
    const name = prod.baseProductName || prod.productName || `Product #${prod.id}`;
    const sku = prod.defaultSku || prod.productCode || prod.skuCode || '';
    setProductQuery(sku ? `${name} (${sku})` : name);
    setShowDropdown(false);
    if (prod.costPrice !== null && prod.costPrice !== undefined) {
      setUnitPrice(String(round2(Number(prod.costPrice))));
    }
    if (prod.mrp !== null && prod.mrp !== undefined) {
      setMrp(String(round2(Number(prod.mrp))));
    }
    if (prod.taxPercentage !== null && prod.taxPercentage !== undefined) {
      setTaxRate(String(round2(Number(prod.taxPercentage))));
    }
    setErrorMsg('');
  };

  const resetCurrentDraft = () => {
    setSelectedProduct(null);
    setProductQuery('');
    setPurchaseOrderItemId('');
    setInvoiceQty('1');
    setReceivedQty('1');
    setUnitPrice('');
    setMrp('');
    setTaxRate('18');
    setDiscountType('PERCENTAGE');
    setDiscountAmount('0');
  };

  const buildValidatedDraftItem = (): StagedGrnItem | null => {
    if (!selectedProduct) {
      setErrorMsg('Please select a product.');
      return null;
    }

    const invQ = Number(invoiceQty);
    const recQ = Number(receivedQty);
    const price = Number(unitPrice);
    const tax = Number(taxRate);
    const disc = Number(discountAmount || 0);
    const mrpVal = mrp.trim() !== '' ? Number(mrp) : null;
    const poItemVal = purchaseOrderItemId.trim() !== '' ? Number(purchaseOrderItemId) : null;

    if (!Number.isFinite(invQ) || invQ <= 0) {
      setErrorMsg('Invoice Qty must be greater than 0.');
      return null;
    }
    if (!Number.isFinite(recQ) || recQ < 0) {
      setErrorMsg('Received Qty must be >= 0.');
      return null;
    }
    if (unitPrice.trim() === '' || !Number.isFinite(price) || price < 0) {
      setErrorMsg('Valid Unit Price (>= 0) is required.');
      return null;
    }
    if (mrpVal !== null && (!Number.isFinite(mrpVal) || mrpVal < 0)) {
      setErrorMsg('MRP must be >= 0.');
      return null;
    }
    if (taxRate.trim() === '' || !Number.isFinite(tax) || tax < 0 || tax > 100) {
      setErrorMsg('Tax Rate must be between 0 and 100.');
      return null;
    }
    if (!Number.isFinite(disc) || disc < 0) {
      setErrorMsg('Discount Amount must be >= 0.');
      return null;
    }
    if (discountType === 'PERCENTAGE' && disc > 100) {
      setErrorMsg('Discount Percentage cannot exceed 100%.');
      return null;
    }

    const calc = computeLineTotals({
      invoiceQty: invQ,
      unitPrice: price,
      taxRate: tax,
      discountAmount: disc,
      discountType,
    });

    if (discountType === 'FIXED' && disc > calc.grossBeforeDiscount) {
      setErrorMsg('Fixed Discount Amount cannot exceed line gross amount.');
      return null;
    }

    const duplicateInBatch = stagedItems.some(
      (s) =>
        s.productId === selectedProduct.id &&
        round2(s.unitPrice) === round2(price) &&
        round2(s.taxRate) === round2(tax)
    );
    if (duplicateInBatch) {
      setErrorMsg(
        'This exact (Product, Unit Price, Tax Rate) combination is already in the batch. Adjust price/tax or quantity instead.'
      );
      return null;
    }

    return {
      purchaseOrderItemId: poItemVal,
      productId: selectedProduct.id,
      productName:
        selectedProduct.baseProductName ||
        selectedProduct.productName ||
        `Product #${selectedProduct.id}`,
      productCode:
        selectedProduct.defaultSku ||
        selectedProduct.productCode ||
        selectedProduct.skuCode ||
        `#${selectedProduct.id}`,
      invoiceQty: invQ,
      receivedQty: recQ,
      unitPrice: round2(price),
      mrp: mrpVal !== null ? round2(mrpVal) : null,
      taxRate: round2(tax),
      discountAmount: round2(disc),
      discountType,
      lineTotal: calc.totalValue,
    };
  };

  const handleStageItem = () => {
    setErrorMsg('');
    const draft = buildValidatedDraftItem();
    if (!draft) return;
    setStagedItems((prev) => [...prev, draft]);
    resetCurrentDraft();
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    const itemsToSubmit = [...stagedItems];

    if (selectedProduct) {
      const draft = buildValidatedDraftItem();
      if (!draft) return;
      itemsToSubmit.push(draft);
    }

    if (itemsToSubmit.length === 0) {
      setErrorMsg('Please select and add at least one line item.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading(`Adding ${itemsToSubmit.length} item(s) to ${grn.grnNumber}...`);

    const payload: GrnItemRequestDto[] = itemsToSubmit.map((item) => ({
      purchaseOrderItemId: item.purchaseOrderItemId ?? null,
      productId: item.productId,
      invoiceQty: item.invoiceQty,
      receivedQty: item.receivedQty,
      unitPrice: item.unitPrice,
      mrp: item.mrp ?? null,
      taxRate: item.taxRate,
      discountAmount: item.discountAmount ?? 0,
      discountType: item.discountType ?? 'FIXED',
    }));

    try {
      const res = await axiosInstance.post(`/stock/grn/${grn.grnId}/items`, payload);
      toast.success(
        res?.data?.message || `Added ${payload.length} line item(s) to GRN successfully!`,
        { id: toastId }
      );
      onSuccess();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to add line items to GRN.';
      setErrorMsg(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  const draftPreview = computeLineTotals({
    invoiceQty: Number(invoiceQty) || 0,
    unitPrice: Number(unitPrice) || 0,
    taxRate: Number(taxRate) || 0,
    discountAmount: Number(discountAmount) || 0,
    discountType,
  });

  const batchTotal = round2(
    stagedItems.reduce((sum, it) => sum + it.lineTotal, 0) +
      (selectedProduct ? draftPreview.totalValue : 0)
  );

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Plus size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Add Line Items to GRN
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {grn.grnNumber} (GRN #{grn.grnId}) &bull; Invoice: {grn.invoiceNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Product Search + Item Form */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/20 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Package size={14} className="text-emerald-600" />
                Line Item Details
              </span>
              <span className="text-[10px] text-slate-400">
                Same product can be added at a different unit price or tax rate
              </span>
            </div>

            {/* Product Search Input */}
            <div className="relative" ref={dropdownRef}>
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300 block mb-1">
                Product (Search by Name or SKU) *
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={productQuery}
                  onFocus={() => {
                    if (productResults.length > 0) setShowDropdown(true);
                  }}
                  onChange={(e) => {
                    setProductQuery(e.target.value);
                    if (selectedProduct) setSelectedProduct(null);
                  }}
                  placeholder="Type at least 3 characters (SKU or product name)..."
                  className="w-full h-9 pl-9 pr-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-800 dark:text-slate-100 font-semibold"
                />
                {!searchingProducts &&
                  !selectedProduct &&
                  productQuery.trim().length > 0 &&
                  productQuery.trim().length < 3 && (
                    <span className="absolute right-8 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      Min 3 chars
                    </span>
                  )}
                {searchingProducts ? (
                  <Loader2
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-emerald-600"
                  />
                ) : productQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProductQuery('');
                      setSelectedProduct(null);
                      setProductResults([]);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </div>

              {showDropdown && !selectedProduct && productResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
                  {productResults.map((p) => {
                    const name = p.baseProductName || p.productName || `Product #${p.id}`;
                    const sku = p.defaultSku || p.productCode || p.skuCode || 'N/A';
                    return (
                      <button
                        key={`add-prod-${p.id}`}
                        type="button"
                        onClick={() => handleSelectProduct(p)}
                        className="w-full text-left px-3.5 py-2 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            SKU: {sku} &bull; ID: #{p.id}
                          </div>
                        </div>
                        {p.mrp ? (
                          <span className="text-[10px] font-mono font-bold text-slate-500 shrink-0">
                            MRP ₹{p.mrp}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Invoice Qty *
                </label>
                <input
                  type="number"
                  min="1"
                  value={invoiceQty}
                  onChange={(e) => setInvoiceQty(e.target.value)}
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono font-bold"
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
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Unit Price (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono font-bold"
                />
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
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono font-bold"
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
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Discount Type
                </label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'FIXED' | 'PERCENTAGE')}
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-semibold cursor-pointer"
                >
                  <option value="FIXED">FIXED (₹)</option>
                  <option value="PERCENTAGE">PERCENTAGE (%)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  Discount Amount
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                  PO Item ID (Optional)
                </label>
                <input
                  type="number"
                  min="1"
                  value={purchaseOrderItemId}
                  onChange={(e) => setPurchaseOrderItemId(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <span>
                  Txbl Val/Pc (Disc):{' '}
                  <strong className="font-mono text-amber-700 dark:text-amber-300">
                    {formatCurrencyInr(draftPreview.discountedUnitPrice)}
                  </strong>
                </span>
                <span>
                  Taxable:{' '}
                  <strong className="font-mono">
                    {formatCurrencyInr(draftPreview.taxableValue)}
                  </strong>
                </span>
                <span>
                  Tax:{' '}
                  <strong className="font-mono">{formatCurrencyInr(draftPreview.taxAmount)}</strong>
                </span>
                <span>
                  Line Total:{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrencyInr(draftPreview.totalValue)}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={handleStageItem}
                disabled={!selectedProduct}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-[11px] font-bold transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Plus size={13} />
                <span>Add to Batch List</span>
              </button>
            </div>
          </div>

          {/* Staged Items Table */}
          {stagedItems.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Items Ready to Add ({stagedItems.length})
                </span>
                <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  Batch Total: {formatCurrencyInr(batchTotal)}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {stagedItems.map((it, idx) => (
                  <div
                    key={`staged-${it.productId}-${idx}`}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {it.productName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {it.productCode} &bull; Inv: {it.invoiceQty} / Rec: {it.receivedQty} &bull;
                        Unit: ₹{it.unitPrice} &bull; Tax: {it.taxRate}%
                        {it.discountAmount
                          ? ` • Disc: ${it.discountAmount} (${it.discountType})`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrencyInr(it.lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStagedItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                        title="Remove"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 shrink-0">
          <span className="text-[11px] text-slate-500">
            Total to add:{' '}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatCurrencyInr(batchTotal)}
            </strong>
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs transition-all"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || (stagedItems.length === 0 && !selectedProduct)}
              className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-all shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{submitting ? 'Adding...' : 'Save Line Items'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
