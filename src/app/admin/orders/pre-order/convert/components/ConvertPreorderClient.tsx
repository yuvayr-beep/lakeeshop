'use client';

import React, { useState, useMemo } from 'react';
import {
  Clock,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Package,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Boxes,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Layers,
  Copy,
  Check,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PreorderValidationItem,
  PreorderValidationData,
  BulkPreorderResponseDto,
} from '@/types/preorder';
import { preorderService } from '@/services/preorder.service';

export default function ConvertPreorderClient() {
  // 1. Text Area Input State
  const [rawExecutionRefs, setRawExecutionRefs] = useState<string>('');
  const [isInputCollapsed, setIsInputCollapsed] = useState<boolean>(false);

  // 2. Validation States
  const [validating, setValidating] = useState<boolean>(false);
  const [validationData, setValidationData] = useState<PreorderValidationData | null>(null);
  const [validatedItems, setValidatedItems] = useState<
    (PreorderValidationItem & { converted?: boolean })[]
  >([]);
  const [error, setError] = useState<string>('');

  // 3. Selection & Conversion States
  const [selectedRefNos, setSelectedRefNos] = useState<string[]>([]);
  const [converting, setConverting] = useState<boolean>(false);
  const [conversionResult, setConversionResult] = useState<BulkPreorderResponseDto['data'] | null>(
    null
  );

  // 4. Table Filter & Search States
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');
  const [filterEligibility, setFilterEligibility] = useState<'ALL' | 'ELIGIBLE' | 'FAILED'>('ALL');
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // 5. Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(15);

  // Parse reference numbers from text area (splits by newlines, commas, or spaces)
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

  // 1. Trigger Validation API
  const handleValidate = async () => {
    if (parsedRefNos.length === 0) {
      toast.error('Please enter at least one Execution Reference Number to validate.');
      return;
    }

    setValidating(true);
    setError('');
    setSelectedRefNos([]);
    setCurrentPage(1);

    try {
      const res = await preorderService.validatePreorder(parsedRefNos, 'ADVANCE_SHIPPING');
      if (res && res.data) {
        setValidationData(res.data);
        const items = res.data.items || [];
        setValidatedItems(items);

        // Auto-select all eligible items for immediate conversion
        const eligibleRefs = items
          .filter((item) => item.eligible)
          .map((item) => item.executionRefNo);
        setSelectedRefNos(eligibleRefs);

        if (items.length > 0) {
          setIsInputCollapsed(true);
        }

        toast.success(
          res.message ||
            `Validated ${res.data.totalRequested} orders: ${res.data.eligibleCount} eligible, ${res.data.ineligibleCount} ineligible.`
        );
      } else {
        toast.error(res?.message || 'Validation returned unexpected response.');
      }
    } catch (err: any) {
      console.error('Preorder validation error:', err);
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Failed to validate execution reference numbers.';
      setError(msg);
      toast.error(msg);
    } finally {
      setValidating(false);
    }
  };

  // Reset input and table
  const handleClear = () => {
    setRawExecutionRefs('');
    setValidationData(null);
    setValidatedItems([]);
    setSelectedRefNos([]);
    setError('');
    setIsInputCollapsed(false);
    setCurrentPage(1);
  };

  // Filtered Items for Display
  const filteredItems = useMemo(() => {
    return validatedItems.filter((item) => {
      // Eligibility Filter
      if (filterEligibility === 'ELIGIBLE' && !item.eligible) return false;
      if (filterEligibility === 'FAILED' && item.eligible) return false;

      // Table Search Query
      if (tableSearchQuery.trim()) {
        const q = tableSearchQuery.toLowerCase().trim();
        const refMatch = item.executionRefNo?.toLowerCase().includes(q) ?? false;
        const orderMatch = item.clientOrderNo?.toLowerCase().includes(q) ?? false;
        const orderRefMatch = item.orderRefNo?.toLowerCase().includes(q) ?? false;
        const clientMatch =
          [item.clientCode, item.clientName].filter(Boolean).join(' ').toLowerCase().includes(q) ??
          false;
        const prodMatch =
          [item.productCode, item.productName]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q) ?? false;
        const reasonMatch = item.reason?.toLowerCase().includes(q) ?? false;
        return refMatch || orderMatch || orderRefMatch || clientMatch || prodMatch || reasonMatch;
      }

      return true;
    });
  }, [validatedItems, filterEligibility, tableSearchQuery]);

  // Paginated Items
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));

  // Selection Logic
  const eligibleInView = useMemo(() => {
    return paginatedItems.filter((i) => i.eligible && !i.converted);
  }, [paginatedItems]);

  const isAllEligibleInViewSelected =
    eligibleInView.length > 0 &&
    eligibleInView.every((item) => selectedRefNos.includes(item.executionRefNo));

  const handleToggleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const eligibleRefsToAdd = eligibleInView.map((i) => i.executionRefNo);
      setSelectedRefNos(Array.from(new Set([...selectedRefNos, ...eligibleRefsToAdd])));
    } else {
      const viewRefs = new Set(eligibleInView.map((i) => i.executionRefNo));
      setSelectedRefNos(selectedRefNos.filter((ref) => !viewRefs.has(ref)));
    }
  };

  const handleToggleRow = (refNo: string) => {
    setSelectedRefNos((prev) =>
      prev.includes(refNo) ? prev.filter((r) => r !== refNo) : [...prev, refNo]
    );
  };

  // 2. Trigger Confirm Pre-Order API
  const handleConfirmPreorder = async () => {
    if (selectedRefNos.length === 0) {
      toast.error('Please select at least one eligible execution reference number.');
      return;
    }

    setConverting(true);
    try {
      const res = await preorderService.convertToAdvancePreorder(selectedRefNos);
      if (res.status || res.success || res.data) {
        toast.success(
          res.message ||
            `Successfully converted ${res.data?.successCount || selectedRefNos.length} orders to Pre-Order!`
        );

        if (res.data) {
          setConversionResult(res.data);
          const successExecutionIds = new Set(res.data.successExecutionIds || []);
          const failedRefs = new Set(res.data.failures?.map((f) => f.executionRefNo) || []);

          // Mark items as converted
          setValidatedItems((prev) =>
            prev.map((item) => {
              if (
                selectedRefNos.includes(item.executionRefNo) &&
                (successExecutionIds.has(item.executionId!) || !failedRefs.has(item.executionRefNo))
              ) {
                return { ...item, converted: true, eligible: false };
              }
              return item;
            })
          );

          // Clear selection
          setSelectedRefNos([]);
        }
      } else {
        toast.error(res.message || 'Pre-order conversion failed.');
      }
    } catch (err: any) {
      console.error('Confirm preorder conversion error:', err);
      const msg =
        err.response?.data?.message || err.message || 'Pre-order conversion request failed';
      toast.error(msg);
    } finally {
      setConverting(false);
    }
  };

  // Stats calculation
  const stats = useMemo(() => {
    const totalRequested = validationData?.totalRequested || validatedItems.length;
    const eligibleCount =
      validationData?.eligibleCount ?? validatedItems.filter((i) => i.eligible).length;
    const ineligibleCount =
      validationData?.ineligibleCount ?? validatedItems.filter((i) => !i.eligible).length;
    const selectedCount = selectedRefNos.length;

    return {
      totalRequested,
      eligibleCount,
      ineligibleCount,
      selectedCount,
    };
  }, [validationData, validatedItems, selectedRefNos]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-3 overflow-hidden font-sans">
      {/* 1. TEXT AREA INPUT CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Execution Reference Number Validation
            </span>
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              (Multi-reference search)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {parsedRefNos.length} {parsedRefNos.length === 1 ? 'ref' : 'refs'} entered
            </span>

            {validatedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setIsInputCollapsed(!isInputCollapsed)}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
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
                placeholder="Enter or paste Execution Reference Numbers (one per line, comma or space separated)&#10;e.g.&#10;ZK03369047-165009539-P1&#10;ZK03369027-165009537-P1"
                className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                Only orders with valid Execution Reference Numbers can be searched and converted to
                Pre-Order.
              </p>

              <div className="flex items-center gap-2">
                {rawExecutionRefs.trim() && (
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={validating}
                    className="flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors disabled:opacity-50"
                  >
                    <X size={13} /> Clear
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleValidate}
                  disabled={validating || parsedRefNos.length === 0}
                  className="flex items-center gap-1.5 h-8 px-4 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl shadow-xs transition-all hover:shadow"
                >
                  {validating ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      Validating...
                    </>
                  ) : (
                    <>
                      <Search size={13} />
                      Validate
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. INLINE SUMMARY STATISTICS BAR (Theme design matching /admin/stock/reports/current-status) */}
        {validatedItems.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              {/* Stat 1: Total Requested */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Total Requested:
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {stats.totalRequested}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 2: Eligible (Valid) */}
              <div className="flex items-center gap-1.5 shrink-0">
                <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Eligible:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {stats.eligibleCount} units
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 3: Ineligible (Failed) */}
              <div className="flex items-center gap-1.5 shrink-0">
                <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Not Eligible:
                </span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {stats.ineligibleCount} units
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              {/* Stat 4: Selected for Pre-Order */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Package size={14} className="text-orange-600 dark:text-orange-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Selected for Pre-Order:
                </span>
                <span className="font-bold text-orange-600 dark:text-orange-400">
                  {stats.selectedCount} units
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. TOOLBAR (Filter tabs, Search, Confirm Pre-Order Button) */}
      {validatedItems.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setFilterEligibility('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterEligibility === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All ({validatedItems.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterEligibility('ELIGIBLE');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-colors flex items-center gap-1 ${
                  filterEligibility === 'ELIGIBLE'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <CheckCircle2 size={12} />
                Eligible ({stats.eligibleCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterEligibility('FAILED');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-colors flex items-center gap-1 ${
                  filterEligibility === 'FAILED'
                    ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <XCircle size={12} />
                Not Eligible ({stats.ineligibleCount})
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
                placeholder="Search SKU, Client, Ref No..."
                value={tableSearchQuery}
                onChange={(e) => {
                  setTableSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-8 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Action Button: Confirm Pre-Order */}
          <div className="flex items-center gap-2">
            {selectedRefNos.length > 0 && (
              <span className="text-xs font-semibold text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/50 px-2.5 py-1 rounded-lg border border-orange-200 dark:border-orange-900/40">
                {selectedRefNos.length} eligible selected
              </span>
            )}

            <button
              type="button"
              onClick={handleConfirmPreorder}
              disabled={selectedRefNos.length === 0 || converting}
              className="flex items-center gap-2 h-8 px-4 bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:shadow shrink-0 cursor-pointer"
            >
              {converting ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Confirming...
                </>
              ) : (
                <>
                  <Clock size={13} /> Confirm Pre-Order
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* 4. MAIN RESULTS TABLE */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {validating ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-2">
            <Loader2 size={32} className="animate-spin text-blue-500 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Validating execution reference numbers...
            </p>
            <p className="text-xs text-slate-400">
              Checking status and pre-order eligibility across inventory and order queues
            </p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <AlertCircle size={32} className="text-rose-500 mb-2" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{error}</p>
            <button
              onClick={handleValidate}
              className="mt-3 px-4 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-xl"
            >
              Retry Validation
            </button>
          </div>
        ) : validatedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 px-4 text-center">
            <Package size={42} className="text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No Execution Reference Numbers Validated Yet
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Paste or enter multiple Execution Reference Numbers in the text area above and click{' '}
              <strong className="text-blue-600 dark:text-blue-400">Validate</strong> to verify
              pre-order eligibility and proceed with conversion.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 px-4 text-center">
            <Filter size={32} className="text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No matching records found
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Adjust your search term or eligibility filter to see items.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-auto scrollbar-thin">
            <table className="w-full text-left border-collapse table-fixed min-w-[950px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider">
                  <th className="w-12 py-3 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={isAllEligibleInViewSelected}
                      onChange={handleToggleSelectAll}
                      disabled={eligibleInView.length === 0}
                      className="rounded border-slate-300 dark:border-slate-700 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  <th className="w-36 py-3 px-3 text-center">Pre-Order Eligibility</th>
                  <th className="w-56 py-3 px-3">Execution Ref No</th>
                  <th className="w-44 py-3 px-3">Order Ref / Client Order</th>
                  <th className="w-48 py-3 px-3">Client</th>
                  <th className="py-3 px-3">Product Details</th>
                  <th className="w-20 py-3 px-3 text-center">Qty</th>
                  <th className="w-32 py-3 px-3 text-center">Order Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {paginatedItems.map((item) => {
                  const isSelected = selectedRefNos.includes(item.executionRefNo);
                  const isConverted = item.converted;
                  const isEligible = item.eligible && !isConverted;

                  return (
                    <tr
                      key={item.executionRefNo}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
                        isSelected
                          ? 'bg-orange-50/50 dark:bg-orange-950/20'
                          : !item.eligible
                            ? 'bg-rose-50/20 dark:bg-rose-950/10'
                            : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!isEligible}
                          onChange={() => handleToggleRow(item.executionRefNo)}
                          className="rounded border-slate-300 dark:border-slate-700 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          title={!isEligible ? 'Not eligible for Pre-Order conversion' : 'Select'}
                        />
                      </td>

                      {/* Eligibility Badge */}
                      <td className="py-3 px-3 text-center">
                        {isConverted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                            <CheckCircle2 size={12} />
                            Converted
                          </span>
                        ) : item.eligible ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 size={12} />
                            Eligible
                          </span>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                              <XCircle size={12} />
                              Not Eligible
                            </span>
                            {item.reason && (
                              <span
                                className="text-[10px] text-rose-500 dark:text-rose-400 block mt-0.5 truncate max-w-[140px] mx-auto font-normal"
                                title={item.reason}
                              >
                                {item.reason}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Execution Ref No */}
                      <td className="py-3 px-3 font-mono">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-blue-600 dark:text-blue-400 truncate">
                            {item.executionRefNo}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.executionRefNo)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded shrink-0"
                            title="Copy Ref No"
                          >
                            {copiedRef === item.executionRefNo ? (
                              <Check size={11} className="text-emerald-500" />
                            ) : (
                              <Copy size={11} />
                            )}
                          </button>
                        </div>
                        {item.executionId && (
                          <span className="text-[10px] text-slate-400 font-sans block">
                            ID: #{item.executionId}
                          </span>
                        )}
                      </td>

                      {/* Order Ref No */}
                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-800 dark:text-slate-200 block truncate font-mono text-[11px]">
                          {item.clientOrderNo || item.orderRefNo || `#${item.parentOrderId || '-'}`}
                        </span>
                        {item.clientOrderNo && item.orderRefNo && (
                          <span className="text-[10px] text-slate-400 block truncate font-mono">
                            Ref: {item.orderRefNo}
                          </span>
                        )}
                      </td>

                      {/* Client */}
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {item.clientName || item.clientCode || `Client #${item.clientId || '-'}`}
                        </span>
                        {item.clientCode && item.clientName && (
                          <span className="text-[10px] text-slate-400 block truncate font-mono">
                            Code: {item.clientCode}
                          </span>
                        )}
                      </td>

                      {/* Product Details */}
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {item.productName || item.productCode || '-'}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate font-mono">
                          SKU: {item.productCode || `#${item.productId || '-'}`}
                        </span>
                      </td>

                      {/* Qty */}
                      <td className="py-3 px-3 text-center font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        {item.executionQty || item.quantity || 1}
                      </td>

                      {/* Execution Status */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {item.executionStatusName ||
                            (item.executionStatus === 2
                              ? 'ACCEPTED'
                              : `Status ${item.executionStatus || '-'}`)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. PAGINATION FOOTER */}
        {!validating && !error && filteredItems.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0">
            <div className="text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * itemsPerPage + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * itemsPerPage, filteredItems.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {filteredItems.length}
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

      {/* 6. CONVERSION RESULT SUMMARY MODAL */}
      {conversionResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Pre-Order Conversion Complete
                  </h3>
                  <p className="text-xs text-slate-500">
                    Advance Pre-Order stock allocation results
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConversionResult(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-900/40">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400">
                  Success Count
                </span>
                <p className="text-2xl font-bold text-emerald-800 dark:text-emerald-300">
                  {conversionResult.successCount}
                </p>
              </div>
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-900/40">
                <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400">
                  Failure Count
                </span>
                <p className="text-2xl font-bold text-rose-800 dark:text-rose-300">
                  {conversionResult.failureCount}
                </p>
              </div>
            </div>

            {conversionResult.failures && conversionResult.failures.length > 0 && (
              <div className="max-h-36 overflow-y-auto rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <span className="text-[10px] font-bold text-rose-600 block">Failure Log:</span>
                {conversionResult.failures.map((f, idx) => (
                  <div key={idx} className="text-slate-600 dark:text-slate-400">
                    • {f.executionRefNo || `ID #${f.executionId}`}:{' '}
                    {f.reason || 'Failed to allocate'}
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => setConversionResult(null)}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Continue Working
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
