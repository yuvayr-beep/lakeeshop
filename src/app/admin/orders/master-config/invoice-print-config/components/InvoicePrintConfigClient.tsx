'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sliders,
  Globe,
  Building2,
  Plus,
  RefreshCw,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Trash2,
  Layers,
  Info,
  Check,
  X,
  Power,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { InvoicePrintConfigItem } from '@/types/invoicePrintConfig';
import { ClientItem } from '@/types/invoiceGroup';
import { invoicePrintConfigService } from '@/services/invoicePrintConfig.service';
import InvoicePrintConfigModal from './InvoicePrintConfigModal';

export default function InvoicePrintConfigClient() {
  // Main Data States
  const [configs, setConfigs] = useState<InvoicePrintConfigItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedConfig, setSelectedConfig] = useState<InvoicePrintConfigItem | null>(null);
  const [isGlobalModalMode, setIsGlobalModalMode] = useState(false);

  // Delete Confirmation State
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<InvoicePrintConfigItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Fetch Configurations & Clients
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    console.log('%c📋 [/admin/orders/master-config/invoice-print-config] Fetching configs...', 'color: #3b82f6; font-weight: bold;');
    try {
      const [configsData, clientsData] = await Promise.allSettled([
        invoicePrintConfigService.getConfigs(),
        invoicePrintConfigService.getClients(),
      ]);

      if (configsData.status === 'fulfilled') {
        setConfigs(configsData.value || []);
      } else {
        console.error('Failed to fetch invoice print configs:', configsData.reason);
        setError('Failed to load invoice print configurations.');
        toast.error('Failed to load configurations');
      }

      if (clientsData.status === 'fulfilled') {
        setClients(clientsData.value || []);
      }
    } catch (err: any) {
      console.error('Error fetching data:', err);
      setError('An unexpected error occurred while loading data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Global Configuration
  const globalConfig = useMemo(() => {
    return configs.find((c) => c.isGlobal || c.clientId === null) || null;
  }, [configs]);

  // Client Overrides List
  const clientOverrides = useMemo(() => {
    return configs.filter((c) => !c.isGlobal && c.clientId !== null);
  }, [configs]);

  // Filtered Client Overrides
  const filteredClientOverrides = useMemo(() => {
    return clientOverrides.filter((c) => {
      // Search match
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        c.clientName?.toLowerCase().includes(q) ||
        String(c.clientId).includes(q) ||
        c.description?.toLowerCase().includes(q);

      // Status match
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && c.isActive) ||
        (statusFilter === 'inactive' && !c.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [clientOverrides, searchQuery, statusFilter]);

  // Existing Client IDs that already have an override configured
  const existingClientIds = useMemo(() => {
    return clientOverrides
      .map((c) => c.clientId)
      .filter((id): id is number => id !== null);
  }, [clientOverrides]);

  // Handlers for Modals
  const handleOpenGlobalEdit = () => {
    setSelectedConfig(globalConfig);
    setIsGlobalModalMode(true);
    setIsModalOpen(true);
  };

  const handleOpenAddClientOverride = () => {
    setSelectedConfig(null);
    setIsGlobalModalMode(false);
    setIsModalOpen(true);
  };

  const handleOpenEditClientOverride = (item: InvoicePrintConfigItem) => {
    setSelectedConfig(item);
    setIsGlobalModalMode(false);
    setIsModalOpen(true);
  };

  // Toggle active status directly
  const handleToggleStatus = async (item: InvoicePrintConfigItem) => {
    const updatedStatus = !item.isActive;
    const toastId = toast.loading(
      `Setting ${item.clientName || 'Global Config'} to ${updatedStatus ? 'Active' : 'Inactive'}...`
    );

    try {
      await invoicePrintConfigService.saveConfig({
        id: item.id,
        clientId: item.clientId,
        separateBulk: item.separateBulk,
        bulkThresholdQuantity: item.bulkThresholdQuantity,
        description: item.description,
        isActive: updatedStatus,
      });

      toast.success(
        `${item.clientName || 'Global Config'} is now ${updatedStatus ? 'Active' : 'Inactive'}`,
        { id: toastId }
      );
      fetchData();
    } catch (err: any) {
      console.error('Failed to toggle status:', err);
      toast.error('Failed to update status', { id: toastId });
    }
  };

  // Delete Client Override
  const handleDeleteConfirm = async () => {
    if (!deleteConfirmItem) return;

    setDeleting(true);
    const toastId = toast.loading(`Deleting override for ${deleteConfirmItem.clientName}...`);

    try {
      await invoicePrintConfigService.deleteConfig(deleteConfirmItem.id);
      toast.success('Client override deleted successfully', { id: toastId });
      setDeleteConfirmItem(null);
      fetchData();
    } catch (err: any) {
      console.error('Failed to delete config:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete configuration';
      toast.error(msg, { id: toastId });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-10">
      {/* =================================================================== */}
      {/* GLOBAL ERP DEFAULT CONFIGURATION CARD                               */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shadow-2xs">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Global ERP Default Rule
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                  Global Default
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Applies to all clients across the ERP unless overridden by a client-specific rule below
              </p>
            </div>
          </div>

          {/* Action to Edit Global */}
          <button
            type="button"
            onClick={handleOpenGlobalEdit}
            className="inline-flex items-center space-x-2 px-4 py-2 text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-xl border border-blue-200 dark:border-blue-800 transition-colors shadow-2xs cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{globalConfig ? 'Edit Global Default' : 'Configure Global Default'}</span>
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600 mr-2" />
            <span className="text-xs font-semibold">Loading global configuration...</span>
          </div>
        ) : globalConfig ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            {/* Stat 1: Separate Bulk */}
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Separate Bulk Orders
              </span>
              <div className="flex items-center space-x-2 pt-1">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                    globalConfig.separateBulk
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${globalConfig.separateBulk ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  {globalConfig.separateBulk ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>

            {/* Stat 2: Bulk Threshold Quantity */}
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Bulk Threshold Quantity
              </span>
              <div className="flex items-center space-x-2 pt-1">
                <span className="text-xl font-extrabold font-mono text-slate-900 dark:text-white">
                  ≥ {globalConfig.bulkThresholdQuantity}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  items per order
                </span>
              </div>
            </div>

            {/* Stat 3: Status */}
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Rule Status
              </span>
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleToggleStatus(globalConfig)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border cursor-pointer hover:opacity-80 transition-opacity ${
                    globalConfig.isActive
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800'
                  }`}
                  title="Click to toggle active status"
                >
                  <span className={`h-2 w-2 rounded-full ${globalConfig.isActive ? 'bg-emerald-500' : 'bg-red-500'}`} />
                  {globalConfig.isActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            </div>

            {/* Stat 4: Description */}
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Description
              </span>
              <p className="text-xs text-slate-700 dark:text-slate-300 font-medium truncate pt-1" title={globalConfig.description || ''}>
                {globalConfig.description || 'Global Default Bulk Configuration'}
              </p>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-slate-500">
            <p className="text-xs">No Global Default configuration found. Defaulting to 11 items.</p>
            <button
              onClick={handleOpenGlobalEdit}
              className="mt-2 text-xs font-bold text-blue-600 hover:underline"
            >
              Create Global Default Configuration
            </button>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* 3. SECTION: CLIENT-SPECIFIC OVERRIDES TABLE                          */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xs space-y-4">
        {/* Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-center space-x-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shadow-2xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Client-Specific Overrides
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {clientOverrides.length} Override{clientOverrides.length !== 1 ? 's' : ''}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Custom quantity thresholds and bulk separation toggles per individual client
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search overrides..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
              />
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={fetchData}
              disabled={loading}
              className="flex items-center justify-center h-8 w-8 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs cursor-pointer"
              title="Refresh configurations"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {/* Add Client Override Button */}
            <button
              type="button"
              onClick={handleOpenAddClientOverride}
              className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Client Override</span>
            </button>
          </div>
        </div>

        {/* Overrides Table */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-2" />
            <p className="text-xs font-semibold">Loading client overrides...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-red-500">
            <AlertTriangle className="h-8 w-8 text-red-500 mb-2" />
            <p className="text-xs font-semibold">{error}</p>
            <button
              onClick={fetchData}
              className="mt-3 px-3 py-1.5 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : clientOverrides.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 mb-3">
              <Building2 className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              No Client Overrides Configured
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
              All clients are currently utilizing the <strong>Global ERP Default</strong> bulk threshold (≥ {globalConfig?.bulkThresholdQuantity ?? 11} items).
            </p>
            <button
              type="button"
              onClick={handleOpenAddClientOverride}
              className="mt-4 inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Client Override</span>
            </button>
          </div>
        ) : filteredClientOverrides.length === 0 ? (
          <div className="py-12 text-center text-slate-500">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              No client overrides match your filter
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-2 text-xs font-bold text-indigo-600 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                  <th className="py-3 px-3 w-12 text-center">#</th>
                  <th className="py-3 px-4 font-semibold uppercase">Client</th>
                  <th className="py-3 px-4 w-40 text-center font-semibold uppercase">Separate Bulk</th>
                  <th className="py-3 px-4 w-40 text-center font-semibold uppercase">Threshold Qty</th>
                  <th className="py-3 px-4 font-semibold uppercase">Description</th>
                  <th className="py-3 px-4 w-32 text-center font-semibold uppercase">Status</th>
                  <th className="py-3 px-4 w-32 text-right font-semibold uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {filteredClientOverrides.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* Index */}
                    <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                      {idx + 1}
                    </td>

                    {/* Client Name & ID */}
                    <td className="py-3 px-4">
                      <div className="flex items-center space-x-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold">
                          {item.clientName ? item.clientName.charAt(0).toUpperCase() : 'C'}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.clientName || `Client #${item.clientId}`}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            Client ID: #{item.clientId}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Separate Bulk */}
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          item.separateBulk
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${item.separateBulk ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        {item.separateBulk ? 'Enabled' : 'Disabled'}
                      </span>
                    </td>

                    {/* Bulk Threshold Quantity */}
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold font-mono bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        ≥ {item.bulkThresholdQuantity} items
                      </span>
                    </td>

                    {/* Description */}
                    <td className="py-3 px-4">
                      <span className="text-slate-600 dark:text-slate-300 text-xs">
                        {item.description || '—'}
                      </span>
                    </td>

                    {/* Status Toggle Badge */}
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border cursor-pointer hover:opacity-80 transition-opacity ${
                          item.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800'
                        }`}
                        title="Click to toggle status"
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${item.isActive ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        {item.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditClientOverride(item)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 transition-colors cursor-pointer"
                          title="Edit Override"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmItem(item)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          title="Delete Override"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* 4. MODAL: CREATE / EDIT CONFIGURATION                               */}
      {/* =================================================================== */}
      <InvoicePrintConfigModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSaved={fetchData}
        initialData={selectedConfig}
        isGlobalMode={isGlobalModalMode}
        clients={clients}
        existingClientIds={existingClientIds}
      />

      {/* =================================================================== */}
      {/* 5. DELETE CONFIRMATION DIALOG                                       */}
      {/* =================================================================== */}
      {deleteConfirmItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center space-x-3 text-red-600 dark:text-red-400">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete Client Override?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This action removes the custom threshold for this client.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to delete the configuration override for{' '}
              <strong>{deleteConfirmItem.clientName || `Client #${deleteConfirmItem.clientId}`}</strong>? Once deleted, this client will automatically revert to the Global ERP Default bulk threshold (≥ {globalConfig?.bulkThresholdQuantity ?? 11} items).
            </p>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmItem(null)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="inline-flex items-center space-x-2 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 active:bg-red-800 rounded-xl shadow transition-all disabled:opacity-50"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                <span>Delete Override</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
