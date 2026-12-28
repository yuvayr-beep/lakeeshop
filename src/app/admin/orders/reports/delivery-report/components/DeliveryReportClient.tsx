'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Truck,
  Search,
  Filter,
  Download,
  RefreshCw,
  Loader2,
  Calendar,
  Building2,
  Package,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  X,
  Layers,
  MapPin,
  Clock,
  ArrowUpDown,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import {
  deliveryReportService,
  DeliveryReportItem,
} from '@/services/deliveryReport.service';
import { invoiceGroupService } from '@/services/invoiceGroup.service';
import { ClientItem } from '@/types/invoiceGroup';

// Helper to format Date to YYYY-MM-DD
const formatDateIso = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper to format date display (e.g. 24-Nov-2026 or 2026-11-24)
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

// Helper to format Date & Time display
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

// Helper to normalize Ship Mode
const formatShipMode = (mode?: string | number | null): string => {
  if (!mode) return '-';
  const m = String(mode).trim().toUpperCase();
  if (m === '1' || m === 'AIR') return 'AIR';
  if (m === '2' || m === 'SURFACE') return 'SURFACE';
  return m;
};

export function DeliveryReportClient() {
  // Date Filters (default: 1st day of current month to today)
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return formatDateIso(firstDay);
  });
  const [dateTo, setDateTo] = useState<string>(() => {
    return formatDateIso(new Date());
  });

  // Client dropdown list from master
  const [clientsList, setClientsList] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');

  // Local Table Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedShipMode, setSelectedShipMode] = useState<string>('ALL');

  // Data & State
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [records, setRecords] = useState<DeliveryReportItem[]>([]);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Copy helper
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Load Client list on mount
  useEffect(() => {
    let isMounted = true;
    const loadClients = async () => {
      try {
        const clients = await invoiceGroupService.getClients();
        if (isMounted && Array.isArray(clients)) {
          setClientsList(clients);
        }
      } catch (err) {
        console.warn('Failed to load client master list for delivery report filter:', err);
      }
    };
    loadClients();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch Delivery Report Data
  const fetchDeliveryReport = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      toast.warning('Please select both From Delivery Date and To Delivery Date.');
      return;
    }

    setLoading(true);
    try {
      const data = await deliveryReportService.getDeliveryReport({
        deliveryDateFrom: dateFrom,
        deliveryDateTo: dateTo,
        clientId: selectedClientId !== 'ALL' ? selectedClientId : undefined,
      });

      setRecords(data || []);
      setCurrentPage(1);

      if (!data || data.length === 0) {
        toast.info(`No delivered executions found between ${dateFrom} and ${dateTo}.`);
      } else {
        toast.success(`Loaded ${data.length} delivery report records.`);
      }
    } catch (err: any) {
      console.error('Failed to fetch delivery report:', err);
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Failed to fetch delivery report';
      toast.error(msg);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, selectedClientId]);

  // Initial load
  useEffect(() => {
    fetchDeliveryReport();
  }, [fetchDeliveryReport]);

  // Date Range Presets
  const applyDatePreset = (preset: 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'last30') => {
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

  // Ship Mode Filter Options from current data
  const shipModeOptions = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      const m = formatShipMode(r.shipMode);
      if (m && m !== '-') set.add(m);
    });
    return Array.from(set).sort();
  }, [records]);

  // Filtered Records (search query + ship mode filter)
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      // Ship Mode filter
      if (selectedShipMode !== 'ALL') {
        const m = formatShipMode(r.shipMode);
        if (m !== selectedShipMode) return false;
      }

      // Client filter (if selected on client side when records were fetched without API client param)
      if (selectedClientId !== 'ALL') {
        if (String(r.clientId) !== String(selectedClientId)) {
          return false;
        }
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const searchable = [
          r.clientName,
          r.clientOrderNo,
          r.orderRefNo,
          r.packRefNo,
          r.courierName,
          r.awbNumber,
          r.productCode,
          r.productName,
          r.brandName,
          r.executionRefNo,
          r.customerFirstName,
          r.customerLastName,
          r.city,
          r.pincode,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return searchable.includes(q);
      }

      return true;
    });
  }, [records, selectedShipMode, selectedClientId, searchQuery]);

  // Summary Metrics
  const stats = useMemo(() => {
    const totalDeliveries = filteredRecords.length;
    const totalQuantity = filteredRecords.reduce(
      (sum, r) => sum + (Number(r.executionQty ?? r.orderedQty ?? 0) || 0),
      0
    );
    const uniqueClients = new Set(
      filteredRecords.map((r) => r.clientName || r.clientId).filter(Boolean)
    ).size;
    const uniqueCouriers = new Set(
      filteredRecords.map((r) => r.courierName || r.courierId).filter(Boolean)
    ).size;

    return {
      totalDeliveries,
      totalQuantity,
      uniqueClients,
      uniqueCouriers,
    };
  }, [filteredRecords]);

  // Pagination Slice
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  // Handle Export to Excel using Backend API with client-side fallback
  const handleExportExcel = async () => {
    if (filteredRecords.length === 0) {
      toast.warning('No records available to export.');
      return;
    }

    setExporting(true);
    try {
      // 1. Try backend Excel download API: GET /order/executions/excel?executionStatus=11...
      try {
        const blob = await deliveryReportService.downloadDeliveryReportExcel({
          deliveryDateFrom: dateFrom,
          deliveryDateTo: dateTo,
          clientId: selectedClientId !== 'ALL' ? selectedClientId : undefined,
        });

        // Trigger file download in browser
        const downloadUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = `Delivery_Report_${dateFrom}_to_${dateTo}.xlsx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(downloadUrl);
        toast.success(`Downloaded Delivery Report Excel from server.`);
        return;
      } catch (apiErr: any) {
        console.warn('Backend Excel API failed, falling back to local XLSX generator:', apiErr);
      }

      // 2. Client-side fallback with exact 11 columns
      const exportRows = filteredRecords.map((r) => ({
        'Client Name': r.clientName || '-',
        'Client order No': r.clientOrderNo || '-',
        'Order Gen. Date': r.orderDateTime || r.orderDate ? formatDateDisplay(r.orderDateTime || r.orderDate) : '-',
        'Order Ref. No': r.orderRefNo || '-',
        'Pack Ref. No': r.packRefNo || '-',
        'Courier Name': r.courierName || '-',
        'Ship Mode': formatShipMode(r.shipMode),
        'AWB No': r.awbNumber || '-',
        'Item Name': r.productName || r.productCode || '-',
        'Item Quantity': Number(r.executionQty ?? r.orderedQty ?? 1),
        'Delivery Date': r.deliveryDate ? formatDateDisplay(r.deliveryDate) : '-',
      }));

      const ws = XLSX.utils.json_to_sheet(exportRows);
      // Auto-fit column widths
      ws['!cols'] = [
        { wch: 22 }, // Client Name
        { wch: 20 }, // Client order No
        { wch: 18 }, // Order Gen. Date
        { wch: 18 }, // Order Ref. No
        { wch: 16 }, // Pack Ref. No
        { wch: 22 }, // Courier Name
        { wch: 14 }, // Ship Mode
        { wch: 20 }, // AWB No
        { wch: 38 }, // Item Name
        { wch: 14 }, // Item Quantity
        { wch: 16 }, // Delivery Date
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Delivery Report');

      const fileName = `Delivery_Report_${dateFrom}_to_${dateTo}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Generated ${exportRows.length} delivery records locally.`);
    } catch (err: any) {
      console.error('Failed to export Excel:', err);
      toast.error('Failed to export Excel file.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20">
            <Truck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Delivery Report
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Delivered order executions and dispatch telemetry by delivery date
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchDeliveryReport}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/60 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting || loading || filteredRecords.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition-all cursor-pointer disabled:opacity-50"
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

      {/* Primary Filters Card (With Inline Summary Statistics) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Delivery Report
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Truck size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Deliveries:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.totalDeliveries.toLocaleString('en-IN')}{' '}
                <span className="text-[11px] font-normal text-slate-400">orders</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Qty:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.totalQuantity.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Clients:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.uniqueClients}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Couriers:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {stats.uniqueCouriers}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Client Filter */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Client Name
              </label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Clients</option>
                {clientsList.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.clientName} ({client.clientCode})
                  </option>
                ))}
              </select>
            </div>

            {/* From Delivery Date */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                From Delivery Date
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            {/* To Delivery Date */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                To Delivery Date
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            {/* Submit Search Button */}
            <div className="flex items-end">
              <button
                type="button"
                onClick={fetchDeliveryReport}
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 transition-all cursor-pointer disabled:opacity-50"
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
            <button
              type="button"
              onClick={() => applyDatePreset('today')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('yesterday')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('last7')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('thisMonth')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('last30')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Last 30 Days
            </button>
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {/* Table Toolbar */}
        <div className="flex flex-col gap-3 p-4 border-b border-slate-100 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search AWB, Ref, Pack, Client, Product..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 py-1.5 text-xs text-slate-800 shadow-2xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Ship Mode Filter Dropdown */}
            {shipModeOptions.length > 0 && (
              <select
                value={selectedShipMode}
                onChange={(e) => {
                  setSelectedShipMode(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
                {filteredRecords.length > 0
                  ? (currentPage - 1) * pageSize + 1
                  : 0}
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

        {/* Responsive Table matching DeliveryReport.php */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="py-3 px-3.5 whitespace-nowrap">#</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Client Name</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Client Order No</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Order Gen. Date</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Order Ref. No</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Pack Ref. No</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Courier Name</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Ship Mode</th>
                <th className="py-3 px-3.5 whitespace-nowrap">AWB No</th>
                <th className="py-3 px-3.5 min-w-[220px]">Item Name</th>
                <th className="py-3 px-3.5 whitespace-nowrap text-right">Item Quantity</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Delivery Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
                      <p className="text-xs font-medium text-slate-500">
                        Loading delivery executions...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                        <Truck className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        No delivered orders found
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        Try adjusting the From / To Delivery Date range or client filter above.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((item, index) => {
                  const rowIdx = (currentPage - 1) * pageSize + index + 1;
                  const itemQty = Number(item.executionQty ?? item.orderedQty ?? 1);
                  const shipModeStr = formatShipMode(item.shipMode);

                  return (
                    <tr
                      key={item.id ? `${item.id}-${index}` : index}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      {/* Row Index */}
                      <td className="py-3 px-3.5 text-slate-400 font-mono text-[11px]">
                        {rowIdx}
                      </td>

                      {/* 1. Client Name */}
                      <td className="py-3 px-3.5 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{item.clientName || '-'}</span>
                        </div>
                      </td>

                      {/* 2. Client Order No */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {item.clientOrderNo ? (
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-slate-700 dark:text-slate-300">
                              {item.clientOrderNo}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.clientOrderNo!, `co-${item.id}-${index}`)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                              title="Copy Client Order No"
                            >
                              {copiedKey === `co-${item.id}-${index}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 3. Order Gen. Date */}
                      <td className="py-3 px-3.5 whitespace-nowrap text-slate-600 dark:text-slate-400">
                        {item.orderDateTime || item.orderDate ? (
                          formatDateTimeDisplay(item.orderDateTime || item.orderDate)
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 4. Order Ref. No */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {item.orderRefNo ? (
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                              {item.orderRefNo}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.orderRefNo!, `or-${item.id}-${index}`)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                              title="Copy Order Ref No"
                            >
                              {copiedKey === `or-${item.id}-${index}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 5. Pack Ref. No */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {item.packRefNo ? (
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-slate-700 dark:text-slate-300">
                              {item.packRefNo}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.packRefNo!, `pr-${item.id}-${index}`)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                              title="Copy Pack Ref No"
                            >
                              {copiedKey === `pr-${item.id}-${index}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 6. Courier Name */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <Truck className="h-3 w-3 text-slate-400" />
                          {item.courierName || '-'}
                        </span>
                      </td>

                      {/* 7. Ship Mode */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {shipModeStr !== '-' ? (
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              shipModeStr === 'AIR'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
                                : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                            }`}
                          >
                            {shipModeStr}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 8. AWB No */}
                      <td className="py-3 px-3.5 whitespace-nowrap font-mono font-medium text-emerald-700 dark:text-emerald-400">
                        {item.awbNumber ? (
                          <div className="flex items-center gap-1">
                            <span>{item.awbNumber}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.awbNumber!, `awb-${item.id}-${index}`)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                              title="Copy AWB No"
                            >
                              {copiedKey === `awb-${item.id}-${index}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 9. Item Name */}
                      <td className="py-3 px-3.5">
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-800 dark:text-slate-200 line-clamp-1" title={item.productName || item.productCode}>
                            {item.productName || item.productCode || '-'}
                          </span>
                          {item.productCode && item.productName && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              SKU: {item.productCode}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 10. Item Quantity */}
                      <td className="py-3 px-3.5 whitespace-nowrap text-right font-semibold text-slate-800 dark:text-slate-200">
                        {itemQty}
                      </td>

                      {/* 11. Delivery Date */}
                      <td className="py-3 px-3.5 whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-400">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-500 shrink-0" />
                          <span>{formatDateDisplay(item.deliveryDate)}</span>
                        </div>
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

              {/* Page Number Pills */}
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
                        ? 'bg-emerald-600 text-white font-bold'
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
export default DeliveryReportClient;
