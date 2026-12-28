'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  FileSpreadsheet,
  Mail,
  Download,
  Search,
  Filter,
  RefreshCw,
  Calendar,
  Truck,
  Building2,
  Package,
  Layers,
  CheckCircle2,
  AlertCircle,
  Clock,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  X,
  ScanBarcode,
  UploadCloud,
  Send,
  ArrowUpDown,
  DollarSign,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CourierManifestItem,
  CourierManifestFilterParams,
  CourierManifestSendEmailParams,
  CourierManifestLog,
} from '@/types/courierManifest';
import {
  courierManifestService,
  buildExternalDownloadUrl,
} from '@/services/courierManifest.service';
import { ClientItem } from '@/services/singleOrder.service';
import { CourierPartner } from '@/types/courier';

const PER_PAGE_OPTIONS = [10, 15, 25, 50, 100];

const formatCurrency = (amount?: number | null): string => {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
};

const formatDateTime = (dateStr?: string | null): string => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return dateStr;
  }
};

const formatLocalDateStr = (d: Date): string => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getTodayDateStr = (): string => formatLocalDateStr(new Date());

export default function CourierManifestClient() {
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'pending' | 'logs'>('pending');

  // Master Data
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [, setLoadingClients] = useState<boolean>(false);
  const [couriers, setCouriers] = useState<CourierPartner[]>([]);
  const [, setLoadingCouriers] = useState<boolean>(false);

  // Manifest Data & Sent Logs Data
  const [manifests, setManifests] = useState<CourierManifestItem[]>([]);
  const [manifestLogs, setManifestLogs] = useState<CourierManifestLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [downloadingLogId, setDownloadingLogId] = useState<number | null>(null);
  const [sendingEmail, setSendingEmail] = useState<boolean>(false);

  // Filter States
  const [onlyPendingEmail, setOnlyPendingEmail] = useState<boolean>(true);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [selectedCourierId, setSelectedCourierId] = useState<string>('');
  const [selectedShipMode, setSelectedShipMode] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>(() => getTodayDateStr());
  const [toDate, setToDate] = useState<string>(() => getTodayDateStr());

  // Searchable dropdown popovers & keyboard navigation states
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [highlightedClientIndex, setHighlightedClientIndex] = useState<number>(0);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  const [isCourierDropdownOpen, setIsCourierDropdownOpen] = useState<boolean>(false);
  const [courierSearchQuery, setCourierSearchQuery] = useState<string>('');
  const [highlightedCourierIndex, setHighlightedCourierIndex] = useState<number>(0);
  const courierSearchInputRef = useRef<HTMLInputElement>(null);

  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const courierDropdownRef = useRef<HTMLDivElement>(null);

  // Focus and reset client dropdown when opened/closed
  useEffect(() => {
    if (isClientDropdownOpen) {
      setTimeout(() => clientSearchInputRef.current?.focus(), 50);
    } else {
      setClientSearchQuery('');
      setHighlightedClientIndex(0);
    }
  }, [isClientDropdownOpen]);

  // Focus and reset courier dropdown when opened/closed
  useEffect(() => {
    if (isCourierDropdownOpen) {
      setTimeout(() => courierSearchInputRef.current?.focus(), 50);
    } else {
      setCourierSearchQuery('');
      setHighlightedCourierIndex(0);
    }
  }, [isCourierDropdownOpen]);

  // Reset highlight index when search query changes
  useEffect(() => {
    setHighlightedClientIndex(0);
  }, [clientSearchQuery]);

  useEffect(() => {
    setHighlightedCourierIndex(0);
  }, [courierSearchQuery]);

  // Local Table Filter & Sort & Pagination
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [sortField, setSortField] = useState<keyof CourierManifestItem | null>('invoiceNumber');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Send Email Confirmation Modal
  const [isSendEmailModalOpen, setIsSendEmailModalOpen] = useState<boolean>(false);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(event.target as Node)) {
        setIsClientDropdownOpen(false);
      }
      if (
        courierDropdownRef.current &&
        !courierDropdownRef.current.contains(event.target as Node)
      ) {
        setIsCourierDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch Master Data (Clients & Couriers)
  const loadMasterData = useCallback(async () => {
    setLoadingClients(true);
    setLoadingCouriers(true);
    try {
      const [clientsData, couriersData] = await Promise.all([
        courierManifestService.getClients(),
        courierManifestService.getCouriers(),
      ]);
      setClients(clientsData || []);
      setCouriers(couriersData || []);
    } catch (e) {
      console.error('Failed to load master data:', e);
    } finally {
      setLoadingClients(false);
      setLoadingCouriers(false);
    }
  }, []);

  // Fetch Pending Manifests List
  const fetchManifests = useCallback(
    async (customFilters?: CourierManifestFilterParams) => {
      setLoading(true);
      try {
        const filtersToApply: CourierManifestFilterParams = {
          onlyPendingEmail:
            customFilters?.onlyPendingEmail !== undefined
              ? customFilters.onlyPendingEmail
              : onlyPendingEmail,
          clientId:
            customFilters?.clientId !== undefined
              ? customFilters.clientId
              : selectedClientId || undefined,
          courierId:
            customFilters?.courierId !== undefined
              ? customFilters.courierId
              : selectedCourierId || undefined,
          shipMode:
            customFilters?.shipMode !== undefined
              ? customFilters.shipMode
              : selectedShipMode || undefined,
          fromDate:
            customFilters?.fromDate !== undefined ? customFilters.fromDate : fromDate || undefined,
          toDate: customFilters?.toDate !== undefined ? customFilters.toDate : toDate || undefined,
        };

        const data = await courierManifestService.getPendingManifests(filtersToApply);
        setManifests(data);
        setCurrentPage(1);
      } catch (err: any) {
        const errMsg = err.response?.data?.message || err.message || 'Failed to load manifests.';
        toast.error(`Error loading manifests: ${errMsg}`);
        setManifests([]);
      } finally {
        setLoading(false);
      }
    },
    [onlyPendingEmail, selectedClientId, selectedCourierId, selectedShipMode, fromDate, toDate]
  );

  // Fetch Sent Manifest Logs List (GET /courier/manifests/logs)
  const fetchManifestLogs = useCallback(
    async (customFilters?: { courierId?: string; fromDate?: string; toDate?: string }) => {
      setLoadingLogs(true);
      try {
        const logs = await courierManifestService.getManifestLogs({
          courierId:
            customFilters?.courierId !== undefined
              ? customFilters.courierId || undefined
              : selectedCourierId || undefined,
          fromDate:
            customFilters?.fromDate !== undefined
              ? customFilters.fromDate || undefined
              : fromDate || undefined,
          toDate:
            customFilters?.toDate !== undefined
              ? customFilters.toDate || undefined
              : toDate || undefined,
        });
        setManifestLogs(logs);
      } catch (err: any) {
        const errMsg =
          err.response?.data?.message || err.message || 'Failed to load sent manifest logs.';
        toast.error(`Error loading manifest logs: ${errMsg}`);
        setManifestLogs([]);
      } finally {
        setLoadingLogs(false);
      }
    },
    [selectedCourierId, fromDate, toDate]
  );

  // Initial Mount
  useEffect(() => {
    setIsMounted(true);
    loadMasterData();
    const todayStr = getTodayDateStr();
    // Default initial fetch: current local date only & onlyPendingEmail=true
    fetchManifests({ onlyPendingEmail: true, fromDate: todayStr, toDate: todayStr });
    fetchManifestLogs({ fromDate: todayStr, toDate: todayStr });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMasterData]);

  // Handle Filter Form Submit
  const handleApplyFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    fetchManifests();
    fetchManifestLogs();
  };

  // Handle Reset Filters
  const handleResetFilters = () => {
    const todayStr = getTodayDateStr();
    setOnlyPendingEmail(true);
    setSelectedClientId('');
    setSelectedCourierId('');
    setSelectedShipMode('');
    setFromDate(todayStr);
    setToDate(todayStr);
    setTableSearchQuery('');
    fetchManifests({
      onlyPendingEmail: true,
      clientId: undefined,
      courierId: undefined,
      shipMode: undefined,
      fromDate: todayStr,
      toDate: todayStr,
    });
    fetchManifestLogs({ courierId: '', fromDate: todayStr, toDate: todayStr });
    toast.info("Filters reset to today's date.");
  };

  // Date Presets
  const applyDatePreset = (preset: 'today' | 'yesterday' | 'last7' | 'clear') => {
    const today = new Date();
    if (preset === 'today') {
      const d = formatLocalDateStr(today);
      setFromDate(d);
      setToDate(d);
    } else if (preset === 'yesterday') {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      const d = formatLocalDateStr(y);
      setFromDate(d);
      setToDate(d);
    } else if (preset === 'last7') {
      const past = new Date(today);
      past.setDate(past.getDate() - 7);
      setFromDate(formatLocalDateStr(past));
      setToDate(formatLocalDateStr(today));
    } else {
      setFromDate('');
      setToDate('');
    }
  };

  // Handle Download Excel
  const handleDownloadExcel = async () => {
    setDownloading(true);
    const toastId = toast.loading('Preparing manifest spreadsheet download...');
    try {
      const fileName = await courierManifestService.downloadManifest({
        onlyPendingEmail,
        clientId: selectedClientId || undefined,
        courierId: selectedCourierId || undefined,
        shipMode: selectedShipMode || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      toast.success(`Downloaded: ${fileName}`, { id: toastId });
    } catch (err: any) {
      console.error('Download error:', err);
      const errMsg =
        err.response?.data?.message || err.message || 'Failed to download manifest spreadsheet.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  // Open Send Email Confirmation
  const handleOpenSendEmailModal = () => {
    if (!selectedCourierId) {
      toast.error('Please select a Courier Partner to send the manifest email.', {
        description: 'The Send Email endpoint requires a specific courier partner.',
      });
      setIsCourierDropdownOpen(true);
      return;
    }
    setIsSendEmailModalOpen(true);
  };

  // Execute Send Email
  const handleConfirmSendEmail = async () => {
    if (!selectedCourierId) return;

    setSendingEmail(true);
    const toastId = toast.loading('Dispatching manifest email to courier...');
    try {
      const params: CourierManifestSendEmailParams = {
        courierId: selectedCourierId,
        shipMode: selectedShipMode || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      };

      const result = await courierManifestService.sendManifestEmail(params);
      toast.success(result.message || 'Manifest email dispatched successfully!', {
        id: toastId,
      });
      setIsSendEmailModalOpen(false);
      // Refresh both pending manifests & sent batch logs
      fetchManifests();
      fetchManifestLogs();
    } catch (err: any) {
      console.error('Send Email error:', err);
      const errMsg =
        err.response?.data?.message || err.message || 'Failed to dispatch manifest email.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleDownloadLogFile = async (log: CourierManifestLog) => {
    setDownloadingLogId(log.id);
    const toastId = toast.loading(`Downloading manifest log #${log.id}...`);
    try {
      const dateSlug = log.manifestDate || new Date().toISOString().slice(0, 10);
      const modeSlug = (log.shipMode || 'all').toLowerCase();
      const fileName = await courierManifestService.downloadManifestLogFile(
        log.id,
        `manifest_courier_${log.courierId || 'all'}_${modeSlug}_${dateSlug}.xlsx`
      );
      toast.success(`Downloaded: ${fileName}`, { id: toastId });
    } catch (err: any) {
      const errMsg =
        err.response?.data?.message || err.message || 'Failed to download sent manifest file.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setDownloadingLogId(null);
    }
  };

  // Copy helper
  const handleCopy = (text: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`Copied "${text}" to clipboard`);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // Find selected client & courier labels
  const selectedClient = useMemo(() => {
    if (!selectedClientId) return null;
    return clients.find((c) => String(c.id) === String(selectedClientId)) || null;
  }, [clients, selectedClientId]);

  const selectedCourier = useMemo(() => {
    if (!selectedCourierId) return null;
    return couriers.find((c) => String(c.id) === String(selectedCourierId)) || null;
  }, [couriers, selectedCourierId]);

  // Filtered dropdown lists
  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return clients;
    const q = clientSearchQuery.toLowerCase().trim();
    return clients.filter(
      (c) =>
        (c.clientName || '').toLowerCase().includes(q) ||
        (c.clientCode || '').toLowerCase().includes(q)
    );
  }, [clients, clientSearchQuery]);

  const filteredCouriers = useMemo(() => {
    if (!courierSearchQuery.trim()) return couriers;
    const q = courierSearchQuery.toLowerCase().trim();
    return couriers.filter(
      (c) =>
        (c.courierName || '').toLowerCase().includes(q) ||
        (c.courierCode || '').toLowerCase().includes(q)
    );
  }, [couriers, courierSearchQuery]);

  // Selectable options including default "All" option for keyboard navigation
  const clientOptions = useMemo(() => {
    return [{ id: '', clientName: '-- All Clients --', clientCode: '' }, ...filteredClients];
  }, [filteredClients]);

  const courierOptions = useMemo(() => {
    return [
      { id: '', courierName: '-- All Courier Partners --', courierCode: '' },
      ...filteredCouriers,
    ];
  }, [filteredCouriers]);

  // Table local search & sort
  const filteredRecords = useMemo(() => {
    let result = [...manifests];

    if (tableSearchQuery.trim()) {
      const q = tableSearchQuery.toLowerCase().trim();
      result = result.filter((item) => {
        return (
          (item.invoiceNumber || '').toLowerCase().includes(q) ||
          (item.awbNumber || '').toLowerCase().includes(q) ||
          (item.packRefNo || '').toLowerCase().includes(q) ||
          (item.clientOrderNo || '').toLowerCase().includes(q) ||
          (item.orderRefNo || '').toLowerCase().includes(q) ||
          (item.clientName || '').toLowerCase().includes(q) ||
          (item.courierName || '').toLowerCase().includes(q) ||
          (item.productName || '').toLowerCase().includes(q)
        );
      });
    }

    if (sortField) {
      result.sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (valA === valB) return 0;
        if (valA === null || valA === undefined) return 1;
        if (valB === null || valB === undefined) return -1;
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDirection === 'asc' ? valA - valB : valB - valA;
        }
        return sortDirection === 'asc'
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
    }

    return result;
  }, [manifests, tableSearchQuery, sortField, sortDirection]);

  // Map courier IDs to names for Sent Manifest Batches table
  const courierNameMap = useMemo(() => {
    const map = new Map<string, string>();
    couriers.forEach((c) => {
      if (c.id !== undefined && c.id !== null) {
        map.set(String(c.id), c.courierName);
      }
    });
    return map;
  }, [couriers]);

  // Filtered Sent Manifest Logs
  const filteredLogs = useMemo(() => {
    let result = [...manifestLogs];
    if (selectedShipMode) {
      result = result.filter(
        (l) => !l.shipMode || l.shipMode.toUpperCase() === selectedShipMode.toUpperCase()
      );
    }
    if (tableSearchQuery.trim()) {
      const q = tableSearchQuery.toLowerCase().trim();
      result = result.filter((log) => {
        const cName =
          log.courierName || (log.courierId ? courierNameMap.get(String(log.courierId)) : '') || '';
        return (
          String(log.id).includes(q) ||
          cName.toLowerCase().includes(q) ||
          (log.shipMode || '').toLowerCase().includes(q) ||
          (log.manifestDate || '').toLowerCase().includes(q) ||
          (log.recipientEmail || '').toLowerCase().includes(q) ||
          (log.ccEmails || '').toLowerCase().includes(q) ||
          (log.emailStatus || '').toLowerCase().includes(q)
        );
      });
    }
    return result;
  }, [manifestLogs, selectedShipMode, tableSearchQuery, courierNameMap]);

  // Pagination (switches by active tab)
  const activeCount = activeTab === 'logs' ? filteredLogs.length : filteredRecords.length;
  const totalPages = Math.ceil(activeCount / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  const renderEmailStatusBadge = (emailStatus?: string | null, errorMessage?: string | null) => {
    const normalized = (emailStatus || 'PENDING').toUpperCase();
    if (normalized === 'SENT') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          <CheckCircle2 size={11} />
          SENT
        </span>
      );
    }
    if (normalized === 'FAILED') {
      return (
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
            <AlertCircle size={11} />
            FAILED
          </span>
          {errorMessage && (
            <div className="text-[10px] text-red-500 max-w-[200px] truncate" title={errorMessage}>
              {errorMessage}
            </div>
          )}
        </div>
      );
    }
    if (normalized === 'SKIPPED') {
      return (
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <Clock size={11} />
            SKIPPED
          </span>
          {errorMessage && (
            <div className="text-[10px] text-slate-400 max-w-[200px] truncate" title={errorMessage}>
              {errorMessage}
            </div>
          )}
        </div>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
        <Clock size={11} />
        PENDING
      </span>
    );
  };

  // Aggregate Metrics
  const totalShipments = manifests.length;
  const totalQuantity = useMemo(() => {
    return manifests.reduce((acc, curr) => acc + (curr.quantity || 0), 0);
  }, [manifests]);
  const totalOrderValue = useMemo(() => {
    return manifests.reduce((acc, curr) => acc + (curr.totalAmount || 0), 0);
  }, [manifests]);

  // Handle Sort Change
  const handleSort = (field: keyof CourierManifestItem) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  if (!isMounted) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <span className="text-xs font-semibold">Initializing Courier Manifest...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fadeIn w-full pb-20">
      {/* =================================================================== */}
      {/* 1. TOP STATS & OVERVIEW HEADER */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
          {/* Left stats row */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <FileSpreadsheet size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Manifest Summary
              </h3>
            </div>

            {/* Total Shipments */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Pending Invoices:
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalShipments}{' '}
                <span className="text-[11px] font-normal text-slate-400">(Invoices)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Total Quantity */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Total Quantity:
              </span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {totalQuantity}{' '}
                <span className="text-[11px] font-normal text-slate-400">(Units)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Total Value */}
            <div className="flex items-center gap-1.5 shrink-0">
              <DollarSign size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Value:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                {formatCurrency(totalOrderValue)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Mode Tag */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Mail size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Email Filter:</span>
              <span className="font-bold text-amber-700 dark:text-amber-300">
                {onlyPendingEmail ? 'Pending Email Only' : 'All Records (Sent & Pending)'}
              </span>
            </div>
          </div>

          {/* Right quick navigation links */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Tab Switcher: Pending Manifest vs Sent Manifest Batches */}
            <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('pending');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'pending'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Pending Manifest</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {manifests.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('logs');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'logs'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Sent Batches</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  {manifestLogs.length}
                </span>
              </button>
            </div>

            <Link
              href="/admin/orders/outscan/scan"
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ScanBarcode size={14} className="text-blue-600 dark:text-blue-400" />
              <span>Live Scanner</span>
            </Link>

            <Link
              href="/admin/orders/outscan/upload"
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <UploadCloud size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span>Outscan Upload</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                fetchManifests();
                fetchManifestLogs();
              }}
              disabled={loading || loadingLogs}
              className="p-1.5 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Refresh list"
            >
              <RefreshCw
                size={13}
                className={loading || loadingLogs ? 'animate-spin text-blue-600' : ''}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. FILTER CONTROLS & ACTION BUTTONS BAR */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-4">
        <form onSubmit={handleApplyFilters} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {/* 1. Client Searchable Dropdown with Keyboard Navigation */}
            <div className="relative" ref={clientDropdownRef}>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Building2 size={12} className="text-blue-500" />
                Client Name
              </label>

              <button
                type="button"
                onClick={() => setIsClientDropdownOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                    e.preventDefault();
                    setIsClientDropdownOpen(true);
                  }
                }}
                className="w-full px-3 py-2 text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <span className="truncate">
                  {selectedClient ? selectedClient.clientName : 'All Clients (Default)'}
                </span>
                <ChevronDown size={14} className="text-slate-400 shrink-0" />
              </button>

              {isClientDropdownOpen && (
                <div className="absolute z-40 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2 space-y-1 max-h-64 flex flex-col animate-in fade-in zoom-in-95 duration-100">
                  <div className="relative shrink-0">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none"
                    />
                    <input
                      ref={clientSearchInputRef}
                      type="text"
                      value={clientSearchQuery}
                      onChange={(e) => setClientSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedClientIndex((prev) =>
                            prev < clientOptions.length - 1 ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedClientIndex((prev) =>
                            prev > 0 ? prev - 1 : clientOptions.length - 1
                          );
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          const target = clientOptions[highlightedClientIndex] || clientOptions[0];
                          if (target) {
                            setSelectedClientId(target.id ? String(target.id) : '');
                            setIsClientDropdownOpen(false);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setIsClientDropdownOpen(false);
                        }
                      }}
                      placeholder="Search client (or use ↑↓)..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {clientSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setClientSearchQuery('')}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  <div className="overflow-y-auto space-y-0.5 grow scrollbar-thin">
                    {clientOptions.map((clt, idx) => {
                      const isSelected = String(clt.id || '') === String(selectedClientId || '');
                      const isHighlighted = idx === highlightedClientIndex;

                      return (
                        <button
                          key={clt.id ? `client-${clt.id}` : 'client-all'}
                          type="button"
                          ref={(el) => {
                            if (isHighlighted && el) {
                              el.scrollIntoView({ block: 'nearest' });
                            }
                          }}
                          onMouseEnter={() => setHighlightedClientIndex(idx)}
                          onClick={() => {
                            setSelectedClientId(clt.id ? String(clt.id) : '');
                            setIsClientDropdownOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-between ${
                            isHighlighted
                              ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 font-bold ring-1 ring-blue-500/30'
                              : isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="truncate">{clt.clientName}</span>
                          <div className="flex items-center gap-1.5 shrink-0 ml-1">
                            {clt.clientCode && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                ({clt.clientCode})
                              </span>
                            )}
                            {isSelected && (
                              <Check size={12} className="text-blue-600 dark:text-blue-400" />
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {clientOptions.length === 1 && clientSearchQuery && (
                      <div className="p-3 text-center text-xs text-slate-400">
                        No clients matching &quot;{clientSearchQuery}&quot;
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Courier Searchable Dropdown with Keyboard Navigation */}
            <div className="relative" ref={courierDropdownRef}>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Truck size={12} className="text-purple-500" />
                Courier Partner
              </label>

              <button
                type="button"
                onClick={() => setIsCourierDropdownOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                    e.preventDefault();
                    setIsCourierDropdownOpen(true);
                  }
                }}
                className="w-full px-3 py-2 text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
              >
                <span className="truncate">
                  {selectedCourier
                    ? `${selectedCourier.courierName} (${selectedCourier.courierCode})`
                    : 'All Couriers (Default)'}
                </span>
                <ChevronDown size={14} className="text-slate-400 shrink-0" />
              </button>

              {isCourierDropdownOpen && (
                <div className="absolute z-40 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2 space-y-1 max-h-64 flex flex-col animate-in fade-in zoom-in-95 duration-100">
                  <div className="relative shrink-0">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none"
                    />
                    <input
                      ref={courierSearchInputRef}
                      type="text"
                      value={courierSearchQuery}
                      onChange={(e) => setCourierSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedCourierIndex((prev) =>
                            prev < courierOptions.length - 1 ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedCourierIndex((prev) =>
                            prev > 0 ? prev - 1 : courierOptions.length - 1
                          );
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          const target =
                            courierOptions[highlightedCourierIndex] || courierOptions[0];
                          if (target) {
                            setSelectedCourierId(target.id ? String(target.id) : '');
                            setIsCourierDropdownOpen(false);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setIsCourierDropdownOpen(false);
                        }
                      }}
                      placeholder="Search courier (or use ↑↓)..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                    {courierSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCourierSearchQuery('')}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  <div className="overflow-y-auto space-y-0.5 grow scrollbar-thin">
                    {courierOptions.map((c, idx) => {
                      const isSelected = String(c.id || '') === String(selectedCourierId || '');
                      const isHighlighted = idx === highlightedCourierIndex;

                      return (
                        <button
                          key={c.id ? `courier-${c.id}` : 'courier-all'}
                          type="button"
                          ref={(el) => {
                            if (isHighlighted && el) {
                              el.scrollIntoView({ block: 'nearest' });
                            }
                          }}
                          onMouseEnter={() => setHighlightedCourierIndex(idx)}
                          onClick={() => {
                            setSelectedCourierId(c.id ? String(c.id) : '');
                            setIsCourierDropdownOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-between ${
                            isHighlighted
                              ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 font-bold ring-1 ring-purple-500/30'
                              : isSelected
                                ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-semibold'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="truncate">{c.courierName}</span>
                          <div className="flex items-center gap-1.5 shrink-0 ml-1">
                            {c.courierCode && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                ({c.courierCode})
                              </span>
                            )}
                            {isSelected && (
                              <Check size={12} className="text-purple-600 dark:text-purple-400" />
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {courierOptions.length === 1 && courierSearchQuery && (
                      <div className="p-3 text-center text-xs text-slate-400">
                        No couriers matching &quot;{courierSearchQuery}&quot;
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Shipping Mode Filter (DP / SURFACE) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Layers size={12} className="text-indigo-500" />
                Shipping Mode
              </label>
              <select
                value={selectedShipMode}
                onChange={(e) => setSelectedShipMode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">All Shipping Modes</option>
                <option value="DP">DP (Air)</option>
                <option value="SURFACE">SURFACE</option>
              </select>
            </div>

            {/* 4. Status Filter */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Mail size={12} className="text-amber-500" />
                Email Status
              </label>
              <select
                value={onlyPendingEmail ? 'true' : 'false'}
                onChange={(e) => setOnlyPendingEmail(e.target.value === 'true')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="true">Pending Email Only (Default)</option>
                <option value="false">All Records (Sent & Pending)</option>
              </select>
            </div>

            {/* 5. From Date */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Calendar size={12} className="text-emerald-500" />
                From Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* 6. To Date */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Calendar size={12} className="text-emerald-500" />
                To Date
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Date presets + Filter and Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            {/* Left date shortcuts */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] font-medium text-slate-400 mr-1">Date Presets:</span>
              <button
                type="button"
                onClick={() => applyDatePreset('today')}
                className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('yesterday')}
                className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('last7')}
                className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Last 7 Days
              </button>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => applyDatePreset('clear')}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline transition-all"
                >
                  Clear Dates
                </button>
              )}
            </div>

            {/* Right Buttons: Apply, Reset, Download Excel, Send Email */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-all cursor-pointer"
                title="Reset filters to default"
              >
                Reset
              </button>

              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Filter size={14} />}
                <span>Apply Filters</span>
              </button>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block" />

              {/* Download Excel Button */}
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloading || loading}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Download manifest spreadsheet"
              >
                {downloading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>Download Excel</span>
              </button>

              {/* Send Email Button */}
              <button
                type="button"
                onClick={handleOpenSendEmailModal}
                disabled={sendingEmail || loading}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Send manifest handover email to courier partner"
              >
                {sendingEmail ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>Send Email</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* =================================================================== */}
      {/* 3. MANIFEST DATA TABLE */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-4">
        {/* Table Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              {activeTab === 'logs' ? 'Sent Manifest Batches' : 'Pending Manifest Invoices'}
            </h4>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {activeCount}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* In-table search input */}
            <div className="relative w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={tableSearchQuery}
                onChange={(e) => {
                  setTableSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={
                  activeTab === 'logs'
                    ? 'Search courier, email, mode, date...'
                    : 'Search invoice, AWB, pack ref...'
                }
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {tableSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTableSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Page Size Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">Rows:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-2 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
              >
                {PER_PAGE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* The Table */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            {activeTab === 'logs' ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="p-3 pl-4 w-12 text-center">#</th>
                    <th className="p-3">Log ID & Manifest Date</th>
                    <th className="p-3">Courier Partner</th>
                    <th className="p-3 text-center">Ship Mode</th>
                    <th className="p-3 text-center">AWB Count</th>
                    <th className="p-3">Recipients</th>
                    <th className="p-3 text-center">Email Status</th>
                    <th className="p-3 pr-4 text-center">Manifest File</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 size={28} className="animate-spin text-indigo-600" />
                          <span className="text-xs font-semibold text-slate-500">
                            Fetching sent manifest batches...
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedLogs.length > 0 ? (
                    paginatedLogs.map((log, idx) => {
                      const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                      const resolvedCourierName =
                        log.courierName ||
                        (log.courierId ? courierNameMap.get(String(log.courierId)) : null) ||
                        (log.courierId ? `Courier #${log.courierId}` : 'All Couriers');
                      const directUrl = buildExternalDownloadUrl(log.excelFilePath);

                      return (
                        <tr
                          key={`manifest-log-${log.id}`}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-3 pl-4 text-center font-bold text-slate-400">
                            {globalIdx}
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 block">
                              Log #{log.id}
                            </span>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 block">
                              Manifest: {log.manifestDate || '-'}
                            </span>
                            {log.createdAt && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                {formatDateTime(log.createdAt)}
                              </span>
                            )}
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-900">
                              <Truck size={11} />
                              {resolvedCourierName}
                            </span>
                          </td>

                          <td className="p-3 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {log.shipMode || 'ALL'}
                            </span>
                          </td>

                          <td className="p-3 text-center font-bold text-slate-800 dark:text-slate-100">
                            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                              {log.awbCount}
                            </span>
                          </td>

                          <td className="p-3 max-w-xs">
                            <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1 truncate">
                              <Mail size={11} className="text-slate-400 shrink-0" />
                              <span className="truncate">
                                {log.recipientEmail || 'No recipient'}
                              </span>
                            </div>
                            {log.ccEmails && (
                              <div
                                className="text-[10px] text-slate-400 truncate mt-0.5"
                                title={`CC: ${log.ccEmails}`}
                              >
                                CC: {log.ccEmails}
                              </div>
                            )}
                          </td>

                          <td className="p-3 text-center whitespace-nowrap">
                            {renderEmailStatusBadge(log.emailStatus, log.errorMessage)}
                          </td>

                          <td className="p-3 pr-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDownloadLogFile(log)}
                                disabled={downloadingLogId === log.id}
                                className="px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 font-bold text-[11px] transition-all cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                                title="Download sent manifest Excel via /logs/{id}/download"
                              >
                                {downloadingLogId === log.id ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <Download size={12} />
                                )}
                                <span>Download</span>
                              </button>

                              {directUrl && (
                                <a
                                  href={directUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                                  title={`Direct URL: ${directUrl}`}
                                >
                                  <ExternalLink size={12} />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Layers size={32} className="text-slate-300 dark:text-slate-700" />
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            No Sent Manifest Batches Found
                          </p>
                          <p className="text-[11px] max-w-sm">
                            Adjust the Courier or Date filters, or send a courier manifest email to
                            create a batch log.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="p-3 pl-4 w-12 text-center">#</th>
                    <th
                      className="p-3 cursor-pointer hover:text-blue-600 select-none"
                      onClick={() => handleSort('invoiceNumber')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Invoice No</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th
                      className="p-3 cursor-pointer hover:text-blue-600 select-none"
                      onClick={() => handleSort('courierName')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Courier</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th
                      className="p-3 cursor-pointer hover:text-blue-600 select-none"
                      onClick={() => handleSort('clientName')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Client</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="p-3">Order / Client Ref</th>
                    <th className="p-3">Pack Ref No</th>
                    <th className="p-3">AWB Number</th>
                    <th className="p-3 text-center">Mode</th>
                    <th className="p-3">Product Name</th>
                    <th
                      className="p-3 text-right cursor-pointer hover:text-blue-600 select-none"
                      onClick={() => handleSort('totalAmount')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Amount</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="p-3 text-center">Email Status</th>
                    <th
                      className="p-3 pr-4 cursor-pointer hover:text-blue-600 select-none"
                      onClick={() => handleSort('dispatchedDate')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Outscan</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={12} className="p-12 text-center">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 size={28} className="animate-spin text-blue-600" />
                          <span className="text-xs font-semibold text-slate-500">
                            Fetching courier manifest records...
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedRecords.length > 0 ? (
                    paginatedRecords.map((item, idx) => {
                      const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                      const isAwbCopied = copiedKey === `awb-${item.awbNumber}`;

                      return (
                        <tr
                          key={`${item.invoiceId}-${item.awbNumber}-${idx}`}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-3 pl-4 text-center font-bold text-slate-400">
                            {globalIdx}
                          </td>

                          {/* Invoice Number */}
                          <td className="p-3 font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            {item.invoiceNumber || '-'}
                            <span className="block text-[10px] font-normal text-slate-400">
                              ID: #{item.invoiceId}
                            </span>
                          </td>

                          {/* Courier Partner */}
                          <td className="p-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-900">
                              <Truck size={11} />
                              {item.courierName || '-'}
                            </span>
                          </td>

                          {/* Client Name */}
                          <td
                            className="p-3 max-w-xs truncate text-slate-700 dark:text-slate-300"
                            title={item.clientName}
                          >
                            {item.clientName || '-'}
                          </td>

                          {/* Order & Client Ref */}
                          <td className="p-3 font-mono text-[11px] whitespace-nowrap">
                            <span className="font-bold text-slate-800 dark:text-slate-200 block">
                              {item.clientOrderNo || '-'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Ref: {item.orderRefNo || '-'}
                            </span>
                          </td>

                          {/* Pack Ref No */}
                          <td className="p-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {item.packRefNo || '-'}
                          </td>

                          {/* AWB Number with Copy */}
                          <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{item.awbNumber || '-'}</span>
                              {item.awbNumber && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(item.awbNumber, `awb-${item.awbNumber}`)
                                  }
                                  className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                  title="Copy AWB number"
                                >
                                  {isAwbCopied ? (
                                    <Check size={12} className="text-emerald-500" />
                                  ) : (
                                    <Copy size={12} />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Ship Mode */}
                          <td className="p-3 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {item.shipMode || 'SURFACE'}
                            </span>
                          </td>

                          {/* Product Name & Qty */}
                          <td className="p-3 max-w-sm truncate" title={item.productName}>
                            <span className="text-slate-800 dark:text-slate-200 block truncate">
                              {item.productName || '-'}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">
                              Qty: {item.quantity} × {formatCurrency(item.clientUnitPrice)}
                            </span>
                          </td>

                          {/* Total Amount */}
                          <td className="p-3 text-right font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            {formatCurrency(item.totalAmount)}
                          </td>

                          {/* Email Status */}
                          <td className="p-3 text-center whitespace-nowrap">
                            {renderEmailStatusBadge(item.emailStatus)}
                          </td>

                          {/* Outscan (Dispatched Date) */}
                          <td className="p-3 pr-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                            {formatDateTime(item.dispatchedDate)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={12} className="p-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <FileSpreadsheet
                            size={32}
                            className="text-slate-300 dark:text-slate-700"
                          />
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            No Pending Manifest Records Found
                          </p>
                          <p className="text-[11px] max-w-sm">
                            {tableSearchQuery
                              ? `No records matching "${tableSearchQuery}". Try clearing search.`
                              : 'There are currently no shipments in OUTSCAN_DONE status awaiting manifest dispatch for the selected filters.'}
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Table Footer with Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Showing{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {activeCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}
            </strong>{' '}
            to{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {Math.min(currentPage * pageSize, activeCount)}
            </strong>{' '}
            of <strong className="text-slate-800 dark:text-slate-200">{activeCount}</strong> entries
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
              title="Previous page"
            >
              <ChevronLeft size={16} />
            </button>

            <span className="px-3 py-1 text-xs font-semibold">
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
              title="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 4. SEND EMAIL CONFIRMATION MODAL */}
      {/* =================================================================== */}
      {isSendEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full shadow-2xl overflow-hidden p-6 space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
                  <Mail size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Send Courier Manifest Email
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Dispatches the handover manifest to the selected courier partner.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSendEmailModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Target Courier:</span>
                  <span className="font-bold text-purple-700 dark:text-purple-300">
                    {selectedCourier
                      ? `${selectedCourier.courierName} (${selectedCourier.courierCode})`
                      : 'None Selected'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Shipping Mode:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {selectedShipMode === 'DP'
                      ? 'DP (Air)'
                      : selectedShipMode === 'SURFACE'
                        ? 'SURFACE'
                        : 'All Modes'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Outscan Date Scope:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                    {fromDate && toDate
                      ? `${fromDate} → ${toDate}`
                      : fromDate
                        ? `From ${fromDate}`
                        : toDate
                          ? `Up to ${toDate}`
                          : 'All Pending Dates'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700">
                  <span className="text-slate-500 font-medium">Matching Invoices in View:</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {filteredRecords.length} package(s)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-[11px] flex items-start gap-2">
                <AlertCircle
                  size={15}
                  className="shrink-0 text-amber-600 dark:text-amber-400 mt-0.5"
                />
                <span>
                  Generates the 27-column manifest Excel, marks pending <code>OUTSCAN_DONE</code>{' '}
                  invoices as <code>email_status = SENT</code>, logs the batch in{' '}
                  <strong>Sent Batches</strong>, and queues the handover email from{' '}
                  <code>info@lakeeshop.com</code>.
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsSendEmailModalOpen(false)}
                disabled={sendingEmail}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmSendEmail}
                disabled={sendingEmail}
                className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {sendingEmail ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>Confirm & Send Manifest Email</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
