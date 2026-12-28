'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Filter,
  RefreshCw,
  Search,
  CheckSquare,
  Square,
  FileText,
  Building2,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown,
  Check,
  Users,
  Layers,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  Ban,
  MoveRight,
  X,
  Loader2,
} from 'lucide-react';
import { batchOrderService } from '@/services/batchOrder.service';
import { invoiceGroupService } from '@/services/invoiceGroup.service';
import { BatchOrderItem } from '@/types/batchOrder';
import { ClientItem } from '@/types/invoiceGroup';
import { ExportProgressModal } from './ExportProgressModal';
import { toast } from 'sonner';

export const OrderDetailReportClient: React.FC = () => {
  // Today's date string YYYY-MM-DD (Local timezone)
  const todayStr = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  // Filter States: defaulting both startDate and endDate to current date
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [activeChannelTab, setActiveChannelTab] = useState<string>('ALL'); // 'ALL' | '1' | '2' | '3' | '4'
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [clientDropdownOpen, setClientDropdownOpen] = useState<boolean>(false);
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const clientDropdownRef = useRef<HTMLDivElement>(null);

  const [batchStatusFilter, setBatchStatusFilter] = useState<string>('3');
  const [batchTypeFilter, setBatchTypeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Data & Selection State
  const [batches, setBatches] = useState<BatchOrderItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedBatchIds, setSelectedBatchIds] = useState<number[]>([]);
  const [filterRowType, setFilterRowType] = useState<'ALL' | 'PASS' | 'FAIL' | 'WARN'>('ALL');

  // Sync / Async Download States
  const [isDownloadingSync, setIsDownloadingSync] = useState<boolean>(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  // Single count download handler
  const handleDownloadSingleCount = async (
    batchId: number,
    type: 'ALL' | 'PASS' | 'WARN' | 'FAIL',
    batchNo?: string,
    keySuffix?: string
  ) => {
    const key = `${batchId}_${keySuffix || type}`;
    setDownloadingKey(key);
    console.group(
      '%c📊 [ORDER DETAIL REPORT] Single Count Download Clicked',
      'color: #3b82f6; font-weight: bold; font-size: 13px;'
    );
    console.log('Batch ID:', batchId);
    console.log('Batch No:', batchNo);
    console.log('Filter Count Type:', type);
    console.log('Key Suffix:', keySuffix);
    console.groupEnd();

    try {
      await batchOrderService.downloadBatchOrders(batchId, type, batchNo);
      toast.success(
        `Downloaded ${keySuffix === 'PASS_WARN' ? 'Pass & Warning' : type} orders for batch ${batchNo || batchId}`
      );
    } catch (err: any) {
      console.error('Failed to download batch orders:', err);
      toast.error(err?.message || 'Failed to download batch file');
    } finally {
      setDownloadingKey(null);
    }
  };

  // Original uploaded batch file download handler
  const handleDownloadOriginalFile = async (batchId: number, batchNo?: string) => {
    const key = `${batchId}_ORIGINAL`;
    setDownloadingKey(key);
    try {
      await batchOrderService.downloadOriginalBatchFile(batchId, batchNo);
      toast.success(`Downloaded original file for batch ${batchNo || batchId}`);
    } catch (err: any) {
      console.error('Failed to download original batch file:', err);
      let msg = err?.message || 'Failed to download original file';
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message || parsed?.error) {
            msg = parsed.message || parsed.error;
          }
        } catch {
          // ignore non-JSON blob error
        }
      } else if (err?.response?.data?.message) {
        msg = err.response.data.message;
      }
      toast.error(msg);
    } finally {
      setDownloadingKey(null);
    }
  };
  const [asyncExportJobId, setAsyncExportJobId] = useState<string | null>(null);
  const [showAsyncModal, setShowAsyncModal] = useState<boolean>(false);

  // Dynamic Clients from API
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);

  // Fetch Clients list from /client API on mount
  useEffect(() => {
    let isMounted = true;
    const fetchClients = async () => {
      setLoadingClients(true);
      try {
        const clientList = await invoiceGroupService.getClients();
        if (isMounted && Array.isArray(clientList)) {
          const sorted = [...clientList].sort((a, b) =>
            (a.clientName || a.clientCode || '').localeCompare(b.clientName || b.clientCode || '')
          );
          setClients(sorted);
        }
      } catch (err) {
        console.error('Failed to load clients list from /client API:', err);
      } finally {
        if (isMounted) setLoadingClients(false);
      }
    };
    fetchClients();
    return () => {
      isMounted = false;
    };
  }, []);

  // Client Options for Dropdown (All Clients + dynamically loaded from Client API)
  const clientOptions = useMemo(() => {
    const allOption = { id: 'ALL', name: 'All Clients', code: '' };
    const apiOptions = clients.map((c) => ({
      id: String(c.id),
      name: c.clientName || c.clientCode || `Client #${c.id}`,
      code: c.clientCode || '',
    }));
    return [allOption, ...apiOptions];
  }, [clients]);

  // Filtered client options based on dropdown search input
  const filteredClientOptions = useMemo(() => {
    if (!clientSearchQuery.trim()) return clientOptions;
    const q = clientSearchQuery.toLowerCase().trim();
    return clientOptions.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.code && c.code.toLowerCase().includes(q)) ||
        (c.id !== 'ALL' && c.id.includes(q))
    );
  }, [clientOptions, clientSearchQuery]);

  // Close client dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(event.target as Node)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Fetch Batch List
  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const sourceId = activeChannelTab === 'ALL' ? undefined : Number(activeChannelTab);
      const clientId = selectedClientId === 'ALL' ? undefined : Number(selectedClientId);
      const batchStatus = batchStatusFilter === 'ALL' ? undefined : Number(batchStatusFilter);
      const batchType = batchTypeFilter === 'ALL' ? undefined : Number(batchTypeFilter);

      const res = await batchOrderService.getBatchList({
        startDate,
        endDate,
        sourceId,
        clientId,
        batchStatus,
        batchType,
      });

      const list = Array.isArray(res) ? res : [];
      // Sort in ASC order by batchId
      list.sort((a, b) => {
        const aId = Number(a.batchId ?? a.id ?? 0);
        const bId = Number(b.batchId ?? b.id ?? 0);
        return aId - bId;
      });
      setBatches(list);
    } catch (err: any) {
      console.error('Error fetching batch list for report:', err);
      toast.error('Failed to load batch list report.');
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, activeChannelTab, selectedClientId, batchStatusFilter, batchTypeFilter]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  // Track if any filter differs from default (today's date, ALL channels, etc.)
  const isFiltered = useMemo(() => {
    return Boolean(
      (startDate && startDate !== todayStr) ||
      (endDate && endDate !== todayStr) ||
      activeChannelTab !== 'ALL' ||
      selectedClientId !== 'ALL' ||
      batchStatusFilter !== '3' ||
      batchTypeFilter !== 'ALL' ||
      searchQuery.trim()
    );
  }, [
    startDate,
    endDate,
    activeChannelTab,
    selectedClientId,
    batchStatusFilter,
    batchTypeFilter,
    searchQuery,
    todayStr,
  ]);

  // Reset all filters back to current date default
  const handleResetFilters = () => {
    setStartDate(todayStr);
    setEndDate(todayStr);
    setActiveChannelTab('ALL');
    setSelectedClientId('ALL');
    setBatchStatusFilter('3');
    setBatchTypeFilter('ALL');
    setSearchQuery('');
    setSelectedBatchIds([]);
  };

  // Filtered Batches based on status and client-side search query (sorted ASC by batchId)
  const filteredBatches = useMemo(() => {
    let result = batches;
    if (batchStatusFilter !== 'ALL') {
      result = result.filter(
        (b) =>
          b.batchStatus === undefined ||
          b.batchStatus === null ||
          Number(b.batchStatus) === Number(batchStatusFilter)
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (b) =>
          (b.batchNo && b.batchNo.toLowerCase().includes(q)) ||
          (b.clientName && b.clientName.toLowerCase().includes(q)) ||
          (b.clientCode && b.clientCode.toLowerCase().includes(q)) ||
          (b.programName && b.programName.toLowerCase().includes(q)) ||
          (b.businessUnitName && b.businessUnitName.toLowerCase().includes(q)) ||
          String(b.batchId || b.id || '').includes(q)
      );
    }
    return [...result].sort((a, b) => {
      const aId = Number(a.batchId ?? a.id ?? 0);
      const bId = Number(b.batchId ?? b.id ?? 0);
      return aId - bId;
    });
  }, [batches, batchStatusFilter, searchQuery]);

  // Table Footer Totals for ALL, PASS, WARN, FAIL
  const footerTotals = useMemo(() => {
    return filteredBatches.reduce(
      (acc, batch) => {
        const total = batch.totalOrderCount ?? batch.totalRecords ?? batch.totalRows ?? 0;
        const pass = batch.passCount ?? batch.passedCount ?? batch.passRows ?? 0;
        const warn = batch.warningCount ?? batch.warnCount ?? batch.warningRows ?? 0;
        const fail = batch.failCount ?? batch.failedCount ?? batch.failedRows ?? 0;

        acc.total += Number(total) || 0;
        acc.pass += Number(pass) || 0;
        acc.warn += Number(warn) || 0;
        acc.fail += Number(fail) || 0;
        return acc;
      },
      { total: 0, pass: 0, warn: 0, fail: 0 }
    );
  }, [filteredBatches]);

  // Checkbox Handlers
  const isAllSelected = useMemo(() => {
    if (filteredBatches.length === 0) return false;
    return filteredBatches.every((b) => selectedBatchIds.includes(b.id || b.batchId || 0));
  }, [filteredBatches, selectedBatchIds]);

  const toggleSelectAll = () => {
    if (isAllSelected) {
      const pageIds = new Set(filteredBatches.map((b) => b.id || b.batchId || 0));
      setSelectedBatchIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const newSelected = new Set([
        ...selectedBatchIds,
        ...filteredBatches.map((b) => b.id || b.batchId || 0).filter(Boolean),
      ]);
      setSelectedBatchIds(Array.from(newSelected));
    }
  };

  const toggleSelectBatch = (id: number) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Synchronous Excel Download Trigger
  const handleSynchronousDownload = async () => {
    if (selectedBatchIds.length === 0) {
      toast.error('Please select at least one order batch from the table.');
      return;
    }

    setIsDownloadingSync(true);
    console.group(
      '%c📊 [ORDER DETAIL REPORT] Bulk Download Selected Clicked',
      'color: #3b82f6; font-weight: bold; font-size: 13px;'
    );
    console.log('Selected Batches count:', selectedBatchIds.length);
    console.log('Selected Batch IDs:', selectedBatchIds);
    console.log('Filter Row Type:', filterRowType);
    console.groupEnd();

    try {
      await batchOrderService.downloadMultipleBatches(selectedBatchIds, filterRowType);
      toast.success(`Successfully downloaded ${selectedBatchIds.length} selected batch report(s).`);
    } catch (err: any) {
      console.error('Synchronous download error:', err);
      toast.error('Failed to download batch report Excel file.');
    } finally {
      setIsDownloadingSync(false);
    }
  };

  // Asynchronous Export Job Trigger
  const handleAsyncExport = async () => {
    if (selectedBatchIds.length === 0) {
      toast.error('Please select at least one order batch to export.');
      return;
    }

    console.group(
      '%c📊 [ORDER DETAIL REPORT] Order Details Report Download (Async Export) Clicked',
      'color: #3b82f6; font-weight: bold; font-size: 13px;'
    );
    console.log('Selected Batches count:', selectedBatchIds.length);
    console.log('Selected Batch IDs:', selectedBatchIds);
    console.log('Export Type:', 'PASS');
    console.groupEnd();

    try {
      const res = await batchOrderService.initiateExportJob(selectedBatchIds, 'PASS');
      const data = res?.data || res;
      const jobId = data?.jobId;

      if (!jobId) {
        throw new Error(res?.message || 'Failed to initiate export job.');
      }

      setAsyncExportJobId(jobId);
      setShowAsyncModal(true);
    } catch (err: any) {
      console.error('Async export initiation error:', err);
      toast.error(err.message || 'Failed to initiate large dataset export job.');
    }
  };

  const formatBatchDate = (raw?: string | null): string | null => {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const [datePart] = trimmed.split(/[T ]/);
    const dateSegments = datePart?.split('-');
    if (dateSegments?.length === 3) {
      const [yyyy, mm, dd] = dateSegments.map(Number);
      const months = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
      ];
      if (yyyy && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        return `${String(dd).padStart(2, '0')} ${months[mm - 1]} ${yyyy}`;
      }
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    return trimmed;
  };

  // Helper Enums Mapping
  const getChannelBadge = (sourceId?: number) => {
    switch (sourceId) {
      case 1:
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50">
            EXCEL
          </span>
        );
      case 2:
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-xs font-bold text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-200 dark:border-purple-900/50">
            API
          </span>
        );
      case 3:
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/50">
            B2B
          </span>
        );
      case 4:
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50">
            MANUAL / ADHOC
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            UNKNOWN ({sourceId ?? 'N/A'})
          </span>
        );
    }
  };

  const getStatusBadge = (status?: number) => {
    switch (status) {
      case 1:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Clock className="h-3 w-3" /> RECEIVED
          </span>
        );
      case 2:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
            <CheckCircle2 className="h-3 w-3" /> VALIDATED
          </span>
        );
      case 3:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" /> SUBMITTED
          </span>
        );
      case 4:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800 dark:bg-red-950/80 dark:text-red-300">
            <AlertCircle className="h-3 w-3" /> FAILED
          </span>
        );
      case 5:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300">
            <MoveRight className="h-3 w-3" /> MOVED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            {status ?? 'N/A'}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Container Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5">
        {/* Channel Filter Tabs with Refresh Button at the End */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-4">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
            {[
              { id: 'ALL', label: 'All Channels' },
              { id: '1', label: 'Excel Uploads' },
              { id: '2', label: 'API Ingestion' },
            ].map((tab) => {
              const isActive = activeChannelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveChannelTab(tab.id)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isFiltered && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 transition-all cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset to Today</span>
              </button>
            )}

            <button
              type="button"
              onClick={fetchBatches}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-all cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/60 dark:border-slate-800">
          {/* Start Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
              Start Date
            </label>
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
              End Date
            </label>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Single Select Search & Select Client Filter */}
          <div className="relative" ref={clientDropdownRef}>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
              Client Filter
            </label>
            <button
              type="button"
              onClick={() => setClientDropdownOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white hover:bg-slate-50 transition-colors"
            >
              <span className="truncate">
                {clientOptions.find((c) => c.id === selectedClientId)?.name || 'All Clients'}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${clientDropdownOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {/* Search and Select Dropdown Menu Panel */}
            {clientDropdownOpen && (
              <div className="absolute left-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-1.5 animate-in fade-in zoom-in-95 duration-150">
                {/* Search Input Field */}
                <div className="relative p-1">
                  <Search className="absolute left-3 top-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search client..."
                    value={clientSearchQuery}
                    onChange={(e) => setClientSearchQuery(e.target.value)}
                    autoFocus
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                {/* Options List */}
                <div className="max-h-52 overflow-y-auto space-y-0.5 scrollbar-thin">
                  {loadingClients && clients.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                      <span>Loading clients...</span>
                    </div>
                  ) : filteredClientOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400 font-medium">
                      No matching clients found
                    </div>
                  ) : (
                    filteredClientOptions.map((c) => {
                      const isSelected = selectedClientId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedClientId(c.id);
                            setClientSearchQuery('');
                            setClientDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-left transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/80 dark:text-blue-400 font-bold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate min-w-0">
                            <span className="truncate">{c.name}</span>
                            {c.code && c.code !== c.name && (
                              <span className="text-[10px] text-slate-400 font-mono font-normal shrink-0">
                                ({c.code})
                              </span>
                            )}
                          </div>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400 ml-1" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Batch Status Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
              Status
            </label>
            <select
              value={batchStatusFilter}
              onChange={(e) => setBatchStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="1">1 - RECEIVED</option>
              <option value="2">2 - VALIDATED</option>
              <option value="3">3 - SUBMITTED</option>
              <option value="4">4 - FAILED</option>
              <option value="5">5 - MOVED</option>
            </select>
          </div>

          {/* Batch Type Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
              Batch Type
            </label>
            <select
              value={batchTypeFilter}
              onChange={(e) => setBatchTypeFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All Types</option>
              <option value="1">1 - NORMAL</option>
              <option value="2">2 - RESHIP</option>
            </select>
          </div>

          {/* Search Box */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Batch No, Client..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Multi-Select Action Header Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-blue-50/70 dark:bg-blue-950/40 p-3.5 rounded-xl border border-blue-200/70 dark:border-blue-900/60">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200 hover:opacity-80 transition-opacity"
            >
              {isAllSelected ? (
                <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              <span>
                {selectedBatchIds.length > 0
                  ? `${selectedBatchIds.length} Batches Selected`
                  : 'Select All Visible'}
              </span>
            </button>

            {selectedBatchIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedBatchIds([])}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 underline hover:text-blue-800"
              >
                Clear Selection
              </button>
            )}
          </div>

          {/* Download Action Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-bold text-slate-500">Row Type:</span>
              <select
                value={filterRowType}
                onChange={(e) => setFilterRowType(e.target.value as any)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
              >
                <option value="ALL">ALL (All lines)</option>
                <option value="PASS">PASS (Valid orders)</option>
                <option value="FAIL">FAIL (Failed orders)</option>
                <option value="WARN">WARN (Warning orders)</option>
              </select>
            </div>

            {/* Sync Download Button */}
            <button
              type="button"
              onClick={handleSynchronousDownload}
              disabled={selectedBatchIds.length === 0 || isDownloadingSync}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition-all"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isDownloadingSync ? 'Downloading...' : 'Download Selected'}</span>
            </button>

            {/* Async ERP Export Button */}
            <button
              type="button"
              onClick={handleAsyncExport}
              disabled={selectedBatchIds.length === 0}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-all"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Order Details Report Download</span>
            </button>
          </div>
        </div>

        {/* Batch Data Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleSelectAll}
                    className="rounded-md border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700"
                  />
                </th>
                <th className="px-4 py-3">Client Code</th>
                <th className="px-4 py-3">Client Name</th>
                <th className="px-4 py-3 whitespace-nowrap">Batch Date</th>
                <th className="px-4 py-3">Program Name</th>
                <th className="px-4 py-3">Batch No / ID</th>
                {/* <th className="px-4 py-3">Business Unit</th> */}
                <th className="px-4 py-3">Channel</th>
                <th className="px-3 py-3 text-center">ALL</th>
                <th className="px-3 py-3 text-center">Pass</th>
                <th className="px-3 py-3 text-center">Warn</th>
                {/* <th className="px-3 py-3 text-center">Pass & Warning</th> */}
                <th className="px-3 py-3 text-center">Fail</th>
                {/* <th className="px-4 py-3 text-center">Type</th> */}
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-3 py-3 text-center">Original File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                      <span className="font-semibold text-xs">
                        Loading order batch report data...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileText className="h-8 w-8 text-slate-300" />
                      <span className="font-bold text-sm text-slate-700 dark:text-slate-300">
                        No order batches found
                      </span>
                      <span className="text-xs text-slate-400">
                        Try adjusting date range or channel filters above
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch, idx) => {
                  const bId = Number(batch.batchId || batch.id || idx);
                  const isSelected = selectedBatchIds.includes(bId);

                  const totalCount =
                    batch.totalOrderCount ?? batch.totalRecords ?? batch.totalRows ?? 0;
                  const passCount = batch.passCount ?? batch.passedCount ?? batch.passRows ?? 0;
                  const warnCount = batch.warningCount ?? batch.warnCount ?? batch.warningRows ?? 0;
                  const passWarnCount = passCount + warnCount;
                  const failCount = batch.failCount ?? batch.failedCount ?? batch.failedRows ?? 0;

                  return (
                    <tr
                      key={bId}
                      className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 ${
                        isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      {/* Checkbox Selection */}
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectBatch(bId)}
                          className="rounded-md border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700"
                        />
                      </td>

                      {/* 1st: Client Code */}
                      <td className="px-4 py-3 font-mono">
                        {batch.clientCode ? (
                          <span className="inline-block text-[11px] font-bold font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {batch.clientCode}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">-</span>
                        )}
                      </td>

                      {/* 2nd: Client Name */}
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                        {batch.clientName || `Client #${batch.clientId ?? '-'}`}
                      </td>

                      {/* 3rd: Batch Date (next to Client Name) */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {(() => {
                          const dateStr = formatBatchDate(
                            batch.uploadedAt || batch.createdAt || batch.orderDate
                          );
                          if (!dateStr) {
                            return <span className="text-slate-400 italic text-[11px]">-</span>;
                          }
                          return (
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {dateStr}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Program Name */}
                      <td className="px-4 py-3">
                        {batch.programName ? (
                          <span className="inline-flex items-center text-xs font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 px-2.5 py-0.5 rounded-md border border-violet-200 dark:border-violet-800/60 shadow-2xs">
                            {batch.programName}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">-</span>
                        )}
                      </td>

                      {/* Batch No & ID */}
                      <td className="px-4 py-3 font-mono">
                        <span className="font-bold text-blue-700 dark:text-blue-400 block">
                          {batch.batchNo || `BATCH-#${bId}`}
                        </span>
                        {(batch.batchId || batch.id) && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                            ID: {batch.batchId || batch.id}
                          </span>
                        )}
                      </td>

                      {/* Commented: Business Unit */}
                      {/* <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {batch.businessUnitName || `BU #${batch.businessUnitId ?? '-'}`}
                      </td> */}

                      {/* 3rd: Channel */}
                      <td className="px-4 py-3">{getChannelBadge(batch.sourceId)}</td>

                      {/* 4th: ALL (totalOrderCount) with download */}
                      <td className="px-3 py-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 font-mono">
                          <span className="font-bold text-xs text-slate-800 dark:text-slate-200 min-w-[20px] text-right">
                            {totalCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleCount(bId, 'ALL', batch.batchNo)}
                            disabled={totalCount === 0 || downloadingKey === `${bId}_ALL`}
                            title={`Download ALL (${totalCount}) orders`}
                            className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            {downloadingKey === `${bId}_ALL` ? (
                              <RefreshCw className="h-3 w-3 animate-spin text-blue-600" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 5th: Pass (passCount) with download */}
                      <td className="px-3 py-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 font-mono">
                          <span className="font-bold text-xs text-emerald-700 dark:text-emerald-300 min-w-[20px] text-right">
                            {passCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleCount(bId, 'PASS', batch.batchNo)}
                            disabled={passCount === 0 || downloadingKey === `${bId}_PASS`}
                            title={`Download PASS (${passCount}) orders`}
                            className="p-1 rounded text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100 dark:text-emerald-400 dark:hover:bg-emerald-900/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            {downloadingKey === `${bId}_PASS` ? (
                              <RefreshCw className="h-3 w-3 animate-spin text-emerald-600" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 6th: Warn (warningCount) with download */}
                      <td className="px-3 py-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 font-mono">
                          <span className="font-bold text-xs text-amber-700 dark:text-amber-300 min-w-[20px] text-right">
                            {warnCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleCount(bId, 'WARN', batch.batchNo)}
                            disabled={warnCount === 0 || downloadingKey === `${bId}_WARN`}
                            title={`Download WARN (${warnCount}) orders`}
                            className="p-1 rounded text-amber-600 hover:text-amber-800 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            {downloadingKey === `${bId}_WARN` ? (
                              <RefreshCw className="h-3 w-3 animate-spin text-amber-600" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Pass & Warning column commented out */}
                      {/* <td className="px-3 py-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 font-mono">
                          <span className="font-bold text-xs text-indigo-700 dark:text-indigo-300 min-w-[20px] text-right">
                            {passWarnCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleCount(bId, 'PASS', batch.batchNo, 'PASS_WARN')}
                            disabled={passWarnCount === 0 || downloadingKey === `${bId}_PASS_WARN`}
                            title={`Download Pass & Warning (${passWarnCount}) orders`}
                            className="p-1 rounded text-indigo-600 hover:text-indigo-800 hover:bg-indigo-100 dark:text-indigo-400 dark:hover:bg-indigo-900/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            {downloadingKey === `${bId}_PASS_WARN` ? (
                              <RefreshCw className="h-3 w-3 animate-spin text-indigo-600" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td> */}

                      {/* 6th/8th: Fail (failCount) with download */}
                      <td className="px-3 py-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 font-mono">
                          <span className="font-bold text-xs text-rose-700 dark:text-rose-300 min-w-[20px] text-right">
                            {failCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleCount(bId, 'FAIL', batch.batchNo)}
                            disabled={failCount === 0 || downloadingKey === `${bId}_FAIL`}
                            title={`Download FAIL (${failCount}) orders`}
                            className="p-1 rounded text-rose-600 hover:text-rose-800 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-900/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            {downloadingKey === `${bId}_FAIL` ? (
                              <RefreshCw className="h-3 w-3 animate-spin text-rose-600" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Commented: Type */}
                      {/* <td className="px-4 py-3 text-center">
                        <span className="font-semibold text-slate-600 dark:text-slate-400 text-[11px]">
                          {batch.batchType === 2 ? 'RESHIP' : 'NORMAL'}
                        </span>
                      </td> */}

                      {/* 7th/9th: Status */}
                      <td className="px-4 py-3 text-center">{getStatusBadge(batch.batchStatus)}</td>

                      {/* Original File Download Link */}
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDownloadOriginalFile(bId, batch.batchNo)}
                          disabled={!bId || downloadingKey === `${bId}_ORIGINAL`}
                          title={`Download original file for batch ${batch.batchNo || bId}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/60 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {downloadingKey === `${bId}_ORIGINAL` ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )}
                          <span>Download</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredBatches.length > 0 && (
              <tfoot className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/80 font-bold">
                <tr>
                  <td
                    colSpan={7}
                    className="py-3 px-4 text-right text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 font-extrabold"
                  >
                    Total:
                  </td>

                  {/* ALL Total */}
                  <td className="px-3 py-3 text-center">
                    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-700/80 border border-slate-300 dark:border-slate-600 font-mono shadow-2xs">
                      <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                        {footerTotals.total.toLocaleString()}
                      </span>
                    </div>
                  </td>

                  {/* PASS Total */}
                  <td className="px-3 py-3 text-center">
                    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-emerald-100/90 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 font-mono shadow-2xs">
                      <span className="font-extrabold text-xs text-emerald-800 dark:text-emerald-300">
                        {footerTotals.pass.toLocaleString()}
                      </span>
                    </div>
                  </td>

                  {/* WARN Total */}
                  <td className="px-3 py-3 text-center">
                    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-amber-100/90 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800 font-mono shadow-2xs">
                      <span className="font-extrabold text-xs text-amber-800 dark:text-amber-300">
                        {footerTotals.warn.toLocaleString()}
                      </span>
                    </div>
                  </td>

                  {/* FAIL Total */}
                  <td className="px-3 py-3 text-center">
                    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-rose-100/90 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 font-mono shadow-2xs">
                      <span className="font-extrabold text-xs text-rose-800 dark:text-rose-300">
                        {footerTotals.fail.toLocaleString()}
                      </span>
                    </div>
                  </td>

                  {/* Status column */}
                  <td className="px-4 py-3 text-center text-slate-400 font-mono text-xs">-</td>
                  {/* Original File column */}
                  <td className="px-3 py-3 text-center text-slate-400 font-mono text-xs">-</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Async Export Progress Modal */}
      <ExportProgressModal
        isOpen={showAsyncModal}
        onClose={() => setShowAsyncModal(false)}
        jobId={asyncExportJobId}
        batchCount={selectedBatchIds.length}
        filterType="PASS"
      />
    </div>
  );
};
