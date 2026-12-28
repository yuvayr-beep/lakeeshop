'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RotateCcw,
  RefreshCw,
  FileSpreadsheet,
  Filter,
  Search,
  X,
  Building2,
  Copy,
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Truck,
  MapPin,
  Package,
  IndianRupee,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import {
  returnedReportService,
  ReturnedReportItem,
} from '@/services/returnedReport.service';
import { invoiceGroupService } from '@/services/invoiceGroup.service';
import { ClientItem } from '@/types/invoiceGroup';

// Format Date to YYYY-MM-DD in local time
const formatDateIso = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateDisplay = (dateStr?: string | null): string => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleString('en-US', { month: 'short' });
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return String(dateStr);
  }
};

const formatDateTimeDisplay = (dateTimeStr?: string | null): string => {
  if (!dateTimeStr) return '-';
  try {
    const d = new Date(dateTimeStr);
    if (isNaN(d.getTime())) return String(dateTimeStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleString('en-US', { month: 'short' });
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year} ${hours}:${minutes}`;
  } catch {
    return String(dateTimeStr);
  }
};

const formatShipMode = (mode?: string | number | null): string => {
  if (!mode) return '-';
  const m = String(mode).trim().toUpperCase();
  if (m === '1' || m === 'AIR') return 'AIR';
  if (m === '2' || m === 'SURFACE') return 'SURFACE';
  return m;
};

const formatCurrency = (val?: number | null): string => {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

export function ReturnedReportClient() {
  // Date Filters (default: current date)
  const [dateFrom, setDateFrom] = useState<string>(() => formatDateIso(new Date()));
  const [dateTo, setDateTo] = useState<string>(() => formatDateIso(new Date()));

  // Client dropdown list from master
  const [clientsList, setClientsList] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');

  // Local Table Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedShipMode, setSelectedShipMode] = useState<string>('ALL');
  const [selectedCourier, setSelectedCourier] = useState<string>('ALL');

  // Data & State
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [records, setRecords] = useState<ReturnedReportItem[]>([]);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Load Clients on mount
  useEffect(() => {
    let isMounted = true;
    const loadClients = async () => {
      try {
        const clients = await invoiceGroupService.getClients();
        if (isMounted && Array.isArray(clients)) {
          setClientsList(clients);
        }
      } catch (err) {
        console.warn('Failed to load client master list for returned report:', err);
      }
    };
    loadClients();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch Returned Executions (Status 13)
  const fetchReturnedReport = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      toast.warning('Please select both From Return Date and To Return Date.');
      return;
    }

    setLoading(true);
    try {
      const data = await returnedReportService.getReturnedReport({
        returnDateFrom: dateFrom,
        returnDateTo: dateTo,
        clientId: selectedClientId !== 'ALL' ? selectedClientId : undefined,
      });

      setRecords(data || []);
      setCurrentPage(1);

      if (!data || data.length === 0) {
        toast.info(`No returned executions found between ${dateFrom} and ${dateTo}.`);
      } else {
        toast.success(`Loaded ${data.length} returned execution records.`);
      }
    } catch (err: any) {
      console.error('Failed to fetch returned report:', err);
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Failed to fetch returned report';
      toast.error(msg);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, selectedClientId]);

  // Initial load & reload on filter parameter change
  useEffect(() => {
    fetchReturnedReport();
  }, [fetchReturnedReport]);

  // Date Presets
  const applyDatePreset = (
    preset: 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'last30'
  ) => {
    const now = new Date();
    if (preset === 'today') {
      const today = formatDateIso(now);
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === 'yesterday') {
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      const yestStr = formatDateIso(yest);
      setDateFrom(yestStr);
      setDateTo(yestStr);
    } else if (preset === 'last7') {
      const past = new Date(now);
      past.setDate(now.getDate() - 6);
      setDateFrom(formatDateIso(past));
      setDateTo(formatDateIso(now));
    } else if (preset === 'thisMonth') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(formatDateIso(first));
      setDateTo(formatDateIso(now));
    } else if (preset === 'last30') {
      const past = new Date(now);
      past.setDate(now.getDate() - 29);
      setDateFrom(formatDateIso(past));
      setDateTo(formatDateIso(now));
    }
  };

  // Ship Mode Options from data
  const shipModeOptions = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      const m = formatShipMode(r.shipMode);
      if (m && m !== '-') set.add(m);
    });
    return Array.from(set).sort();
  }, [records]);

  // Courier Options from data
  const courierOptions = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.courierName && String(r.courierName).trim()) {
        set.add(String(r.courierName).trim());
      }
    });
    return Array.from(set).sort();
  }, [records]);

  // Filtered Records
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (selectedShipMode !== 'ALL') {
        if (formatShipMode(r.shipMode) !== selectedShipMode) return false;
      }

      if (selectedCourier !== 'ALL') {
        if (String(r.courierName || '').trim() !== selectedCourier) return false;
      }

      if (selectedClientId !== 'ALL' && r.clientId != null) {
        if (String(r.clientId) !== String(selectedClientId)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const customerName = [r.customerFirstName, r.customerLastName]
          .filter(Boolean)
          .join(' ');
        const searchable = [
          r.executionRefNo,
          r.orderRefNo,
          r.clientOrderNo,
          r.packRefNo,
          r.awbNumber,
          r.courierName,
          r.clientName,
          r.businessUnitName,
          r.productCode,
          r.productName,
          r.brandName,
          customerName,
          r.mobile,
          r.city,
          r.state,
          r.pincode,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return searchable.includes(q);
      }

      return true;
    });
  }, [records, selectedShipMode, selectedCourier, selectedClientId, searchQuery]);

  // Summary Metrics
  const stats = useMemo(() => {
    const totalReturned = filteredRecords.length;
    const totalQty = filteredRecords.reduce(
      (sum, r) => sum + (Number(r.executionQty ?? r.orderedQty ?? 0) || 0),
      0
    );
    const totalValue = filteredRecords.reduce(
      (sum, r) => sum + (Number(r.totalAmount ?? r.totalProductCost ?? 0) || 0),
      0
    );
    const uniqueClients = new Set(
      filteredRecords.map((r) => r.clientName || r.clientId).filter(Boolean)
    ).size;
    const uniqueCouriers = new Set(
      filteredRecords.map((r) => r.courierName || r.courierId).filter(Boolean)
    ).size;

    return {
      totalReturned,
      totalQty,
      totalValue,
      uniqueClients,
      uniqueCouriers,
    };
  }, [filteredRecords]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  // Export Excel using Backend API (/order/executions/excel) with client-side XLSX fallback
  const handleExportExcel = async () => {
    if (!dateFrom || !dateTo) {
      toast.warning('Please select both From Return Date and To Return Date.');
      return;
    }

    setExporting(true);
    try {
      try {
        const { blob, fileName } = await returnedReportService.downloadReturnedReportExcel({
          returnDateFrom: dateFrom,
          returnDateTo: dateTo,
          clientId: selectedClientId !== 'ALL' ? selectedClientId : undefined,
        });

        if (blob && blob.size > 0 && !String(blob.type).includes('json')) {
          const downloadUrl = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = downloadUrl;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.URL.revokeObjectURL(downloadUrl);
          toast.success('Downloaded Returned Report Excel from server.');
          return;
        }
      } catch (apiErr) {
        console.warn('Backend Excel API failed, falling back to local XLSX export:', apiErr);
      }

      if (filteredRecords.length === 0) {
        toast.warning('No returned records available to export.');
        return;
      }

      const exportRows = filteredRecords.map((r, i) => ({
        '#': i + 1,
        'Execution Ref No': r.executionRefNo || '-',
        'Order Ref No': r.orderRefNo || '-',
        'Client Order No': r.clientOrderNo || '-',
        'Pack Ref No': r.packRefNo || '-',
        'Client Name': r.clientName || '-',
        'Business Unit': r.businessUnitName || '-',
        'Product Code': r.productCode || '-',
        'Product Name': r.productName || '-',
        Brand: r.brandName || '-',
        Qty: Number(r.executionQty ?? r.orderedQty ?? 1),
        'Unit Price': Number(r.clientUnitPrice ?? 0),
        'Total Product Cost': Number(r.totalProductCost ?? 0),
        'Total Amount': Number(r.totalAmount ?? r.totalProductCost ?? 0),
        'Courier Name': r.courierName || '-',
        'Ship Mode': formatShipMode(r.shipMode),
        'AWB Number': r.awbNumber || '-',
        Customer: [r.customerFirstName, r.customerLastName].filter(Boolean).join(' ') || '-',
        Mobile: r.mobile || '-',
        City: r.city || '-',
        State: r.state || '-',
        Pincode: r.pincode || '-',
        'Order Date': formatDateTimeDisplay(r.orderDateTime || r.orderDate),
        'Outscan Date': formatDateTimeDisplay(r.outscanDate),
        'Return Date': formatDateTimeDisplay(r.returnDate),
        'Closed At': formatDateTimeDisplay(r.closedAt),
        Status: r.executionStatusName || 'RETURNED',
      }));

      const ws = XLSX.utils.json_to_sheet(exportRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 24 },
        { wch: 16 },
        { wch: 20 },
        { wch: 16 },
        { wch: 22 },
        { wch: 18 },
        { wch: 18 },
        { wch: 38 },
        { wch: 16 },
        { wch: 8 },
        { wch: 12 },
        { wch: 16 },
        { wch: 14 },
        { wch: 22 },
        { wch: 12 },
        { wch: 20 },
        { wch: 22 },
        { wch: 15 },
        { wch: 16 },
        { wch: 16 },
        { wch: 10 },
        { wch: 19 },
        { wch: 19 },
        { wch: 19 },
        { wch: 19 },
        { wch: 14 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Returned Report');

      const fileName = `Returned_Report_${dateFrom}_to_${dateTo}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${exportRows.length} returned records to Excel.`);
    } catch (err) {
      console.error('Failed to export Returned Report Excel:', err);
      toast.error('Failed to generate Excel file.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Primary Filters Card (With Compact Inline Summary Metrics & Actions Matching Theme Style) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        {/* Inline Summary & Action Header */}
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <Filter size={16} className="text-rose-600 dark:text-rose-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Returned Telemetry &amp; Filters
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5 text-rose-500" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Returned Orders:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.totalReturned.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

              <div className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Returned Qty:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.totalQty.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

              <div className="flex items-center gap-1.5">
                <IndianRupee className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Value:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatCurrency(stats.totalValue)}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

              <div className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-blue-500" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Clients:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.uniqueClients}
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

              <div className="flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-purple-500" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Couriers:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.uniqueCouriers}
                </span>
              </div>
            </div>

            {/* Inline Action Buttons */}
            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <button
                type="button"
                onClick={fetchReturnedReport}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/60 transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exporting || loading || !dateFrom || !dateTo}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 transition-all cursor-pointer disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                <span>Excel Download</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Client Name Filter */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Client Name
              </label>
              <select
                value={selectedClientId}
                onChange={(e) => {
                  setSelectedClientId(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Clients</option>
                {clientsList.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.clientName} ({c.clientCode})
                  </option>
                ))}
              </select>
            </div>

            {/* From Return Date */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                From Return Date
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
            </div>

            {/* To Return Date */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                To Return Date
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
            </div>

            {/* Search Button */}
            <div className="flex items-end">
              <button
                type="button"
                onClick={fetchReturnedReport}
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-rose-700 transition-all cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Search Report</span>
              </button>
            </div>
          </div>

          {/* Date Presets Row */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            <span className="text-[11px] font-medium text-slate-400 mr-1">Quick Presets:</span>
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'last7', label: 'Last 7 Days' },
              { id: 'thisMonth', label: 'This Month' },
              { id: 'last30', label: 'Last 30 Days' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyDatePreset(p.id as any)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {/* Table Toolbar */}
        <div className="flex flex-col gap-3 p-4 border-b border-slate-100 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search Exec Ref, Order, AWB, Pack, Client, Product..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {courierOptions.length > 0 && (
              <select
                value={selectedCourier}
                onChange={(e) => {
                  setSelectedCourier(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Couriers</option>
                {courierOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            {shipModeOptions.length > 0 && (
              <select
                value={selectedShipMode}
                onChange={(e) => {
                  setSelectedShipMode(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Modes</option>
                {shipModeOptions.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Showing{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {filteredRecords.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}
              </strong>
              {' - '}
              <strong className="text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * pageSize, filteredRecords.length)}
              </strong>{' '}
              of{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {filteredRecords.length}
              </strong>{' '}
              records
            </span>

            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
              <option value={250}>250 / page</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="py-3 px-3.5 whitespace-nowrap">#</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Client &amp; Order Ref</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Execution / Pack Ref</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Courier &amp; AWB</th>
                <th className="py-3 px-3.5 min-w-[230px]">Product Details</th>
                <th className="py-3 px-3.5 whitespace-nowrap text-right">Qty &amp; Value</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Customer</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Timeline Dates</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="h-7 w-7 animate-spin text-rose-600" />
                      <p className="text-xs font-medium text-slate-500">
                        Loading returned executions...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                        <RotateCcw className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        No returned orders found
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        Try adjusting the From / To Return Date range, client, or search query.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((item, index) => {
                  const rowIdx = (currentPage - 1) * pageSize + index + 1;
                  const itemQty = Number(item.executionQty ?? item.orderedQty ?? 1);
                  const shipModeStr = formatShipMode(item.shipMode);
                  const customerFullName = [item.customerFirstName, item.customerLastName]
                    .filter(Boolean)
                    .join(' ');
                  const amountVal = item.totalAmount ?? item.totalProductCost;

                  return (
                    <tr
                      key={item.id ? `${item.id}-${index}` : index}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors align-top"
                    >
                      {/* # */}
                      <td className="py-3 px-3.5 text-slate-400 font-mono text-[11px]">
                        {rowIdx}
                      </td>

                      {/* Client & Order Ref */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                            <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>{item.clientName || '-'}</span>
                          </div>

                          {item.orderRefNo && (
                            <div className="flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                              <span className="text-slate-400">Ref:</span>
                              <span>{item.orderRefNo}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(item.orderRefNo!, `or-${item.id}-${index}`)
                                }
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                                title="Copy Order Ref No"
                              >
                                {copiedKey === `or-${item.id}-${index}` ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          )}

                          {item.clientOrderNo && (
                            <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              <span className="text-slate-400">Client#:</span>
                              <span>{item.clientOrderNo}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(item.clientOrderNo!, `co-${item.id}-${index}`)
                                }
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                                title="Copy Client Order No"
                              >
                                {copiedKey === `co-${item.id}-${index}` ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Execution / Pack Ref */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {item.executionRefNo ? (
                            <div className="flex items-center gap-1 font-mono font-medium text-slate-800 dark:text-slate-200">
                              <span>{item.executionRefNo}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(item.executionRefNo!, `ex-${item.id}-${index}`)
                                }
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                                title="Copy Execution Ref No"
                              >
                                {copiedKey === `ex-${item.id}-${index}` ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}

                          {item.packRefNo && (
                            <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              <span>Pack: {item.packRefNo}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(item.packRefNo!, `pk-${item.id}-${index}`)
                                }
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                                title="Copy Pack Ref No"
                              >
                                {copiedKey === `pk-${item.id}-${index}` ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Courier & AWB */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              <Truck className="h-3 w-3 text-slate-400" />
                              {item.courierName || '-'}
                            </span>
                            {shipModeStr !== '-' && (
                              <span
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                  shipModeStr === 'AIR'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                }`}
                              >
                                {shipModeStr}
                              </span>
                            )}
                          </div>

                          {item.awbNumber ? (
                            <div className="flex items-center gap-1 font-mono text-[11px] font-medium text-rose-700 dark:text-rose-400">
                              <span>{item.awbNumber}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(item.awbNumber!, `awb-${item.id}-${index}`)
                                }
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                                title="Copy AWB Number"
                              >
                                {copiedKey === `awb-${item.id}-${index}` ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">No AWB</span>
                          )}
                        </div>
                      </td>

                      {/* Product Details */}
                      <td className="py-3 px-3.5">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className="font-medium text-slate-800 dark:text-slate-200 line-clamp-2"
                            title={item.productName || item.productCode}
                          >
                            {item.productName || item.productCode || '-'}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
                            {item.productCode && <span>SKU: {item.productCode}</span>}
                            {item.brandName && (
                              <span className="font-sans text-slate-500 dark:text-slate-400">
                                • {item.brandName}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Qty & Value */}
                      <td className="py-3 px-3.5 whitespace-nowrap text-right">
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                            {itemQty} qty
                          </span>
                          {amountVal != null && (
                            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                              {formatCurrency(amountVal)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Customer */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {customerFullName || '-'}
                          </span>
                          {(item.city || item.state || item.pincode) && (
                            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                              <span>
                                {[item.city, item.state].filter(Boolean).join(', ')}
                                {item.pincode ? ` - ${item.pincode}` : ''}
                              </span>
                            </div>
                          )}
                          {item.mobile && (
                            <span className="text-[10px] font-mono text-slate-400">
                              {item.mobile}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Timeline Dates */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 text-[11px]">
                          <div className="flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>Ret: {formatDateTimeDisplay(item.returnDate)}</span>
                          </div>
                          {item.outscanDate && (
                            <span className="text-slate-500 dark:text-slate-400">
                              Out: {formatDateDisplay(item.outscanDate)}
                            </span>
                          )}
                          {(item.orderDateTime || item.orderDate) && (
                            <span className="text-slate-400">
                              Ord: {formatDateDisplay(item.orderDateTime || item.orderDate)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800">
                          {item.executionStatusName || 'RETURNED'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {filteredRecords.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Page <strong className="text-slate-800 dark:text-slate-200">{currentPage}</strong> of{' '}
              <strong className="text-slate-800 dark:text-slate-200">{totalPages}</strong>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                title="Previous Page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum = i + 1;
                if (totalPages > 5 && currentPage > 3) {
                  pageNum = currentPage - 2 + i;
                  if (pageNum > totalPages) pageNum = totalPages - 4 + i;
                }
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`h-7 w-7 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      currentPage === pageNum
                        ? 'bg-rose-600 text-white font-bold'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                title="Next Page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ReturnedReportClient;
