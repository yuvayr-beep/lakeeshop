'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Loader2,
  Building2,
  Globe,
  Sliders,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Layers,
  Search,
  ChevronDown,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoicePrintConfigItem,
  InvoicePrintConfigPayload,
} from '@/types/invoicePrintConfig';
import { ClientItem } from '@/types/invoiceGroup';
import { invoicePrintConfigService } from '@/services/invoicePrintConfig.service';

interface InvoicePrintConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialData: InvoicePrintConfigItem | null;
  isGlobalMode?: boolean;
  clients: ClientItem[];
  existingClientIds: number[];
}

export default function InvoicePrintConfigModal({
  isOpen,
  onClose,
  onSaved,
  initialData,
  isGlobalMode = false,
  clients,
  existingClientIds,
}: InvoicePrintConfigModalProps) {
  // Form State
  const [scope, setScope] = useState<'global' | 'client'>(
    initialData?.isGlobal || isGlobalMode ? 'global' : 'client'
  );
  const [clientId, setClientId] = useState<number | ''>(
    initialData?.clientId ?? ''
  );
  const [clientSearchQuery, setClientSearchQuery] = useState('');
  const [separateBulk, setSeparateBulk] = useState<boolean>(
    initialData ? initialData.separateBulk : true
  );
  const [bulkThresholdQuantity, setBulkThresholdQuantity] = useState<number>(
    initialData ? initialData.bulkThresholdQuantity : 11
  );
  const [description, setDescription] = useState<string>(
    initialData?.description || ''
  );
  const [isActive, setIsActive] = useState<boolean>(
    initialData !== null ? initialData.isActive : true
  );

  const [saving, setSaving] = useState(false);
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const clientDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        clientDropdownRef.current &&
        !clientDropdownRef.current.contains(event.target as Node)
      ) {
        setIsClientDropdownOpen(false);
      }
    }
    if (isClientDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isClientDropdownOpen]);

  // Sync state when initialData or isGlobalMode changes
  useEffect(() => {
    if (initialData) {
      setScope(initialData.isGlobal || initialData.clientId === null ? 'global' : 'client');
      setClientId(initialData.clientId ?? '');
      setSeparateBulk(initialData.separateBulk);
      setBulkThresholdQuantity(initialData.bulkThresholdQuantity);
      setDescription(initialData.description || '');
      setIsActive(initialData.isActive);
    } else {
      setScope(isGlobalMode ? 'global' : 'client');
      setClientId('');
      setSeparateBulk(true);
      setBulkThresholdQuantity(11);
      setDescription(isGlobalMode ? 'Global default bulk threshold' : '');
      setIsActive(true);
    }
    setClientSearchQuery('');
  }, [initialData, isGlobalMode, isOpen]);

  // Filter clients for dropdown
  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return clients;
    const q = clientSearchQuery.toLowerCase().trim();
    return clients.filter(
      (c) =>
        c.clientName?.toLowerCase().includes(q) ||
        c.clientCode?.toLowerCase().includes(q) ||
        String(c.id).includes(q)
    );
  }, [clients, clientSearchQuery]);

  // Selected client object
  const selectedClient = useMemo(() => {
    if (!clientId) return null;
    return clients.find((c) => c.id === clientId) || null;
  }, [clients, clientId]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialData);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (scope === 'client' && !clientId) {
      toast.warning('Please select a client for this override configuration');
      return;
    }

    if (!bulkThresholdQuantity || bulkThresholdQuantity < 1) {
      toast.warning('Bulk threshold quantity must be at least 1');
      return;
    }

    const payload: InvoicePrintConfigPayload = {
      ...(initialData?.id ? { id: initialData.id } : {}),
      clientId: scope === 'global' ? null : Number(clientId),
      separateBulk,
      bulkThresholdQuantity: Number(bulkThresholdQuantity),
      description: description.trim() || (scope === 'global' ? 'Global Default Bulk Configuration' : 'Client Specific Bulk Threshold'),
      isActive,
    };

    setSaving(true);
    const toastId = toast.loading(
      isEditing ? 'Updating invoice print configuration...' : 'Saving new configuration...'
    );

    try {
      await invoicePrintConfigService.saveConfig(payload);
      toast.success(
        isEditing
          ? 'Invoice print configuration updated successfully!'
          : 'Invoice print configuration saved successfully!',
        { id: toastId }
      );
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Error saving invoice print config:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to save configuration';
      toast.error(msg, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center space-x-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-2xl border shadow-2xs ${
                scope === 'global'
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                  : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
              }`}
            >
              {scope === 'global' ? <Globe className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isEditing
                  ? scope === 'global'
                    ? 'Edit Global Bulk Default'
                    : 'Edit Client Override'
                  : scope === 'global'
                  ? 'Configure Global Bulk Default'
                  : 'Add Client Override'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {scope === 'global'
                  ? 'Applies to all clients across the ERP system'
                  : 'Custom bulk splitting threshold for a specific client'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {/* Scope Selector (Only selectable when creating new and not forced global) */}
          {!isEditing && !isGlobalMode && (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Configuration Scope
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setScope('client')}
                  className={`flex items-center space-x-2.5 p-3 rounded-2xl border text-left transition-all ${
                    scope === 'client'
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-bold shadow-2xs'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Building2 className={`h-4 w-4 ${scope === 'client' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold">Client Override</div>
                    <div className="text-[10px] text-slate-500 font-normal">Specific client rules</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setScope('global')}
                  className={`flex items-center space-x-2.5 p-3 rounded-2xl border text-left transition-all ${
                    scope === 'global'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 font-bold shadow-2xs'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Globe className={`h-4 w-4 ${scope === 'global' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold">Global Default</div>
                    <div className="text-[10px] text-slate-500 font-normal">All clients ERP default</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Client Selector (Single Search-with-List Dropdown) */}
          {scope === 'client' && (
            <div className="space-y-1.5" ref={clientDropdownRef}>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Select Client *</span>
                {selectedClient && (
                  <span className="text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                    ID: #{selectedClient.id} ({selectedClient.clientCode || 'N/A'})
                  </span>
                )}
              </label>

              {isEditing ? (
                <div className="flex items-center space-x-2 p-3 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white">
                  <Building2 className="h-4 w-4 text-indigo-500 shrink-0" />
                  <span>{initialData?.clientName || `Client #${initialData?.clientId}`}</span>
                  <span className="text-[11px] text-slate-400">(Client cannot be changed when editing)</span>
                </div>
              ) : (
                <div className="relative">
                  {/* Single Searchable Input */}
                  <div className="relative flex items-center">
                    <Search className="absolute left-3.5 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={
                        isClientDropdownOpen
                          ? clientSearchQuery
                          : selectedClient
                          ? `${selectedClient.clientName} (${selectedClient.clientCode || `#${selectedClient.id}`})`
                          : ''
                      }
                      onChange={(e) => {
                        setClientSearchQuery(e.target.value);
                        if (!isClientDropdownOpen) setIsClientDropdownOpen(true);
                      }}
                      onFocus={() => {
                        setIsClientDropdownOpen(true);
                        setClientSearchQuery('');
                      }}
                      placeholder="Search and select client..."
                      className={`w-full pl-10 pr-9 py-2.5 text-xs font-medium rounded-xl border transition-all ${
                        isClientDropdownOpen
                          ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 hover:border-slate-300'
                      } text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none`}
                    />

                    {selectedClient && !isClientDropdownOpen ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setClientId('');
                          setClientSearchQuery('');
                        }}
                        className="absolute right-3 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        title="Clear selection"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <ChevronDown
                        className={`absolute right-3.5 h-4 w-4 text-slate-400 pointer-events-none transition-transform duration-200 ${
                          isClientDropdownOpen ? 'rotate-180 text-indigo-500' : ''
                        }`}
                      />
                    )}
                  </div>

                  {/* Dropdown Menu List */}
                  {isClientDropdownOpen && (
                    <div className="absolute left-0 top-full z-50 mt-1.5 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 max-h-56 overflow-y-auto animate-in fade-in zoom-in-95">
                      {filteredClients.length === 0 ? (
                        <div className="py-6 px-3 text-center text-xs text-slate-400">
                          No clients found matching &ldquo;{clientSearchQuery}&rdquo;
                        </div>
                      ) : (
                        filteredClients.map((c) => {
                          const isSelected = c.id === clientId;
                          const alreadyHasOverride = existingClientIds.includes(c.id);

                          return (
                            <div
                              key={c.id}
                              onClick={() => {
                                if (alreadyHasOverride && c.id !== initialData?.clientId) {
                                  toast.warning('An override already exists for this client');
                                  return;
                                }
                                setClientId(c.id);
                                setIsClientDropdownOpen(false);
                                setClientSearchQuery('');
                              }}
                              className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-bold'
                                  : alreadyHasOverride && c.id !== initialData?.clientId
                                  ? 'opacity-50 cursor-not-allowed hover:bg-transparent text-slate-400'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5 truncate">
                                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-100/70 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 text-[10px] font-bold shrink-0">
                                  {c.clientName ? c.clientName.charAt(0).toUpperCase() : 'C'}
                                </div>
                                <div className="truncate">
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {c.clientName}
                                  </span>
                                  <span className="ml-1.5 text-[11px] font-mono text-slate-400">
                                    ({c.clientCode || `#${c.id}`})
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center space-x-2 shrink-0 ml-2">
                                {alreadyHasOverride && c.id !== initialData?.clientId && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                    Override Exists
                                  </span>
                                )}
                                {isSelected && (
                                  <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Separate Bulk Orders Switch */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-2">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Separate Bulk Orders</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Splits large quantity orders into a dedicated &lt;GroupName&gt; BULK invoice group
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={separateBulk}
                  onChange={(e) => setSeparateBulk(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          </div>

          {/* Bulk Threshold Quantity */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-amber-500" />
                <span>Bulk Threshold Quantity *</span>
              </label>
              <span className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                ≥ {bulkThresholdQuantity} items
              </span>
            </div>

            <div className="flex items-center space-x-3">
              <input
                type="number"
                min="1"
                step="1"
                value={bulkThresholdQuantity}
                onChange={(e) => setBulkThresholdQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-32 px-3 py-2 text-sm font-bold font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
              />

              {/* Quick Presets */}
              <div className="flex items-center space-x-1.5">
                {[5, 10, 11, 15, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBulkThresholdQuantity(preset)}
                    className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-lg border transition-all ${
                      bulkThresholdQuantity === preset
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <HelpCircle className="h-3 w-3 text-slate-400" />
              <span>
                Any order containing <strong>{bulkThresholdQuantity}</strong> or more total item quantity will be separated into the BULK invoice group.
              </span>
            </p>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Description / Remarks
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                scope === 'global'
                  ? 'Global default bulk threshold across ERP system'
                  : 'Custom threshold agreement for this client'
              }
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Active Status */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">Active Status</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Enable or disable this configuration rule
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center space-x-2 px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow transition-all disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>{isEditing ? 'Save Changes' : 'Create Configuration'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
