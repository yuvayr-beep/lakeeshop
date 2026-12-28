'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Edit3,
  Eye,
  FileSearch,
  Filter,
  FolderOpen,
  Hash,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import Modal from '@/components/ui/Modal';
import { gstHsnService } from '@/services/gstHsn.service';
import { GstHsnItem } from '@/types/gstHsn';
import GstHsnModal from './GstHsnModal';

const PAGE_SIZE_OPTIONS = [20, 50, 100];

const formatDateTime = (value?: string | null): string => {
  if (!value) return '-';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function GstHsnManagementClient() {
  const [items, setItems] = useState<GstHsnItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Server pagination & search
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [totalElements, setTotalElements] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Exact HSN code lookup
  const [lookupCode, setLookupCode] = useState('');
  const [lookingUpCode, setLookingUpCode] = useState(false);

  // Create / Edit Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GstHsnItem | null>(null);

  // View Modal (fetched via GET /prod/gst-hsn/{id} or /code/{hsnCode})
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewItem, setViewItem] = useState<GstHsnItem | null>(null);
  const [loadingView, setLoadingView] = useState(false);

  // Delete Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<GstHsnItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Debounce search query and reset to page 0
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        const next = searchInput.trim();
        if (prev !== next) {
          setPage(0);
        }
        return next;
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await gstHsnService.getList({
        search: debouncedSearch || undefined,
        page,
        size,
      });
      setItems(data.content);
      setTotalElements(data.totalElements);
    } catch (err: any) {
      console.error('Failed to fetch GST HSN/SAC list:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to load GST HSN/SAC codes';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page, size]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const totalPages = Math.max(1, Math.ceil(totalElements / size));
  const startRecord = totalElements === 0 ? 0 : page * size + 1;
  const endRecord = Math.min((page + 1) * size, totalElements);

  const pageNumbers = useMemo(() => {
    const current = page + 1;
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (current > 3) pages.push('...');
      for (let i = Math.max(2, current - 1); i <= Math.min(totalPages - 1, current + 1); i++) {
        pages.push(i);
      }
      if (current < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  }, [page, totalPages]);

  const handleViewById = async (row: GstHsnItem) => {
    setViewItem(row);
    setViewModalOpen(true);
    setLoadingView(true);
    try {
      const detail = await gstHsnService.getById(row.id);
      setViewItem(detail);
    } catch (err: any) {
      console.error(`Failed to load GST HSN detail for #${row.id}:`, err);
      toast.error(err?.response?.data?.message || 'Failed to fetch full record details');
    } finally {
      setLoadingView(false);
    }
  };

  const handleLookupByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = lookupCode.trim();
    if (!code) {
      toast.error('Please enter an HSN/SAC code to look up');
      return;
    }

    setLookingUpCode(true);
    setLoadingView(true);
    try {
      const detail = await gstHsnService.getByCode(code);
      setViewItem(detail);
      setViewModalOpen(true);
    } catch (err: any) {
      console.error(`Failed lookup for HSN code ${code}:`, err);
      toast.error(err?.response?.data?.message || `No GST record found for code "${code}"`);
    } finally {
      setLookingUpCode(false);
      setLoadingView(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (row: GstHsnItem) => {
    setEditingItem(row);
    setFormModalOpen(true);
  };

  const handleOpenDelete = (row: GstHsnItem) => {
    setItemToDelete(row);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    setDeleting(true);
    const toastId = toast.loading(`Deleting ${itemToDelete.hsnCode}...`);
    try {
      const res = await gstHsnService.remove(itemToDelete.id);
      toast.success(res.message || 'GST HSN/SAC deleted successfully', { id: toastId });
      setDeleteModalOpen(false);
      setItemToDelete(null);
      if (items.length === 1 && page > 0) {
        setPage((p) => p - 1);
      } else {
        fetchList();
      }
    } catch (err: any) {
      console.error('Failed to delete GST HSN/SAC:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Delete failed', { id: toastId });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 space-y-4">
      {/* Unified Inline Summary & Filter Toolbar Card (Matching CurrentStockStatusClient / theme style) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                GST HSN/SAC Portal
              </h3>
            </div>

            {/* Count 1: Total GST HSN/SAC */}
            <div className="flex items-center gap-1.5 shrink-0">
              <ShieldCheck size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Codes:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalElements.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Count 2: Showing Range */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Showing:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {startRecord}-{endRecord} <span className="text-[11px] font-normal text-slate-400">({items.length} rows)</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Count 3: Page */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Hash size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Page:</span>
              <span className="font-bold text-violet-600 dark:text-violet-400">
                {page + 1} / {totalPages.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Count 4: Active On Page */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Active On Page:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {items.filter((i) => i.status).length}
              </span>
            </div>

            {debouncedSearch && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setPage(0);
                  }}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Search
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filters, Exact Code Lookup & Action Controls Row */}
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          {/* Search query */}
          <div className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search HSN/SAC code or description..."
              className="w-full h-9 pl-9 pr-8 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setPage(0);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Exact Code Lookup (/prod/gst-hsn/code/{hsnCode}) */}
          <form onSubmit={handleLookupByCode} className="flex items-center gap-1.5">
            <div className="relative">
              <FileSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="Exact HSN code (e.g. 73239110)"
                className="h-9 w-52 pl-8 pr-3 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={lookingUpCode}
              className="h-9 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              title="Look up exact HSN/SAC code"
            >
              {lookingUpCode ? <Loader2 size={13} className="animate-spin" /> : <FileSearch size={13} />}
              Lookup Code
            </button>
          </form>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchList}
            disabled={loading}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-blue-600' : ''} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus size={14} />
            Add HSN/SAC
          </button>
        </div>
        </div>
      </div>

      {/* Main Data Table Card */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500">
            <RefreshCw size={32} className="animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-medium">Loading GST HSN/SAC records...</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-500 px-4">
            <AlertCircle size={36} className="text-red-500 mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{error}</p>
            <button
              type="button"
              onClick={fetchList}
              className="mt-4 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 px-4">
            <FolderOpen size={40} className="text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No GST HSN/SAC records found</p>
            <p className="text-xs text-slate-500 mt-1">
              {debouncedSearch ? `No matches found for "${debouncedSearch}".` : 'Click Add HSN/SAC to register a new code.'}
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto scrollbar-thin">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 w-20">ID</th>
                  <th className="py-3 px-4 w-40">HSN / SAC Code</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 w-28">Status</th>
                  <th className="py-3 px-4 w-44">Updated At</th>
                  <th className="py-3 px-4 w-32 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {items.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                      #{row.id}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleViewById(row)}
                        className="font-mono font-bold px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                        title="View details"
                      >
                        {row.hsnCode}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200 max-w-xl">
                      <p className="line-clamp-2 leading-relaxed">{row.description}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          row.status
                            ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {row.status ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(row.updatedAt || row.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleViewById(row)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                          title="View Details"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(row)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                          title="Edit Record"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDelete(row)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          title="Delete Record"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
            <span>
              Showing <span className="font-bold text-slate-800 dark:text-slate-100">{startRecord}</span> to{' '}
              <span className="font-bold text-slate-800 dark:text-slate-100">{endRecord}</span> of{' '}
              <span className="font-bold text-slate-800 dark:text-slate-100">{totalElements.toLocaleString('en-IN')}</span> entries
            </span>

            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <select
                value={size}
                onChange={(e) => {
                  setSize(Number(e.target.value));
                  setPage(0);
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold focus:outline-none"
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page === 0 || loading}
              onClick={() => setPage(0)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
              title="First Page"
            >
              <ChevronsLeft size={14} />
            </button>
            <button
              type="button"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
              title="Previous Page"
            >
              <ChevronLeft size={14} />
            </button>

            {pageNumbers.map((num, idx) =>
              typeof num === 'string' ? (
                <span key={`ellipsis-${idx}`} className="px-2 text-slate-400">
                  ...
                </span>
              ) : (
                <button
                  key={num}
                  type="button"
                  disabled={loading}
                  onClick={() => setPage(num - 1)}
                  className={`min-w-[28px] h-7 px-2 rounded-lg font-bold transition-colors ${
                    page + 1 === num
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {num}
                </button>
              )
            )}

            <button
              type="button"
              disabled={page >= totalPages - 1 || loading}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
              title="Next Page"
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              disabled={page >= totalPages - 1 || loading}
              onClick={() => setPage(totalPages - 1)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
              title="Last Page"
            >
              <ChevronsRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <GstHsnModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        onSuccess={fetchList}
        item={editingItem}
      />

      {/* View Detail Modal */}
      <Modal
        open={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        title="GST HSN/SAC Details"
        subtitle={viewItem ? `Record #${viewItem.id} — ${viewItem.hsnCode}` : undefined}
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setViewModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
            >
              Close
            </button>
            {viewItem && (
              <button
                type="button"
                onClick={() => {
                  const current = viewItem;
                  setViewModalOpen(false);
                  handleOpenEdit(current);
                }}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5"
              >
                <Edit3 size={13} />
                Edit Record
              </button>
            )}
          </div>
        }
      >
        {loadingView && !viewItem ? (
          <div className="py-10 flex items-center justify-center text-slate-500 gap-2 text-xs">
            <Loader2 size={16} className="animate-spin text-blue-600" />
            Fetching record details...
          </div>
        ) : viewItem ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Record ID</div>
                <div className="font-mono font-bold text-sm text-slate-800 dark:text-white mt-0.5">#{viewItem.id}</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-500">HSN / SAC Code</div>
                <div className="font-mono font-bold text-sm text-blue-700 dark:text-blue-300 mt-0.5 flex items-center gap-2">
                  {viewItem.hsnCode}
                  {loadingView && <Loader2 size={12} className="animate-spin" />}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Description</div>
              <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                {viewItem.description || '-'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</div>
                <div className="mt-1">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      viewItem.status
                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {viewItem.status ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Created / Updated By</div>
                <div className="font-mono text-slate-700 dark:text-slate-200 mt-1">
                  {viewItem.createdBy ?? '-'} / {viewItem.updatedBy ?? '-'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Created At</div>
                <div className="text-slate-700 dark:text-slate-200 mt-1">{formatDateTime(viewItem.createdAt)}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Updated At</div>
                <div className="text-slate-700 dark:text-slate-200 mt-1">{formatDateTime(viewItem.updatedAt)}</div>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => {
          if (!deleting) setDeleteModalOpen(false);
        }}
        title="Delete GST HSN/SAC"
        size="sm"
        footer={
          <>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </>
        }
      >
        <div className="py-3 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <AlertCircle size={24} />
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Are you sure you want to delete GST HSN/SAC{' '}
              <span className="font-mono font-bold text-slate-900 dark:text-white">{itemToDelete?.hsnCode}</span> (ID #{itemToDelete?.id})?
            </p>
            <p className="text-[11px] text-slate-400 mt-1">This action cannot be undone.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
