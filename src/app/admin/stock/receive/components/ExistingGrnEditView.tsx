'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Edit3,
  Plus,
  RefreshCw,
  Loader2,
  Lock,
  Ban,
  AlertCircle,
  FileText,
  Warehouse,
  Calendar,
  Building2,
  Package,
  Trash2,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { useAppSelector } from '@/redux/hooks';
import EditGrnHeaderModal from '@/app/admin/stock/reports/supplier-invoices/components/EditGrnHeaderModal';
import MergeGrnModal from '@/app/admin/stock/reports/supplier-invoices/components/MergeGrnModal';
import AddGrnItemsModal from '@/app/admin/stock/reports/supplier-invoices/components/AddGrnItemsModal';
import EditGrnLineItemModal from '@/app/admin/stock/reports/supplier-invoices/components/EditGrnLineItemModal';
import DeleteGrnLineItemModal from '@/app/admin/stock/reports/supplier-invoices/components/DeleteGrnLineItemModal';
import {
  GrnDetailDto,
  GrnDetailItemDto,
  GroupedInvoice,
  SupplierInvoiceGrnItem,
  PendingMergeContext,
  formatCurrencyInr,
  formatDateShort,
  getXUserValue,
  round2,
  computeLineTotals,
} from '@/app/admin/stock/reports/supplier-invoices/components/grnTypes';

interface ExistingGrnEditViewProps {
  grnId: number;
  initialSupplierId?: number | '';
  initialSupplierName?: string;
  initialInvoiceNumber?: string;
  reportFallbackItems?: SupplierInvoiceGrnItem[];
  onBackToNewReceive: () => void;
}

