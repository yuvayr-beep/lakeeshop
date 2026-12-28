'use client';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Plus, Edit3, Trash2, Search, RefreshCw, Loader2, 
  Layers, ChevronLeft, ChevronRight, Tag, ShieldCheck,
  Ban, CheckCircle2, Check, X
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { CourierPartner } from '@/types/courier';
import { CourierService } from '@/types/courierService';
import CourierServiceModal from './CourierServiceModal';
import CourierServiceDeleteModal from './CourierServiceDeleteModal';
import { toRenderableText } from './CourierConfigClient';

interface CourierServicesTabProps {
  courier: CourierPartner | null;
}

const PER_PAGE = 10;

// Helper to decode user ID from JWT access token
const getUserId = (): string | undefined => {
  if (typeof window === 'undefined') return undefined;
  const token = localStorage.getItem('accessToken');
  if (!token) return undefined;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.sub ? String(payload.sub) : undefined;
  } catch {
    return undefined;
  }
};

export default function CourierServicesTab({ courier }: CourierServicesTabProps) {
  const [services, setServices] = useState<CourierService[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // UI Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'BLOCKED'>('ACTIVE');

  // Multi-select & Status Action state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [bulkUpdating, setBulkUpdating] = useState<boolean>(false);

  // Modal States
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<CourierService | null>(null);

  const [deleteOpen, setDeleteOpen] = useState<boolean>(false);
  const [serviceToDelete, setServiceToDelete] = useState<CourierService | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);

  // NDJSON Parser Helper
  const parseServicesResponse = (raw: any): CourierService[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.filter((s) => s && typeof s === 'object' && s.id != null);
    }
    if (typeof raw === 'object') {
      if (Array.isArray(raw.data)) {
        return raw.data.filter((s: any) => s && typeof s === 'object' && s.id != null);
      }
      if (raw.data && typeof raw.data === 'object' && raw.data.id != null) return [raw.data];
      if (raw.id != null) return [raw];
      return [];
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return [];

      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter((s) => s && typeof s === 'object' && s.id != null);
        }
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) {
            return parsed.data.filter((s: any) => s && typeof s === 'object' && s.id != null);
          }
          if (parsed.data && typeof parsed.data === 'object' && parsed.data.id != null) return [parsed.data];
          if (parsed.id != null) return [parsed];
        }
      } catch {}

      const list: CourierService[] = [];
      trimmed.split(/\r?\n/).forEach((line) => {
        const l = line.trim();
        if (l) {
          try {
            const item = JSON.parse(l);
            if (Array.isArray(item)) {
              item.forEach((sub) => {
                if (sub && typeof sub === 'object' && sub.id != null) list.push(sub);
              });
            } else if (item && typeof item === 'object') {
              if (Array.isArray(item.data)) {
                item.data.forEach((sub: any) => {
                  if (sub && typeof sub === 'object' && sub.id != null) list.push(sub);
                });
              } else if (item.id != null) {
                list.push(item);
              }
            }
          } catch (e) {
            console.error('Error parsing NDJSON line:', l, e);
          }
        }
      });
      return list;
    }
    return [];
  };

  // Fetch Services API
  const fetchServices = useCallback(async () => {
    if (!courier?.id) return;
    setLoading(true);
    setError('');

    try {
      const res = await axiosInstance.get(`/courier/services/courier/${courier.id}`, {
        params: { status: 'all' },
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      const parsed = parseServicesResponse(res.data);
      const sorted = parsed.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      setServices(sorted);
      setSelectedIds([]);
    } catch (err: any) {
      console.error('Failed to load courier services:', err);
      setError('Failed to load courier services.');
      toast.error('Failed to load courier services');
    } finally {
      setLoading(false);
    }
  }, [courier?.id]);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  // Status Counts
  // Helper to determine if service is active / unblocked
  const isServiceActive = (s: CourierService) => {
    const activeVal = (s as any).active;
    const statusVal = (s as any).status;
    if (activeVal === false || activeVal === 0 || activeVal === 'false') return false;
    if (statusVal === false || statusVal === 0 || statusVal === 'false') return false;
    if ((s as any).isBlocked === true || (s as any).isBlocked === 'true' || (s as any).isBlocked === 1) return false;
    return true;
  };

  const activeCount = useMemo(() => services.filter((s) => isServiceActive(s)).length, [services]);
  const blockedCount = useMemo(() => services.filter((s) => !isServiceActive(s)).length, [services]);

  // Filter logic
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      const codeStr = toRenderableText(s.serviceCode).toLowerCase();
      const nameStr = toRenderableText(s.serviceName).toLowerCase();
      const descStr = toRenderableText(s.description).toLowerCase();

      const matchesSearch =
        !q ||
        codeStr.includes(q) ||
        nameStr.includes(q) ||
        descStr.includes(q);

      const matchesType = typeFilter === 'ALL' || toRenderableText(s.serviceType) === typeFilter;

      let matchesStatus = true;
      if (statusFilter === 'ACTIVE') {
        matchesStatus = isServiceActive(s);
      } else if (statusFilter === 'BLOCKED') {
        matchesStatus = !isServiceActive(s);
      }

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [services, searchQuery, typeFilter, statusFilter]);

  // Paginated list
  const paginatedServices = useMemo(() => {
    const start = (currentPage - 1) * PER_PAGE;
    return filteredServices.slice(start, start + PER_PAGE);
  }, [filteredServices, currentPage]);

  const totalPages = Math.max(1, Math.ceil(filteredServices.length / PER_PAGE));

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, typeFilter, statusFilter]);

  // Multi-select handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const pageIds = paginatedServices.map((s) => s.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    } else {
      const pageIds = paginatedServices.map((s) => s.id);
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    }
  };

  const handleSelectRow = (id: number, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((sid) => sid !== id)));
  };

  const isAllPageSelected =
    paginatedServices.length > 0 && paginatedServices.every((s) => selectedIds.includes(s.id));

  // Single Toggle Block / Unblock Service
  const handleToggleStatus = async (service: CourierService) => {
    if (!service || !service.id) return;
    const currentActive = isServiceActive(service);
    const nextActive = !currentActive;
    const actionText = nextActive ? 'unblock' : 'block';
    const actionPast = nextActive ? 'unblocked' : 'blocked';

    setUpdatingStatusId(service.id);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };

      const res = await axiosInstance.patch(
        `/courier/services/${service.id}/status?active=${nextActive}`,
        null,
        { headers }
      );

      setServices((prev) =>
        prev.map((s) => (s.id === service.id ? { ...s, status: nextActive, active: nextActive } : s))
      );

      const msg = res.data?.message || `Courier Service "${toRenderableText(service.serviceName, '-')}" ${actionPast} successfully`;
      toast.success(msg);
    } catch (err: any) {
      console.error(`Failed to ${actionText} courier service:`, err);
      const errMsg = err.response?.data?.message || `Failed to ${actionText} courier service.`;
      toast.error(errMsg);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Bulk Block / Unblock Selected Services
  const handleBulkStatusChange = async (targetActive: boolean) => {
    if (selectedIds.length === 0) return;
    const actionLabel = targetActive ? 'unblock' : 'block';
    const actionPast = targetActive ? 'unblocked' : 'blocked';
    const count = selectedIds.length;

    setBulkUpdating(true);
    const toastId = toast.loading(`${targetActive ? 'Unblocking' : 'Blocking'} ${count} service(s)...`);

    try {
      const headers: Record<string, string> = { Accept: 'application/json' };

      let successCount = 0;
      let failCount = 0;

      await Promise.all(
        selectedIds.map(async (id) => {
          try {
            await axiosInstance.patch(`/courier/services/${id}/status?active=${targetActive}`, null, {
              headers,
            });
            successCount++;
          } catch (e) {
            console.error(`Failed to ${actionLabel} courier service ${id}:`, e);
            failCount++;
          }
        })
      );

      setServices((prev) =>
        prev.map((s) => (selectedIds.includes(s.id) ? { ...s, status: targetActive, active: targetActive } : s))
      );

      if (failCount === 0) {
        toast.success(`Successfully ${actionPast} ${successCount} courier service(s).`, { id: toastId });
      } else if (successCount > 0) {
        toast.warning(`${successCount} ${actionPast}, ${failCount} failed.`, { id: toastId });
      } else {
        toast.error(`Failed to ${actionLabel} selected courier services.`, { id: toastId });
      }

      setSelectedIds([]);
    } catch (err: any) {
      console.error(`Bulk ${actionLabel} failed:`, err);
      toast.error(`Failed to ${actionLabel} selected services.`, { id: toastId });
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleCreate = () => {
    setEditingService(null);
    setModalOpen(true);
  };

  const handleEdit = (service: CourierService) => {
    setEditingService(service);
    setModalOpen(true);
  };

  const handleDelete = (service: CourierService) => {
    setServiceToDelete(service);
    setDeleteOpen(true);
  };

  const getTypeBadgeClass = (type: string) => {
    switch (type) {
      case 'SURFACE':
        return 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800';
      case 'DP':
        return 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800';
      case 'BOTH':
        return 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-4">
      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="p-3 bg-slate-900 text-white rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-3 animate-fade-in border border-slate-700/60">
          <div className="flex items-center gap-3 pl-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-bold">{selectedIds.length} Service(s) Selected</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleBulkStatusChange(true)}
              disabled={bulkUpdating}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow transition-colors disabled:opacity-50 cursor-pointer"
            >
              {bulkUpdating ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
              <span>Unblock Selected ({selectedIds.length})</span>
            </button>

            <button
              type="button"
              onClick={() => handleBulkStatusChange(false)}
              disabled={bulkUpdating}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow transition-colors disabled:opacity-50 cursor-pointer"
            >
              {bulkUpdating ? <Loader2 size={13} className="animate-spin" /> : <Ban size={14} />}
              <span>Block Selected ({selectedIds.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              disabled={bulkUpdating}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Controls Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search service code, name..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          </div>

          {/* Type Filter */}
          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            {['ALL', 'SURFACE', 'DP', 'BOTH'].map((type) => (
              <button
                key={type}
                onClick={() => setTypeFilter(type)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  typeFilter === type
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All ({services.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                statusFilter === 'ACTIVE'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('BLOCKED')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                statusFilter === 'BLOCKED'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-rose-600'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Blocked ({blockedCount})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <button
            onClick={fetchServices}
            disabled={loading}
            className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
            title="Refresh Services"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={handleCreate}
            className="flex items-center gap-1.5 px-4 py-2 text-white text-xs font-bold rounded-xl shadow-md transition-all hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus size={16} />
            Add Service
          </button>
        </div>
      </div>

      {/* Services Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse min-w-[1050px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="p-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllPageSelected}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 dark:border-slate-700 text-[var(--primary)] focus:ring-[var(--primary)] cursor-pointer"
                  />
                </th>
                <th className="p-4 w-12 text-center">#</th>
                <th className="p-4">Service Code</th>
                <th className="p-4">Service Name</th>
                <th className="p-4">Service Type</th>
                <th className="p-4">Priority / Seq</th>
                <th className="p-4">Weight Limits</th>
                <th className="p-4">Max / Day</th>
                <th className="p-4">Description</th>
                <th className="p-4">Attributes</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-center w-32">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-slate-400">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 size={18} className="animate-spin text-[var(--primary)]" />
                      <span className="text-xs font-semibold">Loading courier services...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedServices.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Layers size={32} className="text-slate-300 dark:text-slate-700" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Services Configured</p>
                      <p className="text-xs text-slate-400">
                        {searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL'
                          ? 'No services match the active filters.'
                          : 'Click "Add Service" to setup shipping modes for this courier partner.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedServices.map((service, idx) => {
                  const isSelected = selectedIds.includes(service.id);
                  const sno = (currentPage - 1) * PER_PAGE + idx + 1;

                  return (
                    <tr 
                      key={service.id} 
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-blue-50/40 dark:bg-blue-900/10' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="p-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleSelectRow(service.id, e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-700 text-[var(--primary)] focus:ring-[var(--primary)] cursor-pointer"
                        />
                      </td>

                      <td className="p-4 text-center font-bold text-slate-400">{sno}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-[var(--primary-light-bg)] text-[var(--primary)] inline-block">
                          {toRenderableText(service.serviceCode, '-')}
                        </span>
                      </td>
                      <td className="p-4 font-bold text-slate-800 dark:text-white">
                        {toRenderableText(service.serviceName, '-')}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${getTypeBadgeClass(
                            toRenderableText(service.serviceType, ''))}`}
                        >
                          {toRenderableText(service.serviceType, '-')}
                        </span>
                      </td>

                      {/* Priority / Seq */}
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            Seq #{service.sequenceNumber != null && typeof service.sequenceNumber !== 'object' ? service.sequenceNumber : '-'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {toRenderableText(service.priorityType, 'COURIER_SEQUENCE')}
                          </span>
                        </div>
                      </td>

                      {/* Weight Limits */}
                      <td className="p-4 whitespace-nowrap">
                        <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold text-xs">
                          {service.minWeight != null && typeof service.minWeight !== 'object' ? service.minWeight : 0} - {service.maxWeight != null && typeof service.maxWeight !== 'object' ? service.maxWeight : '∞'} kg
                        </span>
                      </td>

                      {/* Max / Day */}
                      <td className="p-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                          {service.maxAssignPerDay != null && typeof service.maxAssignPerDay !== 'object' ? `${service.maxAssignPerDay} / day` : '-'}
                        </span>
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {toRenderableText(service.description, '-')}
                      </td>
                      <td className="p-4 text-slate-500 font-mono text-[11px]">
                        {toRenderableText(service.attributes, '-')}
                      </td>

                      {/* Status */}
                      <td className="p-4 text-center whitespace-nowrap">
                        {isServiceActive(service) ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(service)}
                            disabled={updatingStatusId === service.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/80 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800 shadow-2xs transition-colors cursor-pointer"
                            title="Status: Active. Click to Block"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>Active</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(service)}
                            disabled={updatingStatusId === service.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 hover:bg-rose-200 text-rose-800 dark:bg-rose-950/60 dark:hover:bg-rose-900/80 dark:text-rose-300 border border-rose-300/60 dark:border-rose-800 shadow-2xs transition-colors cursor-pointer"
                            title="Status: Blocked. Click to Unblock"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>Blocked</span>
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Toggle Block / Unblock Action */}
                          {isServiceActive(service) ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(service)}
                              disabled={updatingStatusId === service.id}
                              className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-900/30 transition-colors disabled:opacity-50 cursor-pointer"
                              title="Block Service"
                            >
                              {updatingStatusId === service.id ? (
                                <Loader2 size={15} className="animate-spin text-amber-600" />
                              ) : (
                                <Ban size={15} />
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(service)}
                              disabled={updatingStatusId === service.id}
                              className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors disabled:opacity-50 cursor-pointer"
                              title="Unblock Service"
                            >
                              {updatingStatusId === service.id ? (
                                <Loader2 size={15} className="animate-spin text-emerald-600" />
                              ) : (
                                <CheckCircle2 size={15} />
                              )}
                            </button>
                          )}

                          {/* Edit button */}
                          <button
                            onClick={() => handleEdit(service)}
                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                            title="Edit Service"
                          >
                            <Edit3 size={15} />
                          </button>

                          {/* Delete button */}
                          <button
                            onClick={() => handleDelete(service)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                            title="Delete Service (Soft Delete / Block)"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        {filteredServices.length > 0 && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-500">
            <span>
              Showing <strong>{paginatedServices.length}</strong> of <strong>{filteredServices.length}</strong> services
            </span>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2 font-bold text-slate-700 dark:text-slate-300">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <CourierServiceModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={fetchServices}
        courier={courier}
        serviceToEdit={editingService}
      />

      <CourierServiceDeleteModal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onSuccess={fetchServices}
        serviceToDelete={serviceToDelete}
      />
    </div>
  );
}

