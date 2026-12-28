'use client';

import React, { useState, useMemo } from 'react';
import {
  RotateCcw,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Package,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Boxes,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import { StockReleaseResponseDto } from '@/types/preorder';
import { preorderService } from '@/services/preorder.service';

interface ReleaseResultRow {
  executionRefNo: string;
  executionId?: number;
  success: boolean;
  message?: string;
}

export default function PreorderReleaseClient() {
  // 1. Text Area Input State
  const [rawExecutionRefs, setRawExecutionRefs] = useState<string>('');
  const [isInputCollapsed, setIsInputCollapsed] = useState<boolean>(false);

  // 2. Submission & Release States
  const [releasing, setReleasing] = useState<boolean>(false);
  const [releaseResult, setReleaseResult] = useState<StockReleaseResponseDto['data'] | null>(null);
  const [resultRows, setResultRows] = useState<ReleaseResultRow[]>([]);
  const [error, setError] = useState<string>('');

  // 3. Filter & Search States for Response Table
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL');
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // 4. Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(15);

  // Parse reference numbers from textarea (splits by newlines, commas, or spaces)
  const parsedRefNos = useMemo(() => {
    const list = rawExecutionRefs
      .split(/[\n,\r\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(list));
  }, [rawExecutionRefs]);

  // Handle Copy to Clipboard
  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRef(text);
    toast.success(`Copied ${text}`);
    setTimeout(() => setCopiedRef(null), 2000);
  };

  // Submit Release Pre-Order API
  const handleReleasePreorder = async () => {
    if (parsedRefNos.length === 0) {
      toast.error('Please enter at least one Execution Reference Number to release.');
      return;
    }

    setReleasing(true);
    setError('');
    setCurrentPage(1);

    try {
      const res = await preorderService.releasePreorder(parsedRefNos);
      if (res && (res.status || res.success || res.data)) {
        const data = res.data;
        setReleaseResult(data || null);

        // Build result rows from response
        const rows: ReleaseResultRow[] = [];

        if (data?.successExecutionRefNos && data.successExecutionRefNos.length > 0) {
          data.successExecutionRefNos.forEach((ref, idx) => {
            rows.push({
              executionRefNo: ref,
              executionId: data.successExecutionIds?.[idx],
              success: true,
              message:
                'Pre-order reservation released. Physical/notional allocation cleared and order reverted to ACCEPTED (2).',
            });
          });
        } else if (data?.successExecutionIds && data.successExecutionIds.length > 0) {
          data.successExecutionIds.forEach((id) => {
            rows.push({
              executionRefNo: `ID #${id}`,
              executionId: id,
              success: true,
              message:
                'Pre-order reservation released. Physical/notional allocation cleared and order reverted to ACCEPTED (2).',
            });
          });
        }

        if (data?.failures && data.failures.length > 0) {
          data.failures.forEach((f) => {
            rows.push({
              executionRefNo: f.executionRefNo || (f.executionId ? `ID #${f.executionId}` : '-'),
              executionId: f.executionId,
              success: false,
              message: f.reason || 'Failed to release pre-order reservation.',
            });
          });
        }

        setResultRows(rows);

        if (rows.length > 0) {
          setIsInputCollapsed(true);
        }

        toast.success(
          res.message ||
            `Pre-order release completed: ${data?.successCount || 0} released, ${data?.failureCount || 0} failed.`
        );
      } else {
        toast.error(res?.message || 'Pre-order stock release returned unexpected response.');
      }
    } catch (err: any) {
      console.error('Preorder release error:', err);
      const msg =
        err.response?.data?.message || err.message || 'Failed to release pre-order stock.';
      setError(msg);
      toast.error(msg);
    } finally {
      setReleasing(false);
    }
  };

  // Reset Input & Results
  const handleClear = () => {
    setRawExecutionRefs('');
    setReleaseResult(null);
    setResultRows([]);
    setError('');
    setIsInputCollapsed(false);
    setCurrentPage(1);
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  // Filtered Rows for Display
  const filteredRows = useMemo(() => {
    return resultRows.filter((row) => {
      // Status Filter
      if (statusFilter === 'SUCCESS' && !row.success) return false;
      if (statusFilter === 'FAILED' && row.success) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const refMatch = row.executionRefNo.toLowerCase().includes(q);
        const idMatch = row.executionId ? String(row.executionId).includes(q) : false;
        const msgMatch = row.message?.toLowerCase().includes(q) ?? false;
        return refMatch || idMatch || msgMatch;
      }

      return true;
    });
  }, [resultRows, statusFilter, searchQuery]);

  // Paginated Rows
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRows.slice(start, start + itemsPerPage);
  }, [filteredRows, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));

  // Stats
  const stats = useMemo(() => {
    const totalCount = releaseResult
      ? (releaseResult.successCount || 0) + (releaseResult.failureCount || 0)
      : resultRows.length;
    const successCount = releaseResult?.successCount ?? resultRows.filter((r) => r.success).length;
    const failureCount = releaseResult?.failureCount ?? resultRows.filter((r) => !r.success).length;

    return {
      totalCount,
      successCount,
      failureCount,
    };
  }, [releaseResult, resultRows]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-3 overflow-hidden font-sans">
      {/* 1. TEXT AREA INPUT CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw size={18} className="text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Release Pre-Order by Execution Reference Numbers
            </span>
            <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-900/40">
              Revert to ACCEPTED (2)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {parsedRefNos.length} {parsedRefNos.length === 1 ? 'ref' : 'refs'} entered
            </span>

            {resultRows.length > 0 && (
              <button
                type="button"
                onClick={() => setIsInputCollapsed(!isInputCollapsed)}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {isInputCollapsed ? (
                  <>
                    <ChevronDown size={14} /> Show Text Area
                  </>
                ) : (
                  <>
                    <ChevronUp size={14} /> Collapse
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {!isInputCollapsed && (
          <div className="space-y-3 pt-1">
            <div className="relative">
              <textarea
                rows={3}
                value={rawExecutionRefs}
                onChange={(e) => setRawExecutionRefs(e.target.value)}
                placeholder="Enter or paste Execution Reference Numbers (one per line, comma or space separated)&#10;e.g.&#10;ZK03369060-165009538-P1&#10;ZK03369040-165009541-P1"
                className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                Releases notional stock allocation and transitions orders back to ACCEPTED (2) for
                re-assignment or modification.
              </p>

              <div className="flex items-center gap-2">
                {rawExecutionRefs.trim() && (
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={releasing}
                    className="flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <X size={13} /> Clear
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleReleasePreorder}
                  disabled={releasing || parsedRefNos.length === 0}
                  className="flex items-center gap-1.5 h-8 px-4 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl shadow-xs transition-all hover:shadow cursor-pointer"
                >
                  {releasing ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      Releasing...
                    </>
                  ) : (
                    <>
                      <RotateCcw size={13} />
                      Update Release Pre-Order
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. INLINE SUMMARY STATISTICS BAR (Theme design matching /admin/stock/reports/current-status) */}
        {resultRows.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              {/* Stat 1: Total Processed */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Total Processed:
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {stats.totalCount}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 2: Released Successfully */}
              <div className="flex items-center gap-1.5 shrink-0">
                <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Released Successfully:
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {stats.successCount} units
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 3: Failed */}
              <div className="flex items-center gap-1.5 shrink-0">
                <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Failed to Release:
                </span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {stats.failureCount} units
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. TOOLBAR (Filter tabs, Search) */}
      {resultRows.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All ({resultRows.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('SUCCESS');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'SUCCESS'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <CheckCircle2 size={12} />
                Released ({stats.successCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('FAILED');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'FAILED'
                    ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <XCircle size={12} />
                Failed ({stats.failureCount})
              </button>
            </div>

            {/* In-table Search */}
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search Execution Ref, ID, Result..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-8 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>
      )}

      {/* 4. MAIN RESPONSE RESULTS TABLE */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {releasing ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-2">
            <Loader2 size={32} className="animate-spin text-blue-500 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Releasing pre-order reservations...
            </p>
            <p className="text-xs text-slate-400">
              Clearing allocations and transitioning orders back to ACCEPTED (2)
            </p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <AlertCircle size={32} className="text-rose-500 mb-2" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{error}</p>
            <button
              onClick={handleReleasePreorder}
              className="mt-3 px-4 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-xl cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : resultRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 px-4 text-center">
            <Package size={42} className="text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No Pre-Orders Released Yet
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Enter or paste Execution Reference Numbers in the text area above and click{' '}
              <strong className="text-blue-600 dark:text-blue-400">Update Release Pre-Order</strong>{' '}
              to release reservations and view the results below.
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 px-4 text-center">
            <Filter size={32} className="text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No matching records found
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Adjust your search query or status filter to see items.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-auto scrollbar-thin">
            <table className="w-full text-left border-collapse table-fixed min-w-[750px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider">
                  <th className="w-36 py-3 px-3 text-center">Release Status</th>
                  <th className="w-64 py-3 px-3">Execution Ref No</th>
                  <th className="w-36 py-3 px-3 text-center">Execution ID</th>
                  <th className="py-3 px-3">Release Outcome / Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {paginatedRows.map((row, idx) => (
                  <tr
                    key={row.executionRefNo + idx}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
                      row.success
                        ? 'bg-emerald-50/10 dark:bg-emerald-950/5'
                        : 'bg-rose-50/20 dark:bg-rose-950/10'
                    }`}
                  >
                    {/* Status Badge */}
                    <td className="py-3 px-3 text-center">
                      {row.success ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 size={12} />
                          Released
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                          <XCircle size={12} />
                          Failed
                        </span>
                      )}
                    </td>

                    {/* Execution Ref No */}
                    <td className="py-3 px-3 font-mono">
                      <div className="flex items-center gap-1">
                        <span className="font-bold text-blue-600 dark:text-blue-400 truncate">
                          {row.executionRefNo}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(row.executionRefNo)}
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded shrink-0 cursor-pointer"
                          title="Copy Ref No"
                        >
                          {copiedRef === row.executionRefNo ? (
                            <Check size={11} className="text-emerald-500" />
                          ) : (
                            <Copy size={11} />
                          )}
                        </button>
                      </div>
                    </td>

                    {/* Execution ID */}
                    <td className="py-3 px-3 text-center font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {row.executionId ? `#${row.executionId}` : '-'}
                    </td>

                    {/* Message / Outcome */}
                    <td className="py-3 px-3">
                      <span
                        className={`block text-xs ${
                          row.success
                            ? 'text-slate-600 dark:text-slate-300'
                            : 'text-rose-600 dark:text-rose-400 font-medium'
                        }`}
                      >
                        {row.message}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. PAGINATION FOOTER */}
        {!releasing && !error && filteredRows.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0">
            <div className="text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * itemsPerPage + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * itemsPerPage, filteredRows.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {filteredRows.length}
              </span>{' '}
              items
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
                  <option value={100}>100</option>
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-2 font-semibold">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