export default function ExistingGrnEditView({
  grnId,
  initialSupplierId,
  initialSupplierName,
  initialInvoiceNumber,
  reportFallbackItems = [],
  onBackToNewReceive,
}: ExistingGrnEditViewProps) {
  const userProfile = useAppSelector((s) => s.user.profile);
  const xUser = useMemo(() => getXUserValue(userProfile), [userProfile]);

  const [activeGrnId, setActiveGrnId] = useState<number>(grnId);
  const [grnDetail, setGrnDetail] = useState<GrnDetailDto | null>(null);
  const [productMap, setProductMap] = useState<
    Record<number, { name: string; sku: string; brand?: string; hsnCode?: string }>
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Modal states
  const [editingHeaderGrn, setEditingHeaderGrn] = useState<GroupedInvoice | null>(null);
  const [addingItemsGrn, setAddingItemsGrn] = useState<GroupedInvoice | null>(null);
  const [editingLineItem, setEditingLineItem] = useState<SupplierInvoiceGrnItem | null>(null);
  const [deletingLineItem, setDeletingLineItem] = useState<SupplierInvoiceGrnItem | null>(null);
  const [pendingMerge, setPendingMerge] = useState<PendingMergeContext | null>(null);

  // Seed product map from report fallback items
  useEffect(() => {
    if (!reportFallbackItems || reportFallbackItems.length === 0) return;
    setProductMap((prev) => {
      const next = { ...prev };
      reportFallbackItems.forEach((it) => {
        if (it.productId && !next[it.productId]) {
          next[it.productId] = {
            name: it.productName || `Product #${it.productId}`,
            sku: it.productCode || '',
            brand: it.brand || '',
            hsnCode: it.hsnCode || '',
          };
        }
      });
      return next;
    });
  }, [reportFallbackItems]);

  const fetchGrnDetails = useCallback(async (targetId: number) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axiosInstance.get(`/stock/grn/${targetId}`);
      const dto: GrnDetailDto | null = res?.data?.data || res?.data || null;
      if (!dto || !dto.id) {
        setErrorMsg(`Unable to load GRN #${targetId} details.`);
        setGrnDetail(null);
        return;
      }
      setGrnDetail(dto);

      // Hydrate any missing product names/SKUs for items
      const items = Array.isArray(dto.items) ? dto.items : [];
      const missingProductIds = Array.from(
        new Set(
          items.filter((it) => it.productId && !it.productName).map((it) => Number(it.productId))
        )
      );

      if (missingProductIds.length > 0) {
        const fetchedEntries = await Promise.allSettled(
          missingProductIds.map(async (pid) => {
            const pRes = await axiosInstance.get(`/prod/products/${pid}`);
            const p = pRes?.data?.data || pRes?.data;
            return {
              pid,
              name: p?.baseProductName || p?.productName || `Product #${pid}`,
              sku: p?.defaultSku || p?.productCode || `SKU-${pid}`,
              brand: p?.brandName || '',
              hsnCode: p?.hsnCode || '',
            };
          })
        );

        setProductMap((prev) => {
          const next = { ...prev };
          fetchedEntries.forEach((entry) => {
            if (entry.status === 'fulfilled') {
              next[entry.value.pid] = {
                name: entry.value.name,
                sku: entry.value.sku,
                brand: entry.value.brand,
                hsnCode: entry.value.hsnCode,
              };
            }
          });
          return next;
        });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to load GRN details.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setActiveGrnId(grnId);
  }, [grnId]);

  useEffect(() => {
    if (activeGrnId) {
      fetchGrnDetails(activeGrnId);
    }
  }, [activeGrnId, fetchGrnDetails]);

  const resolvedStatus: 0 | 1 | 2 = useMemo(() => {
    if (!grnDetail) return 0;
    if (grnDetail.invoiceStatus === 2) return 2;
    if (grnDetail.invoiceStatus === 1 || grnDetail.isVerified === true) return 1;
    return 0;
  }, [grnDetail]);

  const isEditable = resolvedStatus === 0;

  const groupedInvoiceModel: GroupedInvoice | null = useMemo(() => {
    if (!grnDetail) return null;
    const rawItems: GrnDetailItemDto[] = Array.isArray(grnDetail.items) ? grnDetail.items : [];
    const fallback0 = reportFallbackItems[0];

    const mappedItems: SupplierInvoiceGrnItem[] = rawItems.map((it) => {
      const pLookup = productMap[it.productId];
      const taxPct = Number(it.taxRate ?? it.taxPercentage ?? 0);
      const discAmt = Number(it.discountAmount ?? 0);
      const discType = (it.discountType as 'FIXED' | 'PERCENTAGE') || 'FIXED';
      const calc = computeLineTotals({
        invoiceQty: Number(it.invoiceQty) || 0,
        unitPrice: Number(it.unitPrice) || 0,
        taxRate: taxPct,
        discountAmount: discAmt,
        discountType: discType,
      });
      const totalVal =
        it.totalValue !== null && it.totalValue !== undefined
          ? Number(it.totalValue)
          : calc.totalValue;

      return {
        id: it.id,
        grnItemId: it.id,
        grnId: grnDetail.id,
        grnNumber: grnDetail.grnNumber,
        grnDate: grnDetail.grnDate || '',
        warehouseId: Number(grnDetail.warehouseId ?? fallback0?.warehouseId ?? 0),
        warehouseName: grnDetail.warehouseName || fallback0?.warehouseName || 'Warehouse',
        invoiceNumber:
          grnDetail.supplierInvoiceNumber ||
          initialInvoiceNumber ||
          fallback0?.invoiceNumber ||
          'N/A',
        invoiceDate:
          grnDetail.supplierInvoiceDate || fallback0?.invoiceDate || grnDetail.grnDate || '',
        productId: it.productId,
        productCode: it.productCode || pLookup?.sku || `SKU-${it.productId}`,
        supplierId:
          Number(grnDetail.supplierId ?? initialSupplierId ?? fallback0?.supplierId ?? 0) || null,
        supplierName:
          grnDetail.supplierName || initialSupplierName || fallback0?.supplierName || '—',
        productName: it.productName || pLookup?.name || `Product #${it.productId}`,
        brand: pLookup?.brand || '',
        hsnCode: pLookup?.hsnCode || '',
        invoiceQty: Number(it.invoiceQty) || 0,
        receivedQty: Number(it.receivedQty) || 0,
        unitPrice: Number(it.unitPrice) || 0,
        mrp: it.mrp ?? null,
        discountAmount: discAmt,
        discountType: discType,
        purchaseOrderItemId: it.purchaseOrderItemId ?? null,
        taxableValueWithQty: calc.taxableValue,
        taxPercentage: taxPct,
        taxAmount: calc.taxAmount,
        totalValue: totalVal,
        grandTotal: grnDetail.invoiceTotalAmount ?? null,
        invoiceDiscountAmount: grnDetail.invoiceDiscountAmount ?? 0,
        invoiceDiscountType: grnDetail.invoiceDiscountType ?? 'FIXED',
        remarks: grnDetail.remarks ?? null,
        shortSupply: Math.max(0, (Number(it.invoiceQty) || 0) - (Number(it.receivedQty) || 0)),
        invoiceStatus: resolvedStatus,
        isVerified: resolvedStatus === 1,
      };
    });

    const totalQty = mappedItems.reduce((s, x) => s + x.invoiceQty, 0);
    const totalReceivedQty = mappedItems.reduce((s, x) => s + x.receivedQty, 0);
    const totalValue = round2(mappedItems.reduce((s, x) => s + x.totalValue, 0));

    return {
      groupKey: `GRN_${grnDetail.id}`,
      invoiceNumber:
        grnDetail.supplierInvoiceNumber ||
        initialInvoiceNumber ||
        fallback0?.invoiceNumber ||
        'N/A',
      invoiceDate:
        grnDetail.supplierInvoiceDate || fallback0?.invoiceDate || grnDetail.grnDate || '',
      grnId: grnDetail.id,
      grnNumber: grnDetail.grnNumber,
      grnDate: grnDetail.grnDate || '',
      warehouseName: grnDetail.warehouseName || fallback0?.warehouseName || 'Warehouse',
      warehouseId: Number(grnDetail.warehouseId ?? fallback0?.warehouseId ?? 0),
      supplierId:
        Number(grnDetail.supplierId ?? initialSupplierId ?? fallback0?.supplierId ?? 0) || null,
      supplierName: grnDetail.supplierName || initialSupplierName || fallback0?.supplierName || '—',
      gstType: fallback0?.gstType ?? null,
      grandTotal:
        grnDetail.invoiceTotalAmount !== null && grnDetail.invoiceTotalAmount !== undefined
          ? round2(Number(grnDetail.invoiceTotalAmount))
          : totalValue,
      invoiceDiscountAmount: grnDetail.invoiceDiscountAmount ?? 0,
      invoiceDiscountType: grnDetail.invoiceDiscountType ?? 'FIXED',
      remarks: grnDetail.remarks ?? null,
      createdBy: fallback0?.createdBy || '—',
      updatedBy: fallback0?.updatedBy || '—',
      invoiceStatus: resolvedStatus,
      verified: resolvedStatus === 1,
      items: mappedItems,
      totalQty,
      totalReceivedQty,
      totalValue,
      itemCount: mappedItems.length,
    };
  }, [
    grnDetail,
    productMap,
    reportFallbackItems,
    initialInvoiceNumber,
    initialSupplierId,
    initialSupplierName,
    resolvedStatus,
  ]);

  return (
    <div className="space-y-5 w-full">
      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToNewReceive}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back to Receive Stock</span>
          </button>

          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Edit Existing GRN</span>
              {grnDetail && (
                <span className="px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/70 font-mono text-xs">
                  {grnDetail.grnNumber}
                </span>
              )}
              {grnDetail && resolvedStatus === 1 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <Lock size={11} /> Verified / Locked
                </span>
              )}
              {grnDetail && resolvedStatus === 2 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300">
                  <Ban size={11} /> Cancelled / Merged
                </span>
              )}
              {grnDetail && resolvedStatus === 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <AlertCircle size={11} /> Unverified (Editable)
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Update invoice header details, edit line-item qty/price, or add items from a
              consolidated shipment.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchGrnDetails(activeGrnId)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {groupedInvoiceModel && isEditable && (
            <>
              <button
                type="button"
                onClick={() => setEditingHeaderGrn(groupedInvoiceModel)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
              >
                <Edit3 size={13} />
                <span>Edit Invoice Header</span>
              </button>

              <button
                type="button"
                onClick={() => setAddingItemsGrn(groupedInvoiceModel)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Plus size={14} />
                <span>Add Line Items</span>
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 size={28} className="animate-spin text-blue-600" />
          <span className="text-xs font-semibold">Loading GRN #{activeGrnId} details...</span>
        </div>
      ) : errorMsg ? (
        <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl p-8 text-center space-y-3">
          <AlertCircle size={28} className="mx-auto text-red-500" />
          <p className="text-xs font-bold text-red-600 dark:text-red-400">{errorMsg}</p>
          <button
            type="button"
            onClick={() => fetchGrnDetails(activeGrnId)}
            className="px-4 py-2 rounded-xl bg-red-50 text-red-600 text-xs font-bold border border-red-200 hover:bg-red-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : groupedInvoiceModel ? (
        <>
          {/* GRN Summary Header Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Building2 size={11} /> Supplier
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100">
                {groupedInvoiceModel.supplierName}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <FileText size={11} /> Invoice Number & Date
              </span>
              <p className="font-mono font-bold text-blue-600 dark:text-blue-400">
                {groupedInvoiceModel.invoiceNumber}
              </p>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Calendar size={11} /> {formatDateShort(groupedInvoiceModel.invoiceDate)}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Warehouse size={11} /> Warehouse
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100">
                {groupedInvoiceModel.warehouseName}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Package size={11} /> Items & Qty
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100">
                {groupedInvoiceModel.itemCount} item(s)
              </p>
              <p className="text-[11px] text-slate-500">
                Inv: <strong>{groupedInvoiceModel.totalQty}</strong> &bull; Rec:{' '}
                <strong className="text-emerald-600">{groupedInvoiceModel.totalReceivedQty}</strong>
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Invoice Total
              </span>
              <p className="text-base font-black font-mono text-emerald-700 dark:text-emerald-400">
                {formatCurrencyInr(groupedInvoiceModel.grandTotal)}
              </p>
              {groupedInvoiceModel.invoiceDiscountAmount ? (
                <p className="text-[10px] text-slate-400">
                  Discount: {groupedInvoiceModel.invoiceDiscountAmount} (
                  {groupedInvoiceModel.invoiceDiscountType})
                </p>
              ) : null}
            </div>
          </div>

          {!isEditable && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
              <Lock size={15} className="shrink-0" />
              <span>
                {resolvedStatus === 1
                  ? 'This GRN is Verified (invoiceStatus = 1) and frozen. Header edits, item edits, and adding new items are disabled.'
                  : 'This GRN is Cancelled / Merged (invoiceStatus = 2) and frozen.'}
              </span>
            </div>
          )}

          {/* Line Items Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                GRN Line Items ({groupedInvoiceModel.items.length})
              </h4>
              {isEditable && (
                <button
                  type="button"
                  onClick={() => setAddingItemsGrn(groupedInvoiceModel)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Line Item</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-950/20 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4 w-12 text-center">#</th>
                    <th className="py-3 px-4 min-w-[240px]">Product / Code</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-4 text-center">Inv Qty</th>
                    <th className="py-3 px-4 text-center">Rec Qty</th>
                    <th className="py-3 px-4 text-right">MRP</th>
                    <th className="py-3 px-4 text-center">Tax %</th>
                    <th className="py-3 px-4 text-right">Discount</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {groupedInvoiceModel.items.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400">
                        No line items found on this GRN.
                      </td>
                    </tr>
                  ) : (
                    groupedInvoiceModel.items.map((item, idx) => (
                      <tr
                        key={`grn-edit-item-${item.id}-${idx}`}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-3 px-4 text-center font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-semibold text-slate-800 dark:text-slate-100 whitespace-normal break-words leading-snug">
                            {item.productName}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                            {item.productCode} (ID: #{item.productId})
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold">
                          {formatCurrencyInr(item.unitPrice)}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold">
                          {item.invoiceQty}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {item.receivedQty}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {item.mrp !== null && item.mrp !== undefined
                            ? formatCurrencyInr(item.mrp)
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-center font-mono">{item.taxPercentage}%</td>
                        <td className="py-3 px-4 text-right font-mono text-slate-600 dark:text-slate-300">
                          {item.discountAmount
                            ? `${item.discountAmount} (${item.discountType || 'FIXED'})`
                            : '0'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">
                          {formatCurrencyInr(item.totalValue)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {isEditable ? (
                            <div className="inline-flex items-center gap-1.5 justify-center">
                              <button
                                type="button"
                                onClick={() => setEditingLineItem(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 text-[11px] font-bold cursor-pointer"
                              >
                                <Edit3 size={12} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingLineItem(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[11px] font-bold cursor-pointer"
                                title="Delete GRN Line Item"
                              >
                                <Trash2 size={12} />
                                <span>Delete</span>
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800">
                              <Lock size={11} /> Locked
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* Reused GRN Modals */}
      <EditGrnHeaderModal
        grn={editingHeaderGrn}
        xUser={xUser}
        onClose={() => setEditingHeaderGrn(null)}
        onSuccess={() => {
          setEditingHeaderGrn(null);
          fetchGrnDetails(activeGrnId);
        }}
        onDuplicateConflict={(conflictCtx) => {
          setEditingHeaderGrn(null);
          setPendingMerge(conflictCtx);
        }}
      />

      <MergeGrnModal
        pendingMerge={pendingMerge}
        manualSourceGrn={null}
        allGrns={groupedInvoiceModel ? [groupedInvoiceModel] : []}
        xUser={xUser}
        onClose={() => setPendingMerge(null)}
        onMerged={(mergedGrn) => {
          setPendingMerge(null);
          if (mergedGrn?.id && mergedGrn.id !== activeGrnId) {
            setActiveGrnId(mergedGrn.id);
          } else {
            fetchGrnDetails(activeGrnId);
          }
        }}
      />

      <AddGrnItemsModal
        grn={addingItemsGrn}
        xUser={xUser}
        onClose={() => setAddingItemsGrn(null)}
        onSuccess={() => {
          setAddingItemsGrn(null);
          fetchGrnDetails(activeGrnId);
        }}
      />

      <EditGrnLineItemModal
        item={editingLineItem}
        xUser={xUser}
        onClose={() => setEditingLineItem(null)}
        onSuccess={() => {
          setEditingLineItem(null);
          fetchGrnDetails(activeGrnId);
        }}
      />

      <DeleteGrnLineItemModal
        item={deletingLineItem}
        xUser={xUser}
        onClose={() => setDeletingLineItem(null)}
        onSuccess={() => {
          setDeletingLineItem(null);
          fetchGrnDetails(activeGrnId);
        }}
      />
    </div>
  );
}
