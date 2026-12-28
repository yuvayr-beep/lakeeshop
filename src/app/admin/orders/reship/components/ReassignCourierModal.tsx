'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  Truck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Search,
  Check,
  Lock,
} from 'lucide-react';
import {
  orderExceptionsService,
  ServiceableCourierItem,
} from '@/services/orderExceptions.service';
import { toast } from 'sonner';

interface ReassignCourierModalProps {
  isOpen: boolean;
  onClose: () => void;
  executionId: number;
  currentCourierId?: number;
  currentCourierName?: string;
  pincode: string;
  shipMode: string;
  preferredShipmentMode?: string | null;
  productCode?: string | null;
  clientId?: number;
  productId?: number;
  onSuccess: (updated: {
    courierId: number;
    courierName: string;
    courierServiceId: number;
    shipMode: string;
  }) => void;
}

export function ReassignCourierModal({
  isOpen,
  onClose,
  executionId,
  currentCourierId,
  currentCourierName,
  pincode,
  shipMode,
  preferredShipmentMode,
  productCode,
  clientId,
  productId,
  onSuccess,
}: ReassignCourierModalProps) {
  const [courierList, setCourierList] = useState<ServiceableCourierItem[]>([]);
  const [loadingCouriers, setLoadingCouriers] = useState(false);
  const [selectedCourierId, setSelectedCourierId] = useState<number | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resolved Ship Mode: strictly defaults to product preferred ship mode (e.g. DP or SURFACE)
  // No option to change it, as requested
  const [resolvedShipMode, setResolvedShipMode] = useState<string>(() => {
    return (preferredShipmentMode || shipMode || 'SURFACE').trim().toUpperCase();
  });

  // Keep resolvedShipMode in sync with preferredShipmentMode / product lookup
  useEffect(() => {
    if (preferredShipmentMode && preferredShipmentMode.trim()) {
      setResolvedShipMode(preferredShipmentMode.trim().toUpperCase());
    } else if (productCode && productCode.trim()) {
      orderExceptionsService
        .getProductBySku(productCode.trim())
        .then((prod) => {
          if (prod?.preferredShipmentMode) {
            setResolvedShipMode(String(prod.preferredShipmentMode).trim().toUpperCase());
          }
        })
        .catch((err) => {
          console.warn('Could not fetch product mode in modal:', err);
        });
    } else if (shipMode && shipMode.trim()) {
      setResolvedShipMode(shipMode.trim().toUpperCase());
    }
  }, [preferredShipmentMode, productCode, shipMode]);

  // Fetch serviceable couriers for this pincode & product-preferred shipMode
  const fetchCouriers = useCallback(async () => {
    if (!pincode || !pincode.trim()) {
      setError('Destination pincode is missing');
      return;
    }

    setLoadingCouriers(true);
    setError(null);
    try {
      const data = await orderExceptionsService.getServiceableCouriers({
        pincode: pincode.trim(),
        shipMode: resolvedShipMode,
      });
      setCourierList(data || []);
      if (data && data.length > 0) {
        // Preselect the current courier if found in the list, else select the first
        const match = data.find(
          (c) => c.id === currentCourierId || (c.courierId && c.courierId === currentCourierId)
        );
        if (match) {
          setSelectedCourierId(match.id);
        } else {
          setSelectedCourierId(data[0].id);
        }
      } else {
        setSelectedCourierId('');
      }
    } catch (err: any) {
      console.error('Failed to load serviceable couriers:', err);
      setError('Could not retrieve serviceable couriers for this destination');
    } finally {
      setLoadingCouriers(false);
    }
  }, [pincode, resolvedShipMode, currentCourierId]);

  useEffect(() => {
    if (isOpen) {
      fetchCouriers();
    }
  }, [isOpen, fetchCouriers]);

  // Enhanced search filtering across name, code, businessName, serviceName, vendorNo, and id
  const filteredCouriers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return courierList;
    return courierList.filter((c) => {
      const name = String(c.courierName || c.businessName || '').toLowerCase();
      const code = String(c.courierCode || c.serviceCode || '').toLowerCase();
      const service = String(c.serviceName || '').toLowerCase();
      const vendor = String(c.vendorNo || '').toLowerCase();
      const idStr = String(c.id ?? c.courierId ?? '');
      return (
        name.includes(q) ||
        code.includes(q) ||
        service.includes(q) ||
        vendor.includes(q) ||
        idStr.includes(q)
      );
    });
  }, [courierList, searchQuery]);

  const selectedItem = courierList.find((c) => c.id === selectedCourierId);

  // Submit Re-assignment
  const handleReassign = async () => {
    if (!selectedCourierId) {
      toast.error('Please select a courier partner');
      return;
    }

    const target = selectedItem;
    if (!target) {
      toast.error('Selected courier details not found');
      return;
    }

    setSubmitting(true);
    try {
      await orderExceptionsService.reassignCourier({
        executionId,
        courierId: target.courierId ? Number(target.courierId) : Number(target.id),
        courierServiceId: Number(target.id),
        courierCode: target.courierCode,
        shipMode: resolvedShipMode,
      });

      const resolvedName = target.courierName || `Courier #${target.id}`;
      toast.success(`Courier successfully re-assigned to ${resolvedName}!`);
      onSuccess({
        courierId: target.courierId ? Number(target.courierId) : Number(target.id),
        courierName: resolvedName,
        courierServiceId: Number(target.id),
        shipMode: resolvedShipMode,
      });
      onClose();
    } catch (err: any) {
      console.error('Re-assign courier failed:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to re-assign courier';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-blue-50/50 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Truck size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Re-assign Courier Partner
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Execution #{executionId} &bull; Pincode {pincode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Current vs New Banner */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Currently Assigned
              </span>
              <span className="font-extrabold text-slate-800 dark:text-slate-200">
                {currentCourierName || (currentCourierId ? `Courier #${currentCourierId}` : 'Not Assigned')}
              </span>
            </div>
            <ArrowRight size={16} className="text-slate-400" />
            <div className="text-right">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Target Partner
              </span>
              <span className="font-extrabold text-blue-600 dark:text-blue-400">
                {selectedItem?.courierName || 'Select from list'}
              </span>
            </div>
          </div>

          {/* Fixed Ship Mode Banner (Product Preferred - Locked, No option to change) */}
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Lock size={13} />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Product Preferred Ship Mode
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white font-mono font-black text-[11px] tracking-wide">
                    {resolvedShipMode}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    (Locked to product mode)
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Destination Pincode
              </span>
              <span className="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-200">
                {pincode || '-'}
              </span>
            </div>
          </div>

          {/* Search Courier Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Search Courier Partner
              </label>
              {courierList.length > 0 && (
                <span className="text-[10px] font-semibold text-slate-400">
                  Showing {filteredCouriers.length} of {courierList.length} couriers
                </span>
              )}
            </div>
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by courier name, code (e.g. Delhivery, DLRY_DP)..."
                className="w-full text-xs font-bold pl-9 pr-9 py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Courier Selection List */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Serviceable Couriers
              </label>
              {!loadingCouriers && courierList.length > 0 && (
                <button
                  type="button"
                  onClick={fetchCouriers}
                  className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Refresh list</span>
                </button>
              )}
            </div>

            {loadingCouriers ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-400 text-xs rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                <RefreshCw size={22} className="animate-spin text-blue-600 mb-2" />
                <span className="font-semibold">Checking serviceable couriers for {pincode} ({resolvedShipMode})...</span>
              </div>
            ) : error ? (
              <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-center justify-between text-xs text-red-600 dark:text-red-400">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchCouriers}
                  className="font-bold underline hover:opacity-80 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : filteredCouriers.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {searchQuery ? (
                    <>
                      No couriers found matching &ldquo;<span className="font-bold text-slate-700 dark:text-slate-300">{searchQuery}</span>&rdquo;.
                    </>
                  ) : (
                    <>
                      No serviceable couriers found for pincode <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{pincode}</span> with ship mode <span className="font-bold text-blue-600">{resolvedShipMode}</span>.
                    </>
                  )}
                </p>
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Clear search filter
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={fetchCouriers}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <RefreshCw size={11} />
                    <span>Try again</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {filteredCouriers.map((courier) => {
                  const isSelected = courier.id === selectedCourierId;
                  const isCurrent =
                    courier.id === currentCourierId ||
                    (courier.courierId && courier.courierId === currentCourierId);

                  return (
                    <div
                      key={courier.id}
                      onClick={() => setSelectedCourierId(courier.id)}
                      className={`p-3 rounded-2xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 ring-2 ring-blue-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          <Truck size={15} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-slate-900 dark:text-white">
                              {courier.courierName || `Courier #${courier.id}`}
                            </span>
                            {courier.courierCode && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                                {courier.courierCode}
                              </span>
                            )}
                            {isCurrent && (
                              <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            ID: {courier.id} &bull; Mode: <strong className="text-slate-600 dark:text-slate-300">{resolvedShipMode}</strong>
                            {courier.description ? ` &bull; ${courier.description}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pl-2">
                        {isSelected ? (
                          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                            <Check size={12} strokeWidth={3} />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleReassign}
            disabled={submitting || !selectedCourierId || loadingCouriers}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <RefreshCw size={13} className="animate-spin" />
                <span>Re-assigning...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>Confirm Re-assign Courier</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
