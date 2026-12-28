'use client';

import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Truck,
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
  ShieldAlert,
  Sliders,
  CheckSquare,
} from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { statusCheckBatchService } from '@/services/statusCheckBatch.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import {
  releaseCourierService,
  ReleaseCourierIdentifierType,
  ReleaseCourierPayload,
} from '@/services/releaseCourier.service';
import { toast } from 'sonner';

export type ReleaseCourierMode = 'standard' | 'escalated';

interface ReleaseCourierClientProps {
  mode: ReleaseCourierMode;
  title: string;
  subtitle: string;
  allowedStatuses: number[];
  allowedStatusLabels: string;
  samplePackRefs: string[];
  sampleAwbs: string[];
}

const TABS = [
  {
    mode: 'standard',
    name: 'Release Courier',
    href: '/admin/orders/release-courier/standard',
    desc: 'Roll back status to ACCEPTED (Status 4: COURIER_ASSIGNED, Status 5: AWB_ASSIGNED)',
  },
  {
    mode: 'escalated',
    name: 'Escalated Release',
    href: '/admin/orders/release-courier/escalated',
    desc: 'Escalated release (Status 4: COURIER_ASSIGNED, 5: AWB_ASSIGNED, 6: INVOICE_PRINTED)',
  },
];

export const ReleaseCourierClient: React.FC<ReleaseCourierClientProps> = ({
  mode,
  title,
  subtitle,
  allowedStatuses,
  allowedStatusLabels,
  samplePackRefs,
  sampleAwbs,
}) => {
  const pathname = usePathname();

  // Identifier configuration
  const [identifierType, setIdentifierType] = useState<ReleaseCourierIdentifierType>('PACK_REF');
  const [changePackRefNo, setChangePackRefNo] = useState<boolean>(false);

  // Input textarea state
  const [textareaInput, setTextareaInput] = useState<string>('');
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [ordersList, setOrdersList] = useState<StatusCheckReportDetails[]>([]);

  // Selection state (stores unique row keys: `${item.executionId || idx}_${item.packRefNo || item.awbNumber}`)
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);

  // Filter state
  const [tableFilterQuery, setTableFilterQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Execution state
  const [releasing, setReleasing] = useState<boolean>(false);
  const [releaseProgress, setReleaseProgress] = useState<{ current: number; total: number } | null>(null);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [batchResults, setBatchResults] = useState<{
    totalRequested: number;
    successCount: number;
    failureCount: number;
    items: Array<{ identifier: string; success: boolean; message: string }>;
  } | null>(null);

  // Live row status map: key -> { success: boolean; message: string }
  const [rowStatusMap, setRowStatusMap] = useState<Record<string, { success: boolean; message: string }>>({});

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

  // Row Key generator
  const getRowKey = useCallback(
    (item: StatusCheckReportDetails, idx: number): string => {
      const id = item.executionId ?? idx;
      const ref = item.packRefNo || item.executionRefNo || item.awbNumber || `row_${idx}`;
      return `${id}_${ref}`;
    },
    []
  );

  // Check if an order item is eligible for release based on current screen mode
  const isOrderEligible = useCallback(
    (item: StatusCheckReportDetails): boolean => {
      const st = item.executionStatus;
      const stName = (item.executionStatusName || '').toUpperCase();

      if (st !== undefined && st !== null && allowedStatuses.includes(st)) {
        return true;
      }

      if (mode === 'standard') {
        return stName.includes('COURIER_ASSIGNED') || stName.includes('AWB_ASSIGNED');
      } else {
        return (
          stName.includes('COURIER_ASSIGNED') ||
          stName.includes('AWB_ASSIGNED') ||
          stName.includes('INVOICE_PRINTED')
        );
      }
    },
    [allowedStatuses, mode]
  );

  // Fetch Order Details from status check API
  const handleFetchOrders = async (overrideText?: string) => {
    const raw = overrideText !== undefined ? overrideText : textareaInput;
    const identifiers = getParsedIdentifiers(raw);

    if (identifiers.length === 0) {
      toast.error('Please enter at least one identifier value.');
      return;
    }

    setLoadingOrders(true);
    setSelectedKeys(new Set());
    setRowStatusMap({});

    try {
      const data = await statusCheckBatchService.postBatchStatusCheck(identifiers);
      setOrdersList(data || []);

      if (!data || data.length === 0) {
        toast.warning('No matching order execution records found.');
      } else {
        toast.success(`Fetched ${data.length} order execution records.`);

        // Auto-select eligible orders by default
        const eligibleSet = new Set<string>();
        data.forEach((item, idx) => {
          if (isOrderEligible(item)) {
            eligibleSet.add(getRowKey(item, idx));
          }
        });
        setSelectedKeys(eligibleSet);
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

  // Filtered Orders List
  const filteredOrders = useMemo(() => {
    return ordersList.filter((item) => {
      // Status filter
      if (statusFilter !== 'ALL') {
        const itemStatus = (item.executionStatusName || '').toUpperCase();
        if (itemStatus !== statusFilter) return false;
      }

      // Query filter
      if (!tableFilterQuery.trim()) return true;
      const q = tableFilterQuery.toLowerCase().trim();
      const searchable = [
        item.packRefNo,
        item.awbNumber,
        item.executionRefNo,
        item.clientOrderNo,
        item.orderRefNo,
        item.clientName,
        item.productName,
        item.courierName,
        item.executionStatusName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(q);
    });
  }, [ordersList, tableFilterQuery, statusFilter]);

  // Selection Checkbox state
  const isAllSelected = useMemo(() => {
    return (
      filteredOrders.length > 0 &&
      filteredOrders.every((item, idx) => selectedKeys.has(getRowKey(item, idx)))
    );
  }, [filteredOrders, selectedKeys, getRowKey]);

  const isSomeSelected = useMemo(() => {
    return (
      filteredOrders.some((item, idx) => selectedKeys.has(getRowKey(item, idx))) &&
      !isAllSelected
    );
  }, [filteredOrders, selectedKeys, isAllSelected, getRowKey]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isSomeSelected;
    }
  }, [isSomeSelected]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedKeys(new Set());
    } else {
      const next = new Set<string>();
      filteredOrders.forEach((item, idx) => {
        next.add(getRowKey(item, idx));
      });
      setSelectedKeys(next);
    }
  };

  const handleToggleRow = (item: StatusCheckReportDetails, idx: number) => {
    const key = getRowKey(item, idx);
    const next = new Set(selectedKeys);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setSelectedKeys(next);
  };

  // Release Courier Action (Chunked Batch API requests of up to 50 comma-separated values)
  const handleExecuteRelease = async () => {
    const selectedItemsList = ordersList.filter((item, idx) =>
      selectedKeys.has(getRowKey(item, idx))
    );

    if (selectedItemsList.length === 0) {
      toast.warning('Please select at least one order to release.');
      return;
    }

    // Extract target identifier values
    const itemTargetMap: Array<{
      item: StatusCheckReportDetails;
      rowKey: string;
      targetValue: string;
    }> = [];

    const missingItems: Array<{ identifier: string; success: boolean; message: string }> = [];

    selectedItemsList.forEach((item, i) => {
      const idx = ordersList.indexOf(item);
      const rowKey = getRowKey(item, idx >= 0 ? idx : i);

      let targetValue = '';
      if (identifierType === 'AWB') {
        targetValue = (item.awbNumber || item.matchedValue || '').trim();
      } else {
        targetValue = (item.packRefNo || item.executionRefNo || item.matchedValue || '').trim();
      }

      if (!targetValue) {
        const errMsg = `Missing ${identifierType === 'AWB' ? 'AWB Number' : 'Pack Reference'}`;
        missingItems.push({
          identifier: `Item #${i + 1}`,
          success: false,
          message: errMsg,
        });
      } else {
        itemTargetMap.push({ item, rowKey, targetValue });
      }
    });

    if (itemTargetMap.length === 0) {
      toast.error(
        `None of the selected orders have a valid ${identifierType === 'AWB' ? 'AWB Number' : 'Pack Reference'}.`
      );
      return;
    }

    setReleasing(true);
    setReleaseProgress({ current: 0, total: itemTargetMap.length });

    const toastId = toast.loading(
      `Releasing courier for ${itemTargetMap.length} order(s)...`
    );

    const results: Array<{ identifier: string; success: boolean; message: string }> = [...missingItems];
    const newStatusMap: Record<string, { success: boolean; message: string }> = { ...rowStatusMap };

    let successCount = 0;
    let failureCount = missingItems.length;

    // Batch in chunks of 50 to avoid backend internal microservice overload (500 deactivate-by-executions)
    const BATCH_CHUNK_SIZE = 50;
    const chunks: Array<typeof itemTargetMap> = [];
    for (let i = 0; i < itemTargetMap.length; i += BATCH_CHUNK_SIZE) {
      chunks.push(itemTargetMap.slice(i, i + BATCH_CHUNK_SIZE));
    }

    let processedCount = 0;

    for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
      const currentChunk = chunks[chunkIdx];
      const uniqueChunkValues = Array.from(new Set(currentChunk.map((t) => t.targetValue)));
      const commaSeparatedValues = uniqueChunkValues.join(',');

      try {
        const payload: ReleaseCourierPayload = {
          values: commaSeparatedValues,
          identifierType,
          changePackRefNo,
        };

        const res =
          mode === 'escalated'
            ? await releaseCourierService.releaseCourierEscalated(payload)
            : await releaseCourierService.releaseCourier(payload);

        if (res && res.success !== false) {
          const successMsg = res.message || 'Courier released successfully';
          successCount += currentChunk.length;

          // Check if backend returned detailed array in res.data
          const dataArray = Array.isArray(res.data) ? res.data : null;

          currentChunk.forEach(({ rowKey, targetValue }) => {
            let itemMsg = successMsg;
            let isItemSuccess = true;

            if (dataArray) {
              const matchedRes = dataArray.find(
                (d: any) =>
                  d.identifier === targetValue ||
                  d.value === targetValue ||
                  d.packRefNo === targetValue ||
                  d.awbNumber === targetValue
              );
              if (matchedRes) {
                if (matchedRes.success === false || matchedRes.status === false) {
                  isItemSuccess = false;
                  itemMsg = matchedRes.message || matchedRes.error || 'Failed to release courier';
                } else if (matchedRes.message) {
                  itemMsg = matchedRes.message;
                }
              }
            }

            newStatusMap[rowKey] = { success: isItemSuccess, message: itemMsg };
            results.push({ identifier: targetValue, success: isItemSuccess, message: itemMsg });
          });
        } else {
          throw new Error(res?.message || 'Courier release failed');
        }
      } catch (chunkErr: any) {
        console.warn(`Batch chunk ${chunkIdx + 1}/${chunks.length} failed, attempting individual retries...`, chunkErr);
        // Fallback: retry items of this specific failed chunk individually to isolate errors
        for (const singleItem of currentChunk) {
          try {
            const singlePayload: ReleaseCourierPayload = {
              values: singleItem.targetValue,
              identifierType,
              changePackRefNo,
            };
            const singleRes =
              mode === 'escalated'
                ? await releaseCourierService.releaseCourierEscalated(singlePayload)
                : await releaseCourierService.releaseCourier(singlePayload);

            successCount++;
            const msg = singleRes.message || 'Courier released successfully';
            newStatusMap[singleItem.rowKey] = { success: true, message: msg };
            results.push({ identifier: singleItem.targetValue, success: true, message: msg });
          } catch (singleErr: any) {
            failureCount++;
            const errMsg =
              singleErr.response?.data?.message ||
              singleErr.response?.data?.error ||
              (typeof singleErr.response?.data === 'string' && singleErr.response.data.trim()
                ? singleErr.response.data
                : null) ||
              (singleErr.response?.status
                ? `HTTP ${singleErr.response.status}: ${singleErr.response.statusText || 'Server Error'}`
                : null) ||
              singleErr.message ||
              'Courier release failed';
            newStatusMap[singleItem.rowKey] = { success: false, message: errMsg };
            results.push({ identifier: singleItem.targetValue, success: false, message: errMsg });
          }
        }
      }

      processedCount += currentChunk.length;
      setReleaseProgress({ current: processedCount, total: itemTargetMap.length });
    }

    setRowStatusMap(newStatusMap);
    setBatchResults({
      totalRequested: selectedItemsList.length,
      successCount,
      failureCount,
      items: results,
    });
    setShowResultModal(true);
    setReleasing(false);
    setReleaseProgress(null);

    if (failureCount === 0) {
      toast.success(`Successfully released courier for all ${successCount} order(s)!`, {
        id: toastId,
      });
    } else if (successCount === 0) {
      toast.error(`Failed to release courier for ${failureCount} order(s).`, {
        id: toastId,
      });
    } else {
      toast.warning(`Release completed: ${successCount} succeeded, ${failureCount} failed.`, {
        id: toastId,
      });
    }
  };

  return (
    <AdminLayout
      pageTitle={title}
      pageSubtitle={subtitle}
      pageIcon={<Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <div className="space-y-6 pb-20">
        {/* TABS NAVIGATION */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl px-3 pt-2 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.mode}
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

        {/* STEP 1: IDENTIFIER TYPE & MULTI-INPUT CARD */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                1. Select Identifier Type & Enter Values
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Eligible orders for {title}: <strong className="text-blue-600 dark:text-blue-400">{allowedStatusLabels}</strong>.
              </p>
            </div>

            {/* Identifier Type Selector & Generate Pack Ref No Checkbox */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIdentifierType('PACK_REF')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    identifierType === 'PACK_REF'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  PACK_REF (Pack Reference)
                </button>
                <button
                  type="button"
                  onClick={() => setIdentifierType('AWB')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    identifierType === 'AWB'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  AWB (AWB Number)
                </button>
              </div>

              {/* Generate Pack Reference Number Checkbox */}
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none bg-slate-50 dark:bg-slate-800/60 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <input
                  type="checkbox"
                  checked={changePackRefNo}
                  onChange={(e) => setChangePackRefNo(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                />
                <span className="text-[11px]">Generate Pack Reference Number</span>
              </label>
            </div>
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
              placeholder={
                identifierType === 'PACK_REF'
                  ? `2611009417\n2611009418\n2611009419`
                  : `7115510007464\n7115510007465\n7115510007466`
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 p-3.5 text-xs font-mono font-semibold focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all shadow-2xs leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const sample =
                      identifierType === 'PACK_REF'
                        ? samplePackRefs.join('\n')
                        : sampleAwbs.join('\n');
                    setTextareaInput(sample);
                    handleFetchOrders(sample);
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles size={14} className="text-amber-500" />
                  <span>Fill Sample ({identifierType})</span>
                </button>

                {textareaInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setTextareaInput('');
                      setOrdersList([]);
                      setSelectedKeys(new Set());
                      setRowStatusMap({});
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

        {/* STEP 2: FETCHED ORDERS TABLE */}
        {ordersList.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-in fade-in">
            {/* Filter toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  2. Select Orders to Release ({ordersList.length} Found)
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                  {selectedKeys.size} of {filteredOrders.length} selected
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative w-48 sm:w-64">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search in records..."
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
                  title="Re-fetch order details"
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
                      <th className="py-3 px-3">Target Value ({identifierType})</th>
                      <th className="py-3 px-3">Order / Client Order</th>
                      <th className="py-3 px-3">Client</th>
                      <th className="py-3 px-3">Product / Qty</th>
                      <th className="py-3 px-3">Courier Name</th>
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
                        const rowKey = getRowKey(item, idx);
                        const isSelected = selectedKeys.has(rowKey);
                        const eligible = isOrderEligible(item);
                        const outcome = rowStatusMap[rowKey];

                        const displayIdentifier =
                          identifierType === 'AWB'
                            ? item.awbNumber || item.matchedValue || 'No AWB'
                            : item.packRefNo || item.executionRefNo || item.matchedValue || 'No Pack Ref';

                        return (
                          <tr
                            key={rowKey}
                            onClick={() => handleToggleRow(item, idx)}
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
                                checked={isSelected}
                                onChange={() => handleToggleRow(item, idx)}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                              />
                            </td>

                            <td className="py-3 px-3 text-center font-semibold text-slate-400">
                              {idx + 1}
                            </td>

                            {/* Target Identifier Value */}
                            <td className="py-3 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                              <div>{displayIdentifier}</div>
                              {identifierType === 'AWB' && item.packRefNo && (
                                <div className="text-[10px] text-slate-400 font-normal">
                                  Pack: {item.packRefNo}
                                </div>
                              )}
                              {identifierType === 'PACK_REF' && item.awbNumber && (
                                <div className="text-[10px] text-indigo-500 font-normal">
                                  AWB: {item.awbNumber}
                                </div>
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

                            {/* Courier Name */}
                            <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                              <div>{item.courierName || 'Unassigned'}</div>
                              {item.shipMode && (
                                <div className="text-[10px] text-slate-400 uppercase font-bold">
                                  {item.shipMode}
                                </div>
                              )}
                            </td>

                            {/* Current Execution Status */}
                            <td className="py-3 px-3 text-center">
                              {eligible ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                  <CheckCircle2 size={10} />
                                  {item.executionStatusName || `STATUS #${item.executionStatus}`}
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                                  title={`Not eligible for ${title}. Required: ${allowedStatusLabels}`}
                                >
                                  <AlertCircle size={10} />
                                  {item.executionStatusName || `STATUS #${item.executionStatus ?? 'N/A'}`}
                                </span>
                              )}
                            </td>

                            {/* Live Release Outcome */}
                            <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                              {outcome ? (
                                outcome.success ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                    <CheckCircle2 size={12} />
                                    Released
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
                                    title={outcome.message}
                                  >
                                    <AlertCircle size={12} />
                                    Failed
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
                  onClick={() => setSelectedKeys(new Set())}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 text-xs font-semibold transition-all cursor-pointer"
                >
                  Clear Selection
                </button>
                <span className="text-xs text-slate-500">
                  {selectedKeys.size} order(s) selected
                </span>
                {releaseProgress && (
                  <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                    (Processing {releaseProgress.current} / {releaseProgress.total}...)
                  </span>
                )}
              </div>

              {/* Direct Release Courier Button */}
              <button
                type="button"
                disabled={releasing || selectedKeys.size === 0}
                onClick={handleExecuteRelease}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-95 text-white font-bold text-xs px-6 py-2.5 transition-all shadow-blue-500/20 shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {releasing ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Truck size={16} />
                )}
                <span>
                  Release Courier {selectedKeys.size > 0 ? `(${selectedKeys.size})` : ''} - {title}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* RESULTS POPUP MODAL */}
        {showResultModal && batchResults && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-xl p-6 space-y-5 animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/80 dark:text-blue-400 flex items-center justify-center font-bold">
                    <Truck size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {title} Results
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Processed {batchResults.totalRequested} courier release request(s).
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
                    {batchResults.successCount}
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/80 dark:border-rose-900/50 dark:bg-rose-950/40 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Failure Count
                  </span>
                  <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">
                    {batchResults.failureCount}
                  </div>
                </div>
              </div>

              {/* Breakdown List */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Detailed Results:
                </span>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700 max-h-48 overflow-y-auto text-xs space-y-1.5 font-mono">
                  {batchResults.items.map((item, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 border-b border-slate-200/50 dark:border-slate-700/50 pb-1.5 last:border-0"
                    >
                      <div className="flex items-center gap-2">
                        {item.success ? (
                          <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle size={13} className="text-rose-600 shrink-0" />
                        )}
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {item.identifier}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-medium ${
                          item.success
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {item.message}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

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
