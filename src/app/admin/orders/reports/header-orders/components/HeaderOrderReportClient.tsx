'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import {
  Package,
  AlertTriangle,
  TrendingDown,
  Truck,
  Warehouse,
  AlertCircle,
  ShieldAlert,
  RefreshCw,
  Download,
  Calendar,
  Filter,
  Search,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Building2,
  CheckCircle,
  Clock,
  MapPin,
  Phone,
  Mail,
  User,
  Layers,
  ArrowUpDown,
  Tag,
  Copy,
  Check,
  Boxes,
  DollarSign,
} from 'lucide-react';
import {
  headerOrderReportService,
  HeaderOrderDetailItem,
  ClientDropdownItem,
} from '@/services/headerOrderReport.service';
import type {
  HierarchicalStockBreakdownDto,
  HierarchicalStockItem,
} from '@/app/admin/products/list/components/ProductTable';
import StockBreakdownModal from '@/app/admin/products/components/StockBreakdownModal';
import { SearchableDropdown, DropdownOption } from './SearchableDropdown';
import { toast } from 'sonner';

const getRowStockTarget = (item: HeaderOrderDetailItem) => {
  const pid = Number(item.product_id ?? item.productId ?? 0);
  const sku = String(item.product_code || item.client_product_code || '').trim();
  const key = pid > 0 ? `pid:${pid}` : sku ? `sku:${sku.toUpperCase()}` : '';
  return {
    key,
    productId: pid > 0 ? pid : null,
    sku: sku || null,
  };
};

// Metric metadata configuration matching the 10 badges and allowable metricType values
export const METRIC_CONFIGS: Record<
  string,
  {
    title: string;
    legacyTitle: string;
    shortLabel: string;
    icon: any;
    color: string;
    bg: string;
    borderColor: string;
    description: string;
    requiresDate?: boolean;
    requiresClient?: boolean;
  }
> = {
  totalPendingStockAssign: {
    title: 'Pending Stock Allocation',
    legacyTitle: 'PENDING STOCK ASSIGN',
    shortLabel: 'Pend Stk Alloc',
    icon: Package,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    borderColor: 'border-amber-200 dark:border-amber-800',
    description: 'All executions currently pending stock allocation (status ID 2)',
  },
  criticalStockAssign: {
    title: 'Critical Stock (>3 Days)',
    legacyTitle: 'CRITICAL STOCK ASSIGN',
    shortLabel: 'Crit Stk (>3d)',
    icon: AlertTriangle,
    color: 'text-red-600 dark:text-red-400',
    bg: 'bg-red-50 dark:bg-red-950/40',
    borderColor: 'border-red-200 dark:border-red-800',
    description: 'Executions pending stock allocation for > 3 days',
  },
  escalatedStockAssign: {
    title: 'Escalated Stock (>6 Days)',
    legacyTitle: 'ESCALATED STOCK ASSIGN',
    shortLabel: 'Esc Stk (>6d)',
    icon: TrendingDown,
    color: 'text-rose-600 dark:text-rose-400',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    borderColor: 'border-rose-200 dark:border-rose-800',
    description: 'Executions pending stock allocation for > 6 days',
  },
  pendingCourierAssign: {
    title: 'Pending Courier Allocation',
    legacyTitle: 'PENDING COURIER ASSIGN',
    shortLabel: 'Pend Courier',
    icon: Truck,
    color: 'text-sky-600 dark:text-sky-400',
    bg: 'bg-sky-50 dark:bg-sky-950/40',
    borderColor: 'border-sky-200 dark:border-sky-800',
    description: 'Stock-assigned executions pending courier allocation (status ID 3)',
  },
  pendingOutscan: {
    title: 'Pending Warehouse Outscan',
    legacyTitle: 'PENDING OUT SCAN',
    shortLabel: 'Pend Outscan',
    icon: Warehouse,
    color: 'text-violet-600 dark:text-violet-400',
    bg: 'bg-violet-50 dark:bg-violet-950/40',
    borderColor: 'border-violet-200 dark:border-violet-800',
    description: 'Invoiced / AWB-assigned executions pending physical outscan (status ID 6)',
  },
  pendingOutscanStockAvailable: {
    title: 'Pending Outscan (Prior Stock)',
    legacyTitle: 'PENDING OUT SCAN STOCK AVAILABLE',
    shortLabel: 'Prior Outscan',
    icon: Package,
    color: 'text-indigo-600 dark:text-indigo-400',
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    borderColor: 'border-indigo-200 dark:border-indigo-800',
    description: 'Invoiced executions pending outscan created before today with stock available',
  },
  pendingDelivery: {
    title: 'In-Transit Pending Delivery',
    legacyTitle: 'PENDING DELIVERY',
    shortLabel: 'In-Transit',
    icon: Truck,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    borderColor: 'border-emerald-200 dark:border-emerald-800',
    description: 'Active in-transit executions pending final delivery (status IDs 8, 9, 10, etc.)',
  },
  awbGenerationFailures: {
    title: 'AWB Generation Failures',
    legacyTitle: 'AWB GENERATION FAILURES',
    shortLabel: 'AWB Failures',
    icon: AlertCircle,
    color: 'text-pink-600 dark:text-pink-400',
    bg: 'bg-pink-50 dark:bg-pink-950/40',
    borderColor: 'border-pink-200 dark:border-pink-800',
    description: 'Executions assigned to courier where AWB generation failed (timeline action 31)',
  },
  activeHolds: {
    title: 'Active Operational Holds',
    legacyTitle: 'ACTIVE OPERATIONAL HOLDS',
    shortLabel: 'Active Holds',
    icon: ShieldAlert,
    color: 'text-orange-600 dark:text-orange-400',
    bg: 'bg-orange-50 dark:bg-orange-950/40',
    borderColor: 'border-orange-200 dark:border-orange-800',
    description: 'Executions with active operational hold (is_hold = true)',
  },
  failedTallySyncs: {
    title: 'Failed Tally ERP Syncs',
    legacyTitle: 'FAILED TALLY ERP SYNCS',
    shortLabel: 'Tally Sync Fail',
    icon: RefreshCw,
    color: 'text-teal-600 dark:text-teal-400',
    bg: 'bg-teal-50 dark:bg-teal-950/40',
    borderColor: 'border-teal-200 dark:border-teal-800',
    description: 'Executions with failed accounting sync to Tally',
  },
  clientWise: {
    title: 'Client-Wise Orders',
    legacyTitle: 'CLIENT WISE ORDERS',
    shortLabel: 'Client Wise',
    icon: Building2,
    color: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-950/40',
    borderColor: 'border-blue-200 dark:border-blue-800',
    description: 'Orders for a specific client on a given date (requires date & clientName)',
    requiresDate: true,
    requiresClient: true,
  },
  apiOrder: {
    title: 'Bulk API Orders',
    legacyTitle: 'API ORDERS',
    shortLabel: 'API Orders',
    icon: Layers,
    color: 'text-cyan-600 dark:text-cyan-400',
    bg: 'bg-cyan-50 dark:bg-cyan-950/40',
    borderColor: 'border-cyan-200 dark:border-cyan-800',
    description: 'Bulk orders ingested via API source on a given date',
    requiresDate: true,
  },
  adHocOrder: {
    title: 'Ad-Hoc Orders',
    legacyTitle: 'AD-HOC ORDERS',
    shortLabel: 'Ad-Hoc',
    icon: User,
    color: 'text-purple-600 dark:text-purple-400',
    bg: 'bg-purple-50 dark:bg-purple-950/40',
    borderColor: 'border-purple-200 dark:border-purple-800',
    description: 'Ad-hoc orders created manually on a given date',
    requiresDate: true,
  },
  preorder: {
    title: 'Pre-Orders',
    legacyTitle: 'PRE-ORDERS',
    shortLabel: 'Pre-Orders',
    icon: Clock,
    color: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    borderColor: 'border-amber-300 dark:border-amber-700',
    description: 'Pre-order executions scheduled for a specific date',
    requiresDate: true,
  },
  statusCounts: {
    title: 'Status-Wise Orders',
    legacyTitle: 'STATUS-WISE ORDERS',
    shortLabel: 'Status Counts',
    icon: CheckCircle,
    color: 'text-slate-600 dark:text-slate-400',
    bg: 'bg-slate-50 dark:bg-slate-900/40',
    borderColor: 'border-slate-300 dark:border-slate-700',
    description: 'Executions matching a specific status name string',
  },
};

