'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Trash2,
  Search,
  Check,
  ChevronDown,
  Loader2,
  ShieldCheck,
  Package,
} from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import { ClientItem } from '@/services/singleOrder.service';
import {
  CatalogSearchProduct,
  ensureProductCatalogLoaded,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';
import { stockReservationService } from '@/services/stockReservation.service';
import { StockReservation } from '@/types/stockReservation';

interface DraftReservationItem {
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  availableStock?: number | null;
}

interface CreateReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: ClientItem[];
  onCreated: (created: StockReservation) => void;
}

function extractAvailableQty(raw: any): number | null {
  if (raw === undefined || raw === null) return null;
  const obj =
    typeof raw === 'object' && 'data' in raw && raw.data !== undefined && raw.data !== null
      ? raw.data
      : raw;
  if (typeof obj === 'number' && !Number.isNaN(obj)) return obj;
  if (typeof obj === 'object') {
    const val =
      obj.totalQty ??
      obj.totalHierarchicalAvailableQty ??
      obj.totalAvailableQty ??
      obj.individualQty ??
      obj.availableQty ??
      obj.availableStock;
    if (val !== undefined && val !== null && !Number.isNaN(Number(val))) {
      return Number(val);
    }
  }
  return null;
}

export default function CreateReservationModal({
  isOpen,
  onClose,
  clients,
  onCreated,
}: CreateReservationModalProps) {
  const defaultExpiry = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, []);

  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [selectedBuId, setSelectedBuId] = useState<string>('');
  const [clientPoRef, setClientPoRef] = useState<string>('');
  const [expiryDate, setExpiryDate] = useState<string>(defaultExpiry);
  const [remarks, setRemarks] = useState<string>('');
  const [items, setItems] = useState<DraftReservationItem[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Searchable Client Dropdown States
  const [clientSearch, setClientSearch] = useState<string>('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState<boolean>(false);
  const [highlightedClientIdx, setHighlightedClientIdx] = useState<number>(0);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Searchable Product Picker States
  const [productSearch, setProductSearch] = useState<string>('');
  const [productResults, setProductResults] = useState<CatalogSearchProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [productDropdownOpen, setProductDropdownOpen] = useState<boolean>(false);
  const [highlightedProdIdx, setHighlightedProdIdx] = useState<number>(0);
  const [pickedProduct, setPickedProduct] = useState<CatalogSearchProduct | null>(null);
  const [pickedQty, setPickedQty] = useState<string>('1');
  const [pickedAvailStock, setPickedAvailStock] = useState<number | null>(null);
  const [loadingAvailStock, setLoadingAvailStock] = useState<boolean>(false);
  const productDropdownRef = useRef<HTMLDivElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);

  // Reset form when opened
  useEffect(() => {
    if (!isOpen) return;
    setSelectedClientId('');
    setSelectedBuId('');
    setClientPoRef('');
    setExpiryDate(defaultExpiry);
    setRemarks('');
    setItems([]);
    setClientSearch('');
    setClientDropdownOpen(false);
    setProductSearch('');
    setProductResults([]);
    setProductDropdownOpen(false);
    setPickedProduct(null);
    setPickedQty('1');
    setPickedAvailStock(null);
    void ensureProductCatalogLoaded();
  }, [isOpen, defaultExpiry]);

  // Close dropdowns on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target as Node)) {
        setProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Client options & filtering
  const clientOptions = useMemo(
    () =>
      clients.map((c) => ({
        id: String(c.id),
        label: `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`,
      })),
    [clients]
  );

  const filteredClientOptions = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    const filtered = q
      ? clientOptions.filter((c) => c.label.toLowerCase().includes(q))
      : clientOptions;
    if (!q || 'select client'.includes(q)) {
      return [{ id: '', label: 'Select client' }, ...filtered];
    }
    return filtered;
  }, [clientOptions, clientSearch]);

  useEffect(() => {
    setHighlightedClientIdx(0);
  }, [clientSearch]);

  const selectedClient = useMemo(
    () => clients.find((c) => String(c.id) === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const businessUnits = useMemo(() => selectedClient?.businessUnits || [], [selectedClient]);

  // Auto-select first business unit when client changes
  useEffect(() => {
    if (businessUnits.length === 1) {
      setSelectedBuId(String(businessUnits[0].id));
    } else if (
      selectedBuId &&
      !businessUnits.some((bu) => String(bu.id) === String(selectedBuId))
    ) {
      setSelectedBuId('');
    }
  }, [businessUnits, selectedBuId]);

  // Debounced product catalog search (same flexible multi-token search used in /admin/stock/receive)
  useEffect(() => {
    if (!isOpen) return;
    const q = productSearch.trim();
    if (q.length < 3) {
      setProductResults([]);
      setLoadingProducts(false);
      return;
    }

    const pickedLabel = pickedProduct
      ? `${pickedProduct.baseProductName || pickedProduct.productName || pickedProduct.name || ''} (${pickedProduct.defaultSku || pickedProduct.sku || ''})`
      : '';
    if (pickedProduct && q === pickedLabel.trim()) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const res = await searchCatalogProductsFlexible(q, { minLength: 3, limit: 100 });
        if (!cancelled) {
          setProductResults(res);
          setHighlightedProdIdx(0);
          setProductDropdownOpen(true);
        }
      } catch (err) {
        if (!cancelled) {
          console.warn('Product search failed:', err);
          setProductResults([]);
        }
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, productSearch, pickedProduct]);

  const fetchLiveStockForProduct = async (productId: number): Promise<number | null> => {
    try {
      const res = await axiosInstance.get(`/stock/availability/${productId}`, {
        headers: { Accept: 'application/json, */*' },
      });
      return extractAvailableQty(res.data);
    } catch {
      return null;
    }
  };

  const handleSelectProductOption = async (prod: CatalogSearchProduct) => {
    const pid = Number(prod.id ?? prod.productId ?? prod.productid ?? 0);
    const name = String(prod.baseProductName || prod.productName || prod.name || `Product #${pid}`);
    const sku = String(prod.defaultSku || prod.productCode || prod.skuCode || prod.sku || '');

    setPickedProduct(prod);
    setProductSearch(sku ? `${name} (${sku})` : name);
    setProductDropdownOpen(false);
    setPickedAvailStock(null);
    setLoadingAvailStock(true);
    const avail = await fetchLiveStockForProduct(pid);
    setPickedAvailStock(avail);
    setLoadingAvailStock(false);
    setTimeout(() => qtyInputRef.current?.focus(), 20);
  };

  const handleAddItem = () => {
    if (!pickedProduct) {
      toast.error('Please search and select a product first.');
      return;
    }
    const pid = Number(pickedProduct.id ?? pickedProduct.productId ?? pickedProduct.productid ?? 0);
    const qty = Number(pickedQty);
    if (!pid || Number.isNaN(qty) || qty <= 0) {
      toast.error('Enter a valid quantity greater than 0.');
      return;
    }

    const name = String(
      pickedProduct.baseProductName ||
        pickedProduct.productName ||
        pickedProduct.name ||
        `Product #${pid}`
    );
    const sku = String(
      pickedProduct.defaultSku ||
        pickedProduct.productCode ||
        pickedProduct.skuCode ||
        pickedProduct.sku ||
        ''
    );

    setItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.productId === pid);
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + qty,
          availableStock: pickedAvailStock ?? next[existingIdx].availableStock,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: pid,
          productName: name,
          sku,
          quantity: qty,
          availableStock: pickedAvailStock,
        },
      ];
    });

    setPickedProduct(null);
    setProductSearch('');
    setProductResults([]);
    setPickedQty('1');
    setPickedAvailStock(null);
  };

  const handleUpdateItemQty = (productId: number, val: number) => {
    setItems((prev) =>
      prev.map((it) => (it.productId === productId ? { ...it, quantity: Math.max(1, val) } : it))
    );
  };

  const handleRemoveItem = (productId: number) => {
    setItems((prev) => prev.filter((it) => it.productId !== productId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId) {
      toast.error('Please select a Client.');
      return;
    }
    if (items.length === 0) {
      toast.error('Please add at least one product to reserve.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading('Creating stock reservation...');
    try {
      const created = await stockReservationService.createReservation({
        clientId: Number(selectedClientId),
        ...(selectedBuId ? { businessUnitId: Number(selectedBuId) } : {}),
        ...(clientPoRef.trim() ? { clientPoRef: clientPoRef.trim() } : {}),
        ...(expiryDate ? { expiryDate } : {}),
        ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
        items: items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
        })),
      });
      toast.success(`Reservation ${created.reservationRefNo || `#${created.id}`} created!`, {
        id: toastId,
      });
      onCreated(created);
      onClose();
    } catch (err: any) {
      console.error('Failed to create reservation:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to reserve stock.', {
        id: toastId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-500/20">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Reserve Inventory Stock
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Block available inventory units (CLIENT_BLOCKED) for client advance PO or email
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-5 overflow-y-auto flex-1 scrollbar-thin text-xs"
        >
          {/* Client & Business Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Searchable Client Dropdown */}
            <div className="relative" ref={clientDropdownRef}>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Client <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setClientDropdownOpen((prev) => !prev);
                  setTimeout(() => clientSearchInputRef.current?.focus(), 30);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                    e.preventDefault();
                    setClientDropdownOpen(true);
                    setTimeout(() => clientSearchInputRef.current?.focus(), 30);
                  }
                }}
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between text-left font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <span className={`truncate ${selectedClient ? '' : 'text-slate-400 font-normal'}`}>
                  {selectedClient
                    ? `${selectedClient.clientName}${selectedClient.clientCode ? ` (${selectedClient.clientCode})` : ''}`
                    : 'Select client'}
                </span>
                <ChevronDown
                  size={14}
                  className={`text-slate-400 shrink-0 transition-transform ${clientDropdownOpen ? 'rotate-180 text-emerald-600' : ''}`}
                />
              </button>

              {clientDropdownOpen && (
                <div className="absolute left-0 top-full mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="p-2 border-b border-slate-100 dark:border-slate-700/60">
                    <div className="relative flex items-center">
                      <Search
                        size={13}
                        className="absolute left-2.5 text-slate-400 pointer-events-none"
                      />
                      <input
                        ref={clientSearchInputRef}
                        type="text"
                        value={clientSearch}
                        onChange={(e) => setClientSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            if (filteredClientOptions.length > 0) {
                              setHighlightedClientIdx((p) =>
                                p < filteredClientOptions.length - 1 ? p + 1 : 0
                              );
                            }
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (filteredClientOptions.length > 0) {
                              setHighlightedClientIdx((p) =>
                                p > 0 ? p - 1 : filteredClientOptions.length - 1
                              );
                            }
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            const target =
                              filteredClientOptions[highlightedClientIdx] ||
                              filteredClientOptions[0];
                            if (target) {
                              setSelectedClientId(target.id);
                              setClientDropdownOpen(false);
                              setClientSearch('');
                            }
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setClientDropdownOpen(false);
                          }
                        }}
                        placeholder="Search client..."
                        className="w-full h-8 pl-8 pr-6 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="max-h-52 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                    {filteredClientOptions.length === 0 ? (
                      <div className="p-3 text-center text-slate-400">No clients found</div>
                    ) : (
                      filteredClientOptions.map((opt, idx) => {
                        const isSelected = selectedClientId === opt.id;
                        const isHighlighted = idx === highlightedClientIdx;
                        return (
                          <button
                            key={opt.id || 'select-client'}
                            type="button"
                            onMouseEnter={() => setHighlightedClientIdx(idx)}
                            onClick={() => {
                              setSelectedClientId(opt.id);
                              setClientDropdownOpen(false);
                              setClientSearch('');
                            }}
                            className={`w-full px-3 py-1.5 rounded-lg text-left flex items-center justify-between transition-colors cursor-pointer ${
                              isHighlighted
                                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-100 font-bold'
                                : isSelected
                                  ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 font-semibold'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/40'
                            }`}
                          >
                            <span className="truncate mr-2">{opt.label}</span>
                            {isSelected && (
                              <Check size={13} className="shrink-0 text-emerald-600" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Business Unit */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Business Unit
              </label>
              <select
                value={selectedBuId}
                onChange={(e) => setSelectedBuId(e.target.value)}
                disabled={!selectedClient || businessUnits.length === 0}
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 cursor-pointer"
              >
                <option value="">
                  {!selectedClient
                    ? 'Select client first...'
                    : businessUnits.length === 0
                      ? 'Default / Optional (No BUs)'
                      : 'Select business unit (optional)'}
                </option>
                {businessUnits.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.unitName || bu.unitCode || `BU #${bu.id}`}
                    {bu.unitCode && bu.unitName ? ` (${bu.unitCode})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* PO Ref, Expiry Date, Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Client PO / Advance Ref
              </label>
              <input
                type="text"
                value={clientPoRef}
                onChange={(e) => setClientPoRef(e.target.value)}
                placeholder="e.g. PO-2026-001 or Email Ref"
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Expiry Date
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Remarks
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Advance hold for key client"
                className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Product Selector & Add Item */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Package size={14} className="text-emerald-600" />
                Add Products to Reserve <span className="text-red-500">*</span>
              </span>
              {pickedProduct && (
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {loadingAvailStock ? (
                    <span className="inline-flex items-center gap-1">
                      <Loader2 size={11} className="animate-spin" /> Checking live stock...
                    </span>
                  ) : pickedAvailStock !== null ? (
                    <span>
                      Available Stock:{' '}
                      <strong
                        className={
                          pickedAvailStock > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {pickedAvailStock}
                      </strong>
                    </span>
                  ) : null}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
              {/* Searchable Product Input */}
              <div className="relative flex-1" ref={productDropdownRef}>
                <Search
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={productSearch}
                  onFocus={() => {
                    if (productResults.length > 0) setProductDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setPickedProduct(null);
                    setPickedAvailStock(null);
                  }}
                  onKeyDown={(e) => {
                    if (!productDropdownOpen || productResults.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setHighlightedProdIdx((p) => (p < productResults.length - 1 ? p + 1 : 0));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightedProdIdx((p) => (p > 0 ? p - 1 : productResults.length - 1));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      const hit = productResults[highlightedProdIdx] || productResults[0];
                      if (hit) void handleSelectProductOption(hit);
                    } else if (e.key === 'Escape') {
                      setProductDropdownOpen(false);
                    }
                  }}
                  placeholder="Type SKU or Product Name (min 3 chars)..."
                  className="w-full h-9 pl-8 pr-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {loadingProducts && (
                  <Loader2
                    size={13}
                    className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-emerald-600"
                  />
                )}

                {productDropdownOpen && (
                  <div className="absolute left-0 top-full mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 max-h-56 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                    {productResults.length === 0 ? (
                      <div className="p-3 text-center text-slate-400">
                        {loadingProducts ? 'Searching products...' : 'No matching products'}
                      </div>
                    ) : (
                      productResults.map((prod, idx) => {
                        const pid = Number(prod.id ?? prod.productId ?? prod.productid ?? 0);
                        const name = String(
                          prod.baseProductName || prod.productName || prod.name || `Product #${pid}`
                        );
                        const sku = String(
                          prod.defaultSku || prod.productCode || prod.skuCode || prod.sku || ''
                        );
                        const isHighlighted = idx === highlightedProdIdx;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onMouseEnter={() => setHighlightedProdIdx(idx)}
                            onClick={() => void handleSelectProductOption(prod)}
                            className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isHighlighted
                                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-100'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{name}</div>
                              <div className="text-[10px] font-mono text-slate-400">
                                SKU: {sku || '-'} · ID: {pid}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Quantity & Add Button */}
              <div className="flex items-center gap-2">
                <input
                  ref={qtyInputRef}
                  type="number"
                  min={1}
                  value={pickedQty}
                  onChange={(e) => setPickedQty(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddItem();
                    }
                  }}
                  placeholder="Qty"
                  className="w-24 h-9 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Plus size={14} /> Add Item
                </button>
              </div>
            </div>

            {/* Selected Items Table */}
            {items.length > 0 && (
              <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3 text-right">Avl Stock</th>
                      <th className="py-2 px-3 text-right w-28">Reserve Qty</th>
                      <th className="py-2 px-3 text-right w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((it) => (
                      <tr key={it.productId}>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {it.productName}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {it.sku ? `${it.sku} · ` : ''}ID: {it.productId}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {it.availableStock !== undefined && it.availableStock !== null ? (
                            <span
                              className={
                                it.availableStock >= it.quantity
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : 'text-rose-600 dark:text-rose-400 font-bold'
                              }
                            >
                              {it.availableStock}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <input
                            type="number"
                            min={1}
                            value={it.quantity}
                            onChange={(e) =>
                              handleUpdateItemQty(it.productId, Number(e.target.value) || 1)
                            }
                            className="w-20 h-7 px-2 text-right font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.productId)}
                            className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                            title="Remove item"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Actions Footer */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedClientId || items.length === 0}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold shadow-md shadow-emerald-500/20 flex items-center gap-2 transition-all cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Reserving Stock...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={14} />
                  <span>
                    Reserve Stock ({items.reduce((sum, it) => sum + it.quantity, 0)} Units)
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
