'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { X, Sparkles, Calendar, Clock, Zap } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { ensureProductCatalogLoaded } from '@/lib/productCatalogSearch';

interface BusinessUnit {
  id: number;
  unitCode?: string;
  unitName?: string;
  buCode?: string;
  buName?: string;
  legalName?: string;
}

const getBuCode = (bu?: BusinessUnit | null): string =>
  (bu?.unitCode || bu?.buCode || '').trim();

const getBuDisplayName = (bu?: BusinessUnit | null): string =>
  (bu?.unitName || bu?.buName || bu?.legalName || bu?.unitCode || bu?.buCode || '').trim() ||
  (bu?.id ? `BU #${bu.id}` : 'Default');

interface PriceChangeModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (wasScheduled?: boolean) => void;
  clientId: number;
  clientCode?: string;
  businessUnits?: BusinessUnit[];
  sharesList: any[];
  productCache: Record<number, string>;
  skuCache: Record<number, string>;
  editItem?: any | null;
}

const getTodayString = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getCurrentTimeString = () => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
};

const normalizeTimeForInput = (timeStr?: string | null): string => {
  if (!timeStr) return '';
  const trimmed = String(timeStr).trim();
  const match = trimmed.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : trimmed;
};

const normalizeTimeForPayload = (timeStr?: string | null): string => {
  const trimmed = String(timeStr || '').trim();
  if (!trimmed) return getCurrentTimeString();
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return trimmed;
};

