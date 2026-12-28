'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Truck,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Plus,
  Search,
  RefreshCw,
  Check,
  CheckSquare,
  Square,
  Loader2,
  Package,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  courierAssignmentService,
  CourierAssignmentExecutionResult,
  CourierPartnerOption,
  CourierServiceOption,
} from '@/services/courierAssignment.service';
import AddServiceablePincodeModal from './AddServiceablePincodeModal';

interface AssignmentResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  results: CourierAssignmentExecutionResult[];
  batchIds: number[];
  onRefreshBatches?: () => void;
  couriers: CourierPartnerOption[];
  services: CourierServiceOption[];
  loadingServices?: boolean;
}

export default function AssignmentResultModal({
  isOpen,
  onClose,
  results,
  batchIds,
  onRefreshBatches,
  couriers,
  services,
  loadingServices = false,
}: AssignmentResultModalProps) {
  // Local mutable results state so re-assignment updates in place
  const [modalResults, setModalResults] = useState<CourierAssignmentExecutionResult[]>([]);

  // Filter tabs: ALL, FAILED, PASSED
  const [activeTab, setActiveTab] = useState<'ALL' | 'FAILED' | 'PASSED'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Track added pincodes in this session
  const [addedPincodes, setAddedPincodes] = useState<Set<string>>(new Set());

  // Multi-select execution IDs for failed orders
  const [selectedExecutionIds, setSelectedExecutionIds] = useState<number[]>([]);

  // Add Pincode modal state (supports both single & multiple pincodes)
  const [addPincodeModalOpen, setAddPincodeModalOpen] = useState<boolean>(false);
  const [pincodesToAdd, setPincodesToAdd] = useState<string[]>([]);
  const [shipModeToAdd, setShipModeToAdd] = useState<string>('SURFACE');

  // In-modal Re-assignment loading state
  const [isReassigning, setIsReassigning] = useState<boolean>(false);

  // Sync results when modal opens or results prop changes
  useEffect(() => {
    if (isOpen) {
      setModalResults(results || []);
      setSelectedExecutionIds([]);
      const failed = (results || []).filter(
        (r) => r.success === false || r.reason?.status === 'FAILED'
      ).length;
      if (failed > 0) {
        setActiveTab('FAILED');
      } else {
        setActiveTab('ALL');
      }
    }
  }, [isOpen, results]);

  // Counts from modalResults
  const failedCount = useMemo(() => {
    return modalResults.filter(
      (r) => r.success === false || r.reason?.status === 'FAILED'
    ).length;
  }, [modalResults]);

  const passedCount = useMemo(() => {
    return modalResults.filter(
      (r) => r.success === true || r.reason?.status === 'SUCCESS'
    ).length;
  }, [modalResults]);

  // Filtered Results List
  const filteredResults = useMemo(() => {
    return modalResults.filter((item) => {
      const isFailed = item.success === false || item.reason?.status === 'FAILED';
      const isPassed = item.success === true || item.reason?.status === 'SUCCESS';

      // Tab filter
      if (activeTab === 'FAILED' && !isFailed) return false;
      if (activeTab === 'PASSED' && !isPassed) return false;

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const pin = String(item.reason?.pincode || '').toLowerCase();
        const execId = String(item.executionId || '').toLowerCase();
        const courier = String(
          item.courierCode || item.reason?.selectedService?.serviceName || ''
        ).toLowerCase();
        const failMsg = String(item.reason?.failureMessage || '').toLowerCase();

        return (
          pin.includes(q) ||
          execId.includes(q) ||
          courier.includes(q) ||
          failMsg.includes(q)
        );
      }

      return true;
    });
  }, [modalResults, activeTab, searchQuery]);

  // Checkbox Selection Logic
  const visibleFailedItems = useMemo(() => {
    return filteredResults.filter(
      (item) => item.success === false || item.reason?.status === 'FAILED'
    );
  }, [filteredResults]);

  const isAllVisibleFailedSelected = useMemo(() => {
    if (visibleFailedItems.length === 0) return false;
    return visibleFailedItems.every((item) =>
      selectedExecutionIds.includes(item.executionId)
    );
  }, [visibleFailedItems, selectedExecutionIds]);

  const handleToggleSelectAllFailed = () => {
    if (isAllVisibleFailedSelected) {
      const visibleIds = new Set(visibleFailedItems.map((i) => i.executionId));
      setSelectedExecutionIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const combined = new Set([
        ...selectedExecutionIds,
        ...visibleFailedItems.map((i) => i.executionId),
      ]);
      setSelectedExecutionIds(Array.from(combined));
    }
  };

  const handleToggleSelectRow = (executionId: number) => {
    setSelectedExecutionIds((prev) =>
      prev.includes(executionId)
        ? prev.filter((id) => id !== executionId)
        : [...prev, executionId]
    );
  };

  // Compute unique valid pincodes from selected execution IDs
  const selectedUniquePincodes = useMemo(() => {
    const pins = new Set<string>();
    modalResults.forEach((item) => {
      if (selectedExecutionIds.includes(item.executionId)) {
        const pin = item.reason?.pincode;
        if (pin && /^\d{6}$/.test(String(pin).trim())) {
          pins.add(String(pin).trim());
        }
      }
    });
    return Array.from(pins);
  }, [selectedExecutionIds, modalResults]);

  // Open single pincode add
  const handleOpenSingleAddPincode = (pin: string, shipMode?: string) => {
    setPincodesToAdd(pin ? [pin] : []);
    setShipModeToAdd(shipMode || 'SURFACE');
    setAddPincodeModalOpen(true);
  };

  // Open bulk pincode add
  const handleOpenBulkAddPincodes = () => {
    if (selectedUniquePincodes.length === 0) {
      toast.error('No valid 6-digit pincodes found in selected orders');
      return;
    }
    setPincodesToAdd(selectedUniquePincodes);
    setShipModeToAdd('SURFACE');
    setAddPincodeModalOpen(true);
  };

  // Handle successful pincode addition
  const handlePincodesAddedSuccess = (newlyAddedPins: string[]) => {
    setAddedPincodes((prev) => {
      const next = new Set(prev);
      newlyAddedPins.forEach((pin) => next.add(pin));
      return next;
    });
    // Clear selection
    setSelectedExecutionIds([]);
  };

  // ---------------------------------------------------------------------------
  // IN-MODAL RE-ASSIGN BATCH HANDLER (Requirement 1)
  // ---------------------------------------------------------------------------
  const handleReassignBatch = async () => {
    if (!batchIds || batchIds.length === 0) {
      toast.error('No batch IDs available to re-assign.');
      return;
    }

    setIsReassigning(true);
    const toastId = toast.loading('Re-evaluating courier assignment with configured pincodes...');

    try {
      const response = await courierAssignmentService.submitCourierAssignmentBatch({
        batchIds,
      });

      console.log('🔄 [Re-assign Response in Modal]:', response);

      const newItems: CourierAssignmentExecutionResult[] = Array.isArray(response?.data)
        ? response.data
        : Array.isArray(response)
        ? response
        : [];

      if (newItems.length > 0) {
        setModalResults(newItems);
        const newPassed = newItems.filter(
          (item) => item.success === true || item.reason?.status === 'SUCCESS'
        ).length;
        const newFailed = newItems.filter(
          (item) => item.success === false || item.reason?.status === 'FAILED'
        ).length;

        if (newFailed === 0) {
          toast.success(
            response?.message || `All ${newPassed} orders assigned couriers successfully! 🎉`,
            { id: toastId }
          );
        } else {
          toast.success(
            `Re-assignment complete: ${newPassed} orders passed, ${newFailed} unassigned.`,
            { id: toastId }
          );
        }
      } else {
        toast.success(response?.message || 'Re-assignment completed.', { id: toastId });
      }

      // Background refresh for main screen tables
      if (onRefreshBatches) {
        onRefreshBatches();
      }
    } catch (err: any) {
      console.error('Re-assignment execution error:', err);
      // Safe error extraction
      const reasonObj = err.response?.data?.data?.[0]?.reason;
      let errMsg = '';
      if (typeof reasonObj === 'string') errMsg = reasonObj;
      else if (reasonObj && typeof reasonObj === 'object') {
        errMsg = reasonObj.failureMessage || reasonObj.status || '';
      }
      if (!errMsg) {
        errMsg = err.response?.data?.message || err.message || 'Failed to re-assign batches.';
      }
      toast.error(errMsg, { id: toastId });
    } finally {
      setIsReassigning(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto animate-in fade-in duration-200">
        <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-[1440px] overflow-hidden my-4 flex flex-col max-h-[90vh]">
          {/* Re-assignment in-progress overlay */}
          {isReassigning && (
            <div className="absolute inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-6 text-white animate-in fade-in duration-200">
              <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shadow-lg">
                <Truck className="h-8 w-8 text-amber-400 animate-bounce" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-base font-extrabold text-white">
                  Re-evaluating Courier Matrix...
                </h3>
                <p className="text-xs text-amber-200/90 font-medium">
                  Checking serviceability, priority matrix, and weights for pending orders
                </p>
              </div>
              <Loader2 className="h-5 w-5 animate-spin text-amber-400 mt-1" />
            </div>
          )}

          {/* Top Header */}
          <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-50/60 dark:bg-slate-950/40">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                  failedCount > 0
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {failedCount > 0 ? <AlertCircle size={24} /> : <CheckCircle2 size={24} />}
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                  Courier Assignment Results
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Order execution evaluation breakdown. Select unassigned pincodes to configure serviceability.
                </p>
              </div>
            </div>

            {/* Metrics Pills */}
            <div className="flex items-center gap-2">
              <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700">
                <span>Total:</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 font-extrabold">
                  {modalResults.length}
                </span>
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 border border-emerald-200/80 dark:border-emerald-900/60">
                <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                <span>Passed:</span>
                <span className="font-mono font-extrabold">{passedCount}</span>
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center gap-1.5 border border-rose-200/80 dark:border-rose-900/60">
                <AlertCircle size={13} className="text-rose-600 dark:text-rose-400" />
                <span>Failed:</span>
                <span className="font-mono font-extrabold">{failedCount}</span>
              </div>

              {addedPincodes.size > 0 && (
                <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center gap-1.5 border border-amber-200/80 dark:border-amber-900/60 animate-pulse">
                  <Check size={13} className="text-amber-600 dark:text-amber-400" />
                  <span>PINs Added:</span>
                  <span className="font-mono font-extrabold">{addedPincodes.size}</span>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                disabled={isReassigning}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ml-2"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Filter Bar & Search */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
            {/* Filter Tabs */}
            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                All Orders ({modalResults.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('FAILED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'FAILED'
                    ? 'bg-rose-500 text-white shadow-2xs'
                    : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                }`}
              >
                <span>Failed</span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                  {failedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('PASSED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'PASSED'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                <span>Passed</span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                  {passedCount}
                </span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[240px] flex-1 max-w-xs">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search by PIN, Order ID, Courier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Bulk Selection Action Bar (Requirement 2) */}
          {selectedExecutionIds.length > 0 && (
            <div className="px-6 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                <CheckSquare size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <span>
                  {selectedExecutionIds.length} failed order(s) selected (
                  <span className="underline decoration-amber-500 font-extrabold">
                    {selectedUniquePincodes.length} unique postal code(s)
                  </span>
                  )
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedExecutionIds([])}
                  className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleOpenBulkAddPincodes}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Configure {selectedUniquePincodes.length} Pincode(s)</span>
                </button>
              </div>
            </div>
          )}

          {/* Table List Container */}
          <div className="flex-1 overflow-y-auto scrollbar-thin p-1">
            {filteredResults.length === 0 ? (
              <div className="py-20 text-center text-slate-400 space-y-2">
                <Truck size={36} className="mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  No orders match current filter
                </p>
                <p className="text-[11px] text-slate-400">
                  Try changing the status tab or clearing the search box.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs min-w-[1000px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/30 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {/* Header Multi-Select Checkbox */}
                    <th className="py-3 px-3 w-10 text-center">
                      {visibleFailedItems.length > 0 && (
                        <input
                          type="checkbox"
                          checked={isAllVisibleFailedSelected}
                          onChange={handleToggleSelectAllFailed}
                          className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
                          title="Select / Deselect all visible failed orders"
                        />
                      )}
                    </th>
                    <th className="py-3 px-3 w-10 text-center">#</th>
                    <th className="py-3 px-4 w-32">Execution ID</th>
                    <th className="py-3 px-4 w-28 text-center">Status</th>
                    <th className="py-3 px-4 w-28">Pincode</th>
                    <th className="py-3 px-4 w-36">Mode & Weight</th>
                    <th className="py-3 px-4">Courier / Evaluation Note</th>
                    <th className="py-3 px-4 w-44 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {filteredResults.map((item, index) => {
                    const isPassed = item.success === true || item.reason?.status === 'SUCCESS';
                    const pin = item.reason?.pincode || '-';
                    const mode = item.shipMode || item.reason?.shipMode || 'SURFACE';
                    const weight = item.reason?.chargeableWeightKg;
                    const isPinAdded = addedPincodes.has(pin);
                    const isSelected = selectedExecutionIds.includes(item.executionId);

                    return (
                      <tr
                        key={`exec-${item.executionId || 'item'}-${index}`}
                        onClick={() => {
                          if (!isPassed) handleToggleSelectRow(item.executionId);
                        }}
                        className={`transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50/70 dark:bg-amber-950/40'
                            : !isPassed
                            ? 'hover:bg-rose-50/40 dark:hover:bg-rose-950/10'
                            : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30 cursor-default'
                        }`}
                      >
                        {/* Row Multi-select Checkbox */}
                        <td
                          className="py-3 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!isPassed ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectRow(item.executionId)}
                              className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
                            />
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 text-xs">-</span>
                          )}
                        </td>

                        {/* Index */}
                        <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                          {index + 1}
                        </td>

                        {/* Execution ID */}
                        <td className="py-3 px-4">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            #{item.executionId}
                          </span>
                        </td>

                        {/* Status Badge */}
                        <td className="py-3 px-4 text-center">
                          {isPassed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                              <CheckCircle2 size={11} className="text-emerald-500" />
                              PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                              <AlertCircle size={11} className="text-rose-500" />
                              FAIL
                            </span>
                          )}
                        </td>

                        {/* Pincode */}
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700 text-xs">
                            <MapPin size={11} className="text-amber-500 flex-shrink-0" />
                            {pin}
                          </span>
                        </td>

                        {/* Mode & Weight */}
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-700 dark:text-slate-200">
                              {mode}
                            </span>
                            {weight !== undefined && weight !== null && (
                              <span className="text-slate-400">• {weight} kg</span>
                            )}
                          </div>
                        </td>

                        {/* Courier / Service or Failure Message */}
                        <td className="py-3 px-4">
                          {isPassed ? (
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                <Truck size={13} className="text-emerald-500" />
                                {item.reason?.selectedService?.serviceName ||
                                  item.courierCode ||
                                  'Assigned Courier'}
                              </span>
                              {item.reason?.selectedService?.serviceCode && (
                                <span className="font-mono text-[10px] text-slate-400">
                                  {item.reason?.selectedService?.serviceCode}
                                  {item.reason?.selectedService?.rateCardPrice &&
                                    ` • ₹${item.reason?.selectedService?.rateCardPrice}`}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs text-rose-600 dark:text-rose-400">
                              <p
                                className="line-clamp-2"
                                title={
                                  item.reason?.failureMessage ||
                                  'No serviceable courier found'
                                }
                              >
                                {item.reason?.failureMessage ||
                                  'No serviceable courier found for this destination.'}
                              </p>
                            </div>
                          )}
                        </td>

                        {/* Action Column */}
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isPassed ? (
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-end gap-1 whitespace-nowrap">
                              <Check size={13} />
                              <span>Assigned</span>
                            </span>
                          ) : isPinAdded ? (
                            <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 whitespace-nowrap">
                                <Check size={11} />
                                <span>Added</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleOpenSingleAddPincode(pin, mode)}
                                className="px-2 py-1 text-[10px] font-bold text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                title="Add another courier service for this pincode"
                              >
                                + Another
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenSingleAddPincode(pin, mode)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 shadow-2xs transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                              title={`Add serviceable pincode ${pin} for couriers`}
                            >
                              <Plus size={13} className="shrink-0" />
                              <span className="whitespace-nowrap">Add Pincode</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Bottom Footer Action Bar */}
          <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-950/40">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Showing <span className="font-bold text-slate-800 dark:text-slate-200">{filteredResults.length}</span> of{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">{modalResults.length}</span> order execution results
            </div>

            <div className="flex items-center gap-3">
              {/* Re-assign Batch Button - Stays in modal and updates list (Requirement 1) */}
              <button
                type="button"
                onClick={handleReassignBatch}
                disabled={isReassigning}
                className={`px-4 py-2 text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer active:scale-95 ${
                  addedPincodes.size > 0
                    ? 'bg-amber-500 hover:bg-amber-600 text-white animate-pulse'
                    : 'bg-amber-500 hover:bg-amber-600 text-white'
                } disabled:opacity-60 disabled:cursor-not-allowed`}
                title="Run courier evaluation again on these batches"
              >
                <RefreshCw size={13} className={isReassigning ? 'animate-spin' : ''} />
                <span>
                  {isReassigning
                    ? 'Re-evaluating Batches...'
                    : addedPincodes.size > 0
                    ? `Re-assign Batch (${addedPincodes.size} PINs added)`
                    : 'Re-assign Batch'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onRefreshBatches) onRefreshBatches();
                }}
                disabled={isReassigning}
                className="px-5 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Modal: Add Serviceable Pincode(s) (Single or Multiple 1-by-1) */}
      <AddServiceablePincodeModal
        isOpen={addPincodeModalOpen}
        onClose={() => setAddPincodeModalOpen(false)}
        onSuccess={handlePincodesAddedSuccess}
        pincodes={pincodesToAdd}
        initialShipMode={shipModeToAdd}
        couriers={couriers}
        services={services}
        loadingServices={loadingServices}
      />
    </>
  );
}
