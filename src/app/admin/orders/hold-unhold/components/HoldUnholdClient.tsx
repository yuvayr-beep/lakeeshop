'use client';

import React, { useState, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Lock,
  Unlock,
  FileText,
  X,
  Copy,
  Check,
  ArrowRight,
  Filter,
} from 'lucide-react';
import {
  orderExceptionsService,
  HoldStatusCheckItem,
  HoldStatusCheckResponse,
} from '@/services/orderExceptions.service';
import { statusCheckBatchService } from '@/services/statusCheckBatch.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import { useAppSelector } from '@/redux/hooks';
import { toast } from 'sonner';

const HOLD_REASON_PRESETS = [
  // 'Address verification pending with consignee',
  // 'Customer requested temporary hold / pause delivery',
  // 'Suspected fraudulent order / Verification in progress',
  // 'Packaging or quality check hold',
  // 'Payment dispute / COD confirmation pending',
  // 'Client requested dispatch hold',
  'Mobile Number Required',
  'Address Required',
  'Custom Reason',
];

export function HoldUnholdClient() {
  const userProfile = useAppSelector((s) => s.user.profile);
  const userRoles = useMemo(() => {
    return (userProfile as any)?.roles || [];
  }, [userProfile]);

  const isAdmin = useMemo(() => {
    return (
      userRoles.includes('ADMIN') ||
      userRoles.includes('SUPER-USER') ||
      userRoles.includes('SUPER_USER') ||
      userRoles.includes('SUPER_ADMIN')
    );
  }, [userRoles]);

  // Active Operation Mode: HOLD or UNHOLD
  const [operation, setOperation] = useState<'HOLD' | 'UNHOLD'>('HOLD');

  // Input States
  const [rawRefNos, setRawRefNos] = useState<string>('');
  const [selectedPresetReason, setSelectedPresetReason] = useState<string>(HOLD_REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState<string>('');

  // Dry-Run Validation States
  const [validating, setValidating] = useState<boolean>(false);
  const [validationResult, setValidationResult] = useState<HoldStatusCheckResponse['data'] | null>(null);

  // Execution States
  const [executing, setExecuting] = useState<boolean>(false);
  const [filterTab, setFilterTab] = useState<'ALL' | 'ELIGIBLE' | 'BLOCKED'>('ALL');

  // Copy helper
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Parsed Identifiers List (deduplicated)
  const parsedRefs = useMemo(() => {
    const tokens = rawRefNos
      .split(/[\r\n,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return Array.from(new Set(tokens));
  }, [rawRefNos]);

  const effectiveReason = useMemo(() => {
    if (selectedPresetReason === 'Custom Reason') {
      return customReason.trim() || 'Manual operational hold';
    }
    return selectedPresetReason;
  }, [selectedPresetReason, customReason]);

  // 1. Step 1: Resolve any identifier via /order/executions/status-check, then check hold/unhold eligibility
  const handleValidate = async () => {
    if (parsedRefs.length === 0) {
      toast.error('Please enter at least one order or execution identifier');
      return;
    }

    setValidating(true);
    setValidationResult(null);

    try {
      // Step 1a: Resolve any identifier (Execution Ref, Order Ref, Client Order No, Pack Ref, AWB, PO No)
      const statusRecords = await statusCheckBatchService.postBatchStatusCheck(parsedRefs);

      const statusByExecRef = new Map<string, StatusCheckReportDetails>();
      const matchedTokensUpper = new Set<string>();
      const resolvedExecRefs: string[] = [];
      const seenExecRefsUpper = new Set<string>();

      statusRecords.forEach((rec) => {
        const candidates = [
          rec.matchedValue,
          rec.executionRefNo,
          rec.orderRefNo,
          rec.clientOrderNo,
          rec.packRefNo,
          rec.awbNumber,
          rec.childOrderRefNo,
          rec.poNumber,
        ];
        candidates.forEach((c) => {
          if (typeof c === 'string' && c.trim()) {
            matchedTokensUpper.add(c.trim().toUpperCase());
          }
        });

        const execRef = typeof rec.executionRefNo === 'string' ? rec.executionRefNo.trim() : '';
        if (execRef) {
          const upper = execRef.toUpperCase();
          if (!statusByExecRef.has(upper)) {
            statusByExecRef.set(upper, rec);
          }
          if (!seenExecRefsUpper.has(upper)) {
            seenExecRefsUpper.add(upper);
            resolvedExecRefs.push(execRef);
          }
        }
      });

      const unmatchedInputs = parsedRefs.filter(
        (token) => !matchedTokensUpper.has(token.trim().toUpperCase())
      );

      if (resolvedExecRefs.length === 0) {
        const notFoundItems: HoldStatusCheckItem[] = parsedRefs.map((token) => ({
          executionRefNo: token,
          matchedValue: token,
          currentStatusName: 'Not Found',
          isHold: false,
          possible: false,
          eligible: false,
          message: 'No matching order execution found in status check lookup',
        }));

        setValidationResult({
          operation,
          totalCount: notFoundItems.length,
          successCount: 0,
          failedCount: notFoundItems.length,
          items: notFoundItems,
        });
        toast.error('No matching order executions found for the entered identifier(s).');
        return;
      }

      // Step 1b: Pass resolved executionRefNos to /order/execution/hold/status-check
      const refListString = resolvedExecRefs.join(',');
      const res = await orderExceptionsService.checkHoldStatus(refListString, operation);
      const isSuccess = res?.success === true || res?.status === true;

      if (isSuccess && res.data) {
        const rawItems = res.data.items || [];
        const normalizedItems: HoldStatusCheckItem[] = rawItems.map((item) => {
          const execKey = (item.executionRefNo || '').trim().toUpperCase();
          const matchedStatus = statusByExecRef.get(execKey);
          const isEligible =
            item.possible !== undefined ? Boolean(item.possible) : Boolean(item.eligible);
          const statusName =
            item.executionStatusName ||
            item.currentStatusName ||
            matchedStatus?.executionStatusName ||
            (item.executionStatus != null ? `Status ${item.executionStatus}` : '-');
          const statusCode = item.executionStatus ?? item.currentStatus ?? matchedStatus?.executionStatus ?? undefined;

          return {
            ...item,
            executionId: item.executionId ?? matchedStatus?.executionId ?? undefined,
            clientName: item.clientName || matchedStatus?.resolvedClientName || matchedStatus?.clientName || undefined,
            productName: item.productName || matchedStatus?.productName || undefined,
            matchedValue: matchedStatus?.matchedValue ?? null,
            matchedField: matchedStatus?.matchedField ?? null,
            orderRefNo: matchedStatus?.orderRefNo ?? null,
            clientOrderNo: matchedStatus?.clientOrderNo ?? null,
            awbNumber: matchedStatus?.awbNumber ?? null,
            packRefNo: matchedStatus?.packRefNo ?? null,
            eligible: isEligible,
            possible: isEligible,
            currentStatusName: statusName,
            currentStatus: statusCode,
            isHold: item.isHold !== undefined ? Boolean(item.isHold) : Boolean(matchedStatus?.isHold),
          };
        });

        const unresolvedItems: HoldStatusCheckItem[] = unmatchedInputs.map((token) => ({
          executionRefNo: token,
          matchedValue: token,
          currentStatusName: 'Not Found',
          isHold: false,
          possible: false,
          eligible: false,
          message: 'No matching order execution found in status check lookup',
        }));

        const allItems = [...normalizedItems, ...unresolvedItems];
        const eligibleCount = allItems.filter((i) => i.eligible).length;
        const blockedCount = allItems.filter((i) => !i.eligible).length;
        const totalCount = allItems.length;

        const normalizedData: HoldStatusCheckResponse['data'] = {
          ...res.data,
          totalCount,
          successCount: eligibleCount,
          failedCount: blockedCount,
          items: allItems,
        };

        setValidationResult(normalizedData);

        if (eligibleCount > 0) {
          toast.success(
            `Resolved ${resolvedExecRefs.length} execution(s): ${eligibleCount} eligible for ${operation}, ${blockedCount} blocked.`
          );
        } else {
          toast.warning(`Resolved ${resolvedExecRefs.length} execution(s), none eligible for ${operation}.`);
        }
      } else {
        toast.error(res?.message || 'Validation failed');
      }
    } catch (err: any) {
      console.error('Hold status check error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to check hold status');
    } finally {
      setValidating(false);
    }
  };

  // 2. Step 2: Confirm & Execute Action
  const handleExecute = async () => {
    if (!validationResult) return;

    const eligibleItems = validationResult.items.filter((i) => i.eligible);
    if (eligibleItems.length === 0) {
      toast.error('No eligible executions to process');
      return;
    }

    const eligibleRefList = eligibleItems.map((i) => i.executionRefNo).join(',');

    setExecuting(true);
    try {
      if (operation === 'HOLD') {
        const res = await orderExceptionsService.applyHold(eligibleRefList, effectiveReason);
        const isSuccess = res?.success === true || res?.status === true;
        if (isSuccess) {
          const count = res?.data?.successCount ?? eligibleItems.length;
          toast.success(res?.message || `Successfully put ${count} execution(s) on hold`);
          // Re-validate to refresh state
          await handleValidate();
        } else {
          toast.error(res?.message || 'Failed to apply hold');
        }
      } else {
        const res = await orderExceptionsService.releaseUnhold(eligibleRefList);
        const isSuccess = res?.success === true || res?.status === true;
        if (isSuccess) {
          const count = res?.data?.successCount ?? eligibleItems.length;
          toast.success(res?.message || `Successfully released hold on ${count} execution(s)`);
          // Re-validate to refresh state
          await handleValidate();
        } else {
          toast.error(res?.message || 'Failed to release unhold');
        }
      }
    } catch (err: any) {
      console.error('Execution error:', err);
      toast.error(err?.response?.data?.message || err?.message || `Failed to execute ${operation.toLowerCase()}`);
    } finally {
      setExecuting(false);
    }
  };

  // Filter items in table
  const displayedItems = useMemo(() => {
    if (!validationResult?.items) return [];
    if (filterTab === 'ELIGIBLE') return validationResult.items.filter((i) => i.eligible);
    if (filterTab === 'BLOCKED') return validationResult.items.filter((i) => !i.eligible);
    return validationResult.items;
  }, [validationResult, filterTab]);

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-800 dark:text-white leading-tight">
                  Execution Hold & Unhold Console
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300">
                  Fulfillment Guard
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inspect business rules, evaluate outscan eligibility, and safely pause or release order fulfillment before physical warehouse dispatch.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Operation Mode Switcher Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-2 shadow-xs flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setOperation('HOLD');
            setValidationResult(null);
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
            operation === 'HOLD'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Lock size={14} />
          <span>Apply Operational Hold (Freeze Orders)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setOperation('UNHOLD');
            setValidationResult(null);
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
            operation === 'UNHOLD'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Unlock size={14} />
          <span>Release Operational Hold (Unhold Orders)</span>
        </button>
      </div>

      {/* 3. Input & Configuration Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText size={14} className="text-blue-600" />
              <span>Order / Execution Identifiers (Execution Ref, Order Ref, Client Order No, Pack Ref, AWB, PO No):</span>
            </label>
            <span className="text-[11px] font-semibold text-slate-400">
              Parsed count: <strong className="text-slate-700 dark:text-slate-200">{parsedRefs.length}</strong>
            </span>
          </div>
          <textarea
            rows={4}
            value={rawRefNos}
            onChange={(e) => setRawRefNos(e.target.value)}
            placeholder="Paste Execution Ref, Order Ref, Client Order No, Pack Ref, AWB No, or PO No separated by comma, newline, or space...&#10;e.g. LK007506759_0001, ZJ16513622-01-P1-R1, AWB123456"
            className="w-full text-xs font-mono font-medium p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Reason Selector (Shown only when in HOLD mode) */}
        {operation === 'HOLD' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Hold Reason Category:
              </label>
              <select
                value={selectedPresetReason}
                onChange={(e) => setSelectedPresetReason(e.target.value)}
                className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                {HOLD_REASON_PRESETS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {selectedPresetReason === 'Custom Reason' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Specify Custom Reason:
                </label>
                <input
                  type="text"
                  placeholder="Enter detailed reason for hold..."
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>
            )}
          </div>
        )}

        {/* Validation Trigger Button */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setRawRefNos('');
              setValidationResult(null);
            }}
            disabled={parsedRefs.length === 0}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700 disabled:opacity-40"
          >
            Clear Input
          </button>

          <button
            type="button"
            onClick={handleValidate}
            disabled={validating || parsedRefs.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={validating ? 'animate-spin' : ''} />
            <span>{validating ? 'Validating Business Rules...' : 'Step 1: Check Eligibility (Dry-Run)'}</span>
          </button>
        </div>
      </div>

      {/* 4. Dry-Run Validation Summary & Results Table */}
      {validationResult && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4 animate-in fade-in zoom-in-95 duration-150">
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Checked
                </span>
                <span className="text-lg font-bold font-mono text-slate-800 dark:text-slate-200">
                  {validationResult.totalCount}
                </span>
              </div>
              <FileText size={20} className="text-slate-400" />
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block">
                  Eligible for {operation}
                </span>
                <span className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300">
                  {validationResult.successCount}
                </span>
              </div>
              <CheckCircle2 size={20} className="text-emerald-600" />
            </div>

            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider block">
                  Blocked / Ineligible
                </span>
                <span className="text-lg font-bold font-mono text-rose-700 dark:text-rose-300">
                  {validationResult.failedCount}
                </span>
              </div>
              <AlertTriangle size={20} className="text-rose-600" />
            </div>
          </div>

          {/* Table Filter Tabs */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTab('ALL')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  filterTab === 'ALL'
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                All ({validationResult.items.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('ELIGIBLE')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  filterTab === 'ELIGIBLE'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                Eligible ({validationResult.successCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('BLOCKED')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  filterTab === 'BLOCKED'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                Blocked ({validationResult.failedCount})
              </button>
            </div>

            {/* Commit Step 2 Execution Button */}
            <button
              type="button"
              onClick={handleExecute}
              disabled={executing || validationResult.successCount === 0}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all disabled:opacity-40 ${
                operation === 'HOLD' ? 'bg-orange-600 hover:bg-orange-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {executing ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Processing {operation}...</span>
                </>
              ) : (
                <>
                  {operation === 'HOLD' ? <Lock size={13} /> : <Unlock size={13} />}
                  <span>
                    Step 2: Confirm & Execute {operation} ({validationResult.successCount})
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Detailed Itemized Validation Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-80 scrollbar-thin">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[10px] sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2 text-center w-10">#</th>
                    <th className="px-3 py-2">Execution Ref No</th>
                    <th className="px-3 py-2">Order / Matched Ref</th>
                    <th className="px-3 py-2">Current Status</th>
                    <th className="px-3 py-2">Hold State</th>
                    <th className="px-3 py-2">Eligibility</th>
                    <th className="px-3 py-2">Validation Rule / Backend Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                  {displayedItems.map((item, idx) => (
                    <tr
                      key={item.executionRefNo}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-3 py-2 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-blue-600 dark:text-blue-400">
                        <div className="flex items-center gap-1">
                          <span>{item.executionRefNo}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(item.executionRefNo, item.executionRefNo)}
                            className="text-slate-300 hover:text-slate-600"
                          >
                            {copiedKey === item.executionRefNo ? (
                              <Check size={11} className="text-emerald-500" />
                            ) : (
                              <Copy size={11} />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="space-y-0.5">
                          {item.orderRefNo || item.clientOrderNo ? (
                            <div className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              {item.orderRefNo || item.clientOrderNo}
                            </div>
                          ) : null}
                          {item.matchedValue && item.matchedValue !== item.executionRefNo ? (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                              Input: {item.matchedValue}
                              {item.matchedField ? ` (${item.matchedField})` : ''}
                            </div>
                          ) : null}
                          {item.clientName && (
                            <div className="text-[10px] text-slate-400 truncate max-w-[180px]" title={item.clientName}>
                              {item.clientName}
                            </div>
                          )}
                          {!item.orderRefNo && !item.clientOrderNo && !item.matchedValue && !item.clientName && (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {item.currentStatusName || (item.currentStatus != null ? `Status ID: ${item.currentStatus}` : '-')}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {item.isHold ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <Lock size={10} />
                            <span>ON HOLD</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            <Unlock size={10} />
                            <span>ACTIVE</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            item.eligible
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {item.eligible ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                          <span>{item.eligible ? 'Eligible' : 'Blocked'}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300 max-w-md truncate" title={item.message}>
                        {item.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
