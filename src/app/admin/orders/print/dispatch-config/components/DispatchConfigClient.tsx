'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sliders,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Pencil,
  PowerOff,
  Power,
  Tag,
  Truck,
  Building2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Layers,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WarehouseDispatchConfigItem,
} from '@/types/dispatchConfig';
import { ClientItem } from '@/types/invoiceGroup';
import { dispatchConfigService } from '@/services/dispatchConfig.service';
import { invoiceGroupService } from '@/services/invoiceGroup.service';
import DispatchConfigModal from './DispatchConfigModal';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

export default function DispatchConfigClient() {
  const [configs, setConfigs] = useState<WarehouseDispatchConfigItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [shipModeFilter, setShipModeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<WarehouseDispatchConfigItem | null>(null);

  // Deactivation Loading Tracker
  const [deactivatingId, setDeactivatingId] = useState<number | null>(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  // Fetch Lookups (Clients)
  const fetchClients = useCallback(async () => {
    try {
      const clientData = await invoiceGroupService.getClients();
      setClients(clientData || []);
    } catch (err) {
      console.warn('Failed to load clients lookup:', err);
    }
  }, []);

  // Fetch All Dispatch Configurations (Endpoint 4.1)
  const fetchConfigs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dispatchConfigService.getDispatchConfigs();
      setConfigs(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to load dispatch configs:', err);
      setError('Failed to load warehouse dispatch configurations. Please try again.');
      toast.error('Failed to load dispatch configurations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClients();
    fetchConfigs();
  }, [fetchClients, fetchConfigs]);

  // Handle Deactivate Configuration (Endpoint 4.3)
  const handleDeactivate = async (config: WarehouseDispatchConfigItem) => {
    const actionLabel = config.isActive ? 'Deactivate' : 'Toggle';
    if (!window.confirm(`Are you sure you want to deactivate dispatch config for ${config.clientName || 'Client #' + config.clientId} (${config.shipMode})?`)) {
      return;
    }

    setDeactivatingId(config.id);
    const toastId = toast.loading(`Deactivating config #${config.id}...`);

    try {
      await dispatchConfigService.deactivateDispatchConfig(config.id);
      toast.success(`Configuration #${config.id} deactivated successfully!`, { id: toastId });

      // Update local state optimistically
      setConfigs((prev) =>
        prev.map((item) => (item.id === config.id ? { ...item, isActive: false } : item))
      );
    } catch (err: any) {
      console.error('Deactivate config error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to deactivate configuration';
      toast.error(msg, { id: toastId });
    } finally {
      setDeactivatingId(null);
    }
  };

  // Filter Configurations
  const filteredConfigs = useMemo(() => {
    return configs.filter((c) => {
      // Ship Mode Filter
      if (shipModeFilter !== 'ALL' && c.shipMode?.toUpperCase() !== shipModeFilter) {
        return false;
      }
      // Status Filter
      if (statusFilter === 'ACTIVE' && !c.isActive) return false;
      if (statusFilter === 'INACTIVE' && c.isActive) return false;

      // Text Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchClient = c.clientName?.toLowerCase().includes(q);
        const matchClientId = String(c.clientId).includes(q);
        const matchKeywords = c.excludedKeywords?.toLowerCase().includes(q);
        const matchDesc = c.description?.toLowerCase().includes(q);
        const matchMode = c.shipMode?.toLowerCase().includes(q);
        if (!matchClient && !matchClientId && !matchKeywords && !matchDesc && !matchMode) {
          return false;
        }
      }
      return true;
    });
  }, [configs, searchQuery, shipModeFilter, statusFilter]);

  // Available Ship Modes in current records
  const availableShipModes = useMemo(() => {
    const set = new Set<string>();
    configs.forEach((c) => {
      if (c.shipMode) set.add(c.shipMode.toUpperCase());
    });
    return Array.from(set).sort();
  }, [configs]);

  // Summary Metrics
  const activeCount = useMemo(() => configs.filter((c) => c.isActive).length, [configs]);
  const inactiveCount = useMemo(() => configs.filter((c) => !c.isActive).length, [configs]);
  const isFiltered = Boolean(
    searchQuery.trim() || shipModeFilter !== 'ALL' || statusFilter !== 'ALL'
  );

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredConfigs.length / itemsPerPage));
  const paginatedConfigs = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredConfigs.slice(start, start + itemsPerPage);
  }, [filteredConfigs, currentPage, itemsPerPage]);

  const handleOpenCreateModal = () => {
    setEditingConfig(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (config: WarehouseDispatchConfigItem) => {
    setEditingConfig(config);
    setIsModalOpen(true);
  };

  const handleModalSuccess = (savedItem: WarehouseDispatchConfigItem) => {
    setConfigs((prev) => {
      const idx = prev.findIndex((c) => c.id === savedItem.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = savedItem;
        return updated;
      }
      return [savedItem, ...prev];
    });
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* INLINE SUMMARY STATISTICS CONTROL BAR (MATCHING APPLICATION STANDARD) */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {/* Heading */}
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Sliders size={16} className="text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Dispatch Config Summary
              </h3>
            </div>

            {/* Stat 1: Total Configurations */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Configurations:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {configs.length}{' '}
                {isFiltered && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredConfigs.length} shown)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stat 2: Active */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Active:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {activeCount}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stat 3: Inactive */}
            <div className="flex items-center gap-1.5 shrink-0">
              <AlertCircle size={14} className="text-rose-500 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Inactive:</span>
              <span className="font-bold text-rose-500 dark:text-rose-400">
                {inactiveCount}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stat 4: Filter Status */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Filter size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Status:</span>
              <span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">
                {isFiltered ? 'Filtered' : 'All Rules'}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={fetchConfigs}
              disabled={loading}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Config</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* FILTER CONTROLS BAR */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto flex-1">
            {/* Search Box */}
            <div className="relative flex-1 sm:w-80 min-w-[240px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by client, keywords, notes..."
                className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Ship Mode Filter */}
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-semibold text-slate-500">Mode:</span>
              <select
                value={shipModeFilter}
                onChange={(e) => {
                  setShipModeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Modes</option>
                {availableShipModes.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-semibold text-slate-500">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>
            </div>
          </div>

          {/* Reset Filters */}
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setShipModeFilter('ALL');
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
              className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* CONFIGURATIONS DATA TABLE */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-3" />
            <p className="text-sm font-semibold">Loading warehouse dispatch configurations...</p>
            <p className="text-xs text-slate-400 mt-1">Retrieving client rules and keyword exclusions</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-red-500">
            <AlertCircle className="h-10 w-10 text-red-500 mb-2" />
            <p className="text-sm font-semibold">{error}</p>
            <button
              onClick={fetchConfigs}
              className="mt-3 px-4 py-2 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : configs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900 mb-3">
              <Sliders className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              No Dispatch Configurations Found
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              Set up your first client warehouse dispatch configuration to activate kiosk pack stations.
            </p>
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create Configuration</span>
            </button>
          </div>
        ) : filteredConfigs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              No dispatch configurations match your filter criteria
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setShipModeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="mt-2 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                  <th className="py-3 px-3 w-14 text-center">#</th>
                  <th className="py-3 px-3 font-semibold uppercase">Client Account</th>
                  <th className="py-3 px-3 w-28 text-center font-semibold uppercase">Ship Mode</th>
                  <th className="py-3 px-3 font-semibold uppercase">Excluded Keywords</th>
                  <th className="py-3 px-3 font-semibold uppercase">Description / Notes</th>
                  <th className="py-3 px-3 w-24 text-center font-semibold uppercase">Status</th>
                  <th className="py-3 px-3 w-32 text-center font-semibold uppercase">Updated</th>
                  <th className="py-3 px-3 text-right font-semibold uppercase w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {paginatedConfigs.map((config, idx) => {
                  const sNo = (currentPage - 1) * itemsPerPage + idx + 1;
                  const keywordsList = config.excludedKeywords
                    ? config.excludedKeywords.split(',').map((k) => k.trim()).filter(Boolean)
                    : [];

                  return (
                    <tr
                      key={config.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* S.No */}
                      <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                        {sNo}
                      </td>

                      {/* Client Account */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Building2 size={13} className="text-indigo-500 shrink-0" />
                          <span>{config.clientName || `Client #${config.clientId}`}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          ID: {config.clientId}
                        </div>
                      </td>

                      {/* Ship Mode */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <Truck size={11} className="mr-1 inline" />
                          {config.shipMode || 'SURFACE'}
                        </span>
                      </td>

                      {/* Excluded Keywords */}
                      <td className="py-3 px-3">
                        {keywordsList.length > 0 ? (
                          <div className="flex flex-wrap gap-1 max-w-sm">
                            {keywordsList.map((kw, kwIdx) => (
                              <span
                                key={kwIdx}
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900"
                              >
                                {kw}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">No exclusions</span>
                        )}
                      </td>

                      {/* Description / Notes */}
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                        <div className="line-clamp-2 text-xs">
                          {config.description || '-'}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        {config.isActive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            ACTIVE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            INACTIVE
                          </span>
                        )}
                      </td>

                      {/* Updated At */}
                      <td className="py-3 px-3 text-center text-[11px] text-slate-400 font-mono">
                        {config.updatedAt
                          ? new Date(config.updatedAt).toLocaleDateString('en-IN')
                          : config.createdAt
                          ? new Date(config.createdAt).toLocaleDateString('en-IN')
                          : 'N/A'}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(config)}
                            className="p-1.5 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Edit Configuration"
                          >
                            <Pencil size={14} />
                          </button>

                          {/* Deactivate */}
                          {config.isActive && (
                            <button
                              type="button"
                              onClick={() => handleDeactivate(config)}
                              disabled={deactivatingId === config.id}
                              className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors disabled:opacity-40 cursor-pointer"
                              title="Deactivate Configuration"
                            >
                              {deactivatingId === config.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <PowerOff size={14} />
                              )}
                            </button>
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

        {/* Pagination Footer */}
        {filteredConfigs.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center space-x-2">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
              >
                {PER_PAGE_OPTIONS.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
              <span>rules per page</span>
            </div>

            <div>
              Showing {filteredConfigs.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredConfigs.length)} of{' '}
              {filteredConfigs.length} Configurations
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 py-1 font-bold">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <DispatchConfigModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleModalSuccess}
        clients={clients}
        editingConfig={editingConfig}
      />
    </div>
  );
}
