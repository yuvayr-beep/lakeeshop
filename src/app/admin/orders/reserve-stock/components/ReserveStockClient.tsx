'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Plus,
  Eye,
  ArrowUpRight,
  Ban,
  ChevronDown,
  Check,
  X,
  Loader2,
  Package,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { ensureProductCatalogLoaded } from '@/lib/productCatalogSearch';
import { stockReservationService } from '@/services/stockReservation.service';
import { StockReservation, StockReservationStatus } from '@/types/stockReservation';
import CreateReservationModal from './CreateReservationModal';
import {
  ProductMeta,
  ReservationDetailModal,
  ReleaseReservationModal,
  CancelReservationModal,
} from './ReservationActionModals';

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PARTIALLY_RELEASED', label: 'Partially Released' },
  { value: 'RELEASED', label: 'Released' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const STATUS_BADGE_MAP: Record<string, string> = {
  ACTIVE:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  PARTIALLY_RELEASED:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
  RELEASED:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
  CANCELLED:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
};

export default function ReserveStockClient() {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(true);
  const [productMetaMap, setProductMetaMap] = useState<Record<number, ProductMeta>>({});

  // Server Filters
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StockReservationStatus>('ALL');
  const [localSearch, setLocalSearch] = useState<string>('');

  // Searchable Client Filter Dropdown
  const [clientSearch, setClientSearch] = useState<string>('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState<boolean>(false);
  const [highlightedClientIdx, setHighlightedClientIdx] = useState<number>(0);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // List State
  const [reservations, setReservations] = useState<StockReservation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [detailTarget, setDetailTarget] = useState<StockReservation | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<StockReservation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<StockReservation | null>(null);

  // Load clients & background product metadata
  useEffect(() => {
    let active = true;
    singleOrderService
      .getClients()
      .then((list) => {
        if (active) setClients(list || []);
      })
      .catch((err) => console.warn('Failed to fetch clients:', err))
      .finally(() => {
        if (active) setLoadingClients(false);
      });

    ensureProductCatalogLoaded()
      .then((catalog) => {
        if (!active || !Array.isArray(catalog)) return;
        const map: Record<number, ProductMeta> = {};
        catalog.forEach((p) => {
          const pid = Number(p.id ?? p.productId ?? p.productid ?? 0);
          if (pid > 0) {
            map[pid] = {
              name: String(p.baseProductName || p.productName || p.name || `Product #${pid}`),
              sku: String(p.defaultSku || p.productCode || p.skuCode || p.sku || ''),
            };
          }
        });
        setProductMetaMap(map);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Click outside client dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clientNameMap = useMemo(() => {
    const map: Record<number, string> = {};
    clients.forEach((c) => {
      map[c.id] = `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`;
    });
    return map;
  }, [clients]);

  const buNameMap = useMemo(() => {
    const map: Record<number, string> = {};
    clients.forEach((c) => {
      (c.businessUnits || []).forEach((bu) => {
        map[bu.id] = bu.unitName || bu.unitCode || `BU #${bu.id}`;
      });
    });
    return map;
  }, [clients]);

  const filterClientOptions = useMemo(() => {
    const base = clients.map((c) => ({
      id: String(c.id),
      label: `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`,
    }));
    const q = clientSearch.trim().toLowerCase();
    const matched = q ? base.filter((c) => c.label.toLowerCase().includes(q)) : base;
    if (!q || 'all clients'.includes(q)) {
      return [{ id: 'ALL', label: 'All Clients' }, ...matched];
    }
    return matched;
  }, [clients, clientSearch]);

  useEffect(() => {
    setHighlightedClientIdx(0);
  }, [clientSearch]);

  const selectedFilterClientLabel = useMemo(() => {
    if (selectedClientId === 'ALL') return 'All Clients';
    const c = clients.find((item) => String(item.id) === selectedClientId);
    return c
      ? `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`
      : `Client #${selectedClientId}`;
  }, [clients, selectedClientId]);

  // Fetch Reservations from API
  const fetchReservations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await stockReservationService.getReservations({
        clientId: selectedClientId !== 'ALL' ? selectedClientId : undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
      });
      const sorted = [...list].sort((a, b) => (b.id || 0) - (a.id || 0));
      setReservations(sorted);
    } catch (err: any) {
      console.error('Failed to load stock reservations:', err);
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to load stock reservations.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedClientId, selectedStatus]);

  useEffect(() => {
    fetchReservations();
  }, [fetchReservations]);

  // Client-side quick search
  const filteredReservations = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q) return reservations;
    const tokens = q.split(/\s+/).filter(Boolean);
    return reservations.filter((r) => {
      const clientText = clientNameMap[r.clientId] || '';
      const buText = r.businessUnitId ? buNameMap[r.businessUnitId] || '' : '';
      const itemsText = (r.items || [])
        .map((it) => {
          const meta = productMetaMap[it.productId];
          return `${it.productId} ${meta?.name || ''} ${meta?.sku || ''}`;
        })
        .join(' ');
      const haystack = [
        r.id,
        r.reservationRefNo,
        r.clientPoRef,
        r.reservationStatus,
        r.remarks,
        clientText,
        buText,
        itemsText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q) || tokens.every((tok) => haystack.includes(tok));
    });
  }, [reservations, localSearch, clientNameMap, buNameMap, productMetaMap]);

  // Summary Stats
  const stats = useMemo(() => {
    let activeCount = 0;
    let partialCount = 0;
    let reservedUnits = 0;
    let releasedUnits = 0;
    let cancelledUnits = 0;

    filteredReservations.forEach((r) => {
      if (r.reservationStatus === 'ACTIVE') activeCount++;
      if (r.reservationStatus === 'PARTIALLY_RELEASED') partialCount++;
      reservedUnits += Number(r.totalReservedUnits || 0);
      releasedUnits += Number(r.totalReleasedUnits || 0);
      cancelledUnits += Number(r.totalCancelledUnits || 0);
    });

    return {
      total: filteredReservations.length,
      activeCount,
      partialCount,
      reservedUnits,
      releasedUnits,
      cancelledUnits,
    };
  }, [filteredReservations]);

  const upsertReservation = (updated: StockReservation) => {
    setReservations((prev) => {
      const idx = prev.findIndex((r) => r.id === updated.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = updated;
        return next;
      }
      return [updated, ...prev];
    });
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Reservations
          </span>
          <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
            {stats.total}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/70 dark:border-emerald-900/50 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
            Active Holds
          </span>
          <span className="text-lg font-black text-emerald-700 dark:text-emerald-300 font-mono">
            {stats.activeCount}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-900/50 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
            Partial Release
          </span>
          <span className="text-lg font-black text-amber-700 dark:text-amber-300 font-mono">
            {stats.partialCount}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Reserved Units
          </span>
          <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
            {stats.reservedUnits}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Released Units
          </span>
          <span className="text-lg font-black text-blue-600 dark:text-blue-400 font-mono">
            {stats.releasedUnits}
          </span>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Cancelled Units
          </span>
          <span className="text-lg font-black text-rose-600 dark:text-rose-400 font-mono">
            {stats.cancelledUnits}
          </span>
        </div>
      </div>

      {/* Filters & Primary Actions Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-2xs flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1">
          {/* Client Filter (Searchable Dropdown) */}
          <div className="w-full sm:w-64 relative" ref={clientDropdownRef}>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Client
            </label>
            <button
              type="button"
              disabled={loadingClients}
              onClick={() => {
                setClientDropdownOpen((p) => !p);
                setTimeout(() => clientSearchInputRef.current?.focus(), 30);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                  e.preventDefault();
                  setClientDropdownOpen(true);
                  setTimeout(() => clientSearchInputRef.current?.focus(), 30);
                }
              }}
              className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="truncate mr-2">{selectedFilterClientLabel}</span>
              <ChevronDown
                size={14}
                className={`text-slate-400 shrink-0 transition-transform ${clientDropdownOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {clientDropdownOpen && (
              <div className="absolute left-0 top-full mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-40 overflow-hidden">
                <div className="p-2 border-b border-slate-100 dark:border-slate-700/60">
                  <div className="relative flex items-center">
                    <Search
                      size={13}
                      className="absolute left-2.5 text-slate-400 pointer-events-none"
                    />
                    <input
                      ref={clientSearchInputRef}
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          if (filterClientOptions.length > 0) {
                            setHighlightedClientIdx((p) =>
                              p < filterClientOptions.length - 1 ? p + 1 : 0
                            );
                          }
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          if (filterClientOptions.length > 0) {
                            setHighlightedClientIdx((p) =>
                              p > 0 ? p - 1 : filterClientOptions.length - 1
                            );
                          }
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const target =
                            filterClientOptions[highlightedClientIdx] || filterClientOptions[0];
                          if (target) {
                            setSelectedClientId(target.id);
                            setClientDropdownOpen(false);
                            setClientSearch('');
                          }
                        } else if (e.key === 'Escape') {
                          setClientDropdownOpen(false);
                        }
                      }}
                      placeholder="Search client..."
                      className="w-full h-7 pl-8 pr-6 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                  {filterClientOptions.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">No clients found</div>
                  ) : (
                    filterClientOptions.map((opt, idx) => {
                      const isSelected = selectedClientId === opt.id;
                      const isHighlighted = idx === highlightedClientIdx;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onMouseEnter={() => setHighlightedClientIdx(idx)}
                          onClick={() => {
                            setSelectedClientId(opt.id);
                            setClientDropdownOpen(false);
                            setClientSearch('');
                          }}
                          className={`w-full px-2.5 py-1.5 text-xs text-left rounded-lg flex items-center justify-between cursor-pointer ${
                            isHighlighted
                              ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 font-bold'
                              : isSelected
                                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                          }`}
                        >
                          <span className="truncate mr-2">{opt.label}</span>
                          {isSelected && <Check size={12} className="text-blue-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Status Filter */}
          <div className="w-full sm:w-48">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Reservation Status
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Search */}
          <div className="w-full sm:w-72">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Quick Filter
            </label>
            <div className="relative">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Ref No, PO Ref, Product, SKU, Remarks..."
                className="w-full h-9 pl-8 pr-7 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => setLocalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchReservations}
            disabled={loading}
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>Reserve Stock</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Reservations Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2 text-xs">
            <Loader2 size={22} className="animate-spin text-emerald-600" />
            <span>Loading stock reservations...</span>
          </div>
        ) : filteredReservations.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center px-4 gap-2">
            <ShieldCheck size={34} className="text-slate-300 dark:text-slate-700" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              No stock reservations found
            </p>
            <p className="text-xs text-slate-400 max-w-md">
              Try changing the client/status filters or click &ldquo;Reserve Stock&rdquo; to create
              a new inventory reservation.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Reservation Ref / PO</th>
                  <th className="py-3 px-4">Client / BU</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4 text-center">Units (Res / Rel / Can)</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReservations.map((res) => {
                  const canAct =
                    (res.reservationStatus === 'ACTIVE' ||
                      res.reservationStatus === 'PARTIALLY_RELEASED') &&
                    res.totalReservedUnits > 0;
                  const badgeClass =
                    STATUS_BADGE_MAP[res.reservationStatus] ||
                    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300';

                  return (
                    <tr
                      key={res.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(res)}
                          className="font-mono font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer text-left"
                        >
                          {res.reservationRefNo}
                        </button>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          PO: {res.clientPoRef || '—'} · #{res.id}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {clientNameMap[res.clientId] || `Client #${res.clientId}`}
                        </div>
                        {res.businessUnitId && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {buNameMap[res.businessUnitId] || `BU #${res.businessUnitId}`}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top max-w-[260px]">
                        {(res.items || []).slice(0, 2).map((item, idx) => {
                          const meta = productMetaMap[item.productId];
                          return (
                            <div
                              key={`${item.productId}-${idx}`}
                              className="flex items-center gap-1.5 text-[11px] truncate"
                              title={`${meta?.name || `Product #${item.productId}`} (${meta?.sku || item.productId})`}
                            >
                              <Package size={11} className="text-slate-400 shrink-0" />
                              <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                                {meta?.name || `Product #${item.productId}`}
                              </span>
                              <span className="font-mono text-slate-400 shrink-0">
                                ({item.reservedQty + item.releasedQty + item.cancelledQty})
                              </span>
                            </div>
                          );
                        })}
                        {(res.items?.length || 0) > 2 && (
                          <button
                            type="button"
                            onClick={() => setDetailTarget(res)}
                            className="text-[10px] font-bold text-blue-600 hover:underline mt-0.5 cursor-pointer"
                          >
                            +{(res.items?.length || 0) - 2} more items
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-center">
                        <div className="inline-flex items-center gap-1.5 font-mono font-bold text-[11px]">
                          <span
                            className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            title="Remaining Reserved Units"
                          >
                            {res.totalReservedUnits}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">/</span>
                          <span
                            className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300"
                            title="Released Units"
                          >
                            {res.totalReleasedUnits}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">/</span>
                          <span
                            className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                            title="Cancelled Units"
                          >
                            {res.totalCancelledUnits}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        {res.expiryDate ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            <Calendar size={11} className="text-slate-400" />
                            {res.expiryDate}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-[10px] font-bold rounded-full border whitespace-nowrap ${badgeClass}`}
                        >
                          {res.reservationStatus}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top max-w-[180px]">
                        <p
                          className="truncate text-slate-600 dark:text-slate-300"
                          title={res.remarks || ''}
                        >
                          {res.remarks || '—'}
                        </p>
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(res)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="View Reservation Details"
                          >
                            <Eye size={13} />
                          </button>
                          {canAct && (
                            <>
                              <button
                                type="button"
                                onClick={() => setReleaseTarget(res)}
                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                title="Release Reserved Stock"
                              >
                                <ArrowUpRight size={12} />
                                <span>Release</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setCancelTarget(res)}
                                className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300 transition-colors cursor-pointer"
                                title="Cancel Remaining Reservation"
                              >
                                <Ban size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      <CreateReservationModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        clients={clients}
        onCreated={(created) => {
          upsertReservation(created);
          fetchReservations();
        }}
      />

      <ReservationDetailModal
        reservationId={detailTarget?.id ?? null}
        initialData={detailTarget}
        clientNameMap={clientNameMap}
        buNameMap={buNameMap}
        productMetaMap={productMetaMap}
        onClose={() => setDetailTarget(null)}
        onRequestRelease={(r) => setReleaseTarget(r)}
        onRequestCancel={(r) => setCancelTarget(r)}
      />

      <ReleaseReservationModal
        reservation={releaseTarget}
        productMetaMap={productMetaMap}
        onClose={() => setReleaseTarget(null)}
        onReleased={(updated) => {
          upsertReservation(updated);
          fetchReservations();
        }}
      />

      <CancelReservationModal
        reservation={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={(updated) => {
          upsertReservation(updated);
          fetchReservations();
        }}
      />
    </div>
  );
}
