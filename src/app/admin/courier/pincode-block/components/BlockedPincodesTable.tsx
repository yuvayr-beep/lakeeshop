'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  RefreshCw,
  Loader2,
  Filter,
  X,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Truck,
  Download,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { CourierPartner } from '@/types/courier';
import { ServiceablePincode } from '@/types/courierPincode';
import {
  logPincodeBlockCurl,
  logPincodeBlockResponse,
  logPincodeBlockError,
} from './PincodeBlockClient';

interface BlockedPincodesTableProps {
  couriers: CourierPartner[];
  selectedCourierId: string;
  onCourierChange: (courierId: string) => void;
  selectedShipMode: string;
  onShipModeChange: (shipMode: string) => void;
  refreshTrigger?: number;
  onPopulateUnblock?: (pincode: string, courierId: string, shipMode: string) => void;
}

const LIMIT_OPTIONS = [25, 50, 100, 200];

export default function BlockedPincodesTable({
  couriers,
  selectedCourierId,
  onCourierChange,
  selectedShipMode = 'SURFACE',
  onShipModeChange,
  refreshTrigger = 0,
  onPopulateUnblock,
}: BlockedPincodesTableProps) {
  // Table Data State
  const [blockedList, setBlockedList] = useState<ServiceablePincode[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [unblockingId, setUnblockingId] = useState<number | null>(null);

  // Filters State
  const [pincodeQuery, setPincodeQuery] = useState<string>('');
  const [debouncedPincode, setDebouncedPincode] = useState<string>('');

  // Pagination State
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(50);
  const [hasMore, setHasMore] = useState<boolean>(false);

  // Helper parser for NDJSON or JSON response format
  const parseNdjson = useCallback((raw: any): ServiceablePincode[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.filter((item) => item && typeof item === 'object');
    }
    if (typeof raw === 'object') {
      if (Array.isArray(raw.data)) {
        return raw.data.filter((item: any) => item && typeof item === 'object');
      }
      if (raw.data && typeof raw.data === 'object') return [raw.data];
      return [raw];
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return [];

      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter((item) => item && typeof item === 'object');
        }
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) {
            return parsed.data.filter((item: any) => item && typeof item === 'object');
          }
          if (parsed.data && typeof parsed.data === 'object') return [parsed.data];
          return [parsed];
        }
      } catch {}

      const list: ServiceablePincode[] = [];
      trimmed.split(/\r?\n/).forEach((line) => {
        const l = line.trim();
        if (l) {
          try {
            const item = JSON.parse(l);
            if (Array.isArray(item)) {
              item.forEach((sub) => {
                if (sub && typeof sub === 'object') list.push(sub);
              });
            } else if (item && typeof item === 'object') {
              if (Array.isArray(item.data)) {
                item.data.forEach((sub: any) => {
                  if (sub && typeof sub === 'object') list.push(sub);
                });
              } else {
                list.push(item);
              }
            }
          } catch (e) {
            console.error('Error parsing NDJSON line in BlockedPincodesTable:', l, e);
          }
        }
      });
      return list;
    }
    return [];
  }, []);

  // Debounce pincode search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedPincode(pincodeQuery.trim());
    }, 350);
    return () => clearTimeout(handler);
  }, [pincodeQuery]);

  // Reset to page 1 whenever courier, ship mode, pincode search, or limit changes
  useEffect(() => {
    setPage(1);
  }, [selectedCourierId, selectedShipMode, debouncedPincode, limit]);

  // Fetch Blocked Pincodes for the Selected Courier
  const fetchBlockedPincodes = useCallback(async () => {
    if (!selectedCourierId) {
      setBlockedList([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const offset = (page - 1) * limit;
    const endpoint = '/courier/pincodes/list';
    const params: Record<string, any> = {
      courierId: selectedCourierId,
      status: 'blocked',
      limit,
      offset,
    };

    if (selectedShipMode && selectedShipMode !== 'ALL') {
      params.shipMode = selectedShipMode;
    }
    if (debouncedPincode) {
      params.pincode = debouncedPincode;
    }

    const queryStr = Object.entries(params)
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    logPincodeBlockCurl(
      'GET',
      `${endpoint}?${queryStr}`,
      undefined,
      'application/x-ndjson, application/json, text/plain, */*'
    );

    try {
      const res = await axiosInstance.get(endpoint, {
        params,
        responseType: 'text',
        headers: {
          Accept: 'application/x-ndjson, application/json, text/plain, */*',
        },
      });

      const parsed = parseNdjson(res.data);
      logPincodeBlockResponse('GET', endpoint, res.status, parsed);
      setBlockedList(parsed);
      setHasMore(parsed.length >= limit);
    } catch (err: any) {
      logPincodeBlockError('GET', endpoint, err);
      console.error('Failed to load blocked pincodes:', err);
      const errMsg =
        err?.response?.data?.message || 'Failed to load blocked pincodes for the selected courier.';
      setError(errMsg);
      toast.error('Failed to load blocked pincodes');
      setBlockedList([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [selectedCourierId, page, limit, selectedShipMode, debouncedPincode, parseNdjson]);

  // Re-fetch when dependencies or refreshTrigger change
  useEffect(() => {
    fetchBlockedPincodes();
  }, [fetchBlockedPincodes, refreshTrigger]);

  // Client-side filter fallback in case server doesn't filter query params
  const displayedList = useMemo(() => {
    return blockedList.filter((item) => {
      let matches = true;
      if (debouncedPincode && item.pincode) {
        matches = matches && item.pincode.includes(debouncedPincode);
      }
      if (selectedShipMode && selectedShipMode !== 'ALL' && selectedShipMode !== 'BOTH') {
        const mode = (item.shipMode || item.serviceType || '').toUpperCase();
        matches = matches && mode === selectedShipMode.toUpperCase();
      }
      return matches;
    });
  }, [blockedList, debouncedPincode, selectedShipMode]);

  // Selected Courier Object helper
  const selectedCourierObj = useMemo(() => {
    return couriers.find((c) => String(c.id) === String(selectedCourierId));
  }, [couriers, selectedCourierId]);

  // Date Formatter helper
  const formatDate = (isoString?: string): string => {
    if (!isoString) return '-';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  // Quick Unblock Handler
  const handleQuickUnblock = async (item: ServiceablePincode) => {
    const courierIdVal = item.courierId || Number(selectedCourierId);
    if (!courierIdVal) {
      toast.error('Courier ID is missing');
      return;
    }

    const confirmMsg = `Are you sure you want to unblock pincode ${item.pincode} (${item.serviceName || item.serviceCode || item.shipMode || 'All Services'})?`;
    if (!window.confirm(confirmMsg)) return;

    setUnblockingId(item.id);
    const toastId = toast.loading(`Unblocking pincode ${item.pincode}...`);

    const payload = {
      courierId: courierIdVal,
      shipMode: item.shipMode || 'SURFACE',
      pincodes: [String(item.pincode)],
      remarks: 'Quick unblock from Blocked Pincodes Table',
      block: false,
    };

    const endpoint = '/courier/serviceable-pincodes/block-unblock';
    logPincodeBlockCurl('POST', endpoint, payload, 'application/json');

    try {
      const res = await axiosInstance.post(endpoint, payload, {
        headers: {
          accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });
      logPincodeBlockResponse('POST', endpoint, res.status, res.data);
      toast.success(`Successfully unblocked pincode ${item.pincode}!`, { id: toastId });
      // Refresh list
      fetchBlockedPincodes();
    } catch (err: any) {
      logPincodeBlockError('POST', endpoint, err);
      console.error('Quick unblock error:', err);
      const errMsg = err?.response?.data?.message || `Failed to unblock pincode ${item.pincode}`;
      toast.error(errMsg, { id: toastId });
    } finally {
      setUnblockingId(null);
    }
  };

  // Export current list to CSV
  const handleExportCSV = () => {
    if (displayedList.length === 0) {
      toast.error('No blocked pincodes to export');
      return;
    }

    const headers = [
      'Pincode',
      'Courier Code',
      'Courier Name',
      'Service Code',
      'Service Name',
      'Ship Mode',
      'Zone Code',
      'Zone Name',
      'Courier City',
      'COD Available',
      'Prepaid Available',
      'Delivery Days',
      'Remarks',
      'Updated By',
      'Updated At',
    ];

    const rows = displayedList.map((item) => [
      `"${item.pincode || ''}"`,
      `"${item.courierCode || ''}"`,
      `"${item.courierName || ''}"`,
      `"${item.serviceCode || ''}"`,
      `"${item.serviceName || ''}"`,
      `"${item.shipMode || item.serviceType || ''}"`,
      `"${item.zoneCode || ''}"`,
      `"${item.zoneName || ''}"`,
      `"${item.courierCityName || ''}"`,
      `"${item.codAvailable ? 'Yes' : 'No'}"`,
      `"${item.prepaidAvailable ? 'Yes' : 'No'}"`,
      `"${item.expectedDeliveryDays ?? ''}"`,
      `"${(item.remarks || '').replace(/"/g, '""')}"`,
      `"${item.updatedByName || item.createdByName || ''}"`,
      `"${item.updatedAt || item.createdAt || ''}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const courierTag = selectedCourierObj ? selectedCourierObj.courierCode : 'all';
    link.setAttribute('download', `blocked_pincodes_${courierTag}_page${page}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${displayedList.length} records to CSV`);
  };

  const hasActiveFilters =
    (selectedShipMode !== 'ALL' && selectedShipMode !== 'BOTH') || pincodeQuery.trim() !== '';

  const resetFilters = () => {
    onShipModeChange('ALL');
    setPincodeQuery('');
    setDebouncedPincode('');
  };

  const offset = (page - 1) * limit;

  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      {/* Table Header Section */}
      <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center font-bold bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400">
              <ShieldAlert size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800 dark:text-white leading-tight">
                  Blocked Pincodes List
                </h2>
                {selectedCourierObj && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
                    {selectedCourierObj.courierName} ({selectedCourierObj.courierCode})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All pincodes currently restricted / blocked from serviceability
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={displayedList.length === 0}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1.5 transition-colors shadow-sm"
              title="Export visible records to CSV"
            >
              <Download size={14} />
              Export CSV
            </button>

            <button
              type="button"
              onClick={fetchBlockedPincodes}
              disabled={loading || !selectedCourierId}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1.5 transition-colors shadow-sm"
              title="Refresh list"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Courier Selector in Table */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Truck size={12} />
              Courier Partner <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedCourierId}
              onChange={(e) => onCourierChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <option value="">-- Select Courier Partner --</option>
              {couriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courierName} ({c.courierCode})
                </option>
              ))}
            </select>
          </div>

          {/* Ship Mode Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Filter size={12} />
              Shipping Mode
            </label>
            <select
              value={selectedShipMode}
              onChange={(e) => onShipModeChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <option value="ALL">All Ship Modes</option>
              <option value="SURFACE">SURFACE</option>
              <option value="DP">DP</option>
              <option value="BOTH">BOTH</option>
              <option value="AIR">AIR</option>
            </select>
          </div>

          {/* Pincode Search Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Search size={12} />
              Search Pincode
            </label>
            <div className="relative">
              <input
                type="text"
                value={pincodeQuery}
                onChange={(e) => setPincodeQuery(e.target.value)}
                placeholder="Search 6-digit pin..."
                className="w-full pl-3 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              />
              {pincodeQuery && (
                <button
                  type="button"
                  onClick={() => setPincodeQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Page Limit Selector & Clear */}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                Per Page Limit
              </label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              >
                {LIMIT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} records
                  </option>
                ))}
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 rounded-xl transition-all flex items-center gap-1 shrink-0 h-[38px]"
                title="Reset filters"
              >
                <X size={14} />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Table Content */}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-left border-collapse min-w-[950px]">
          <thead>
            <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <th className="p-3.5 w-12 text-center">#</th>
              <th className="p-3.5">Pincode</th>
              <th className="p-3.5">Courier & Service</th>
              <th className="p-3.5 text-center">Ship Mode</th>
              <th className="p-3.5">Zone & City</th>
              <th className="p-3.5 text-center">Payment Options</th>
              <th className="p-3.5 text-center">Est. Delivery</th>
              <th className="p-3.5">Remarks</th>
              <th className="p-3.5">Updated By / Date</th>
              <th className="p-3.5 text-center">Status</th>
              <th className="p-3.5 text-center w-28">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
            {/* Case 1: No Courier Selected */}
            {!selectedCourierId ? (
              <tr>
                <td colSpan={11} className="py-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-3 max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center text-amber-500">
                      <Truck size={24} />
                    </div>
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      Select a Courier Partner
                    </p>
                    <p className="text-xs text-slate-400 text-center">
                      Choose a courier partner from the dropdown above to view all blocked pincodes
                      and manage serviceability.
                    </p>
                  </div>
                </td>
              </tr>
            ) : loading ? (
              /* Case 2: Loading State */
              <tr>
                <td colSpan={11} className="py-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Loading blocked pincodes for {selectedCourierObj?.courierName || 'courier'}...
                    </span>
                  </div>
                </td>
              </tr>
            ) : error ? (
              /* Case 3: Error State */
              <tr>
                <td colSpan={11} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto">
                    <AlertCircle size={28} className="text-red-500" />
                    <p className="text-sm font-bold text-red-600 dark:text-red-400">
                      Failed to Load Records
                    </p>
                    <p className="text-xs text-slate-500">{error}</p>
                    <button
                      type="button"
                      onClick={fetchBlockedPincodes}
                      className="mt-2 px-3 py-1.5 rounded-xl bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-200 transition-colors"
                    >
                      Try Again
                    </button>
                  </div>
                </td>
              </tr>
            ) : displayedList.length === 0 ? (
              /* Case 4: Empty State */
              <tr>
                <td colSpan={11} className="py-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600">
                      <ShieldCheck size={26} />
                    </div>
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      No Blocked Pincodes Found
                    </p>
                    <p className="text-xs text-slate-400 text-center">
                      {hasActiveFilters
                        ? 'No blocked pincodes match your selected search or shipping mode filter.'
                        : `No pincodes are currently blocked for ${selectedCourierObj?.courierName || 'this courier'}.`}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-1 text-xs font-bold text-[var(--primary)] hover:underline"
                      >
                        Clear search filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              /* Case 5: Data Rows */
              displayedList.map((item, idx) => {
                const sno = offset + idx + 1;
                const isItemUnblocking = unblockingId === item.id;

                return (
                  <tr
                    key={item.id || `${item.pincode}-${idx}`}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* Index */}
                    <td className="p-3.5 text-center font-bold text-slate-400">{sno}</td>

                    {/* Pincode */}
                    <td className="p-3.5">
                      <div className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-red-500 shrink-0" />
                        <span className="px-2.5 py-1 rounded-xl text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 shadow-2xs">
                          {item.pincode}
                        </span>
                      </div>
                    </td>

                    {/* Courier & Service */}
                    <td className="p-3.5">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-800 dark:text-slate-100 leading-tight">
                          {item.serviceName || item.serviceCode || 'Service'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.courierName || selectedCourierObj?.courierName || ''}{' '}
                          {item.courierCode ? `(${item.courierCode})` : ''}
                        </div>
                      </div>
                    </td>

                    {/* Ship Mode */}
                    <td className="p-3.5 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          (item.shipMode || item.serviceType) === 'SURFACE'
                            ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/50'
                            : (item.shipMode || item.serviceType) === 'DP'
                              ? 'bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 border border-purple-200/60 dark:border-purple-800/50'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.shipMode || item.serviceType || 'SURFACE'}
                      </span>
                    </td>

                    {/* Zone & City */}
                    <td className="p-3.5">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {item.courierCityName || item.cityName || '-'}
                        </div>
                        <div className="text-[10px] font-medium text-slate-400">
                          {item.zoneName || item.zoneCode
                            ? `Zone: ${item.zoneName || ''} (${item.zoneCode || ''})`
                            : '-'}
                        </div>
                      </div>
                    </td>

                    {/* Payment Options */}
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.codAvailable
                              ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          COD: {item.codAvailable ? 'YES' : 'NO'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.prepaidAvailable
                              ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          Prepaid: {item.prepaidAvailable ? 'YES' : 'NO'}
                        </span>
                      </div>
                    </td>

                    {/* Est. Delivery */}
                    <td className="p-3.5 text-center font-semibold text-slate-700 dark:text-slate-300">
                      {item.expectedDeliveryDays != null
                        ? `${item.expectedDeliveryDays} days`
                        : '-'}
                    </td>

                    {/* Remarks */}
                    <td className="p-3.5">
                      <span
                        className="text-slate-600 dark:text-slate-400 italic text-[11px] max-w-[180px] truncate block"
                        title={item.remarks || ''}
                      >
                        {item.remarks || 'NO SERVICE'}
                      </span>
                    </td>

                    {/* Updated By / Date */}
                    <td className="p-3.5">
                      <div className="space-y-0.5">
                        <div className="font-medium text-slate-700 dark:text-slate-300 text-[11px]">
                          {item.updatedByName || item.createdByName || '-'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatDate(item.updatedAt || item.createdAt)}
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="p-3.5 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900">
                        <ShieldAlert size={11} />
                        Blocked
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickUnblock(item)}
                          disabled={isItemUnblocking}
                          className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 text-[11px] font-bold transition-all disabled:opacity-50 flex items-center gap-1"
                          title="Quick unblock this pincode"
                        >
                          {isItemUnblocking ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <ShieldCheck size={12} />
                          )}
                          Unblock
                        </button>

                        {onPopulateUnblock && (
                          <button
                            type="button"
                            onClick={() =>
                              onPopulateUnblock(
                                item.pincode,
                                String(item.courierId || selectedCourierId),
                                item.shipMode || 'SURFACE'
                              )
                            }
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Fill pincode into form above"
                          >
                            <ExternalLink size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {selectedCourierId && displayedList.length > 0 && (
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50 text-xs">
          <div className="text-slate-500 dark:text-slate-400 font-medium">
            Showing{' '}
            <span className="font-bold text-slate-700 dark:text-slate-200">{offset + 1}</span> to{' '}
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {offset + displayedList.length}
            </span>{' '}
            records (Page {page})
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-all shadow-2xs"
            >
              <ChevronLeft size={14} />
              Previous
            </button>

            <span className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-white font-bold text-xs">
              {page}
            </span>

            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={!hasMore || loading}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-all shadow-2xs"
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
