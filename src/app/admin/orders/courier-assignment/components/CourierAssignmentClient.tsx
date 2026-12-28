'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  Truck, RefreshCw, AlertCircle, Loader2, Download,
  Boxes, Package, ShieldCheck, CheckSquare, Search, X,
  Filter, ChevronDown, Check, FileSpreadsheet
} from 'lucide-react';
import { 
  courierAssignmentService, 
  CourierAssignmentBatchItem,
  CourierAssignmentExecutionResult,
  CourierPartnerOption,
  CourierServiceOption,
} from '@/services/courierAssignment.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { toast } from 'sonner';
import AssignmentResultModal from './AssignmentResultModal';
import CourierSortingLoader from './CourierSortingLoader';

export default function CourierAssignmentClient() {
  const [batches, setBatches] = useState<CourierAssignmentBatchItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Date Filters
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Search filter
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Clients & Multi-select Client States
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(true);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Selected Batch IDs
  const [selectedBatchIds, setSelectedBatchIds] = useState<number[]>([]);
  const [lastSubmittedBatchIds, setLastSubmittedBatchIds] = useState<number[]>([]);

  // Action & Modal States
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);

  // Assignment Result Modal States
  const [assignmentResults, setAssignmentResults] = useState<CourierAssignmentExecutionResult[]>([]);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [allCouriers, setAllCouriers] = useState<CourierPartnerOption[]>([]);
  const [allServices, setAllServices] = useState<CourierServiceOption[]>([]);
  const [loadingCouriersAndServices, setLoadingCouriersAndServices] = useState<boolean>(false);

  // Submission Progress States
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [statusMessageText, setStatusMessageText] = useState<string>('Ready for Courier Assignment...');

  // Reset Submission Progress State
  const resetSubmissionProgress = useCallback(() => {
    setProgressPercent(0);
    setStatusMessageText('Ready for Courier Assignment...');
  }, []);

  // 1. Fetch Clients on mount
  useEffect(() => {
    const fetchClients = async () => {
      setLoadingClients(true);
      try {
        const clientList = await singleOrderService.getClients();
        setClients(clientList || []);
      } catch (err) {
        console.warn('Failed to load clients list:', err);
      } finally {
        setLoadingClients(false);
      }
    };

    fetchClients();
  }, []);

  // Close client dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setIsClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clientOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; code?: string; name: string; displayName: string }[] = [];
    clients.forEach((c) => {
      const idStr = String(c.id);
      if (!seen.has(idStr)) {
        seen.add(idStr);
        list.push({
          id: idStr,
          code: c.clientCode,
          name: c.clientName || c.clientCode || `Client #${c.id}`,
          displayName: `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`,
        });
      }
    });
    return list;
  }, [clients]);

  const filteredClientOptions = useMemo(() => {
    if (!clientSearchQuery.trim()) return clientOptions;
    const q = clientSearchQuery.toLowerCase();
    return clientOptions.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.code && c.code.toLowerCase().includes(q))
    );
  }, [clientOptions, clientSearchQuery]);

  // Toggle single client selection
  const handleToggleClient = (clientId: string) => {
    setSelectedClientIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId]
    );
  };

  // Select all filtered clients
  const handleSelectAllClients = () => {
    const allFilteredIds = filteredClientOptions.map((c) => c.id);
    const newSelection = Array.from(new Set([...selectedClientIds, ...allFilteredIds]));
    setSelectedClientIds(newSelection);
  };

  // Clear all selected clients
  const handleClearAllClients = () => {
    setSelectedClientIds([]);
  };

  // Fetch Couriers and Services for Pincode additions
  const fetchCouriersAndServices = useCallback(async () => {
    setLoadingCouriersAndServices(true);
    try {
      const data = await courierAssignmentService.getAllCouriersAndServices();
      setAllCouriers(data.couriers || []);
      setAllServices(data.services || []);
    } catch (err) {
      console.warn('Failed to load couriers and services:', err);
    } finally {
      setLoadingCouriersAndServices(false);
    }
  }, []);

  // Fetch Couriers and Services on-demand when Result Modal opens (avoids 16 parallel requests on initial mount)
  useEffect(() => {
    if (showResultModal && allCouriers.length === 0 && !loadingCouriersAndServices) {
      fetchCouriersAndServices();
    }
  }, [showResultModal, allCouriers.length, loadingCouriersAndServices, fetchCouriersAndServices]);

  // ---------------------------------------------------------------------------
  // 2. FETCH COURIER ASSIGNMENT BATCHES (GET /order/execution/courier-assignment/batch?clientIds=...)
  // ---------------------------------------------------------------------------
  const fetchBatches = useCallback(async (clearSelection = true) => {
    setLoading(true);
    setError('');
    try {
      const data = await courierAssignmentService.getCourierAssignmentBatches({
        clientIds: selectedClientIds.length > 0 ? selectedClientIds : undefined,
      });
      console.log('📦 [CourierAssignmentClient] Loaded Batches:', data);
      const list = Array.isArray(data) ? [...data] : [];
      // Sort in ASC order by orderBatchId
      list.sort((a, b) => {
        const aId = Number(a.orderBatchId || 0);
        const bId = Number(b.orderBatchId || 0);
        if (aId !== bId) return aId - bId;
        return (a.orderDate || '').localeCompare(b.orderDate || '');
      });
      setBatches(list);
      if (clearSelection) {
        setSelectedBatchIds([]);
      }
    } catch (err: any) {
      console.error('Error fetching courier assignment batches:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to load courier assignment batches.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
    }
  }, [selectedClientIds]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  // ---------------------------------------------------------------------------
  // 3. FILTER & CHECKBOX SELECTION LOGIC
  // ---------------------------------------------------------------------------
  const filteredBatches = useMemo(() => {
    const list = batches.filter((b) => {
      if (fromDate && b.orderDate && b.orderDate < fromDate) return false;
      if (toDate && b.orderDate && b.orderDate > toDate) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const match =
          b.clientName?.toLowerCase().includes(q) ||
          b.orderBatchNo?.toLowerCase().includes(q) ||
          b.orderDate?.toLowerCase().includes(q) ||
          String(b.orderBatchId).includes(q);
        if (!match) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const aId = Number(a.orderBatchId || 0);
      const bId = Number(b.orderBatchId || 0);
      if (aId !== bId) return aId - bId;
      return (a.orderDate || '').localeCompare(b.orderDate || '');
    });
  }, [batches, fromDate, toDate, searchQuery]);

  const isAllSelected = useMemo(() => {
    if (filteredBatches.length === 0) return false;
    return filteredBatches.every((b) => selectedBatchIds.includes(b.orderBatchId));
  }, [filteredBatches, selectedBatchIds]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      const filteredIds = new Set(filteredBatches.map((b) => b.orderBatchId));
      setSelectedBatchIds((prev) => prev.filter((id) => !filteredIds.has(id)));
    } else {
      const combined = new Set([
        ...selectedBatchIds,
        ...filteredBatches.map((b) => b.orderBatchId),
      ]);
      setSelectedBatchIds(Array.from(combined));
    }
  };

  const handleToggleRow = (batchId: number) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]
    );
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSelectedClientIds([]);
    setFromDate('');
    setToDate('');
    setSearchQuery('');
    setClientSearchQuery('');
    setIsClientDropdownOpen(false);
  };

  // ---------------------------------------------------------------------------
  // 4. EXCEL DOWNLOAD VIA API (GET /order/dashboard/details/excel?metricType=pendingCourierAssign)
  // ---------------------------------------------------------------------------
  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    const toastId = toast.loading('Generating Excel file download...');

    try {
      await courierAssignmentService.downloadPendingCourierAssignExcel();
      toast.success('Excel report downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Excel Download Error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to download Excel report.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setDownloadingExcel(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. SUBMIT SELECTED BATCHES
  // ---------------------------------------------------------------------------
  const handleConfirmSubmit = async (overrideBatchIds?: number[]) => {
    const targetBatchIds = overrideBatchIds || selectedBatchIds;
    if (targetBatchIds.length === 0) return;

    setLastSubmittedBatchIds(targetBatchIds);
    setSubmitting(true);

    try {
      const payload = {
        batchIds: targetBatchIds,
      };

      console.log('📦 [Courier Assignment Component - Request]:', {
        endpoint: '/order/execution/courier-assignment/batch',
        selectedBatchCount: targetBatchIds.length,
        payload,
      });

      const response = await courierAssignmentService.submitCourierAssignmentBatch(payload);
      console.log('📦 [Courier Assignment Component - Response]:', response);

      const items: CourierAssignmentExecutionResult[] = Array.isArray(response?.data)
        ? response.data
        : Array.isArray(response)
        ? response
        : [];

      setShowConfirmModal(false);
      setSubmitting(false);

      if (items.length > 0) {
        const passedCount = items.filter(
          (item) => item.success === true || item.reason?.status === 'SUCCESS'
        ).length;
        const failedCount = items.filter(
          (item) => item.success === false || item.reason?.status === 'FAILED'
        ).length;

        setAssignmentResults(items);
        setShowResultModal(true);
        fetchBatches(false); // preserve selected batch IDs in state

        if (failedCount === 0) {
          toast.success(
            response?.message || `All ${passedCount} orders assigned couriers successfully!`
          );
        } else {
          toast.warning(
            `${failedCount} of ${items.length} orders failed assignment. Review and add missing pincodes.`
          );
        }
        return;
      }

      // Fallback if no item array returned but success
      const msg = response?.message || `Courier assigned successfully for ${targetBatchIds.length} batch(es).`;
      toast.success(msg);
      fetchBatches(true);

    } catch (err: any) {
      console.error('Courier Assignment Submission Error:', err);
      setSubmitting(false);

      // Check if error response contains execution items
      const errItems: CourierAssignmentExecutionResult[] = Array.isArray(err.response?.data?.data)
        ? err.response.data.data
        : [];

      if (errItems.length > 0) {
        setShowConfirmModal(false);
        setAssignmentResults(errItems);
        setShowResultModal(true);
        fetchBatches(false);
        toast.error('Assignment completed with errors. Please check the orders below.');
        return;
      }

      // Safe error extraction to prevent [object Object]
      const reasonObj = err.response?.data?.data?.[0]?.reason;
      let errMsg = '';
      if (typeof reasonObj === 'string') {
        errMsg = reasonObj;
      } else if (reasonObj && typeof reasonObj === 'object') {
        errMsg = reasonObj.failureMessage || reasonObj.status || '';
      }
      if (!errMsg) {
        if (err.code === 'ECONNABORTED' || err.message?.toLowerCase().includes('timeout')) {
          errMsg = 'Courier assignment is taking longer than expected. The server is still processing the batches in the background. Please refresh after a moment to check updated status.';
        } else {
          errMsg =
            err.response?.data?.message ||
            err.message ||
            'Failed to assign courier for selected batches.';
        }
      }

      toast.error(errMsg);
    }
  };

  // Stats summary calculations
  const stats = useMemo(() => {
    const seenBatchIds = new Set<number>();
    let totalOrders = 0;
    let pendingCourier = 0;

    filteredBatches.forEach((b) => {
      pendingCourier += b.pendingCourierAssigned || 0;
      if (!seenBatchIds.has(b.orderBatchId)) {
        seenBatchIds.add(b.orderBatchId);
        totalOrders += b.totalOrderCount || 0;
      }
    });

    const selectedBatches = filteredBatches.filter((b) => selectedBatchIds.includes(b.orderBatchId));
    let selectedPendingCount = 0;
    selectedBatches.forEach((b) => {
      selectedPendingCount += b.pendingCourierAssigned || 0;
    });

    return {
      totalBatches: filteredBatches.length,
      selectedCount: selectedBatchIds.length,
      totalOrders,
      pendingCourier,
      selectedPendingCount,
    };
  }, [filteredBatches, selectedBatchIds]);

  // Breakdown for modal confirmation
  const { selectedBatchesTotalOrders, selectedClientsCount } = useMemo(() => {
    const selected = batches.filter((b) => selectedBatchIds.includes(b.orderBatchId));
    const seenSelectedBatchIds = new Set<number>();
    let total = 0;
    selected.forEach((b) => {
      if (!seenSelectedBatchIds.has(b.orderBatchId)) {
        seenSelectedBatchIds.add(b.orderBatchId);
        total += b.totalOrderCount || 0;
      }
    });
    const clientsCount = new Set(selected.map((b) => b.clientName).filter(Boolean)).size;
    return {
      selectedBatchesTotalOrders: total,
      selectedClientsCount: clientsCount,
    };
  }, [batches, selectedBatchIds]);

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-4">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS - TEMPLATE FORMAT) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        
        {/* Top Header: Inline Summary Statistics Bar matching current-status template */}
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Courier Assignment
              </h3>
            </div>

            {/* Stat 1: Batches */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Batches:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {filteredBatches.length}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 2: Total Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalOrders.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 3: Pending Courier Assign */}
            <div className="flex items-center gap-1.5 shrink-0">
              <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Pending Assignment:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.pendingCourier.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {(selectedClientIds.length > 0 || searchQuery || fromDate || toDate) && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
          
          {/* 1. Client Name Multi-Select Dropdown */}
          <div className="relative space-y-1.5 sm:col-span-2 lg:col-span-2" ref={clientDropdownRef}>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Client Name (Multi-Select)</span>
              {selectedClientIds.length > 0 && (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 font-mono">
                  {selectedClientIds.length} selected
                </span>
              )}
            </label>

            <button
              type="button"
              disabled={loadingClients}
              onClick={() => {
                setIsClientDropdownOpen((prev) => !prev);
                setTimeout(() => clientSearchInputRef.current?.focus(), 50);
              }}
              className="w-full h-10 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            >
              <div className="truncate mr-2">
                {selectedClientIds.length === 0 ? (
                  <span className="text-slate-600 dark:text-slate-300 font-medium">All Clients</span>
                ) : selectedClientIds.length === 1 ? (
                  <span className="text-slate-900 dark:text-white font-semibold">
                    {clientOptions.find((c) => c.id === selectedClientIds[0])?.name || '1 Client Selected'}
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                      {selectedClientIds.length}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">Clients Selected</span>
                  </div>
                )}
              </div>
              <ChevronDown
                size={14}
                className={`text-slate-400 shrink-0 transition-transform duration-150 ${
                  isClientDropdownOpen ? 'rotate-180 text-amber-600' : ''
                }`}
              />
            </button>

            {/* Dropdown Popup */}
            {isClientDropdownOpen && (
              <div className="absolute left-0 top-full mt-1 w-full min-w-[300px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                {/* Search Input */}
                <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
                  <div className="relative flex items-center">
                    <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                    <input
                      ref={clientSearchInputRef}
                      type="text"
                      value={clientSearchQuery}
                      onChange={(e) => setClientSearchQuery(e.target.value)}
                      placeholder="Search client name or code..."
                      className="w-full h-8 pl-8 pr-7 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    {clientSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setClientSearchQuery('')}
                        className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Quick Select Actions */}
                  <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllClients}
                        className="font-bold text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <button
                        type="button"
                        onClick={handleClearAllClients}
                        className="font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                    <span className="text-slate-400 text-[10px]">
                      {selectedClientIds.length} of {clients.length} selected
                    </span>
                  </div>
                </div>

                {/* Options List with Checkboxes */}
                <div className="max-h-60 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                  {filteredClientOptions.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      No matching clients found
                    </div>
                  ) : (
                    filteredClientOptions.map((opt, optIdx) => {
                      const isChecked = selectedClientIds.includes(opt.id);
                      return (
                        <div
                          key={`client-opt-${opt.id}-${optIdx}`}
                          onClick={() => handleToggleClient(opt.id)}
                          className={`w-full px-2.5 py-1.5 text-xs rounded-xl flex items-center justify-between cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 font-semibold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}} // handled by row click
                              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer h-3.5 w-3.5"
                            />
                            <span className="truncate">{opt.name}</span>
                          </div>
                          {opt.code && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                              {opt.code}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Dropdown Footer */}
                <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsClientDropdownOpen(false)}
                    className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2. Order Date From */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              Order Date From
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all"
            />
          </div>

          {/* 3. Order Date To */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              Order Date To
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all"
            />
          </div>

          {/* 4. Quick Actions: Refresh + Download Excel */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-transparent select-none hidden lg:block">
              Actions
            </label>
            <div className="flex items-center gap-1.5 h-10">
              <button
                type="button"
                onClick={() => fetchBatches()}
                disabled={loading}
                className="flex items-center justify-center h-10 w-10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-all shadow-2xs shrink-0 cursor-pointer disabled:opacity-50"
                title="Reload Pending Batches"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin text-amber-500' : ''} />
              </button>

              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel || loading || batches.length === 0}
                className="flex-1 flex items-center justify-center gap-1.5 h-10 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap cursor-pointer"
                title="Download Excel Report"
              >
                {downloadingExcel ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />}
                <span>Export Excel</span>
              </button>
            </div>
          </div>

        </div>

        {/* Search Bar & Bottom Row Actions */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search Client Name, Order Batch No, Date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-medium transition-all"
            />
          </div>

          {/* Primary Assign Courier Action Button */}
          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            disabled={selectedBatchIds.length === 0 || submitting || loading}
            title={
              selectedBatchIds.length === 0
                ? 'Select at least 1 batch checkbox in table to assign courier'
                : `Assign courier for ${selectedBatchIds.length} selected batch(es)`
            }
            className={`h-9 px-5 flex items-center justify-center gap-2 text-xs font-bold rounded-xl transition-all shadow-xs ${
              selectedBatchIds.length > 0 && !submitting
                ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm active:scale-95 cursor-pointer'
                : 'bg-amber-400/40 text-slate-400 dark:bg-slate-800/60 dark:text-slate-500 opacity-70 cursor-not-allowed'
            }`}
          >
            {submitting ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 text-white animate-spin" />
                <span className="animate-pulse">Assigning Courier...</span>
              </div>
            ) : (
              <>
                <Truck className={`h-4 w-4 shrink-0 ${selectedBatchIds.length > 0 ? 'animate-pulse' : ''}`} />
                <span>
                  {selectedBatchIds.length > 0
                    ? `Assign Courier (${selectedBatchIds.length})`
                    : 'Assign Courier'}
                </span>
              </>
            )}
          </button>
        </div>

      </div>

      {/* Selected Items Floating Context Bar */}
      {selectedBatchIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100 animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white">
              {selectedBatchIds.length}
            </span>
            <span className="font-semibold">
              {selectedBatchIds.length} batch(es) selected ({stats.selectedPendingCount.toLocaleString('en-IN')} pending orders to assign)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedBatchIds([])}
              className="px-3 py-1 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
            >
              Deselect All
            </button>
            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              disabled={submitting}
              className="h-8 px-4 flex items-center gap-1.5 font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <Truck size={14} />
              <span>Assign Courier ({selectedBatchIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MAIN COURIER ASSIGNMENT DATA TABLE SECTION */}
      {/* =================================================================== */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs overflow-hidden flex flex-col">
        
        {loading ? (
          <div className="py-24 text-center text-slate-400 space-y-3 flex-1 flex flex-col justify-center">
            <RefreshCw className="animate-spin text-amber-500 mx-auto" size={32} />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Fetching courier assignment batches...
            </p>
          </div>
        ) : error ? (
          <div className="py-20 text-center text-red-500 space-y-3 px-4 flex-1 flex flex-col justify-center">
            <AlertCircle size={36} className="mx-auto text-red-500" />
            <p className="text-xs font-bold text-red-700 dark:text-red-400">{error}</p>
            <button
              onClick={() => fetchBatches()}
              className="px-4 py-2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold border border-red-200 dark:border-red-900 hover:bg-red-100 cursor-pointer self-center"
            >
              Retry Request
            </button>
          </div>
        ) : filteredBatches.length === 0 ? (
          batches.length === 0 ? (
            <div className="py-24 text-center text-slate-400 space-y-2 flex-1 flex flex-col justify-center">
              <Truck size={40} className="mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                No pending courier assignment batches found.
              </p>
              <p className="text-[11px] text-slate-400">
                All execution batches have been assigned couriers.
              </p>
            </div>
          ) : (
            <div className="py-20 text-center text-slate-400 space-y-3 flex-1 flex flex-col justify-center">
              <Search size={36} className="mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                No batches match &quot;{searchQuery}&quot;
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          )
        ) : (
          <div className="overflow-x-auto flex-1 scrollbar-thin">
            <table className="w-full text-left border-collapse text-xs min-w-[900px]">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-700 font-bold dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-12 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleToggleSelectAll}
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
                    />
                  </th>
                  <th className="py-3.5 px-4 w-16 text-center">S.No</th>
                  <th className="py-3.5 px-4">Client Name</th>
                  <th className="py-3.5 px-4">Order Date</th>
                  <th className="py-3.5 px-4">Order Batch No / ID</th>
                  <th className="py-3.5 px-4 text-center">Total Order Count</th>
                  <th className="py-3.5 px-4 text-center">Pending Courier Assigned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium bg-white dark:bg-slate-900">
                {filteredBatches.map((batch, index) => {
                  const isSelected = selectedBatchIds.includes(batch.orderBatchId);
                  return (
                    <tr
                      key={`batch-row-${batch.orderBatchId}-${batch.orderDate || ''}-${index}`}
                      onClick={() => handleToggleRow(batch.orderBatchId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-amber-50/70 dark:bg-amber-950/30'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      } text-slate-800 dark:text-slate-200`}
                    >
                      <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(batch.orderBatchId)}
                          className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
                        />
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-500 dark:text-slate-400">
                        {index + 1}
                      </td>

                      <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100">
                        {batch.clientName}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {batch.orderDate}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        <div>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold border border-slate-200/80 dark:border-slate-700 inline-block">
                            {batch.orderBatchNo}
                          </span>
                          {batch.orderBatchId && (
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-normal mt-0.5">
                              ID: {batch.orderBatchId}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono">
                        <span className="px-2.5 py-0.5 rounded-full font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {(batch.totalOrderCount || 0).toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono">
                        <span className="px-2.5 py-0.5 rounded-full font-bold text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/50">
                          {(batch.pendingCourierAssigned || 0).toLocaleString('en-IN')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* FOOTER BAR */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs bg-slate-50/50 dark:bg-slate-950/20 text-slate-500 dark:text-slate-400 font-medium shrink-0">
          <div>
            Showing <span className="font-bold text-slate-800 dark:text-slate-100">{filteredBatches.length}</span> of{' '}
            <span className="font-bold text-slate-800 dark:text-slate-100">{batches.length}</span> batch(es)
          </div>
          <div>
            Selected: <span className="font-bold text-amber-600 dark:text-amber-400">{selectedBatchIds.length}</span> batch(es)
          </div>
        </div>

      </div>

      {/* =================================================================== */}
      {/* 3. CONFIRMATION MODAL (Standard Metric Grid & Breakdown Model) */}
      {/* =================================================================== */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 transition-all ${submitting ? 'max-w-2xl' : 'max-w-lg'}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 border border-amber-200 dark:border-amber-800">
                  <Truck size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {submitting ? 'Assigning Courier Partners...' : 'Confirm Courier Assignment'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {submitting ? 'Evaluating serviceability and rate cards...' : 'Evaluate serviceability, weights, and assign courier partners'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setShowConfirmModal(false)}
                disabled={submitting}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!submitting ? (
              <>
                {/* Alert Notice */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
                  <div className="flex gap-3">
                    <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                      <p className="font-bold">Automated Courier Partner Assignment</p>
                      <p className="leading-relaxed">
                        The system will evaluate pincode serviceability, volumetric weights, rate cards, and daily dispatch caps to assign the optimal courier partner for each order.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Metric Overview Grid (The standard 4-tile count model in LakeeShop modals) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40 text-center">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                      <Boxes className="h-3 w-3 text-amber-500" />
                      <span>Batches</span>
                    </div>
                    <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5 font-mono">
                      {selectedBatchIds.length}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40 text-center">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-500" />
                      <span>Pending</span>
                    </div>
                    <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
                      {stats.selectedPendingCount.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40 text-center">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                      <Package className="h-3 w-3 text-indigo-500" />
                      <span>Total Orders</span>
                    </div>
                    <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5 font-mono">
                      {selectedBatchesTotalOrders.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40 text-center">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                      <CheckSquare className="h-3 w-3 text-blue-500" />
                      <span>Clients</span>
                    </div>
                    <div className="text-lg font-black text-blue-600 dark:text-blue-400 mt-0.5 font-mono">
                      {selectedClientsCount}
                    </div>
                  </div>
                </div>

                {/* Selected Batches Breakdown List */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Selected Batches Breakdown:
                  </span>
                  <div className="bg-slate-50/80 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 max-h-40 overflow-y-auto text-xs space-y-1.5 scrollbar-thin">
                    {batches
                      .filter((b) => selectedBatchIds.includes(b.orderBatchId))
                      .map((b, idx) => (
                        <div key={`selected-batch-${b.orderBatchId}-${b.clientName || ''}-${idx}`} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                          <div>
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{b.orderBatchNo}</span>
                            <span className="ml-2 text-slate-500 text-[11px]">({b.clientName})</span>
                          </div>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono text-[11px]">
                            {(b.pendingCourierAssigned || 0).toLocaleString('en-IN')} orders pending
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowConfirmModal(false)}
                    disabled={submitting}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmSubmit()}
                    disabled={submitting || selectedBatchIds.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 active:bg-amber-700 disabled:opacity-50 text-white rounded-xl shadow-md transition-all cursor-pointer"
                  >
                    <Truck size={16} />
                    <span>Confirm & Assign Courier</span>
                  </button>
                </div>
              </>
            ) : (
              /* Submitting Progress State: Automated Courier Sorting Warehouse Animation commented out for speed */
              /*
              <CourierSortingLoader
                progressPercent={progressPercent}
                totalOrders={stats.selectedPendingCount || selectedBatchesTotalOrders}
                batchCount={selectedBatchIds.length}
                statusMessage={statusMessageText}
              />
              */
              <div className="py-12 px-6 flex flex-col items-center justify-center text-center space-y-4">
                <div className="relative">
                  <div className="w-12 h-12 rounded-full border-4 border-amber-200 dark:border-amber-900/50 border-t-amber-500 animate-spin" />
                  <Truck className="w-5 h-5 text-amber-500 absolute inset-0 m-auto" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Assigning Courier Partners...
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                    Evaluating pincode serviceability, volumetric weights, and rate cards for{' '}
                    <strong className="text-slate-700 dark:text-slate-300 font-mono">
                      {(stats.selectedPendingCount || selectedBatchesTotalOrders).toLocaleString('en-IN')}
                    </strong>{' '}
                    orders.
                  </p>
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. ASSIGNMENT RESPONSE & EVALUATION RESULTS MODAL */}
      {/* =================================================================== */}
      <AssignmentResultModal
        isOpen={showResultModal}
        onClose={() => setShowResultModal(false)}
        results={assignmentResults}
        batchIds={lastSubmittedBatchIds.length > 0 ? lastSubmittedBatchIds : selectedBatchIds}
        onRefreshBatches={() => fetchBatches(false)}
        couriers={allCouriers}
        services={allServices}
        loadingServices={loadingCouriersAndServices}
      />
    </div>
  );
}
