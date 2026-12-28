'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Tag,
  Building2,
  Truck,
  FileText,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WarehouseDispatchConfigItem,
  WarehouseDispatchConfigRequestDto,
} from '@/types/dispatchConfig';
import { ClientItem } from '@/types/invoiceGroup';
import { dispatchConfigService } from '@/services/dispatchConfig.service';

interface DispatchConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (savedItem: WarehouseDispatchConfigItem) => void;
  clients: ClientItem[];
  editingConfig?: WarehouseDispatchConfigItem | null;
}

const COMMON_SHIP_MODES = ['SURFACE', 'AIR', 'EXPRESS', 'HYPERLOCAL'];

export default function DispatchConfigModal({
  isOpen,
  onClose,
  onSuccess,
  clients,
  editingConfig,
}: DispatchConfigModalProps) {
  const [clientId, setClientId] = useState<number | ''>('');
  const [shipMode, setShipMode] = useState('SURFACE');
  const [excludedKeywords, setExcludedKeywords] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync form state when modal opens or editingConfig changes
  useEffect(() => {
    if (editingConfig) {
      setClientId(editingConfig.clientId);
      setShipMode(editingConfig.shipMode || 'SURFACE');
      setExcludedKeywords(editingConfig.excludedKeywords || '');
      setIsActive(editingConfig.isActive ?? true);
      setDescription(editingConfig.description || '');
    } else {
      setClientId(clients.length > 0 ? clients[0].id : '');
      setShipMode('SURFACE');
      setExcludedKeywords('power bank,powerbank');
      setIsActive(true);
      setDescription('');
    }
  }, [editingConfig, clients, isOpen]);

  if (!isOpen) return null;

  // Split preview tags
  const keywordTags = excludedKeywords
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      toast.warning('Please select a valid Client');
      return;
    }
    if (!shipMode.trim()) {
      toast.warning('Please select or specify a Ship Mode');
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading(
      editingConfig ? 'Updating configuration...' : 'Creating configuration...'
    );

    try {
      const payload: WarehouseDispatchConfigRequestDto = {
        id: editingConfig?.id || null,
        clientId: Number(clientId),
        shipMode: shipMode.trim().toUpperCase(),
        excludedKeywords: excludedKeywords.trim(),
        isActive,
        description: description.trim(),
      };

      const result = await dispatchConfigService.createOrUpdateDispatchConfig(payload);

      // Enhance result with clientName if missing
      const matchedClient = clients.find((c) => c.id === Number(clientId));
      const enhancedResult: WarehouseDispatchConfigItem = {
        ...result,
        clientName: result.clientName || matchedClient?.clientName || `Client #${clientId}`,
      };

      toast.success(
        editingConfig ? 'Configuration updated successfully!' : 'Configuration created successfully!',
        { id: toastId }
      );
      onSuccess(enhancedResult);
      onClose();
    } catch (err: any) {
      console.error('Save Dispatch Config error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to save configuration';
      toast.error(msg, { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scaleIn">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingConfig ? 'Edit Dispatch Configuration' : 'New Dispatch Configuration'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {editingConfig ? `Editing configuration #${editingConfig.id}` : 'Set up kiosk pack station eligibility rules'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Client Selection */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Building2 size={13} className="text-indigo-500" />
              <span>Client Account *</span>
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(Number(e.target.value))}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
            >
              <option value="" disabled>
                Select a client account...
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.clientName} (ID: {c.id})
                </option>
              ))}
            </select>
          </div>

          {/* Ship Mode */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Truck size={13} className="text-blue-500" />
              <span>Ship Mode *</span>
            </label>
            <div className="flex gap-2">
              <select
                value={shipMode}
                onChange={(e) => setShipMode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold uppercase focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
              >
                {COMMON_SHIP_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Excluded Keywords */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Tag size={13} className="text-rose-500" />
                <span>Excluded Product Keywords</span>
              </label>
              <span className="text-[11px] text-slate-400">Comma-separated</span>
            </div>
            <input
              type="text"
              value={excludedKeywords}
              onChange={(e) => setExcludedKeywords(e.target.value)}
              placeholder="e.g. power bank,powerbank,perfume,battery"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Products containing any of these keywords will be rejected at the kiosk with instructions to use regular print channels.
            </p>

            {/* Keyword Chips Preview */}
            {keywordTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {keywordTags.map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900"
                  >
                    🚫 {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <FileText size={13} className="text-slate-500" />
              <span>Description / Notes</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Loylty Surface warehouse dispatch cycle"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          {/* Active Status Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">Active Status</div>
              <p className="text-[11px] text-slate-400">
                Only active configurations are evaluated by the dispatch kiosk.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsActive((prev) => !prev)}
              className={`p-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 font-bold ${
                isActive
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
              }`}
            >
              {isActive ? (
                <>
                  <CheckCircle2 size={15} className="text-emerald-500" />
                  <span>ACTIVE</span>
                </>
              ) : (
                <>
                  <AlertCircle size={15} className="text-slate-400" />
                  <span>INACTIVE</span>
                </>
              )}
            </button>
          </div>

          {/* Modal Footer Actions */}
          <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !clientId}
              className="inline-flex items-center space-x-2 px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{editingConfig ? 'Save Changes' : 'Create Configuration'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
