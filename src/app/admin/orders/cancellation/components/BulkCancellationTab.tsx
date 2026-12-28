'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  Search,
  Layers,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  X,
  Copy,
  Check,
  Download,
  FileSpreadsheet,
  Trash2,
  Truck,
  Package,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Info,
  Clock,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { statusCheckBatchService } from '@/services/statusCheckBatch.service';
import { orderExceptionsService } from '@/services/orderExceptions.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';

const CANCEL_REASONS = [
  'Cancelled on customer request',
  'Duplicate order placed by customer',
  'Item out of stock / Cannot fulfill',
  'Consignee address unserviceable / Incomplete delivery address',
  'Payment failed or disputed by bank',
  'Fraudulent / High-risk order flagged',
  'Bulk order cleanup / Test order cancellation',
  'Custom Reason',
];

export interface CancelExecutionResult {
  executionId: number;
  orderRefNo: string;
  clientOrderNo?: string | null;
  clientName?: string | null;
  remarks?: string;
  success: boolean;
  message: string;
  timestamp: string;
}

export const isOrderEligibleForCancel = (
  item: StatusCheckReportDetails
): { eligible: boolean; reason?: string } => {
  if (!item.executionId) {
    return { eligible: false, reason: 'Missing Execution ID' };
  }
  const sName = (item.executionStatusName || '').toUpperCase();
  const sNum = item.executionStatus;

  if (sNum === 15 || sName === 'CANCELLED') {
    return { eligible: false, reason: 'Already Cancelled' };
  }
  if ((sNum != null && sNum >= 7) || item.outscanDate || item.deliveryDate) {
    return { eligible: false, reason: 'Already Outscanned / Delivered' };
  }
  return { eligible: true };
};

