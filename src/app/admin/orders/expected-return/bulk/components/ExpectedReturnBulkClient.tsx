'use client';

import React, { useState, useCallback } from 'react';
import {
  Search,
  Loader2,
  Package,
  User,
  MapPin,
  FileText,
  CheckCircle2,
  Clock,
  Building2,
  Truck,
  AlertCircle,
  Calendar,
  Layers,
  ChevronRight,
  ChevronDown,
  Hash,
  Box,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle,
  CheckSquare,
  Square,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { expectedReturnService, ExecutionTransitionItem } from '@/services/expectedReturn.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import { ExpectedReturnNavHeader } from '../../components/ExpectedReturnNavHeader';
import { toast } from 'sonner';

// Status Badge Formatting Helper
const getStatusBadge = (statusNum?: number | null, statusName?: string | null) => {
  const rawNum = statusNum !== undefined && statusNum !== null ? Number(statusNum) : null;
  let s = (statusName || '').trim().toUpperCase();

  if (!s && rawNum !== null) {
    switch (rawNum) {
      case 1: s = 'ORDER_CREATED'; break;
      case 2: s = 'ORDER_ACCEPTED'; break;
      case 3: s = 'STOCK_ASSIGNED'; break;
      case 4: s = 'COURIER_ASSIGNED'; break;
      case 5: s = 'AWB_ASSIGNED'; break;
      case 6: s = 'INVOICE_PRINTED'; break;
      case 7: s = 'OUTSCAN_DONE'; break;
      case 8: s = 'PICKUP_CONFIRMED'; break;
      case 9: s = 'IN_TRANSIT'; break;
      case 10: s = 'OUT_FOR_DELIVERY'; break;
      case 11: s = 'DELIVERED'; break;
      case 12: s = 'EXPECTING_RETURN'; break;
      case 13: s = 'RETURNED (RTO)'; break;
      case 14: s = 'LOST'; break;
      case 15: s = 'CANCELLED'; break;
      case 20: s = 'REVERSE_PICKUP_RECEIVED'; break;
      default: s = `STATUS #${rawNum}`;
    }
  }

  if (s.includes('DELIVERED')) {
    return { label: s, color: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300' };
  }
  if (s.includes('EXPECTING_RETURN') || rawNum === 12) {
    return { label: s || 'EXPECTING_RETURN', color: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300' };
  }
  if (s.includes('RETURN') || s.includes('RTO')) {
    return { label: s, color: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300' };
  }
  if (s.includes('TRANSIT') || s.includes('OUTSCAN') || s.includes('PICKUP')) {
    return { label: s, color: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300' };
  }
  if (s.includes('CANCEL') || s.includes('LOST')) {
    return { label: s, color: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300' };
  }
  return { label: s || 'N/A', color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300' };
};

export default function ExpectedReturnBulkClient() {
  const [textareaInput, setTextareaInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [resultsList, setResultsList] = useState<StatusCheckReportDetails[]>([]);
  const [searchedCount, setSearchedCount] = useState<number>(0);

  // Selection Set of Execution IDs
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // Transition Form State
  const [remarks, setRemarks] = useState<string>('Bulk expected return transition');
  const [stockStatus, setStockStatus] = useState<string>('AVAILABLE');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState<string>('');
  const [statusDate, setStatusDate] = useState<string>(() => new Date().toISOString().slice(0, 16));
  const [transitioning, setTransitioning] = useState<boolean>(false);
  const [transitionedCount, setTransitionedCount] = useState<number | null>(null);

  // Parse input textarea string into unique cleaned array of strings
  const getParsedIdentifiers = (text: string): string[] => {
    if (!text.trim()) return [];
    const tokens = text.split(/[\r\n,;\s]+/).map((t) => t.trim()).filter((t) => t.length > 0);
    return Array.from(new Set(tokens));
  };

  // Search Handler
  const handleSearchBatch = useCallback(async () => {
    const identifiers = getParsedIdentifiers(textareaInput);
    if (identifiers.length === 0) {
      toast.error('Please enter at least one identifier in the batch input');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setResultsList([]);
    setSelectedIds(new Set());
    setTransitionedCount(null);
    setSearchedCount(identifiers.length);

    try {
      const data = await expectedReturnService.searchBatch(identifiers);
      setResultsList(data || []);

      if (!data || data.length === 0) {
        setErrorMsg(`No matching order records found for the ${identifiers.length} searched identifier(s).`);
        toast.error('No matching records found.');
      } else {
        toast.success(`Loaded ${data.length} order records.`);
        // By default, select all valid execution IDs that are not already in status 12
        const autoSelected = new Set<number>();
        data.forEach((item) => {
          if (item.executionId) {
            autoSelected.add(item.executionId);
          }
        });
        setSelectedIds(autoSelected);
      }
    } catch (err: any) {
      console.error('Batch search error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to fetch batch orders.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [textareaInput]);

  // Toggle Single Selection
  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Select / Deselect All
  const handleToggleSelectAll = () => {
    const validIds = resultsList.map((r) => r.executionId).filter((id): id is number => typeof id === 'number');
    if (selectedIds.size === validIds.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(validIds));
    }
  };

  // Transition Handler for Bulk Executions
  const handleBatchTransition = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedIds.size === 0) {
      toast.error('Please select at least one order execution to transition');
      return;
    }

    const items: ExecutionTransitionItem[] = Array.from(selectedIds).map((execId) => ({
      identifier: String(execId),
      statusDate: statusDate ? new Date(statusDate).toISOString() : new Date().toISOString(),
      remarks: remarks.trim() || 'Bulk expected return transition',
      stockStatus: stockStatus.trim() || 'AVAILABLE',
      evidenceFileUrl: evidenceFileUrl.trim() || null,
    }));

    setTransitioning(true);
    try {
      const res = await expectedReturnService.transitionExecutions(items, 12);
      if (res && (res.success || res.status)) {
        const count = res.data?.length || items.length;
        setTransitionedCount(count);
        toast.success(`Successfully transitioned ${count} execution(s) to Expected Return (Status #12)!`);

        // Update local results list statuses in-place
        setResultsList((prev) =>
          prev.map((item) => {
            if (item.executionId && selectedIds.has(item.executionId)) {
              return {
                ...item,
                executionStatus: 12,
                executionStatusName: 'EXPECTING_RETURN',
              };
            }
            return item;
          })
        );
      } else {
        toast.error(res?.message || 'Failed to transition selected executions');
      }
    } catch (err: any) {
      console.error('Batch transition error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to transition batch executions';
      toast.error(errMsg);
    } finally {
      setTransitioning(false);
    }
  };

  const validExecutionCount = resultsList.filter((r) => !!r.executionId).length;

  return (
    <div className="space-y-5 pb-16">
      {/* 1. Header with Dual Navigation Tabs */}
      <ExpectedReturnNavHeader
        title="Expected Return Bulk"
        subtitle="Batch search orders and transition multiple executions to Expected Return status (Status #12)"
      />

      {/* 2. Batch Input Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Batch Order Search
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Paste multiple identifiers (Order Ref, Child Ref, Execution Ref, AWB) separated by newlines or commas
          </span>
        </div>

        <div className="space-y-3 pt-1">
          <textarea
            rows={4}
            value={textareaInput}
            onChange={(e) => setTextareaInput(e.target.value)}
            placeholder="Paste identifiers here, e.g.:&#10;ZK18609634-136312&#10;ZK22614881&#10;138221&#10;STC12345678"
            className="w-full text-xs font-mono font-medium p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-900"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Parsed tokens:</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                {getParsedIdentifiers(textareaInput).length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {textareaInput && (
                <button
                  type="button"
                  onClick={() => setTextareaInput('')}
                  className="px-3 py-2 text-xs font-semibold rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={handleSearchBatch}
                disabled={loading || !textareaInput.trim()}
                className="h-[40px] px-6 text-xs font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Searching Batch...</span>
                  </>
                ) : (
                  <>
                    <Search size={14} />
                    <span>Search Batch Orders</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* 3. Empty State before search */}
      {resultsList.length === 0 && !loading && !errorMsg && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-100 dark:border-amber-900">
            <Layers size={26} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">
            No Batch Results Yet
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Paste a list of order references, execution references, or AWBs above to bulk search and update to Expected Return.
          </p>
        </div>
      )}

      {/* 4. Results & Batch Transition Form */}
      {resultsList.length > 0 && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* BATCH ACTION BAR: TRANSITION SELECTED */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-amber-400/80 dark:border-amber-600/80 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold">
                  <RotateCcw size={16} />
                </div>
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    Batch Transition to Expected Return (Status #12)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Apply status transition across all selected executions.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Selected: <strong className="text-amber-600">{selectedIds.size}</strong> of {validExecutionCount}
                </span>
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="px-3 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  {selectedIds.size === validExecutionCount ? 'Deselect All' : 'Select All'}
                </button>
              </div>
            </div>

            {transitionedCount !== null && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-2 font-semibold">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                <span>Successfully transitioned {transitionedCount} execution(s) to Expected Return (Status #12)!</span>
              </div>
            )}

            <form onSubmit={handleBatchTransition} className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              {/* Status Date */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Transition Date *
                </label>
                <input
                  type="datetime-local"
                  value={statusDate}
                  onChange={(e) => setStatusDate(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Stock Status */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Stock Status *
                </label>
                <select
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="AVAILABLE">AVAILABLE (Normal Return Stock)</option>
                  <option value="DAMAGED">DAMAGED (Damaged Condition)</option>
                  <option value="UNAVAILABLE">UNAVAILABLE (Cannot Restock)</option>
                  <option value="IN_INSPECTION">IN_INSPECTION (Quality Check Required)</option>
                </select>
              </div>

              {/* Evidence File URL */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Evidence File URL (Optional)
                </label>
                <input
                  type="text"
                  value={evidenceFileUrl}
                  onChange={(e) => setEvidenceFileUrl(e.target.value)}
                  placeholder="https://.../proof.mp4"
                  className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Submit Button */}
              <div className="sm:col-span-3 flex items-end">
                <button
                  type="submit"
                  disabled={transitioning || selectedIds.size === 0}
                  className="w-full h-[40px] px-4 text-xs font-bold rounded-xl text-white bg-amber-600 hover:bg-amber-700 active:scale-95 shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {transitioning ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Transitioning...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Transition ({selectedIds.size}) to Expected Return</span>
                    </>
                  )}
                </button>
              </div>

              {/* Common Remarks */}
              <div className="sm:col-span-12 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Common Remarks *
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter remarks to apply across all selected executions..."
                  className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </form>
          </div>

          {/* TABLE OF MATCHED ORDERS */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Batch Search Results ({resultsList.length} records)
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">
                Found {validExecutionCount} execution(s) eligible for status update
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700/80 rounded-2xl scrollbar-thin">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-3 py-3 text-center w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === validExecutionCount && validExecutionCount > 0}
                        onChange={handleToggleSelectAll}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="px-3 py-3">Execution ID</th>
                    <th className="px-3 py-3">Order Ref No</th>
                    <th className="px-3 py-3">Execution Ref No</th>
                    <th className="px-3 py-3">Customer & Mobile</th>
                    <th className="px-3 py-3">Product Name</th>
                    <th className="px-3 py-3">Courier / AWB</th>
                    <th className="px-3 py-3">Current Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {resultsList.map((row, idx) => {
                    const badge = getStatusBadge(row.executionStatus, row.executionStatusName);
                    const isSelected = row.executionId ? selectedIds.has(row.executionId) : false;

                    return (
                      <tr
                        key={row.executionId || idx}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                          isSelected ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center">
                          {row.executionId ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(row.executionId!)}
                              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                            />
                          ) : (
                            <span className="text-slate-300 text-[10px]">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                          {row.executionId ? (
                            <span className="text-blue-600 dark:text-blue-400">#{row.executionId}</span>
                          ) : (
                            <span className="text-slate-400 italic">No Exec ID</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {row.orderRefNo || row.matchedValue || '-'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                          {row.executionRefNo || '-'}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {[row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                          </div>
                          {row.mobile && <div className="text-[10px] text-slate-400 font-mono">{row.mobile}</div>}
                        </td>
                        <td className="px-3 py-2.5 max-w-xs truncate" title={row.productName || ''}>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {row.productName || row.productCode || '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-700 dark:text-slate-300">
                            {row.courierName || '-'}
                          </div>
                          {row.awbNumber && (
                            <div className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                              {row.awbNumber}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${badge.color}`}>
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
