'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { RefreshCw, Edit3, Loader2, CheckCircle2, ChevronDown, ChevronUp, AlertCircle, AlertTriangle, Save, ShieldAlert, Download, MapPin, Plus, Check, Share2, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import { batchOrderService } from '@/services/batchOrder.service';
import { BatchSummaryData, StagingErrorOrder, BatchErrorSummaryItem } from '@/types/batchOrder';
import { courierAssignmentService, CourierPartnerOption, CourierServiceOption } from '@/services/courierAssignment.service';
import AddServiceablePincodeModal from '@/app/admin/orders/courier-assignment/components/AddServiceablePincodeModal';
import ClientProductShareModal from '@/app/admin/products/client-share/components/ClientProductShareModal';
import { EditStagingModal } from './EditStagingModal';
import { DeleteBatchModal } from './DeleteBatchModal';
import { UnblockProductModal, UnblockProductItem } from './UnblockProductModal';

interface Step3ValidationWizardProps {
  batchId: number;
  clientId?: number | null;
  businessUnitId?: number | null;
  onNext: () => void;
  onAbort: () => void;
  onSaveExit?: () => void;
}

interface ErrorCategoryGroup {
  id: string;
  name: string;
  counterName: string;
  errorIds: number[];
  errorCodes: string[];
}

const ERROR_CATEGORIES: ErrorCategoryGroup[] = [
  {
    id: 'duplicate',
    name: 'Duplicate Orders',
    counterName: 'duplicateCount',
    errorIds: [30, 31],
    errorCodes: ['DUPLICATE_ORDER', 'DUPLICATE_ROW'],
  },
  {
    id: 'product',
    name: 'Product Validation',
    counterName: 'invalidProductCount',
    errorIds: [2, 20, 21, 22, 23],
    errorCodes: ['MISSING_PRODUCT', 'PRODUCT_NOT_FOUND', 'PRODUCT_NOT_SHARED', 'INVALID_ADHOC_PRODUCT', 'PRODUCT_BLOCKED'],
  },
  {
    id: 'pincode',
    name: 'Pincode & City Validation',
    counterName: 'invalidPincodeCount',
    errorIds: [7, 8, 9, 11, 50, 51, 52],
    errorCodes: [
      'MISSING_PINCODE',
      'INVALID_PINCODE',
      'UNSERVICEABLE_PINCODE',
      'INVALID_CITY_FOR_PINCODE',
      'INVALID_CITY',
      'CITY_PINCODE_MISMATCH',
      'CITY_NOT_FOUND',
      'MISSING_CITY',
      'INVALID_CITY_PINCODE',
    ],
  },
  {
    id: 'mobile',
    name: 'Mobile Validation',
    counterName: 'invalidMobileCount',
    errorIds: [5, 10],
    errorCodes: ['MISSING_MOBILE', 'INVALID_MOBILE'],
  },
  {
    id: 'address',
    name: 'Address Validation',
    counterName: 'invalidAddressCount',
    errorIds: [4, 6],
    errorCodes: ['MISSING_CUSTOMER_NAME', 'MISSING_ADDRESS'],
  },
  {
    id: 'customer',
    name: 'Customer Validation',
    counterName: 'invalidCustomerCount',
    errorIds: [40],
    errorCodes: ['BLACKLISTED_CUSTOMER'],
  },
  {
    id: 'program',
    name: 'Program Validation',
    counterName: 'invalidProgramCount',
    errorIds: [24],
    errorCodes: ['PROGRAM_NOT_FOUND'],
  },
  {
    id: 'courier',
    name: 'Courier Validation',
    counterName: 'invalidCourierCount',
    errorIds: [70],
    errorCodes: ['COURIER_NOT_AVAILABLE'],
  },
  {
    id: 'price',
    name: 'Price Validation',
    counterName: 'invalidPriceCount',
    errorIds: [13, 60, 61, 62],
    errorCodes: ['INVALID_PRICE', 'PRICE_MISSING', 'PRICE_MISMATCH', 'INVALID_PRICE_TYPE'],
  },
  {
    id: 'order',
    name: 'Order Validation',
    counterName: 'invalidOrderCount',
    errorIds: [1, 3, 12, 14, 80, 81, 90, 100, 101],
    errorCodes: [
      'MISSING_CLIENT_ORDER_NO',
      'MISSING_QUANTITY',
      'INVALID_QUANTITY',
      'INVALID_DATE',
      'COLUMN_MAPPING_MISSING',
      'UNKNOWN_COLUMN',
      'SYSTEM_ERROR',
      'ORIGINAL_ORDER_NOT_FOUND',
      'ORDER_NOT_ELIGIBLE_FOR_RESHIP',
    ],
  },
];

export const isErrorItemInGroup = (cat: ErrorCategoryGroup, item: BatchErrorSummaryItem): boolean => {
  // 1. Direct error ID match
  if (cat.errorIds.includes(item.errorId)) return true;

  // 2. Direct error code match
  const code = (item.errorCode || '').toUpperCase().trim();
  if (code && cat.errorCodes.some((c) => c.toUpperCase() === code)) return true;

  // 3. Category-specific semantic matching (e.g. City & Pincode error variations)
  const msg = (item.errorMessage || '').toLowerCase();
  if (cat.id === 'pincode') {
    if (
      code.includes('PINCODE') ||
      code.includes('CITY') ||
      msg.includes('pincode') ||
      msg.includes('city')
    ) {
      return true;
    }
  }

  return false;
};

export const getItemsForCategory = (cat: ErrorCategoryGroup, allItems?: BatchErrorSummaryItem[]): BatchErrorSummaryItem[] => {
  if (!allItems || allItems.length === 0) return [];
  const matched = allItems.filter((item) => isErrorItemInGroup(cat, item));

  // If this is the 'order' category, also catch any unmapped/uncategorized errors so nothing is lost
  if (cat.id === 'order') {
    const unhandled = allItems.filter((item) => {
      return !ERROR_CATEGORIES.some((otherCat) => otherCat.id !== 'order' && isErrorItemInGroup(otherCat, item));
    });
    unhandled.forEach((u) => {
      if (!matched.some((m) => m.errorId === u.errorId)) {
        matched.push(u);
      }
    });
  }

  return matched;
};