export const BulkCancellationTab: React.FC = () => {
  // Input State
  const [textareaInput, setTextareaInput] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<StatusCheckReportDetails[]>([]);
  const [searchedIdentifiers, setSearchedIdentifiers] = useState<string[]>([]);
  const [searchExecuted, setSearchExecuted] = useState<boolean>(false);

  // Table local filter & status filter
  const [tableFilterQuery, setTableFilterQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ELIGIBLE' | 'CANCELLED' | 'INELIGIBLE'>('ALL');

  // Selection State
  const [selectedExecutionIds, setSelectedExecutionIds] = useState<Set<number>>(new Set());

  // Cancellation Execution States
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [cancelProgress, setCancelProgress] = useState<{
    current: number;
    total: number;
    currentRef: string;
  }>({ current: 0, total: 0, currentRef: '' });

  // Remarks State
  const [selectedReason, setSelectedReason] = useState<string>(CANCEL_REASONS[0]);
  const [bulkRemarks, setBulkRemarks] = useState<string>(CANCEL_REASONS[0]);

  // Modals
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [showCombinedResultsModal, setShowCombinedResultsModal] = useState<boolean>(false);
  const [combinedResults, setCombinedResults] = useState<CancelExecutionResult[]>([]);

  // Clipboard
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    toast.success(`Copied "${text}"`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Helper to parse input textarea into unique tokens
  const getParsedIdentifiers = useCallback((text: string): string[] => {
    if (!text.trim()) return [];
    const tokens = text
      .split(/[\r\n,;\s]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    return Array.from(new Set(tokens));
  }, []);

  const parsedIdentifiers = useMemo(
    () => getParsedIdentifiers(textareaInput),
    [textareaInput, getParsedIdentifiers]
  );

  // Step 1: Batch Search via statusCheckBatchService.postBatchStatusCheck
  const handleBatchSearch = async () => {
    const ids = getParsedIdentifiers(textareaInput);
    if (ids.length === 0) {
      toast.warning('Please enter at least one Order Ref No, Execution Ref No, or Client Order No');
      return;
    }

    setSearching(true);
    setSearchExecuted(true);
    setSelectedExecutionIds(new Set());
    setTableFilterQuery('');
    setStatusFilter('ALL');

    try {
      const data = await statusCheckBatchService.postBatchStatusCheck(ids);
      setSearchResults(data || []);
      setSearchedIdentifiers(ids);

      if (!data || data.length === 0) {
        toast.info(`No order executions found for the ${ids.length} searched identifier(s)`);
      } else {
        toast.success(`Successfully loaded ${data.length} order status record(s)!`);
      }
    } catch (err: any) {
      console.error('Batch status check failed:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to search order status in batch';
      toast.error(msg);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  // Quick sample loader for ease of testing
  const handleLoadSample = () => {
    const sample = `ZK06369298\nZK06369299\nORD-2026-001\nEXEC-54321`;
    setTextareaInput(sample);
  };

  // Filtered Results for Table Display
  const filteredResults = useMemo(() => {
    let list = searchResults;

    // Filter by status category
    if (statusFilter === 'ELIGIBLE') {
      list = list.filter((item) => isOrderEligibleForCancel(item).eligible);
    } else if (statusFilter === 'CANCELLED') {
      list = list.filter(
        (item) => item.executionStatus === 15 || (item.executionStatusName || '').toUpperCase() === 'CANCELLED'
      );
    } else if (statusFilter === 'INELIGIBLE') {
      list = list.filter((item) => !isOrderEligibleForCancel(item).eligible);
    }

    // Local Search Query
    if (tableFilterQuery.trim()) {
      const q = tableFilterQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          (item.orderRefNo && item.orderRefNo.toLowerCase().includes(q)) ||
          (item.clientOrderNo && item.clientOrderNo.toLowerCase().includes(q)) ||
          (item.executionRefNo && item.executionRefNo.toLowerCase().includes(q)) ||
          (item.clientName && item.clientName.toLowerCase().includes(q)) ||
          (item.productName && item.productName.toLowerCase().includes(q)) ||
          (item.productCode && item.productCode.toLowerCase().includes(q)) ||
          (item.courierName && item.courierName.toLowerCase().includes(q)) ||
          (item.awbNumber && item.awbNumber.toLowerCase().includes(q)) ||
          (item.customerFirstName && item.customerFirstName.toLowerCase().includes(q)) ||
          (item.city && item.city.toLowerCase().includes(q))
      );
    }

    return list;
  }, [searchResults, statusFilter, tableFilterQuery]);

  // Statistics Breakdown
  const stats = useMemo(() => {
    const total = searchResults.length;
    let eligible = 0;
    let cancelled = 0;
    let ineligible = 0;

    searchResults.forEach((item) => {
      const eligibility = isOrderEligibleForCancel(item);
      if (eligibility.eligible) {
        eligible++;
      } else {
        ineligible++;
      }
      if (item.executionStatus === 15 || (item.executionStatusName || '').toUpperCase() === 'CANCELLED') {
        cancelled++;
      }
    });

    return { total, eligible, cancelled, ineligible };
  }, [searchResults]);

  // Eligible items within current filtered view
  const eligibleInView = useMemo(() => {
    return filteredResults.filter((item) => isOrderEligibleForCancel(item).eligible);
  }, [filteredResults]);

  // Selection Handlers
  const handleSelectAllEligible = () => {
    const newSelected = new Set(selectedExecutionIds);
    eligibleInView.forEach((item) => {
      if (item.executionId) {
        newSelected.add(item.executionId);
      }
    });
    setSelectedExecutionIds(newSelected);
  };

  const handleDeselectAll = () => {
    setSelectedExecutionIds(new Set());
  };

  const handleToggleRow = (execId: number) => {
    setSelectedExecutionIds((prev) => {
      const next = new Set(prev);
      if (next.has(execId)) {
        next.delete(execId);
      } else {
        next.add(execId);
      }
      return next;
    });
  };

  // Selected Items for Cancellation
  const selectedItems = useMemo(() => {
    return searchResults.filter((item) => item.executionId && selectedExecutionIds.has(item.executionId));
  }, [searchResults, selectedExecutionIds]);

  // Step 2 & 3: Sequential Execution 1-by-1
  const handleExecuteBulkCancel = async () => {
    if (selectedItems.length === 0) {
      toast.warning('No eligible orders selected for cancellation');
      return;
    }

    const remarks = bulkRemarks.trim();
    if (!remarks) {
      toast.warning('Please enter cancellation remarks');
      return;
    }

    setIsCancelling(true);
    setShowConfirmModal(false);
    setCancelProgress({ current: 0, total: selectedItems.length, currentRef: '' });

    const results: CancelExecutionResult[] = [];

    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];
      const execId = item.executionId!;
      const ref = item.orderRefNo || item.clientOrderNo || item.executionRefNo || String(execId);

      setCancelProgress({
        current: i + 1,
        total: selectedItems.length,
        currentRef: ref,
      });

      try {
        const res = await orderExceptionsService.cancelOrderExecution(execId, remarks);
        const isSuccess = Boolean(res && (res.success || (res as any).status));
        const message = res?.message || (isSuccess ? 'Order execution cancelled successfully' : 'Cancellation failed');

        results.push({
          executionId: execId,
          orderRefNo: ref,
          clientOrderNo: item.clientOrderNo,
          clientName: item.clientName,
          remarks,
          success: isSuccess,
          message,
          timestamp: res?.timestamp || new Date().toISOString(),
        });

        if (isSuccess) {
          // Immediately update local status in search results so the row displays as CANCELLED (15)
          setSearchResults((prev) =>
            prev.map((row) =>
              row.executionId === execId
                ? {
                    ...row,
                    executionStatus: 15,
                    executionStatusName: 'CANCELLED',
                  }
                : row
            )
          );
        }
      } catch (err: any) {
        console.error(`Error cancelling execution #${execId}:`, err);
        const errMsg = err?.response?.data?.message || err?.message || 'Server rejected cancellation request';
        results.push({
          executionId: execId,
          orderRefNo: ref,
          clientOrderNo: item.clientOrderNo,
          clientName: item.clientName,
          remarks,
          success: false,
          message: errMsg,
          timestamp: new Date().toISOString(),
        });
      }

      // Small delay between calls for stability
      if (i < selectedItems.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }

    setIsCancelling(false);
    setCombinedResults(results);
    setShowCombinedResultsModal(true);

    // Remove successfully cancelled orders from selected set
    const successfulIds = new Set(results.filter((r) => r.success).map((r) => r.executionId));
    setSelectedExecutionIds((prev) => {
      const next = new Set(prev);
      successfulIds.forEach((id) => next.delete(id));
      return next;
    });

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.length - successCount;

    if (failCount === 0) {
      toast.success(`Bulk Cancel Finished: All ${successCount} order executions cancelled successfully!`);
    } else if (successCount === 0) {
      toast.error(`Bulk Cancel Finished: All ${failCount} orders failed cancellation.`);
    } else {
      toast.warning(`Bulk Cancel Finished: ${successCount} succeeded, ${failCount} failed.`);
    }
  };

  // Helper for Status Badge
  const getStatusBadge = (statusNum?: number | null, statusName?: string | null) => {
    const s = String(statusName || '').toUpperCase();
    const num = Number(statusNum || 0);

    if (num === 15 || s === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
          <XCircle size={11} className="text-rose-600" />
          <span>CANCELLED (15)</span>
        </span>
      );
    }
    if (num === 4 || s === 'COURIER_ASSIGNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
          <Truck size={11} className="text-purple-600" />
          <span>COURIER_ASSIGNED (4)</span>
        </span>
      );
    }
    if (num === 3 || s === 'STOCK_ASSIGNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <Package size={11} className="text-amber-600" />
          <span>STOCK_ASSIGNED (3)</span>
        </span>
      );
    }
    if (num === 2 || s === 'ACCEPTED' || s === 'ORDER_ACCEPTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
          <CheckCircle2 size={11} className="text-indigo-600" />
          <span>ACCEPTED (2)</span>
        </span>
      );
    }
    if (num >= 7) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
          <CheckCircle2 size={11} className="text-teal-600" />
          <span>{s || `STATUS ${num}`}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
        <span>{s || `STATUS ${num}`}</span>
      </span>
    );
  };

  // Export Combined Results as CSV
  const handleExportResultsCSV = () => {
    if (combinedResults.length === 0) return;

    const headers = ['Order Ref', 'Client Order No', 'Execution ID', 'Client', 'Remarks', 'Status', 'Message', 'Timestamp'];
    const rows = combinedResults.map((r) => [
      `"${r.orderRefNo || ''}"`,
      `"${r.clientOrderNo || ''}"`,
      r.executionId,
      `"${r.clientName || ''}"`,
      `"${(r.remarks || '').replace(/"/g, '""')}"`,
      r.success ? 'SUCCESS' : 'FAILED',
      `"${(r.message || '').replace(/"/g, '""')}"`,
      `"${r.timestamp || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bulk_Cancellation_Results_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  // Copy Combined Summary to clipboard
  const handleCopySummaryText = () => {
    const successCount = combinedResults.filter((r) => r.success).length;
    const failCount = combinedResults.length - successCount;

    let text = `BULK CANCELLATION REPORT\nTotal: ${combinedResults.length} | Success: ${successCount} | Failed: ${failCount}\n\n`;
    combinedResults.forEach((r, idx) => {
      text += `${idx + 1}. [${r.success ? 'SUCCESS' : 'FAILED'}] ${r.orderRefNo} (Exec #${r.executionId}) - ${r.message}\n`;
    });

    navigator.clipboard.writeText(text);
    toast.success('Combined cancellation report copied to clipboard');
  };

  return (
    <div className="space-y-4">
      {/* Search Input Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center font-bold">
              <Search className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 1: Search Order Details via Status Check API (Batch)
              </h2>
              <p className="text-[11px] text-slate-400">
                Bulk search order executions using the Status Check API from{' '}
                <span className="font-mono text-slate-600 dark:text-slate-300">/order/executions/status-check</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer flex items-center gap-1"
            >
              <Sparkles size={12} />
              Load Sample
            </button>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
              POST /order/executions/status-check
            </span>
          </div>
        </div>

        {/* Textarea Input */}
        <div className="space-y-2">
          <div className="relative">
            <textarea
              rows={5}
              value={textareaInput}
              onChange={(e) => setTextareaInput(e.target.value)}
              placeholder="Enter multiple Order Ref Nos, Execution Ref Nos, or Client Order Nos (one per line, comma, or space separated)&#10;e.g.&#10;ZK06369298&#10;ZK06369299&#10;ORD-2026-001"
              className="w-full p-3.5 text-xs font-mono font-medium bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all resize-y"
            />
            {textareaInput && (
              <button
                type="button"
                onClick={() => setTextareaInput('')}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700"
                title="Clear input"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {parsedIdentifiers.length} unique identifier{parsedIdentifiers.length === 1 ? '' : 's'} entered
              </span>
              {parsedIdentifiers.length > 0 && (
                <span className="text-[11px] text-slate-400 font-mono">
                  ({parsedIdentifiers.slice(0, 3).join(', ')}
                  {parsedIdentifiers.length > 3 ? `, +${parsedIdentifiers.length - 3} more` : ''})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setTextareaInput('');
                  setSearchResults([]);
                  setSearchExecuted(false);
                  setSelectedExecutionIds(new Set());
                }}
                disabled={searching || !textareaInput}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-all disabled:opacity-40 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleBatchSearch}
                disabled={searching || parsedIdentifiers.length === 0}
                className="flex-1 sm:flex-initial h-10 px-6 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-40 cursor-pointer"
              >
                {searching ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Checking Status ({parsedIdentifiers.length})...</span>
                  </>
                ) : (
                  <>
                    <Search size={14} />
                    <span>Search Orders ({parsedIdentifiers.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Section */}
      {searchExecuted && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Found</div>
              <div className="text-xl font-black text-slate-800 dark:text-white mt-1">
                {stats.total}{' '}
                <span className="text-xs font-normal text-slate-400">
                  / {searchedIdentifiers.length} searched
                </span>
              </div>
            </div>

            <div
              onClick={() => setStatusFilter(statusFilter === 'ELIGIBLE' ? 'ALL' : 'ELIGIBLE')}
              className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-xs cursor-pointer transition-all ${
                statusFilter === 'ELIGIBLE'
                  ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300'
              }`}
            >
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center justify-between">
                <span>Eligible to Cancel</span>
                <CheckCircle2 size={14} />
              </div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {stats.eligible}
              </div>
            </div>

            <div
              onClick={() => setStatusFilter(statusFilter === 'CANCELLED' ? 'ALL' : 'CANCELLED')}
              className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-xs cursor-pointer transition-all ${
                statusFilter === 'CANCELLED'
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-rose-300'
              }`}
            >
              <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center justify-between">
                <span>Already Cancelled</span>
                <XCircle size={14} />
              </div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
                {stats.cancelled}
              </div>
            </div>

            <div
              onClick={() => setStatusFilter(statusFilter === 'INELIGIBLE' ? 'ALL' : 'INELIGIBLE')}
              className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-xs cursor-pointer transition-all ${
                statusFilter === 'INELIGIBLE'
                  ? 'border-slate-500 ring-2 ring-slate-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                <span>Ineligible / Dispatched</span>
                <AlertTriangle size={14} />
              </div>
              <div className="text-xl font-black text-slate-700 dark:text-slate-300 mt-1">
                {stats.ineligible}
              </div>
            </div>
          </div>

          {/* Table Toolbar & Multi-select Action Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* Local Search Input */}
              <div className="relative flex-1 max-w-md">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={tableFilterQuery}
                  onChange={(e) => setTableFilterQuery(e.target.value)}
                  placeholder="Filter preview rows by order ref, client, product, courier..."
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
                {tableFilterQuery && (
                  <button
                    type="button"
                    onClick={() => setTableFilterQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Status Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    statusFilter === 'ALL'
                      ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 font-bold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  All ({searchResults.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('ELIGIBLE')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    statusFilter === 'ELIGIBLE'
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                  }`}
                >
                  Eligible ({stats.eligible})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('CANCELLED')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    statusFilter === 'CANCELLED'
                      ? 'bg-rose-600 text-white font-bold'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
                  }`}
                >
                  Cancelled ({stats.cancelled})
                </button>
              </div>
            </div>

            {/* Selection Controls and Primary Multi-select Cancel Action Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllEligible}
                  disabled={eligibleInView.length === 0}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 cursor-pointer"
                >
                  Select All Eligible ({eligibleInView.length})
                </button>
                {selectedExecutionIds.size > 0 && (
                  <button
                    type="button"
                    onClick={handleDeselectAll}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 hover:underline cursor-pointer"
                  >
                    Deselect All
                  </button>
                )}
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 ml-1">
                  {selectedExecutionIds.size} of {stats.eligible} eligible order{stats.eligible === 1 ? '' : 's'} selected
                </span>
              </div>

              {/* Cancel Button */}
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                disabled={selectedExecutionIds.size === 0 || isCancelling}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                {isCancelling ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Cancelling ({cancelProgress.current}/{cancelProgress.total})...</span>
                  </>
                ) : (
                  <>
                    <XCircle size={15} />
                    <span>Cancel Selected Orders ({selectedExecutionIds.size})</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Results Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="p-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          eligibleInView.length > 0 &&
                          eligibleInView.every((item) => item.executionId && selectedExecutionIds.has(item.executionId))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            handleSelectAllEligible();
                          } else {
                            handleDeselectAll();
                          }
                        }}
                        disabled={eligibleInView.length === 0}
                        className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        title="Select/Deselect all eligible orders in this view"
                      />
                    </th>
                    <th className="p-3 w-12 text-center">S.No</th>
                    <th className="p-3">Order Identifiers</th>
                    <th className="p-3">Client</th>
                    <th className="p-3">Product / Qty</th>
                    <th className="p-3">Consignee & Destination</th>
                    <th className="p-3">Courier / AWB</th>
                    <th className="p-3 text-center">Execution Status</th>
                    <th className="p-3 text-center">Actionability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
                  {filteredResults.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <AlertTriangle size={24} className="text-slate-300 dark:text-slate-700" />
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            No records match your filter criteria
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Try resetting filters or search query above.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredResults.map((item, index) => {
                      const execId = item.executionId;
                      const eligibility = isOrderEligibleForCancel(item);
                      const isSelected = Boolean(execId && selectedExecutionIds.has(execId));

                      return (
                        <tr
                          key={`${item.executionId || item.orderRefNo || index}-${index}`}
                          className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-rose-50/40 dark:bg-rose-950/20' : ''
                          }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="p-3 text-center">
                            {eligibility.eligible && execId ? (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleRow(execId)}
                                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                              />
                            ) : (
                              <span
                                className="inline-block w-4 h-4 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-not-allowed opacity-50"
                                title={eligibility.reason || 'Cannot select'}
                              />
                            )}
                          </td>

                          {/* S.No */}
                          <td className="p-3 text-center text-slate-400 font-mono text-[11px]">
                            {index + 1}
                          </td>

                          {/* Order Identifiers */}
                          <td className="p-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-slate-900 dark:text-white">
                                  {item.orderRefNo || item.clientOrderNo || 'N/A'}
                                </span>
                                {item.orderRefNo && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item.orderRefNo!)}
                                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    title="Copy Order Ref No"
                                  >
                                    {copiedId === item.orderRefNo ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                  </button>
                                )}
                              </div>

                              {item.clientOrderNo && item.clientOrderNo !== item.orderRefNo && (
                                <div className="text-[11px] text-slate-500 font-mono">
                                  Client No: {item.clientOrderNo}
                                </div>
                              )}

                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                                {execId ? (
                                  <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-700 dark:text-slate-300 font-semibold">
                                    Exec #{execId}
                                  </span>
                                ) : (
                                  <span className="text-amber-600">No Exec ID</span>
                                )}
                                {item.executionRefNo && <span>({item.executionRefNo})</span>}
                              </div>
                            </div>
                          </td>

                          {/* Client */}
                          <td className="p-3">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.clientName || 'N/A'}
                            </div>
                            {item.businessUnitName && (
                              <div className="text-[10px] text-slate-400">
                                BU: {item.businessUnitName}
                              </div>
                            )}
                          </td>

                          {/* Product / Qty */}
                          <td className="p-3 max-w-[220px]">
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate" title={item.productName || ''}>
                              {item.productName || item.clientProductName || 'N/A'}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono mt-0.5">
                              {item.productCode && <span>SKU: {item.productCode}</span>}
                              <span className="font-bold text-slate-700 dark:text-slate-300">
                                Qty: {item.quantity ?? item.executionQty ?? 1}
                              </span>
                            </div>
                          </td>

                          {/* Consignee & Destination */}
                          <td className="p-3">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {[item.customerFirstName, item.customerLastName].filter(Boolean).join(' ') || 'Consignee'}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {[item.city, item.state, item.pincode].filter(Boolean).join(', ') || 'N/A'}
                            </div>
                          </td>

                          {/* Courier / AWB */}
                          <td className="p-3">
                            {item.courierName ? (
                              <div className="space-y-0.5">
                                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                  <Truck size={12} className="text-purple-600 shrink-0" />
                                  <span>{item.courierName}</span>
                                </div>
                                {item.awbNumber ? (
                                  <div className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                                    AWB: {item.awbNumber}
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-slate-400">AWB Not Assigned</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 text-[11px]">No Courier</span>
                            )}
                          </td>

                          {/* Execution Status Badge */}
                          <td className="p-3 text-center">
                            {getStatusBadge(item.executionStatus, item.executionStatusName)}
                          </td>

                          {/* Actionability Badge */}
                          <td className="p-3 text-center">
                            {eligibility.eligible ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                <Check size={11} />
                                Eligible
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                                {eligibility.reason}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 rounded-2xl">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Confirm Bulk Order Cancellation
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  You are about to cancel {selectedItems.length} selected order execution(s)
                </p>
              </div>
            </div>

            <div className="bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-2xl p-3.5 text-xs text-rose-800 dark:text-rose-300 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck size={14} />
                <span>Automatic Execution Revocation Effects:</span>
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-rose-700 dark:text-rose-400">
                <li>Reserved stock will be released back into available inventory.</li>
                <li>Assigned courier allocation and waybill references will be deactivated.</li>
                <li>The cancel API will be submitted sequentially for each order.</li>
              </ul>
            </div>

            {/* Cancellation Remarks selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Cancellation Remarks <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedReason}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedReason(val);
                  setBulkRemarks(val === 'Custom Reason' ? '' : val);
                }}
                className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={bulkRemarks}
                onChange={(e) => {
                  const val = e.target.value;
                  setBulkRemarks(val);
                  setSelectedReason(CANCEL_REASONS.includes(val) && val !== 'Custom Reason' ? val : 'Custom Reason');
                }}
                placeholder="Enter cancellation remarks (e.g. Cancelled on customer request)..."
                className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20 mt-1.5"
              />
            </div>

            {/* Selected Orders Preview List */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Selected Orders ({selectedItems.length}):</span>
                <span className="font-mono text-[10px] text-slate-400">
                  Execution IDs: {selectedItems.map((s) => s.executionId).slice(0, 5).join(', ')}
                  {selectedItems.length > 5 ? ` +${selectedItems.length - 5} more` : ''}
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto scrollbar-thin border border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50 dark:bg-slate-800/50 space-y-1">
                {selectedItems.map((item, i) => (
                  <div
                    key={item.executionId || i}
                    className="flex items-center justify-between text-[11px] p-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800"
                  >
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {item.orderRefNo || item.clientOrderNo || `Exec #${item.executionId}`}
                    </span>
                    <span className="text-slate-500 text-[10px]">
                      {item.clientName || 'N/A'} &bull; Exec #{item.executionId}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleExecuteBulkCancel}
                disabled={!bulkRemarks.trim()}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                <XCircle size={14} />
                <span>Confirm & Cancel ({selectedItems.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Progress Overlay (Active during execution) */}
      {isCancelling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mx-auto">
              <RefreshCw size={24} className="animate-spin" />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Processing Bulk Cancellations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Calling cancellation API sequentially (1 by 1)...
              </p>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-600 transition-all duration-300 rounded-full"
                  style={{
                    width: `${cancelProgress.total > 0 ? (cancelProgress.current / cancelProgress.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="flex justify-between items-center text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span>
                  Order {cancelProgress.current} of {cancelProgress.total}
                </span>
                <span>
                  {cancelProgress.total > 0
                    ? Math.round((cancelProgress.current / cancelProgress.total) * 100)
                    : 0}
                  %
                </span>
              </div>
            </div>

            {cancelProgress.currentRef && (
              <div className="font-mono text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl border border-slate-200 dark:border-slate-700/60 truncate">
                Processing: <strong className="text-slate-800 dark:text-slate-200">{cancelProgress.currentRef}</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Combined Results Summary Modal */}
      {showCombinedResultsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-3xl w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
                  <CheckCircle2 size={22} className="text-rose-600" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    Bulk Cancellation Execution Summary
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Combined response from individual cancellation API executions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCombinedResultsModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Summary Metrics Bar */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-center">
                <div className="text-[10px] font-bold text-slate-400 uppercase">Total Executed</div>
                <div className="text-lg font-black text-slate-800 dark:text-white mt-0.5">
                  {combinedResults.length}
                </div>
              </div>

              <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/40 text-center">
                <div className="text-[10px] font-bold text-emerald-600 uppercase">Successful</div>
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {combinedResults.filter((r) => r.success).length}
                </div>
              </div>

              <div className="bg-rose-50 dark:bg-rose-950/30 p-3 rounded-2xl border border-rose-200 dark:border-rose-900/40 text-center">
                <div className="text-[10px] font-bold text-rose-600 uppercase">Failed</div>
                <div className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5">
                  {combinedResults.filter((r) => !r.success).length}
                </div>
              </div>
            </div>

            {/* Combined Results Table */}
            <div className="flex-1 overflow-y-auto scrollbar-thin border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden min-h-[220px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 z-10">
                    <th className="p-3 w-10 text-center">#</th>
                    <th className="p-3">Order Ref No</th>
                    <th className="p-3">Execution ID</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3">API Response Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {combinedResults.map((result, idx) => (
                    <tr
                      key={`${result.executionId}-${idx}`}
                      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 ${
                        !result.success ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                      }`}
                    >
                      <td className="p-3 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                      <td className="p-3 font-mono font-bold text-slate-900 dark:text-white">
                        {result.orderRefNo}
                      </td>
                      <td className="p-3 font-mono text-slate-600 dark:text-slate-400">
                        #{result.executionId}
                      </td>
                      <td className="p-3 text-center">
                        {result.success ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 size={11} className="text-emerald-600" />
                            SUCCESS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300">
                            <XCircle size={11} className="text-rose-600" />
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`text-xs ${
                            result.success
                              ? 'text-slate-700 dark:text-slate-300'
                              : 'text-rose-600 dark:text-rose-400 font-semibold'
                          }`}
                        >
                          {result.message}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleCopySummaryText}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <Copy size={13} />
                  <span>Copy Report</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportResultsCSV}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet size={13} />
                  <span>Export CSV</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowCombinedResultsModal(false)}
                className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Close & View Table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
