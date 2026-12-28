'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Save,
  Loader2,
  Edit3,
  AlertCircle,
  Warehouse,
  Building2,
  Search,
  Check,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  GroupedInvoice,
  GrnDetailDto,
  GrnEditRequestDto,
  PendingMergeContext,
  SupplierOption,
  WarehouseOption,
  formatCurrencyInr,
  round2,
  computeInvoiceTotals,
} from './grnTypes';

interface SupplierAddressLite {
  id: number;
  label?: string;
  city?: string;
  state?: string;
  gstin?: string | null;
  isDefault?: boolean;
  isPrimary?: boolean;
}

interface EditGrnHeaderModalProps {
  grn: GroupedInvoice | null;
  xUser: string;
  warehouses?: WarehouseOption[];
  suppliers?: SupplierOption[];
  onClose: () => void;
  onSuccess: () => void;
  onDuplicateConflict: (context: PendingMergeContext) => void;
}

const parseNdjsonList = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    return [raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return parseNdjsonList(JSON.parse(trimmed));
      } catch {
        // Fallback to line-by-line NDJSON parsing
      }
    }
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line)];
        } catch {
          return [];
        }
      });
  }
  return [];
};

const getSupplierIdValue = (s: SupplierOption): number | null => {
  const id = s.id ?? s.supplierId;
  return typeof id === 'number' && !Number.isNaN(id) ? id : null;
};

const getSupplierLabelValue = (s: SupplierOption): string => {
  const id = getSupplierIdValue(s);
  return (s.name || s.supplierName || s.legalName || (id !== null ? `Supplier #${id}` : '')).trim();
};

