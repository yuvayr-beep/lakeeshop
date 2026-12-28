'use client';

import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Boxes,
  Search,
  Loader2,
  Package,
  Layers,
  CheckCircle2,
  AlertCircle,
  X,
  Sparkles,
  Trash2,
  RefreshCw,
  ArrowRight,
  ShieldAlert,
  Building2,
  ExternalLink,
} from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { statusCheckBatchService } from '@/services/statusCheckBatch.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import {
  releaseStockService,
  ReleaseStockResponse,
} from '@/services/releaseStock.service';
import { toast } from 'sonner';

export type ReleaseStockType = 'standard' | 'external-supplier' | 'ecommerce-direct';

interface ReleaseStockClientProps {
  type: ReleaseStockType;
  title: string;
  subtitle: string;
  sampleRefNos: string[];
}

const TABS = [
  {
    type: 'standard',
    name: 'Standard Release',
    href: '/admin/orders/release-stock/standard',
    desc: 'Warehouse stock release and inventory restoration',
  },
  {
    type: 'external-supplier',
    name: 'External Supplier Release',
    href: '/admin/orders/release-stock/external-supplier',
    desc: 'Release external vendor & supplier assigned stock',
  },
  {
    type: 'ecommerce-direct',
    name: 'Ecommerce Release',
    href: '/admin/orders/release-stock/ecommerce-direct',
    desc: 'Release direct e-commerce fulfillment stock',
  },
];

