'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BadgePercent,
  Search,
  RefreshCw,
  Download,
  Upload,
  Edit3,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Package,
  DollarSign,
  TrendingUp,
  Percent,
  ChevronLeft,
  ChevronRight,
  Filter,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  pricingService,
  ClientProductShareItem,
  ClientFilterOption,
} from '@/services/pricing.service';

const PER_PAGE_OPTIONS = [10, 20, 50, 100];
const STATUS_OPTIONS = ['ALL', 'APPROVED', 'DRAFT', 'BLOCKED'];

// Known B2C Client IDs from specification
const B2C_CLIENT_IDS = [10, 13, 14, 24, 36, 37, 49, 60, 63, 67, 74];

export default function ClientCatalogPricingClient() {
  const [shares, setShares] = useState<ClientProductShareItem[]>([]);
  const [clients, setClients] = useState<ClientFilterOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Filters
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [searchSku, setSearchSku] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Pagination
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(20);

  // Edit Modal State
  const [editingItem, setEditingItem] = useState<ClientProductShareItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    clientUnitPrice: 0,
    clientUnitCourierPrice: 0,
    lakeeUnitPrice: 0,
    lakeeUnitCourierPrice: 0,
    commissionPercentage: 0,
    shareStatus: 'APPROVED',
  });
  const [isB2bClient, setIsB2bClient] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  // Bulk Price Change Modal
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState<boolean>(false);

  // Load clients list
  useEffect(() => {
    pricingService.getClients().then((res) => setClients(res));
  }, []);

  // Fetch client shares
  const fetchShares = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pricingService.getClientProductShares({
        clientId: selectedClientId !== 'ALL' ? parseInt(selectedClientId, 10) : undefined,
        sku: searchSku.trim() || undefined,
        shareStatus: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        page,
        size: pageSize,
      });
      setShares(res.items);
      setTotalCount(res.totalCount);
    } catch (err: any) {
      console.error('Failed to fetch client product shares:', err);
      toast.error('Failed to load client catalog sales pricing');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, selectedClientId, searchSku, selectedStatus]);

  useEffect(() => {
    fetchShares();
  }, [fetchShares]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchShares();
  };

  const handleClearFilters = () => {
    setSelectedClientId('ALL');
    setSearchSku('');
    setSelectedStatus('ALL');
    setPage(0);
  };

  // Metrics
  const metrics = useMemo(() => {
    const total = shares.length;
    const approved = shares.filter((s) => s.shareStatus === 'APPROVED').length;
    const avgCommission =
      total > 0
        ? shares.reduce((acc, s) => acc + (s.commissionPercentage || 0), 0) / total
        : 0;
    const uniqueClients = new Set(shares.map((s) => s.clientId)).size;

    return { total, approved, avgCommission, uniqueClients };
  }, [shares]);

  // Edit Handlers
  const handleOpenEdit = (item: ClientProductShareItem) => {
    const isB2c = B2C_CLIENT_IDS.includes(item.clientId);
    setIsB2bClient(!isB2c);
    setEditingItem(item);
    setEditFormData({
      clientUnitPrice: item.clientUnitPrice || 0,
      clientUnitCourierPrice: item.clientUnitCourierPrice || 0,
      lakeeUnitPrice: item.lakeeUnitPrice || 0,
      lakeeUnitCourierPrice: item.lakeeUnitCourierPrice || 0,
      commissionPercentage: item.commissionPercentage || 0,
      shareStatus: item.shareStatus || 'APPROVED',
    });
  };

  // Auto calculate commission when prices change
  const handleClientPriceChange = (clientPrice: number) => {
    if (isB2bClient) {
      setEditFormData((prev) => ({
        ...prev,
        clientUnitPrice: clientPrice,
        lakeeUnitPrice: clientPrice,
        commissionPercentage: 0,
      }));
    } else {
      const lakeePrice = editFormData.lakeeUnitPrice;
      const commission =
        clientPrice > 0 ? ((clientPrice - lakeePrice) / clientPrice) * 100 : 0;
      setEditFormData((prev) => ({
        ...prev,
        clientUnitPrice: clientPrice,
        commissionPercentage: parseFloat(commission.toFixed(2)),
      }));
    }
  };

  const handleLakeePriceChange = (lakeePrice: number) => {
    if (isB2bClient) {
      setEditFormData((prev) => ({
        ...prev,
        clientUnitPrice: lakeePrice,
        lakeeUnitPrice: lakeePrice,
        commissionPercentage: 0,
      }));
    } else {
      const clientPrice = editFormData.clientUnitPrice;
      const commission =
        clientPrice > 0 ? ((clientPrice - lakeePrice) / clientPrice) * 100 : 0;
      setEditFormData((prev) => ({
        ...prev,
        lakeeUnitPrice: lakeePrice,
        commissionPercentage: parseFloat(commission.toFixed(2)),
      }));
    }
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setIsUpdating(true);
    try {
      await pricingService.updateClientProductShare(editingItem.id, editFormData);
      toast.success(`Updated commercial sales pricing for ${editingItem.sku || editingItem.id}`);
      setEditingItem(null);
      fetchShares();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to update client share sales pricing');
    } finally {
      setIsUpdating(false);
    }
  };

  // Bulk Template Download
  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    const toastId = toast.loading('Downloading client price change template...');
    try {
      await pricingService.downloadClientPriceTemplate();
      toast.success('Template downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to download template', { id: toastId });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  // Bulk Upload
  const handleUploadSpreadsheet = async () => {
    if (!uploadFile) {
      toast.error('Please choose an Excel file to upload');
      return;
    }
    setIsUploading(true);
    const toastId = toast.loading('Processing client price changes upload...');
    try {
      await pricingService.uploadClientPriceFile(uploadFile);
      toast.success('Client price changes applied successfully!', { id: toastId });
      setIsBulkModalOpen(false);
      setUploadFile(null);
      fetchShares();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to upload price changes', { id: toastId });
    } finally {
      setIsUploading(false);
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* Commercial 5 Components Info Banner */}
      <div className="bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-teal-500/10 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-4 text-xs shadow-xs flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 font-bold">
          <BadgePercent size={16} />
        </div>
        <div className="flex-1 text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <span>5 Commercial Price Components Structure</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
              Strict Commercial Isolation
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Sales price components are strictly commercial figures independent of operational carrier costs. For <strong>B2B Clients</strong>, Client Unit Price = Lakee Unit Price and Courier Charges match (0% Commission). For <strong>B2C Clients</strong>, commission is calculated from the realization spread.
          </p>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Share Bindings
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {totalCount.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Building2 size={20} />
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
              Avg Commission
            </p>
            <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              {metrics.avgCommission.toFixed(2)}%
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Percent size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Clients
            </p>
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {metrics.uniqueClients}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
        </div>
      </div>

      {/* Filter and Action Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-center gap-2.5">
          {/* Client filter */}
          <div className="w-full sm:w-56">
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="ALL">All Clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.clientName || c.legalName || `Client #${c.id}`}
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

          {/* Status filter */}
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

          {(selectedClientId !== 'ALL' || searchSku || selectedStatus !== 'ALL') && (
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
            onClick={fetchShares}
            className="h-9 w-9 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Refresh List"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setIsBulkModalOpen(true)}
            className="h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <FileSpreadsheet size={14} />
            Bulk Price Changes
          </button>
        </form>
      </div>

      {/* 5 Components Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">SKU / Product</th>
                <th className="py-3 px-4 text-right">Client Unit (₹)</th>
                <th className="py-3 px-4 text-right">Client Courier (₹)</th>
                <th className="py-3 px-4 text-right">Lakee Unit (₹)</th>
                <th className="py-3 px-4 text-right">Lakee Courier (₹)</th>
                <th className="py-3 px-4 text-center">Commission %</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={20} className="animate-spin text-blue-600" />
                      <span>Loading client sales prices...</span>
                    </div>
                  </td>
                </tr>
              ) : shares.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <BadgePercent size={28} className="text-slate-300 dark:text-slate-600" />
                      <span>No client share pricing found</span>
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
                        {item.clientName || `Client #${item.clientId}`}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">ID: {item.clientId}</p>
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <p className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {item.sku || `PROD-${item.productId}`}
                      </p>
                      {item.productName && (
                        <p className="text-[11px] text-slate-500 truncate" title={item.productName}>
                          {item.productName}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                      ₹{Number(item.clientUnitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                      ₹{Number(item.clientUnitCourierPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(item.lakeeUnitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                      ₹{Number(item.lakeeUnitCourierPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400">
                        {Number(item.commissionPercentage || 0).toFixed(2)}%
                      </span>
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
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                        title="Edit Commercial Sales Price"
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

      {/* MODAL 1: Edit 5 Commercial Components */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit 5 Commercial Sales Components
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  SKU: <span className="font-mono text-blue-600 font-bold">{editingItem.sku}</span> •{' '}
                  {editingItem.clientName || `Client #${editingItem.clientId}`}
                </p>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-slate-500 font-medium">Pricing Client Classification:</span>
                <span
                  className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                    isB2bClient
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                  }`}
                >
                  {isB2bClient ? 'B2B Client (1:1 Price Rule)' : 'B2C Client (Commission Spread)'}
                </span>
              </div>

              {/* 1. Client Unit Price & 3. Lakee Unit Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    1. Client Unit Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.clientUnitPrice}
                    onChange={(e) => handleClientPriceChange(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    3. Lakee Unit Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.lakeeUnitPrice}
                    onChange={(e) => handleLakeePriceChange(parseFloat(e.target.value) || 0)}
                    disabled={isB2bClient}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 font-bold text-emerald-600 dark:text-emerald-400"
                  />
                </div>
              </div>

              {/* 2. Client Courier Price & 4. Lakee Courier Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    2. Client Courier Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.clientUnitCourierPrice}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setEditFormData((prev) => ({
                        ...prev,
                        clientUnitCourierPrice: val,
                        ...(isB2bClient ? { lakeeUnitCourierPrice: val } : {}),
                      }));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    4. Lakee Courier Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.lakeeUnitCourierPrice}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        lakeeUnitCourierPrice: parseFloat(e.target.value) || 0,
                      }))
                    }
                    disabled={isB2bClient}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* 5. Commission % & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    5. Commission %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.commissionPercentage}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        commissionPercentage: parseFloat(e.target.value) || 0,
                      }))
                    }
                    disabled={isB2bClient}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 font-bold text-indigo-600 dark:text-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Status
                  </label>
                  <select
                    value={editFormData.shareStatus}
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
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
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
                Save Sales Pricing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Bulk Price Changes (Download / Upload) */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Bulk Client Price Revisions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Download template or upload edited client selling prices spreadsheet
                </p>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Step 1: Download Template */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Step 1: Download Official Template
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Exports pre-filled spreadsheet with active client share components
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  disabled={isDownloadingTemplate}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm shrink-0"
                >
                  {isDownloadingTemplate ? (
                    <RefreshCw size={13} className="animate-spin" />
                  ) : (
                    <Download size={13} />
                  )}
                  Template
                </button>
              </div>

              {/* Step 2: Upload File */}
              <div>
                <p className="font-semibold text-slate-900 dark:text-white mb-2">
                  Step 2: Upload Edited Spreadsheet
                </p>
                <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-2xl p-6 text-center transition-colors">
                  <input
                    type="file"
                    id="client-price-upload-input"
                    accept=".xlsx,.xls"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setUploadFile(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="client-price-upload-input"
                    className="cursor-pointer flex flex-col items-center justify-center gap-2"
                  >
                    <FileSpreadsheet size={36} className="text-emerald-600 dark:text-emerald-400" />
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {uploadFile ? uploadFile.name : 'Click to select revised .xlsx spreadsheet'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Updates Client Unit Price, Lakee Price, and Commission %
                    </p>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleUploadSpreadsheet}
                disabled={!uploadFile || isUploading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isUploading ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}
                Apply Bulk Revisions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
