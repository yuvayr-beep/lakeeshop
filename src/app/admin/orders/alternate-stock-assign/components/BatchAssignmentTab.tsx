'use client';

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Boxes,
  Search,
  Loader2,
  Package,
  Layers,
  CheckCircle2,
  AlertCircle,
  XCircle,
  X,
  Sparkles,
  Trash2,
  RefreshCw,
  Shuffle,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  ChevronDown,
  Info,
} from 'lucide-react';
import { statusCheckBatchService } from '@/services/statusCheckBatch.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import {
  alternateStockAssignService,
  AlternateAssignmentRequestDto,
  BulkAlternateAssignmentResponseDto,
  CatalogProductItem,
  CatalogAlternateItem,
} from '@/services/alternateStockAssign.service';
import AssignmentResultModal from './AssignmentResultModal';
import { toast } from 'sonner';

const SAMPLE_REFS = [
  'ZK06369286-165009866-P1',
  'ZK06369364-165009826-P1',
];

interface ExecutionEligibility {
  isEligible: boolean;
  reason: string;
}

export default function BatchAssignmentTab() {
  // Input state
  const [textareaInput, setTextareaInput] = useState<string>('');
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [ordersList, setOrdersList] = useState<StatusCheckReportDetails[]>([]);

  // Selection state
  const [selectedRefNos, setSelectedRefNos] = useState<Set<string>>(new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);

  // Table filter state
  const [tableFilterQuery, setTableFilterQuery] = useState<string>('');
  const [eligibilityFilter, setEligibilityFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE'>('ALL');

  // Alternate Product state
  const [productsCatalog, setProductsCatalog] = useState<CatalogProductItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(false);
  const [productSearchQuery, setProductSearchQuery] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<CatalogProductItem | null>(null);
  const [showProductDropdown, setShowProductDropdown] = useState<boolean>(false);
  const productDropdownRef = useRef<HTMLDivElement>(null);

  // Live Stock Availability state (keyed by productId via GET /stock/availability/{productId})
  const [stockMap, setStockMap] = useState<Record<number, number | null>>({});
  const [loadingStockIds, setLoadingStockIds] = useState<Set<number>>(new Set());
  const requestedStockIdsRef = useRef<Set<number>>(new Set());

  // Catalog pre-configured alternates
  const [catalogAlternates, setCatalogAlternates] = useState<CatalogAlternateItem[]>([]);
  const [loadingAlternates, setLoadingAlternates] = useState<boolean>(false);

  // Assignment Options
  const [isRecurring, setIsRecurring] = useState<boolean>(false);
  const [isGlobal, setIsGlobal] = useState<boolean>(false);

  // Execution states
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [assignmentResult, setAssignmentResult] = useState<BulkAlternateAssignmentResponseDto | null>(null);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);

  // Parse input textarea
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

  // Load products catalog on mount
  useEffect(() => {
    const loadCatalog = async () => {
      setLoadingCatalog(true);
      try {
        const prods = await alternateStockAssignService.getProductsCatalog();
        setProductsCatalog(prods);
      } catch (err) {
        console.error('Failed to load products catalog:', err);
      } finally {
        setLoadingCatalog(false);
      }
    };
    loadCatalog();
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        productDropdownRef.current &&
        !productDropdownRef.current.contains(event.target as Node)
      ) {
        setShowProductDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Evaluate eligibility for an execution based on backend rules:
  // 1. Not external fulfillment (is_external_fulfillment = false)
  // 2. Not on hold (is_hold = false)
  // 3. Status must be ACCEPTED (2) or pre-ordered AWB_ASSIGNED (5)
  const checkEligibility = useCallback((item: StatusCheckReportDetails): ExecutionEligibility => {
    if (item.isHold) {
      return { isEligible: false, reason: 'Order is on hold' };
    }
    if (item.isExternalFulfillment) {
      return { isEligible: false, reason: 'External fulfillment execution' };
    }

    const statusId = item.executionStatus;
    const statusName = (item.executionStatusName || '').toUpperCase();

    if (statusId === 3 || statusName.includes('STOCK ASSIGNED')) {
      return { isEligible: false, reason: 'Stock already assigned' };
    }
    if (statusId === 0 || statusName.includes('CANCEL')) {
      return { isEligible: false, reason: 'Execution is cancelled' };
    }

    // Status 2 (ACCEPTED) or Status 5 (AWB_ASSIGNED / Pre-order)
    if (statusId === 2 || statusId === 5 || item.isPreorder) {
      return { isEligible: true, reason: 'Eligible for alternate assignment' };
    }

    // Default: Check if execution status name indicates pending stock assignment
    if (statusName.includes('ACCEPT') || statusName.includes('PENDING STOCK')) {
      return { isEligible: true, reason: 'Eligible' };
    }

    return {
      isEligible: false,
      reason: `Current status (${item.executionStatusName || 'Status ' + statusId}) is not eligible`,
    };
  }, []);

  // Fetch and validate orders
  const handleFetchOrders = async (overrideText?: string) => {
    const raw = overrideText !== undefined ? overrideText : textareaInput;
    const identifiers = getParsedIdentifiers(raw);

    if (identifiers.length === 0) {
      toast.error('Please enter at least one reference identifier.');
      return;
    }

    setLoadingOrders(true);
    setSelectedRefNos(new Set());
    setCatalogAlternates([]);

    try {
      const data = await statusCheckBatchService.postBatchStatusCheck(identifiers);
      setOrdersList(data || []);

      if (!data || data.length === 0) {
        toast.warning('No matching order execution records found.');
      } else {
        toast.success(`Found ${data.length} order execution records.`);

        // Auto-select eligible executions
        const eligibleSet = new Set<string>();
        data.forEach((item) => {
          if (item.executionRefNo) {
            const eligibility = checkEligibility(item);
            if (eligibility.isEligible) {
              eligibleSet.add(item.executionRefNo);
            }
          }
        });
        setSelectedRefNos(eligibleSet);

        // If all selected orders share the same product, fetch pre-configured catalog alternates
        const uniqueProductCodes = Array.from(
          new Set(data.map((d) => d.productCode).filter(Boolean))
        );
        if (uniqueProductCodes.length === 1 && data[0]?.productId) {
          fetchCatalogAlternates(Number(data[0].productId));
        }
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

  // Fetch live stock availability for a list of product IDs
  const fetchStockForProductIds = useCallback(async (productIds: number[], force: boolean = false) => {
    const uniqueIds = Array.from(new Set(productIds.filter((id) => Number.isFinite(id) && id > 0)));
    const idsToFetch = force
      ? uniqueIds
      : uniqueIds.filter((id) => !requestedStockIdsRef.current.has(id));

    if (idsToFetch.length === 0) return;

    idsToFetch.forEach((id) => requestedStockIdsRef.current.add(id));
    setLoadingStockIds((prev) => {
      const next = new Set(prev);
      idsToFetch.forEach((id) => next.add(id));
      return next;
    });

    try {
      const chunkSize = 8;
      for (let i = 0; i < idsToFetch.length; i += chunkSize) {
        const chunk = idsToFetch.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map(async (id) => ({
            id,
            stock: await alternateStockAssignService.getProductStockAvailability(id),
          }))
        );
        setStockMap((prev) => {
          const next = { ...prev };
          results.forEach(({ id, stock }) => {
            next[id] = stock;
          });
          return next;
        });
      }
    } finally {
      setLoadingStockIds((prev) => {
        const next = new Set(prev);
        idsToFetch.forEach((id) => next.delete(id));
        return next;
      });
    }
  }, []);

  // Fetch catalog pre-configured alternates
  const fetchCatalogAlternates = async (productId: number) => {
    setLoadingAlternates(true);
    try {
      const alts = await alternateStockAssignService.getProductAlternates(productId);
      setCatalogAlternates(alts || []);
      if (alts && alts.length > 0) {
        fetchStockForProductIds(alts.map((a) => Number(a.alternateProductId)));
      }
    } catch (err) {
      console.warn('Could not load catalog alternates:', err);
    } finally {
      setLoadingAlternates(false);
    }
  };

  // Filtered orders list for the table
  const filteredOrders = useMemo(() => {
    return ordersList.filter((item) => {
      const eligibility = checkEligibility(item);

      // Eligibility Filter
      if (eligibilityFilter === 'ELIGIBLE' && !eligibility.isEligible) return false;
      if (eligibilityFilter === 'INELIGIBLE' && eligibility.isEligible) return false;

      // Search Query
      if (!tableFilterQuery.trim()) return true;
      const q = tableFilterQuery.toLowerCase().trim();
      const searchable = [
        item.executionRefNo,
        item.clientOrderNo,
        item.orderRefNo,
        item.clientName,
        item.productCode,
        item.productName,
        item.customerFirstName,
        item.customerLastName,
        item.executionStatusName,
        eligibility.reason,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(q);
    });
  }, [ordersList, eligibilityFilter, tableFilterQuery, checkEligibility]);

  // Derived Selection Properties
  const eligibleItems = useMemo(() => {
    return ordersList.filter((item) => {
      return Boolean(item.executionRefNo) && checkEligibility(item).isEligible;
    });
  }, [ordersList, checkEligibility]);

  const isAllEligibleSelected = useMemo(() => {
    return (
      eligibleItems.length > 0 &&
      eligibleItems.every((item) => selectedRefNos.has(item.executionRefNo!))
    );
  }, [eligibleItems, selectedRefNos]);

  const isSomeSelected = useMemo(() => {
    return (
      eligibleItems.some((item) => selectedRefNos.has(item.executionRefNo!)) &&
      !isAllEligibleSelected
    );
  }, [eligibleItems, selectedRefNos, isAllEligibleSelected]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isSomeSelected;
    }
  }, [isSomeSelected]);

  const handleToggleSelectAll = () => {
    if (isAllEligibleSelected) {
      setSelectedRefNos(new Set());
    } else {
      const next = new Set<string>();
      eligibleItems.forEach((item) => {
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

  // Filtered catalog products for autocomplete
  const filteredCatalogProducts = useMemo(() => {
    if (!productSearchQuery.trim()) return productsCatalog.slice(0, 50);
    const q = productSearchQuery.toLowerCase().trim();
    return productsCatalog
      .filter(
        (p) =>
          p.baseProductName.toLowerCase().includes(q) ||
          p.defaultSku.toLowerCase().includes(q) ||
          String(p.id).includes(q)
      )
      .slice(0, 50);
  }, [productsCatalog, productSearchQuery]);

  // Fetch live stock availability for visible dropdown items and selected product
  useEffect(() => {
    if (showProductDropdown && filteredCatalogProducts.length > 0) {
      fetchStockForProductIds(filteredCatalogProducts.map((p) => p.id));
    }
  }, [showProductDropdown, filteredCatalogProducts, fetchStockForProductIds]);

  useEffect(() => {
    if (selectedProduct?.id) {
      fetchStockForProductIds([selectedProduct.id]);
    }
  }, [selectedProduct, fetchStockForProductIds]);

  // Total quantity requested across selected orders
  const totalSelectedUnits = useMemo(() => {
    let sum = 0;
    ordersList.forEach((item) => {
      if (item.executionRefNo && selectedRefNos.has(item.executionRefNo)) {
        sum += item.quantity || item.executionQty || 1;
      }
    });
    return sum;
  }, [ordersList, selectedRefNos]);

  // Execute Alternate Stock Assignment
  const handleAssignStock = async () => {
    const executionRefNos = Array.from(selectedRefNos);
    if (executionRefNos.length === 0) {
      toast.warning('Please select at least one eligible order execution.');
      return;
    }

    const alternateSku = selectedProduct ? selectedProduct.defaultSku : productSearchQuery.trim();
    if (!alternateSku) {
      toast.warning('Please enter or select an alternate product SKU.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading(
      `Assigning alternate SKU "${alternateSku}" to ${executionRefNos.length} order(s)...`
    );

    try {
      const payload: AlternateAssignmentRequestDto = {
        executionRefNos,
        alternateSku,
        isRecurring,
        isGlobal,
      };

      const res = await alternateStockAssignService.assignAlternateStock(payload);
      setAssignmentResult(res);
      setShowResultModal(true);

      toast.success(
        `Assignment completed: ${res.data.successCount} succeeded, ${res.data.failureCount} failed.`,
        { id: toastId }
      );

      // Refresh stock availability for the assigned product and orders list
      if (selectedProduct?.id) {
        fetchStockForProductIds([selectedProduct.id], true);
      }
      handleFetchOrders();
    } catch (err: any) {
      console.error('Alternate assignment error:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to assign alternate stock.',
        { id: toastId }
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* STEP 1: MULTI-IDENTIFIER INPUT CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              1. Enter Reference Identifiers
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Enter Order Reference Numbers, Execution Reference Numbers, or Client Order Numbers (line or comma separated).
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
            placeholder={`ZK06369286-165009866-P1\nZK06369364-165009826-P1`}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 p-3.5 text-xs font-mono font-semibold focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all shadow-2xs leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const sample = SAMPLE_REFS.join('\n');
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
                    setCatalogAlternates([]);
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
              <span>Lookup & Validate Orders ({parsedInputCount})</span>
            </button>
          </div>
        </form>
      </div>

      {/* STEP 2: VALIDATED ORDERS TABLE & ELIGIBILITY */}
      {ordersList.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-in fade-in">
          {/* Metrics & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                2. Order Validations
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Total: <span className="font-mono">{ordersList.length}</span>
              </span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Eligible: <span className="font-mono">{eligibleItems.length}</span>
              </span>
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                Selected: <span className="font-mono">{selectedRefNos.size}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Filter Tabs */}
              <div className="inline-flex rounded-xl bg-slate-200/60 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setEligibilityFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    eligibilityFilter === 'ALL'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  All ({ordersList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setEligibilityFilter('ELIGIBLE')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    eligibilityFilter === 'ELIGIBLE'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Eligible ({eligibleItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setEligibilityFilter('INELIGIBLE')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    eligibilityFilter === 'INELIGIBLE'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Ineligible ({ordersList.length - eligibleItems.length})
                </button>
              </div>

              {/* Table search filter */}
              <div className="relative w-44 sm:w-56">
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={12} className={loadingOrders ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700/60">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        ref={selectAllRef}
                        checked={isAllEligibleSelected}
                        onChange={handleToggleSelectAll}
                        disabled={eligibleItems.length === 0}
                        className="h-3.5 w-3.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40"
                      />
                    </th>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Execution Ref No</th>
                    <th className="py-2.5 px-3">Client / Order Ref</th>
                    <th className="py-2.5 px-3">Product (Primary SKU)</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3">Order Status</th>
                    <th className="py-2.5 px-3">Eligibility Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No orders match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((item, idx) => {
                      const eligibility = checkEligibility(item);
                      const isSelected = item.executionRefNo
                        ? selectedRefNos.has(item.executionRefNo)
                        : false;

                      return (
                        <tr
                          key={item.executionRefNo || idx}
                          onClick={() => {
                            if (eligibility.isEligible && item.executionRefNo) {
                              handleToggleRow(item.executionRefNo);
                            }
                          }}
                          className={`transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/60 dark:bg-blue-950/20'
                              : eligibility.isEligible
                              ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                              : 'bg-slate-50/40 dark:bg-slate-900/40 opacity-70 cursor-not-allowed'
                          }`}
                        >
                          <td
                            className="py-2 px-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!eligibility.isEligible}
                              onChange={() => handleToggleRow(item.executionRefNo)}
                              className="h-3.5 w-3.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-30"
                            />
                          </td>
                          <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {item.executionRefNo || item.orderRefNo || 'N/A'}
                            </span>
                            {item.clientOrderNo && (
                              <span className="block text-[10px] text-slate-400 font-mono">
                                Client Order: {item.clientOrderNo}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.clientName || 'General Client'}
                            </span>
                            {item.orderRefNo && (
                              <span className="block text-[10px] text-slate-400 font-mono">
                                Ref: {item.orderRefNo}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.productName || 'Product'}
                            </span>
                            <span className="block text-[10px] text-slate-500 font-mono">
                              Code: {item.productCode || 'N/A'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                            {item.quantity || item.executionQty || 1}
                          </td>
                          <td className="py-2 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {item.executionStatusName || `Status ${item.executionStatus || 'Pending'}`}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            {eligibility.isEligible ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                <CheckCircle2 size={11} /> ELIGIBLE
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800" title={eligibility.reason}>
                                <XCircle size={11} /> {eligibility.reason}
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

          {/* Catalog pre-configured recommendations notice (if available) */}
          {catalogAlternates.length > 0 && (
            <div className="p-3 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl flex items-start gap-3">
              <Info size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="flex-1 text-xs">
                <span className="font-bold text-amber-800 dark:text-amber-300">
                  Pre-configured Catalog Alternates Available ({catalogAlternates.length}):
                </span>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {catalogAlternates.map((alt) => (
                    <button
                      key={alt.alternateProductId}
                      type="button"
                      onClick={() => {
                        const matched = productsCatalog.find(
                          (p) =>
                            p.defaultSku === alt.alternateProductSku ||
                            p.id === alt.alternateProductId
                        );
                        if (matched) {
                          setSelectedProduct(matched);
                          setProductSearchQuery(`${matched.baseProductName} (${matched.defaultSku})`);
                        } else {
                          setProductSearchQuery(alt.alternateProductSku);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 cursor-pointer shadow-2xs"
                    >
                      <Shuffle size={12} className="text-amber-600" />
                      <span>
                        {alt.alternateProductName} ({alt.alternateProductSku})
                      </span>
                      <span className="text-[10px] text-amber-500 font-mono">
                        Priority {alt.priority}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                          (stockMap[alt.alternateProductId] ?? 0) > 0
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {loadingStockIds.has(alt.alternateProductId)
                          ? 'Stock: ...'
                          : `Stock: ${stockMap[alt.alternateProductId] ?? 'N/A'}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: ALTERNATE PRODUCT SELECTION & SUBMISSION */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  3. Select Alternate Product & Options
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose the approved substitute SKU to allocate for the selected {selectedRefNos.size} execution(s).
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Total Units Requested:{' '}
                  <span className="font-mono font-extrabold text-blue-600 dark:text-blue-400">
                    {totalSelectedUnits} unit(s)
                  </span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Product Autocomplete Dropdown */}
              <div className="relative" ref={productDropdownRef}>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Alternate Product SKU / Catalog Name *
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={productSearchQuery}
                    onChange={(e) => {
                      setProductSearchQuery(e.target.value);
                      setSelectedProduct(null);
                      setShowProductDropdown(true);
                    }}
                    onFocus={() => setShowProductDropdown(true)}
                    placeholder="Search by SKU or Product Name..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-8 py-2.5 text-xs font-medium text-slate-800 dark:text-white transition-all focus:border-blue-500 focus:outline-none shadow-2xs"
                  />
                  {productSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setProductSearchQuery('');
                        setSelectedProduct(null);
                      }}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Dropdown Options */}
                {showProductDropdown && (
                  <div className="absolute top-full left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-30 divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCatalogProducts.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400 text-center">
                        {loadingCatalog ? 'Loading products...' : 'No matching products found.'}
                      </div>
                    ) : (
                      filteredCatalogProducts.map((prod) => (
                        <div
                          key={prod.id}
                          onClick={() => {
                            setSelectedProduct(prod);
                            setProductSearchQuery(`${prod.baseProductName} (${prod.defaultSku})`);
                            setShowProductDropdown(false);
                          }}
                          className="p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer flex items-center justify-between text-xs transition-colors"
                        >
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-100 block">
                              {prod.baseProductName}
                            </span>
                            <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                              SKU: {prod.defaultSku}
                            </span>
                          </div>
                          <div className="text-right">
                            {(() => {
                              const isLoadingStock = loadingStockIds.has(prod.id);
                              const liveStock = stockMap[prod.id] ?? prod.totalStock;
                              const badgeClass = isLoadingStock || liveStock === null || liveStock === undefined
                                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                : liveStock > 0
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300';
                              return (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold ${badgeClass}`}>
                                  {isLoadingStock ? 'Stock: ...' : `Stock: ${liveStock ?? 'N/A'}`}
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Assignment Options Checkboxes */}
              <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => {
                      setIsRecurring(e.target.checked);
                      if (!e.target.checked) setIsGlobal(false);
                    }}
                    className="h-4 w-4 mt-0.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <div>
                    <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      Save as Recurring Mapping rule in catalog (`lprod`)
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Automatically registers this substitute mapping so future batch allocation jobs consider this alternate.
                    </span>
                  </div>
                </label>

                {isRecurring && (
                  <label className="flex items-start gap-2.5 pl-6 pt-1 cursor-pointer animate-in fade-in">
                    <input
                      type="checkbox"
                      checked={isGlobal}
                      onChange={(e) => setIsGlobal(e.target.checked)}
                      className="h-4 w-4 mt-0.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div>
                      <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                        Apply Globally Across All Clients (`clientId = 0`)
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        If unchecked, this mapping applies strictly to the client of the specified orders.
                      </span>
                    </div>
                  </label>
                )}
              </div>
            </div>

            {/* Submit Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Selected for assignment:{' '}
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {selectedRefNos.size} execution(s)
                </span>{' '}
                with SKU{' '}
                <span className="font-bold font-mono text-blue-600 dark:text-blue-400">
                  {selectedProduct?.defaultSku || productSearchQuery || 'None'}
                </span>
                {selectedProduct && (
                  <span
                    className={`ml-2 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      (stockMap[selectedProduct.id] ?? selectedProduct.totalStock ?? 0) > 0
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                    }`}
                  >
                    {loadingStockIds.has(selectedProduct.id)
                      ? 'Available Stock: ...'
                      : `Available Stock: ${stockMap[selectedProduct.id] ?? selectedProduct.totalStock ?? 'N/A'}`}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleAssignStock}
                disabled={
                  submitting ||
                  selectedRefNos.size === 0 ||
                  (!selectedProduct && !productSearchQuery.trim())
                }
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs px-6 py-2.5 transition-all shadow-emerald-500/20 shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Shuffle size={16} />
                )}
                <span>Assign Alternate Stock ({selectedRefNos.size})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESULT MODAL */}
      <AssignmentResultModal
        open={showResultModal}
        onClose={() => {
          const hadSuccess = (assignmentResult?.data?.successCount ?? 0) > 0;
          setShowResultModal(false);
          if (hadSuccess) {
            window.location.reload();
          }
        }}
        result={assignmentResult}
        onClearAndReset={() => {
          setTextareaInput('');
          setOrdersList([]);
          setSelectedRefNos(new Set());
          setSelectedProduct(null);
          setProductSearchQuery('');
          setCatalogAlternates([]);
        }}
      />
    </div>
  );
}