export const ReleaseStockClient: React.FC<ReleaseStockClientProps> = ({
  type,
  title,
  subtitle,
  sampleRefNos,
}) => {
  const pathname = usePathname();

  // Input state
  const [textareaInput, setTextareaInput] = useState<string>('');
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [ordersList, setOrdersList] = useState<StatusCheckReportDetails[]>([]);
  const [searchedCount, setSearchedCount] = useState<number>(0);

  // Selection state
  const [selectedRefNos, setSelectedRefNos] = useState<Set<string>>(new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);

  // Filter state
  const [tableFilterQuery, setTableFilterQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Release action state
  const [releasing, setReleasing] = useState<boolean>(false);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [releaseResult, setReleaseResult] = useState<ReleaseStockResponse | null>(null);
  const [releasedStatusMap, setReleasedStatusMap] = useState<
    Record<string, { success: boolean; reason?: string }>
  >({});

  // Parse input textarea string into unique cleaned array of strings
  const getParsedIdentifiers = useCallback((text: string): string[] => {
    if (!text.trim()) return [];
    const tokens = text
      .split(/[\r\n,;\s]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    return Array.from(new Set(tokens));
  }, []);

  const parsedInputCount = useMemo(
    () => getParsedIdentifiers(textareaInput).length,
    [textareaInput, getParsedIdentifiers]
  );

  // Status Check Fetcher
  const handleFetchOrders = async (overrideText?: string) => {
    const raw = overrideText !== undefined ? overrideText : textareaInput;
    const identifiers = getParsedIdentifiers(raw);

    if (identifiers.length === 0) {
      toast.error('Please enter at least one reference identifier.');
      return;
    }

    setLoadingOrders(true);
    setSearchedCount(identifiers.length);
    setSelectedRefNos(new Set());

    try {
      const data = await statusCheckBatchService.postBatchStatusCheck(identifiers);
      setOrdersList(data || []);

      if (!data || data.length === 0) {
        toast.warning('No matching order execution records found.');
      } else {
        toast.success(`Found ${data.length} order execution records.`);
        // Auto-select executions that have a valid executionRefNo
        const initialSelected = new Set<string>();
        data.forEach((item) => {
          if (item.executionRefNo) {
            initialSelected.add(item.executionRefNo);
          }
        });
        setSelectedRefNos(initialSelected);
      }
    } catch (err: any) {
      console.error('Fetch orders error:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to fetch order details.'
      );
      setOrdersList([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  // Client-side Filtered Table List
  const filteredOrders = useMemo(() => {
    return ordersList.filter((item) => {
      // 1. Status Filter
      if (statusFilter !== 'ALL') {
        const itemStatus = (item.executionStatusName || '').toUpperCase();
        if (itemStatus !== statusFilter) return false;
      }

      // 2. Query search
      if (!tableFilterQuery.trim()) return true;
      const q = tableFilterQuery.toLowerCase().trim();
      const searchable = [
        item.executionRefNo,
        item.clientOrderNo,
        item.orderRefNo,
        item.clientName,
        item.productCode,
        item.productName,
        item.courierName,
        item.awbNumber,
        item.customerFirstName,
        item.customerLastName,
        item.city,
        item.executionStatusName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(q);
    });
  }, [ordersList, tableFilterQuery, statusFilter]);

  // Derived Selection Properties
  const selectableItems = useMemo(() => {
    return filteredOrders.filter((item) => Boolean(item.executionRefNo));
  }, [filteredOrders]);

  const isAllSelected = useMemo(() => {
    return (
      selectableItems.length > 0 &&
      selectableItems.every((item) => selectedRefNos.has(item.executionRefNo!))
    );
  }, [selectableItems, selectedRefNos]);

  const isSomeSelected = useMemo(() => {
    return (
      selectableItems.some((item) => selectedRefNos.has(item.executionRefNo!)) &&
      !isAllSelected
    );
  }, [selectableItems, selectedRefNos, isAllSelected]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isSomeSelected;
    }
  }, [isSomeSelected]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedRefNos(new Set());
    } else {
      const next = new Set(selectedRefNos);
      selectableItems.forEach((item) => {
        if (item.executionRefNo) {
          next.add(item.executionRefNo);
        }
      });
      setSelectedRefNos(next);
    }
  };

  const handleToggleRow = (refNo?: string | null) => {
    if (!refNo) return;
    const next = new Set(selectedRefNos);
    if (next.has(refNo)) {
      next.delete(refNo);
    } else {
      next.add(refNo);
    }
    setSelectedRefNos(next);
  };

  // Release Stock Action Trigger (Directly calls API and presents counts)
  const handleExecuteRelease = async () => {
    const refNosToRelease = Array.from(selectedRefNos);
    if (refNosToRelease.length === 0) {
      toast.warning('Please select at least one execution reference to release.');
      return;
    }

    setReleasing(true);
    const toastId = toast.loading(
      `Releasing stock for ${refNosToRelease.length} order execution(s)...`
    );

    try {
      let res: ReleaseStockResponse;
      if (type === 'standard') {
        res = await releaseStockService.releaseStandard(refNosToRelease);
      } else if (type === 'external-supplier') {
        res = await releaseStockService.releaseExternalSupplier(refNosToRelease);
      } else {
        res = await releaseStockService.releaseEcommerceDirect(refNosToRelease);
      }

      setReleaseResult(res);
      setShowResultModal(true);

      // Build status map for rows
      const statusMapUpdate: Record<string, { success: boolean; reason?: string }> = {
        ...releasedStatusMap,
      };

      if (res.data?.successExecutionRefNos && Array.isArray(res.data.successExecutionRefNos)) {
        res.data.successExecutionRefNos.forEach((ref) => {
          statusMapUpdate[ref] = { success: true };
        });
      }

      if (res.data?.failures && Array.isArray(res.data.failures)) {
        res.data.failures.forEach((f) => {
          if (f.executionRefNo) {
            statusMapUpdate[f.executionRefNo] = {
              success: false,
              reason: f.reason,
            };
          }
        });
      }

      setReleasedStatusMap(statusMapUpdate);

      const successCount = res.data?.successCount ?? 0;
      const failureCount = res.data?.failureCount ?? 0;

      if (failureCount === 0) {
        toast.success(
          res.message || `Successfully released stock for ${successCount} execution(s)!`,
          { id: toastId }
        );
      } else {
        toast.warning(
          `Stock release completed: ${successCount} success, ${failureCount} failure(s).`,
          { id: toastId }
        );
      }
    } catch (err: any) {
      console.error('Release stock error:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to release stock.',
        { id: toastId }
      );
    } finally {
      setReleasing(false);
    }
  };

  return (
    <AdminLayout
      pageTitle={title}
      pageSubtitle={subtitle}
      pageIcon={<Boxes className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <div className="space-y-6 pb-20">
        {/* TABS NAVIGATION */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl px-3 pt-2 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.type}
                  href={tab.href}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all ${
                    active
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{tab.name}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* STEP 1: MULTI-IDENTIFIER INPUT CARD */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                1. Enter Reference Identifiers
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Paste execution references, order numbers, pack references, or AWBs (line or comma separated).
              </p>
            </div>
            {parsedInputCount > 0 && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                {parsedInputCount} identifier(s) detected
              </span>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleFetchOrders();
            }}
            className="space-y-3"
          >
            <textarea
              rows={4}
              value={textareaInput}
              onChange={(e) => setTextareaInput(e.target.value)}
              placeholder={`ZK06369364-165009826-P1\nZK06369395-165009830-P1`}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 p-3.5 text-xs font-mono font-semibold focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all shadow-2xs leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const sample = sampleRefNos.join('\n');
                    setTextareaInput(sample);
                    handleFetchOrders(sample);
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles size={14} className="text-amber-500" />
                  <span>Fill Sample References</span>
                </button>

                {textareaInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setTextareaInput('');
                      setOrdersList([]);
                      setSelectedRefNos(new Set());
                      setReleasedStatusMap({});
                    }}
                    className="px-3 py-1.5 text-slate-400 hover:text-red-500 font-semibold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={loadingOrders || parsedInputCount === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs px-5 py-2.5 transition-all shadow-blue-500/20 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {loadingOrders ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Search size={16} />
                )}
                <span>Fetch Order Details ({parsedInputCount})</span>
              </button>
            </div>
          </form>
        </div>

        {/* STEP 2: FETCHED ORDERS TABLE & SELECTION CONTROLS */}
        {ordersList.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-in fade-in">
            {/* Filter & Metrics Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  2. Select Orders to Release ({ordersList.length} Found)
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                  {selectedRefNos.size} of {selectableItems.length} selected
                </span>
              </div>

              {/* Table search filter */}
              <div className="flex items-center gap-2">
                <div className="relative w-48 sm:w-64">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter records..."
                    value={tableFilterQuery}
                    onChange={(e) => setTableFilterQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white transition-all focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleFetchOrders()}
                  disabled={loadingOrders}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-all cursor-pointer disabled:opacity-50"
                  title="Re-fetch order execution details"
                >
                  <RefreshCw size={13} className={loadingOrders ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Orders Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[950px]">
                  <thead>
                    <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-3 w-10 text-center">
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={isAllSelected}
                          onChange={handleToggleSelectAll}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                          title={isAllSelected ? 'Deselect all' : 'Select all'}
                        />
                      </th>
                      <th className="py-3 px-3 w-12 text-center">#</th>
                      <th className="py-3 px-3">Execution Ref No</th>
                      <th className="py-3 px-3">Order / Client Order</th>
                      <th className="py-3 px-3">Client</th>
                      <th className="py-3 px-3">Product / Qty</th>
                      <th className="py-3 px-3">Courier / AWB</th>
                      <th className="py-3 px-3 text-center">Current Status</th>
                      <th className="py-3 px-3 text-center">Release Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="py-12 text-center text-slate-400 dark:text-slate-500"
                        >
                          <Package className="h-8 w-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                          <span className="font-bold text-xs">No matching orders found in current filter</span>
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((item, idx) => {
                        const refNo = item.executionRefNo;
                        const isSelected = refNo ? selectedRefNos.has(refNo) : false;
                        const releaseStatus = refNo ? releasedStatusMap[refNo] : undefined;

                        return (
                          <tr
                            key={refNo || `row_${idx}`}
                            onClick={() => handleToggleRow(refNo)}
                            className={`transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-50/90 dark:hover:bg-blue-950/60'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            {/* Checkbox */}
                            <td
                              className="py-3 px-3 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                disabled={!refNo}
                                checked={isSelected}
                                onChange={() => handleToggleRow(refNo)}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer disabled:opacity-30"
                              />
                            </td>

                            <td className="py-3 px-3 text-center font-semibold text-slate-400">
                              {idx + 1}
                            </td>

                            {/* Execution Ref No */}
                            <td className="py-3 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                              {refNo || (
                                <span className="text-red-500 italic text-[11px]">
                                  No execution ref
                                </span>
                              )}
                            </td>

                            {/* Order / Client Order */}
                            <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                              <div>{item.clientOrderNo || 'N/A'}</div>
                              {item.orderRefNo && (
                                <div className="text-[11px] font-mono text-slate-400">
                                  Ref: {item.orderRefNo}
                                </div>
                              )}
                            </td>

                            {/* Client */}
                            <td className="py-3 px-3 text-slate-700 dark:text-slate-300 font-medium">
                              <div>{item.clientName || 'N/A'}</div>
                              {item.businessUnitName && (
                                <div className="text-[10px] text-slate-400">
                                  BU: {item.businessUnitName}
                                </div>
                              )}
                            </td>

                            {/* Product & Qty */}
                            <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                              <div className="truncate max-w-[200px]" title={item.productName || ''}>
                                {item.productName || item.productCode || 'N/A'}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                Qty: {item.executionQty ?? item.quantity ?? 1}
                              </div>
                            </td>

                            {/* Courier & AWB */}
                            <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                              <div>{item.courierName || 'Unassigned'}</div>
                              {item.awbNumber ? (
                                <div className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
                                  {item.awbNumber}
                                </div>
                              ) : (
                                <div className="text-[10px] text-slate-400 italic">No AWB</div>
                              )}
                            </td>

                            {/* Current Execution Status */}
                            <td className="py-3 px-3 text-center">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                {item.executionStatusName || `STATUS #${item.executionStatus ?? 'ACTIVE'}`}
                              </span>
                            </td>

                            {/* Live Release Outcome */}
                            <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                              {releaseStatus ? (
                                releaseStatus.success ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                    <CheckCircle2 size={12} />
                                    Released
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
                                    title={releaseStatus.reason}
                                  >
                                    <AlertCircle size={12} />
                                    {releaseStatus.reason || 'Failed'}
                                  </span>
                                )
                              ) : (
                                <span className="text-[11px] text-slate-400 font-medium">Pending</span>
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

            {/* Bottom Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRefNos(new Set())}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 text-xs font-semibold transition-all cursor-pointer"
                >
                  Clear Selection
                </button>
                <span className="text-xs text-slate-500">
                  {selectedRefNos.size} execution(s) selected for release
                </span>
              </div>

              {/* Direct Release Button: Directly calls API without confirmation modal */}
              <button
                type="button"
                disabled={releasing || selectedRefNos.size === 0}
                onClick={handleExecuteRelease}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 active:scale-95 text-white font-bold text-xs px-6 py-2.5 transition-all shadow-rose-500/20 shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {releasing ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Boxes size={16} />
                )}
                <span>
                  Release Stock {selectedRefNos.size > 0 ? `(${selectedRefNos.size})` : ''} - {title}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* RESULTS POPUP MODAL */}
        {showResultModal && releaseResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-xl p-6 space-y-5 animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/80 dark:text-blue-400 flex items-center justify-center font-bold">
                    <Boxes size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Release Stock Result
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {releaseResult.message || 'Bulk stock release request processed.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowResultModal(false)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Metric Counts */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/50 dark:bg-emerald-950/40 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Success Count
                  </span>
                  <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                    {releaseResult.data?.successCount ?? 0}
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/80 dark:border-rose-900/50 dark:bg-rose-950/40 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Failure Count
                  </span>
                  <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">
                    {releaseResult.data?.failureCount ?? 0}
                  </div>
                </div>
              </div>

              {/* Success list (if any) */}
              {releaseResult.data?.successExecutionRefNos &&
                releaseResult.data.successExecutionRefNos.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Successfully Released References:
                    </span>
                    <div className="bg-emerald-50/60 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50 max-h-28 overflow-y-auto font-mono text-[11px] text-emerald-800 dark:text-emerald-300 space-y-1">
                      {releaseResult.data.successExecutionRefNos.map((ref) => (
                        <div key={ref} className="flex items-center gap-1.5">
                          <CheckCircle2 size={13} className="text-emerald-600" />
                          <span>{ref}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Failures list (if any) */}
              {releaseResult.data?.failures && releaseResult.data.failures.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                    Failure Breakdown:
                  </span>
                  <div className="bg-rose-50/60 dark:bg-rose-950/30 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 max-h-36 overflow-y-auto text-xs space-y-1.5">
                    {releaseResult.data.failures.map((f, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2 text-rose-800 dark:text-rose-300 border-b border-rose-200/50 dark:border-rose-900/30 pb-1 last:border-0"
                      >
                        <AlertCircle size={13} className="shrink-0 text-rose-500 mt-0.5" />
                        <div>
                          <span className="font-mono font-bold text-[11px]">
                            {f.executionRefNo || `ID #${f.executionId}`}:{' '}
                          </span>
                          <span className="text-[11px]">{f.reason}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowResultModal(false)}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
