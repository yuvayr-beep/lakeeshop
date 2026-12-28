'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Loader2,
  ArrowUpRight,
  Ban,
  Package,
  Calendar,
  Hash,
  Building2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { stockReservationService } from '@/services/stockReservation.service';
import { StockReservation } from '@/types/stockReservation';

export interface ProductMeta {
  name: string;
  sku: string;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  ACTIVE:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  PARTIALLY_RELEASED:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
  RELEASED:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
  CANCELLED:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
};

export function ReservationDetailModal({
  reservationId,
  initialData,
  clientNameMap,
  buNameMap,
  productMetaMap,
  onClose,
  onRequestRelease,
  onRequestCancel,
}: {
  reservationId: number | null;
  initialData: StockReservation | null;
  clientNameMap: Record<number, string>;
  buNameMap: Record<number, string>;
  productMetaMap: Record<number, ProductMeta>;
  onClose: () => void;
  onRequestRelease: (res: StockReservation) => void;
  onRequestCancel: (res: StockReservation) => void;
}) {
  const [detail, setDetail] = useState<StockReservation | null>(initialData);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!reservationId) return;
    setDetail(initialData);
    let active = true;
    setLoading(true);
    stockReservationService
      .getReservationById(reservationId)
      .then((fresh) => {
        if (active && fresh) setDetail(fresh);
      })
      .catch((err) => {
        console.warn('Failed to fetch reservation details:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reservationId, initialData]);

  if (!reservationId || !detail) return null;

  const canAct =
    (detail.reservationStatus === 'ACTIVE' || detail.reservationStatus === 'PARTIALLY_RELEASED') &&
    detail.totalReservedUnits > 0;

  const badgeClass =
    STATUS_BADGE_MAP[detail.reservationStatus] ||
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-sm font-black font-mono text-slate-900 dark:text-white">
                {detail.reservationRefNo}
              </h3>
              <span
                className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${badgeClass}`}
              >
                {detail.reservationStatus}
              </span>
              {loading && <Loader2 size={13} className="animate-spin text-blue-600" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Reservation #{detail.id} · Client PO Ref: {detail.clientPoRef || '—'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1 scrollbar-thin text-xs">
          {/* Meta Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Building2 size={11} /> Client
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200 block mt-0.5">
                {clientNameMap[detail.clientId] || `Client #${detail.clientId}`}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Business Unit
              </span>
              <span className="font-semibold text-slate-700 dark:text-slate-300 block mt-0.5">
                {detail.businessUnitId
                  ? buNameMap[detail.businessUnitId] || `BU #${detail.businessUnitId}`
                  : '—'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Calendar size={11} /> Expiry Date
              </span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 block mt-0.5">
                {detail.expiryDate || 'No Expiry'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Reserved Qty
              </span>
              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-sm">
                {detail.totalReservedUnits}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Released Qty
              </span>
              <span className="font-mono font-black text-blue-600 dark:text-blue-400 text-sm">
                {detail.totalReleasedUnits}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Cancelled Qty
              </span>
              <span className="font-mono font-black text-rose-600 dark:text-rose-400 text-sm">
                {detail.totalCancelledUnits}
              </span>
            </div>
          </div>

          {detail.remarks && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Remarks
              </span>
              <p className="text-slate-700 dark:text-slate-300">{detail.remarks}</p>
            </div>
          )}

          {/* Items Breakdown */}
          <div className="space-y-2.5">
            <h4 className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Package size={14} className="text-blue-600" />
              Reserved Line Items ({detail.items?.length || 0})
            </h4>
            <div className="space-y-2.5">
              {(detail.items || []).map((item, idx) => {
                const meta = productMetaMap[item.productId];
                const unitIds = item.reservedUnitIds || [];
                return (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {meta?.name || `Product #${item.productId}`}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {meta?.sku ? `SKU: ${meta.sku} · ` : ''}Product ID: {item.productId}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono font-bold">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                          Reserved: {item.reservedQty}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                          Released: {item.releasedQty}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                          Cancelled: {item.cancelledQty}
                        </span>
                      </div>
                    </div>

                    {unitIds.length > 0 && (
                      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mb-1">
                          <Hash size={10} /> Reserved Unit IDs ({unitIds.length})
                        </span>
                        <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto scrollbar-thin">
                          {unitIds.map((uid) => (
                            <span
                              key={uid}
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300"
                            >
                              {uid}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-950/30">
          <div className="text-[11px] text-slate-400 font-mono">
            {detail.updatedAt ? `Updated: ${new Date(detail.updatedAt).toLocaleString()}` : ''}
          </div>
          <div className="flex items-center gap-2">
            {canAct && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestCancel(detail);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban size={13} /> Cancel Reserve
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestRelease(detail);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <ArrowUpRight size={13} /> Release Stock
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReleaseReservationModal({
  reservation,
  productMetaMap,
  onClose,
  onReleased,
}: {
  reservation: StockReservation | null;
  productMetaMap: Record<number, ProductMeta>;
  onClose: () => void;
  onReleased: (updated: StockReservation) => void;
}) {
  const [releaseQtys, setReleaseQtys] = useState<Record<number, number>>({});
  const [releasedOrderRef, setReleasedOrderRef] = useState<string>('');
  const [triggerAutoAllocate, setTriggerAutoAllocate] = useState<boolean>(true);
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!reservation) return;
    const init: Record<number, number> = {};
    (reservation.items || []).forEach((it) => {
      if (it.reservedQty > 0) {
        init[it.productId] = it.reservedQty;
      }
    });
    setReleaseQtys(init);
    setReleasedOrderRef('');
    setTriggerAutoAllocate(true);
    setRemarks('');
  }, [reservation]);

  if (!reservation) return null;

  const releasableItems = (reservation.items || []).filter((it) => it.reservedQty > 0);
  const totalSelectedToRelease = releasableItems.reduce(
    (sum, it) => sum + (releaseQtys[it.productId] || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payloadItems = releasableItems
      .map((it) => ({
        productId: it.productId,
        quantity: Number(releaseQtys[it.productId] || 0),
      }))
      .filter((it) => it.quantity > 0);

    if (payloadItems.length === 0) {
      toast.error('Please enter at least 1 unit to release.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading('Releasing reserved stock...');
    try {
      const updated = await stockReservationService.releaseReservation(reservation.id, {
        items: payloadItems,
        ...(releasedOrderRef.trim() ? { releasedOrderRef: releasedOrderRef.trim() } : {}),
        triggerAutoAllocate,
        ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
      });
      toast.success(
        `Released ${totalSelectedToRelease} unit(s) from ${updated.reservationRefNo || reservation.reservationRefNo}!`,
        { id: toastId }
      );
      onReleased(updated);
      onClose();
    } catch (err: any) {
      console.error('Release reservation failed:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to release stock.', {
        id: toastId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowUpRight size={16} className="text-blue-600" />
              Release Reserved Stock
            </h3>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {reservation.reservationRefNo} · Partial or full unit release
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-4 overflow-y-auto flex-1 scrollbar-thin text-xs"
        >
          {/* Items table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Select Quantities to Release
              </span>
              <button
                type="button"
                onClick={() => {
                  const allMax: Record<number, number> = {};
                  releasableItems.forEach((it) => {
                    allMax[it.productId] = it.reservedQty;
                  });
                  setReleaseQtys(allMax);
                }}
                className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Max All Remaining
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 px-3">Product</th>
                    <th className="py-2 px-3 text-right">Reserved</th>
                    <th className="py-2 px-3 text-right w-28">Release Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {releasableItems.map((it) => {
                    const meta = productMetaMap[it.productId];
                    const val = releaseQtys[it.productId] ?? 0;
                    return (
                      <tr key={it.productId}>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {meta?.name || `Product #${it.productId}`}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {meta?.sku ? `${meta.sku} · ` : ''}ID: {it.productId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {it.reservedQty}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            max={it.reservedQty}
                            value={val}
                            onChange={(e) => {
                              const parsed = Math.max(
                                0,
                                Math.min(it.reservedQty, Number(e.target.value) || 0)
                              );
                              setReleaseQtys((prev) => ({ ...prev, [it.productId]: parsed }));
                            }}
                            className="w-20 h-8 px-2 text-right font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Released Order Ref
              </label>
              <input
                type="text"
                value={releasedOrderRef}
                onChange={(e) => setReleasedOrderRef(e.target.value)}
                placeholder="e.g. ZK26645275 (optional)"
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Remarks
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Reason for release..."
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={triggerAutoAllocate}
              onChange={(e) => setTriggerAutoAllocate(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
            />
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                Trigger Pre-Order Auto-Allocation
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Automatically allocate released AVAILABLE units to queued pre-orders if eligible
              </span>
            </div>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || totalSelectedToRelease <= 0}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Releasing...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>Release {totalSelectedToRelease} Unit(s)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CancelReservationModal({
  reservation,
  onClose,
  onCancelled,
}: {
  reservation: StockReservation | null;
  onClose: () => void;
  onCancelled: (updated: StockReservation) => void;
}) {
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (reservation) setRemarks('');
  }, [reservation]);

  if (!reservation) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const toastId = toast.loading('Cancelling remaining reserved units...');
    try {
      const updated = await stockReservationService.cancelReservation(reservation.id, remarks);
      toast.success(
        `Reservation ${updated.reservationRefNo || reservation.reservationRefNo} cancelled.`,
        {
          id: toastId,
        }
      );
      onCancelled(updated);
      onClose();
    } catch (err: any) {
      console.error('Cancel reservation failed:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to cancel reservation.', {
        id: toastId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={18} className="text-rose-600" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Cancel Reservation
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-4 text-xs">
          <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-200 space-y-1">
            <p className="font-bold font-mono">{reservation.reservationRefNo}</p>
            <p>
              This will cancel all remaining <strong>{reservation.totalReservedUnits}</strong>{' '}
              reserved unit(s) and return them to available stock.
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Cancellation Remarks
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Client order cancelled or expired"
              className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5 shadow-md shadow-rose-500/20 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Cancelling...</span>
                </>
              ) : (
                <>
                  <Ban size={14} />
                  <span>Confirm Cancel</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