const STATUS_OPTIONS = [
  'ALL',
  'RECEIVED',
  'ACCEPTED',
  'STOCK_ASSIGNED',
  'COURIER_ASSIGNED',
  'AWB_ASSIGNED',
  'INVOICE_PRINTED',
  'OUTSCAN_DONE',
  'PICKUP_CONFIRMED',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'EXPECTING_RETURN',
  'RETURNED',
  'LOST',
  'CANCELLED',
  'REVERSE_PICKUP_CREATED',
  'REVERSE_PICKUP_PICKED',
  'REVERSE_PICKUP_IN_TRANSIT',
  'REVERSE_PICKUP_DELIVERED',
  'REVERSE_PICKUP_RECEIVED',
  'REVERSE_PICKUP_FAILED',
];

const formatDisplayDate = (d?: string | null): string => {
  if (!d) return '-';
  const parts = d.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return d;
};

export function HeaderOrderReportClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL state initialization (defaults to all dates when no query params provided)
  const initialMetricType = searchParams.get('metricType') || 'totalPendingStockAssign';
  const legacyDate = searchParams.get('date');
  const initialFromDate = searchParams.get('fromDate') || legacyDate || '';
  const initialToDate = searchParams.get('toDate') || legacyDate || '';
  const initialClientName = searchParams.get('clientName') || 'ALL';
  const initialStatusName = searchParams.get('statusName') || 'ALL';

  // Filters State
  const [selectedMetric, setSelectedMetric] = useState<string>(initialMetricType);
  const [fromDate, setFromDate] = useState<string>(initialFromDate);
  const [toDate, setToDate] = useState<string>(initialToDate);
  const [dateFieldScope, setDateFieldScope] = useState<'any' | 'processed' | 'order'>('any');
  const [selectedClientName, setSelectedClientName] = useState<string>(initialClientName);
  const [selectedStatusName, setSelectedStatusName] = useState<string>(initialStatusName);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dropdown clients
  const [clients, setClients] = useState<ClientDropdownItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);

  // Data states
  const [items, setItems] = useState<HeaderOrderDetailItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);

  // Pagination
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Detail Modal & Stock Breakdown
  const [selectedItem, setSelectedItem] = useState<HeaderOrderDetailItem | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [stockBreakdownMap, setStockBreakdownMap] = useState<
    Record<string, HierarchicalStockBreakdownDto | null>
  >({});
  const [stockLoadingMap, setStockLoadingMap] = useState<Record<string, boolean>>({});
  const [selectedStockTarget, setSelectedStockTarget] = useState<{
    item: HeaderOrderDetailItem;
    key: string;
  } | null>(null);
  const stockResolvedCacheRef = useRef<Record<string, HierarchicalStockBreakdownDto | null>>({});
  const [stockRefreshSeq, setStockRefreshSeq] = useState<number>(0);

  // Copy to Clipboard State & Handlers
  const [copied, setCopied] = useState<boolean>(false);
  const [showCopyMenu, setShowCopyMenu] = useState<boolean>(false);
  const copyMenuRef = useRef<HTMLDivElement>(null);

  // Close copy menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(event.target as Node)) {
        setShowCopyMenu(false);
      }
    };
    if (showCopyMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showCopyMenu]);

  const handleAllDatesPreset = () => {
    setFromDate('');
    setToDate('');
  };

  // Convert clients to SearchableDropdown options
  const clientOptions: DropdownOption[] = useMemo(() => {
    return clients.map((c) => ({
      value: c.clientName,
      label: c.clientName,
      subLabel: c.clientCode ? `Code: ${c.clientCode}` : undefined,
    }));
  }, [clients]);

  // Convert status to SearchableDropdown options
  const statusOptions: DropdownOption[] = useMemo(() => {
    return STATUS_OPTIONS.filter((s) => s !== 'ALL').map((st) => ({
      value: st,
      label: st.replace(/_/g, ' '),
    }));
  }, []);

  // Fetch client list from API
  useEffect(() => {
    let active = true;
    async function loadClients() {
      setLoadingClients(true);
      try {
        const clientList = await headerOrderReportService.getClients();
        if (active) {
          setClients(clientList);
        }
      } catch (err) {
        console.error('Failed to load clients:', err);
      } finally {
        if (active) setLoadingClients(false);
      }
    }
    loadClients();
    return () => {
      active = false;
    };
  }, []);

  // Fetch detail report data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await headerOrderReportService.getDetails({
        metricType: selectedMetric,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        date: fromDate && toDate && fromDate === toDate ? fromDate : undefined,
        clientName: selectedClientName !== 'ALL' ? selectedClientName : undefined,
        statusName: selectedStatusName !== 'ALL' ? selectedStatusName : undefined,
      });
      setItems(data);
      setPage(1);
      stockResolvedCacheRef.current = {};
      setStockBreakdownMap({});
      setStockLoadingMap({});
      setStockRefreshSeq((v) => v + 1);
    } catch (err: any) {
      console.error('Failed to fetch header orders:', err);
      toast.error(err?.message || 'Failed to load report data');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [selectedMetric, fromDate, toDate, selectedClientName, selectedStatusName]);

  // Sync URL when filters change
  useEffect(() => {
    const q = new URLSearchParams();
    q.set('metricType', selectedMetric);
    if (fromDate) q.set('fromDate', fromDate);
    if (toDate) q.set('toDate', toDate);
    if (fromDate && toDate && fromDate === toDate) q.set('date', fromDate);
    if (selectedClientName && selectedClientName !== 'ALL') q.set('clientName', selectedClientName);
    if (selectedStatusName && selectedStatusName !== 'ALL') q.set('statusName', selectedStatusName);

    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
    fetchData();
  }, [
    selectedMetric,
    fromDate,
    toDate,
    selectedClientName,
    selectedStatusName,
    pathname,
    router,
    fetchData,
  ]);

  // Handle Excel Export
  const handleExport = async () => {
    setExporting(true);
    try {
      await headerOrderReportService.exportExcel({
        metricType: selectedMetric,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        date: fromDate && toDate && fromDate === toDate ? fromDate : undefined,
        clientName: selectedClientName !== 'ALL' ? selectedClientName : undefined,
        statusName: selectedStatusName !== 'ALL' ? selectedStatusName : undefined,
      });
      toast.success('Excel export downloaded successfully');
    } catch (err: any) {
      console.error('Export failed:', err);
      toast.error(err?.message || 'Failed to export excel');
    } finally {
      setExporting(false);
    }
  };

  // Date Range Filtering Matcher
  const matchesDateRange = useCallback(
    (item: HeaderOrderDetailItem) => {
      if (!fromDate && !toDate) return true;

      const candidateDates: string[] = [];

      if (dateFieldScope === 'any' || dateFieldScope === 'processed') {
        if (item.order_processed_date) candidateDates.push(item.order_processed_date.slice(0, 10));
        if (item.execution_created_at) candidateDates.push(item.execution_created_at.slice(0, 10));
      }

      if (dateFieldScope === 'any' || dateFieldScope === 'order') {
        if (item.order_date) candidateDates.push(item.order_date.slice(0, 10));
      }

      // Fallback: if no date fields on record, keep it
      if (candidateDates.length === 0) {
        if (item.order_date) candidateDates.push(item.order_date.slice(0, 10));
        else return true;
      }

      return candidateDates.some((d) => {
        if (fromDate && toDate) return d >= fromDate && d <= toDate;
        if (fromDate) return d >= fromDate;
        if (toDate) return d <= toDate;
        return true;
      });
    },
    [fromDate, toDate, dateFieldScope]
  );

  // Filter items by search query, client, status, and date range
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // 1. Client Filter Check
      if (
        selectedClientName !== 'ALL' &&
        item.client_name?.toUpperCase() !== selectedClientName.toUpperCase()
      ) {
        return false;
      }

      // 2. Status Filter Check
      if (selectedStatusName !== 'ALL') {
        const sNorm = selectedStatusName.toUpperCase().replace(/\s+/g, '_');
        const packNorm = (item.pack_status || '').toUpperCase().replace(/\s+/g, '_');
        const matchesStatus =
          packNorm === sNorm || String(item.execution_status) === selectedStatusName;
        if (!matchesStatus) return false;
      }

      // 3. Date Range Check
      if (!matchesDateRange(item)) return false;

      // 4. Global Search Check
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.order_ref_no?.toLowerCase().includes(q) ||
        item.client_order_no?.toLowerCase().includes(q) ||
        item.execution_ref_no?.toLowerCase().includes(q) ||
        item.product_code?.toLowerCase().includes(q) ||
        item.product_name?.toLowerCase().includes(q) ||
        item.client_name?.toLowerCase().includes(q) ||
        item.courier_name?.toLowerCase().includes(q) ||
        item.courier_awb_no?.toLowerCase().includes(q) ||
        item.person_to_deliver?.toLowerCase().includes(q) ||
        item.mobile?.toLowerCase().includes(q) ||
        item.city?.toLowerCase().includes(q)
      );
    });
  }, [items, selectedClientName, selectedStatusName, matchesDateRange, searchQuery]);

  // Summary Metrics
  const summary = useMemo(() => {
    let totalQty = 0;
    let totalAmount = 0;
    let preOrders = 0;
    let onHold = 0;

    for (const item of filteredItems) {
      totalQty += item.order_qty || item.pack_qty || 0;
      totalAmount += Number(item.api_pricing || 0);
      if (item.is_preorder === 'Y') preOrders += 1;
      if (item.is_hold === '1' || item.is_hold === true) onHold += 1;
    }

    return {
      count: filteredItems.length,
      totalQty,
      totalAmount,
      preOrders,
      onHold,
    };
  }, [filteredItems]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredItems.length / pageSize) || 1;
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize]);

  // Unique product targets on the current visible page (never fetches full unpaginated dataset)
  const visibleStockTargets = useMemo(() => {
    const targetMap = new Map<
      string,
      { key: string; productId: number | null; sku: string | null }
    >();
    paginatedItems.forEach((item) => {
      const target = getRowStockTarget(item);
      if (target.key && !targetMap.has(target.key)) {
        targetMap.set(target.key, target);
      }
    });
    return Array.from(targetMap.values());
  }, [paginatedItems]);

  const visibleStockTargetsRef = useRef(visibleStockTargets);
  visibleStockTargetsRef.current = visibleStockTargets;

  const visibleStockKeysString = useMemo(() => {
    return visibleStockTargets
      .map((t) => t.key)
      .sort()
      .join(',');
  }, [visibleStockTargets]);

  // Background non-blocking stock loader: capped concurrency (3), debounced, abortable, zero SSE
  useEffect(() => {
    if (!visibleStockKeysString) return;

    const pendingTargets = visibleStockTargetsRef.current.filter(
      (t) => !(t.key in stockResolvedCacheRef.current)
    );
    if (pendingTargets.length === 0) return;

    let isActive = true;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      if (!isActive || controller.signal.aborted) return;

      setStockLoadingMap((prev) => {
        const next = { ...prev };
        pendingTargets.forEach((t) => {
          next[t.key] = true;
        });
        return next;
      });

      const MAX_CONCURRENT_STOCK = 3;
      let nextIdx = 0;

      const runWorker = async () => {
        while (isActive && !controller.signal.aborted) {
          const idx = nextIdx++;
          if (idx >= pendingTargets.length) return;
          const target = pendingTargets[idx];

          try {
            const dto = await headerOrderReportService.getProductStockBreakdown({
              productId: target.productId,
              sku: target.sku,
              signal: controller.signal,
            });
            if (!isActive || controller.signal.aborted) return;

            stockResolvedCacheRef.current[target.key] = dto;
            setStockBreakdownMap((prev) => ({ ...prev, [target.key]: dto }));
          } catch {
            if (!isActive || controller.signal.aborted) return;
            stockResolvedCacheRef.current[target.key] = null;
            setStockBreakdownMap((prev) => ({ ...prev, [target.key]: null }));
          } finally {
            if (isActive && !controller.signal.aborted) {
              setStockLoadingMap((prev) => {
                if (!prev[target.key]) return prev;
                const next = { ...prev };
                delete next[target.key];
                return next;
              });
            }
          }
        }
      };

      const workers = Math.min(MAX_CONCURRENT_STOCK, pendingTargets.length);
      for (let i = 0; i < workers; i++) {
        void runWorker();
      }
    }, 120);

    return () => {
      isActive = false;
      window.clearTimeout(timer);
      controller.abort();
      setStockLoadingMap((prev) => {
        let changed = false;
        const next = { ...prev };
        pendingTargets.forEach((t) => {
          if (next[t.key]) {
            delete next[t.key];
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    };
  }, [visibleStockKeysString, stockRefreshSeq]);

  const handleCopyData = async (mode: 'all-tsv' | 'all-csv' | 'page-tsv' = 'all-tsv') => {
    const dataset = mode === 'page-tsv' ? paginatedItems : filteredItems;
    if (dataset.length === 0) {
      toast.warning('No data available to copy.');
      return;
    }

    const toastId = toast.loading(
      `Preparing ${dataset.length.toLocaleString()} rows for clipboard...`
    );

    try {
      const headers = [
        '#',
        'Source / Client Name',
        'Source Order No',
        'Order Ref No',
        'Pack Status',
        'Courier Name',
        'AWB No',
        'Ship Mode',
        'Item Code',
        'Item Name',
        'Item Brand',
        'Qty',
        'Avl Stock',
        'Pre-Order',
        'Price (INR)',
        'Recipient & Contact',
        'Mobile',
        'Email',
        'Address',
        'Destination City',
        'State',
        'Pincode',
        'Order Date',
        'Processed Date',
        'Hold Status',
        'Hold Remarks',
      ];

      const sanitizeTsv = (val: any) => {
        if (val === undefined || val === null) return '';
        return String(val)
          .replace(/[\t\r\n]+/g, ' ')
          .trim();
      };

      const sanitizeCsv = (val: any) => {
        if (val === undefined || val === null) return '';
        const str = String(val)
          .replace(/[\r\n]+/g, ' ')
          .trim();
        if (str.includes(',') || str.includes('"') || str.includes('\t')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const isCsv = mode === 'all-csv';
      const sanitize = isCsv ? sanitizeCsv : sanitizeTsv;
      const delimiter = isCsv ? ',' : '\t';

      const rows = dataset.map((item, idx) => {
        const seq = mode === 'page-tsv' ? (page - 1) * pageSize + idx + 1 : idx + 1;
        const isHold = item.is_hold === '1' || item.is_hold === true;
        const fullAddress = [
          item.shipment_address_line1,
          item.shipment_address_line2,
          item.shipment_address_line3,
          item.shipment_address_line4,
        ]
          .filter(Boolean)
          .join(', ');

        const processedDateStr = item.order_processed_date
          ? formatDisplayDate(item.order_processed_date.slice(0, 10)) +
            ' ' +
            item.order_processed_date.slice(11, 16)
          : item.execution_created_at
            ? formatDisplayDate(item.execution_created_at.slice(0, 10)) +
              ' ' +
              item.execution_created_at.slice(11, 16)
            : '';

        return [
          seq,
          sanitize(item.client_name),
          sanitize(item.client_order_no),
          sanitize(item.order_ref_no),
          sanitize(isHold ? 'ON HOLD' : item.pack_status || 'PENDING'),
          sanitize(item.courier_name),
          sanitize(item.courier_awb_no),
          sanitize(item.ship_mode),
          sanitize(item.product_code || item.client_product_code),
          sanitize(item.product_name),
          sanitize(item.product_brand),
          item.order_qty || item.pack_qty || 1,
          (() => {
            const stockTarget = getRowStockTarget(item);
            const dto = stockTarget.key ? stockBreakdownMap[stockTarget.key] : undefined;
            return dto ? dto.totalQty : '';
          })(),
          item.is_preorder === 'Y' ? 'YES' : 'NO',
          item.api_pricing != null ? Number(item.api_pricing).toFixed(2) : '',
          sanitize(item.person_to_deliver),
          sanitize(item.mobile),
          sanitize(item.email),
          sanitize(fullAddress),
          sanitize(item.city),
          sanitize(item.state),
          sanitize(item.zip),
          sanitize(formatDisplayDate(item.order_date)),
          sanitize(processedDateStr),
          isHold ? 'HOLD' : 'NO',
          sanitize(item.hold_remarks),
        ];
      });

      const textContent = [
        headers.map((h) => (isCsv ? sanitizeCsv(h) : h)).join(delimiter),
        ...rows.map((r) => r.join(delimiter)),
      ].join('\n');

      let copiedSuccessfully = false;
      if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(textContent);
          copiedSuccessfully = true;
        } catch (clipErr) {
          console.warn('navigator.clipboard.writeText failed, using fallback:', clipErr);
        }
      }

      if (!copiedSuccessfully) {
        const textArea = document.createElement('textarea');
        textArea.value = textContent;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        copiedSuccessfully = document.execCommand('copy');
        textArea.remove();
      }

      if (copiedSuccessfully) {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
        toast.success(
          `Copied ${dataset.length.toLocaleString()} rows to clipboard! Ready to paste directly into Excel, Google Sheets, or any document.`,
          { id: toastId, duration: 4000 }
        );
      } else {
        throw new Error('Clipboard permissions denied or not supported by browser.');
      }
    } catch (err: any) {
      console.error('Copy to clipboard failed:', err);
      toast.error(err?.message || 'Failed to copy to clipboard', { id: toastId });
    }
  };

  const activeConfig = METRIC_CONFIGS[selectedMetric] || {
    title: selectedMetric,
    legacyTitle: selectedMetric.toUpperCase(),
    shortLabel: selectedMetric,
    icon: Package,
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    borderColor: 'border-blue-200',
    description: 'Detailed execution records',
  };

  const ActiveIcon = activeConfig.icon;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-4">
      {/* 1. Header Banner & Metric Pill Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl ${activeConfig.bg} flex items-center justify-center shrink-0`}
            >
              <ActiveIcon size={20} className={activeConfig.color} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-800 dark:text-white leading-tight">
                  {activeConfig.legacyTitle}
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  Header Order Report
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeConfig.description}
              </p>
            </div>
          </div>

          {/* Action Buttons: Refresh, Copy Table & Excel Export */}
          <div className="flex items-center gap-2">
            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>

            {/* Copy Table Data Button with Dropdown */}
            <div className="relative inline-flex items-center shrink-0">
              <button
                type="button"
                onClick={() => handleCopyData('all-tsv')}
                disabled={loading || filteredItems.length === 0}
                className="inline-flex items-center gap-1.5 rounded-l-xl border border-r-0 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                title="Copy all rows formatted for pasting into Excel or Google Sheets"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 animate-in zoom-in-75 duration-150" />
                    <span className="text-emerald-600 font-bold">
                      Copied {filteredItems.length.toLocaleString()} Rows!
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    <span>Copy All ({filteredItems.length.toLocaleString()})</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowCopyMenu(!showCopyMenu)}
                disabled={loading || filteredItems.length === 0}
                className="inline-flex items-center justify-center rounded-r-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-2 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                title="More copy options (CSV, Current Page)"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {/* Dropdown Menu */}
              {showCopyMenu && (
                <div
                  ref={copyMenuRef}
                  className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 shadow-xl z-50 text-xs animate-in fade-in slide-in-from-top-2 duration-150"
                >
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Copy Format Options
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyData('all-tsv');
                      setShowCopyMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>Copy All for Excel (TSV)</span>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                      {filteredItems.length.toLocaleString()}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyData('all-csv');
                      setShowCopyMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>Copy All as CSV (Comma)</span>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                      {filteredItems.length.toLocaleString()}
                    </span>
                  </button>
                  <div className="my-1 border-t border-slate-100 dark:border-slate-700/60" />
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyData('page-tsv');
                      setShowCopyMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>Copy Current Page Only</span>
                    <span className="text-[10px] font-bold text-slate-400 font-mono">
                      {paginatedItems.length}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={handleExport}
              disabled={exporting || loading}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition-colors disabled:opacity-50"
            >
              <Download size={13} className={exporting ? 'animate-bounce' : ''} />
              <span>{exporting ? 'Exporting...' : 'Export Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>

        {/* Metric Quick Tabs (The 10 bell icon count buttons) */}
        <div>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
            Select Metric Category:
          </p>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            {Object.entries(METRIC_CONFIGS).map(([key, cfg]) => {
              const Icon = cfg.icon;
              const isSelected = selectedMetric === key;
              return (
                <button
                  key={key}
                  onClick={() => setSelectedMetric(key)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
                    isSelected
                      ? `${cfg.bg} ${cfg.borderColor} border-2 shadow-xs ${cfg.color}`
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                  }`}
                >
                  <Icon size={13} className={isSelected ? cfg.color : 'text-slate-400'} />
                  <span className="whitespace-nowrap">{cfg.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Filters Bar with Searchable Dropdowns & Inline Statistics */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Order Reports
              </h3>
            </div>

            {/* Stats 1: Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Boxes size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Orders:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {summary.count.toLocaleString()}{' '}
                {items.length !== summary.count && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({items.length.toLocaleString()} total)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Available Qty */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Available Qty:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {summary.totalQty.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Original Valuation */}
            <div className="flex items-center gap-1.5 shrink-0">
              <DollarSign size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Original Valuation:
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                ₹
                {summary.totalAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>

            {summary.preOrders > 0 && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />
                <div className="flex items-center gap-1.5 shrink-0">
                  <Clock size={14} className="text-amber-600 dark:text-amber-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    Pre-Orders:
                  </span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {summary.preOrders.toLocaleString()}
                  </span>
                </div>
              </>
            )}

            {summary.onHold > 0 && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />
                <div className="flex items-center gap-1.5 shrink-0">
                  <ShieldAlert size={14} className="text-rose-600 dark:text-rose-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">On Hold:</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    {summary.onHold.toLocaleString()}
                  </span>
                </div>
              </>
            )}

            {/* Clear Filters Button (Inlined as last item) */}
            {(fromDate ||
              toDate ||
              selectedClientName !== 'ALL' ||
              selectedStatusName !== 'ALL' ||
              searchQuery) && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                    setSelectedClientName('ALL');
                    setSelectedStatusName('ALL');
                    setSearchQuery('');
                  }}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inputs Grid with Searchable Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* From Date */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                From Date
              </label>
              {fromDate && (
                <button
                  type="button"
                  onClick={() => setFromDate('')}
                  className="text-[10px] text-slate-400 hover:text-red-500 font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* To Date */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                To Date
              </label>
              {toDate && (
                <button
                  type="button"
                  onClick={() => setToDate('')}
                  className="text-[10px] text-slate-400 hover:text-red-500 font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Client Filter (Searchable Dropdown with Search & List) */}
          <SearchableDropdown
            label="Client Name"
            required={activeConfig.requiresClient}
            value={selectedClientName}
            onChange={setSelectedClientName}
            options={clientOptions}
            allOptionLabel="All Clients"
            allOptionCount={clients.length}
            searchPlaceholder="Search client name or code..."
            icon={Building2}
          />

          {/* Execution Status Filter (Searchable Dropdown with Search & List) */}
          <SearchableDropdown
            label="Execution Status"
            value={selectedStatusName}
            onChange={setSelectedStatusName}
            options={statusOptions}
            allOptionLabel="All Statuses"
            allOptionCount={statusOptions.length}
            searchPlaceholder="Search execution status..."
            icon={CheckCircle}
          />

          {/* Global Search */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Search Orders / SKUs / AWB
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Order ref, item, AWB..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs font-medium pl-8 pr-7 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Filter Chips (if any filter active) */}
        {(selectedClientName !== 'ALL' || selectedStatusName !== 'ALL' || fromDate || toDate) && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-medium text-slate-400">Active Filters:</span>
            {selectedClientName !== 'ALL' && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold border border-blue-200 dark:border-blue-800">
                <Building2 size={11} />
                <span>Client: {selectedClientName}</span>
                <button
                  type="button"
                  onClick={() => setSelectedClientName('ALL')}
                  className="text-blue-400 hover:text-blue-700 ml-0.5"
                  title="Clear client filter"
                >
                  <X size={11} />
                </button>
              </div>
            )}

            {selectedStatusName !== 'ALL' && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[11px] font-semibold border border-purple-200 dark:border-purple-800">
                <CheckCircle size={11} />
                <span>Status: {selectedStatusName.replace(/_/g, ' ')}</span>
                <button
                  type="button"
                  onClick={() => setSelectedStatusName('ALL')}
                  className="text-purple-400 hover:text-purple-700 ml-0.5"
                  title="Clear status filter"
                >
                  <X size={11} />
                </button>
              </div>
            )}

            {(fromDate || toDate) && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium">
                <Calendar size={12} className="text-slate-400" />
                <span>
                  {fromDate ? formatDisplayDate(fromDate) : 'Start'} &rarr;{' '}
                  {toDate ? formatDisplayDate(toDate) : 'End'}
                </span>
                <button
                  type="button"
                  onClick={handleAllDatesPreset}
                  className="text-slate-400 hover:text-red-500 ml-1"
                  title="Clear date filter"
                >
                  <X size={11} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Detailed Data Table (Legacy HeaderOrder.php styled) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-3 py-2.5 text-center w-10">#</th>
                <th className="px-3 py-2.5">Source / Client Name</th>
                <th className="px-3 py-2.5">Source Order No</th>
                <th className="px-3 py-2.5">Order Ref No</th>
                <th className="px-3 py-2.5">Pack Status</th>
                <th className="px-3 py-2.5">Courier Name</th>
                <th className="px-3 py-2.5">AWB No</th>
                <th className="px-3 py-2.5">Ship Mode</th>
                <th className="px-3 py-2.5">Item Code</th>
                <th className="px-3 py-2.5">Item Name & Brand</th>
                <th className="px-3 py-2.5 text-center">Qty</th>
                <th className="px-3 py-2.5 text-center">Avl Stock</th>
                <th className="px-3 py-2.5 text-center">Pre-Order</th>
                <th className="px-3 py-2.5 text-right">Price (₹)</th>
                <th className="px-3 py-2.5">Recipient & Contact</th>
                <th className="px-3 py-2.5">Destination City</th>
                <th className="px-3 py-2.5">Order Date</th>
                <th className="px-3 py-2.5">Processed Date</th>
                <th className="px-3 py-2.5 text-center">Hold</th>
                <th className="px-3 py-2.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={20} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={24} className="animate-spin text-blue-600" />
                      <span className="text-sm font-semibold">
                        Streaming orders from backend...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={20} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Package size={32} className="text-slate-300 dark:text-slate-600" />
                      <span className="text-sm font-semibold">
                        No order records found for the selected filters
                      </span>
                      <p className="text-xs text-slate-400 max-w-md">
                        Try selecting &quot;All Dates&quot; or adjusting your filters.
                      </p>
                      <button
                        type="button"
                        onClick={handleAllDatesPreset}
                        className="mt-2 px-3 py-1 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 dark:bg-blue-950/40 rounded-lg"
                      >
                        Show All Dates
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, index) => {
                  const rowNum = (page - 1) * pageSize + index + 1;
                  const isHold = item.is_hold === '1' || item.is_hold === true;

                  return (
                    <tr
                      key={item.execution_id || `${item.order_ref_no}-${index}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      {/* # */}
                      <td className="px-3 py-2 text-center text-slate-400 font-mono text-[11px]">
                        {rowNum}
                      </td>

                      {/* Client / Source Name */}
                      <td className="px-3 py-2 font-bold text-slate-900 dark:text-slate-100">
                        {item.client_name || '-'}
                      </td>

                      {/* Source Order No */}
                      <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300">
                        <div className="flex items-center gap-1">
                          <span>{item.client_order_no || '-'}</span>
                          {item.client_order_no && (
                            <button
                              onClick={() =>
                                copyToClipboard(item.client_order_no!, `co-${item.execution_id}`)
                              }
                              className="text-slate-300 hover:text-slate-600 dark:hover:text-slate-200"
                            >
                              {copiedKey === `co-${item.execution_id}` ? (
                                <Check size={11} className="text-emerald-500" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Order Ref No */}
                      <td className="px-3 py-2 font-mono font-semibold text-blue-600 dark:text-blue-400">
                        <div className="flex items-center gap-1">
                          <span>{item.order_ref_no || '-'}</span>
                          {item.order_ref_no && (
                            <button
                              onClick={() =>
                                copyToClipboard(item.order_ref_no!, `or-${item.execution_id}`)
                              }
                              className="text-slate-300 hover:text-slate-600 dark:hover:text-slate-200"
                            >
                              {copiedKey === `or-${item.execution_id}` ? (
                                <Check size={11} className="text-emerald-500" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Pack Status */}
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isHold
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300'
                              : item.pack_status === 'ACCEPTED'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {isHold ? 'ON HOLD' : item.pack_status || 'PENDING'}
                        </span>
                      </td>

                      {/* Courier Name */}
                      <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-300">
                        {item.courier_name || '-'}
                      </td>

                      {/* AWB No */}
                      <td className="px-3 py-2 font-mono text-xs">
                        {item.courier_awb_no ? (
                          <div className="flex items-center gap-1 text-slate-800 dark:text-slate-200 font-bold">
                            <span>{item.courier_awb_no}</span>
                            <button
                              onClick={() =>
                                copyToClipboard(item.courier_awb_no!, `awb-${item.execution_id}`)
                              }
                              className="text-slate-300 hover:text-slate-600"
                            >
                              {copiedKey === `awb-${item.execution_id}` ? (
                                <Check size={11} className="text-emerald-500" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Ship Mode */}
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400 uppercase text-[11px]">
                        {item.ship_mode || '-'}
                      </td>

                      {/* Item Code */}
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {item.product_code || item.client_product_code || '-'}
                      </td>

                      {/* Item Name & Brand */}
                      <td className="px-3 py-2 max-w-xs truncate" title={item.product_name}>
                        <div className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {item.product_name || '-'}
                        </div>
                        {item.product_brand && (
                          <div className="text-[10px] text-slate-400 font-medium">
                            Brand: {item.product_brand}
                          </div>
                        )}
                      </td>

                      {/* Qty */}
                      <td className="px-3 py-2 text-center font-bold text-slate-800 dark:text-slate-100">
                        {item.order_qty || item.pack_qty || 1}
                      </td>

                      {/* Avl Stock */}
                      <td className="px-3 py-2 text-center">
                        {(() => {
                          const stockTarget = getRowStockTarget(item);
                          if (!stockTarget.key) {
                            return <span className="text-slate-300">-</span>;
                          }
                          const isStockLoading = Boolean(stockLoadingMap[stockTarget.key]);
                          const hasEntry = Object.prototype.hasOwnProperty.call(
                            stockBreakdownMap,
                            stockTarget.key
                          );
                          const breakdown = stockBreakdownMap[stockTarget.key];

                          if (!hasEntry || (isStockLoading && breakdown === undefined)) {
                            return (
                              <span className="text-[10px] text-slate-400 animate-pulse font-mono">
                                ...
                              </span>
                            );
                          }

                          if (!breakdown) {
                            return <span className="text-slate-300">-</span>;
                          }

                          const count = breakdown.totalQty ?? 0;
                          const indQty = breakdown.individualQty ?? count;
                          const role = breakdown.relationRole;
                          const breakdownItems = breakdown.breakdown || [];
                          const orderedQty = Number(item.order_qty || item.pack_qty || 1);

                          const tooltipLines = [
                            `Role: ${role || 'INDEPENDENT'}`,
                            `Individual Qty: ${indQty}`,
                            `Total Qty: ${count}`,
                          ];
                          if (breakdownItems.length > 0) {
                            tooltipLines.push('Breakdown:');
                            breakdownItems.forEach((it: HierarchicalStockItem) => {
                              tooltipLines.push(
                                ` - ${it.productName || it.productCode || it.productId} (${it.relationRole || 'ITEM'}): ${it.availableQty}`
                              );
                            });
                          }

                          return (
                            <div
                              onClick={() => setSelectedStockTarget({ item, key: stockTarget.key })}
                              className="inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:scale-105 transition-transform"
                              title={tooltipLines.join('\n') + '\nClick to view full stock breakdown'}
                            >
                              <div className="inline-flex items-center gap-1">
                                <span
                                  className={`font-bold tabular-nums text-xs ${
                                    count === 0
                                      ? 'text-red-600 dark:text-red-400'
                                      : count < orderedQty
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {count}
                                </span>
                                {role && role !== 'INDEPENDENT' && (
                                  <span
                                    className={`px-1 py-0.5 text-[8px] font-black rounded uppercase tracking-wider ${
                                      role === 'PARENT'
                                        ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                                        : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                    }`}
                                  >
                                    {role}
                                  </span>
                                )}
                              </div>
                              {(indQty !== count || role === 'PARENT') && (
                                <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">
                                  Indiv: {indQty}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Pre-Order */}
                      <td className="px-3 py-2 text-center">
                        {item.is_preorder === 'Y' ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold">
                            PRE
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Price */}
                      <td className="px-3 py-2 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                        {item.api_pricing != null ? `₹${Number(item.api_pricing).toFixed(2)}` : '-'}
                      </td>

                      {/* Recipient & Contact */}
                      <td className="px-3 py-2 max-w-[180px] truncate">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {item.person_to_deliver || '-'}
                        </div>
                        {item.mobile && (
                          <div className="text-[10px] text-slate-400 font-mono">{item.mobile}</div>
                        )}
                      </td>

                      {/* Destination City */}
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                        <div>{item.city || '-'}</div>
                        {item.state && (
                          <div className="text-[10px] text-slate-400">{item.state}</div>
                        )}
                      </td>

                      {/* Order Date */}
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                        {formatDisplayDate(item.order_date)}
                      </td>

                      {/* Processed Date */}
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                        {item.order_processed_date
                          ? formatDisplayDate(item.order_processed_date.slice(0, 10)) +
                            ' ' +
                            item.order_processed_date.slice(11, 16)
                          : item.execution_created_at
                            ? formatDisplayDate(item.execution_created_at.slice(0, 10)) +
                              ' ' +
                              item.execution_created_at.slice(11, 16)
                            : '-'}
                      </td>

                      {/* Hold Status */}
                      <td className="px-3 py-2 text-center">
                        {isHold ? (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded-full"
                            title={item.hold_remarks || 'On Hold'}
                          >
                            <AlertCircle size={10} />
                            HOLD
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => setSelectedItem(item)}
                          className="p-1 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
                          title="View Full Details"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 4. Table Pagination Footer */}
        {filteredItems.length > 0 && (
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
              </select>
              <span className="text-slate-400 text-[11px] ml-2 inline-flex items-center gap-2">
                <span>
                  Showing {filteredItems.length > 0 ? (page - 1) * pageSize + 1 : 0} -{' '}
                  {Math.min(page * pageSize, filteredItems.length)} of {filteredItems.length}{' '}
                  records
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyData('all-tsv')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  title="Copy all rows to clipboard (Excel TSV)"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy table</span>
                </button>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 5. Detail Modal Drawer */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600">
                  <Package size={16} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">
                    Execution Details: #{selectedItem.execution_id}
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    Ref: {selectedItem.execution_ref_no || selectedItem.order_ref_no}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Client & Order Identifiers */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3.5 space-y-2">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Order Identifiers
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Client / Source:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {selectedItem.client_name || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Client Order No:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {selectedItem.client_order_no || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Order Ref No:</span>
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {selectedItem.order_ref_no || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">PO Number:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {selectedItem.po_number || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Product Info */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3.5 space-y-2">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Product Details
                </h4>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-800 dark:text-white text-sm">
                    {selectedItem.product_name || '-'}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Product Code:</span>
                      <span className="font-mono">{selectedItem.product_code || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Brand:</span>
                      <span>{selectedItem.product_brand || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Quantity / Price:</span>
                      <span className="font-bold">
                        {selectedItem.order_qty || 1} unit(s) @ ₹{selectedItem.api_pricing || 0}
                      </span>
                    </div>
                  </div>
                  {(() => {
                    const modalTarget = getRowStockTarget(selectedItem);
                    const modalStock = modalTarget.key ? stockBreakdownMap[modalTarget.key] : null;
                    if (!modalStock) return null;
                    return (
                      <div className="pt-1 flex items-center gap-2 text-[11px]">
                        <span className="text-slate-400">Available Stock:</span>
                        <span
                          className={`font-bold font-mono ${
                            modalStock.totalQty === 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {modalStock.totalQty}
                        </span>
                        {modalStock.individualQty !== modalStock.totalQty && (
                          <span className="text-slate-400 font-mono">
                            (Indiv: {modalStock.individualQty})
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Courier & Shipping */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3.5 space-y-2">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Courier & Delivery
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Courier Partner:</span>
                    <span className="font-bold">{selectedItem.courier_name || 'Not Assigned'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">AWB Waybill:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedItem.courier_awb_no || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Ship Mode:</span>
                    <span className="uppercase">{selectedItem.ship_mode || '-'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Order Date:</span>
                    <span className="font-mono">{formatDisplayDate(selectedItem.order_date)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Processed Date:</span>
                    <span className="font-mono">
                      {selectedItem.order_processed_date ||
                        selectedItem.execution_created_at ||
                        '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Delivery Address */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3.5 space-y-2">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Recipient & Address
                </h4>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedItem.person_to_deliver || '-'}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {[
                      selectedItem.shipment_address_line1,
                      selectedItem.shipment_address_line2,
                      selectedItem.shipment_address_line3,
                      selectedItem.city,
                      selectedItem.state,
                      selectedItem.zip,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                  <div className="flex items-center gap-4 pt-1 text-slate-500">
                    {selectedItem.mobile && <span>Mobile: {selectedItem.mobile}</span>}
                    {selectedItem.email && <span>Email: {selectedItem.email}</span>}
                  </div>
                </div>
              </div>

              {/* Hold remarks if any */}
              {(selectedItem.is_hold === '1' ||
                selectedItem.is_hold === true ||
                selectedItem.hold_remarks) && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl p-3 text-rose-800 dark:text-rose-200">
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    <AlertCircle size={14} />
                    <span>Operational Hold</span>
                  </div>
                  <p className="text-xs">{selectedItem.hold_remarks || 'Order placed on hold.'}</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <StockBreakdownModal
        isOpen={Boolean(selectedStockTarget)}
        onClose={() => setSelectedStockTarget(null)}
        breakdown={selectedStockTarget ? stockBreakdownMap[selectedStockTarget.key] || null : null}
        productName={selectedStockTarget?.item.product_name}
        productCode={
          selectedStockTarget?.item.product_code || selectedStockTarget?.item.client_product_code
        }
        fallbackQty={
          selectedStockTarget ? (stockBreakdownMap[selectedStockTarget.key]?.totalQty ?? 0) : 0
        }
      />
    </div>
  );
}
