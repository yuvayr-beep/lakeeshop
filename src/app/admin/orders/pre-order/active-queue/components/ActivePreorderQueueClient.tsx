'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Clock,
  AlertTriangle,
  Search,
  RefreshCw,
  FileSpreadsheet,
  Layers,
  History,
  RotateCcw,
  Ban,
  AlertCircle,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Loader2,
  PackageCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { OrderExecutionItem, PreorderExecutionFilters, StockSummaryData } from '@/types/preorder';
import { preorderService } from '@/services/preorder.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import PreorderStatusBadge from '../../components/PreorderStatusBadge';
import PreorderTimelineDrawer from '../../components/PreorderTimelineDrawer';
import ReleaseConfirmModal from '../../components/ReleaseConfirmModal';
import CancelOrderModal from '../../components/CancelOrderModal';
import AllocateConfirmModal, { AllocateResultState } from '../../components/AllocateConfirmModal';
import ClientSearchDropdown from '../../components/ClientSearchDropdown';

const getExecutionId = (item?: Partial<OrderExecutionItem> | null): number =>
  Number(item?.id ?? item?.executionId ?? 0);

export default function ActivePreorderQueueClient() {
  // Preorder Type tab: 'ALL' | 1 | 2
  const [activeTab, setActiveTab] = useState<'ALL' | 1 | 2>('ALL');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [selectedBuId, setSelectedBuId] = useState<string>('ALL');
  const [clients, setClients] = useState<ClientItem[]>([]);

  // Table Data
  const [executions, setExecutions] = useState<OrderExecutionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Row Selection
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modals & Drawers
  const [timelineExecution, setTimelineExecution] = useState<OrderExecutionItem | null>(null);
  const [allocateModalExecutions, setAllocateModalExecutions] = useState<OrderExecutionItem[]>([]);
  const [allocateResult, setAllocateResult] = useState<AllocateResultState | null>(null);
  const [releaseModalExecutions, setReleaseModalExecutions] = useState<OrderExecutionItem[]>([]);
  const [cancelModalExecutions, setCancelModalExecutions] = useState<OrderExecutionItem[]>([]);

  const [allocating, setAllocating] = useState<boolean>(false);
  const [releasing, setReleasing] = useState<boolean>(false);
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(15);

  // Stock Summary by Product ID
  const [stockMap, setStockMap] = useState<Record<number, StockSummaryData>>({});
  const [loadingStockIds, setLoadingStockIds] = useState<Record<number, boolean>>({});
  const fetchedStockIdsRef = useRef<Set<number>>(new Set());

  // 1. Fetch Clients
  useEffect(() => {
    const fetchClients = async () => {
      try {
        const clientList = await singleOrderService.getClients();
        setClients(clientList || []);
      } catch (err) {
        console.warn('Failed to load clients:', err);
      }
    };
    fetchClients();
  }, []);

  // 2. Fetch Active Pre-Orders (isPreorder=true)
  const fetchActiveQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const filters: PreorderExecutionFilters = {
        isPreorder: true,
      };

      if (activeTab !== 'ALL') {
        filters.preorderType = activeTab;
      }
      if (selectedClientId !== 'ALL') {
        filters.clientId = selectedClientId;
      }
      if (selectedBuId !== 'ALL') {
        filters.businessUnitId = selectedBuId;
      }

      const data = await preorderService.getExecutions(filters);
      setExecutions(data || []);
      setSelectedIds([]);
      setStockMap({});
      fetchedStockIdsRef.current.clear();
    } catch (err: any) {
      console.error('Failed to load active pre-order queue:', err);
      setError('Failed to fetch active pre-order queue.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedClientId, selectedBuId]);

  useEffect(() => {
    fetchActiveQueue();
  }, [fetchActiveQueue]);

  // Quick KPI Aggregates
  const stats = useMemo(() => {
    const total = executions.length;
    const type1 = executions.filter((e) => e.preorderType === 1).length;
    const type2 = executions.filter((e) => e.preorderType === 2).length;
    const onHold = executions.filter((e) => e.isHold).length;
    return { total, type1, type2, onHold };
  }, [executions]);

  // Business Units for selected client
  const buOptions = useMemo(() => {
    if (selectedClientId === 'ALL') return [];
    const client = clients.find((c) => String(c.id) === String(selectedClientId));
    return client?.businessUnits || [];
  }, [clients, selectedClientId]);

  // Client search filter
  const filteredExecutions = useMemo(() => {
    if (!searchQuery.trim()) return executions;
    const q = searchQuery.toLowerCase().trim();
    return executions.filter((e) => {
      const refMatch = e.executionRefNo?.toLowerCase().includes(q) ?? false;
      const orderRefMatch = e.orderRefNo?.toLowerCase().includes(q) ?? false;
      const clientOrderMatch = e.clientOrderNo?.toLowerCase().includes(q) ?? false;
      const awbMatch = e.awbNumber?.toLowerCase().includes(q) ?? false;
      const prodMatch = (e.productName || e.productCode)?.toLowerCase().includes(q) ?? false;
      const custMatch = [e.customerFirstName, e.customerLastName, e.customerName, e.city, e.mobile]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
      const reasonMatch = e.shortageReasonName?.toLowerCase().includes(q) ?? false;
      return (
        refMatch ||
        orderRefMatch ||
        clientOrderMatch ||
        awbMatch ||
        prodMatch ||
        custMatch ||
        reasonMatch
      );
    });
  }, [executions, searchQuery]);

  // Pagination
  const paginatedExecutions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredExecutions.slice(start, start + itemsPerPage);
  }, [filteredExecutions, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredExecutions.length / itemsPerPage));

  // Fetch stock summary (/stock/summary/{productId}) for visible rows' productIds
  useEffect(() => {
    const productIds = Array.from(
      new Set(
        paginatedExecutions
          .map((item) => Number(item.productId))
          .filter((pid) => pid > 0 && !fetchedStockIdsRef.current.has(pid))
      )
    );
    if (productIds.length === 0) return;

    productIds.forEach((pid) => fetchedStockIdsRef.current.add(pid));
    setLoadingStockIds((prev) => {
      const next = { ...prev };
      productIds.forEach((pid) => {
        next[pid] = true;
      });
      return next;
    });

    Promise.allSettled(
      productIds.map(async (pid) => {
        try {
          const summary = await preorderService.getStockSummary(pid);
          if (summary) {
            setStockMap((prev) => ({ ...prev, [pid]: summary }));
          }
        } catch (err) {
          console.warn(`Failed to load stock summary for product ${pid}:`, err);
        } finally {
          setLoadingStockIds((prev) => {
            const next = { ...prev };
            delete next[pid];
            return next;
          });
        }
      })
    );
  }, [paginatedExecutions]);

  // Selection logic
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const allIds = paginatedExecutions.map((x) => getExecutionId(x)).filter(Boolean);
      setSelectedIds(Array.from(new Set([...selectedIds, ...allIds])));
    } else {
      const pageIds = new Set(paginatedExecutions.map((x) => getExecutionId(x)));
      setSelectedIds(selectedIds.filter((id) => !pageIds.has(id)));
    }
  };

  const handleToggleRow = (executionId: number) => {
    setSelectedIds((prev) =>
      prev.includes(executionId) ? prev.filter((id) => id !== executionId) : [...prev, executionId]
    );
  };

  const isAllPageSelected =
    paginatedExecutions.length > 0 &&
    paginatedExecutions.every((e) => selectedIds.includes(getExecutionId(e)));

  // Single / Bulk Allocate Action
  const handleTriggerAllocate = (itemsToAllocate: OrderExecutionItem[]) => {
    const valid = itemsToAllocate.filter((e) => getExecutionId(e) > 0);
    if (valid.length === 0) {
      toast.error('No valid execution IDs found for allocation.');
      return;
    }
    setAllocateResult(null);
    setAllocateModalExecutions(valid);
  };

  const handleCloseAllocateModal = () => {
    if (allocating) return;
    setAllocateModalExecutions([]);
    setAllocateResult(null);
  };

  const handleConfirmAllocate = async () => {
    if (allocateModalExecutions.length === 0) return;
    setAllocating(true);
    const submittedExecutions = [...allocateModalExecutions];
    try {
      const ids = submittedExecutions.map((e) => getExecutionId(e)).filter((id) => id > 0);
      const res = await preorderService.allocatePreorderExecutions(ids);
      const data =
        res?.data ??
        (res && typeof res === 'object' && 'totalEligible' in res ? (res as any) : undefined);
      const failures = Array.isArray(data?.failures) ? data.failures : [];
      const successCount = data?.successCount ?? data?.allocatedExecutionIds?.length ?? 0;
      const failureCount = Math.max(data?.failureCount ?? 0, failures.length);

      if (res && (res.success === true || res.status === true || data)) {
        const isFailureResult = successCount === 0 && failureCount > 0;
        setAllocateResult({
          message: res.message || 'Preorder allocation completed',
          data,
          isError: isFailureResult,
        });

        if (failureCount === 0 && successCount > 0) {
          toast.success(
            res.message || `Preorders allocated successfully for ${successCount} execution(s).`
          );
        } else if (successCount > 0 && failureCount > 0) {
          toast.warning(`Allocation completed: ${successCount} succeeded, ${failureCount} failed.`);
        } else if (failureCount > 0) {
          toast.error(failures[0]?.reason || res.message || 'Pre-order allocation failed.');
        } else {
          toast.info(res.message || 'Preorder allocation completed.');
        }

        if (successCount > 0) {
          fetchActiveQueue();
        }
      } else {
        const errMsg = res?.message || 'Failed to allocate pre-orders.';
        setAllocateResult({
          message: errMsg,
          data,
          isError: true,
        });
        toast.error(errMsg);
      }
    } catch (err: any) {
      console.error('Allocate pre-order error:', err);
      const errData = err.response?.data;
      const errMsg = errData?.message || err.message || 'Pre-order allocation failed';
      setAllocateResult({
        message: errMsg,
        data: errData?.data,
        isError: true,
      });
      toast.error(errMsg);
    } finally {
      setAllocating(false);
    }
  };

  // Single / Bulk Release Action
  const handleTriggerRelease = (itemsToRelease: OrderExecutionItem[]) => {
    const nonHold = itemsToRelease.filter((e) => !e.isHold);
    if (nonHold.length === 0) {
      toast.error('Selected orders are currently on Hold and cannot be released.');
      return;
    }
    setReleaseModalExecutions(nonHold);
  };

  const handleConfirmRelease = async () => {
    if (releaseModalExecutions.length === 0) return;
    setReleasing(true);
    try {
      const ids = releaseModalExecutions.map((e) => getExecutionId(e)).filter((id) => id > 0);
      const res = await preorderService.releasePreorder(ids);
      if (res.status || res.data) {
        toast.success(
          res.message ||
            `Successfully released ${res.data?.successCount || ids.length} pre-orders back to ACCEPTED (2)!`
        );
        setReleaseModalExecutions([]);
        fetchActiveQueue();
      } else {
        toast.error(res.message || 'Failed to release pre-orders.');
      }
    } catch (err: any) {
      console.error('Release pre-order error:', err);
      toast.error(err.response?.data?.message || err.message || 'Pre-order release failed');
    } finally {
      setReleasing(false);
    }
  };

  // Single / Bulk Cancel Action
  const handleTriggerCancel = (itemsToCancel: OrderExecutionItem[]) => {
    setCancelModalExecutions(itemsToCancel);
  };

  const handleConfirmCancel = async () => {
    if (cancelModalExecutions.length === 0) return;
    setCancelling(true);
    try {
      const ids = cancelModalExecutions.map((e) => getExecutionId(e)).filter((id) => id > 0);
      if (ids.length === 1) {
        await preorderService.cancelExecution(ids[0]);
      } else {
        await preorderService.cancelExecutionsBatch(ids);
      }
      toast.success(`Successfully cancelled ${ids.length} pre-order execution(s).`);
      setCancelModalExecutions([]);
      fetchActiveQueue();
    } catch (err: any) {
      console.error('Cancellation error:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to cancel execution');
    } finally {
      setCancelling(false);
    }
  };

  // Excel Export
  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const filters: PreorderExecutionFilters = {
        isPreorder: true,
      };
      if (activeTab !== 'ALL') filters.preorderType = activeTab;
      if (selectedClientId !== 'ALL') filters.clientId = selectedClientId;

      const blob = await preorderService.downloadExcelReport(filters);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `active_preorders_report_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Active Pre-Orders report downloaded successfully.');
    } catch (err) {
      console.error('Export Excel failed:', err);
      toast.error('Failed to download Excel report.');
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-3 overflow-hidden font-sans">
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS - MATCHING CURRENT-STATUS REPORT) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Inline Summary Statistics */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {/* Stats 1: All Active Pre-Orders */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('ALL');
                setCurrentPage(1);
              }}
              className={`flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 ring-1 ring-blue-300 dark:ring-blue-800 font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="font-medium">All Active Pre-Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{stats.total}</span>
            </button>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Type 1: Advance */}
            <button
              type="button"
              onClick={() => {
                setActiveTab(1);
                setCurrentPage(1);
              }}
              className={`flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                activeTab === 1
                  ? 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 ring-1 ring-orange-300 dark:ring-orange-800 font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <Clock size={14} className="text-orange-600 dark:text-orange-400" />
              <span className="font-medium">Type 1 (Advance):</span>
              <span className="font-bold text-orange-600 dark:text-orange-400">
                {stats.type1} units
              </span>
            </button>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Type 2: Shortages */}
            <button
              type="button"
              onClick={() => {
                setActiveTab(2);
                setCurrentPage(1);
              }}
              className={`flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                activeTab === 2
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 ring-1 ring-amber-300 dark:ring-amber-800 font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="font-medium">Type 2 (Shortages):</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {stats.type2} units
              </span>
            </button>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 4: On Operational Hold */}
            <div className="flex items-center gap-1.5 shrink-0 px-2 py-1">
              <Ban size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                On Operational Hold:
              </span>
              <span className="font-bold text-rose-600 dark:text-rose-400">{stats.onHold}</span>
            </div>
          </div>
        </div>

        {/* Main Filter & Action Toolbar */}
        <div className="flex flex-wrap gap-2.5 items-center justify-between">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Search Box */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search by Ref, AWB, SKU, Customer..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-blue-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
            </div>

            {/* Client Filter */}
            <ClientSearchDropdown
              clients={clients}
              selectedClientId={selectedClientId}
              onSelectClient={(id) => {
                setSelectedClientId(id);
                setSelectedBuId('ALL');
                setCurrentPage(1);
              }}
            />

            {/* Business Unit Filter */}
            {buOptions.length > 0 && (
              <select
                value={selectedBuId}
                onChange={(e) => {
                  setSelectedBuId(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-blue-500 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
              >
                <option value="ALL">All Business Units</option>
                {buOptions.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.unitName || bu.unitCode}
                  </option>
                ))}
              </select>
            )}

            {/* Refresh */}
            <button
              onClick={fetchActiveQueue}
              disabled={loading}
              className="h-9 w-9 flex items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs transition-colors shrink-0"
              title="Reload Queue"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-blue-500' : ''} />
            </button>
          </div>

          {/* Action Controls & Excel Download */}
          <div className="flex items-center gap-2 shrink-0">
            {selectedIds.length > 0 && (
              <>
                <button
                  onClick={() => {
                    const selectedItems = executions.filter((e) =>
                      selectedIds.includes(getExecutionId(e))
                    );
                    handleTriggerAllocate(selectedItems);
                  }}
                  className="flex items-center gap-1.5 h-9 px-3 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                  title="Preorder Allocation"
                >
                  <PackageCheck size={13} /> Allocate ({selectedIds.length})
                </button>

                <button
                  onClick={() => {
                    const selectedItems = executions.filter((e) =>
                      selectedIds.includes(getExecutionId(e))
                    );
                    handleTriggerRelease(selectedItems);
                  }}
                  className="flex items-center gap-1.5 h-9 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
                >
                  <RotateCcw size={13} /> Release ({selectedIds.length})
                </button>

                <button
                  onClick={() => {
                    const selectedItems = executions.filter((e) =>
                      selectedIds.includes(getExecutionId(e))
                    );
                    handleTriggerCancel(selectedItems);
                  }}
                  className="flex items-center gap-1.5 h-9 px-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
                >
                  <Ban size={13} /> Cancel ({selectedIds.length})
                </button>
              </>
            )}

            <button
              onClick={handleExportExcel}
              disabled={exportingExcel || executions.length === 0}
              className="flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl shadow-xs transition-all shrink-0"
            >
              {exportingExcel ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={13} />
              )}
              Export Excel
            </button>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-2">
            <RefreshCw size={28} className="animate-spin text-blue-500 mb-2" />
            <p className="text-sm font-semibold">Streaming active pre-order queue...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <AlertCircle size={32} className="text-rose-500 mb-2" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{error}</p>
            <button
              onClick={fetchActiveQueue}
              className="mt-3 px-4 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-xl"
            >
              Retry
            </button>
          </div>
        ) : paginatedExecutions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 px-4 text-center">
            <Clock size={40} className="text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Active Pre-Order Queue is Empty
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              There are currently no active pre-orders matching your selected filters.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-auto scrollbar-thin">
            <table className="w-full text-left border-collapse table-fixed min-w-[1100px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider">
                  <th className="w-12 py-3 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={isAllPageSelected}
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="w-44 py-3 px-3">Execution Ref</th>
                  <th className="w-44 py-3 px-3">AWB / Courier</th>
                  <th className="w-44 py-3 px-3">Client / BU</th>
                  <th className="py-3 px-3">Product / SKU</th>
                  <th className="w-16 py-3 px-3 text-center">Qty</th>
                  <th className="w-28 py-3 px-3 text-center">Avail Stock</th>
                  <th className="w-44 py-3 px-3">Customer</th>
                  <th className="w-56 py-3 px-3 text-center">Pre-Order Status</th>
                  <th className="w-40 py-3 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {paginatedExecutions.map((item) => {
                  const execId = getExecutionId(item);
                  const isSelected = selectedIds.includes(execId);
                  const canRelease = item.isPreorder && !item.isHold;
                  const orderQty = Number(item.executionQty || item.quantity || 1);
                  const pid = Number(item.productId || 0);
                  const stockInfo = pid > 0 ? stockMap[pid] : undefined;
                  const isLoadingStock = pid > 0 && Boolean(loadingStockIds[pid]);
                  const availQty =
                    stockInfo !== undefined ? Number(stockInfo.availableQty ?? 0) : null;

                  return (
                    <tr
                      key={execId || item.executionRefNo}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
                        isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(execId)}
                          className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      <td className="py-3 px-3 font-mono">
                        <span className="font-bold text-blue-600 dark:text-blue-400 block truncate">
                          {item.executionRefNo}
                        </span>
                        <span className="text-[10px] text-slate-400 font-sans block truncate">
                          Ref:{' '}
                          {item.clientOrderNo || item.orderRefNo || `#${item.parentOrderId || '-'}`}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {item.awbNumber ? (
                          <span className="font-mono font-bold text-teal-600 dark:text-teal-400 block truncate">
                            {item.awbNumber}
                          </span>
                        ) : (
                          <span className="text-slate-400 block truncate">-</span>
                        )}
                        <span className="text-[10px] text-slate-500 block truncate">
                          {item.courierName || item.shipMode || 'Pending Booking'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {item.clientName || `Client #${item.clientId}`}
                        </span>
                        {item.businessUnitName && (
                          <span className="text-[10px] text-slate-400 block truncate">
                            BU: {item.businessUnitName}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {item.productName || item.productCode || '-'}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          SKU:{' '}
                          {item.productCode ||
                            item.clientProductCode ||
                            `#${item.productId || '-'}`}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        {orderQty}
                      </td>

                      <td className="py-3 px-3 text-center tabular-nums">
                        {isLoadingStock ? (
                          <Loader2 size={13} className="animate-spin text-slate-400 mx-auto" />
                        ) : availQty !== null ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                              availQty >= orderQty
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                : availQty > 0
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                            }`}
                            title={
                              stockInfo?.totalHierarchicalAvailableQty !== undefined
                                ? `Available: ${availQty} | Hierarchical Available: ${stockInfo.totalHierarchicalAvailableQty}`
                                : `Available Stock Qty: ${availQty}`
                            }
                          >
                            {availQty}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-700 dark:text-slate-300 block truncate">
                          {[item.customerFirstName, item.customerLastName]
                            .filter(Boolean)
                            .join(' ') ||
                            item.customerName ||
                            'Customer'}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          {[item.city, item.state].filter(Boolean).join(', ') ||
                            item.pincode ||
                            '-'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center">
                        <PreorderStatusBadge execution={item} />
                      </td>

                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleTriggerAllocate([item])}
                            className="p-1.5 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded-lg transition-colors cursor-pointer"
                            title="Preorder Allocation"
                          >
                            <PackageCheck size={14} />
                          </button>

                          {canRelease && (
                            <button
                              onClick={() => handleTriggerRelease([item])}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-lg transition-colors"
                              title="Release Pre-Order Reservation"
                            >
                              <RotateCcw size={14} />
                            </button>
                          )}

                          <button
                            onClick={() => handleTriggerCancel([item])}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg transition-colors"
                            title="Cancel Pre-Order"
                          >
                            <Ban size={14} />
                          </button>

                          <button
                            onClick={() => setTimelineExecution(item)}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="View History Timeline"
                          >
                            <History size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!loading && !error && filteredExecutions.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0">
            <div className="text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * itemsPerPage + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * itemsPerPage, filteredExecutions.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {filteredExecutions.length}
              </span>{' '}
              active pre-orders
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Rows:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="h-7 px-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-2 font-semibold">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Allocate Confirmation & Result Modal */}
      <AllocateConfirmModal
        isOpen={allocateModalExecutions.length > 0 || !!allocateResult}
        onClose={handleCloseAllocateModal}
        onConfirm={handleConfirmAllocate}
        executions={allocateModalExecutions}
        allocating={allocating}
        result={allocateResult}
      />

      {/* Release Confirmation Modal */}
      <ReleaseConfirmModal
        isOpen={releaseModalExecutions.length > 0}
        onClose={() => setReleaseModalExecutions([])}
        onConfirm={handleConfirmRelease}
        executions={releaseModalExecutions}
        releasing={releasing}
      />

      {/* Cancellation Confirmation Modal */}
      <CancelOrderModal
        isOpen={cancelModalExecutions.length > 0}
        onClose={() => setCancelModalExecutions([])}
        onConfirm={handleConfirmCancel}
        executions={cancelModalExecutions}
        cancelling={cancelling}
      />

      {/* Timeline Side Drawer */}
      <PreorderTimelineDrawer
        execution={timelineExecution}
        onClose={() => setTimelineExecution(null)}
      />
    </div>
  );
}
