'use client';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Plus, Edit3, Trash2, Download, RefreshCw, Search, Loader2, 
  ChevronLeft, ChevronRight, Eye, Truck, Check, X, Building2, MapPin, Settings, AlertCircle, Ban, CheckCircle2
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { useAppDispatch } from '@/redux/hooks';
import { selectCourier } from '@/redux/slices/courierSlice';
import { CourierPartner } from '@/types/courier';
import { getMediaViewUrl } from '@/services/mediaApi';
import ImageModal from '@/app/admin/components/ImageModal';
import CourierWizardModal from './CourierWizardModal';
import CourierViewModal from './CourierViewModal';
import CourierDeleteModal from './CourierDeleteModal';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

const isExternalCourier = (c?: CourierPartner | null): boolean => {
  if (!c) return false;
  return (
    c.courierName?.trim().toLowerCase() === 'external courier' ||
    c.courierCode?.trim().toUpperCase() === 'EXT'
  );
};

export default function CourierPartnersClient() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  // Data state
  const [couriers, setCouriers] = useState<CourierPartner[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // UI & Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [bulkUpdating, setBulkUpdating] = useState<boolean>(false);

  // Modal States
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [editingCourier, setEditingCourier] = useState<CourierPartner | null>(null);

  const [viewOpen, setViewOpen] = useState<boolean>(false);
  const [viewCourier, setViewCourier] = useState<CourierPartner | null>(null);

  const [deleteOpen, setDeleteOpen] = useState<boolean>(false);
  const [courierToDelete, setCourierToDelete] = useState<CourierPartner | null>(null);

  // Logo Preview & Image fallback states
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<number, boolean>>({});

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(15);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);

  // NDJSON & JSON Parser helper
  const parseCourierResponse = (raw: any): CourierPartner[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.filter((c) => c && typeof c === 'object' && c.id != null);
    }
    if (typeof raw === 'object') {
      if (Array.isArray(raw.data)) {
        return raw.data.filter((c: any) => c && typeof c === 'object' && c.id != null);
      }
      if (raw.data && typeof raw.data === 'object' && raw.data.id != null) return [raw.data];
      if (raw.id != null) return [raw];
      return [];
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return [];

      // Try full JSON parse first
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter((c) => c && typeof c === 'object' && c.id != null);
        }
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) {
            return parsed.data.filter((c: any) => c && typeof c === 'object' && c.id != null);
          }
          if (parsed.data && typeof parsed.data === 'object' && parsed.data.id != null) return [parsed.data];
          if (parsed.id != null) return [parsed];
        }
      } catch {
        // Fall through to NDJSON line-by-line parsing
      }

      // NDJSON line-by-line
      const list: CourierPartner[] = [];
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

  // Fetch Couriers API
  const fetchCouriers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await axiosInstance.get('/courier', {
        params: { status: 'all' },
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      const parsed = parseCourierResponse(response.data);
      const sorted = parsed.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      setCouriers(sorted);
      setSelectedIds([]); // Clear selection on refresh
    } catch (err: any) {
      console.error('Failed to load courier list:', err);
      setError('Failed to load courier partners. Please try again.');
      toast.error('Failed to load courier partners');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCouriers();
  }, [fetchCouriers]);

  // Status Counts
  const activeCount = useMemo(() => couriers.filter((c) => c.status !== false).length, [couriers]);
  const blockedCount = useMemo(() => couriers.filter((c) => c.status === false).length, [couriers]);

  // Search & Status Filter & ID Sorting logic
  const filteredCouriers = useMemo(() => {
    let list = couriers;

    // Filter by status tab
    if (statusFilter === 'active') {
      list = list.filter((c) => c.status !== false);
    } else if (statusFilter === 'blocked') {
      list = list.filter((c) => c.status === false);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((c) => {
        return (
          (c.courierCode && c.courierCode.toLowerCase().includes(q)) ||
          (c.courierName && c.courierName.toLowerCase().includes(q)) ||
          (c.vendorNo && c.vendorNo.toLowerCase().includes(q)) ||
          (c.businessName && c.businessName.toLowerCase().includes(q)) ||
          (c.originCityCode && c.originCityCode.toLowerCase().includes(q)) ||
          (c.originBranchCode && c.originBranchCode.toLowerCase().includes(q))
        );
      });
    }
    return [...list].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
  }, [couriers, statusFilter, searchQuery]);

  // Paginated List
  const paginatedCouriers = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredCouriers.slice(start, start + itemsPerPage);
  }, [filteredCouriers, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredCouriers.length / itemsPerPage));

  // Reset page if search or status filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, itemsPerPage]);

  // Selection handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const selectablePageIds = paginatedCouriers
        .filter((c) => !isExternalCourier(c))
        .map((c) => c.id);
      const combined = Array.from(new Set([...selectedIds, ...selectablePageIds]));
      setSelectedIds(combined);
    } else {
      const currentPageIds = paginatedCouriers.map((c) => c.id);
      setSelectedIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
    }
  };

  const handleSelectRow = (id: number, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((sid) => sid !== id)));
  };

  const selectablePageCouriers = paginatedCouriers.filter((c) => !isExternalCourier(c));
  const isAllPageSelected =
    selectablePageCouriers.length > 0 &&
    selectablePageCouriers.every((c) => selectedIds.includes(c.id));

  // Single Courier Status Toggle (Block / Activate)
  const handleToggleStatus = async (courier: CourierPartner) => {
    if (!courier || !courier.id) return;
    if (isExternalCourier(courier)) {
      toast.error('External Courier status cannot be modified.');
      return;
    }
    const currentActive = courier.status !== false;
    const nextActive = !currentActive;
    const actionText = nextActive ? 'activate' : 'block';
    const actionPast = nextActive ? 'activated' : 'blocked';

    setUpdatingStatusId(courier.id);
    try {
      const response = await axiosInstance.patch(
        `/courier/${courier.id}/status?active=${nextActive}`,
        null,
        {
          headers: { Accept: 'application/json' },
        }
      );

      // Optimistically update local state
      setCouriers((prev) =>
        prev.map((c) => (c.id === courier.id ? { ...c, status: nextActive } : c))
      );

      const msg = response.data?.message || `Courier "${courier.courierName}" ${actionPast} successfully`;
      toast.success(msg);
    } catch (err: any) {
      console.error(`Failed to ${actionText} courier:`, err);
      const errMsg = err.response?.data?.message || `Failed to ${actionText} courier partner.`;
      toast.error(errMsg);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Bulk Status Change (Block Selected / Activate Selected)
  const handleBulkStatusChange = async (targetActive: boolean) => {
    const validIds = selectedIds.filter((id) => {
      const courier = couriers.find((c) => c.id === id);
      return !isExternalCourier(courier);
    });

    if (validIds.length === 0) {
      toast.warning('No valid couriers selected to modify status.');
      return;
    }

    const actionLabel = targetActive ? 'activate' : 'block';
    const actionPast = targetActive ? 'activated' : 'blocked';
    const count = validIds.length;

    setBulkUpdating(true);
    const toastId = toast.loading(`${targetActive ? 'Activating' : 'Blocking'} ${count} courier(s)...`);

    try {
      let successCount = 0;
      let failCount = 0;

      await Promise.all(
        validIds.map(async (id) => {
          try {
            await axiosInstance.patch(`/courier/${id}/status?active=${targetActive}`, null, {
              headers: { Accept: 'application/json' },
            });
            successCount++;
          } catch (e) {
            console.error(`Failed to ${actionLabel} courier ${id}:`, e);
            failCount++;
          }
        })
      );

      // Update local state for all modified couriers
      setCouriers((prev) =>
        prev.map((c) => (validIds.includes(c.id) ? { ...c, status: targetActive } : c))
      );

      if (failCount === 0) {
        toast.success(`Successfully ${actionPast} ${successCount} courier partner(s).`, { id: toastId });
      } else if (successCount > 0) {
        toast.warning(`${successCount} ${actionPast}, ${failCount} failed.`, { id: toastId });
      } else {
        toast.error(`Failed to ${actionLabel} selected courier partners.`, { id: toastId });
      }

      setSelectedIds([]);
    } catch (err: any) {
      console.error(`Bulk ${actionLabel} failed:`, err);
      toast.error(`Failed to ${actionLabel} selected couriers.`, { id: toastId });
    } finally {
      setBulkUpdating(false);
    }
  };

  // Handlers for Modals
  const handleCreateClick = () => {
    setEditingCourier(null);
    setWizardOpen(true);
  };

  const handleConfigClick = (courier: CourierPartner) => {
    if (!courier || !courier.id) {
      toast.error('Invalid courier partner ID');
      return;
    }
    dispatch(selectCourier(courier));
    router.push(`/admin/courier/config?courierId=${courier.id}`);
  };

  const handleEditClick = (courier: CourierPartner) => {
    setEditingCourier(courier);
    setWizardOpen(true);
  };

  const handleViewClick = (courier: CourierPartner) => {
    setViewCourier(courier);
    setViewOpen(true);
  };

  const handleDeleteClick = (courier: CourierPartner) => {
    if (isExternalCourier(courier)) {
      toast.error('External Courier cannot be deleted.');
      return;
    }
    setCourierToDelete(courier);
    setDeleteOpen(true);
  };

  const handleBulkDeleteClick = () => {
    const validIds = selectedIds.filter((id) => {
      const courier = couriers.find((c) => c.id === id);
      return !isExternalCourier(courier);
    });
    if (validIds.length === 0) {
      toast.warning('External Courier cannot be deleted.');
      return;
    }
    setCourierToDelete(null);
    setDeleteOpen(true);
  };

  // SheetJS Export Loader
  const loadSheetJS = () => {
    return new Promise<any>((resolve, reject) => {
      if ((window as any).XLSX) {
        resolve((window as any).XLSX);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      script.onload = () => {
        resolve((window as any).XLSX);
      };
      script.onerror = (err) => reject(err);
      document.body.appendChild(script);
    });
  };

  // Excel Export Handler
  const handleExportExcel = async () => {
    if (filteredCouriers.length === 0) {
      toast.error('No courier data available to export.');
      return;
    }

    setExportingExcel(true);
    const toastId = toast.loading('Generating Courier spreadsheet...');

    try {
      const headers = [
        'ID',
        'Courier Code',
        'Courier Name',
        'Vendor No',
        'Business Name',
        'Origin City',
        'Origin Branch',
        'Courier Since',
        'Status',
        'PAN No',
        'Primary Email',
        'Liability Type',
        'Limit Amount',
        'FSC %',
        'AWB Charge'
      ];

      const rows = filteredCouriers.map((c) => [
        c.id,
        c.courierCode || '',
        c.courierName || '',
        c.vendorNo || '',
        c.businessName || '',
        c.originCityCode || '',
        c.originBranchCode || '',
        c.courierSinceDate || '',
        c.status !== false ? 'Active' : 'Blocked',
        c.courierPan || '',
        c.emailId || '',
        c.liabilityType || '',
        c.liabilityLimitAmt ?? 0,
        c.fscPercentage ?? 0,
        c.abwChargeAmount ?? 0
      ]);

      const XLSX = await loadSheetJS();
      const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Courier Partners');

      XLSX.writeFile(workbook, `Courier_Partners_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success('Spreadsheet downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Export failed:', err);
      toast.error('Failed to generate export file.', { id: toastId });
    } finally {
      setExportingExcel(false);
    }
  };

  const startIdx = filteredCouriers.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const endIdx = Math.min(currentPage * itemsPerPage, filteredCouriers.length);

  return (
    <div className="space-y-5 pb-12">
      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="p-3 bg-slate-900 text-white rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-3 animate-fade-in border border-slate-700/60">
          <div className="flex items-center gap-3 pl-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-bold">{selectedIds.length} Courier(s) Selected</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleBulkStatusChange(true)}
              disabled={bulkUpdating}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow transition-colors disabled:opacity-50 cursor-pointer"
            >
              {bulkUpdating ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
              <span>Activate Selected ({selectedIds.length})</span>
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
              onClick={handleBulkDeleteClick}
              disabled={bulkUpdating}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Delete Selected</span>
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

      {/* Error Alert Banner */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl flex items-center justify-between text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-red-500 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchCouriers}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors cursor-pointer text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, name, vendor no, city..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All ({couriers.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                statusFilter === 'active'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('blocked')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                statusFilter === 'blocked'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-rose-600'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Blocked ({blockedCount})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end ml-auto">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap mr-1">
            Showing {filteredCouriers.length} records
          </span>

          <button
            type="button"
            onClick={fetchCouriers}
            disabled={loading}
            className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors shadow-2xs cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-blue-600' : ''} />
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportingExcel || filteredCouriers.length === 0}
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Download size={14} />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handleCreateClick}
            className="flex items-center gap-2 px-4 py-2 text-white text-xs font-bold rounded-xl shadow-sm transition-all hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus size={15} />
            <span>Add Courier Partner</span>
          </button>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse min-w-[1000px]">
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
                <th className="p-4 w-14 text-center">S.No</th>
                <th className="p-4 w-16 text-center">Image</th>
                <th className="p-4">Courier Code</th>
                <th className="p-4">Courier Name</th>
                <th className="p-4">Origin City</th>
                <th className="p-4">Origin Branch</th>
                <th className="p-4">Vendor No</th>
                <th className="p-4">Business Name</th>
                <th className="p-4">Courier Since</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-center w-36">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
                      <span className="text-xs font-semibold">Loading Courier Partners...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedCouriers.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Truck size={32} className="text-slate-300 dark:text-slate-700" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Courier Partners Found</p>
                      <p className="text-xs text-slate-400">
                        {searchQuery ? 'No partners match your search query.' : 'Click "Add Courier Partner" to create your first carrier account.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedCouriers.map((courier, index) => {
                  const isSelected = selectedIds.includes(courier.id);
                  const sno = (currentPage - 1) * itemsPerPage + index + 1;
                  const isExternal = isExternalCourier(courier);

                  return (
                    <tr
                      key={courier.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-blue-50/40 dark:bg-blue-900/10' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="p-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isExternal}
                          onChange={(e) => handleSelectRow(courier.id, e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-700 text-[var(--primary)] focus:ring-[var(--primary)] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          title={isExternal ? 'External Courier cannot be selected for bulk actions' : undefined}
                        />
                      </td>

                      {/* S.No */}
                      <td className="p-4 text-center font-bold text-slate-400">{sno}</td>

                      {/* Image / Logo */}
                      <td className="p-4 text-center">
                        {courier.logoUrl && !failedLogos[courier.id] ? (
                          <button
                            type="button"
                            onClick={() => setLogoPreview(getMediaViewUrl(courier.logoUrl))}
                            className="group/img relative w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center mx-auto overflow-hidden hover:ring-2 hover:ring-[var(--primary)]/50 transition-all cursor-zoom-in shadow-2xs"
                            title="Click to view full logo"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getMediaViewUrl(courier.logoUrl)}
                              alt={courier.courierName}
                              className="max-h-full max-w-full object-contain transition-transform group-hover/img:scale-110"
                              onError={() => setFailedLogos((prev) => ({ ...prev, [courier.id]: true }))}
                            />
                          </button>
                        ) : (
                          <div className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1 flex items-center justify-center mx-auto text-slate-400">
                            <Truck size={16} />
                          </div>
                        )}
                      </td>

                      {/* Courier Code */}
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-[var(--primary-light-bg)] text-[var(--primary)] inline-block">
                          {courier.courierCode}
                        </span>
                      </td>

                      {/* Courier Name */}
                      <td className="p-4 font-bold text-slate-800 dark:text-white">
                        {courier.courierName}
                      </td>

                      {/* Origin City */}
                      <td className="p-4 text-slate-600 dark:text-slate-300 font-semibold">
                        {courier.originCityCode || '-'}
                      </td>

                      {/* Origin Branch */}
                      <td className="p-4 text-slate-600 dark:text-slate-300 font-semibold">
                        {courier.originBranchCode || '-'}
                      </td>

                      {/* Vendor No */}
                      <td className="p-4 text-slate-600 dark:text-slate-300">
                        {courier.vendorNo || '-'}
                      </td>

                      {/* Business Name */}
                      <td className="p-4 text-slate-600 dark:text-slate-300 font-medium">
                        {courier.businessName || '-'}
                      </td>

                      {/* Courier Since */}
                      <td className="p-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {courier.courierSinceDate || '-'}
                      </td>

                      {/* Status */}
                      <td className="p-4 text-center whitespace-nowrap">
                        {courier.status !== false ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(courier)}
                            disabled={isExternal || updatingStatusId === courier.id}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800 shadow-2xs transition-colors ${
                              isExternal
                                ? 'cursor-default'
                                : 'hover:bg-emerald-200 dark:hover:bg-emerald-900/80 cursor-pointer'
                            }`}
                            title={isExternal ? 'Status: Active (System Default)' : 'Status: Active. Click to Block'}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>Active</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(courier)}
                            disabled={isExternal || updatingStatusId === courier.id}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300/60 dark:border-rose-800 shadow-2xs transition-colors ${
                              isExternal
                                ? 'cursor-default'
                                : 'hover:bg-rose-200 dark:hover:bg-rose-900/80 cursor-pointer'
                            }`}
                            title={isExternal ? 'Status: Blocked (External Courier)' : 'Status: Blocked. Click to Activate'}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>Blocked</span>
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Toggle Status Action */}
                          {courier.status !== false ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(courier)}
                              disabled={isExternal || updatingStatusId === courier.id}
                              className={`p-1.5 rounded-lg transition-colors ${
                                isExternal
                                  ? 'text-slate-300 dark:text-slate-600 opacity-40 cursor-not-allowed'
                                  : 'text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-900/30 cursor-pointer disabled:opacity-50'
                              }`}
                              title={isExternal ? 'External Courier cannot be blocked' : 'Block Courier'}
                            >
                              {updatingStatusId === courier.id ? (
                                <Loader2 size={15} className="animate-spin text-amber-600" />
                              ) : (
                                <Ban size={15} />
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(courier)}
                              disabled={isExternal || updatingStatusId === courier.id}
                              className={`p-1.5 rounded-lg transition-colors ${
                                isExternal
                                  ? 'text-slate-300 dark:text-slate-600 opacity-40 cursor-not-allowed'
                                  : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 cursor-pointer disabled:opacity-50'
                              }`}
                              title={isExternal ? 'External Courier cannot be activated' : 'Activate Courier'}
                            >
                              {updatingStatusId === courier.id ? (
                                <Loader2 size={15} className="animate-spin text-emerald-600" />
                              ) : (
                                <CheckCircle2 size={15} />
                              )}
                            </button>
                          )}

                          {/* Config / Services Gear button */}
                          <button
                            type="button"
                            onClick={() => handleConfigClick(courier)}
                            className="p-1.5 rounded-lg transition-colors text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 cursor-pointer"
                            title="Configure Services & Modes"
                          >
                            <Settings size={15} />
                          </button>

                          {/* View button */}
                          <button
                            type="button"
                            onClick={() => handleViewClick(courier)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="View Details"
                          >
                            <Eye size={15} />
                          </button>

                          {/* Edit button */}
                          <button
                            type="button"
                            onClick={() => handleEditClick(courier)}
                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                            title="Edit Courier"
                          >
                            <Edit3 size={15} />
                          </button>

                          {/* Delete button */}
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(courier)}
                            disabled={isExternal}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isExternal
                                ? 'text-slate-300 dark:text-slate-600 opacity-40 cursor-not-allowed'
                                : 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 cursor-pointer'
                            }`}
                            title={isExternal ? 'External Courier cannot be deleted' : 'Delete Courier'}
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

        {/* Pagination Footer */}
        {filteredCouriers.length > 0 && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Showing <strong>{startIdx}</strong> to <strong>{endIdx}</strong> of <strong>{filteredCouriers.length}</strong> entries
              </span>

              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                {PER_PAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} per page
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft size={16} />
              </button>

              <span className="px-3 text-xs font-bold text-slate-700 dark:text-slate-300">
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
      <CourierWizardModal
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onSuccess={fetchCouriers}
        courierToEdit={editingCourier}
      />

      <CourierViewModal
        isOpen={viewOpen}
        onClose={() => setViewOpen(false)}
        courierData={viewCourier}
      />

      <CourierDeleteModal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onSuccess={fetchCouriers}
        courierToDelete={courierToDelete}
        selectedIds={selectedIds.filter((id) => !isExternalCourier(couriers.find((c) => c.id === id)))}
      />

      {/* Image Preview Modal */}
      {logoPreview && (
        <ImageModal src={logoPreview} onClose={() => setLogoPreview(null)} />
      )}
    </div>
  );
}
