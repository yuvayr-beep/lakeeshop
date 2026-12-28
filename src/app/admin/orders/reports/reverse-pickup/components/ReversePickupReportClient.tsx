'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RotateCcw,
  Search,
  RefreshCw,
  Loader2,
  Building2,
  Package,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  X,
  MapPin,
  AlertCircle,
  Eye,
  IndianRupee,
  Phone,
  Box,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  reversePickupReportService,
  ReversePickupReportItem,
} from '@/services/reversePickupReport.service';

const formatCurrencyInr = (value: number | string | undefined | null): string => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '-';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
};

const cleanStr = (val: unknown): string => {
  if (val === undefined || val === null) return '';
  return String(val).trim();
};

export function ReversePickupReportClient() {
  const [records, setRecords] = useState<ReversePickupReportItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportingDelhivery, setExportingDelhivery] = useState<boolean>(false);
  const [exportingBluedart, setExportingBluedart] = useState<boolean>(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [selectedComplaint, setSelectedComplaint] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Copy & Detail Modal
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<ReversePickupReportItem | null>(null);

  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const fetchPreview = useCallback(async (showToast = false) => {
    setLoading(true);
    try {
      const data = await reversePickupReportService.getPreview();
      setRecords(data || []);
      setCurrentPage(1);
      if (showToast) {
        if (!data || data.length === 0) {
          toast.info('No reverse pickup records found.');
        } else {
          toast.success(`Loaded ${data.length} reverse pickup record${data.length > 1 ? 's' : ''}.`);
        }
      }
    } catch (err: any) {
      console.error('Failed to fetch reverse pickup report preview:', err);
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to fetch reverse pickup report preview';
      toast.error(msg);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPreview(false);
  }, [fetchPreview]);

  // Dynamic Filter Options
  const clientOptions = useMemo(() => {
    return Array.from(
      new Set(records.map((r) => cleanStr(r.CLIENT)).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const complaintOptions = useMemo(() => {
    return Array.from(
      new Set(records.map((r) => cleanStr(r.COMPLAINT)).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const statusOptions = useMemo(() => {
    const vals = Array.from(new Set(records.map((r) => cleanStr(r.Status))));
    return vals.sort((a, b) => a.localeCompare(b));
  }, [records]);

  // Filtered Records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return records.filter((item) => {
      if (selectedClient !== 'ALL' && cleanStr(item.CLIENT) !== selectedClient) {
        return false;
      }
      if (selectedComplaint !== 'ALL' && cleanStr(item.COMPLAINT) !== selectedComplaint) {
        return false;
      }
      if (selectedStatus !== 'ALL') {
        const itemStatus = cleanStr(item.Status);
        if (selectedStatus === '__BLANK__' ? itemStatus !== '' : itemStatus !== selectedStatus) {
          return false;
        }
      }

      if (!q) return true;
      const searchable = [
        item['Ticket Number'],
        item['ORDER NUMBER'],
        item['EXECUTION REF NO'],
        item['RVP Awb #'],
        item.CLIENT,
        item['COMPLAINT BY'],
        item.NAME,
        item.PHONE,
        item.CITY,
        item.PIN,
        item.ADDRESS,
        item.PRODUCT,
        item.COMPLAINT,
        item.DETAILS,
        item.Status,
        item.MODE,
        item.Remarks,
      ]
        .filter((v) => v !== undefined && v !== null)
        .join(' ')
        .toLowerCase();

      return searchable.includes(q);
    });
  }, [records, searchQuery, selectedClient, selectedComplaint, selectedStatus]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedClient, selectedComplaint, selectedStatus]);

  // Summary Stats
  const stats = useMemo(() => {
    const totalRecords = filteredRecords.length;
    const totalQty = filteredRecords.reduce((sum, r) => sum + (Number(r.QTY) || 0), 0);
    const totalInvoicePrice = filteredRecords.reduce(
      (sum, r) => sum + (Number(r['INVOICE PRICE']) || 0),
      0
    );
    const uniqueClients = new Set(
      filteredRecords.map((r) => cleanStr(r.CLIENT)).filter(Boolean)
    ).size;
    const uniqueComplaints = new Set(
      filteredRecords.map((r) => cleanStr(r.COMPLAINT)).filter(Boolean)
    ).size;

    return {
      totalRecords,
      totalQty,
      totalInvoicePrice,
      uniqueClients,
      uniqueComplaints,
    };
  }, [filteredRecords]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  const triggerReportDownload = async (
    fetcher: () => Promise<{ blob: Blob; fileName: string }>,
    setBusy: React.Dispatch<React.SetStateAction<boolean>>,
    label: string
  ) => {
    setBusy(true);
    const toastId = toast.loading(`Downloading ${label} Excel report...`);
    try {
      const { blob, fileName } = await fetcher();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
      toast.success(`Downloaded ${fileName}`, { id: toastId });
    } catch (err: any) {
      console.error(`Failed to download ${label} Excel:`, err);
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        `Failed to download ${label} Excel report`;
      toast.error(msg, { id: toastId });
    } finally {
      setBusy(false);
    }
  };

  // Excel Download (GET /order/execution/reverse-pickup/report/excel)
  const handleExportExcel = () =>
    triggerReportDownload(
      () => reversePickupReportService.downloadExcel(),
      setExporting,
      'Reverse Pickup'
    );

  // Delhivery Excel Download (GET /order/execution/reverse-pickup/report/delhivery/excel)
  const handleExportDelhiveryExcel = () =>
    triggerReportDownload(
      () => reversePickupReportService.downloadDelhiveryExcel(),
      setExportingDelhivery,
      'Delivery'
    );

  // Bluedart Excel Download (GET /order/execution/reverse-pickup/report/bluedart/excel)
  const handleExportBluedartExcel = () =>
    triggerReportDownload(
      () => reversePickupReportService.downloadBluedartExcel(),
      setExportingBluedart,
      'Bluedart'
    );

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedClient('ALL');
    setSelectedComplaint('ALL');
    setSelectedStatus('ALL');
    setCurrentPage(1);
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedClient !== 'ALL' ||
    selectedComplaint !== 'ALL' ||
    selectedStatus !== 'ALL';

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-4">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Reverse Pickup
              </h3>
            </div>

            {/* Stats 1: Pickups */}
            <div className="flex items-center gap-1.5 shrink-0">
              <RotateCcw size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Pickups:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalRecords.toLocaleString('en-IN')}{' '}
                {hasActiveFilters && (
                  <span className="text-[11px] font-normal text-slate-400">
                    (of {records.length.toLocaleString('en-IN')})
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Total Qty */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Qty:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.totalQty.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Invoice Value */}
            <div className="flex items-center gap-1.5 shrink-0">
              <IndianRupee size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Invoice Value:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {formatCurrencyInr(stats.totalInvoicePrice)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 4: Clients */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-teal-600 dark:text-teal-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Clients:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.uniqueClients}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 5: Complaints */}
            <div className="flex items-center gap-1.5 shrink-0">
              <AlertCircle size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Complaints:</span>
              <span className="font-bold text-violet-600 dark:text-violet-400">
                {stats.uniqueComplaints}
              </span>
            </div>

            {hasActiveFilters && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>

          {/* Delivery & Bluedart Excel Download Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportDelhiveryExcel}
              disabled={exportingDelhivery || loading}
              className="flex items-center gap-1.5 h-8 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap cursor-pointer"
              title="Download Delivery (Delhivery) Excel Report"
            >
              {exportingDelhivery ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Download size={13} />
              )}
              Delivery
            </button>

            <button
              type="button"
              onClick={handleExportBluedartExcel}
              disabled={exportingBluedart || loading}
              className="flex items-center gap-1.5 h-8 px-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap cursor-pointer"
              title="Download Bluedart Excel Report"
            >
              {exportingBluedart ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Download size={13} />
              )}
              Bluedart
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          {/* 1. Search Input */}
          <div className="space-y-1.5 lg:col-span-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Search Ticket / Order / Ref / Customer
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ticket No, Order No, ZK..., AWB, Phone, City..."
                className="w-full h-10 pl-9 pr-9 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* 2. Client Filter */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2. Select Client
            </label>
            <select
              value={selectedClient}
              onChange={(e) => setSelectedClient(e.target.value)}
              className="w-full h-10 px-3 text-xs font-semibold bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All Clients ({clientOptions.length})</option>
              {clientOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Complaint Filter */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              3. Complaint
            </label>
            <select
              value={selectedComplaint}
              onChange={(e) => setSelectedComplaint(e.target.value)}
              className="w-full h-10 px-3 text-xs font-semibold bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All Complaints ({complaintOptions.length})</option>
              {complaintOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Status Filter */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              4. Status
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full h-10 px-3 text-xs font-semibold bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All Statuses</option>
              {statusOptions.map((s) => (
                <option key={s || '__BLANK__'} value={s || '__BLANK__'}>
                  {s || 'Pending / Blank'}
                </option>
              ))}
            </select>
          </div>

          {/* 5. Refresh & Export Excel Actions */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-transparent select-none hidden lg:block">
              Actions
            </label>
            <div className="flex items-center gap-1.5 h-10">
              <button
                type="button"
                onClick={() => fetchPreview(true)}
                disabled={loading}
                className="flex items-center justify-center h-10 w-10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-all shadow-2xs shrink-0 cursor-pointer disabled:opacity-50"
                title="Refresh Report Data"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin text-blue-600' : ''} />
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exporting || loading}
                className="flex-1 flex items-center justify-center gap-1.5 h-10 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap cursor-pointer"
              >
                {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {filteredRecords.length.toLocaleString('en-IN')}
            </span>
            <span>records</span>
            {hasActiveFilters && (
              <span className="text-[11px] text-slate-400">
                (filtered from {records.length.toLocaleString('en-IN')})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {[10, 25, 50, 100].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1250px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                <th className="py-3 px-3 text-center w-10">#</th>
                <th className="py-3 px-3">Ticket / Date</th>
                <th className="py-3 px-3">Order &amp; Exec Ref</th>
                <th className="py-3 px-3">Client &amp; Complaint By</th>
                <th className="py-3 px-3">Customer &amp; Address</th>
                <th className="py-3 px-3">Product / Qty / Price</th>
                <th className="py-3 px-3">Dims &amp; Wt</th>
                <th className="py-3 px-3">Complaint &amp; Details</th>
                <th className="py-3 px-3">RVP AWB / Status</th>
                <th className="py-3 px-3 text-center w-16">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    <Loader2 className="mx-auto mb-2 h-7 w-7 animate-spin text-orange-600" />
                    <span className="font-medium">Loading reverse pickup report preview...</span>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-400">
                    <RotateCcw className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="font-bold text-slate-600 dark:text-slate-300">
                      No reverse pickup records found
                    </p>
                    <p className="text-[11px] mt-0.5">
                      {hasActiveFilters
                        ? 'Try clearing your search or dropdown filters.'
                        : 'Click Refresh to reload records from the server.'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((item, idx) => {
                  const rowNum = (currentPage - 1) * pageSize + idx + 1;
                  const ticketNo = cleanStr(item['Ticket Number']);
                  const orderNo = cleanStr(item['ORDER NUMBER']);
                  const execRef = cleanStr(item['EXECUTION REF NO']);
                  const rvpAwb = cleanStr(item['RVP Awb #']);
                  const statusVal = cleanStr(item.Status);
                  const modeVal = cleanStr(item.MODE);
                  const dateVal = cleanStr(item.DATE);

                  return (
                    <tr
                      key={`${ticketNo || execRef || orderNo}-${rowNum}`}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors align-top"
                    >
                      <td className="py-3 px-3 text-center font-semibold text-slate-400">
                        {rowNum}
                      </td>

                      {/* Ticket / Date */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1 font-mono font-bold text-orange-600 dark:text-orange-400">
                          <span>{ticketNo || '-'}</span>
                          {ticketNo && (
                            <button
                              type="button"
                              onClick={() => handleCopy(ticketNo, `tkt_${rowNum}`)}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                              title="Copy Ticket Number"
                            >
                              {copiedKey === `tkt_${rowNum}` ? (
                                <Check size={12} className="text-emerald-600" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          )}
                        </div>
                        {dateVal && (
                          <div className="mt-1 text-[10px] font-mono text-slate-500">
                            Date: {dateVal}
                          </div>
                        )}
                      </td>

                      {/* Order & Exec Ref */}
                      <td className="py-3 px-3 space-y-1">
                        <div className="flex items-center gap-1 font-mono font-semibold text-slate-800 dark:text-slate-200">
                          <span>{orderNo || '-'}</span>
                          {orderNo && (
                            <button
                              type="button"
                              onClick={() => handleCopy(orderNo, `ord_${rowNum}`)}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                              title="Copy Order Number"
                            >
                              {copiedKey === `ord_${rowNum}` ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1 font-mono text-[11px] text-blue-600 dark:text-blue-400">
                          <span>{execRef || '-'}</span>
                          {execRef && (
                            <button
                              type="button"
                              onClick={() => handleCopy(execRef, `exe_${rowNum}`)}
                              className="text-slate-400 hover:text-blue-600 cursor-pointer"
                              title="Copy Execution Ref No"
                            >
                              {copiedKey === `exe_${rowNum}` ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Client & Complaint By */}
                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {cleanStr(item.CLIENT) || '-'}
                        </div>
                        {cleanStr(item['COMPLAINT BY']) && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            By: <span className="font-medium">{cleanStr(item['COMPLAINT BY'])}</span>
                          </div>
                        )}
                      </td>

                      {/* Customer & Address */}
                      <td className="py-3 px-3 max-w-[260px]">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {cleanStr(item.NAME) || '-'}
                        </div>
                        {cleanStr(item.PHONE) && (
                          <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-slate-500">
                            <Phone size={10} />
                            <span>{cleanStr(item.PHONE)}</span>
                          </div>
                        )}
                        <div
                          className="mt-0.5 flex items-start gap-1 text-[11px] text-slate-500 line-clamp-2"
                          title={cleanStr(item.ADDRESS)}
                        >
                          <MapPin size={11} className="mt-0.5 shrink-0 text-slate-400" />
                          <span>
                            {cleanStr(item.ADDRESS)}
                            {cleanStr(item.CITY) || cleanStr(item.PIN)
                              ? ` • ${cleanStr(item.CITY)}${cleanStr(item.PIN) ? ` (${cleanStr(item.PIN)})` : ''}`
                              : ''}
                          </span>
                        </div>
                      </td>

                      {/* Product / Qty / Price */}
                      <td className="py-3 px-3 max-w-[250px]">
                        <div
                          className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-2"
                          title={cleanStr(item.PRODUCT)}
                        >
                          {cleanStr(item.PRODUCT) || '-'}
                        </div>
                        <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-slate-500">
                          <span>
                            Qty: <strong className="text-slate-800 dark:text-slate-200">{item.QTY ?? '-'}</strong>
                          </span>
                          <span>&bull;</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyInr(item['INVOICE PRICE'])}
                          </span>
                        </div>
                      </td>

                      {/* Dimensions & Weight */}
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Box size={11} className="text-slate-400" />
                          <span>
                            {item.L ?? '-'}×{item.B ?? '-'}×{item.H ?? '-'} cm
                          </span>
                        </div>
                        <div className="mt-0.5 text-slate-500">Wt: {item.Wt ?? '-'} g</div>
                      </td>

                      {/* Complaint & Details */}
                      <td className="py-3 px-3 max-w-[230px]">
                        {cleanStr(item.COMPLAINT) ? (
                          <span className="inline-block rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                            {cleanStr(item.COMPLAINT)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                        {cleanStr(item.DETAILS) && (
                          <p
                            className="mt-1 text-[11px] text-slate-500 line-clamp-2"
                            title={cleanStr(item.DETAILS)}
                          >
                            {cleanStr(item.DETAILS)}
                          </p>
                        )}
                      </td>

                      {/* RVP AWB / Mode / Status */}
                      <td className="py-3 px-3 space-y-1">
                        <div>
                          {statusVal ? (
                            <span className="inline-block rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                              {statusVal}
                            </span>
                          ) : (
                            <span className="inline-block rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          AWB: <strong>{rvpAwb || '-'}</strong>
                        </div>
                        {modeVal && (
                          <div className="font-mono text-[10px] text-slate-400">
                            Mode: {modeVal}
                          </div>
                        )}
                      </td>

                      {/* View Details */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedRow(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          title="View all fields"
                        >
                          <Eye size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredRecords.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-4 py-3 text-xs text-slate-600 sm:flex-row dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
            <div>
              Showing{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {(currentPage - 1) * pageSize + 1}
              </strong>{' '}
              to{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {Math.min(currentPage * pageSize, filteredRecords.length)}
              </strong>{' '}
              of{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {filteredRecords.length}
              </strong>{' '}
              records
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Row Detail Modal */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRow(null);
          }}
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
                  <Package size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Reverse Pickup Ticket Details
                  </h3>
                  <p className="font-mono text-xs text-slate-500">
                    {cleanStr(selectedRow['Ticket Number']) || '-'} &bull;{' '}
                    {cleanStr(selectedRow['EXECUTION REF NO']) || '-'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                {Object.entries(selectedRow).map(([key, val]) => (
                  <div
                    key={key}
                    className={`rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40 ${
                      key === 'ADDRESS' || key === 'DETAILS' || key === 'PRODUCT'
                        ? 'sm:col-span-2'
                        : ''
                    }`}
                  >
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {key}
                    </span>
                    <span className="mt-1 block break-words font-medium text-slate-900 dark:text-slate-100">
                      {val !== undefined && val !== null && String(val).trim() !== ''
                        ? key === 'INVOICE PRICE'
                          ? formatCurrencyInr(val)
                          : String(val)
                        : '-'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-xl bg-slate-800 px-5 py-2 text-xs font-bold text-white hover:bg-slate-900 cursor-pointer dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
