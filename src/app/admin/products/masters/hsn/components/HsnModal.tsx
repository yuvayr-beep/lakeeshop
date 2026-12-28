'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Loader2, Save, Sparkles, Search, ChevronDown, Check } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { gstHsnService } from '@/services/gstHsn.service';
import { GstHsnItem } from '@/types/gstHsn';

interface Hsn {
  hsnId: number;
  hsnCode: string;
  description: string;
  taxPercentage: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  status: boolean;
}

interface HsnModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  hsn?: Hsn | null; // If passed, modal is in Edit/Version-Update mode
}

const DROPDOWN_PAGE_SIZE = 20;
const TAX_PERCENTAGE_OPTIONS = [0, 3, 5, 18, 40] as const;

export default function HsnModal({ open, onClose, onSuccess, hsn }: HsnModalProps) {
  const isEdit = !!hsn;

  // Form Fields
  const [hsnCode, setHsnCode] = useState('');
  const [description, setDescription] = useState('');
  const [taxPercentage, setTaxPercentage] = useState<number | ''>(18);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [saving, setSaving] = useState(false);

  // Searchable GST HSN Dropdown State
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownSearch, setDropdownSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [options, setOptions] = useState<GstHsnItem[]>([]);
  const [optionsPage, setOptionsPage] = useState(0);
  const [optionsTotal, setOptionsTotal] = useState(0);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedGstItem, setSelectedGstItem] = useState<GstHsnItem | null>(null);
  const [lastAutoDesc, setLastAutoDesc] = useState<string>('');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Set initial form states
  useEffect(() => {
    if (open) {
      setDropdownOpen(false);
      setDropdownSearch('');
      setDebouncedSearch('');
      setSelectedGstItem(null);
      setLastAutoDesc('');

      if (hsn) {
        setHsnCode(hsn.hsnCode);
        setDescription(hsn.description || '');
        const existingTax = Number(hsn.taxPercentage);
        setTaxPercentage(
          (TAX_PERCENTAGE_OPTIONS as readonly number[]).includes(existingTax) ? existingTax : ''
        );
        // Default new effective date to today when versioning
        const today = new Date().toISOString().split('T')[0];
        setEffectiveFrom(today);
      } else {
        setHsnCode('');
        setDescription('');
        setTaxPercentage(18);
        const today = new Date().toISOString().split('T')[0];
        setEffectiveFrom(today);
      }
    }
  }, [open, hsn]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (dropdownOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [dropdownOpen]);

  // Debounce dropdown search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(dropdownSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [dropdownSearch]);

  const fetchGstHsnOptions = useCallback(async (search: string, pageNum: number, append: boolean) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoadingOptions(true);
    }
    try {
      const data = await gstHsnService.getList({
        search: search || undefined,
        page: pageNum,
        size: DROPDOWN_PAGE_SIZE,
      });
      setOptions((prev) => {
        if (!append) return data.content;
        const existingIds = new Set(prev.map((p) => p.id));
        const nextItems = data.content.filter((item) => !existingIds.has(item.id));
        return [...prev, ...nextItems];
      });
      setOptionsPage(data.page);
      setOptionsTotal(data.totalElements);
    } catch (err) {
      console.error('Failed to fetch GST HSN options:', err);
      if (!append) {
        toast.error('Failed to load HSN code options');
      }
    } finally {
      setLoadingOptions(false);
      setLoadingMore(false);
    }
  }, []);

  // Load options when dropdown opens or search changes
  useEffect(() => {
    if (open && dropdownOpen) {
      fetchGstHsnOptions(debouncedSearch, 0, false);
    }
  }, [open, dropdownOpen, debouncedSearch, fetchGstHsnOptions]);

  const handleSelectOption = (item: GstHsnItem) => {
    setHsnCode(item.hsnCode);
    setSelectedGstItem(item);
    // Auto-fill description if empty or unchanged from previous auto-fill
    if (!description.trim() || description === lastAutoDesc) {
      const nextDesc = item.description || '';
      setDescription(nextDesc);
      setLastAutoDesc(nextDesc);
    }
    setDropdownOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hsnCode.trim()) {
      toast.error('Please select an HSN Code from the dropdown');
      return;
    }

    if (
      taxPercentage === '' ||
      !(TAX_PERCENTAGE_OPTIONS as readonly number[]).includes(Number(taxPercentage))
    ) {
      toast.error('Please select a valid Tax Percentage from the dropdown');
      return;
    }

    if (!effectiveFrom) {
      toast.error('Effective From date is required');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(isEdit ? 'Creating new HSN version...' : 'Creating HSN code...');

    const payload = {
      hsnCode: hsnCode.trim(),
      description: description.trim() || null,
      taxPercentage: Number(taxPercentage),
      effectiveFrom: effectiveFrom,
    };

    try {
      // Both Create and Edit/Version-Update call POST since the backend uses effectiveFrom date to version them
      await axiosInstance.post('/prod/hsn', payload);
      toast.success(isEdit ? 'HSN version updated successfully!' : 'HSN created successfully!', { id: toastId });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      const errMsg = err.response?.data?.message || err.message || 'An error occurred. Please try again.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const hasMoreOptions = options.length < optionsTotal;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity" onClick={onClose} />

      {/* Modal Box */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl flex flex-col max-h-[90vh] border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                {isEdit ? 'Update HSN Code Version' : 'Create HSN Code'}
              </h2>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isEdit ? `Updating rate version for HSN: ${hsn?.hsnCode}` : 'Select an official HSN/SAC code and configure tax rate'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Content */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4 font-sans">
          {/* Searchable HSN Code Dropdown (read-only selection, no free typing) */}
          <div ref={dropdownRef} className="relative">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              HSN Code <span className="text-red-500">*</span>
            </label>

            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              className={`w-full min-h-10 px-3.5 py-2 text-left text-sm bg-slate-50/50 hover:bg-white dark:bg-slate-950/20 dark:hover:bg-slate-900 border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all flex items-center justify-between gap-2 ${
                dropdownOpen
                  ? 'border-blue-500 bg-white dark:bg-slate-900 ring-2 ring-blue-500/20'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
              }`}
            >
              <div className="min-w-0 flex-1">
                {hsnCode ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100 shrink-0">
                      {hsnCode}
                    </span>
                    {(selectedGstItem?.description || hsn?.description) && (
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        — {selectedGstItem?.description || hsn?.description}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-slate-400 font-medium">
                    Select HSN Code from GST Portal list...
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {hsnCode && (
                  <span
                    role="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.stopPropagation();
                      setHsnCode('');
                      setSelectedGstItem(null);
                      if (description === lastAutoDesc) {
                        setDescription('');
                        setLastAutoDesc('');
                      }
                    }}
                    className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Clear selected HSN"
                  >
                    <X size={14} />
                  </span>
                )}
                <ChevronDown
                  size={16}
                  className={`text-slate-400 transition-transform duration-150 ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </div>
            </button>

            {dropdownOpen && (
              <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
                {/* Search Box inside Dropdown */}
                <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={dropdownSearch}
                      onChange={(e) => setDropdownSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      placeholder="Search by HSN code or description..."
                      className="w-full h-8 pl-8 pr-7 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    {dropdownSearch && (
                      <button
                        type="button"
                        onClick={() => setDropdownSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Dropdown List */}
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {loadingOptions ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 size={15} className="animate-spin text-blue-600" />
                      Searching HSN codes...
                    </div>
                  ) : options.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No matching HSN codes found
                    </div>
                  ) : (
                    <>
                      {options.map((item) => {
                        const isSelected = hsnCode === item.hsnCode;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectOption(item)}
                            className={`w-full px-3.5 py-2.5 text-left transition-colors flex items-start justify-between gap-2 ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                                  {item.hsnCode}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">#{item.id}</span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-snug">
                                {item.description}
                              </p>
                            </div>
                            {isSelected && (
                              <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}

                      {hasMoreOptions && (
                        <button
                          type="button"
                          disabled={loadingMore}
                          onClick={() => fetchGstHsnOptions(debouncedSearch, optionsPage + 1, true)}
                          className="w-full py-2 text-center text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-center gap-1.5"
                        >
                          {loadingMore ? (
                            <>
                              <Loader2 size={12} className="animate-spin" />
                              Loading more...
                            </>
                          ) : (
                            `Load more (${options.length} of ${optionsTotal.toLocaleString('en-IN')})`
                          )}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Tax Percentage */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tax Percentage (%) <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={taxPercentage === '' ? '' : String(taxPercentage)}
              onChange={(e) => {
                const val = e.target.value;
                setTaxPercentage(val === '' ? '' : Number(val));
              }}
              className="w-full h-10 px-3.5 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 transition-all font-medium cursor-pointer"
            >
              <option value="" disabled>
                Select Tax Percentage...
              </option>
              {TAX_PERCENTAGE_OPTIONS.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}%
                </option>
              ))}
            </select>
          </div>

          {/* Effective From */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Effective From <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="w-full h-10 px-3.5 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-medium"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write a brief description..."
              rows={3}
              className="w-full px-3.5 py-2 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-medium resize-none"
            />
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 flex-shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-slate-600 dark:text-slate-300 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-xl flex items-center gap-2 shadow-sm transition-all hover:shadow disabled:opacity-50"
          >
            {saving ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            {isEdit ? 'Update Version' : 'Save HSN'}
          </button>
        </div>

      </div>
    </div>
  );
}