export default function EditGrnHeaderModal({
  grn,
  xUser,
  warehouses,
  suppliers,
  onClose,
  onSuccess,
  onDuplicateConflict,
}: EditGrnHeaderModalProps) {
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [highlightedSupplierIdx, setHighlightedSupplierIdx] = useState(0);
  const [fetchedSuppliers, setFetchedSuppliers] = useState<SupplierOption[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);
  const [supplierAddressOptions, setSupplierAddressOptions] = useState<SupplierAddressLite[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);

  const [warehouseId, setWarehouseId] = useState('');
  const [fetchedWarehouses, setFetchedWarehouses] = useState<WarehouseOption[]>([]);
  const [loadingWarehouses, setLoadingWarehouses] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [invoiceDiscountType, setInvoiceDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('PERCENTAGE');
  const [invoiceDiscountAmount, setInvoiceDiscountAmount] = useState('0');
  const [invoiceTotalAmount, setInvoiceTotalAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Track user edits so background GRN detail hydration won't overwrite manual changes
  const userTouchedSupplierRef = useRef(false);
  const userTouchedGstinRef = useRef(false);
  const userTouchedRemarksRef = useRef(false);
  const supplierDropdownRef = useRef<HTMLDivElement | null>(null);

  const supplierOptions = useMemo(() => {
    const base = suppliers && suppliers.length > 0 ? [...suppliers] : [...fetchedSuppliers];
    const currentIdNum = supplierId ? Number(supplierId) : null;
    if (
      currentIdNum &&
      !Number.isNaN(currentIdNum) &&
      !base.some((s) => getSupplierIdValue(s) === currentIdNum)
    ) {
      base.unshift({
        id: currentIdNum,
        name: supplierName || grn?.supplierName || `Supplier #${currentIdNum}`,
      });
    }
    return base;
  }, [suppliers, fetchedSuppliers, supplierId, supplierName, grn]);

  // Reset form state when modal opens for a GRN
  useEffect(() => {
    if (!grn) return;
    userTouchedSupplierRef.current = false;
    userTouchedGstinRef.current = false;
    userTouchedRemarksRef.current = false;

    const initialName = grn.supplierName && grn.supplierName !== '—' ? grn.supplierName : '';
    setSupplierId(grn.supplierId ? String(grn.supplierId) : '');
    setSupplierName(initialName);
    setSupplierSearch(initialName);
    setSupplierGstin((grn.supplierGstin || '').trim().toUpperCase());
    setSupplierAddressOptions([]);
    setShowSupplierDropdown(false);
    setHighlightedSupplierIdx(0);

    setWarehouseId(grn.warehouseId ? String(grn.warehouseId) : '');
    setInvoiceNumber(grn.invoiceNumber === 'N/A' ? '' : grn.invoiceNumber || '');
    setInvoiceDate(grn.invoiceDate ? grn.invoiceDate.split('T')[0] : '');
    setInvoiceDiscountType(grn.invoiceDiscountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE');
    setInvoiceDiscountAmount(
      grn.invoiceDiscountAmount !== null && grn.invoiceDiscountAmount !== undefined
        ? String(round2(Number(grn.invoiceDiscountAmount)))
        : '0'
    );
    setInvoiceTotalAmount('');
    setRemarks(grn.remarks || '');
    setErrorMsg('');
  }, [grn]);

  // Hydrate missing supplierId / supplierGstin / remarks from GET /stock/grn/{id}
  useEffect(() => {
    if (!grn?.grnId) return;
    let cancelled = false;

    const fetchGrnHeaderDetail = async () => {
      try {
        const res = await axiosInstance.get(`/stock/grn/${grn.grnId}`);
        const dto: GrnDetailDto | null = res?.data?.data || res?.data || null;
        if (!dto || cancelled) return;

        if (!userTouchedSupplierRef.current) {
          if (dto.supplierId) {
            setSupplierId(String(dto.supplierId));
          }
          if (dto.supplierName) {
            setSupplierName(dto.supplierName);
            setSupplierSearch(dto.supplierName);
          }
        }
        if (!userTouchedGstinRef.current && dto.supplierGstin) {
          setSupplierGstin(dto.supplierGstin.trim().toUpperCase());
        }
        if (!userTouchedRemarksRef.current && dto.remarks) {
          setRemarks(dto.remarks);
        }
      } catch {
        // Silent fallback; form remains usable from grouped row + supplier list
      }
    };

    fetchGrnHeaderDetail();
    return () => {
      cancelled = true;
    };
  }, [grn]);

  // Fallback match supplierId by supplierName from supplierOptions if GRN row lacked supplierId
  useEffect(() => {
    if (!grn || supplierId || userTouchedSupplierRef.current) return;
    const targetName = (supplierName || grn.supplierName || '').trim().toLowerCase();
    if (!targetName || targetName === '—') return;

    const match = supplierOptions.find((s) => {
      const label = getSupplierLabelValue(s).toLowerCase();
      const legal = (s.legalName || '').trim().toLowerCase();
      return label === targetName || legal === targetName;
    });

    if (match) {
      const matchedId = getSupplierIdValue(match);
      if (matchedId !== null) {
        setSupplierId(String(matchedId));
        setSupplierName(getSupplierLabelValue(match));
        if (!userTouchedGstinRef.current && !supplierGstin && match.gstin) {
          setSupplierGstin(match.gstin.trim().toUpperCase());
        }
      }
    }
  }, [grn, supplierId, supplierName, supplierGstin, supplierOptions]);

  // Fallback fetch active suppliers if caller didn't supply them
  useEffect(() => {
    if (!grn || (suppliers && suppliers.length > 0)) return;
    let cancelled = false;
    const loadSuppliers = async () => {
      setLoadingSuppliers(true);
      try {
        const res = await axiosInstance.get('/vendor/suppliers', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
        });
        const parsed = parseNdjsonList(res.data) as SupplierOption[];
        const sorted = [...parsed]
          .filter((s) => getSupplierIdValue(s) !== null)
          .sort((a, b) =>
            getSupplierLabelValue(a).localeCompare(getSupplierLabelValue(b), undefined, {
              sensitivity: 'base',
              numeric: true,
            })
          );
        if (!cancelled) setFetchedSuppliers(sorted);
      } catch (err) {
        console.error('Failed to fetch suppliers in EditGrnHeaderModal:', err);
      } finally {
        if (!cancelled) setLoadingSuppliers(false);
      }
    };
    loadSuppliers();
    return () => {
      cancelled = true;
    };
  }, [grn, suppliers]);

  // Fetch addresses for selected supplierId to assist GSTIN auto-fill & quick selection
  useEffect(() => {
    if (!grn || !supplierId) {
      setSupplierAddressOptions([]);
      return;
    }
    let cancelled = false;

    const loadAddresses = async () => {
      setLoadingAddresses(true);
      try {
        const res = await axiosInstance.get(`/vendor/supplier-addresses/${supplierId}`, {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
        });
        const addrs = parseNdjsonList(res.data) as SupplierAddressLite[];
        if (cancelled) return;
        setSupplierAddressOptions(addrs);

        const defaultAddr =
          addrs.find((a) => (a.isDefault || a.isPrimary) && a.gstin) ||
          addrs.find((a) => Boolean(a.gstin));

        if (!userTouchedGstinRef.current && defaultAddr?.gstin) {
          setSupplierGstin((prev) => prev || defaultAddr.gstin!.trim().toUpperCase());
        }
      } catch {
        if (!cancelled) setSupplierAddressOptions([]);
      } finally {
        if (!cancelled) setLoadingAddresses(false);
      }
    };

    loadAddresses();
    return () => {
      cancelled = true;
    };
  }, [grn, supplierId]);

  // Fallback fetch active warehouses if caller didn't supply them
  useEffect(() => {
    if (!grn || (warehouses && warehouses.length > 0)) return;
    let cancelled = false;
    const loadWarehouses = async () => {
      setLoadingWarehouses(true);
      try {
        const res = await axiosInstance.get('/stock/warehouse/active', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
        });
        const list = parseNdjsonList(res.data) as WarehouseOption[];
        if (!cancelled) setFetchedWarehouses(list);
      } catch (err) {
        console.error('Failed to fetch active warehouses in EditGrnHeaderModal:', err);
      } finally {
        if (!cancelled) setLoadingWarehouses(false);
      }
    };
    loadWarehouses();
    return () => {
      cancelled = true;
    };
  }, [grn, warehouses]);

  // Close supplier dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        supplierDropdownRef.current &&
        !supplierDropdownRef.current.contains(e.target as Node)
      ) {
        setShowSupplierDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const warehouseOptions = useMemo(() => {
    const base = warehouses && warehouses.length > 0 ? [...warehouses] : [...fetchedWarehouses];
    if (grn?.warehouseId && !base.some((w) => Number(w.id) === Number(grn.warehouseId))) {
      base.unshift({
        id: Number(grn.warehouseId),
        name: grn.warehouseName || `Warehouse #${grn.warehouseId}`,
      });
    }
    return base;
  }, [warehouses, fetchedWarehouses, grn]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    // If search matches currently selected supplier exactly, show all options so user can pick another easily
    if (
      !q ||
      (supplierId && supplierName && q === supplierName.trim().toLowerCase())
    ) {
      return supplierOptions;
    }
    return supplierOptions.filter((s) => {
      const label = getSupplierLabelValue(s).toLowerCase();
      const legal = (s.legalName || '').toLowerCase();
      const code = (s.supplierCode || '').toLowerCase();
      const idStr = String(getSupplierIdValue(s) ?? '');
      return label.includes(q) || legal.includes(q) || code.includes(q) || idStr.includes(q);
    });
  }, [supplierOptions, supplierSearch, supplierId, supplierName]);

  const uniqueAddressGstins = useMemo(() => {
    const map = new Map<string, SupplierAddressLite>();
    for (const addr of supplierAddressOptions) {
      const g = (addr.gstin || '').trim().toUpperCase();
      if (g && !map.has(g)) {
        map.set(g, addr);
      }
    }
    return Array.from(map.entries()).map(([gstin, addr]) => ({
      gstin,
      label: addr.label || addr.city || addr.state || 'Registered',
    }));
  }, [supplierAddressOptions]);

  if (!grn) return null;

  const selectedWarehouseName =
    warehouseOptions.find((w) => String(w.id) === warehouseId)?.name || grn.warehouseName;

  const handleSelectSupplier = async (sup: SupplierOption) => {
    const nextId = getSupplierIdValue(sup);
    const nextName = getSupplierLabelValue(sup);
    if (nextId === null) return;

    userTouchedSupplierRef.current = true;
    // Allow new supplier's default GSTIN to auto-fill when switching supplier
    userTouchedGstinRef.current = false;

    setSupplierId(String(nextId));
    setSupplierName(nextName);
    setSupplierSearch(nextName);
    setSupplierGstin((sup.gstin || '').trim().toUpperCase());
    setShowSupplierDropdown(false);
    setHighlightedSupplierIdx(0);
  };

  const handleSupplierKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSupplierDropdown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setShowSupplierDropdown(true);
      return;
    }
    if (!showSupplierDropdown) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedSupplierIdx((prev) =>
        filteredSuppliers.length > 0 ? Math.min(prev + 1, filteredSuppliers.length - 1) : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedSupplierIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filteredSuppliers.length > 0) {
      e.preventDefault();
      const target = filteredSuppliers[highlightedSupplierIdx] || filteredSuppliers[0];
      if (target) handleSelectSupplier(target);
    } else if (e.key === 'Escape') {
      setShowSupplierDropdown(false);
    }
  };

  const validate = (): string | null => {
    if (!supplierId || !supplierName.trim()) return 'Supplier is required. Please select a Supplier.';
    if (!warehouseId) return 'Warehouse is required.';
    if (!invoiceNumber.trim()) return 'Supplier Invoice Number is required.';
    if (!invoiceDate) return 'Supplier Invoice Date is required.';
    const selected = new Date(invoiceDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    selected.setHours(0, 0, 0, 0);
    if (Number.isNaN(selected.getTime())) return 'Valid Supplier Invoice Date is required.';
    if (selected > today) return 'Future invoice date is not allowed.';

    const discNum = Number(invoiceDiscountAmount || 0);
    if (Number.isNaN(discNum) || discNum < 0) {
      return 'Invoice Discount Amount must be >= 0.';
    }
    if (invoiceDiscountType === 'PERCENTAGE' && discNum > 100) {
      return 'Invoice Discount Percentage cannot exceed 100%.';
    }
    if (invoiceDiscountType === 'FIXED' && grn.totalValue > 0 && discNum > grn.totalValue) {
      return 'Invoice Discount Amount cannot exceed the total items value.';
    }

    if (invoiceTotalAmount.trim() !== '') {
      const totNum = Number(invoiceTotalAmount);
      if (Number.isNaN(totNum) || totNum < 0) {
        return 'Invoice Total Amount must be >= 0.';
      }
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validate();
    if (validationErr) {
      setErrorMsg(validationErr);
      toast.error(validationErr);
      return;
    }

    setSaving(true);
    setErrorMsg('');
    const toastId = toast.loading(`Updating GRN ${grn.grnNumber}...`);

    const cleanGstin = supplierGstin.trim().toUpperCase();
    const payload: GrnEditRequestDto = {
      supplierId: supplierId ? Number(supplierId) : undefined,
      supplierName: supplierName.trim() || undefined,
      supplierGstin: cleanGstin || undefined,
      warehouseId: warehouseId ? Number(warehouseId) : undefined,
      supplierInvoiceNumber: invoiceNumber.trim(),
      supplierInvoiceDate: invoiceDate,
      invoiceDiscountAmount: round2(Number(invoiceDiscountAmount || 0)),
      invoiceDiscountType,
      remarks: remarks.trim() || undefined,
    };

    if (invoiceTotalAmount.trim() !== '') {
      payload.invoiceTotalAmount = round2(Number(invoiceTotalAmount));
    }

    try {
      const res = await axiosInstance.put(`/stock/grn/${grn.grnId}`, payload);

      const resData = res?.data?.data;
      if (resData?.duplicateFound && resData?.duplicateGrn) {
        toast.dismiss(toastId);
        onDuplicateConflict({
          sourceGrn: grn,
          targetGrn: resData.duplicateGrn,
          suggestedInvoiceNumber: payload.supplierInvoiceNumber,
          suggestedInvoiceDate: payload.supplierInvoiceDate,
          suggestedTotalAmount: payload.invoiceTotalAmount ?? null,
          suggestedRemarks: payload.remarks,
          isFromConflict: true,
        });
        return;
      }

      toast.success(res?.data?.message || 'GRN updated successfully!', { id: toastId });
      onSuccess();
    } catch (err: any) {
      const status = err?.response?.status;
      const resData = err?.response?.data?.data;

      if (status === 409 && resData?.duplicateFound && resData?.duplicateGrn) {
        toast.dismiss(toastId);
        onDuplicateConflict({
          sourceGrn: grn,
          targetGrn: resData.duplicateGrn,
          suggestedInvoiceNumber: payload.supplierInvoiceNumber,
          suggestedInvoiceDate: payload.supplierInvoiceDate,
          suggestedTotalAmount: payload.invoiceTotalAmount ?? null,
          suggestedRemarks: payload.remarks,
          isFromConflict: true,
        });
        return;
      }

      const msg = err?.response?.data?.message || err?.message || 'Failed to update GRN header.';
      setErrorMsg(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Edit3 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit GRN Header / Invoice Details
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {grn.grnNumber} (GRN #{grn.grnId}) &bull; {supplierName || grn.supplierName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>
              Warehouse:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {selectedWarehouseName}
              </strong>
            </span>
            <span>
              Items: <strong className="text-slate-800 dark:text-slate-200">{grn.itemCount}</strong>
            </span>
            <span>
              Current Total:{' '}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatCurrencyInr(grn.grandTotal || grn.totalValue)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Searchable Supplier Field */}
            <div className="space-y-1 sm:col-span-2" ref={supplierDropdownRef}>
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Building2 size={12} className="text-blue-600" />
                  <span>Supplier *</span>
                </span>
                {supplierId && (
                  <span className="font-mono text-[10px] text-slate-400 font-normal">
                    ID: #{supplierId}
                  </span>
                )}
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={supplierSearch}
                  onFocus={() => {
                    setShowSupplierDropdown(true);
                    setHighlightedSupplierIdx(0);
                  }}
                  onKeyDown={handleSupplierKeyDown}
                  onChange={(e) => {
                    const val = e.target.value;
                    userTouchedSupplierRef.current = true;
                    setSupplierSearch(val);
                    setShowSupplierDropdown(true);
                    setHighlightedSupplierIdx(0);
                    if (!val.trim() || val.trim() !== supplierName.trim()) {
                      setSupplierId('');
                      setSupplierName('');
                    }
                  }}
                  placeholder={
                    loadingSuppliers
                      ? 'Loading suppliers...'
                      : 'Search supplier by name, code, or ID...'
                  }
                  className="w-full h-9 pl-8 pr-8 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold"
                />
                {supplierSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      userTouchedSupplierRef.current = true;
                      userTouchedGstinRef.current = false;
                      setSupplierId('');
                      setSupplierName('');
                      setSupplierSearch('');
                      setSupplierGstin('');
                      setSupplierAddressOptions([]);
                      setShowSupplierDropdown(true);
                    }}
                    title="Clear Supplier"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X size={14} />
                  </button>
                )}

                {showSupplierDropdown && (
                  <div className="absolute z-30 w-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-52 overflow-y-auto">
                    {loadingSuppliers ? (
                      <div className="px-3 py-3 text-center text-slate-400 flex items-center justify-center gap-2">
                        <Loader2 size={14} className="animate-spin" />
                        <span>Loading suppliers...</span>
                      </div>
                    ) : filteredSuppliers.length === 0 ? (
                      <div className="px-3 py-3 text-center text-slate-400">
                        No matching suppliers found
                      </div>
                    ) : (
                      filteredSuppliers.slice(0, 100).map((sup, idx) => {
                        const supId = getSupplierIdValue(sup);
                        const supLabel = getSupplierLabelValue(sup);
                        const isSelected = supId !== null && String(supId) === supplierId;
                        const isHighlighted = idx === highlightedSupplierIdx;
                        return (
                          <button
                            key={`edit-grn-sup-${supId ?? idx}`}
                            type="button"
                            onMouseEnter={() => setHighlightedSupplierIdx(idx)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSupplier(sup);
                            }}
                            className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 transition-colors ${
                              isHighlighted || isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{supLabel}</div>
                              <div className="text-[10px] text-slate-400 font-mono truncate">
                                #{supId}
                                {sup.supplierCode ? ` • ${sup.supplierCode}` : ''}
                                {sup.legalName && sup.legalName !== supLabel ? ` • ${sup.legalName}` : ''}
                              </div>
                            </div>
                            {isSelected && <Check size={14} className="text-blue-600 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Supplier GSTIN */}
            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Supplier GSTIN</span>
                {loadingAddresses && (
                  <span className="text-[10px] font-normal text-slate-400 inline-flex items-center gap-1">
                    <Loader2 size={10} className="animate-spin" />
                    Fetching...
                  </span>
                )}
              </label>
              <input
                type="text"
                value={supplierGstin}
                onChange={(e) => {
                  userTouchedGstinRef.current = true;
                  setSupplierGstin(e.target.value.toUpperCase());
                }}
                maxLength={15}
                placeholder="e.g. 33AABCU9603R1ZM"
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-mono font-bold uppercase"
              />
              {uniqueAddressGstins.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {uniqueAddressGstins.map((item) => (
                    <button
                      key={item.gstin}
                      type="button"
                      onClick={() => {
                        userTouchedGstinRef.current = true;
                        setSupplierGstin(item.gstin);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors ${
                        supplierGstin.trim().toUpperCase() === item.gstin
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-bold'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                      title={`Use GSTIN (${item.label})`}
                    >
                      {item.gstin}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Warehouse */}
            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Warehouse size={12} className="text-amber-600" />
                <span>Warehouse *</span>
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                disabled={loadingWarehouses}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer disabled:opacity-60"
              >
                <option value="">
                  {loadingWarehouses ? 'Loading warehouses...' : 'Select Warehouse'}
                </option>
                {warehouseOptions.map((wh) => (
                  <option key={wh.id} value={String(wh.id)}>
                    {wh.name}
                    {wh.city ? ` (${wh.city})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Supplier Invoice Number *
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-2026-0891"
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-mono font-bold"
              />
              <p className="text-[10px] text-slate-400">
                If this matches another active GRN for this supplier, you&apos;ll be prompted to
                merge.
              </p>
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Supplier Invoice Date *
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-medium"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Invoice Discount Type
              </label>
              <select
                value={invoiceDiscountType}
                onChange={(e) => setInvoiceDiscountType(e.target.value as 'FIXED' | 'PERCENTAGE')}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
              >
                <option value="FIXED">FIXED (₹)</option>
                <option value="PERCENTAGE">PERCENTAGE (%)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Invoice Discount Amount
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={invoiceDiscountAmount}
                onChange={(e) => setInvoiceDiscountAmount(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-mono font-bold"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Invoice Total Amount Override (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={invoiceTotalAmount}
                onChange={(e) => setInvoiceTotalAmount(e.target.value)}
                placeholder="Leave blank to let backend recalculate from line items minus discount"
                className="w-full h-9 px-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-mono font-semibold"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="font-bold uppercase tracking-wider text-[10px] text-slate-700 dark:text-slate-300">
                Remarks
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => {
                  userTouchedRemarksRef.current = true;
                  setRemarks(e.target.value);
                }}
                placeholder="e.g. Updated from dummy invoice..."
                className="w-full px-3 py-2 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 font-medium resize-none"
              />
            </div>
          </div>

          {(() => {
            const preview = computeInvoiceTotals({
              itemsTotalValue: grn.totalValue,
              invoiceDiscountAmount: Number(invoiceDiscountAmount || 0),
              invoiceDiscountType,
            });
            const overrideNum = invoiceTotalAmount.trim() !== '' ? Number(invoiceTotalAmount) : null;
            return (
              <div className="bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/60 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                <div>
                  <span className="text-slate-500 font-bold uppercase text-[9px] block">Items Total</span>
                  <span className="font-mono font-bold">{formatCurrencyInr(preview.subtotal)}</span>
                </div>
                <div>
                  <span className="text-rose-600 dark:text-rose-400 font-bold uppercase text-[9px] block">Invoice Disc</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                    -{formatCurrencyInr(preview.discountValue)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-bold uppercase text-[9px] block">Round Off</span>
                  <span className="font-mono font-semibold">
                    {preview.roundOff >= 0 ? `+₹${preview.roundOff.toFixed(2)}` : `-₹${Math.abs(preview.roundOff).toFixed(2)}`}
                  </span>
                </div>
                <div>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold uppercase text-[9px] block">
                    {overrideNum !== null && !Number.isNaN(overrideNum) ? 'Override Total' : 'Grand Total'}
                  </span>
                  <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                    {formatCurrencyInr(
                      overrideNum !== null && !Number.isNaN(overrideNum)
                        ? round2(overrideNum)
                        : preview.roundedTotal
                    )}
                  </span>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-all shadow-2xs disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{saving ? 'Updating...' : 'Save GRN Header'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
