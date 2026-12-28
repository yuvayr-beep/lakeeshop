'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, ShieldCheck, Building2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import Modal from '@/components/ui/Modal';

export interface SupplierAddressOption {
  id: number;
  supplierId?: number;
  addressTypeId?: number;
  label?: string;
  addressLine1?: string;
  addressLine2?: string;
  addressLine3?: string;
  addressLine4?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  isPrimary?: boolean;
  isDefault?: boolean;
  status?: number;
  gstin?: string | null;
  stateCode?: string | null;
  gstType?: string | null;
}

interface AddressTypeOption {
  id: number;
  typeName?: string;
  name?: string;
  typeCode?: string;
  code?: string;
}

interface SupplierAddressGstModalProps {
  open: boolean;
  supplierId: number | '';
  supplierName?: string;
  initialMode?: 'NEW' | number | null;
  onClose: () => void;
  onSaved: (result: { gstin: string; gstType: string; addressId?: number | null }) => void;
}

const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') return [raw];
  if (typeof raw !== 'string') {
    try {
      return [JSON.parse(JSON.stringify(raw))];
    } catch {
      return [];
    }
  }
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }
};

export default function SupplierAddressGstModal({
  open,
  supplierId,
  supplierName,
  initialMode,
  onClose,
  onSaved,
}: SupplierAddressGstModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [addressTypes, setAddressTypes] = useState<AddressTypeOption[]>([]);
  const [existingAddresses, setExistingAddresses] = useState<SupplierAddressOption[]>([]);
  const [selectedMode, setSelectedMode] = useState<string>('NEW'); // 'NEW' or String(address.id)

  // Form states matching /admin/suppliers/address (Registered Addresses)
  const [addrTypeId, setAddrTypeId] = useState<number>(1);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLine2, setAddrLine2] = useState('');
  const [addrLine3, setAddrLine3] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPincode, setAddrPincode] = useState('');
  const [addrCountry, setAddrCountry] = useState('India');
  const [addrIsDefault, setAddrIsDefault] = useState(true);
  const [addrStatus, setAddrStatus] = useState<number>(1);
  const [addrGstin, setAddrGstin] = useState('');
  const [addrStateCode, setAddrStateCode] = useState('');
  const [addrGstType, setAddrGstType] = useState('IGST');
  const [gstTypeManuallyEdited, setGstTypeManuallyEdited] = useState(false);

  const deriveGstTypeFromCodes = (gstin: string, stateCode: string): 'CGST_SGST' | 'IGST' => {
    const cleanGstin = gstin.trim().toUpperCase();
    const cleanState = stateCode.trim();
    if (cleanState === '33' || cleanGstin.startsWith('33')) {
      return 'CGST_SGST';
    }
    return 'IGST';
  };

  const applyAddressToForm = useCallback(
    (addr: SupplierAddressOption | null, defaultTypeId: number) => {
      setGstTypeManuallyEdited(false);
      if (!addr) {
        setAddrTypeId(defaultTypeId);
        setAddrLabel('');
        setAddrLine1('');
        setAddrLine2('');
        setAddrLine3('');
        setAddrCity('');
        setAddrState('');
        setAddrPincode('');
        setAddrCountry('India');
        setAddrIsDefault(true);
        setAddrStatus(1);
        setAddrGstin('');
        setAddrStateCode('');
        setAddrGstType('IGST');
        return;
      }

      setAddrTypeId(addr.addressTypeId || defaultTypeId);
      setAddrLabel(addr.label || '');
      setAddrLine1(addr.addressLine1 || '');
      setAddrLine2(addr.addressLine2 || '');
      setAddrLine3(addr.addressLine3 || '');
      setAddrCity(addr.city || '');
      setAddrState(addr.state || '');
      setAddrPincode(addr.pincode || '');
      setAddrCountry(addr.country || 'India');
      setAddrIsDefault(Boolean(addr.isDefault));
      setAddrStatus(addr.status !== undefined && addr.status !== null ? addr.status : 1);
      setAddrGstin(addr.gstin || '');
      setAddrStateCode(addr.stateCode || '');
      setAddrGstType(
        addr.gstType || deriveGstTypeFromCodes(addr.gstin || '', addr.stateCode || '')
      );
    },
    []
  );

  useEffect(() => {
    if (!open || !supplierId) return;

    let active = true;
    async function loadData() {
      setLoading(true);
      try {
        const [typesRes, addrRes] = await Promise.all([
          axiosInstance.get<string>('/vendor/address-types', {
            headers: { Accept: 'application/x-ndjson' },
            responseType: 'text',
            transformResponse: [(data) => data],
          }),
          axiosInstance.get<string>(`/vendor/supplier-addresses/${supplierId}`, {
            headers: { Accept: 'application/x-ndjson' },
            responseType: 'text',
            transformResponse: [(data) => data],
          }),
        ]);

        if (!active) return;

        const parsedTypes = parseNdjson(typesRes.data) as AddressTypeOption[];
        const parsedAddrs = parseNdjson(addrRes.data) as SupplierAddressOption[];
        const defaultTypeId = parsedTypes[0]?.id || 1;

        setAddressTypes(parsedTypes);
        setExistingAddresses(parsedAddrs);

        if (initialMode === 'NEW') {
          setSelectedMode('NEW');
          applyAddressToForm(null, defaultTypeId);
        } else if (
          typeof initialMode === 'number' &&
          parsedAddrs.some((a) => a.id === initialMode)
        ) {
          const matched = parsedAddrs.find((a) => a.id === initialMode) || null;
          setSelectedMode(String(initialMode));
          applyAddressToForm(matched, defaultTypeId);
        } else if (parsedAddrs.length > 0) {
          // Prefer default address missing GSTIN, then any missing GSTIN, then default/first
          const preferred =
            parsedAddrs.find((a) => a.isDefault && !a.gstin) ||
            parsedAddrs.find((a) => !a.gstin) ||
            parsedAddrs.find((a) => a.isDefault) ||
            parsedAddrs[0];
          setSelectedMode(String(preferred.id));
          applyAddressToForm(preferred, defaultTypeId);
        } else {
          setSelectedMode('NEW');
          applyAddressToForm(null, defaultTypeId);
        }
      } catch (err) {
        console.error('Failed to load supplier addresses or types:', err);
        toast.error('Failed to load supplier registered addresses.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [open, supplierId, initialMode, applyAddressToForm]);

  const handleModeChange = (value: string) => {
    setSelectedMode(value);
    const defaultTypeId = addressTypes[0]?.id || 1;
    if (value === 'NEW') {
      applyAddressToForm(null, defaultTypeId);
    } else {
      const found = existingAddresses.find((a) => String(a.id) === value) || null;
      applyAddressToForm(found, defaultTypeId);
    }
  };

  const handleGstinChange = (rawValue: string) => {
    const upper = rawValue.toUpperCase();
    const prevPrefix = /^\d{2}/.test(addrGstin) ? addrGstin.slice(0, 2) : '';
    const nextPrefix = /^\d{2}/.test(upper) ? upper.slice(0, 2) : '';

    let nextStateCode = addrStateCode;
    if (nextPrefix && (!addrStateCode.trim() || addrStateCode.trim() === prevPrefix)) {
      nextStateCode = nextPrefix;
      setAddrStateCode(nextPrefix);
    }

    setAddrGstin(upper);

    if (!gstTypeManuallyEdited) {
      if (upper.startsWith('33') || nextStateCode.trim() === '33') {
        setAddrGstType('CGST_SGST');
      } else if (nextPrefix || nextStateCode.trim().length === 2) {
        setAddrGstType('IGST');
      }
    }
  };

  const handleStateCodeChange = (rawValue: string) => {
    setAddrStateCode(rawValue);
    if (!gstTypeManuallyEdited) {
      if (rawValue.trim() === '33' || addrGstin.trim().toUpperCase().startsWith('33')) {
        setAddrGstType('CGST_SGST');
      } else if (rawValue.trim().length === 2) {
        setAddrGstType('IGST');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error('Supplier is not selected.');
      return;
    }

    const cleanGstin = addrGstin.trim().toUpperCase();
    if (!cleanGstin) {
      toast.error('GSTIN is mandatory.');
      return;
    }
    if (!addrLabel.trim()) {
      toast.error('Label is required.');
      return;
    }
    if (
      !addrLine1.trim() ||
      !addrCity.trim() ||
      !addrState.trim() ||
      !addrPincode.trim() ||
      !addrCountry.trim()
    ) {
      toast.error('Please fill all required address fields.');
      return;
    }

    setSaving(true);
    const isEditing = selectedMode !== 'NEW';
    const toastId = toast.loading(
      isEditing ? 'Updating address & GSTIN...' : 'Adding address & GSTIN...'
    );

    try {
      let savedAddressId: number | null = isEditing ? Number(selectedMode) : null;

      if (isEditing) {
        const payload = {
          addressTypeId: Number(addrTypeId),
          label: addrLabel.trim(),
          addressLine1: addrLine1.trim(),
          addressLine2: addrLine2.trim(),
          addressLine3: addrLine3.trim(),
          city: addrCity.trim(),
          state: addrState.trim(),
          pincode: addrPincode.trim(),
          country: addrCountry.trim(),
          isDefault: addrIsDefault,
          status: addrStatus,
          gstin: cleanGstin,
          stateCode: addrStateCode.trim() || null,
          gstType: addrGstType,
        };
        const res = await axiosInstance.put(`/vendor/supplier-addresses/${selectedMode}`, payload);
        savedAddressId = res.data?.data?.id ?? res.data?.id ?? savedAddressId;
        toast.success('Supplier address & GSTIN updated!', { id: toastId });
      } else {
        const payload = {
          supplierId: Number(supplierId),
          addressTypeId: Number(addrTypeId),
          label: addrLabel.trim(),
          addressLine1: addrLine1.trim(),
          addressLine2: addrLine2.trim(),
          addressLine3: addrLine3.trim(),
          city: addrCity.trim(),
          state: addrState.trim(),
          pincode: addrPincode.trim(),
          country: addrCountry.trim(),
          isDefault: addrIsDefault,
          gstin: cleanGstin,
          stateCode: addrStateCode.trim() || null,
          gstType: addrGstType,
        };
        const res = await axiosInstance.post('/vendor/supplier-addresses', payload);
        savedAddressId = res.data?.data?.id ?? res.data?.id ?? null;
        toast.success('Supplier address & GSTIN added!', { id: toastId });
      }

      onSaved({
        gstin: cleanGstin,
        gstType: addrGstType,
        addressId: savedAddressId,
      });
      onClose();
    } catch (err: any) {
      console.error('Failed to save supplier address & GSTIN:', err);
      toast.error(err?.response?.data?.message || 'Failed to save supplier address & GSTIN.', {
        id: toastId,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Supplier Registered Address & GSTIN"
      subtitle={
        supplierName
          ? `Supplier: ${supplierName}`
          : 'Add GSTIN to an existing address or create a new registered address'
      }
      size="2xl"
    >
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 size={24} className="animate-spin text-indigo-600" />
          <span className="text-xs font-medium">Loading registered addresses...</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Existing Registered Address Selector */}
          <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 space-y-1.5">
            <label className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
              <Building2 size={14} />
              <span>Select Existing Address (to add/update GSTIN) or Create New</span>
            </label>
            <select
              value={selectedMode}
              onChange={(e) => handleModeChange(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="NEW">+ Create New Registered Address with GSTIN</option>
              {existingAddresses.map((addr) => {
                const matchedType = addressTypes.find((t) => t.id === addr.addressTypeId);
                const typeLabel = matchedType?.typeName || matchedType?.name || '';
                const title = addr.label || typeLabel || `Address #${addr.id}`;
                const summary = [addr.addressLine1, addr.city, addr.state, addr.pincode]
                  .filter(Boolean)
                  .join(', ');
                const gstTag = addr.gstin ? `GSTIN: ${addr.gstin}` : 'No GSTIN';
                return (
                  <option key={addr.id} value={String(addr.id)}>
                    {title} — {summary} ({gstTag})
                  </option>
                );
              })}
            </select>
            <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
              {selectedMode === 'NEW'
                ? 'Creating a new registered address for this supplier.'
                : 'Updating the selected existing registered address with GSTIN.'}
            </p>
          </div>

          {/* Row 1: Address Type *, Label *, Is Default * */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Address Type <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={addrTypeId}
                onChange={(e) => setAddrTypeId(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                {addressTypes.length === 0 ? (
                  <option value={1}>Registered Address</option>
                ) : (
                  addressTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.typeName || t.name} ({t.typeCode || t.code})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Label <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="e.g. Branch Office, Head Office"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Is Default Address? <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-6 h-10 px-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="modalAddrIsDefault"
                    checked={addrIsDefault === true}
                    onChange={() => setAddrIsDefault(true)}
                    className="w-4 h-4 text-indigo-600 border-slate-300"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">Yes</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="modalAddrIsDefault"
                    checked={addrIsDefault === false}
                    onChange={() => setAddrIsDefault(false)}
                    className="w-4 h-4 text-indigo-600 border-slate-300"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">No</span>
                </label>
              </div>
            </div>
          </div>

          {/* Row 2: Address Lines */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Address Line 1 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrLine1}
                onChange={(e) => setAddrLine1(e.target.value)}
                placeholder="e.g. Door No / Plot No"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Address Line 2
              </label>
              <input
                type="text"
                value={addrLine2}
                onChange={(e) => setAddrLine2(e.target.value)}
                placeholder="e.g. Street / Locality"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Address Line 3
              </label>
              <input
                type="text"
                value={addrLine3}
                onChange={(e) => setAddrLine3(e.target.value)}
                placeholder="e.g. Landmark / Area"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Row 3: City *, State *, Pincode *, Country * */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                City <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="e.g. Chennai"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                State <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrState}
                onChange={(e) => setAddrState(e.target.value)}
                placeholder="e.g. Tamil Nadu"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Pincode <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrPincode}
                onChange={(e) => setAddrPincode(e.target.value)}
                placeholder="e.g. 600004"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Country <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrCountry}
                onChange={(e) => setAddrCountry(e.target.value)}
                placeholder="e.g. India"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Row 4: Mandatory GSTIN *, State Code, GST Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                GSTIN <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={addrGstin}
                onChange={(e) => handleGstinChange(e.target.value)}
                placeholder="e.g. 33ABCDE1234F1Z5"
                maxLength={15}
                className="w-full h-10 px-3 rounded-xl border-2 border-indigo-200 dark:border-indigo-900/60 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                State Code
              </label>
              <input
                type="text"
                value={addrStateCode}
                onChange={(e) => handleStateCodeChange(e.target.value)}
                placeholder="e.g. 33"
                maxLength={2}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                GST Type
              </label>
              <select
                value={addrGstType}
                onChange={(e) => {
                  setAddrGstType(e.target.value);
                  setGstTypeManuallyEdited(true);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="IGST">IGST (Inter-State)</option>
                <option value="CGST_SGST">LOCAL (CGST_SGST)</option>
              </select>
            </div>
          </div>

          {/* Address Status when updating an existing registered address */}
          {selectedMode !== 'NEW' && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Address Status <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="modalAddrStatus"
                    checked={addrStatus === 1}
                    onChange={() => setAddrStatus(1)}
                    className="w-4 h-4 text-indigo-600 border-slate-300"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="modalAddrStatus"
                    checked={addrStatus === 0}
                    onChange={() => setAddrStatus(0)}
                    className="w-4 h-4 text-indigo-600 border-slate-300"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">Inactive</span>
                </label>
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : selectedMode !== 'NEW' ? (
                <>
                  <ShieldCheck size={14} />
                  <span>Update Address &amp; GSTIN</span>
                </>
              ) : (
                <>
                  <Plus size={14} />
                  <span>Add Address &amp; GSTIN</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
