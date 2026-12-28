'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Gauge,
  Search,
  RefreshCw,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Pencil,
  Check,
  X,
  Info,
  Truck,
  ShieldCheck,
  Clock,
  Activity,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  awbConcurrencyService,
  CourierServiceSummary,
  CourierAwbConcurrencyDetail,
} from '@/services/awbConcurrency.service';

interface ConcurrencyEntry {
  loading: boolean;
  error?: string;
  detail?: CourierAwbConcurrencyDetail | null;
}

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('en-IN');
  } catch {
    return iso;
  }
};

export default function AwbConcurrencyClient() {
  const [services, setServices] = useState<CourierServiceSummary[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Map by courierService.id -> concurrency status & data
  const [concurrencyMap, setConcurrencyMap] = useState<Record<number, ConcurrencyEntry>>({});

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | string>('ALL');

  // Inline table edit state
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [savingServiceId, setSavingServiceId] = useState<number | null>(null);

  // Details & Edit Popup Modal state
  const [detailModalService, setDetailModalService] = useState<CourierServiceSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailData, setDetailData] = useState<CourierAwbConcurrencyDetail | null>(null);
  const [modalEditValue, setModalEditValue] = useState<string>('');
  const [modalSaving, setModalSaving] = useState(false);

  // Fetch concurrency for all courier services with bounded parallelism
  const fetchAllConcurrencies = useCallback(async (serviceList: CourierServiceSummary[]) => {
    if (serviceList.length === 0) return;

    const initialMap: Record<number, ConcurrencyEntry> = {};
    serviceList.forEach((s) => {
      initialMap[s.id] = { loading: true };
    });
    setConcurrencyMap(initialMap);

    const queue = [...serviceList];
    const WORKER_COUNT = 6;

    const runWorker = async () => {
      while (queue.length > 0) {
        const svc = queue.shift();
        if (!svc) break;
        try {
          const detail = await awbConcurrencyService.getCourierConcurrency(svc.id);
          setConcurrencyMap((prev) => ({
            ...prev,
            [svc.id]: { loading: false, detail },
          }));
        } catch (err: any) {
          const msg =
            err?.response?.data?.message || err?.message || 'Not configured';
          setConcurrencyMap((prev) => ({
            ...prev,
            [svc.id]: { loading: false, error: msg, detail: null },
          }));
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(WORKER_COUNT, serviceList.length) }, () => runWorker())
    );
  }, []);

  const loadCourierServices = useCallback(async () => {
    setLoadingServices(true);
    setLoadError('');
    setEditingServiceId(null);
    try {
      const list = await awbConcurrencyService.getAllCourierServices();
      const sorted = [...list].sort((a, b) => {
        if (Boolean(a.status) !== Boolean(b.status)) return a.status ? -1 : 1;
        return (a.serviceName || '').localeCompare(b.serviceName || '');
      });
      setServices(sorted);
      setLoadingServices(false);
      fetchAllConcurrencies(sorted);
    } catch (err: any) {
      console.error('Failed to fetch courier services:', err);
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to load courier services.';
      setLoadError(msg);
      toast.error(msg);
      setLoadingServices(false);
    }
  }, [fetchAllConcurrencies]);

  useEffect(() => {
    loadCourierServices();
  }, [loadCourierServices]);

  // Distinct service types for filter
  const serviceTypes = useMemo(() => {
    const types = new Set<string>();
    services.forEach((s) => {
      if (s.serviceType) types.add(String(s.serviceType).toUpperCase());
    });
    return Array.from(types).sort();
  }, [services]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      if (statusFilter === 'ACTIVE' && !s.status) return false;
      if (statusFilter === 'INACTIVE' && s.status) return false;
      if (typeFilter !== 'ALL' && String(s.serviceType || '').toUpperCase() !== typeFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const conc = concurrencyMap[s.id]?.detail;
        return (
          s.serviceCode?.toLowerCase().includes(q) ||
          s.serviceName?.toLowerCase().includes(q) ||
          s.serviceType?.toLowerCase().includes(q) ||
          conc?.courierName?.toLowerCase().includes(q) ||
          String(s.id).includes(q) ||
          String(s.courierId).includes(q)
        );
      }
      return true;
    });
  }, [services, statusFilter, typeFilter, searchQuery, concurrencyMap]);

  // Stats
  const stats = useMemo(() => {
    const total = services.length;
    const active = services.filter((s) => Boolean(s.status)).length;
    const inactive = total - active;
    const loadedConcurrencies = Object.values(concurrencyMap).filter((e) => e.detail).length;
    return { total, active, inactive, loadedConcurrencies };
  }, [services, concurrencyMap]);

  // Inline Edit Handlers
  const handleStartInlineEdit = (svc: CourierServiceSummary) => {
    const currentVal = concurrencyMap[svc.id]?.detail?.awbJobConcurrency;
    setEditingServiceId(svc.id);
    setEditValue(currentVal !== undefined && currentVal !== null ? String(currentVal) : '');
  };

  const handleSaveInlineEdit = async (svc: CourierServiceSummary) => {
    const parsed = Number(editValue.trim());
    if (!editValue.trim() || !Number.isInteger(parsed) || parsed < 1) {
      toast.warning('Please enter a valid positive whole number (minimum 1)');
      return;
    }

    setSavingServiceId(svc.id);
    try {
      const res = await awbConcurrencyService.updateCourierConcurrency(svc.id, parsed);
      setConcurrencyMap((prev) => ({
        ...prev,
        [svc.id]: { loading: false, detail: res.data },
      }));
      setEditingServiceId(null);
      toast.success(res.message || `Updated ${svc.serviceName} concurrency to ${parsed}`);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to update AWB concurrency';
      toast.error(msg);
    } finally {
      setSavingServiceId(null);
    }
  };

  // Details Modal Open Handler (always fetches live GET /order/execution/awb-assignment/courier/{id}/concurrency)
  const handleOpenDetailModal = async (svc: CourierServiceSummary) => {
    setDetailModalService(svc);
    setDetailLoading(true);
    setDetailError('');
    const cached = concurrencyMap[svc.id]?.detail ?? null;
    setDetailData(cached);
    setModalEditValue(
      cached?.awbJobConcurrency !== undefined && cached?.awbJobConcurrency !== null
        ? String(cached.awbJobConcurrency)
        : ''
    );

    try {
      const fresh = await awbConcurrencyService.getCourierConcurrency(svc.id);
      setDetailData(fresh);
      setModalEditValue(String(fresh.awbJobConcurrency ?? ''));
      setConcurrencyMap((prev) => ({
        ...prev,
        [svc.id]: { loading: false, detail: fresh },
      }));
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to load concurrency details for this courier service.';
      setDetailError(msg);
      if (!cached) {
        setDetailData(null);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveModalEdit = async () => {
    if (!detailModalService) return;
    const parsed = Number(modalEditValue.trim());
    if (!modalEditValue.trim() || !Number.isInteger(parsed) || parsed < 1) {
      toast.warning('Please enter a valid positive whole number (minimum 1)');
      return;
    }

    setModalSaving(true);
    try {
      const res = await awbConcurrencyService.updateCourierConcurrency(
        detailModalService.id,
        parsed
      );
      setDetailData(res.data);
      setDetailError('');
      setModalEditValue(String(res.data?.awbJobConcurrency ?? parsed));
      setConcurrencyMap((prev) => ({
        ...prev,
        [detailModalService.id]: { loading: false, detail: res.data },
      }));
      toast.success(
        res.message || `Updated ${detailModalService.serviceName} concurrency to ${parsed}`
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to update AWB concurrency';
      toast.error(msg);
    } finally {
      setModalSaving(false);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Top Filter & Summary Strip */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Gauge size={16} className="text-blue-600 dark:text-blue-400" />
              <span className="font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Courier Services ({stats.total})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-600" />
              <span className="text-slate-500">Active:</span>
              <span className="font-bold text-emerald-600">{stats.active}</span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <XCircle size={14} className="text-slate-400" />
              <span className="text-slate-500">Inactive:</span>
              <span className="font-bold text-slate-600 dark:text-slate-300">{stats.inactive}</span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block" />

            <div className="flex items-center gap-1.5">
              <Activity size={14} className="text-indigo-600" />
              <span className="text-slate-500">Concurrency Loaded:</span>
              <span className="font-bold text-indigo-600">
                {stats.loadedConcurrencies} / {stats.total}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={loadCourierServices}
            disabled={loadingServices}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingServices ? 'animate-spin text-blue-600' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Service ID, Courier ID, Service Code, Service Name..."
              className="w-full pl-10 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {st === 'ALL' ? 'All Status' : st === 'ACTIVE' ? 'Active' : 'Inactive'}
              </button>
            ))}
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">All Types</option>
            {serviceTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        {loadingServices ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm font-semibold">Loading courier services...</p>
          </div>
        ) : loadError ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-red-500 text-center px-4">
            <AlertTriangle className="h-9 w-9" />
            <p className="text-sm font-semibold">{loadError}</p>
            <button
              type="button"
              onClick={loadCourierServices}
              className="mt-2 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No courier services match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4">Service / Courier ID</th>
                  <th className="py-3 px-4">Service Code</th>
                  <th className="py-3 px-4">Service Name</th>
                  <th className="py-3 px-4 text-center">Type</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">AWB Concurrency (Click Count for Details)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredServices.map((svc, idx) => {
                  const concEntry = concurrencyMap[svc.id];
                  const detail = concEntry?.detail;
                  const isEditing = editingServiceId === svc.id;
                  const isSaving = savingServiceId === svc.id;
                  const isSurface = String(svc.serviceType || '').toUpperCase() === 'SURFACE';

                  return (
                    <tr
                      key={svc.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>

                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          Service #{svc.id}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Courier ID: {svc.courierId}
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {svc.serviceCode}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{svc.serviceName}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                            isSurface
                              ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800'
                              : svc.serviceType === 'DP'
                                ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {svc.serviceType || '-'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-center">
                        {svc.status ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                            Inactive
                          </span>
                        )}
                      </td>

                      {/* AWB Concurrency Count (Click for details) + Inline Edit */}
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={1}
                                step={1}
                                autoFocus
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInlineEdit(svc);
                                  if (e.key === 'Escape') setEditingServiceId(null);
                                }}
                                className="w-20 h-8 px-2 text-center text-xs font-mono font-bold rounded-lg border border-blue-400 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlineEdit(svc)}
                                disabled={isSaving}
                                className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-40"
                                title="Save Concurrency"
                              >
                                {isSaving ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingServiceId(null)}
                                disabled={isSaving}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                                title="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : concEntry?.loading ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                              <span>Loading...</span>
                            </span>
                          ) : detail ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenDetailModal(svc)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold font-mono bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-300 dark:border-blue-800 transition-colors cursor-pointer"
                                title="Click to view full AWB concurrency details"
                              >
                                <span>{detail.awbJobConcurrency}</span>
                                <Info className="h-3 w-3 opacity-75" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartInlineEdit(svc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                                title="Edit AWB Job Concurrency"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenDetailModal(svc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono text-slate-500 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 cursor-pointer"
                                title={concEntry?.error || 'Click to inspect concurrency'}
                              >
                                <span>N/A</span>
                                <Info className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartInlineEdit(svc)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                                title="Set AWB Job Concurrency"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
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

      {/* Courier AWB Concurrency Details & Edit Popup */}
      {detailModalService && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget && !modalSaving) {
              setDetailModalService(null);
            }
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-blue-50/70 dark:bg-blue-950/30 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                  <Gauge className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {detailModalService.serviceName}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Service ID #{detailModalService.id} &bull; {detailModalService.serviceCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={modalSaving}
                onClick={() => setDetailModalService(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 overflow-y-auto scrollbar-thin text-xs">
              {detailLoading && !detailData ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
                  <span className="font-medium">Fetching concurrency details...</span>
                </div>
              ) : detailError && !detailData ? (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              ) : (
                detailData && (
                  <>
                    {/* Highlighted Top Metrics */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 text-center">
                        <div className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">
                          AWB Job Concurrency
                        </div>
                        <div className="text-2xl font-black font-mono text-blue-700 dark:text-blue-300 mt-0.5">
                          {detailData.awbJobConcurrency}
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-center">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Service Status
                        </div>
                        <div className="mt-1.5 flex justify-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              detailData.active
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {detailData.active ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-center">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Mandatory AWB
                        </div>
                        <div className="mt-1.5 flex justify-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              detailData.mandatoryAwbForInvoice
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {detailData.mandatoryAwbForInvoice ? 'YES' : 'NO'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Detailed Fields Grid */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Courier Service ID
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                          {detailData.courierServiceId}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Courier ID
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                          {detailData.courierId ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Courier Code
                        </span>
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          {detailData.courierCode || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Courier Name
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {detailData.courierName || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Sync Source
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {detailData.syncSource || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Outbox Sequence ID
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {detailData.outboxSequenceId ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Version
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {detailData.version ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Synchronized At
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {formatDateTime(detailData.synchronizedAt)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Created At
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {formatDateTime(detailData.createdAt)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Updated At
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {formatDateTime(detailData.updatedAt)}
                        </span>
                      </div>
                    </div>
                  </>
                )
              )}

              {/* Edit Concurrency Section in Popup */}
              <div className="p-4 rounded-2xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                  Update AWB Job Concurrency Value
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={modalEditValue}
                    onChange={(e) => setModalEditValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveModalEdit();
                    }}
                    placeholder="Enter concurrency (e.g. 5 or 10)"
                    className="flex-1 h-10 px-3 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleSaveModalEdit}
                    disabled={modalSaving || !modalEditValue.trim()}
                    className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs cursor-pointer disabled:opacity-40"
                  >
                    {modalSaving ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Update Concurrency</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[10px] font-mono text-slate-400">
                  PATCH /order/execution/awb-assignment/courier/{detailModalService.id}/concurrency?value=
                  {modalEditValue.trim() || '...'}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
              <button
                type="button"
                disabled={modalSaving}
                onClick={() => setDetailModalService(null)}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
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
