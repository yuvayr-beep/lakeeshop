'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Boxes,
  Search,
  RotateCcw,
  Truck,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Filter,
  PackageCheck,
  ChevronRight,
  X,
  AlertTriangle,
  Sparkles,
  Flame,
  Zap,
  Trophy,
  Star,
  Target,
  XCircle,
  RefreshCw,
  ChevronDown,
  Check,
  FileSpreadsheet,
} from 'lucide-react';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { batchOrderService } from '@/services/batchOrder.service';
import {
  stockAssignmentService,
  EligibleBusinessUnitItem,
  StockAssignBatchResponse,
  StockAssignBatchDetailData,
  FailedStockAssignItem,
} from '@/services/stockAssignment.service';

export default function StockAssignmentClient() {
  const todayStr = new Date().toISOString().split('T')[0];

  // Filter States
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [selectedBuId, setSelectedBuId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Multi-Select Searchable Client Dropdown States
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Data States
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(true);

  const [tableData, setTableData] = useState<EligibleBusinessUnitItem[]>([]);
  const [loadingTable, setLoadingTable] = useState<boolean>(false);
  const [selectedBatchNumbers, setSelectedBatchNumbers] = useState<string[]>([]);
  
  // Modals & Action States
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [assigningStock, setAssigningStock] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [batchStatusDetail, setBatchStatusDetail] = useState<StockAssignBatchDetailData | null>(null);

  // Angry Birds Progress Loader States
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [birdShotCount, setBirdShotCount] = useState<number>(0);
  const [birdState, setBirdState] = useState<'idle' | 'flying' | 'hit'>('idle');
  const [statusMessageText, setStatusMessageText] = useState<string>('Initializing Stock Assignment...');

  const [alertMessage, setAlertMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // 1. Fetch Clients list on mount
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

  // Close dropdown on outside click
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
    return clients.map((c) => ({
      id: c.id.toString(),
      code: c.clientCode,
      name: c.clientName || c.clientCode || `Client #${c.id}`,
      displayName: `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`,
    }));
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

  // Update available Business Units dropdown based on selected Client(s)
  const availableBusinessUnits = useMemo(() => {
    if (selectedClientIds.length === 0) {
      // Collect all BUs across all clients
      const allBUs: Array<{ id: number; unitName?: string; unitCode?: string }> = [];
      const seen = new Set<number>();
      clients.forEach((c) => {
        (c.businessUnits || []).forEach((bu) => {
          if (!seen.has(bu.id)) {
            seen.add(bu.id);
            allBUs.push(bu);
          }
        });
      });
      return allBUs;
    }

    const filteredBUs: Array<{ id: number; unitName?: string; unitCode?: string }> = [];
    const seen = new Set<number>();
    clients
      .filter((c) => selectedClientIds.includes(String(c.id)))
      .forEach((c) => {
        (c.businessUnits || []).forEach((bu) => {
          if (!seen.has(bu.id)) {
            seen.add(bu.id);
            filteredBUs.push(bu);
          }
        });
      });
    return filteredBUs;
  }, [clients, selectedClientIds]);

  // Reset BU filter if current BU is no longer in available list
  useEffect(() => {
    if (selectedBuId !== 'ALL') {
      const exists = availableBusinessUnits.some((bu) => String(bu.id) === String(selectedBuId));
      if (!exists) {
        setSelectedBuId('ALL');
      }
    }
  }, [availableBusinessUnits, selectedBuId]);

  // 2. Fetch Eligible Business Units for Stock Assignment
  const fetchStockAssignmentData = useCallback(async () => {
    setLoadingTable(true);
    setAlertMessage(null);
    try {
      const records = await stockAssignmentService.getEligibleBusinessUnits({
        clientIds: selectedClientIds.length > 0 ? selectedClientIds : undefined,
        businessUnitId: selectedBuId !== 'ALL' ? selectedBuId : undefined,
      });

      const list = Array.isArray(records) ? [...records] : [];
      // Sort list in ASC order by batchId / orderBatchNumber
      list.sort((a, b) => {
        const aId = (a as any).batchId ?? (a as any).id ?? (a as any).orderBatchId;
        const bId = (b as any).batchId ?? (b as any).id ?? (b as any).orderBatchId;
        if (aId !== undefined && bId !== undefined && !isNaN(Number(aId)) && !isNaN(Number(bId))) {
          if (Number(aId) !== Number(bId)) {
            return Number(aId) - Number(bId);
          }
        }
        const batchNoA = String(a.orderBatchNumber || '');
        const batchNoB = String(b.orderBatchNumber || '');
        const cmp = batchNoA.localeCompare(batchNoB, undefined, { numeric: true, sensitivity: 'base' });
        if (cmp !== 0) return cmp;

        const dateA = a.orderDate || a.date || a.batchDate || '';
        const dateB = b.orderDate || b.date || b.batchDate || '';
        return dateA.localeCompare(dateB);
      });

      setTableData(list);
      setSelectedBatchNumbers([]); // Reset selection on new search
    } catch (err: any) {
      console.error('Error fetching stock assignment data:', err);
      setTableData([]);
      setAlertMessage({
        type: 'error',
        text: 'Failed to load stock assignment data. Please verify filters and try again.',
      });
    } finally {
      setLoadingTable(false);
    }
  }, [selectedClientIds, selectedBuId]);

  useEffect(() => {
    fetchStockAssignmentData();
  }, [fetchStockAssignmentData]);

  // Filter table data by client, date, BU and search query (sorted ASC by batch)
  const filteredData = useMemo(() => {
    const list = tableData.filter((item) => {
      // Date filtering (if set)
      const itemDate = item.orderDate || item.date || item.batchDate;
      if (fromDate && itemDate && itemDate < fromDate) return false;
      if (toDate && itemDate && itemDate > toDate) return false;

      // BU filtering (if set and not ALL)
      if (selectedBuId !== 'ALL' && String(item.businessUnitId) !== String(selectedBuId)) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const match =
          (item.clientName || '').toLowerCase().includes(query) ||
          (item.businessUnitName || '').toLowerCase().includes(query) ||
          (item.orderDate || item.date || '').toLowerCase().includes(query) ||
          (item.orderBatchNumber || '').toLowerCase().includes(query);
        if (!match) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const aId = (a as any).batchId ?? (a as any).id ?? (a as any).orderBatchId;
      const bId = (b as any).batchId ?? (b as any).id ?? (b as any).orderBatchId;
      if (aId !== undefined && bId !== undefined && !isNaN(Number(aId)) && !isNaN(Number(bId))) {
        if (Number(aId) !== Number(bId)) {
          return Number(aId) - Number(bId);
        }
      }
      const batchNoA = String(a.orderBatchNumber || '');
      const batchNoB = String(b.orderBatchNumber || '');
      const cmp = batchNoA.localeCompare(batchNoB, undefined, { numeric: true, sensitivity: 'base' });
      if (cmp !== 0) return cmp;

      const dateA = a.orderDate || a.date || a.batchDate || '';
      const dateB = b.orderDate || b.date || b.batchDate || '';
      return dateA.localeCompare(dateB);
    });
  }, [tableData, fromDate, toDate, selectedBuId, searchQuery]);

  // Checkbox Selection Logic
  const isAllSelected = useMemo(() => {
    if (filteredData.length === 0) return false;
    return filteredData.every((item) =>
      selectedBatchNumbers.includes(item.orderBatchNumber)
    );
  }, [filteredData, selectedBatchNumbers]);

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedBatchNumbers([]);
    } else {
      const allBatchNos = filteredData.map((item) => item.orderBatchNumber);
      setSelectedBatchNumbers(allBatchNos);
    }
  };

  const toggleSelectRow = (batchNo: string) => {
    setSelectedBatchNumbers((prev) =>
      prev.includes(batchNo)
        ? prev.filter((no) => no !== batchNo)
        : [...prev, batchNo]
    );
  };

  // Selected Items Details
  const selectedItemsData = useMemo(() => {
    return filteredData.filter((d) => selectedBatchNumbers.includes(d.orderBatchNumber));
  }, [filteredData, selectedBatchNumbers]);

  // Summary Metrics
  const totalOrdersSum = useMemo(() => {
    return filteredData.reduce((acc, curr) => acc + (curr.totalOrdersInBatch || 0), 0);
  }, [filteredData]);

  const totalProductsSum = useMemo(() => {
    return filteredData.reduce((acc, curr) => acc + (curr.totalProductCount || 0), 0);
  }, [filteredData]);

  const pendingAssignmentSum = useMemo(() => {
    return filteredData.reduce(
      (acc, curr) => acc + (curr.eligibleForStockAssignmentCount || 0),
      0
    );
  }, [filteredData]);

  const eligibleProductsSum = useMemo(() => {
    return filteredData.reduce(
      (acc, curr) => acc + (curr.eligibleForStockAssignmentProductCount || 0),
      0
    );
  }, [filteredData]);

  const selectedPendingAssignmentSum = useMemo(() => {
    return selectedItemsData.reduce(
      (acc, curr) => acc + (curr.eligibleForStockAssignmentCount || 0),
      0
    );
  }, [selectedItemsData]);

  // Reset Filters
  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
    setSelectedClientIds([]);
    setSelectedBuId('ALL');
    setSearchQuery('');
    setClientSearchQuery('');
    setIsClientDropdownOpen(false);
  };

  // Format Date Helper
  const formatDateDisplay = (dateVal?: string | null) => {
    if (!dateVal) return '-';
    try {
      if (dateVal.includes('T')) return dateVal.split('T')[0];
      return dateVal;
    } catch {
      return dateVal;
    }
  };

  // Download Table to Excel via API (POST /order/dashboard/details/excel?metricType=totalPendingStockAssign)
  const handleDownloadExcel = async () => {
    try {
      setDownloadingExcel(true);
      await stockAssignmentService.downloadPendingStockAssignExcel();
    } catch (err: any) {
      console.error('Failed to download Excel file via API:', err);
      alert(err?.message || 'Failed to download batch report Excel file. Please try again.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Reset Angry Birds Mini-Game Loader State
  const resetLoaderGameState = useCallback(() => {
    setProgressPercent(0);
    setBirdShotCount(0);
    setBirdState('idle');
    setStatusMessageText('Ready to Assign Stocks...');
    setBatchStatusDetail(null);
  }, []);

  const handleOpenConfirmModal = () => {
    resetLoaderGameState();
    setShowConfirmModal(true);
  };

  const handleCloseConfirmModal = () => {
    if (!assigningStock) {
      setShowConfirmModal(false);
      resetLoaderGameState();
    }
  };

  const handleCloseSuccessModal = () => {
    setShowSuccessModal(false);
    resetLoaderGameState();
  };

  // Launch Angry Bird Flight Step
  const launchBirdStep = () => {
    setBirdState('flying');
    setTimeout(() => {
      setBirdState('hit');
      setBirdShotCount((prev) => prev + 1);
      setTimeout(() => {
        setBirdState('idle');
      }, 500);
    }, 700);
  };

  // Execute Stock Assignment: Calls POST /batch ➔ Polls GET /batch/{batchNo} until status is COMPLETED or FAILED
  const executeStockAssignment = async () => {
    if (selectedBatchNumbers.length === 0) return;

    setAssigningStock(true);
    setAlertMessage(null);
    setProgressPercent(15);
    setBirdShotCount(0);
    setStatusMessageText('Posting Stock Assignment Request...');
    launchBirdStep();

    try {
      // Step 1: POST to start batch stock assignment
      const postRes = await stockAssignmentService.assignStockBatch(selectedBatchNumbers);
      const initialData = postRes?.data;
      const stockAssignBatchNo = initialData?.stockAssignBatchNo || initialData?.id;

      if (!stockAssignBatchNo) {
        throw new Error(postRes?.message || 'Failed to retrieve Stock Assign Batch No from server.');
      }

      setStatusMessageText(`Batch ${stockAssignBatchNo} started. Polling status...`);
      setProgressPercent(35);

      // Step 2: Poll GET /order/stock-assignment/batch/{stockAssignBatchNo} until status is COMPLETED
      let isCompleted = false;
      let attempts = 0;
      const maxAttempts = 30; // 30 ticks = up to 60 seconds

      const pollStatus = async () => {
        attempts++;
        try {
          launchBirdStep();
          const statusRes = await stockAssignmentService.getStockAssignBatchStatus(stockAssignBatchNo);
          const detailData = statusRes?.data || (statusRes as any);
          const statusStr = (detailData?.status || '').toUpperCase();

          const total = detailData?.totalEligible ?? selectedPendingAssignmentSum ?? 1;
          const pending = detailData?.pendingCount ?? 0;
          const processing = detailData?.processingCount ?? 0;

          if (total > 0 && pending >= 0) {
            const calculatedPercent = Math.min(
              95,
              Math.max(35, Math.round(((total - pending - processing) / total) * 100))
            );
            setProgressPercent(calculatedPercent);
          } else {
            setProgressPercent((prev) => Math.min(90, prev + 15));
          }

          setStatusMessageText(`Status: ${statusStr} | Processing records... (${attempts})`);

          // Check for terminal statuses
          if (statusStr === 'COMPLETED' || statusStr === 'SUCCESS' || statusStr === 'FAILED' || (pending === 0 && processing === 0 && attempts > 1)) {
            isCompleted = true;
            setProgressPercent(100);
            setBatchStatusDetail(detailData);

            setTimeout(() => {
              setShowConfirmModal(false);
              setShowSuccessModal(true);
              setAssigningStock(false);

              setAlertMessage({
                type: 'success',
                text: `Batch ${stockAssignBatchNo} completed with status ${statusStr}.`,
              });
            }, 800);

            await fetchStockAssignmentData();
          }
        } catch (pollErr) {
          console.warn(`Poll attempt #${attempts} failed:`, pollErr);
        }
      };

      // Run immediate status check then poll every 1.8 seconds
      await pollStatus();
      if (!isCompleted) {
        const intervalId = setInterval(async () => {
          if (isCompleted || attempts >= maxAttempts) {
            clearInterval(intervalId);
            if (!isCompleted) {
              setAssigningStock(false);
              setAlertMessage({
                type: 'error',
                text: 'Stock assignment status polling timed out. Please check batch history.',
              });
            }
            return;
          }
          await pollStatus();
        }, 1800);
      }
    } catch (err: any) {
      console.error('Assign Stock execution error:', err);
      setAssigningStock(false);
      setProgressPercent(0);
      const msg = err.response?.data?.message || err.message || 'Stock assignment process failed.';
      setAlertMessage({
        type: 'error',
        text: `Error: ${msg}`,
      });
      setShowConfirmModal(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-4">
      {/* Alert Banner */}
      {alertMessage && (
        <div
          className={`flex items-center justify-between rounded-2xl p-4 text-xs font-semibold shadow-xs shrink-0 ${
            alertMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {alertMessage.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
            )}
            <span>{alertMessage.text}</span>
          </div>
          <button
            onClick={() => setAlertMessage(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-4 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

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
                Stock Assignment
              </h3>
            </div>

            {/* Stat 1: Batches */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Batches:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {filteredData.length}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 2: Total Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <PackageCheck size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalOrdersSum.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 3: Total Products */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Products:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalProductsSum.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 4: Pending Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Zap size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Pending Orders:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {pendingAssignmentSum.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stat 5: Eligible Products */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Eligible Products:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {eligibleProductsSum.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Clear Filters Button (Inlined as last item) */}
            {(selectedClientIds.length > 0 || selectedBuId !== 'ALL' || fromDate || toDate || searchQuery) && (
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
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          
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
                    filteredClientOptions.map((opt) => {
                      const isChecked = selectedClientIds.includes(opt.id);
                      return (
                        <div
                          key={opt.id}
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

          {/* 2. Business Unit Dropdown */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block whitespace-nowrap">
              Business Unit
            </label>
            <select
              value={selectedBuId}
              onChange={(e) => setSelectedBuId(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold transition-all cursor-pointer"
            >
              <option value="ALL">All Business Units</option>
              {availableBusinessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.unitName || bu.unitCode || `BU #${bu.id}`}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Order Date From */}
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

          {/* 4. Order Date To */}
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

          {/* 5. Quick Actions: Refresh + Download Excel */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-transparent select-none hidden lg:block">
              Actions
            </label>
            <div className="flex items-center gap-1.5 h-10">
              <button
                type="button"
                onClick={fetchStockAssignmentData}
                disabled={loadingTable}
                className="flex items-center justify-center h-10 w-10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-all shadow-2xs shrink-0 cursor-pointer disabled:opacity-50"
                title="Reload Pending Stock Assignment List"
              >
                <RefreshCw size={16} className={loadingTable ? 'animate-spin text-blue-600' : ''} />
              </button>

              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel || loadingTable}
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
              placeholder="Search Client, Business Unit or Batch Number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-medium transition-all"
            />
          </div>

          {/* Primary Assign Stock Action Button */}
          <button
            type="button"
            onClick={handleOpenConfirmModal}
            disabled={selectedBatchNumbers.length === 0 || assigningStock || loadingTable}
            title={
              selectedBatchNumbers.length === 0
                ? 'Select at least 1 batch checkbox in table to assign stock'
                : `Assign stock for ${selectedBatchNumbers.length} selected batch(es)`
            }
            className={`h-9 px-5 flex items-center justify-center gap-2 text-xs font-bold rounded-xl transition-all shadow-xs ${
              selectedBatchNumbers.length > 0 && !assigningStock
                ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm active:scale-95 cursor-pointer'
                : 'bg-amber-400/40 text-slate-400 dark:bg-slate-800/60 dark:text-slate-500 opacity-70 cursor-not-allowed'
            }`}
          >
            {assigningStock ? (
              <div className="flex items-center gap-2">
                <Boxes className="h-4 w-4 text-white animate-bounce" />
                <span className="animate-pulse">Assigning Stock...</span>
              </div>
            ) : (
              <>
                <Boxes className={`h-4 w-4 shrink-0 ${selectedBatchNumbers.length > 0 ? 'animate-pulse' : ''}`} />
                <span>
                  {selectedBatchNumbers.length > 0
                    ? `Assign Stock (${selectedBatchNumbers.length})`
                    : 'Assign Stock'}
                </span>
              </>
            )}
          </button>
        </div>

      </div>

      {/* Selected Items Floating Context Bar */}
      {selectedBatchNumbers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100 animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white">
              {selectedBatchNumbers.length}
            </span>
            <span className="font-semibold">
              {selectedBatchNumbers.length} batch(es) selected ({selectedPendingAssignmentSum.toLocaleString('en-IN')} pending orders to assign)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedBatchNumbers([])}
              className="px-3 py-1 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
            >
              Deselect All
            </button>
            <button
              type="button"
              onClick={handleOpenConfirmModal}
              disabled={assigningStock}
              className="h-8 px-4 flex items-center gap-1.5 font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <Boxes size={14} />
              <span>Assign Stock ({selectedBatchNumbers.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MAIN STOCK ASSIGNMENT DATA TABLE SECTION */}
      {/* =================================================================== */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs overflow-hidden flex flex-col">
        
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-xs border-collapse min-w-[1100px]">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-700 font-bold dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                <th className="px-4 py-3 text-center w-12">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleSelectAll}
                    disabled={filteredData.length === 0}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer h-4 w-4"
                  />
                </th>
                <th className="px-4 py-3 uppercase">CLIENT NAME</th>
                <th className="px-4 py-3 uppercase">BUSINESS UNIT</th>
                <th className="px-4 py-3 uppercase">ORDER DATE</th>
                <th className="px-4 py-3 uppercase min-w-[220px] whitespace-nowrap">BATCH NO / ID</th>
                <th className="px-4 py-3 text-center uppercase">TOTAL ORDER COUNT</th>
                <th className="px-4 py-3 text-center uppercase">TOTAL PRODUCT COUNT</th>
                <th className="px-4 py-3 text-center uppercase">PENDING STOCK ASSIGNMENT</th>
                <th className="px-4 py-3 text-center uppercase">ELIGIBLE PRODUCT COUNT</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {loadingTable ? (
                <tr>
                  <td colSpan={9} className="py-20 text-center text-slate-500">
                    <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-500" />
                    <span className="mt-2 block text-xs font-semibold">
                      Fetching stock assignment data...
                    </span>
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-20 text-center text-slate-500">
                    <Boxes className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700 mb-2" />
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      No batch records found pending stock assignment.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Try adjusting the date range or client filters above.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredData.map((item) => {
                  const isSelected = selectedBatchNumbers.includes(item.orderBatchNumber);
                  return (
                    <tr
                      key={item.orderBatchNumber}
                      onClick={() => toggleSelectRow(item.orderBatchNumber)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-amber-50/70 dark:bg-amber-950/30'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(item.orderBatchNumber)}
                          className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer h-4 w-4"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {item.clientName || '—'}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                        {item.businessUnitName || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatDateDisplay(item.orderDate || item.date)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap min-w-[220px]">
                        <div>
                          <span className="font-bold text-blue-600 dark:text-blue-400 block">
                            {item.orderBatchNumber}
                          </span>
                          {Boolean((item as any).batchId || (item as any).id || (item as any).orderBatchId) && (
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                              ID: {(item as any).batchId || (item as any).id || (item as any).orderBatchId}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                        {(item.totalOrdersInBatch || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                        {(item.totalProductCount ?? item.totalOrdersInBatch ?? 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-0.5 font-mono text-xs font-extrabold text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                          {(item.eligibleForStockAssignmentCount || 0).toLocaleString('en-IN')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-0.5 font-mono text-xs font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800">
                          {(item.eligibleForStockAssignmentProductCount ?? item.eligibleForStockAssignmentCount ?? 0).toLocaleString('en-IN')}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Info & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 text-xs text-slate-500 shrink-0">
          <div>
            Showing <strong className="text-slate-800 dark:text-slate-200">{filteredData.length}</strong> batch entry(ies)
            {selectedBatchNumbers.length > 0 && (
              <span className="ml-2 font-bold text-amber-600 dark:text-amber-400">
                ({selectedBatchNumbers.length} batch(es) selected)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenConfirmModal}
            disabled={selectedBatchNumbers.length === 0 || assigningStock}
            className={`h-9 px-4 flex items-center justify-center gap-2 text-xs font-bold rounded-xl shadow-xs transition-all ${
              selectedBatchNumbers.length > 0 && !assigningStock
                ? 'bg-amber-500 hover:bg-amber-600 text-white cursor-pointer'
                : 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed'
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>
              {selectedBatchNumbers.length > 0
                ? `Assign Stock (${selectedBatchNumbers.length})`
                : 'Select Row Checkbox to Assign'}
            </span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal WITH ANGRY BIRDS PROGRESS BAR LOADER */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 overflow-hidden relative">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400 shadow-sm">
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Stock Assignment Engine</span>
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:bg-red-950 dark:text-red-300">
                      PROGRESS LOADER 🎯
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Batches to process: {selectedBatchNumbers.length} | Total Orders: {selectedPendingAssignmentSum}
                  </p>
                </div>
              </div>

              <button
                onClick={handleCloseConfirmModal}
                disabled={assigningStock}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* ANGRY BIRDS SLINGSHOT PROGRESS BAR ARENA */}
            <div className="rounded-2xl border border-red-200/80 bg-gradient-to-b from-sky-100 via-sky-50 to-emerald-50 dark:from-slate-950 dark:to-slate-900 p-4 shadow-inner relative space-y-3">
              
              {/* Progress Percentage Badge Header */}
              <div className="flex items-center justify-between text-xs font-black">
                <div className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
                  <Target className="h-4 w-4 animate-spin" />
                  <span>
                    {assigningStock
                      ? `ASSIGNING STOCKS... ${progressPercent}%`
                      : 'READY TO ASSIGN STOCKS'}
                  </span>
                </div>
                <div className="text-slate-700 dark:text-slate-300 font-mono">
                  HITS: {birdShotCount} 🔥
                </div>
              </div>

              {/* Status Message Log Line */}
              {assigningStock && (
                <div className="text-[11px] font-mono text-center font-bold text-slate-600 dark:text-slate-300 truncate bg-white/70 dark:bg-slate-800/70 px-2 py-0.5 rounded">
                  {statusMessageText}
                </div>
              )}

              {/* Dynamic Progress Bar Container */}
              <div className="w-full bg-slate-200/80 dark:bg-slate-800 rounded-full h-4 p-0.5 border border-slate-300 dark:border-slate-700 shadow-inner relative overflow-hidden">
                <div
                  className="bg-gradient-to-r from-red-600 via-amber-500 to-emerald-500 h-full rounded-full transition-all duration-500 ease-out flex items-center justify-end pr-1"
                  style={{ width: `${Math.max(progressPercent, 5)}%` }}
                >
                  <span className="text-[9px] font-black text-white drop-shadow-xs">
                    {progressPercent}%
                  </span>
                </div>
              </div>

              {/* Slingshot & Target Stage Canvas */}
              <div className="relative w-full h-24 flex items-end justify-between px-4 pt-2">
                
                {/* Slingshot Base & Bird */}
                <div className="relative bottom-0 left-2 flex flex-col items-center">
                  <div className="w-4 h-12 bg-amber-800 rounded-t-sm shadow-md border-r-2 border-amber-900 relative">
                    <div className="absolute -top-3 -left-2 w-8 h-3 border-t-4 border-amber-950 rounded-t-full"></div>
                  </div>

                  {/* Angry Bird Dynamic Launcher */}
                  <div
                    className={`absolute transition-all duration-700 ease-out z-20 ${
                      birdState === 'flying'
                        ? 'translate-x-[260px] -translate-y-12 rotate-[360deg] scale-125'
                        : birdState === 'hit'
                        ? 'translate-x-[270px] translate-y-2 rotate-45 scale-110'
                        : 'top-[-16px] left-[-6px]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-red-700 via-red-600 to-amber-500 border-2 border-red-900 shadow-lg flex items-center justify-center relative font-black text-[10px] text-white">
                      <div className="absolute top-1 flex flex-col items-center">
                        <div className="w-4 h-1 bg-black rotate-6 rounded-full mb-0.5"></div>
                        <div className="flex gap-1 text-[8px]">👀</div>
                      </div>
                      <div className="absolute bottom-1 w-2.5 h-2 bg-yellow-400 border-b border-amber-600 rounded-xs"></div>
                    </div>
                  </div>
                </div>

                {/* Stock Boxes Target Heap */}
                <div className="relative right-4 flex items-end gap-1">
                  {birdState === 'hit' && (
                    <div className="absolute -top-8 -left-6 z-30 animate-ping">
                      <Sparkles className="h-10 w-10 text-yellow-400 fill-yellow-400" />
                    </div>
                  )}

                  <div className={`flex flex-col items-center gap-1 transition-transform ${birdState === 'hit' ? 'animate-bounce' : ''}`}>
                    <div className="w-7 h-7 bg-amber-700 rounded border-2 border-amber-900 shadow-sm flex items-center justify-center text-[10px] font-black text-amber-100">
                      📦
                    </div>
                    <div className="flex gap-1">
                      <div className="w-8 h-8 bg-amber-800 rounded border-2 border-amber-950 shadow-sm flex items-center justify-center text-xs font-black text-amber-200">
                        📦
                      </div>
                      <div className="w-8 h-8 bg-amber-800 rounded border-2 border-amber-950 shadow-sm flex items-center justify-center text-xs font-black text-amber-200">
                        📦
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floor Terrain */}
              <div className="w-full h-3 bg-emerald-600 dark:bg-emerald-800 rounded-full shadow-inner"></div>
            </div>

            {/* Selected Batch Tags List */}
            <div className="space-y-1.5 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Target Order Batches ({selectedBatchNumbers.length}):
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pr-1">
                {selectedBatchNumbers.map((no) => (
                  <span
                    key={no}
                    className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:bg-slate-800 dark:text-blue-300 border border-slate-200 dark:border-slate-700"
                  >
                    {no}
                  </span>
                ))}
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCloseConfirmModal}
                disabled={assigningStock}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-all disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={executeStockAssignment}
                disabled={assigningStock}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 px-6 py-2.5 text-xs font-black text-white shadow-md hover:from-red-700 hover:to-amber-600 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                {assigningStock ? (
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-white animate-bounce" />
                    <span className="animate-pulse">Assigning ({progressPercent}%)...</span>
                  </div>
                ) : (
                  <>
                    <Flame className="h-4 w-4" />
                    <span>Assign Stocks</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINAL RESPONSE SUCCESS / SUMMARY MODAL WITH FAILED ITEMS DISPLAY */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-md animate-in zoom-in-95 duration-200">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border-2 border-emerald-500 dark:border-emerald-600 space-y-5 relative overflow-hidden">
            
            {/* Header Icon & Status */}
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 text-white shadow-xl ring-4 ring-emerald-100 dark:ring-emerald-950">
                <Trophy className="h-9 w-9 animate-bounce" />
              </div>

              <div>
                <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  {batchStatusDetail?.status === 'COMPLETED' || batchStatusDetail?.status === 'SUCCESS'
                    ? 'BATCH EXECUTION COMPLETED!'
                    : `BATCH STATUS: ${batchStatusDetail?.status || 'PROCESSED'}`}
                </h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Stock assignment process finished with status details below.
                </p>
              </div>
            </div>

            {/* Batch Details Grid */}
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs space-y-2.5">
              {batchStatusDetail?.stockAssignBatchNo && (
                <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500 font-semibold">Stock Assign Batch No:</span>
                  <span className="font-mono font-extrabold text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-800 px-2.5 py-1 rounded border border-blue-200 dark:border-blue-800">
                    {batchStatusDetail.stockAssignBatchNo}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="flex flex-col gap-0.5">
                  <span className="text-slate-400 text-[11px]">Total Eligible:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {batchStatusDetail?.totalEligible ?? selectedPendingAssignmentSum ?? 0}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-slate-400 text-[11px]">Execution Status:</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 uppercase">
                    {batchStatusDetail?.status || 'COMPLETED'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-slate-400 text-[11px]">Success Count:</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    {batchStatusDetail?.successCount ?? 0}
                  </span>
                </div>
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={handleCloseSuccessModal}
              className="w-full rounded-xl bg-blue-600 py-3 text-xs font-bold text-white shadow-md hover:bg-blue-700 active:scale-95 transition-all uppercase tracking-wider cursor-pointer"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
