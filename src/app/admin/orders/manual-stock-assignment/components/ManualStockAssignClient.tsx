'use client';

import React, { useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Search,
  Loader2,
  Package,
  User,
  MapPin,
  CheckCircle2,
  Clock,
  Building2,
  Truck,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Trash2,
  Sparkles,
  Filter,
  CheckSquare,
  Square,
  RefreshCw,
  PackageCheck,
  Play,
  SquareX,
  SlidersHorizontal,
  Hash,
  ExternalLink,
} from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { statusCheckBatchService } from '@/services/statusCheckBatch.service';
import { StatusCheckReportDetails, OrderTimelineItem } from '@/services/statusCheckReport.service';
import { stockAssignmentService } from '@/services/stockAssignment.service';
import { toast } from 'sonner';

export interface ManualStockAssignRow extends StatusCheckReportDetails {
  assignStatus?: 'idle' | 'assigning' | 'success' | 'failed';
  assignMessage?: string;
  assignedAt?: string;
  assignedPackRefNo?: string | null;
}

export default function ManualStockAssignClient() {
  const [textareaInput, setTextareaInput] = useState<string>('');
  const [loadingSearch, setLoadingSearch] = useState<boolean>(false);
  const [orders, setOrders] = useState<ManualStockAssignRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [expandedIndexMap, setExpandedIndexMap] = useState<Record<number, boolean>>({});

  // Filter & Search inside results
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [selectedAssignResultFilter, setSelectedAssignResultFilter] = useState<string>('ALL');

  // Bulk assignment progress
  const [bulkAssigning, setBulkAssigning] = useState<boolean>(false);
  const [bulkProgress, setBulkProgress] = useState<{
    current: number;
    total: number;
    success: number;
    failed: number;
  } | null>(null);
  const stopBulkRef = useRef<boolean>(false);

  // Parse input textarea string into unique cleaned array of strings
  const getParsedIdentifiers = (text: string): string[] => {
    if (!text.trim()) return [];
    const tokens = text
      .split(/[\r\n,;\t\s]+/)
      .map((t) => t.trim().replace(/^["']+|["']+$/g, '').trim())
      .filter((t) => t.length > 0);
    return Array.from(new Set(tokens));
  };

  const detectedIdentifiers = useMemo(() => {
    return getParsedIdentifiers(textareaInput);
  }, [textareaInput]);

  // Search orders via POST /order/executions/status-check
  const handleSearch = useCallback(
    async (overrideInput?: string) => {
      const rawText = overrideInput !== undefined ? overrideInput : textareaInput;
      const identifiers = getParsedIdentifiers(rawText);

      if (identifiers.length === 0) {
        toast.error('Please enter at least one reference identifier.');
        return;
      }

      setLoadingSearch(true);
      setSelectedIds([]);
      try {
        const results = await statusCheckBatchService.postBatchStatusCheck(identifiers);

        if (!results || results.length === 0) {
          toast.warning(`No matching order executions found for the provided ${identifiers.length} identifier(s).`);
          setOrders([]);
        } else {
          toast.success(`Found ${results.length} order execution record(s).`);
          const enriched: ManualStockAssignRow[] = results.map((item) => ({
            ...item,
            assignStatus: item.executionStatus === 3 ? 'idle' : 'idle',
            assignMessage: '',
          }));
          setOrders(enriched);
        }
      } catch (err: any) {
        console.error('Status check search failed:', err);
        toast.error(err.message || 'Failed to search order executions.');
        setOrders([]);
      } finally {
        setLoadingSearch(false);
      }
    },
    [textareaInput]
  );

  // Manual Stock Assign for single row
  const handleAssignSingle = async (row: ManualStockAssignRow) => {
    const executionId = row.executionId;
    if (!executionId) {
      toast.error('Execution ID missing for this order.');
      return;
    }

    // Mark as assigning
    setOrders((prev) =>
      prev.map((o) => (o.executionId === executionId ? { ...o, assignStatus: 'assigning', assignMessage: '' } : o))
    );

    try {
      const res = await stockAssignmentService.assignSingleStock(executionId);

      if (res.success) {
        const successMsg = res.data?.message || res.message || 'Stock assigned successfully';
        toast.success(`Execution #${executionId}: ${successMsg}`);
        setOrders((prev) =>
          prev.map((o) => {
            if (o.executionId === executionId) {
              return {
                ...o,
                assignStatus: 'success',
                assignMessage: successMsg,
                packRefNo: res.data?.packRefNo || o.packRefNo,
                assignedPackRefNo: res.data?.packRefNo || o.packRefNo,
                executionStatus: res.data?.executionStatus ?? 3,
                executionStatusName: 'STOCK_ASSIGNED',
                assignedAt: new Date().toLocaleTimeString(),
              };
            }
            return o;
          })
        );
      } else {
        const failMsg = res.message || res.data?.message || 'Stock assignment failed';
        toast.error(`Execution #${executionId}: ${failMsg}`);
        setOrders((prev) =>
          prev.map((o) =>
            o.executionId === executionId
              ? {
                  ...o,
                  assignStatus: 'failed',
                  assignMessage: failMsg,
                }
              : o
          )
        );
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Error occurred during stock assignment';
      toast.error(`Execution #${executionId}: ${errorMsg}`);
      setOrders((prev) =>
        prev.map((o) =>
          o.executionId === executionId
            ? {
                ...o,
                assignStatus: 'failed',
                assignMessage: errorMsg,
              }
            : o
        )
      );
    }
  };

  // Bulk manual stock assign: iterate one by one sequentially
  const handleBulkAssign = async (targetExecutionIds?: number[]) => {
    const targets = orders.filter((o) => {
      if (!o.executionId) return false;
      if (targetExecutionIds && targetExecutionIds.length > 0) {
        return targetExecutionIds.includes(o.executionId);
      }
      return o.assignStatus !== 'success';
    });

    if (targets.length === 0) {
      toast.info('No eligible unassigned orders to process.');
      return;
    }

    setBulkAssigning(true);
    stopBulkRef.current = false;
    let successCount = 0;
    let failCount = 0;

    setBulkProgress({
      current: 0,
      total: targets.length,
      success: 0,
      failed: 0,
    });

    for (let i = 0; i < targets.length; i++) {
      if (stopBulkRef.current) {
        toast.warning('Bulk stock assignment stopped by user.');
        break;
      }

      const item = targets[i];
      const executionId = item.executionId;
      if (!executionId) continue;

      setBulkProgress({
        current: i + 1,
        total: targets.length,
        success: successCount,
        failed: failCount,
      });

      // Mark row as assigning
      setOrders((prev) =>
        prev.map((o) => (o.executionId === executionId ? { ...o, assignStatus: 'assigning' } : o))
      );

      try {
        const res = await stockAssignmentService.assignSingleStock(executionId);

        if (res.success) {
          successCount++;
          const successMsg = res.data?.message || res.message || 'Stock assigned successfully';
          setOrders((prev) =>
            prev.map((o) => {
              if (o.executionId === executionId) {
                return {
                  ...o,
                  assignStatus: 'success',
                  assignMessage: successMsg,
                  packRefNo: res.data?.packRefNo || o.packRefNo,
                  assignedPackRefNo: res.data?.packRefNo || o.packRefNo,
                  executionStatus: res.data?.executionStatus ?? 3,
                  executionStatusName: 'STOCK_ASSIGNED',
                  assignedAt: new Date().toLocaleTimeString(),
                };
              }
              return o;
            })
          );
        } else {
          failCount++;
          const failMsg = res.message || res.data?.message || 'Stock assignment failed';
          setOrders((prev) =>
            prev.map((o) =>
              o.executionId === executionId
                ? {
                    ...o,
                    assignStatus: 'failed',
                    assignMessage: failMsg,
                  }
                : o
            )
          );
        }
      } catch (err: any) {
        failCount++;
        const errorMsg = err.message || 'Stock assignment failed';
        setOrders((prev) =>
          prev.map((o) =>
            o.executionId === executionId
              ? {
                  ...o,
                  assignStatus: 'failed',
                  assignMessage: errorMsg,
                }
              : o
          )
        );
      }

      setBulkProgress({
        current: i + 1,
        total: targets.length,
        success: successCount,
        failed: failCount,
      });
    }

    setBulkAssigning(false);
    toast.success(`Manual stock assignment complete: ${successCount} successful, ${failCount} failed.`);
  };

  const handleStopBulk = () => {
    stopBulkRef.current = true;
  };

  // Toggle row expand
  const toggleRowExpand = (index: number) => {
    setExpandedIndexMap((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  // Select all / toggle row selection
  const handleToggleSelectAll = () => {
    const visibleIds = filteredOrders
      .map((o) => o.executionId)
      .filter((id): id is number => typeof id === 'number');
    if (selectedIds.length === visibleIds.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const handleToggleSelectRow = (executionId: number) => {
    setSelectedIds((prev) =>
      prev.includes(executionId) ? prev.filter((id) => id !== executionId) : [...prev, executionId]
    );
  };

  // Unique client options
  const clientOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.clientName) set.add(o.clientName);
    });
    return Array.from(set).sort();
  }, [orders]);

  // Unique status options
  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      const name = o.executionStatusName || (o.executionStatus !== undefined ? `STATUS_${o.executionStatus}` : '');
      if (name) set.add(name);
    });
    return Array.from(set).sort();
  }, [orders]);

  // Filtered orders for table display
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (selectedClientFilter !== 'ALL' && o.clientName !== selectedClientFilter) {
        return false;
      }

      if (selectedStatusFilter !== 'ALL') {
        const name = o.executionStatusName || (o.executionStatus !== undefined ? `STATUS_${o.executionStatus}` : '');
        if (name !== selectedStatusFilter) return false;
      }

      if (selectedAssignResultFilter !== 'ALL') {
        if (selectedAssignResultFilter === 'ASSIGNED_SUCCESS' && o.assignStatus !== 'success') {
          return false;
        }
        if (selectedAssignResultFilter === 'ASSIGN_FAILED' && o.assignStatus !== 'failed') {
          return false;
        }
        if (selectedAssignResultFilter === 'READY' && o.assignStatus !== 'idle') {
          return false;
        }
      }

      if (tableSearchQuery.trim()) {
        const q = tableSearchQuery.toLowerCase().trim();
        const matches =
          (o.clientOrderNo && o.clientOrderNo.toLowerCase().includes(q)) ||
          (o.orderRefNo && o.orderRefNo.toLowerCase().includes(q)) ||
          (o.executionRefNo && o.executionRefNo.toLowerCase().includes(q)) ||
          (o.packRefNo && o.packRefNo.toLowerCase().includes(q)) ||
          (o.productCode && o.productCode.toLowerCase().includes(q)) ||
          (o.productName && o.productName.toLowerCase().includes(q)) ||
          (o.clientName && o.clientName.toLowerCase().includes(q)) ||
          (o.customerFirstName && o.customerFirstName.toLowerCase().includes(q)) ||
          (o.city && o.city.toLowerCase().includes(q)) ||
          String(o.executionId).includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [orders, selectedClientFilter, selectedStatusFilter, selectedAssignResultFilter, tableSearchQuery]);

  // Counts for summary metrics
  const summaryMetrics = useMemo(() => {
    const total = orders.length;
    const assignedSuccess = orders.filter((o) => o.assignStatus === 'success').length;
    const assignFailed = orders.filter((o) => o.assignStatus === 'failed').length;
    const alreadyStockAssigned = orders.filter(
      (o) => o.executionStatus === 3 || o.executionStatusName === 'STOCK_ASSIGNED'
    ).length;
    const readyToAssign = orders.filter((o) => o.assignStatus !== 'success').length;

    return { total, assignedSuccess, assignFailed, alreadyStockAssigned, readyToAssign };
  }, [orders]);

  // Export current table view as CSV
  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      toast.warning('No data to export.');
      return;
    }

    const headers = [
      'Execution ID',
      'Execution Ref No',
      'Pack Ref No',
      'Client Order No',
      'Order Ref No',
      'Order Date',
      'Client Name',
      'Customer Name',
      'City',
      'State',
      'Product Code',
      'Product Name',
      'Quantity',
      'Execution Status',
      'Manual Stock Assign Status',
      'Manual Stock Assign Message',
      'Assigned At',
    ];

    const rows = filteredOrders.map((o) => [
      o.executionId || '',
      o.executionRefNo || '',
      o.packRefNo || '',
      o.clientOrderNo || '',
      o.orderRefNo || '',
      o.orderDate || '',
      o.clientName || '',
      `${o.customerFirstName || ''} ${o.customerLastName || ''}`.trim(),
      o.city || '',
      o.state || '',
      o.productCode || '',
      `"${(o.productName || '').replace(/"/g, '""')}"`,
      o.quantity || 1,
      o.executionStatusName || o.executionStatus || '',
      o.assignStatus || 'idle',
      `"${(o.assignMessage || '').replace(/"/g, '""')}"`,
      o.assignedAt || '',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Manual_Stock_Assignment_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Exported manual stock assign report to CSV.');
  };

  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Stock Assign Manual"
      pageSubtitle="Search reference identifiers and manually allocate warehouse stock execution-by-execution."
      pageIcon={<PackageCheck className="h-5 w-5 text-amber-500" />}
      headerAction={
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 hidden md:inline-block">
            Execution Level
          </span>
          <Link
            href="/admin/orders/stock-assignment"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors shadow-2xs"
          >
            <Package className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden lg:inline">Batch Stock Assignment</span>
            <span className="lg:hidden">Batch</span>
          </Link>
          <Link
            href="/admin/orders/reports/status-check-batch"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors shadow-2xs"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden lg:inline">Status Check Batch</span>
            <span className="lg:hidden">Status Check</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-4 w-full pb-12 animate-in fade-in duration-200">
        {/* INPUT SECTION: Search Identifier Textarea */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 rounded-3xl shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              <Search className="h-4 w-4 text-amber-500" />
              <span>Step 1: Paste Reference Identifiers for Status Check</span>
            </div>
            <div className="flex items-center gap-2">
              {detectedIdentifiers.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  {detectedIdentifiers.length} identifier{detectedIdentifiers.length === 1 ? '' : 's'} detected
                </span>
              )}
              {textareaInput && (
                <button
                  type="button"
                  onClick={() => setTextareaInput('')}
                  className="px-2.5 py-1 text-xs text-slate-400 hover:text-red-500 font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <textarea
              value={textareaInput}
              onChange={(e) => setTextareaInput(e.target.value)}
              placeholder="Paste reference numbers here (Execution Ref No, Order Ref No, Client Order No, Pack Ref No)...&#10;Separate each by a newline, comma, space, or tab."
              rows={4}
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 p-3.5 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white dark:focus:bg-slate-900 transition-colors resize-y leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={() => handleSearch()}
              disabled={loadingSearch || detectedIdentifiers.length === 0}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white shadow-amber-500/20 shadow-2xs disabled:opacity-50 transition-all cursor-pointer"
            >
              {loadingSearch ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Searching Status Check...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Search Orders ({detectedIdentifiers.length})</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* RESULTS SECTION */}
        {orders.length > 0 && (
          <div className="space-y-4">
            {/* Integrated Results Metrics & Status Overview - Standard Lakee Theme Design */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 rounded-3xl shadow-2xs space-y-3.5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md shadow-amber-500/20">
                    <PackageCheck size={18} />
                  </div>
                  <div>
                    <h2 className="text-xs font-bold text-slate-900 dark:text-white">
                      Batch Results ({orders.length} Orders Returned)
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Searched <strong>{detectedIdentifiers.length}</strong> identifiers | Found{' '}
                      <strong>{orders.length}</strong> active executions
                    </p>
                  </div>
                </div>

                {/* Standard 4-Tile Count Model */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full md:w-auto">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center min-w-[110px]">
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-center gap-1">
                      <Package className="h-3 w-3 text-blue-500" />
                      <span>Total Found</span>
                    </div>
                    <div className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono">
                      {summaryMetrics.total}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center min-w-[110px]">
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      <span>Stock Assigned</span>
                    </div>
                    <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
                      {summaryMetrics.alreadyStockAssigned}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center min-w-[110px]">
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-center gap-1">
                      <PackageCheck className="h-3 w-3 text-amber-500" />
                      <span>In-Session</span>
                    </div>
                    <div className="text-base font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 font-mono">
                      {summaryMetrics.assignedSuccess}
                      {summaryMetrics.assignFailed > 0 && (
                        <span className="text-[10px] font-bold text-rose-500 ml-1">
                          ({summaryMetrics.assignFailed} ✕)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 text-center min-w-[110px]">
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-center gap-1">
                      <Clock className="h-3 w-3 text-indigo-500" />
                      <span>Ready to Assign</span>
                    </div>
                    <div className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5 font-mono">
                      {summaryMetrics.readyToAssign}
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Filter Chips matching StatusCheckBatchClient */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                  <Filter size={11} /> Filter:
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedStatusFilter('ALL');
                    setSelectedAssignResultFilter('ALL');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    selectedStatusFilter === 'ALL' && selectedAssignResultFilter === 'ALL'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  All ({summaryMetrics.total})
                </button>

                {summaryMetrics.alreadyStockAssigned > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStatusFilter(selectedStatusFilter === 'STOCK_ASSIGNED' ? 'ALL' : 'STOCK_ASSIGNED');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                      selectedStatusFilter === 'STOCK_ASSIGNED'
                        ? 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    <span>Stock Assigned ({summaryMetrics.alreadyStockAssigned})</span>
                  </button>
                )}

                {summaryMetrics.readyToAssign > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAssignResultFilter(selectedAssignResultFilter === 'READY' ? 'ALL' : 'READY');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                      selectedAssignResultFilter === 'READY'
                        ? 'bg-sky-500 text-white border-sky-600 shadow-2xs'
                        : 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    <span>Ready for Assignment ({summaryMetrics.readyToAssign})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Bulk Execution & Filter Controls */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 rounded-3xl shadow-2xs space-y-3">
              {/* Row 1: Bulk Action Buttons & Live Progress */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Select All Checkbox */}
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {selectedIds.length > 0 && selectedIds.length === filteredOrders.length ? (
                      <CheckSquare className="h-4 w-4 text-blue-600" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400" />
                    )}
                    <span>
                      {selectedIds.length > 0
                        ? `${selectedIds.length} Selected`
                        : 'Select All'}
                    </span>
                  </button>

                  {/* Bulk Assign Selected Button */}
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleBulkAssign(selectedIds)}
                      disabled={bulkAssigning}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-xs disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {bulkAssigning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-white" />
                      )}
                      <span>Assign Selected ({selectedIds.length})</span>
                    </button>
                  )}

                  {/* Bulk Assign All Unassigned Button */}
                  <button
                    type="button"
                    onClick={() => handleBulkAssign()}
                    disabled={bulkAssigning || summaryMetrics.readyToAssign === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white shadow-xs disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {bulkAssigning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <PackageCheck className="h-3.5 w-3.5" />
                    )}
                    <span>Assign All Pending ({summaryMetrics.readyToAssign})</span>
                  </button>

                  {/* Stop Bulk Assignment Button */}
                  {bulkAssigning && (
                    <button
                      type="button"
                      onClick={handleStopBulk}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-xs cursor-pointer animate-pulse"
                    >
                      <SquareX className="h-3.5 w-3.5" />
                      <span>Stop Processing</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 shadow-2xs transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Live Bulk Progress Bar */}
              {bulkAssigning && bulkProgress && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl space-y-2 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
                      <span>
                        Processing order execution {bulkProgress.current} of {bulkProgress.total}...
                      </span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      {bulkProgress.success} succeeded • {bulkProgress.failed} failed
                    </span>
                  </div>
                  <div className="w-full h-2 bg-amber-200 dark:bg-amber-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-600 dark:bg-amber-500 transition-all duration-200"
                      style={{
                        width: `${Math.round((bulkProgress.current / bulkProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Row 2: In-Table Filters */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {/* Search in results */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={tableSearchQuery}
                    onChange={(e) => setTableSearchQuery(e.target.value)}
                    placeholder="Filter rows by order no, client, product, city..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Filter Client */}
                <select
                  value={selectedClientFilter}
                  onChange={(e) => setSelectedClientFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Clients ({clientOptions.length})</option>
                  {clientOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {/* Filter Order Status */}
                <select
                  value={selectedStatusFilter}
                  onChange={(e) => setSelectedStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Order Statuses</option>
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>

                {/* Filter Manual Assign Result */}
                <select
                  value={selectedAssignResultFilter}
                  onChange={(e) => setSelectedAssignResultFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Assign States</option>
                  <option value="READY">Ready to Assign</option>
                  <option value="ASSIGNED_SUCCESS">Assigned Successfully</option>
                  <option value="ASSIGN_FAILED">Failed Assignment</option>
                </select>
              </div>
            </div>

            {/* RESULTS TABLE */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.length > 0 && selectedIds.length === filteredOrders.length}
                          onChange={handleToggleSelectAll}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-2 w-10 text-center">#</th>
                      <th className="py-3 px-3">Order & Client</th>
                      <th className="py-3 px-3">Product Info</th>
                      <th className="py-3 px-3">Execution Info</th>
                      <th className="py-3 px-3">Current Status</th>
                      <th className="py-3 px-3">Stock Assign Status</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400 dark:text-slate-500">
                          No matching orders found.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order, idx) => {
                        const isExpanded = !!expandedIndexMap[idx];
                        const isSelected = order.executionId ? selectedIds.includes(order.executionId) : false;
                        const isStockAssigned =
                          order.executionStatus === 3 || order.executionStatusName === 'STOCK_ASSIGNED';

                        return (
                          <React.Fragment key={order.executionId || idx}>
                            <tr
                              className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors ${
                                isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                              }`}
                            >
                              {/* Checkbox */}
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() =>
                                    order.executionId && handleToggleSelectRow(order.executionId)
                                  }
                                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                />
                              </td>

                              {/* Index */}
                              <td className="py-3 px-2 text-center text-slate-400 font-mono text-[11px]">
                                {idx + 1}
                              </td>

                              {/* Order & Client */}
                              <td className="py-3 px-3 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {order.clientOrderNo || 'N/A'}
                                  </span>
                                  {order.clientName && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                                      {order.clientName}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                  <span>Ref:</span>
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                                    {order.orderRefNo || 'N/A'}
                                  </span>
                                  {order.orderDate && (
                                    <span className="text-slate-400">({order.orderDate})</span>
                                  )}
                                </div>
                                {(order.customerFirstName || order.city) && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                    <User className="h-3 w-3 text-slate-400" />
                                    <span>
                                      {`${order.customerFirstName || ''} ${order.customerLastName || ''}`.trim()}
                                    </span>
                                    {order.city && (
                                      <span className="text-slate-400">• {order.city}</span>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Product Info */}
                              <td className="py-3 px-3 space-y-1 max-w-[260px]">
                                <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate" title={order.productCode || undefined}>
                                  {order.productCode || 'N/A'}
                                </div>
                                <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2" title={order.productName || undefined}>
                                  {order.productName || 'N/A'}
                                </div>
                                <div className="flex items-center gap-2 text-[11px]">
                                  <span className="px-1.5 py-0.5 rounded font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                                    Qty: {order.quantity || 1}
                                  </span>
                                  {order.totalAmount !== undefined && order.totalAmount !== null && (
                                    <span className="font-mono text-slate-500 dark:text-slate-400">
                                      ₹{Number(order.totalAmount).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Execution Info */}
                              <td className="py-3 px-3 space-y-1">
                                <div className="flex items-center gap-1 font-mono">
                                  <span className="text-[10px] text-slate-400">ID:</span>
                                  <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-slate-700">
                                    #{order.executionId}
                                  </span>
                                </div>
                                {order.executionRefNo && (
                                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate max-w-[160px]" title={order.executionRefNo || undefined}>
                                    {order.executionRefNo}
                                  </div>
                                )}
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                  <span>Pack:</span>
                                  <span className={`font-semibold ${order.assignedPackRefNo ? 'text-emerald-600 font-bold' : ''}`}>
                                    {order.packRefNo || 'None'}
                                  </span>
                                </div>
                              </td>

                              {/* Current Status */}
                              <td className="py-3 px-3">
                                <div className="space-y-1">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                      isStockAssigned
                                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800'
                                        : order.executionStatus === 4
                                          ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border-purple-300 dark:border-purple-800'
                                          : order.executionStatus === 6
                                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                    <span>{order.executionStatusName || (order.executionStatus ? `STATUS #${order.executionStatus}` : 'ACCEPTED')}</span>
                                  </span>
                                  {order.courierName && (
                                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                      <Truck className="h-3 w-3" />
                                      <span>{order.courierName}</span>
                                    </div>
                                  )}
                                </div>
                              </td>

                              {/* Stock Assign Status & Message (Highlight Column!) */}
                              <td className="py-3 px-3">
                                {order.assignStatus === 'assigning' ? (
                                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 animate-pulse">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    <span>Assigning...</span>
                                  </div>
                                ) : order.assignStatus === 'success' ? (
                                  <div className="space-y-1">
                                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                      <span>Stock assigned successfully</span>
                                    </div>
                                    {order.assignedAt && (
                                      <div className="text-[10px] text-slate-400">
                                        At {order.assignedAt}
                                      </div>
                                    )}
                                  </div>
                                ) : order.assignStatus === 'failed' ? (
                                  <div className="space-y-1 max-w-[200px]">
                                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800">
                                      <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                      <span>Assignment Failed</span>
                                    </div>
                                    {order.assignMessage && (
                                      <div
                                        className="text-[10px] text-rose-600 dark:text-rose-400 line-clamp-2"
                                        title={order.assignMessage || undefined}
                                      >
                                        {order.assignMessage}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800">
                                    Ready to Assign
                                  </span>
                                )}
                              </td>

                              {/* Action: Single Assign Button + Details Toggle */}
                              <td className="py-3 px-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleAssignSingle(order)}
                                    disabled={
                                      bulkAssigning ||
                                      order.assignStatus === 'assigning' ||
                                      order.assignStatus === 'success' ||
                                      !order.executionId
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 active:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-xs transition-all cursor-pointer"
                                    title="Assign stock manually for this order"
                                  >
                                    {order.assignStatus === 'assigning' ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <PackageCheck className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                      {order.assignStatus === 'success'
                                        ? 'Assigned'
                                        : 'Assign Stock'}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => toggleRowExpand(idx)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    title="View timeline & order details"
                                  >
                                    <ChevronDown
                                      className={`h-4 w-4 transition-transform duration-150 ${
                                        isExpanded ? 'rotate-180 text-blue-600' : ''
                                      }`}
                                    />
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* EXPANDABLE ROW: Timeline & Details */}
                            {isExpanded && (
                              <tr className="bg-slate-50/60 dark:bg-slate-800/40">
                                <td colSpan={8} className="p-4 space-y-3">
                                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3">
                                    <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-2">
                                      <div className="flex items-center gap-2">
                                        <Clock className="h-4 w-4 text-blue-600" />
                                        <span>Order Lifecycle Timeline ({order.timeline?.length || 0} milestones)</span>
                                      </div>
                                      <span className="font-mono text-[11px] text-slate-400">
                                        Execution ID #{order.executionId}
                                      </span>
                                    </div>

                                    {order.timeline && order.timeline.length > 0 ? (
                                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                        {order.timeline.map((event, tIdx) => (
                                          <div
                                            key={event.id || tIdx}
                                            className="flex items-start gap-2.5 text-xs p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                                          >
                                            <span className="flex-shrink-0 mt-0.5 h-2 w-2 rounded-full bg-blue-500" />
                                            <div className="flex-1 space-y-0.5">
                                              <div className="flex items-center justify-between">
                                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                                  {event.actionName || `Action #${event.actionType}`}
                                                </span>
                                                <span className="text-[10px] text-slate-400 font-mono">
                                                  {event.createdAt
                                                    ? new Date(event.createdAt).toLocaleString('en-IN')
                                                    : 'N/A'}
                                                </span>
                                              </div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Status:{' '}
                                                <strong className="text-slate-700 dark:text-slate-300">
                                                  {event.statusName || event.status}
                                                </strong>
                                                {event.createdBy && (
                                                  <span className="ml-2">• By User #{event.createdBy}</span>
                                                )}
                                              </div>
                                              {event.remarks && (
                                                <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono bg-white dark:bg-slate-900 p-1.5 rounded-lg border border-slate-200/60 dark:border-slate-800 break-all">
                                                  {event.remarks}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="text-xs text-slate-400 py-2">
                                        No timeline milestones recorded for this execution.
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
