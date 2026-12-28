'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Briefcase,
  Search,
  RefreshCw,
  Edit3,
  History,
  X,
  Star,
  CheckCircle2,
  AlertCircle,
  Clock,
  Box,
  TrendingUp,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  pricingService,
  SupplierProductShareItem,
  SupplierPriceHistoryItem,
  SupplierFilterOption,
} from '@/services/pricing.service';

const PER_PAGE_OPTIONS = [10, 20, 50, 100];
const STATUS_OPTIONS = ['ALL', 'APPROVED', 'DRAFT', 'BLOCKED'];

export default function SupplierContractsClient() {
  const [shares, setShares] = useState<SupplierProductShareItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Suppliers list for dropdown
  const [suppliers, setSuppliers] = useState<SupplierFilterOption[]>([]);

  // Filters
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('ALL');
  const [searchSku, setSearchSku] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Pagination
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(20);

  // Modals
  const [editItem, setEditItem] = useState<SupplierProductShareItem | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<SupplierProductShareItem>>({});
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  // History Modal
  const [historyItem, setHistoryItem] = useState<SupplierProductShareItem | null>(null);
  const [historyList, setHistoryList] = useState<SupplierPriceHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  // Load suppliers for dropdown
  useEffect(() => {
    pricingService.getSuppliers().then((res) => {
      setSuppliers(res);
    });
  }, []);

  // Fetch contracts
  const fetchContracts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pricingService.getSupplierProductShares({
        supplierId: selectedSupplierId !== 'ALL' ? parseInt(selectedSupplierId, 10) : undefined,
        sku: searchSku.trim() || undefined,
        shareStatus: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        page,
        size: pageSize,
      });
      setShares(res.items);
      setTotalCount(res.totalCount);
    } catch (err: any) {
      console.error('Failed to fetch supplier contracts:', err);
      toast.error('Failed to load supplier contracts');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, selectedSupplierId, searchSku, selectedStatus]);

  useEffect(() => {
    fetchContracts();
  }, [fetchContracts]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchContracts();
  };

  const handleClearFilters = () => {
    setSelectedSupplierId('ALL');
    setSearchSku('');
    setSelectedStatus('ALL');
    setPage(0);
  };

  // Metrics
  const metrics = useMemo(() => {
    const total = shares.length;
    const preferred = shares.filter((s) => s.isPreferred).length;
    const approved = shares.filter((s) => s.shareStatus === 'APPROVED').length;
    const avgPrice =
      total > 0
        ? shares.reduce((acc, s) => acc + (s.supplierPrice || 0), 0) / total
        : 0;
    return { total, preferred, approved, avgPrice };
  }, [shares]);

  // Edit Handlers
  const handleOpenEdit = (item: SupplierProductShareItem) => {
    setEditItem(item);
    setEditFormData({
      supplierPrice: item.supplierPrice,
      moq: item.moq || 1,
      leadTimeDays: item.leadTimeDays || 3,
      isPreferred: item.isPreferred || false,
      shareStatus: item.shareStatus || 'APPROVED',
    });
  };

  const handleSaveEdit = async () => {
    if (!editItem) return;
    setIsUpdating(true);
    try {
      await pricingService.updateSupplierProductShare(editItem.id, editFormData);
      toast.success(`Updated supplier contract rate for ${editItem.sku || editItem.id}`);
      setEditItem(null);
      fetchContracts();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to update supplier contract');
    } finally {
      setIsUpdating(false);
    }
  };

  // History Handler
  const handleOpenHistory = async (item: SupplierProductShareItem) => {
    setHistoryItem(item);
    setLoadingHistory(true);
    try {
      const logs = await pricingService.getSupplierPriceHistory({
        supplierId: item.supplierId,
        sku: item.sku,
        page: 0,
        size: 50,
      });
      setHistoryList(logs);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load contract price history');
    } finally {
      setLoadingHistory(false);
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Contracts
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {totalCount.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Briefcase size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Approved Contracts
            </p>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {metrics.approved}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Preferred Vendors
            </p>
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {metrics.preferred}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Star size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Contract Rate
            </p>
            <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              ₹{metrics.avgPrice.toFixed(2)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <DollarSign size={20} />
          </div>
        </div>
      </div>

      {/* Filter and Action Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-center gap-2.5">
          {/* Supplier dropdown */}
          <div className="w-full sm:w-56">
            <select
              value={selectedSupplierId}
              onChange={(e) => setSelectedSupplierId(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="ALL">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.tradeName || s.supplierName || s.registeredCompanyName || `Supplier #${s.id}`}
                </option>
              ))}
            </select>
          </div>

          {/* SKU search */}
          <div className="relative flex-1 min-w-[180px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search SKU Code..."
              value={searchSku}
              onChange={(e) => setSearchSku(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Status selector */}
          <div className="w-36">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 font-medium"
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st === 'ALL' ? 'All Statuses' : st}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="h-9 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Filter size={13} />
            Filter
          </button>

          {(selectedSupplierId !== 'ALL' || searchSku || selectedStatus !== 'ALL') && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="h-9 px-3 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              Clear
            </button>
          )}

          <div className="flex-1" />

          <button
            type="button"
            onClick={fetchContracts}
            className="h-9 w-9 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Refresh List"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </form>
      </div>

      {/* Contracts Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">SKU / Product</th>
                <th className="py-3 px-4 text-right">Contract Rate (₹)</th>
                <th className="py-3 px-4 text-center">MOQ</th>
                <th className="py-3 px-4 text-center">Lead Time</th>
                <th className="py-3 px-4 text-center">Preferred</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={20} className="animate-spin text-blue-600" />
                      <span>Loading supplier contract matrix...</span>
                    </div>
                  </td>
                </tr>
              ) : shares.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Briefcase size={28} className="text-slate-300 dark:text-slate-600" />
                      <span>No supplier contracts found</span>
                    </div>
                  </td>
                </tr>
              ) : (
                shares.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {item.supplierName || `Supplier #${item.supplierId}`}
                      </p>
                      <p className="text-[10px] text-slate-400">ID: {item.supplierId}</p>
                    </td>
                    <td className="py-3 px-4 max-w-[240px]">
                      <p className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {item.sku || `PROD-${item.productId}`}
                      </p>
                      {item.productName && (
                        <p className="text-[11px] text-slate-500 truncate" title={item.productName}>
                          {item.productName}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(item.supplierPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-center text-slate-700 dark:text-slate-300">
                      {item.moq || 1} units
                    </td>
                    <td className="py-3 px-4 text-center text-slate-600 dark:text-slate-400">
                      {item.leadTimeDays ? `${item.leadTimeDays} days` : '—'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {item.isPreferred ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                          <Star size={11} className="fill-amber-500" /> Preferred
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Standard</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.shareStatus === 'APPROVED'
                            ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'
                            : item.shareStatus === 'DRAFT'
                            ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400'
                            : 'bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {item.shareStatus || 'APPROVED'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => handleOpenHistory(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors"
                        title="View Price History"
                      >
                        <History size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                        title="Edit Contract Rate"
                      >
                        <Edit3 size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300 font-medium"
            >
              {PER_PAGE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <span className="ml-2">
              Showing {shares.length > 0 ? page * pageSize + 1 : 0} to{' '}
              {Math.min((page + 1) * pageSize, totalCount)} of {totalCount} records
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 font-medium">
              Page {page + 1} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => (p + 1 < totalPages ? p + 1 : p))}
              disabled={page + 1 >= totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL 1: Edit Supplier Contract */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Supplier Contract Rate
                </h3>
                <p className="text-xs font-mono text-blue-600 dark:text-blue-400 mt-0.5">
                  {editItem.sku || `Product #${editItem.productId}`}
                </p>
              </div>
              <button
                onClick={() => setEditItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Supplier Contract Rate (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editFormData.supplierPrice ?? ''}
                  onChange={(e) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      supplierPrice: parseFloat(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-emerald-600 dark:text-emerald-400 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Minimum Order Qty (MOQ)
                  </label>
                  <input
                    type="number"
                    value={editFormData.moq ?? ''}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        moq: parseInt(e.target.value, 10) || 1,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Lead Time (Days)
                  </label>
                  <input
                    type="number"
                    value={editFormData.leadTimeDays ?? ''}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        leadTimeDays: parseInt(e.target.value, 10) || 1,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Contract Status
                </label>
                <select
                  value={editFormData.shareStatus || 'APPROVED'}
                  onChange={(e) =>
                    setEditFormData((prev) => ({ ...prev, shareStatus: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="APPROVED">APPROVED</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="BLOCKED">BLOCKED</option>
                </select>
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editFormData.isPreferred || false}
                    onChange={(e) =>
                      setEditFormData((prev) => ({ ...prev, isPreferred: e.target.checked }))
                    }
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Set as Preferred Supplier for this SKU
                  </span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isUpdating}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isUpdating ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Price Revision Audit History */}
      {historyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History size={18} className="text-indigo-600" />
                  Price Revision History
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  SKU: <span className="font-mono text-blue-600 font-bold">{historyItem.sku}</span> •{' '}
                  {historyItem.supplierName || `Supplier #${historyItem.supplierId}`}
                </p>
              </div>
              <button
                onClick={() => setHistoryItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto">
              {loadingHistory ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
                  <RefreshCw size={18} className="animate-spin text-blue-600" />
                  <span>Loading price timeline logs...</span>
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <Clock size={24} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                  <span>No historical price adjustments logged for this contract yet</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {historyList.map((log, idx) => {
                    const diff =
                      log.oldPrice && log.newPrice ? log.newPrice - log.oldPrice : null;
                    return (
                      <div
                        key={log.id || idx}
                        className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-500 line-through">
                              ₹{Number(log.oldPrice || 0).toFixed(2)}
                            </span>
                            <span className="text-slate-400">→</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              ₹{Number(log.newPrice || 0).toFixed(2)}
                            </span>
                            {diff !== null && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  diff > 0
                                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-900/20'
                                    : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20'
                                }`}
                              >
                                {diff > 0 ? `+₹${diff.toFixed(2)}` : `-₹${Math.abs(diff).toFixed(2)}`}
                              </span>
                            )}
                          </div>
                          {log.reason && (
                            <p className="text-[11px] text-slate-500 mt-1 italic">
                              &ldquo;{log.reason}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="text-right text-[11px] text-slate-400">
                          <p>{log.updatedBy || 'System'}</p>
                          <p>{log.timestamp || log.createdAt ? new Date(log.timestamp || log.createdAt!).toLocaleDateString() : '—'}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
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