const formatSafeText = (val: any, fallback = ''): string => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (typeof val === 'object') {
    if (val.reason) return String(val.reason);
    if (val.message) return String(val.message);
    if (val.errorMessage) return String(val.errorMessage);
    if (val.remarks) return String(val.remarks);
    if (val.error) return String(val.error);
    try {
      return JSON.stringify(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
};

export const Step3ValidationHeader: React.FC<{
  batchId: number;
  summary: BatchSummaryData | null;
  isPolling: boolean;
  revalidating: boolean;
  onRevalidate: () => void;
}> = ({ batchId, summary, isPolling, revalidating, onRevalidate }) => {
  const totalCount = summary?.totalRows ?? 0;
  const passCount = summary?.passRows ?? 0;
  const warnCount = summary?.warningRows ?? (summary as any)?.warningCount ?? 0;
  const failCount = summary?.failRows ?? 0;
  const statusStr = summary?.status || (isPolling ? 'PROCESSING' : 'VALIDATED');

  return null;
  /*
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Order Data Validation Engine
        </h2>
        <p className="text-xs text-slate-500">
          Batch #{batchId} • Status:{' '}
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {statusStr}
          </span>
        </p>
      </div>

      <div className="flex items-center gap-6 text-xs font-semibold">
        <div className="text-blue-600 dark:text-blue-400">
          Total Count: <span className="text-sm font-bold">{totalCount}</span>
        </div>
        <div className="text-emerald-600 dark:text-emerald-400">
          Total Pass Count: <span className="text-sm font-bold">{passCount}</span>
        </div>
        <div className="text-amber-600 dark:text-amber-400">
          Total Warn Count: <span className="text-sm font-bold">{warnCount}</span>
        </div>
        <div className="text-red-600 dark:text-red-400">
          Total Fail Count: <span className="text-sm font-bold">{failCount}</span>
        </div>

        <button
          onClick={onRevalidate}
          disabled={revalidating || isPolling}
          className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 transition-all"
        >
          {revalidating || isPolling ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Revalidate Batch
        </button>
      </div>
    </div>
  );
  */
};

export const Step3ValidationAccordionsCard: React.FC<{
  batchId: number;
  clientId?: number | null;
  businessUnitId?: number | null;
  onNext: () => void;
  onAbort: () => void;
  onSaveExit?: () => void;
}> = ({ batchId, clientId, businessUnitId, onNext, onAbort, onSaveExit }) => {
  const [summary, setSummary] = useState<BatchSummaryData | null>(null);
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>('pincode');
  const [selectedErrorIdMap, setSelectedErrorIdMap] = useState<Record<string, number>>({});
  const [errorOrders, setErrorOrders] = useState<StagingErrorOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [editingOrder, setEditingOrder] = useState<StagingErrorOrder | null>(null);
  const [showAbortModal, setShowAbortModal] = useState<boolean>(false);
  const [downloadingErrorId, setDownloadingErrorId] = useState<number | null>(null);
  const [downloadingSplit, setDownloadingSplit] = useState<boolean>(false);
  const [splitOrders, setSplitOrders] = useState<StagingErrorOrder[]>([]);
  const [loadingSplitOrders, setLoadingSplitOrders] = useState<boolean>(false);
  const [isSplitExpanded, setIsSplitExpanded] = useState<boolean>(false);

  const handleDownloadSplitOrdersData = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setDownloadingSplit(true);
      const rows = splitOrders.length > 0 ? splitOrders : await batchOrderService.getSplitOrders(batchId);
      if (!rows || rows.length === 0) {
        alert('No split order records found to download.');
        return;
      }

      const excludedKeys = ['stagingId', 'rowNo', 'staging_id', 'row_no'];
      const keys = Array.from(new Set(rows.flatMap((item) => Object.keys(item)))).filter(
        (k) => !excludedKeys.includes(k)
      );

      const escapeCsv = (val: any) => {
        if (val === null || val === undefined) return '""';
        let str = String(val).replace(/"/g, '""');
        if (str.includes(',') || str.includes('\n') || str.includes('"')) {
          str = `"${str}"`;
        }
        return str;
      };

      const headerRow = keys.map(escapeCsv).join(',');
      const dataRows = rows.map((row: any) => keys.map((k) => escapeCsv(row[k])).join(','));
      const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Batch_${batchId}_Split_Orders.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download split orders data:', err);
      alert('Failed to download split orders data. Please try again.');
    } finally {
      setDownloadingSplit(false);
    }
  };

  const fetchSplitOrders = useCallback(async () => {
    if (!batchId) return;
    setLoadingSplitOrders(true);
    try {
      const data = await batchOrderService.getSplitOrders(batchId);
      setSplitOrders(data || []);
    } catch (err) {
      console.warn('Error fetching split orders:', err);
      setSplitOrders([]);
    } finally {
      setLoadingSplitOrders(false);
    }
  }, [batchId]);

  useEffect(() => {
    fetchSplitOrders();
  }, [fetchSplitOrders]);

  const handleSelectErrorTab = (
    e: React.MouseEvent,
    catId: string,
    errorId: number
  ) => {
    e.stopPropagation();
    if (expandedCategoryId !== catId) {
      setExpandedCategoryId(catId);
    }
    setSelectedErrorIdMap((prev) => ({
      ...prev,
      [catId]: errorId,
    }));
  };

  const handleDownloadAccordionErrorData = async (
    e: React.MouseEvent,
    catId: string,
    errorId: number,
    errorCode: string
  ) => {
    e.stopPropagation();
    if (expandedCategoryId !== catId) {
      setExpandedCategoryId(catId);
    }
    setSelectedErrorIdMap((prev) => ({
      ...prev,
      [catId]: errorId,
    }));

    try {
      setDownloadingErrorId(errorId);
      const rows = await batchOrderService.getErrorOrders(batchId, errorId);
      if (!rows || rows.length === 0) {
        alert(`No error records found for ${errorCode}.`);
        return;
      }

      // Extract all unique keys across returned objects, excluding stagingId and rowNo
      const excludedKeys = ['stagingId', 'rowNo', 'staging_id', 'row_no'];
      const keys = Array.from(new Set(rows.flatMap((item) => Object.keys(item)))).filter(
        (k) => !excludedKeys.includes(k)
      );

      const escapeCsv = (val: any) => {
        if (val === null || val === undefined) return '""';
        let str = String(val).replace(/"/g, '""');
        if (str.includes(',') || str.includes('\n') || str.includes('"')) {
          str = `"${str}"`;
        }
        return str;
      };

      const headerRow = keys.map(escapeCsv).join(',');
      const dataRows = rows.map((row: any) => keys.map((k) => escapeCsv(row[k])).join(','));
      const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Batch_${batchId}_Error_${errorCode}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(`Failed to download error data for ${errorCode}:`, err);
      alert(`Failed to download error data for ${errorCode}. Please try again.`);
    } finally {
      setDownloadingErrorId(null);
    }
  };

  const fetchSummary = useCallback(async () => {
    try {
      const data = await batchOrderService.getBatchSummary(batchId);
      setSummary(data);
    } catch (err) {
      console.warn('Failed to fetch summary:', err);
    }
  }, [batchId]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const getCategoryErrorCount = useCallback(
    (cat: ErrorCategoryGroup): number => {
      if (!summary?.errorSummary) return 0;
      return getItemsForCategory(cat, summary.errorSummary)
        .reduce((sum, e) => sum + e.count, 0);
    },
    [summary]
  );

  const hasAutoExpandedRef = useRef<boolean>(false);

  useEffect(() => {
    hasAutoExpandedRef.current = false;
  }, [batchId]);

  useEffect(() => {
    if (!hasAutoExpandedRef.current && summary?.errorSummary && summary.errorSummary.length > 0) {
      const firstFailingCat = ERROR_CATEGORIES.find((cat) => getCategoryErrorCount(cat) > 0);
      if (firstFailingCat) {
        setExpandedCategoryId(firstFailingCat.id);
        hasAutoExpandedRef.current = true;
      }
    }
  }, [summary, getCategoryErrorCount]);

  const activeErrorId = expandedCategoryId ? selectedErrorIdMap[expandedCategoryId] || null : null;

  useEffect(() => {
    if (!expandedCategoryId) return;
    const cat = ERROR_CATEGORIES.find((c) => c.id === expandedCategoryId);
    if (!cat) return;

    const catErrorItems = getItemsForCategory(cat, summary?.errorSummary);
    const currentVal = selectedErrorIdMap[expandedCategoryId];

    if (catErrorItems.length > 0) {
      const exists = catErrorItems.some((e) => e.errorId === currentVal);
      if (!exists) {
        setSelectedErrorIdMap((prev) => ({
          ...prev,
          [expandedCategoryId]: catErrorItems[0].errorId,
        }));
      }
    } else if (cat.errorIds.length > 0) {
      if (currentVal !== cat.errorIds[0]) {
        setSelectedErrorIdMap((prev) => ({
          ...prev,
          [expandedCategoryId]: cat.errorIds[0],
        }));
      }
    }
  }, [expandedCategoryId, summary, selectedErrorIdMap]);

  const fetchErrorOrders = useCallback(async () => {
    if (!activeErrorId || !expandedCategoryId) {
      setErrorOrders([]);
      return;
    }
    setLoadingOrders(true);
    try {
      const rows = await batchOrderService.getErrorOrders(batchId, activeErrorId);
      setErrorOrders(rows);
    } catch (err) {
      console.warn('Error fetching error orders:', err);
      setErrorOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  }, [batchId, activeErrorId, expandedCategoryId]);

  useEffect(() => {
    fetchErrorOrders();
  }, [fetchErrorOrders]);

  useEffect(() => {
    const handleSummaryUpdated = (e: any) => {
      if (e.detail?.batchId === batchId && e.detail?.data) {
        setSummary(e.detail.data);
      }
    };
    const handleRevalidated = (e: any) => {
      if (e.detail?.batchId === batchId) {
        fetchSummary();
        fetchErrorOrders();
        fetchSplitOrders();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('batch-summary-updated', handleSummaryUpdated);
      window.addEventListener('batch-revalidated', handleRevalidated);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('batch-summary-updated', handleSummaryUpdated);
        window.removeEventListener('batch-revalidated', handleRevalidated);
      }
    };
  }, [batchId, fetchSummary, fetchErrorOrders, fetchSplitOrders]);

  const toggleAccordion = (catId: string) => {
    setExpandedCategoryId((prev) => (prev === catId ? null : catId));
  };

  const handleEditSuccess = async (updatedOrder: StagingErrorOrder) => {
    setErrorOrders((prev) =>
      prev.map((o) => (o.stagingId === updatedOrder.stagingId ? updatedOrder : o))
    );
    setSplitOrders((prev) =>
      prev.map((o) => (o.stagingId === updatedOrder.stagingId ? updatedOrder : o))
    );
    await fetchSummary();
    await fetchErrorOrders();
    await fetchSplitOrders();
  };

  const [revalidatingBatch, setRevalidatingBatch] = useState<boolean>(false);

  const handleRevalidateBatchAction = async () => {
    setRevalidatingBatch(true);
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const revalUrl = `https://v2.lakeetech.com/order/staging/validate/${batchId}`;
    console.group('%c🔄 [BATCH RE-VALIDATION] Triggering Engine & Polling', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', revalUrl);
    console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'POST');
    console.log('\n%c📋 Re-validate cURL:', 'color: #10b981; font-weight: bold;');
    console.log(`curl --location --request POST '${revalUrl}' \\\n  --header 'Authorization: Bearer ${token || '<YOUR_ACCESS_TOKEN>'}'`);

    try {
      const revalRes = await batchOrderService.revalidateBatch(batchId);
      console.log('%c📥 Re-validate Batch Initial Response:', 'color: #10b981; font-weight: bold;', revalRes);

      // Polling loop: Wait until backend validation finishes (status !== 'PROCESSING' && batchStatus !== 1)
      let attempts = 0;
      const maxAttempts = 15; // Up to 30 seconds
      while (attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const currentSummary = await batchOrderService.getBatchSummary(batchId);
        console.log(`[Batch Revalidation Polling #${attempts + 1}] Status:`, currentSummary?.status, 'BatchStatus:', currentSummary?.batchStatus);
        const isProcessing = currentSummary?.status === 'PROCESSING' || currentSummary?.batchStatus === 1;
        if (!isProcessing) {
          setSummary(currentSummary);
          break;
        }
        attempts++;
      }

      await fetchSummary();
      await fetchErrorOrders();
      await fetchSplitOrders();
      console.log('%c✅ Batch re-validation completed and refreshed.', 'color: #10b981; font-weight: bold;');
      console.groupEnd();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('batch-revalidated', { detail: { batchId } })
        );
      }
    } catch (err: any) {
      console.error('%c❌ Re-validate Batch Error:', 'color: #ef4444; font-weight: bold;', err);
      if (err.response) {
        console.log('Error Response Status:', err.response.status);
        console.log('Error Response Data:', err.response.data);
      }
      console.groupEnd();
      console.warn('Revalidate batch error:', err);
    } finally {
      setRevalidatingBatch(false);
    }
  };

  // Courier Pincode Service states & actions (for Courier Validation accordion)
  const [couriers, setCouriers] = useState<CourierPartnerOption[]>([]);
  const [services, setServices] = useState<CourierServiceOption[]>([]);
  const [loadingCouriersAndServices, setLoadingCouriersAndServices] = useState<boolean>(false);
  const [selectedCourierStagingIds, setSelectedCourierStagingIds] = useState<number[]>([]);
  const [addedCourierPincodes, setAddedCourierPincodes] = useState<Set<string>>(new Set());
  const [addPincodeModalOpen, setAddPincodeModalOpen] = useState<boolean>(false);
  const [pincodesToAdd, setPincodesToAdd] = useState<string[]>([]);
  const [activeShipMode, setActiveShipMode] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    const loadCouriersAndServices = async () => {
      if (couriers.length > 0 && services.length > 0) return;
      setLoadingCouriersAndServices(true);
      try {
        const data = await courierAssignmentService.getAllCouriersAndServices();
        if (isMounted) {
          setCouriers(data.couriers || []);
          setServices(data.services || []);
        }
      } catch (err) {
        console.warn('Failed to load couriers and services:', err);
      } finally {
        if (isMounted) {
          setLoadingCouriersAndServices(false);
        }
      }
    };
    if (expandedCategoryId === 'courier') {
      loadCouriersAndServices();
    }
    return () => {
      isMounted = false;
    };
  }, [expandedCategoryId, couriers.length, services.length]);

  useEffect(() => {
    if (expandedCategoryId !== 'courier') {
      setSelectedCourierStagingIds([]);
    }
    if (expandedCategoryId !== 'product') {
      setSelectedBlockedStagingIds([]);
    }
  }, [expandedCategoryId]);

  const getRowPincode = useCallback((row: StagingErrorOrder): string => {
    const raw = row.pincode || (row as any).postalCode || (row as any).zip || (row as any).destinationPincode || '';
    return String(raw).trim();
  }, []);

  const selectedUniquePincodes = Array.from(
    new Set(
      errorOrders
        .filter((o) => selectedCourierStagingIds.includes(o.stagingId))
        .map(getRowPincode)
        .filter((pin) => /^\d{6}$/.test(pin))
    )
  );

  const selectableCourierRows = errorOrders.filter((r) => r.stagingId);
  const allCourierSelected =
    selectableCourierRows.length > 0 &&
    selectableCourierRows.every((r) => selectedCourierStagingIds.includes(r.stagingId));
  const someCourierSelected =
    selectableCourierRows.some((r) => selectedCourierStagingIds.includes(r.stagingId)) &&
    !allCourierSelected;

  const handleToggleSelectAllCourier = () => {
    if (allCourierSelected) {
      setSelectedCourierStagingIds([]);
    } else {
      setSelectedCourierStagingIds(selectableCourierRows.map((r) => r.stagingId));
    }
  };

  const handleOpenBulkAddPincodes = () => {
    if (selectedUniquePincodes.length === 0) {
      alert('None of the selected orders have a valid 6-digit destination pincode. Please edit the order addresses.');
      return;
    }
    setActiveShipMode('');
    setPincodesToAdd(selectedUniquePincodes);
    setAddPincodeModalOpen(true);
  };

  const handleAddPincodeSuccess = async (addedPins: string[]) => {
    setAddedCourierPincodes((prev) => {
      const next = new Set(prev);
      addedPins.forEach((p) => next.add(p));
      return next;
    });
    setSelectedCourierStagingIds([]);
    setAddPincodeModalOpen(false);

    // Auto-revalidate the batch so newly covered orders clear out
    await handleRevalidateBatchAction();
  };

  // Client Product Share states & actions (for PRODUCT_NOT_SHARED error rows)
  const [shareProductModalOpen, setShareProductModalOpen] = useState<boolean>(false);
  const [shareProductInitialData, setShareProductInitialData] = useState<any | null>(null);
  const [clientsList, setClientsList] = useState<any[]>([]);
  const [batchMeta, setBatchMeta] = useState<any | null>(null);

  useEffect(() => {
    let isMounted = true;
    axiosInstance
      .get('/client', { headers: { Accept: 'application/x-ndjson, application/json' } })
      .then(({ data }) => {
        if (!isMounted) return;
        let parsed: any[] = [];
        if (typeof data === 'string') {
          parsed = data
            .split('\n')
            .filter(Boolean)
            .map((l) => {
              try {
                return JSON.parse(l);
              } catch {
                return null;
              }
            })
            .filter(Boolean);
        } else if (Array.isArray(data)) {
          parsed = data;
        } else if (data?.data && Array.isArray(data.data)) {
          parsed = data.data;
        }
        setClientsList(parsed);
      })
      .catch((err) => console.warn('Failed to load clients list:', err));

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    if (batchId) {
      batchOrderService
        .getBatchList({ startDate: '2020-01-01', endDate: '2030-12-31' })
        .then((batches) => {
          if (!isMounted) return;
          const found = batches.find((b) => Number(b.batchId) === Number(batchId) || Number(b.id) === Number(batchId));
          if (found) {
            setBatchMeta(found);
            if (typeof window !== 'undefined') {
              if (found.clientId) sessionStorage.setItem('activeBatchClientId', String(found.clientId));
              if (found.businessUnitId) sessionStorage.setItem('activeBatchBusinessUnitId', String(found.businessUnitId));
            }
          }
        })
        .catch((err) => console.warn('Failed to fetch batch metadata:', err));
    }
    return () => {
      isMounted = false;
    };
  }, [batchId]);

  const handleOpenShareProduct = (row: StagingErrorOrder) => {
    const rawCode = row.clientProductCode || row.productCode || '';
    const rawName = row.productName || row.clientProductName || (row as any).productTitle || '';
    const rawPrice = Number(row.clientUnitPrice ?? row.price ?? 0);
    const sessionClientId = typeof window !== 'undefined' ? Number(sessionStorage.getItem('activeBatchClientId')) : null;
    const sessionBuId = typeof window !== 'undefined' ? Number(sessionStorage.getItem('activeBatchBusinessUnitId')) : null;

    let targetClientId =
      Number((row as any).clientId) ||
      Number(clientId) ||
      Number(batchMeta?.clientId) ||
      Number((summary as any)?.clientId) ||
      Number((summary as any)?.data?.clientId) ||
      (sessionClientId && sessionClientId > 0 ? sessionClientId : 0) ||
      0;

    if (!targetClientId && clientsList.length > 0) {
      const codeToMatch = (row as any).clientCode || batchMeta?.clientCode || (summary as any)?.clientCode;
      if (codeToMatch) {
        const found = clientsList.find((c) => c.clientCode?.toUpperCase() === String(codeToMatch).toUpperCase());
        if (found) targetClientId = found.id;
      }
    }

    let targetBuId =
      Number((row as any).businessUnitId) ||
      Number(businessUnitId) ||
      Number(batchMeta?.businessUnitId) ||
      Number((summary as any)?.businessUnitId) ||
      (sessionBuId && sessionBuId > 0 ? sessionBuId : 0) ||
      0;

    if (targetClientId && (!targetBuId || targetBuId === 0)) {
      const matchingClient = clientsList.find((c) => Number(c.id) === Number(targetClientId));
      if (matchingClient?.businessUnits && matchingClient.businessUnits.length > 0) {
        targetBuId = matchingClient.businessUnits[0].id;
      }
    }

    // Only set productId if a genuine product catalog ID exists (never use staging row ID)
    const targetProductId = Number((row as any).productId) > 0 ? Number((row as any).productId) : 0;
    const rawPriceTypeId = Number((row as any).priceTypeId);
    const targetPriceTypeId = rawPriceTypeId && [1, 2, 3, 4].includes(rawPriceTypeId) ? rawPriceTypeId : 1;

    console.log('[BatchOrders] Opening ClientProductShareModal with:', {
      targetClientId,
      targetBuId,
      targetProductId,
      rawCode,
      rawName,
      rawPrice,
      stagingId: row.stagingId,
    });

    setShareProductInitialData({
      stagingId: row.stagingId,
      clientId: targetClientId,
      businessUnitId: targetBuId,
      productId: targetProductId,
      priceTypeId: targetPriceTypeId,
      clientSkuCode: rawCode,
      productName: rawName || rawCode,
      productCode: rawCode,
      clientUnitPrice: rawPrice,
      clientUnitCourierPrice: 0,
      lakeeUnitPrice: 0,
      lakeeCourierPrice: 0,
      commissionPercent: 0,
      sellingPrice: rawPrice,
      basePrice: rawPrice,
      transferPrice: rawPrice,
      courierPrice: 0,
      minQty: row.quantity ?? row.orderQuantity ?? 1,
      bufferStock: 0,
      leadTimeDays: 0,
      shippingPrice: 0,
      taxPrice: 0,
      customerDiscount: 0,
      lakeePrice: 0,
      commissionDirection: 0,
      commissionScope: 0,
      discountPercent: 0,
    });
    setShareProductModalOpen(true);
  };

  const handleShareProductSuccess = async () => {
    setShareProductModalOpen(false);
    setShareProductInitialData(null);
    toast.success('Product Share approved! Re-validating batch...');
    await handleRevalidateBatchAction();
  };

  // Blocked Product Unblock states & actions (for PRODUCT_BLOCKED error rows)
  const [unblockModalOpen, setUnblockModalOpen] = useState<boolean>(false);
  const [productsToUnblock, setProductsToUnblock] = useState<UnblockProductItem[]>([]);
  const [selectedBlockedStagingIds, setSelectedBlockedStagingIds] = useState<number[]>([]);

  const getRowProductSku = useCallback((row: StagingErrorOrder): string => {
    return (row.productCode || row.clientProductCode || (row as any).sku || (row as any).productSku || '').trim();
  }, []);

  const getRowProductName = useCallback((row: StagingErrorOrder): string => {
    return (row.productName || row.clientProductName || (row as any).productTitle || '').trim();
  }, []);

  const selectedBlockedOrders = useMemo(() => {
    return errorOrders.filter((o) => selectedBlockedStagingIds.includes(o.stagingId));
  }, [errorOrders, selectedBlockedStagingIds]);

  const selectedUniqueBlockedProducts = useMemo((): UnblockProductItem[] => {
    const map = new Map<string, UnblockProductItem>();
    for (const row of selectedBlockedOrders) {
      const rawSku = getRowProductSku(row);
      if (!rawSku) continue;
      const clientSku = (row.clientProductCode || (row as any).sku || '').trim();
      const existing = map.get(rawSku);
      if (existing) {
        existing.orderCount = (existing.orderCount || 0) + 1;
        if (existing.stagingIds && !existing.stagingIds.includes(row.stagingId)) {
          existing.stagingIds.push(row.stagingId);
        }
      } else {
        map.set(rawSku, {
          clientSku: clientSku || rawSku,
          lakeeSku: row.productCode || '',
          sku: row.productCode || rawSku,
          productName: getRowProductName(row),
          orderCount: 1,
          stagingIds: [row.stagingId],
        });
      }
    }
    return Array.from(map.values());
  }, [selectedBlockedOrders, getRowProductSku, getRowProductName]);

  const allUniqueBlockedProducts = useMemo((): UnblockProductItem[] => {
    const map = new Map<string, UnblockProductItem>();
    for (const row of errorOrders) {
      const rawSku = getRowProductSku(row);
      if (!rawSku) continue;
      const clientSku = (row.clientProductCode || (row as any).sku || '').trim();
      const existing = map.get(rawSku);
      if (existing) {
        existing.orderCount = (existing.orderCount || 0) + 1;
        if (existing.stagingIds && !existing.stagingIds.includes(row.stagingId)) {
          existing.stagingIds.push(row.stagingId);
        }
      } else {
        map.set(rawSku, {
          clientSku: clientSku || rawSku,
          lakeeSku: row.productCode || '',
          sku: row.productCode || rawSku,
          productName: getRowProductName(row),
          orderCount: 1,
          stagingIds: [row.stagingId],
        });
      }
    }
    return Array.from(map.values());
  }, [errorOrders, getRowProductSku, getRowProductName]);

  const allBlockedSelected =
    errorOrders.length > 0 &&
    errorOrders.every((row) => selectedBlockedStagingIds.includes(row.stagingId));

  const someBlockedSelected =
    selectedBlockedStagingIds.length > 0 && !allBlockedSelected;

  const handleToggleSelectAllBlocked = () => {
    if (allBlockedSelected) {
      setSelectedBlockedStagingIds([]);
    } else {
      setSelectedBlockedStagingIds(errorOrders.map((r) => r.stagingId));
    }
  };

  const handleToggleSelectBlockedRow = (stagingId: number) => {
    setSelectedBlockedStagingIds((prev) =>
      prev.includes(stagingId)
        ? prev.filter((id) => id !== stagingId)
        : [...prev, stagingId]
    );
  };

  const handleOpenUnblockSingle = (row: StagingErrorOrder) => {
    const rawSku = getRowProductSku(row);
    const prodName = getRowProductName(row);
    const clientSku = (row.clientProductCode || (row as any).sku || '').trim();

    console.group('%c🔍 [UNBLOCK PRODUCT] Row Clicked', 'color: #3b82f6; font-weight: bold;');
    console.log('Staging Order Row:', row);
    console.log('clientProductCode:', row.clientProductCode);
    console.log('productCode:', row.productCode);
    console.log('productName:', prodName);
    console.groupEnd();

    if (!rawSku && !prodName) {
      toast.error('Product SKU / Code and Product Name are missing for this order row');
      return;
    }
    const matchingOrders = errorOrders.filter((r) => getRowProductSku(r) === rawSku);
    const allStagingIds = matchingOrders.length > 0 ? matchingOrders.map((o) => o.stagingId) : [row.stagingId];
    setProductsToUnblock([
      {
        clientSku: clientSku || rawSku,
        lakeeSku: row.productCode || '',
        sku: row.productCode || rawSku,
        productName: prodName,
        orderCount: matchingOrders.length || 1,
        stagingIds: allStagingIds,
      },
    ]);
    setUnblockModalOpen(true);
  };

  const handleOpenBulkUnblock = () => {
    if (selectedUniqueBlockedProducts.length === 0) {
      toast.error('Please select at least one blocked product order to unblock');
      return;
    }
    setProductsToUnblock(selectedUniqueBlockedProducts);
    setUnblockModalOpen(true);
  };

  const handleOpenUnblockAll = () => {
    if (allUniqueBlockedProducts.length === 0) {
      toast.error('No blocked products found to unblock');
      return;
    }
    setProductsToUnblock(allUniqueBlockedProducts);
    setUnblockModalOpen(true);
  };

  const handleUnblockSuccess = async () => {
    setUnblockModalOpen(false);
    setProductsToUnblock([]);
    setSelectedBlockedStagingIds([]);
    await handleRevalidateBatchAction();
  };

  const handleAbortAction = async () => {
    if (window.confirm(`Are you sure you want to abort batch #${batchId}?`)) {
      try {
        await batchOrderService.deleteBatch(batchId);
      } catch (err) {
        console.warn('Delete batch error:', err);
      }
      onAbort();
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-6">
      <div className="border-b border-slate-100 pb-3 dark:border-slate-800 space-y-1.5">
        {/* Top Header Row with Title + Batch Badge + Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Bulk Reship Data Validation Engine
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <span>Batch #{batchId}</span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span>Status:</span>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-900 text-[11px]">
                VALIDATED
              </span>
            </div>

            {/* Revalidate Batch Button Next to Batch & Status */}
            <button
              type="button"
              disabled={revalidatingBatch}
              onClick={handleRevalidateBatchAction}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 transition-all"
              title="Re-run validation engine for this batch"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${revalidatingBatch ? 'animate-spin' : ''}`} />
              <span>Revalidate Batch</span>
            </button>
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSaveExit}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-all cursor-pointer"
            >
              Save (&) Exit
            </button>
            <button
              type="button"
              onClick={handleAbortAction}
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-bold text-red-600 shadow-2xs hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-400 transition-all cursor-pointer"
            >
              Abort
            </button>
            <button
              type="button"
              onClick={onNext}
              className="rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition-all cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>

        {/* Simple Text Format Metrics Row */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
          <div>
            <span>Total Count: </span>
            <span className="font-extrabold text-slate-900 dark:text-white">
              {summary?.totalRows ?? (summary as any)?.totalOrders ?? (summary as any)?.totalCount ?? 0}
            </span>
          </div>

          <span className="text-slate-300 dark:text-slate-700">•</span>

          <div>
            <span>Total Pass Count: </span>
            <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
              {summary?.passRows ?? (summary as any)?.savedRows ?? (summary as any)?.passCount ?? 0}
            </span>
          </div>

          <span className="text-slate-300 dark:text-slate-700">•</span>

          <div>
            <span>Total Warn Count: </span>
            <span className="font-extrabold text-amber-600 dark:text-amber-400">
              {summary?.warningRows ?? (summary as any)?.warningCount ?? 0}
            </span>
          </div>

          <span className="text-slate-300 dark:text-slate-700">•</span>

          <div>
            <span>Total Fail Count: </span>
            <span className="font-extrabold text-red-600 dark:text-red-400">
              {summary?.failRows ?? (summary as any)?.failedRows ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Accordion Categories List */}
      <div className="space-y-3">
        {ERROR_CATEGORIES.map((cat) => {
          const count = getCategoryErrorCount(cat);
          const isExpanded = expandedCategoryId === cat.id;
          const categoryErrorItems = getItemsForCategory(cat, summary?.errorSummary);
          const currentSelectedErrorId = selectedErrorIdMap[cat.id];
          const activeErrItem = categoryErrorItems.find((e) => e.errorId === currentSelectedErrorId);
          const isCurrentSelectedWarning = activeErrItem?.blocking === false;
          const isAllWarnings = categoryErrorItems.length > 0 && categoryErrorItems.every((e) => e.blocking === false);
          const isMissingProductSelected = cat.id === 'product' && activeErrItem?.errorCode === 'MISSING_PRODUCT';
          const isProductNotSharedSelected = cat.id === 'product' && activeErrItem?.errorCode === 'PRODUCT_NOT_SHARED';
          const isProductBlockedSelected =
            cat.id === 'product' &&
            (activeErrItem?.errorCode === 'PRODUCT_BLOCKED' ||
              activeErrItem?.errorId === 23 ||
              activeErrItem?.errorCode?.toUpperCase().includes('BLOCK'));

          return (
            <div
              key={cat.id}
              className={`rounded-2xl border transition-all overflow-hidden ${isExpanded
                ? isAllWarnings
                  ? 'border-amber-500 bg-white shadow-md dark:border-amber-600 dark:bg-slate-900'
                  : 'border-blue-500 bg-white shadow-md dark:border-blue-600 dark:bg-slate-900'
                : 'border-slate-200 bg-white shadow-xs hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
            >
              {/* Accordion Header Bar */}
              <button
                type="button"
                onClick={() => toggleAccordion(cat.id)}
                className={`flex w-full items-center justify-between p-2 text-left transition-colors ${count > 0
                  ? isAllWarnings
                    ? 'bg-amber-50/50 hover:bg-amber-50/80 dark:bg-amber-950/20 dark:hover:bg-amber-950/30'
                    : 'bg-red-50/40 hover:bg-red-50/70 dark:bg-red-950/20 dark:hover:bg-red-950/30'
                  : 'bg-slate-50/40 hover:bg-slate-50/80 dark:bg-slate-800/20 dark:hover:bg-slate-800/40'
                  }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-mono font-bold ${count > 0
                      ? isAllWarnings
                        ? 'bg-amber-500 text-white'
                        : 'bg-red-600 text-white'
                      : 'bg-emerald-600 text-white'
                      }`}
                  >
                    {count > 0 ? (isAllWarnings ? 'WARN' : 'FAIL') : 'PASS'}
                  </span>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {cat.name}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${count > 0
                          ? isAllWarnings
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                      >
                        {count}{' '}
                        {isAllWarnings
                          ? count === 1
                            ? 'Warning'
                            : 'Warnings'
                          : count === 1
                            ? 'Error'
                            : 'Errors'}
                      </span>
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* ERROR/WARNING Name Badges at the END of Accordion Header */}
                  {categoryErrorItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {categoryErrorItems.map((errItem) => {
                        const isSelected = errItem.errorId === currentSelectedErrorId;
                        const isDownloading = downloadingErrorId === errItem.errorId;
                        const isWarning = errItem.blocking === false;

                        return (
                          <span
                            key={errItem.errorId}
                            onClick={(e) =>
                              handleSelectErrorTab(e, cat.id, errItem.errorId)
                            }
                            title={`Click to view ${errItem.errorCode} ${isWarning ? 'warning' : 'error'
                              } list`}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-[11px] font-mono font-semibold border transition-all cursor-pointer group ${isWarning
                              ? isSelected
                                ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 shadow-xs font-bold ring-2 ring-amber-400/40'
                                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                              : isSelected
                                ? 'border-red-500 bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200 shadow-xs ring-2 ring-red-400/40 font-bold'
                                : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                          >
                            <span>{errItem.errorCode}</span>
                            <span
                              className={`rounded-md px-1 py-0.2 text-[10px] font-bold text-white ${isWarning ? 'bg-amber-600' : 'bg-red-600'
                                }`}
                            >
                              {errItem.count}
                            </span>
                            {isWarning && (
                              <span className="rounded bg-amber-200 px-1 py-0.2 text-[9px] font-extrabold uppercase text-amber-900 dark:bg-amber-900 dark:text-amber-200">
                                Warning
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) =>
                                handleDownloadAccordionErrorData(e, cat.id, errItem.errorId, errItem.errorCode)
                              }
                              title={`Download ${errItem.errorCode} CSV data`}
                              disabled={isDownloading}
                              className="ml-0.5 rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                            >
                              {isDownloading ? (
                                <Loader2
                                  className={`h-3 w-3 animate-spin ${isWarning ? 'text-amber-600' : 'text-red-600'
                                    }`}
                                />
                              ) : (
                                <Download
                                  className={`h-3 w-3 opacity-70 hover:opacity-100 transition-opacity ${isWarning
                                    ? 'text-amber-800 dark:text-amber-300'
                                    : 'text-red-800 dark:text-red-300'
                                    }`}
                                />
                              )}
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" />
                  )}
                </div>
              </button>

              {/* Accordion Expanded Content Body */}
              {isExpanded && (
                <div className="border-t border-slate-100 p-6 dark:border-slate-800 space-y-4 animate-in fade-in duration-200">
                  {categoryErrorItems.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 py-1">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>All rows passed validation for {cat.name}. Zero errors.</span>
                    </div>
                  ) : (
                    /* Error Staging Rows Table inside Expanded Accordion */
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            {isCurrentSelectedWarning ? 'Warning Records' : 'Failing Rows'} ({errorOrders.length})
                          </h4>
                          {activeErrItem && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-mono font-bold ${isCurrentSelectedWarning
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/50'
                                : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 border border-red-300/50'
                                }`}
                            >
                              {activeErrItem.errorCode}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {cat.id === 'pincode' && (
                            <a
                              href="/admin/orders/master-config/pincode-registry"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-xs hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 transition-colors"
                              title="Open Pincode Registry to add new city-pincode mapping master"
                            >
                              <MapPin className="h-3.5 w-3.5" />
                              <span>Pincode Registry Master</span>
                            </a>
                          )}

                          {cat.id === 'courier' && errorOrders.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const allPins = Array.from(
                                  new Set(
                                    errorOrders
                                      .map(getRowPincode)
                                      .filter((pin) => /^\d{6}$/.test(pin))
                                  )
                                );
                                if (allPins.length === 0) {
                                  alert('No valid 6-digit destination pincodes found in this list.');
                                  return;
                                }
                                setActiveShipMode('');
                                setPincodesToAdd(allPins);
                                setAddPincodeModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-2.5 py-1 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                              title="Configure all unique pincodes in this list"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span className="whitespace-nowrap">
                                Add All Pincodes ({Array.from(new Set(errorOrders.map(getRowPincode).filter((pin) => /^\d{6}$/.test(pin)))).length})
                              </span>
                            </button>
                          )}

                          {cat.id === 'product' && isProductBlockedSelected && errorOrders.length > 0 && (
                            <button
                              type="button"
                              onClick={handleOpenUnblockAll}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                              title="Unblock all unique blocked products in this list"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              <span className="whitespace-nowrap">
                                Unblock All Products ({allUniqueBlockedProducts.length})
                              </span>
                            </button>
                          )}

                          {activeErrItem && (
                            <button
                              type="button"
                              onClick={(e) =>
                                handleDownloadAccordionErrorData(
                                  e,
                                  cat.id,
                                  activeErrItem.errorId,
                                  activeErrItem.errorCode
                                )
                              }
                              disabled={downloadingErrorId === activeErrItem.errorId}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 transition-colors cursor-pointer"
                              title={`Download ${activeErrItem.errorCode} CSV`}
                            >
                              {downloadingErrorId === activeErrItem.errorId ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                              ) : (
                                <Download className="h-3.5 w-3.5 text-slate-500" />
                              )}
                              <span>Download {activeErrItem.errorCode} CSV</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Product Blocked: Bulk Action Bar when orders are selected */}
                      {cat.id === 'product' && isProductBlockedSelected && selectedBlockedStagingIds.length > 0 && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 px-4 py-2.5 shadow-xs animate-in fade-in slide-in-from-top-1 duration-200">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-emerald-600 text-white text-xs font-bold">
                              {selectedBlockedStagingIds.length}
                            </span>
                            <span className="text-xs font-semibold text-emerald-950 dark:text-emerald-200">
                              {selectedBlockedStagingIds.length} order{selectedBlockedStagingIds.length > 1 ? 's' : ''} selected
                            </span>
                            <span className="text-slate-400 text-xs">•</span>
                            <span className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                              {selectedUniqueBlockedProducts.length} unique product{selectedUniqueBlockedProducts.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedBlockedStagingIds([])}
                              className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                              Clear Selection
                            </button>
                            <button
                              type="button"
                              onClick={handleOpenBulkUnblock}
                              disabled={selectedUniqueBlockedProducts.length === 0}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 px-3 py-1 text-xs font-bold text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              <span className="whitespace-nowrap">
                                Unblock {selectedUniqueBlockedProducts.length} Product{selectedUniqueBlockedProducts.length === 1 ? '' : 's'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Courier Validation: Bulk Action Bar when orders are selected */}
                      {cat.id === 'courier' && selectedCourierStagingIds.length > 0 && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 px-4 py-2.5 shadow-xs animate-in fade-in slide-in-from-top-1 duration-200">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-blue-600 text-white text-xs font-bold">
                              {selectedCourierStagingIds.length}
                            </span>
                            <span className="text-xs font-semibold text-blue-950 dark:text-blue-200">
                              {selectedCourierStagingIds.length} order{selectedCourierStagingIds.length > 1 ? 's' : ''} selected
                            </span>
                            <span className="text-slate-400 text-xs">•</span>
                            <span className="text-xs text-blue-700 dark:text-blue-300 font-medium">
                              {selectedUniquePincodes.length} unique pincode{selectedUniquePincodes.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedCourierStagingIds([])}
                              className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                              Clear Selection
                            </button>
                            <button
                              type="button"
                              onClick={handleOpenBulkAddPincodes}
                              disabled={selectedUniquePincodes.length === 0}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-3 py-1 text-xs font-bold text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span className="whitespace-nowrap">
                                Configure {selectedUniquePincodes.length} Pincode{selectedUniquePincodes.length === 1 ? '' : 's'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                              {cat.id === 'product' ? (
                                isProductBlockedSelected ? (
                                  <>
                                    <th className="px-3 py-2.5 w-10 text-center">
                                      <input
                                        type="checkbox"
                                        checked={allBlockedSelected}
                                        ref={(el) => {
                                          if (el) el.indeterminate = someBlockedSelected;
                                        }}
                                        onChange={handleToggleSelectAllBlocked}
                                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                        title={allBlockedSelected ? 'Deselect all rows' : 'Select all visible rows'}
                                      />
                                    </th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT NAME</th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                    <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                    <th className="px-3 py-2.5 text-right font-semibold uppercase w-44 whitespace-nowrap">ACTION</th>
                                  </>
                                ) : (
                                  <>
                                    <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT NAME</th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                    <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                    <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                    <th className="px-3 py-2.5 text-right font-semibold uppercase w-52 whitespace-nowrap">ACTION</th>
                                  </>
                                )
                              ) : cat.id === 'mobile' ? (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">EDIT</th>
                                </>
                              ) : cat.id === 'customer' ? (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                </>
                              ) : cat.id === 'courier' ? (
                                <>
                                  <th className="px-3 py-2.5 w-10 text-center">
                                    <input
                                      type="checkbox"
                                      checked={allCourierSelected}
                                      ref={(el) => {
                                        if (el) el.indeterminate = someCourierSelected;
                                      }}
                                      onChange={handleToggleSelectAllCourier}
                                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                      title={allCourierSelected ? 'Deselect all rows' : 'Select all visible rows'}
                                    />
                                  </th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PINCODE</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT NAME</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                  <th className="px-3 py-2.5 text-right font-semibold uppercase w-44 whitespace-nowrap">ACTION</th>
                                </>
                              ) : cat.id === 'price' ? (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT NAME</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                </>
                              ) : cat.id === 'pincode' ? (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CITY - PINCODE</th>
                                   <th className="px-3 py-2.5 font-semibold uppercase">COMPLETE ADDRESS</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">EDIT</th>
                                </>
                              ) : cat.id === 'address' ? (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">EDIT</th>
                                </>
                              ) : cat.id === 'duplicate' ? (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                </>
                              ) : (
                                <>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">QUANTITY</th>
                                  <th className="px-3 py-2.5 font-semibold uppercase">REASON</th>
                                  <th className="px-3 py-2.5 text-center font-semibold uppercase">EDIT</th>
                                </>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                            {loadingOrders ? (
                              <tr>
                                <td colSpan={cat.id === 'courier' ? 8 : (cat.id === 'product' && isProductBlockedSelected) ? 7 : cat.id === 'pincode' ? 8 : 6} className="py-8 text-center text-slate-500">
                                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" />
                                  <span className="mt-2 block text-xs">Loading order records...</span>
                                </td>
                              </tr>
                            ) : errorOrders.length === 0 ? (
                              <tr>
                                <td colSpan={cat.id === 'courier' ? 8 : (cat.id === 'product' && isProductBlockedSelected) ? 7 : cat.id === 'pincode' ? 8 : 6} className="py-8 text-center text-slate-500">
                                  No records found for selected error code.
                                </td>
                              </tr>
                            ) : (
                              errorOrders.map((row) => {
                                const isRowWarning = row.blocking === false || isCurrentSelectedWarning;

                                return (
                                  <tr key={row.stagingId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                    {cat.id === 'product' ? (
                                      isProductBlockedSelected || row.errorCode === 'PRODUCT_BLOCKED' || row.errorId === 23 ? (
                                        <>
                                          <td className="px-3 py-2.5 w-10 text-center">
                                            <input
                                              type="checkbox"
                                              checked={selectedBlockedStagingIds.includes(row.stagingId)}
                                              onChange={() => handleToggleSelectBlockedRow(row.stagingId)}
                                              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                            />
                                          </td>
                                          <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                            {row.clientOrderNo || '-'}
                                          </td>
                                          <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white max-w-[250px] truncate">
                                            {row.productName || row.clientProductName || (row as any).productTitle || '-'}
                                          </td>
                                          <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                            {row.clientProductCode || row.productCode || '-'}
                                          </td>
                                          <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                            {row.quantity ?? row.orderQuantity ?? 0}
                                          </td>
                                          <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                            {isRowWarning ? (
                                              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                                <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                                <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                              </span>
                                            ) : (
                                              <span className="text-red-600 dark:text-red-400 font-medium">
                                                {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Product Blocked')}
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2.5 text-right w-44 whitespace-nowrap">
                                            <button
                                              type="button"
                                              onClick={() => handleOpenUnblockSingle(row)}
                                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition-colors whitespace-nowrap cursor-pointer shadow-2xs"
                                              title={`Unblock product ${row.clientProductCode || row.productCode || ''}`}
                                            >
                                              <Unlock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                              <span className="whitespace-nowrap">Unblock Product</span>
                                            </button>
                                          </td>
                                        </>
                                      ) : (
                                        <>
                                          <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                            {row.clientOrderNo || '-'}
                                          </td>
                                          <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white max-w-[250px] truncate">
                                            {row.productName || row.clientProductName || (row as any).productTitle || '-'}
                                          </td>
                                          <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                            {row.clientProductCode || row.productCode || '-'}
                                          </td>
                                          <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                            {row.quantity ?? row.orderQuantity ?? 0}
                                          </td>
                                          <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                            {isRowWarning ? (
                                              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                                <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                                <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                              </span>
                                            ) : (
                                              <span className="text-red-600 dark:text-red-400 font-medium">
                                                {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Product Validation Failure')}
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2.5 text-right w-52 whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => handleOpenShareProduct(row)}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 px-2.5 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 transition-colors whitespace-nowrap cursor-pointer shadow-2xs"
                                                title={`Share product ${row.clientProductCode || row.productCode || ''} with client`}
                                              >
                                                <Share2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                                                <span className="whitespace-nowrap">Share Product</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setEditingOrder(row)}
                                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                                                title="Edit order record"
                                              >
                                                <Edit3 className="h-3 w-3" />
                                                <span>Edit</span>
                                              </button>
                                            </div>
                                          </td>
                                        </>
                                      )
                                    ) : cat.id === 'mobile' ? (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                          {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-center">
                                          <button
                                            onClick={() => setEditingOrder(row)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 transition-colors"
                                          >
                                            <Edit3 className="h-3 w-3" />
                                            Edit
                                          </button>
                                        </td>
                                      </>
                                    ) : cat.id === 'customer' ? (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                          {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                      </>
                                    ) : cat.id === 'courier' ? (
                                      <>
                                        <td className="px-3 py-2.5 w-10 text-center" onClick={(e) => e.stopPropagation()}>
                                          <input
                                            type="checkbox"
                                            checked={selectedCourierStagingIds.includes(row.stagingId)}
                                            onChange={(e) => {
                                              const checked = e.target.checked;
                                              setSelectedCourierStagingIds((prev) =>
                                                checked
                                                  ? [...prev, row.stagingId]
                                                  : prev.filter((id) => id !== row.stagingId)
                                              );
                                            }}
                                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                          />
                                        </td>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono">
                                          {getRowPincode(row) ? (
                                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                              <MapPin className="h-3 w-3 text-red-500 shrink-0" />
                                              <span>{getRowPincode(row)}</span>
                                            </span>
                                          ) : (
                                            <span className="text-slate-400 italic">No PIN</span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || row.productCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white max-w-[200px] truncate">
                                          {row.productName || row.clientProductName || (row as any).productTitle || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-right w-44 whitespace-nowrap">
                                          {(() => {
                                            const pin = getRowPincode(row);
                                            const isAdded = pin && addedCourierPincodes.has(pin);
                                            const rowShipMode = (row as any).shipMode || (row as any).courierCode || '';

                                            if (isAdded) {
                                              return (
                                                <div className="inline-flex items-center justify-end gap-2">
                                                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300/60 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                                    <Check className="h-3 w-3 text-emerald-600" />
                                                    Added
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setActiveShipMode(rowShipMode);
                                                      setPincodesToAdd([pin]);
                                                      setAddPincodeModalOpen(true);
                                                    }}
                                                    className="text-[11px] font-medium text-blue-600 hover:text-blue-800 dark:text-blue-400 underline underline-offset-2 whitespace-nowrap cursor-pointer"
                                                    title="Add another courier service for this pincode"
                                                  >
                                                    + Another
                                                  </button>
                                                </div>
                                              );
                                            }

                                            return (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setActiveShipMode(rowShipMode);
                                                  setPincodesToAdd(pin ? [pin] : []);
                                                  setAddPincodeModalOpen(true);
                                                }}
                                                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 px-2.5 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 transition-colors whitespace-nowrap cursor-pointer"
                                                title={pin ? `Add serviceable courier pincode for ${pin}` : 'Add serviceable pincode'}
                                              >
                                                <Plus className="h-3 w-3" />
                                                <span className="whitespace-nowrap">Add Pincode</span>
                                              </button>
                                            );
                                          })()}
                                        </td>
                                      </>
                                    ) : cat.id === 'price' ? (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white max-w-[250px] truncate">
                                          {row.productName || row.clientProductName || (row as any).productTitle || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                      </>
                                    ) : cat.id === 'pincode' ? (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                          {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-slate-900 dark:text-white">{row.city || 'No City'}</span>
                                            <span className="font-mono text-xs text-blue-600 dark:text-blue-400">{row.pincode || 'No Pincode'}</span>
                                          </div>
                                        </td>
                                         <td className="px-3 py-2.5 text-xs text-slate-700 dark:text-slate-300 max-w-[280px]">
                                           {(() => {
                                             const fullAddress = [
                                               row.addressLine1,
                                               row.addressLine2,
                                               row.addressLine3,
                                               row.addressLine4,
                                               row.landmark,
                                               row.city,
                                               row.pincode,
                                             ]
                                               .filter((p) => p && String(p).trim() !== '')
                                               .join(', ');

                                             return fullAddress ? (
                                               <span
                                                 className="line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 font-normal"
                                                 title={fullAddress}
                                               >
                                                 {fullAddress}
                                               </span>
                                             ) : (
                                               <span className="text-slate-400 italic text-[11px]">-</span>
                                             );
                                           })()}
                                         </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-center">
                                          <button
                                            onClick={() => setEditingOrder(row)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 transition-colors"
                                          >
                                            <Edit3 className="h-3 w-3" />
                                            Edit
                                          </button>
                                        </td>
                                      </>
                                    ) : cat.id === 'address' ? (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                          {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-center">
                                          <button
                                            onClick={() => setEditingOrder(row)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 transition-colors"
                                          >
                                            <Edit3 className="h-3 w-3" />
                                            Edit
                                          </button>
                                        </td>
                                      </>
                                    ) : cat.id === 'duplicate' ? (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                          {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                      </>
                                    ) : (
                                      <>
                                        <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                                          {row.clientOrderNo || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                          {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                          {row.clientProductCode || '-'}
                                        </td>
                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {row.quantity ?? row.orderQuantity ?? 0}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium max-w-[200px] truncate">
                                          {isRowWarning ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50">
                                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                                              <span className="truncate">{formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Warning')}</span>
                                            </span>
                                          ) : (
                                            <span className="text-red-600 dark:text-red-400 font-medium">
                                              {formatSafeText(row.remarks || row.errorMessage || (row as any).reason, 'Validation failure')}
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-center">
                                          <button
                                            onClick={() => setEditingOrder(row)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 transition-colors"
                                          >
                                            <Edit3 className="h-3 w-3" />
                                            Edit
                                          </button>
                                        </td>
                                      </>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Split Orders Accordion */}
        <div
          className={`rounded-2xl border transition-all overflow-hidden ${isSplitExpanded
            ? 'border-purple-500 bg-white shadow-md dark:border-purple-600 dark:bg-slate-900'
            : 'border-slate-200 bg-white shadow-xs hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
            }`}
        >
          {/* Accordion Header Bar */}
          <div
            onClick={() => setIsSplitExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between p-3 text-left transition-colors bg-purple-50/40 hover:bg-purple-50/70 dark:bg-purple-950/20 dark:hover:bg-purple-950/30 cursor-pointer select-none"
          >
            <div className="flex items-center gap-3">
              <span className="rounded-lg px-2.5 py-1 text-[11px] font-mono font-bold bg-purple-600 text-white">
                SPLIT
              </span>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Split Orders
                  <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                    {loadingSplitOrders ? '...' : `${splitOrders.length} Split Orders`}
                  </span>
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadSplitOrdersData}
                disabled={downloadingSplit}
                title="Download Split Orders Excel/CSV"
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1 text-xs font-bold text-white shadow-xs hover:bg-purple-700 transition-all disabled:opacity-50"
              >
                {downloadingSplit ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Download Excel</span>
              </button>

              {isSplitExpanded ? (
                <ChevronUp className="h-5 w-5 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" />
              )}
            </div>
          </div>

          {/* Accordion Expanded Content Body */}
          {isSplitExpanded && (
            <div className="border-t border-slate-100 p-6 dark:border-slate-800 space-y-4 animate-in fade-in duration-200">
              {loadingSplitOrders ? (
                <div className="py-8 text-center text-slate-500">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-purple-600" />
                  <span className="mt-2 block text-xs">Loading split order records...</span>
                </div>
              ) : splitOrders.length === 0 ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 py-1">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>No split orders found for this batch.</span>
                </div>
              ) : (
                /* Split Orders Table */
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Split Order Records ({splitOrders.length})
                    </h4>
                    <button
                      type="button"
                      onClick={handleDownloadSplitOrdersData}
                      disabled={downloadingSplit}
                      title="Download Split Orders Excel/CSV"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300 transition-all disabled:opacity-50"
                    >
                      {downloadingSplit ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      <span>Download Excel</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                          <th className="px-3 py-2.5 font-semibold uppercase">CLIENT ORDER NO</th>
                          <th className="px-3 py-2.5 font-semibold uppercase">CUSTOMER NAME</th>
                          <th className="px-3 py-2.5 font-semibold uppercase">PRODUCT CODE</th>
                          <th className="px-3 py-2.5 text-center font-semibold uppercase">TOTAL QTY</th>
                          <th className="px-3 py-2.5 text-center font-semibold uppercase">SPLIT QTY</th>
                          <th className="px-3 py-2.5 font-semibold uppercase">STATUS / REMARKS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                        {splitOrders.map((row) => (
                          <tr key={row.stagingId || row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="px-3 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                              {row.clientOrderNo || '-'}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                              {row.customerName || [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') || '-'}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                              {row.clientProductCode || row.productCode || '-'}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                              {row.quantity ?? row.orderQuantity ?? 0}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-purple-600 dark:text-purple-400">
                              <span className="inline-flex items-center rounded-md bg-purple-50 px-2 py-0.5 text-xs font-bold text-purple-700 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                {row.splitQty ?? 2} per pkg
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 font-medium max-w-[200px] truncate">
                              {row.remarks || (row.isSplit ? `Split Order (${row.splitQty ?? 2} qty split)` : 'Split Order')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Action Controls - Temporarily disabled below; available in top header
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onSaveExit}
          className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition-all"
        >
          Save (&) Exit
        </button>
        <button
          type="button"
          onClick={() => setShowAbortModal(true)}
          className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition-all"
        >
          Abort
        </button>
        <button
          type="button"
          onClick={onNext}
          className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition-all"
        >
          Next
        </button>
      </div>
      */}

      {/* Inline Edit Modal */}
      <EditStagingModal
        isOpen={!!editingOrder}
        onClose={() => setEditingOrder(null)}
        stagingOrder={editingOrder}
        onSuccess={handleEditSuccess}
        categoryId={expandedCategoryId || undefined}
      />

      {/* Add Serviceable Pincode Modal */}
      <AddServiceablePincodeModal
        isOpen={addPincodeModalOpen}
        onClose={() => setAddPincodeModalOpen(false)}
        onSuccess={handleAddPincodeSuccess}
        pincodes={pincodesToAdd}
        initialShipMode={activeShipMode}
        couriers={couriers}
        services={services}
        loadingServices={loadingCouriersAndServices}
      />

      {/* Client Product Share Modal */}
      <ClientProductShareModal
        open={shareProductModalOpen}
        onClose={() => {
          setShareProductModalOpen(false);
          setShareProductInitialData(null);
        }}
        onSuccess={handleShareProductSuccess}
        initialData={shareProductInitialData}
        currentClientId={
          shareProductInitialData?.clientId ||
          clientId ||
          (typeof window !== 'undefined' ? Number(sessionStorage.getItem('activeBatchClientId')) : null) ||
          null
        }
        clientsList={clientsList}
      />

      {/* Unblock Product Modal */}
      <UnblockProductModal
        isOpen={unblockModalOpen}
        onClose={() => {
          setUnblockModalOpen(false);
          setProductsToUnblock([]);
        }}
        onSuccess={handleUnblockSuccess}
        products={productsToUnblock}
        batchId={batchId}
      />

      {/* Centered Abort Confirmation Modal */}
      <DeleteBatchModal
        isOpen={showAbortModal}
        onClose={() => setShowAbortModal(false)}
        onSuccess={onAbort}
        batchId={batchId}
        title={`Abort Batch #${summary?.batchNo || `202600${batchId}`}?`}
        actionLabel="Abort Batch"
      />
    </div>
  );
};

export const Step3ValidationWizard: React.FC<Step3ValidationWizardProps> = ({
  batchId,
  clientId,
  businessUnitId,
  onNext,
  onAbort,
  onSaveExit,
}) => {
  const [summary, setSummary] = useState<BatchSummaryData | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [revalidating, setRevalidating] = useState<boolean>(false);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setIsPolling(false);
  }, []);

  const fetchSummary = useCallback(async () => {
    try {
      setSummaryError(null);
      const data = await batchOrderService.getBatchSummary(batchId);
      setSummary(data);

      if (typeof window !== 'undefined' && data) {
        window.dispatchEvent(new CustomEvent('batch-summary-updated', { detail: { batchId, data } }));
      }

      const isProcessing = data?.status === 'PROCESSING' || data?.batchStatus === 1;
      if (!isProcessing) {
        stopPolling();
      } else {
        setIsPolling(true);
      }
      return data;
    } catch (err: any) {
      console.warn('Failed to fetch batch summary:', err);
      stopPolling();
      const status = err.response?.status;
      const msg = err.response?.data?.message || err.message;
      if (status === 401) {
        setSummaryError('Authentication session expired (401 Unauthorized). Please refresh or log in again.');
      } else if (status === 400) {
        setSummaryError(`Batch #${batchId} summary request failed (400 Bad Request). ${msg || 'Invalid or deleted batch.'}`);
      } else {
        setSummaryError(msg || 'Failed to load batch validation summary.');
      }
      return null;
    }
  }, [batchId, stopPolling]);

  const startPolling = useCallback(() => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    setIsPolling(true);

    pollTimerRef.current = setInterval(async () => {
      const currentData = await fetchSummary();
      const isProcessing = currentData?.status === 'PROCESSING' || currentData?.batchStatus === 1;
      if (!isProcessing || currentData?.status === 'COMPLETED') {
        stopPolling();
      }
    }, 5000); // Poll every 5 seconds until COMPLETED or non-PROCESSING status
  }, [fetchSummary, stopPolling]);

  useEffect(() => {
    fetchSummary().then((data) => {
      const isProcessing = data?.status === 'PROCESSING' || data?.batchStatus === 1;
      if (isProcessing) {
        startPolling();
      } else {
        stopPolling();
      }
    });

    return () => {
      stopPolling();
    };
  }, [fetchSummary, startPolling, stopPolling]);

  const handleRevalidateBatch = async () => {
    setRevalidating(true);
    try {
      await batchOrderService.validateBatch(batchId);
      const updatedData = await fetchSummary();

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('batch-revalidated', { detail: { batchId } }));
      }

      const isProcessing = updatedData?.status === 'PROCESSING' || updatedData?.batchStatus === 1;
      if (isProcessing) {
        startPolling();
      } else {
        stopPolling();
      }
    } catch (err) {
      console.error('Revalidate failed:', err);
      stopPolling();
    } finally {
      setRevalidating(false);
    }
  };

  if (summaryError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900/50 dark:bg-red-950/40 text-center space-y-4">
        <div className="flex justify-center text-red-600 dark:text-red-400">
          <AlertCircle className="h-10 w-10" />
        </div>
        <h3 className="text-base font-bold text-red-900 dark:text-red-200">
          Validation Summary Unavailable (Batch #{batchId})
        </h3>
        <p className="text-xs text-red-700 dark:text-red-300 max-w-md mx-auto">
          {summaryError}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={() => fetchSummary()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Retry Request
          </button>
          <button
            onClick={onAbort}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-colors"
          >
            Back to Step 1
          </button>
        </div>
      </div>
    );
  }

  return (
    <Step3ValidationHeader
      batchId={batchId}
      summary={summary}
      isPolling={isPolling}
      revalidating={revalidating}
      onRevalidate={handleRevalidateBatch}
    />
  );
};
