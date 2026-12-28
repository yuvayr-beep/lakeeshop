'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  X,
  ScanBarcode,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  AlertTriangle,
  Boxes,
  Building2,
  ListChecks,
} from 'lucide-react';
import { toast } from 'sonner';
import { randomOutscanService } from '@/services/randomOutscan.service';
import { awbBatchJobsService } from '@/services/awbBatchJobs.service';
import type { RandomOutscanItem, RandomOutscanReportParams } from '@/types/randomOutscan';
import type { CourierPartnerSimple, CourierServiceSimple } from '@/types/awbBatchJobs';

function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function getScanStatusBadgeClass(scanStatus?: string | null): string {
  const normalized = (scanStatus || '').toUpperCase();
  if (normalized === 'SCANNED') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
  }
  if (normalized === 'ORDER_NOT_FOUND') {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
  }
  if (normalized.includes('ALREADY') || normalized.includes('DUPLICATE') || normalized.includes('WARN')) {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export default function RandomOutscanReportClient() {
  const today = useMemo(() => getTodayLocalDate(), []);

  // Filter states
  const [fromDate, setFromDate] = useState<string>(today);
  const [toDate, setToDate] = useState<string>(today);
  const [courierId, setCourierId] = useState<string>('');
  const [courierServiceId, setCourierServiceId] = useState<string>('');
  const [shipMode, setShipMode] = useState<string>('ALL');
  const [scanStatus, setScanStatus] = useState<string>('ALL');
  const [packRefNo, setPackRefNo] = useState<string>('');

  // Dropdown master lists
  const [couriers, setCouriers] = useState<CourierPartnerSimple[]>([]);
  const [courierServices, setCourierServices] = useState<CourierServiceSimple[]>([]);
  const [loadingServices, setLoadingServices] = useState<boolean>(false);

  // Report data & table states
  const [rows, setRows] = useState<RandomOutscanItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Load courier partners on mount
  useEffect(() => {
    let active = true;
    awbBatchJobsService
      .getCourierPartners()
      .then((list) => {
        if (active) setCouriers(list);
      })
      .catch(() => {
        // Non-fatal; dropdown stays empty
      });
    return () => {
      active = false;
    };
  }, []);

  // Load courier services when courierId changes
  useEffect(() => {
    if (!courierId) {
      setCourierServices([]);
      setCourierServiceId('');
      return;
    }
    let active = true;
    setLoadingServices(true);
    setCourierServiceId('');
    awbBatchJobsService
      .getCourierServicesByPartnerId(Number(courierId))
      .then((services) => {
        if (active) setCourierServices(services);
      })
      .catch(() => {
        if (active) setCourierServices([]);
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });
    return () => {
      active = false;
    };
  }, [courierId]);

  const buildQueryParams = useCallback(
    (overrides?: Partial<{
      fromDate: string;
      toDate: string;
      courierId: string;
      courierServiceId: string;
      shipMode: string;
      scanStatus: string;
      packRefNo: string;
    }>): RandomOutscanReportParams => {
      const fDate = overrides?.fromDate ?? fromDate;
      const tDate = overrides?.toDate ?? toDate;
      const cId = overrides?.courierId ?? courierId;
      const csId = overrides?.courierServiceId ?? courierServiceId;
      const sMode = overrides?.shipMode ?? shipMode;
      const sStatus = overrides?.scanStatus ?? scanStatus;
      const pRef = (overrides?.packRefNo ?? packRefNo).trim();

      const params: RandomOutscanReportParams = {};
      if (fDate) params.fromDate = fDate;
      if (tDate) params.toDate = tDate;
      if (cId) params.courierId = Number(cId);
      if (csId) params.courierServiceId = Number(csId);
      if (sMode && sMode !== 'ALL') params.shipMode = sMode;
      if (sStatus && sStatus !== 'ALL') params.scanStatus = sStatus;
      if (pRef) params.packRefNo = pRef;
      return params;
    },
    [fromDate, toDate, courierId, courierServiceId, shipMode, scanStatus, packRefNo]
  );

  const fetchReport = useCallback(
    async (customParams?: RandomOutscanReportParams) => {
      const params = customParams ?? buildQueryParams();
      setLoading(true);
      try {
        const data = await randomOutscanService.getReport(params);
        setRows(data);
        setCurrentPage(1);
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Failed to load random outscan report';
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [buildQueryParams]
  );

  // Initial fetch on mount for today's date
  useEffect(() => {
    fetchReport({ fromDate: today, toDate: today });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    fetchReport();
  };

  const handleClearFilters = () => {
    const freshToday = getTodayLocalDate();
    setFromDate(freshToday);
    setToDate(freshToday);
    setCourierId('');
    setCourierServiceId('');
    setShipMode('ALL');
    setScanStatus('ALL');
    setPackRefNo('');
    fetchReport({ fromDate: freshToday, toDate: freshToday });
  };

  // Dynamic options merged with standard defaults
  const scanStatusOptions = useMemo(() => {
    const defaults = ['SCANNED', 'ORDER_NOT_FOUND'];
    const observed = rows
      .map((r) => r.scanStatus)
      .filter((s): s is string => Boolean(s && s.trim()));
    return Array.from(new Set([...defaults, ...observed]));
  }, [rows]);

  // Summary counts matching theme style
  const summary = useMemo(() => {
    const totalScans = rows.length;
    let scannedCount = 0;
    let issueCount = 0;
    let totalQty = 0;
    const uniqueClients = new Set<string>();

    for (const r of rows) {
      if ((r.scanStatus || '').toUpperCase() === 'SCANNED') {
        scannedCount += 1;
      } else {
        issueCount += 1;
      }
      totalQty += Number(r.quantity || 0);
      if (r.clientName) uniqueClients.add(r.clientName);
    }

    return {
      totalScans,
      scannedCount,
      issueCount,
      totalQty,
      clientCount: uniqueClients.size,
    };
  }, [rows]);

  // Pagination
  const totalPages = useMemo(() => {
    if (pageSize <= 0) return 1;
    return Math.max(1, Math.ceil(rows.length / pageSize));
  }, [rows.length, pageSize]);

  const paginatedRows = useMemo(() => {
    if (pageSize <= 0) return rows;
    const start = (currentPage - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, currentPage, pageSize]);

  const handleExportExcel = () => {
    if (rows.length === 0) {
      toast.warning('No records available to export');
      return;
    }

    const exportData = rows.map((row, index) => ({
      'S.No': index + 1,
      'Pack Ref No': row.packRefNo || '',
      'Client Name': row.clientName || '',
      'Courier Name': row.courierName || '',
      'Courier ID': row.courierId ?? '',
      'Courier Service ID': row.courierServiceId ?? '',
      'Ship Mode': row.shipMode || '',
      'AWB Number': row.awbNumber || '',
      'Product Code': row.productCode || '',
      'Product Name': row.productName || '',
      'Quantity': row.quantity ?? '',
      'Execution ID': row.executionId ?? '',
      'Child Order ID': row.childOrderId ?? '',
      'Parent Order ID': row.parentOrderId ?? '',
      'Execution Status': row.executionStatusName || '',
      'Scan Status': row.scanStatus || '',
      'Remarks': row.remarks || '',
      'Scanned By': row.scannedByName || '',
      'Scanned At': formatDateTime(row.scannedAt),
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = [
      { wch: 7 },
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 11 },
      { wch: 17 },
      { wch: 12 },
      { wch: 18 },
      { wch: 20 },
      { wch: 42 },
      { wch: 10 },
      { wch: 13 },
      { wch: 14 },
      { wch: 15 },
      { wch: 18 },
      { wch: 18 },
      { wch: 32 },
      { wch: 18 },
      { wch: 24 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Random Outscan Report');

    const dateTag =
      fromDate && toDate
        ? `${fromDate}_to_${toDate}`
        : fromDate || toDate || getTodayLocalDate();
    XLSX.writeFile(wb, `Random_Outscan_Report_${dateTag}.xlsx`);
    toast.success(`Exported ${rows.length} record(s) to Excel`);
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      {/* Unified Filter & Summary Card */}
      <form
        onSubmit={handleSearch}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-4 space-y-3 shrink-0"
      >
        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2.5 items-end">
          {/* From Date */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          {/* To Date */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          {/* Courier */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Courier
            </label>
            <select
              value={courierId}
              onChange={(e) => setCourierId(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              <option value="">All Couriers</option>
              {couriers.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.courierName}
                </option>
              ))}
            </select>
          </div>

          {/* Courier Service */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Courier Service
            </label>
            <select
              value={courierServiceId}
              onChange={(e) => setCourierServiceId(e.target.value)}
              disabled={!courierId || loadingServices}
              className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              <option value="">
                {loadingServices ? 'Loading...' : courierId ? 'All Services' : 'Select Courier First'}
              </option>
              {courierServices.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.serviceName}
                </option>
              ))}
            </select>
          </div>

          {/* Ship Mode */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Ship Mode
            </label>
            <select
              value={shipMode}
              onChange={(e) => setShipMode(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              <option value="ALL">All Modes</option>
              <option value="SURFACE">SURFACE</option>
              <option value="DP">DP</option>
              <option value="AIR">AIR</option>
            </select>
          </div>

          {/* Scan Status */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Scan Status
            </label>
            <select
              value={scanStatus}
              onChange={(e) => setScanStatus(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              <option value="ALL">All Statuses</option>
              {scanStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Pack Ref No */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Pack Ref No
            </label>
            <div className="relative">
              <input
                type="text"
                value={packRefNo}
                onChange={(e) => setPackRefNo(e.target.value)}
                placeholder="e.g. 2612143964"
                className="w-full h-9 pl-2.5 pr-7 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              {packRefNo && (
                <button
                  type="button"
                  onClick={() => setPackRefNo('')}
                  title="Clear Pack Ref No"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 h-9 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              Search
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={loading}
              title="Reset Filters to Today"
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Counts + Action Toolbar Row */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {/* Inline Theme Counts */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold border border-slate-200/70 dark:border-slate-700">
              <ListChecks className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Total Scans:
              <span className="text-slate-900 dark:text-white font-bold tabular-nums">
                {summary.totalScans}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200/70 dark:border-emerald-800/60">
              <PackageCheck className="h-3.5 w-3.5" />
              Scanned:
              <span className="font-bold tabular-nums">{summary.scannedCount}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200/70 dark:border-rose-800/60">
              <AlertTriangle className="h-3.5 w-3.5" />
              Not Found / Issues:
              <span className="font-bold tabular-nums">{summary.issueCount}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200/70 dark:border-indigo-800/60">
              <Boxes className="h-3.5 w-3.5" />
              Total Qty:
              <span className="font-bold tabular-nums">{summary.totalQty}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200/70 dark:border-amber-800/60">
              <Building2 className="h-3.5 w-3.5" />
              Clients:
              <span className="font-bold tabular-nums">{summary.clientCount}</span>
            </span>
          </div>

          {/* Right Toolbar Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/orders/random-outscan/scan"
              className="h-8 px-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ScanBarcode className="h-3.5 w-3.5" />
              Go to Scan
            </Link>

            <button
              type="button"
              onClick={() => fetchReport()}
              disabled={loading}
              className="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={rows.length === 0}
              className="h-8 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel Download
            </button>
          </div>
        </div>
      </form>

      {/* Report Data Table Card */}
      <div className="flex-1 min-h-0 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-900 dark:bg-slate-950 text-slate-100">
              <tr>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap w-12">S.No</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Pack Ref No</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Scan Status</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Client</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Courier</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Ship Mode</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">AWB No</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Product</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">Qty</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Execution</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Remarks</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Scanned By</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Scanned At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={13} className="py-16 text-center text-slate-500 dark:text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />
                      <span>Loading random outscan report...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-16 text-center text-slate-500 dark:text-slate-400">
                    No random outscan records found for the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, idx) => {
                  const serialNo =
                    pageSize > 0 ? (currentPage - 1) * pageSize + idx + 1 : idx + 1;
                  return (
                    <tr
                      key={`${row.id}-${row.packRefNo}-${idx}`}
                      className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {serialNo}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.packRefNo || '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getScanStatusBadgeClass(
                            row.scanStatus
                          )}`}
                        >
                          {row.scanStatus || '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {row.clientName || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        <div className="font-medium">{row.courierName || '—'}</div>
                        {row.courierServiceId ? (
                          <div className="text-[10px] text-slate-400">
                            Service ID: {row.courierServiceId}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.shipMode ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {row.shipMode}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {row.awbNumber || '—'}
                      </td>
                      <td className="py-2.5 px-3 min-w-[220px] max-w-[320px]">
                        {row.productName || row.productCode ? (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-100 line-clamp-2">
                              {row.productName || '—'}
                            </div>
                            {row.productCode ? (
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {row.productCode}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-800 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {row.quantity ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.executionId ? (
                          <div>
                            <div className="font-mono text-slate-700 dark:text-slate-200">
                              #{row.executionId}
                            </div>
                            {row.executionStatusName ? (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {row.executionStatusName}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 min-w-[160px] max-w-[260px]">
                        <span className="line-clamp-2" title={row.remarks || ''}>
                          {row.remarks || '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {row.scannedByName || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {formatDateTime(row.scannedAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-2">
            <span>
              Showing{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {rows.length === 0
                  ? 0
                  : pageSize > 0
                  ? (currentPage - 1) * pageSize + 1
                  : 1}
              </strong>
              {' - '}
              <strong className="text-slate-800 dark:text-slate-200">
                {pageSize > 0
                  ? Math.min(currentPage * pageSize, rows.length)
                  : rows.length}
              </strong>{' '}
              of <strong className="text-slate-800 dark:text-slate-200">{rows.length}</strong> records
            </span>

            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
              <option value={0}>All</option>
            </select>
          </div>

          {pageSize > 0 && totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="px-2 font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
