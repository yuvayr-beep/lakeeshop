'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  History,
  FileSpreadsheet,
  Search,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  OrderExecutionItem,
  PreorderExecutionFilters,
  EXECUTION_STATUS_NAMES,
} from '@/types/preorder';
import { PreorderShortageReason } from '@/types/preorderMaster';
import { preorderService } from '@/services/preorder.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import PreorderStatusBadge from '../../components/PreorderStatusBadge';
import PreorderTimelineDrawer from '../../components/PreorderTimelineDrawer';
import ClientSearchDropdown from '../../components/ClientSearchDropdown';

export default function PreorderAuditHistoryClient() {
  const todayStr = new Date().toISOString().split('T')[0];

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [preorderTypeFilter, setPreorderTypeFilter] = useState<'ALL' | '1' | '2'>('ALL');
  const [activePreorderFilter, setActivePreorderFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>(
    'ALL'
  );
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [shortageReasonId, setShortageReasonId] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('2026-01-01');
  const [dateTo, setDateTo] = useState<string>(todayStr);

  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [selectedBuId, setSelectedBuId] = useState<string>('ALL');

  // Master Data
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [shortageReasons, setShortageReasons] = useState<PreorderShortageReason[]>([]);

  // Table Data
  const [executions, setExecutions] = useState<OrderExecutionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);

  // Timeline Drawer
  const [timelineExecution, setTimelineExecution] = useState<OrderExecutionItem | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(15);

  // 1. Fetch Clients & Shortage Reasons
  useEffect(() => {
    const fetchMasterData = async () => {
      try {
        const [clientList, reasons] = await Promise.all([
          singleOrderService.getClients(),
          preorderService.getShortageReasons(),
        ]);
        setClients(clientList || []);
        setShortageReasons(reasons || []);
      } catch (err) {
        console.warn('Failed to load master data:', err);
      }
    };
    fetchMasterData();
  }, []);

  // 2. Fetch Historical Pre-Orders (hasPreorderDate = true)
  const fetchAuditHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const filters: PreorderExecutionFilters = {
        hasPreorderDate: true,
      };

      if (preorderTypeFilter !== 'ALL') {
        filters.preorderType = Number(preorderTypeFilter) as 1 | 2;
      }
      if (activePreorderFilter === 'ACTIVE') {
        filters.isPreorder = true;
      } else if (activePreorderFilter === 'RESOLVED') {
        filters.isPreorder = false;
      }

      if (statusFilter !== 'ALL') {
        filters.executionStatus = Number(statusFilter);
      }
      if (shortageReasonId !== 'ALL') {
        filters.shortageReasonId = Number(shortageReasonId);
      }
      if (dateFrom) filters.preorderDateFrom = dateFrom;
      if (dateTo) filters.preorderDateTo = dateTo;
      if (selectedClientId !== 'ALL') filters.clientId = selectedClientId;
      if (selectedBuId !== 'ALL') filters.businessUnitId = selectedBuId;

      const data = await preorderService.getExecutions(filters);
      setExecutions(data || []);
    } catch (err: any) {
      console.error('Failed to load preorder audit records:', err);
      setError('Failed to fetch historical preorder executions.');
    } finally {
      setLoading(false);
    }
  }, [
    preorderTypeFilter,
    activePreorderFilter,
    statusFilter,
    shortageReasonId,
    dateFrom,
    dateTo,
    selectedClientId,
    selectedBuId,
  ]);

  useEffect(() => {
    fetchAuditHistory();
  }, [fetchAuditHistory]);

  // Business Units for selected client
  const buOptions = useMemo(() => {
    if (selectedClientId === 'ALL') return [];
    const client = clients.find((c) => String(c.id) === String(selectedClientId));
    return client?.businessUnits || [];
  }, [clients, selectedClientId]);

  // Client search filter
  const filteredExecutions = useMemo(() => {
    if (!searchQuery.trim()) return executions;
    const q = searchQuery.toLowerCase().trim();
    return executions.filter((e) => {
      const refMatch = e.executionRefNo?.toLowerCase().includes(q) ?? false;
      const orderRefMatch = e.orderRefNo?.toLowerCase().includes(q) ?? false;
      const clientOrderMatch = e.clientOrderNo?.toLowerCase().includes(q) ?? false;
      const awbMatch = e.awbNumber?.toLowerCase().includes(q) ?? false;
      const prodMatch = (e.productName || e.productCode)?.toLowerCase().includes(q) ?? false;
      const custMatch = [e.customerFirstName, e.customerLastName, e.customerName, e.city]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
      const reasonMatch = e.shortageReasonName?.toLowerCase().includes(q) ?? false;
      return (
        refMatch ||
        orderRefMatch ||
        clientOrderMatch ||
        awbMatch ||
        prodMatch ||
        custMatch ||
        reasonMatch
      );
    });
  }, [executions, searchQuery]);

  // Aggregated Stats
  const stats = useMemo(() => {
    const total = executions.length;
    const active = executions.filter((e) => e.isPreorder).length;
    const outscanned = executions.filter((e) => e.executionStatus === 7).length;
    const cancelled = executions.filter((e) => e.executionStatus === 15).length;
    return { total, active, outscanned, cancelled };
  }, [executions]);

  // Pagination
  const paginatedExecutions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredExecutions.slice(start, start + itemsPerPage);
  }, [filteredExecutions, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredExecutions.length / itemsPerPage));

  // Excel Report Download
  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const filters: PreorderExecutionFilters = {
        hasPreorderDate: true,
      };
      if (preorderTypeFilter !== 'ALL') filters.preorderType = Number(preorderTypeFilter) as 1 | 2;
      if (shortageReasonId !== 'ALL') filters.shortageReasonId = Number(shortageReasonId);
      if (dateFrom) filters.preorderDateFrom = dateFrom;
      if (dateTo) filters.preorderDateTo = dateTo;
      if (selectedClientId !== 'ALL') filters.clientId = selectedClientId;

      const blob = await preorderService.downloadExcelReport(filters);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `preorders_historical_audit_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Historical Pre-Orders audit report downloaded successfully.');
    } catch (err) {
      console.error('Export Excel failed:', err);
      toast.error('Failed to download Excel audit report.');
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-3 overflow-hidden font-sans">
      {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS - MATCHING CURRENT-STATUS REPORT) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          {/* Inline Summary Statistics */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {/* Stats 1: Total Converted */}
            <div className="flex items-center gap-1.5 shrink-0">
              <History size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Total Converted:
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {stats.total}{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  ({executions.length} historical)
                </span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 2: Active Pre-Orders */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-orange-600 dark:text-orange-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Active Pre-Orders:
              </span>
              <span className="font-bold text-orange-600 dark:text-orange-400">
                {stats.active} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 3: Outscanned / Fulfilled */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Outscanned / Fulfilled:
              </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {stats.outscanned} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Stats 4: Cancelled */}
            <div className="flex items-center gap-1.5 shrink-0">
              <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Cancelled:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {stats.cancelled} units
              </span>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Box */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search by Ref, AWB, SKU, Customer..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-purple-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
            </div>

            {/* Type Filter */}
            <select
              value={preorderTypeFilter}
              onChange={(e) => {
                setPreorderTypeFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-purple-500 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              <option value="ALL">All Types</option>
              <option value="1">Type 1: Advance Pre-Order</option>
              <option value="2">Type 2: Warehouse Shortage</option>
            </select>

            {/* Active vs Resolved */}
            <select
              value={activePreorderFilter}
              onChange={(e) => {
                setActivePreorderFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-purple-500 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              <option value="ALL">All States (Active & Released)</option>
              <option value="ACTIVE">Currently Active Pre-Orders</option>
              <option value="RESOLVED">Resolved / Completed Pre-Orders</option>
            </select>

            {/* Shortage Reason Filter */}
            {shortageReasons.length > 0 && (
              <select
                value={shortageReasonId}
                onChange={(e) => {
                  setShortageReasonId(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-purple-500 text-slate-700 dark:text-slate-300 font-medium cursor-pointer max-w-[200px] truncate"
              >
                <option value="ALL">All Shortage Reasons</option>
                {shortageReasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reasonName || r.reasonCode}
                  </option>
                ))}
              </select>
            )}

            {/* Execution Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-purple-500 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              <option value="ALL">All Execution Statuses</option>
              {Object.entries(EXECUTION_STATUS_NAMES).map(([val, name]) => (
                <option key={val} value={val}>
                  [{val}] {name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filters & Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/60">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase font-bold text-slate-400">
                Pre-Order Date:
              </span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
              />

              {/* Client Filter */}
              <ClientSearchDropdown
                clients={clients}
                selectedClientId={selectedClientId}
                onSelectClient={(id) => {
                  setSelectedClientId(id);
                  setSelectedBuId('ALL');
                  setCurrentPage(1);
                }}
              />

              {/* Business Unit Filter */}
              {buOptions.length > 0 && (
                <select
                  value={selectedBuId}
                  onChange={(e) => {
                    setSelectedBuId(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
                >
                  <option value="ALL">All Business Units</option>
                  {buOptions.map((bu) => (
                    <option key={bu.id} value={bu.id}>
                      {bu.unitName || bu.unitCode}
                    </option>
                  ))}
                </select>
              )}

              {/* Reload */}
              <button
                onClick={fetchAuditHistory}
                disabled={loading}
                className="h-8 w-8 flex items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-50 shadow-xs transition-colors shrink-0"
                title="Refresh Audit Records"
              >
                <RefreshCw size={13} className={loading ? 'animate-spin text-purple-500' : ''} />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportExcel}
                disabled={exportingExcel || executions.length === 0}
                className="flex items-center gap-1.5 h-8 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg shadow-xs transition-all shrink-0"
              >
                {exportingExcel ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <FileSpreadsheet size={13} />
                )}
                Export Excel Report
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-2">
            <RefreshCw size={28} className="animate-spin text-purple-500 mb-2" />
            <p className="text-sm font-semibold">Streaming historical pre-order audit records...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <AlertCircle size={32} className="text-rose-500 mb-2" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{error}</p>
            <button
              onClick={fetchAuditHistory}
              className="mt-3 px-4 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-xl"
            >
              Retry
            </button>
          </div>
        ) : paginatedExecutions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400 px-4 text-center">
            <History size={40} className="text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No historical pre-orders found
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No records match your selected date range and filter criteria.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-auto scrollbar-thin">
            <table className="w-full text-left border-collapse table-fixed min-w-[1100px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider">
                  <th className="w-12 py-3 px-3 text-center">#</th>
                  <th className="w-44 py-3 px-3">Execution Ref</th>
                  <th className="w-40 py-3 px-3">Pre-Order Date</th>
                  <th className="w-44 py-3 px-3">Client / BU</th>
                  <th className="py-3 px-3">Product / SKU</th>
                  <th className="w-16 py-3 px-3 text-center">Qty</th>
                  <th className="w-40 py-3 px-3">Customer</th>
                  <th className="w-60 py-3 px-3 text-center">Current Lifecycle Status</th>
                  <th className="w-24 py-3 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {paginatedExecutions.map((item, idx) => {
                  return (
                    <tr
                      key={item.executionId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {(currentPage - 1) * itemsPerPage + idx + 1}
                      </td>

                      <td className="py-3 px-3 font-mono">
                        <span className="font-bold text-blue-600 dark:text-blue-400 block truncate">
                          {item.executionRefNo}
                        </span>
                        <span className="text-[10px] text-slate-400 font-sans block truncate">
                          Ref:{' '}
                          {item.clientOrderNo || item.orderRefNo || `#${item.parentOrderId || '-'}`}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-700 dark:text-slate-300 block truncate">
                          {item.preorderDate
                            ? new Date(item.preorderDate).toLocaleDateString()
                            : '-'}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          Created:{' '}
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {item.clientName || `Client #${item.clientId}`}
                        </span>
                        {item.businessUnitName && (
                          <span className="text-[10px] text-slate-400 block truncate">
                            BU: {item.businessUnitName}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {item.productName || item.productCode || '-'}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          SKU:{' '}
                          {item.productCode ||
                            item.clientProductCode ||
                            `#${item.productId || '-'}`}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        {item.executionQty || item.quantity || 1}
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-700 dark:text-slate-300 block truncate">
                          {[item.customerFirstName, item.customerLastName]
                            .filter(Boolean)
                            .join(' ') ||
                            item.customerName ||
                            'Customer'}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          {[item.city, item.state].filter(Boolean).join(', ') ||
                            item.pincode ||
                            '-'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center">
                        <PreorderStatusBadge execution={item} />
                      </td>

                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => setTimelineExecution(item)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-1"
                          title="View Audit Timeline"
                        >
                          <History size={12} /> Timeline
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!loading && !error && filteredExecutions.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0">
            <div className="text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * itemsPerPage + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * itemsPerPage, filteredExecutions.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {filteredExecutions.length}
              </span>{' '}
              records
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
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-2 font-semibold">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Timeline Side Drawer */}
      <PreorderTimelineDrawer
        execution={timelineExecution}
        onClose={() => setTimelineExecution(null)}
      />
    </div>
  );
}