export default function PriceChangeModal({
  open,
  onClose,
  onSuccess,
  clientId,
  clientCode = '',
  businessUnits = [],
  sharesList,
  productCache,
  skuCache,
  editItem = null,
}: PriceChangeModalProps) {
  const [clientShareId, setClientShareId] = useState<number | ''>('');
  const [businessUnitId, setBusinessUnitId] = useState<number>(0);
  const [businessUnitCode, setBusinessUnitCode] = useState<string>('');
  const [productSku, setProductSku] = useState('');
  const [skuCode, setSkuCode] = useState('');

  const [clientUnitPrice, setClientUnitPrice] = useState<number | ''>('');
  const [clientUnitCourierPrice, setClientUnitCourierPrice] = useState<number | ''>(0);
  const [lakeeUnitPrice, setLakeeUnitPrice] = useState<number | ''>('');
  const [lakeeUnitCourierPrice, setLakeeUnitCourierPrice] = useState<number | ''>(0);
  const [commissionPercent, setCommissionPercent] = useState<number | ''>(0);

  const [applyImmediately, setApplyImmediately] = useState<boolean>(true);
  const [effectiveDate, setEffectiveDate] = useState<string>(getTodayString());
  const [effectiveTime, setEffectiveTime] = useState<string>(normalizeTimeForInput(getCurrentTimeString()));
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [catalogMap, setCatalogMap] = useState<Record<number, { name: string; sku: string }>>({});
  const [fetchedBusinessUnits, setFetchedBusinessUnits] = useState<BusinessUnit[]>([]);

  const effectiveBusinessUnits = useMemo<BusinessUnit[]>(() => {
    const merged = fetchedBusinessUnits.length > 0 ? fetchedBusinessUnits : businessUnits;
    return Array.isArray(merged) ? merged : [];
  }, [fetchedBusinessUnits, businessUnits]);

  useEffect(() => {
    if (!open || !clientId) return;
    let active = true;
    const hasNamedBu =
      Array.isArray(businessUnits) &&
      businessUnits.some((b) => Boolean(b?.unitName || b?.buName));
    if (!hasNamedBu) {
      axiosInstance
        .get(`/client/${clientId}`)
        .then(({ data }) => {
          if (!active) return;
          const clientData = data?.data || data;
          if (Array.isArray(clientData?.businessUnits)) {
            setFetchedBusinessUnits(clientData.businessUnits);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [open, clientId, businessUnits]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    ensureProductCatalogLoaded()
      .then((catalog) => {
        if (!active || !Array.isArray(catalog)) return;
        const nextMap: Record<number, { name: string; sku: string }> = {};
        for (const p of catalog) {
          const id = Number(p?.id ?? p?.productId ?? p?.productid ?? 0);
          if (!Number.isFinite(id) || id <= 0) continue;
          const name = String(p?.baseProductName || p?.productName || p?.name || '').trim();
          const sku = String(p?.defaultSku || p?.skuCode || p?.productCode || p?.sku || '').trim();
          if (name || sku) {
            nextMap[id] = { name, sku };
          }
        }
        setCatalogMap(nextMap);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const selectedShare = useMemo(
    () => sharesList.find((s) => Number(s.clientShareId) === Number(clientShareId)),
    [sharesList, clientShareId]
  );

  const computeCommission = (cup: number, cucp: number, lup: number, lcp: number): number => {
    const clientTotal = Number((cup + cucp).toFixed(2));
    const lakeeTotal = Number((lup + lcp).toFixed(2));
    if (clientTotal <= 0) return 0;
    return Number((((clientTotal - lakeeTotal) / clientTotal) * 100).toFixed(2));
  };

  useEffect(() => {
    if (!open) return;

    if (editItem) {
      const matchedShare = sharesList.find(
        (s) =>
          Number(s.clientShareId) === Number(editItem.clientShareId) ||
          (editItem.productSku &&
            (s.productSku === editItem.productSku ||
              s.skuCode === editItem.productSku ||
              s.clientSkuCode === editItem.productSku))
      );

      setClientShareId(editItem.clientShareId ?? matchedShare?.clientShareId ?? '');

      const resolvedBuId = Number(
        editItem.businessUnitId ??
          matchedShare?.businessUnitId ??
          effectiveBusinessUnits?.[0]?.id ??
          0
      );
      const matchedBu = effectiveBusinessUnits.find((b) => Number(b.id) === resolvedBuId);
      setBusinessUnitId(resolvedBuId);
      setBusinessUnitCode(
        editItem.businessUnitCode ||
          matchedShare?.businessUnitCode ||
          getBuCode(matchedBu) ||
          getBuCode(effectiveBusinessUnits?.[0]) ||
          ''
      );

      const resolvedSku =
        editItem.skuCode ||
        matchedShare?.skuCode ||
        (matchedShare?.skuId ? skuCache[matchedShare.skuId] : '') ||
        editItem.productSku ||
        matchedShare?.productSku ||
        matchedShare?.clientSkuCode ||
        '';
      setProductSku(editItem.productSku || resolvedSku);
      setSkuCode(resolvedSku);

      const cup = Number(
        editItem.clientUnitPrice ??
          matchedShare?.clientUnitPrice ??
          editItem.newSellingPrice ??
          matchedShare?.sellingPrice ??
          0
      );
      const cucp = Number(
        editItem.clientUnitCourierPrice ??
          matchedShare?.clientUnitCourierPrice ??
          matchedShare?.courierPrice ??
          matchedShare?.shippingPrice ??
          0
      );
      const lup = Number(
        editItem.lakeeUnitPrice ?? matchedShare?.lakeeUnitPrice ?? matchedShare?.lakeePrice ?? 0
      );
      const lcp = Number(
        editItem.lakeeUnitCourierPrice ??
          matchedShare?.lakeeUnitCourierPrice ??
          matchedShare?.lakeeCourierPrice ??
          0
      );
      const comm =
        editItem.commissionPercent !== undefined && editItem.commissionPercent !== null
          ? Number(editItem.commissionPercent)
          : matchedShare?.commissionPercent !== undefined && matchedShare?.commissionPercent !== null
            ? Number(matchedShare.commissionPercent)
            : computeCommission(cup, cucp, lup, lcp);

      setClientUnitPrice(cup);
      setClientUnitCourierPrice(cucp);
      setLakeeUnitPrice(lup);
      setLakeeUnitCourierPrice(lcp);
      setCommissionPercent(comm);

      const hasScheduledMeta = Boolean(editItem.effectiveDate && editItem.oldSellingPrice === undefined);
      setApplyImmediately(
        typeof editItem.applyImmediately === 'boolean' ? editItem.applyImmediately : !hasScheduledMeta
      );
      setEffectiveDate(
        editItem.effectiveDate ? String(editItem.effectiveDate).split('T')[0] : getTodayString()
      );
      setEffectiveTime(
        editItem.effectiveTime
          ? normalizeTimeForInput(editItem.effectiveTime)
          : normalizeTimeForInput(getCurrentTimeString())
      );
      setReason(editItem.reason || editItem.changeReason || '');
    } else {
      setClientShareId('');
      setBusinessUnitId(effectiveBusinessUnits?.[0]?.id ?? 0);
      setBusinessUnitCode(getBuCode(effectiveBusinessUnits?.[0]));
      setProductSku('');
      setSkuCode('');
      setClientUnitPrice('');
      setClientUnitCourierPrice(0);
      setLakeeUnitPrice('');
      setLakeeUnitCourierPrice(0);
      setCommissionPercent(0);
      setApplyImmediately(true);
      setEffectiveDate(getTodayString());
      setEffectiveTime(normalizeTimeForInput(getCurrentTimeString()));
      setReason('');
    }
  }, [editItem, open, sharesList, skuCache]);

  // Sync business unit code once client API businessUnits finish loading
  useEffect(() => {
    if (!open || effectiveBusinessUnits.length === 0) return;
    const matchedBu =
      effectiveBusinessUnits.find((b) => Number(b.id) === Number(businessUnitId)) ||
      effectiveBusinessUnits[0];
    if (matchedBu) {
      if (!businessUnitId) {
        setBusinessUnitId(Number(matchedBu.id));
      }
      const code = getBuCode(matchedBu);
      if (code && !businessUnitCode) {
        setBusinessUnitCode(code);
      }
    }
  }, [open, effectiveBusinessUnits, businessUnitId, businessUnitCode]);

  // Resolve real skuCode from /prod/sku/{skuId} if selected share only had skuId
  useEffect(() => {
    if (!open || !selectedShare?.skuId) return;
    if (selectedShare.skuCode || selectedShare.productSku || skuCache[selectedShare.skuId]) return;

    let active = true;
    axiosInstance
      .get(`/prod/sku/${selectedShare.skuId}`, { timeout: 6000 })
      .then(({ data }) => {
        if (!active) return;
        const resolved = data?.data?.skuCode || data?.skuCode;
        if (resolved) {
          setSkuCode((prev) => prev || resolved);
          setProductSku((prev) => prev || resolved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, selectedShare, skuCache]);

  const [displayText, setDisplayText] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  const getShareProductName = (s: any) => {
    const pid = Number(s?.productId || 0);
    return (
      productCache[pid] ||
      catalogMap[pid]?.name ||
      s?.productName ||
      s?.baseProductName ||
      `Product ID ${s?.productId ?? 'N/A'}`
    );
  };

  const getShareSkuLabel = (s: any) => {
    const pid = Number(s?.productId || 0);
    return (
      s?.clientSkuCode ||
      s?.skuCode ||
      s?.productSku ||
      (s?.skuId ? skuCache[s.skuId] : '') ||
      catalogMap[pid]?.sku ||
      `SKU ID ${s?.skuId ?? 'N/A'}`
    );
  };

  const getShareLabel = (s: any) => `${getShareProductName(s)} (${getShareSkuLabel(s)})`;

  // Sync display text when clientShareId or open changes
  useEffect(() => {
    if (clientShareId) {
      const s = sharesList.find((x) => Number(x.clientShareId) === Number(clientShareId));
      setDisplayText(s ? getShareLabel(s) : '');
    } else {
      setDisplayText('');
    }
  }, [clientShareId, open, sharesList, productCache, skuCache, catalogMap]);

  // Click outside handler
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        if (clientShareId) {
          const s = sharesList.find((x) => Number(x.clientShareId) === Number(clientShareId));
          setDisplayText(s ? getShareLabel(s) : '');
        } else {
          setDisplayText('');
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [clientShareId, sharesList, productCache, skuCache, catalogMap]);

  const filteredShares = useMemo(() => {
    const selectedLabel = selectedShare ? getShareLabel(selectedShare) : '';
    if (!displayText || displayText === selectedLabel) {
      return sharesList;
    }

    const tokens = displayText
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return sharesList;

    return sharesList.filter((s) => {
      const pid = Number(s?.productId || 0);
      const haystack = [
        getShareProductName(s),
        getShareSkuLabel(s),
        s?.skuCode,
        s?.productSku,
        s?.clientSkuCode,
        catalogMap[pid]?.sku,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [sharesList, displayText, selectedShare, productCache, skuCache, catalogMap]);

  if (!open) return null;

  const handleSelectShare = (s: any) => {
    setClientShareId(s.clientShareId);
    const pid = Number(s?.productId || 0);
    const resolvedSku =
      s.skuCode ||
      s.productSku ||
      (s.skuId ? skuCache[s.skuId] : '') ||
      catalogMap[pid]?.sku ||
      s.clientSkuCode ||
      '';
    setProductSku(s.productSku || resolvedSku);
    setSkuCode(resolvedSku);

    const buId = Number(s.businessUnitId ?? effectiveBusinessUnits?.[0]?.id ?? 0);
    const matchedBu = effectiveBusinessUnits.find((b) => Number(b.id) === buId);
    setBusinessUnitId(buId);
    setBusinessUnitCode(
      s.businessUnitCode || getBuCode(matchedBu) || getBuCode(effectiveBusinessUnits?.[0]) || ''
    );

    const cup = Number(s.clientUnitPrice ?? s.sellingPrice ?? 0);
    const cucp = Number(s.clientUnitCourierPrice ?? s.courierPrice ?? s.shippingPrice ?? 0);
    const lup = Number(s.lakeeUnitPrice ?? s.lakeePrice ?? 0);
    const lcp = Number(s.lakeeUnitCourierPrice ?? s.lakeeCourierPrice ?? 0);
    const comm =
      s.commissionPercent !== undefined && s.commissionPercent !== null
        ? Number(s.commissionPercent)
        : computeCommission(cup, cucp, lup, lcp);

    setClientUnitPrice(cup);
    setClientUnitCourierPrice(cucp);
    setLakeeUnitPrice(lup);
    setLakeeUnitCourierPrice(lcp);
    setCommissionPercent(comm);
    setIsOpen(false);
  };

  // Reactive 5-field handlers
  const handleClientUnitPriceChange = (val: string) => {
    const parsed = val === '' ? '' : Number(val);
    setClientUnitPrice(parsed);
    const cup = parsed === '' ? 0 : parsed;
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const lup = lakeeUnitPrice === '' ? 0 : Number(lakeeUnitPrice);
    const lcp = lakeeUnitCourierPrice === '' ? 0 : Number(lakeeUnitCourierPrice);
    if (cup + cucp > 0) {
      setCommissionPercent(computeCommission(cup, cucp, lup, lcp));
    }
  };

  const handleClientCourierPriceChange = (val: string) => {
    const parsed = val === '' ? '' : Number(val);
    setClientUnitCourierPrice(parsed);
    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = parsed === '' ? 0 : parsed;
    const lup = lakeeUnitPrice === '' ? 0 : Number(lakeeUnitPrice);
    const lcp = lakeeUnitCourierPrice === '' ? 0 : Number(lakeeUnitCourierPrice);
    if (cup + cucp > 0) {
      setCommissionPercent(computeCommission(cup, cucp, lup, lcp));
    }
  };

  const handleLakeeUnitPriceChange = (val: string) => {
    const parsed = val === '' ? '' : Number(val);
    setLakeeUnitPrice(parsed);
    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const lup = parsed === '' ? 0 : parsed;
    const lcp = lakeeUnitCourierPrice === '' ? 0 : Number(lakeeUnitCourierPrice);
    if (cup + cucp > 0) {
      setCommissionPercent(computeCommission(cup, cucp, lup, lcp));
    }
  };

  const handleLakeeCourierPriceChange = (val: string) => {
    const parsed = val === '' ? '' : Number(val);
    setLakeeUnitCourierPrice(parsed);
    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const lup = lakeeUnitPrice === '' ? 0 : Number(lakeeUnitPrice);
    const lcp = parsed === '' ? 0 : parsed;
    if (cup + cucp > 0) {
      setCommissionPercent(computeCommission(cup, cucp, lup, lcp));
    }
  };

  const handleCommissionPercentChange = (val: string) => {
    const parsed = val === '' ? '' : Number(val);
    setCommissionPercent(parsed);
    if (parsed === '') return;
    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const clientTotal = Number((cup + cucp).toFixed(2));
    if (clientTotal > 0) {
      const lakeeTotal = Number((clientTotal * (1 - parsed / 100)).toFixed(2));
      const lcp = lakeeUnitCourierPrice === '' ? 0 : Number(lakeeUnitCourierPrice);
      const lup = Math.max(0, Number((lakeeTotal - lcp).toFixed(2)));
      setLakeeUnitPrice(lup);
    }
  };

  const clientTotal = Number(
    ((Number(clientUnitPrice) || 0) + (Number(clientUnitCourierPrice) || 0)).toFixed(2)
  );
  const lakeeTotal = Number(
    ((Number(lakeeUnitPrice) || 0) + (Number(lakeeUnitCourierPrice) || 0)).toFixed(2)
  );
  const netMargin = Number((clientTotal - lakeeTotal).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientShareId || !productSku || clientUnitPrice === '' || !reason.trim()) {
      toast.error('Please fill in all required fields.');
      return;
    }
    if (!applyImmediately && (!effectiveDate || !effectiveTime)) {
      toast.error('Please select Effective Date and Effective Time for scheduled price change.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading(
      applyImmediately
        ? editItem
          ? 'Updating price change...'
          : 'Applying price change...'
        : 'Scheduling price change...'
    );

    const activeBu =
      effectiveBusinessUnits.find((b) => Number(b.id) === Number(businessUnitId)) ||
      effectiveBusinessUnits[0];
    const resolvedBuCode =
      businessUnitCode || selectedShare?.businessUnitCode || getBuCode(activeBu) || '';

    const payload = [
      {
        clientShareId: Number(clientShareId),
        clientId: Number(clientId),
        clientCode: selectedShare?.clientCode || clientCode || '',
        businessUnitId: Number(businessUnitId || selectedShare?.businessUnitId || activeBu?.id || 0),
        businessUnitCode: resolvedBuCode,
        productSku: productSku,
        skuCode: skuCode || productSku,
        clientUnitPrice: Number(clientUnitPrice) || 0,
        clientUnitCourierPrice: Number(clientUnitCourierPrice) || 0,
        lakeeUnitPrice: Number(lakeeUnitPrice) || 0,
        lakeeUnitCourierPrice: Number(lakeeUnitCourierPrice) || 0,
        commissionPercent: Number(commissionPercent) || 0,
        effectiveDate: effectiveDate || getTodayString(),
        effectiveTime: normalizeTimeForPayload(effectiveTime),
        applyImmediately: Boolean(applyImmediately),
        reason: reason.trim(),
      },
    ];

    try {
      const response = await axiosInstance.post('/prod/client-product-share/price-change', payload);
      const ok = response.data?.success !== false;
      if (ok) {
        toast.success(
          response.data?.message ||
            (applyImmediately ? 'Price changed successfully' : 'Price change scheduled successfully'),
          { id: toastId }
        );
        onSuccess(!applyImmediately);
        onClose();
      } else {
        toast.error(response.data?.message || 'Price change failed', { id: toastId });
      }
    } catch (err: any) {
      console.error(err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to submit price change';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
            <Sparkles size={18} />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              {editItem ? 'Edit / Submit Price Change' : 'Create Price Change Log'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto scrollbar-thin">
          {/* Select Product Share (Create Mode Only) */}
          {!editItem ? (
            <div ref={dropdownRef} className="relative">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Product / SKU <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  required
                  type="text"
                  placeholder="Type to search product or SKU..."
                  value={displayText}
                  onFocus={() => setIsOpen(true)}
                  onChange={(e) => {
                    setDisplayText(e.target.value);
                    setIsOpen(true);
                  }}
                  className="w-full px-3.5 py-2 pr-10 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-medium"
                />
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              {isOpen && (
                <div className="absolute z-50 w-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl max-h-60 overflow-y-auto scrollbar-thin py-1 animate-in fade-in slide-in-from-top-2 duration-150">
                  {filteredShares.length === 0 ? (
                    <div className="px-4 py-2.5 text-xs text-slate-400 text-center font-medium">
                      No matching product shares found
                    </div>
                  ) : (
                    filteredShares.map((s) => {
                      const isSelected = Number(clientShareId) === Number(s.clientShareId);
                      const pName = getShareProductName(s);
                      const sLabel = getShareSkuLabel(s);
                      return (
                        <button
                          key={`share-option-${s.clientShareId}`}
                          type="button"
                          onClick={() => handleSelectShare(s)}
                          className={`w-full text-left px-4 py-2 text-xs transition-colors flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0 ${
                            isSelected
                              ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {pName}
                            </div>
                            <div className="text-[10px] font-mono text-blue-600 dark:text-blue-400 truncate mt-0.5">
                              SKU: {sLabel}
                              {s.skuCode && s.clientSkuCode && s.skuCode !== s.clientSkuCode
                                ? ` • Base: ${s.skuCode}`
                                : ''}
                            </div>
                          </div>
                          {isSelected && (
                            <svg className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Product &amp; SKU
              </label>
              <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-medium">
                {editItem.productName ||
                  (selectedShare ? getShareProductName(selectedShare) : '') ||
                  'Unknown Product'}{' '}
                ({skuCode || editItem.productSku})
              </div>
            </div>
          )}

          {/* Client / Business Unit / SKU Context */}
          {(clientCode || effectiveBusinessUnits.length > 0 || businessUnitId || skuCode) && (() => {
            const matchedBu =
              effectiveBusinessUnits.find((b) => Number(b.id) === Number(businessUnitId)) ||
              effectiveBusinessUnits[0];
            const buDisplayLabel = matchedBu
              ? getBuDisplayName(matchedBu)
              : selectedShare?.businessUnitName ||
                businessUnitCode ||
                (businessUnitId ? `BU #${businessUnitId}` : 'Default');

            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Client Code
                  </span>
                  <span className="text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                    {selectedShare?.clientCode || clientCode || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Business Unit
                  </span>
                  {effectiveBusinessUnits.length > 1 ? (
                    <select
                      value={businessUnitId}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        const bu = effectiveBusinessUnits.find((b) => Number(b.id) === nextId);
                        setBusinessUnitId(nextId);
                        setBusinessUnitCode(getBuCode(bu));
                      }}
                      className="mt-0.5 w-full h-7 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 font-semibold"
                    >
                      {effectiveBusinessUnits.map((bu) => (
                        <option key={`pc-bu-${bu.id}`} value={bu.id}>
                          {getBuDisplayName(bu)}
                          {getBuCode(bu) && getBuCode(bu) !== getBuDisplayName(bu)
                            ? ` (${getBuCode(bu)})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block truncate" title={buDisplayLabel}>
                      {buDisplayLabel}
                      {matchedBu && getBuCode(matchedBu) && getBuCode(matchedBu) !== buDisplayLabel
                        ? ` (${getBuCode(matchedBu)})`
                        : ''}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                    SKU Code
                  </span>
                  <span className="text-xs font-bold font-mono text-blue-600 dark:text-blue-400 truncate block">
                    {skuCode || productSku || 'N/A'}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Reference Current / Old Prices */}
          {selectedShare && !editItem && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-blue-50/50 dark:bg-blue-950/20 p-3 rounded-xl border border-blue-100 dark:border-blue-900/40">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Current Selling Price</span>
                <span className="text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                  ₹{Number(selectedShare.sellingPrice ?? selectedShare.clientUnitPrice ?? 0).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Current Transfer Price</span>
                <span className="text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                  ₹{Number(selectedShare.transferPrice ?? 0).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Current Lakee Unit</span>
                <span className="text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                  ₹{Number(selectedShare.lakeeUnitPrice ?? selectedShare.lakeePrice ?? 0).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Current Commission</span>
                <span className="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {Number(selectedShare.commissionPercent ?? 0).toFixed(2)}%
                </span>
              </div>
            </div>
          )}

          {editItem && editItem.oldSellingPrice !== undefined && (
            <div className="grid grid-cols-2 gap-3 bg-amber-50/50 dark:bg-amber-950/20 p-3 rounded-xl border border-amber-100 dark:border-amber-900/40">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Previous Old Selling Price</span>
                <span className="text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                  ₹{Number(editItem.oldSellingPrice ?? 0).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Previous Old Transfer Price</span>
                <span className="text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                  ₹{Number(editItem.oldTransferPrice ?? 0).toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {/* 5 Core Pricing Inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Client Unit Price (₹) <span className="text-red-500">*</span>
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={clientUnitPrice}
                onChange={(e) => handleClientUnitPriceChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Client Courier (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={clientUnitCourierPrice}
                onChange={(e) => handleClientCourierPriceChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lakee Unit Price (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={lakeeUnitPrice}
                onChange={(e) => handleLakeeUnitPriceChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lakee Courier (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={lakeeUnitCourierPrice}
                onChange={(e) => handleLakeeCourierPriceChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Commission (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={commissionPercent}
                onChange={(e) => handleCommissionPercentChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-mono font-semibold"
              />
            </div>
          </div>

          {/* Live Calculation Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50/70 dark:from-blue-950/30 dark:via-indigo-950/20 dark:to-slate-900/30 rounded-xl border border-blue-100 dark:border-blue-900/40 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Client Total (Selling / Transfer)
              </span>
              <span className="text-sm font-extrabold text-blue-700 dark:text-blue-300 font-mono">
                ₹{clientTotal.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Lakee Total (Cost)
              </span>
              <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200 font-mono">
                ₹{lakeeTotal.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Net Commission Margin
              </span>
              <span
                className={`text-sm font-extrabold font-mono ${
                  netMargin >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                ₹{netMargin.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Effective Schedule / Apply Immediately */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Execution Mode
              </span>
              <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setApplyImmediately(true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    applyImmediately
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Zap size={12} />
                  Apply Immediately
                </button>
                <button
                  type="button"
                  onClick={() => setApplyImmediately(false)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    !applyImmediately
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Calendar size={12} />
                  Schedule
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  <Calendar size={12} className="text-slate-400" />
                  Effective Date {!applyImmediately && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="date"
                  required={!applyImmediately}
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  <Clock size={12} className="text-slate-400" />
                  Effective Time {!applyImmediately && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="time"
                  required={!applyImmediately}
                  value={effectiveTime}
                  onChange={(e) => setEffectiveTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 font-medium"
                />
              </div>
            </div>
          </div>

          {/* Reason Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Change Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Price updated due to tax structure change, vendor negotiation, etc."
              className="w-full px-3.5 py-2 text-xs bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 hover:border-slate-300 focus:border-blue-500 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all font-medium resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl shadow-sm transition-all"
            >
              {submitting
                ? 'Submitting...'
                : applyImmediately
                  ? editItem
                    ? 'Save Changes'
                    : 'Apply Price Change'
                  : 'Schedule Price Change'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
