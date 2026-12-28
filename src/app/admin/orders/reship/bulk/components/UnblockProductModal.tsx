'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { X, Loader2, Unlock, AlertCircle, CheckCircle2, Check, Search, Globe, RefreshCw, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import { batchOrderService } from '@/services/batchOrder.service';

export interface UnblockProductItem {
  clientSku?: string;
  lakeeSku?: string;
  sku: string; // The SKU passed to bulk status & offline status APIs (defaults to lakee defaultSku)
  productName?: string;
  orderCount?: number;
  resolvedFromCatalog?: boolean;
  stagingIds?: number[];
}

interface UnblockProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  products: UnblockProductItem[];
  batchId?: number;
}

const parseProductsResponse = (data: any): any[] => {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object') return [data];
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // fall through
      }
    }
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }
  return [];
};

export const UnblockProductModal: React.FC<UnblockProductModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  products,
  batchId,
}) => {
  const [productItems, setProductItems] = useState<UnblockProductItem[]>([]);
  const [resolvingSkus, setResolvingSkus] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [stepStatus, setStepStatus] = useState<string>('');
  const [reason, setReason] = useState<string>('Unblocked from batch order validation');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResponses, setLastResponses] = useState<{ statusApi?: any; offlineApi?: any } | null>(null);

  // Helper to lookup Lakee defaultSku by Product Name or SKU
  const lookupLakeeSku = useCallback(
    async (name: string, fallbackSku?: string): Promise<{ defaultSku: string; rawProduct: any } | null> => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
      const searchName = name?.trim();

      if (searchName) {
        const directLookupUrl = `https://v2.lakeetech.com/prod/products?name=${encodeURIComponent(searchName)}`;
        console.group('%c🔍 [PRODUCT LOOKUP BY NAME] Finding Lakee defaultSku', 'color: #3b82f6; font-weight: bold;');
        console.log('%cProduct Name:', 'color: #8b5cf6; font-weight: bold;', searchName);
        console.log('%cLookup cURL (Direct Backend):', 'color: #10b981; font-weight: bold;');
        console.log(`curl -X 'GET' '${directLookupUrl}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || '<TOKEN>'}'`);

        try {
          const res = await axiosInstance.get(`/prod/products`, {
            params: { name: searchName },
            headers: { Accept: 'application/x-ndjson' },
            responseType: 'text',
            transformResponse: [(d) => d],
          });

          console.log('%cLookup Response Status:', 'color: #10b981; font-weight: bold;', res.status);
          const items = parseProductsResponse(res.data);
          console.log('%cLookup Parsed Products count:', 'color: #0ea5e9; font-weight: bold;', items.length);

          if (items.length > 0) {
            const exact =
              items.find(
                (p: any) =>
                  p?.baseProductName?.toLowerCase() === searchName.toLowerCase() ||
                  p?.name?.toLowerCase() === searchName.toLowerCase()
              ) || items[0];

            const resolvedSku = exact?.defaultSku || exact?.sku;
            if (resolvedSku) {
              console.log(
                '%c✅ Successfully resolved Lakee SKU (defaultSku):',
                'color: #10b981; font-weight: bold; font-size: 13px;',
                resolvedSku
              );
              console.groupEnd();
              return { defaultSku: resolvedSku, rawProduct: exact };
            }
          }
          console.warn('⚠️ No matching product or defaultSku found by name in catalog.');
        } catch (err: any) {
          console.error('❌ Error looking up product by name:', err);
        }
        console.groupEnd();
      }

      // Fallback: search by fallbackSku if name didn't resolve
      if (fallbackSku && fallbackSku.trim()) {
        const searchSku = fallbackSku.trim();
        console.group('%c🔍 [PRODUCT LOOKUP BY SKU (FALLBACK)]', 'color: #6366f1; font-weight: bold;');
        try {
          const res = await axiosInstance.get(`/prod/products`, {
            params: { sku: searchSku },
            headers: { Accept: 'application/x-ndjson' },
            responseType: 'text',
            transformResponse: [(d) => d],
          });
          const items = parseProductsResponse(res.data);
          if (items.length > 0) {
            const exact = items[0];
            const resolvedSku = exact?.defaultSku || exact?.sku;
            if (resolvedSku) {
              console.log('%c✅ Resolved Lakee SKU by fallback SKU lookup:', 'color: #10b981; font-weight: bold;', resolvedSku);
              console.groupEnd();
              return { defaultSku: resolvedSku, rawProduct: exact };
            }
          }
        } catch (err: any) {
          console.warn('Fallback SKU lookup error:', err);
        }
        console.groupEnd();
      }

      return null;
    },
    []
  );

  // Initialize and auto-resolve SKUs when modal opens
  useEffect(() => {
    if (!isOpen) return;

    setReason('Unblocked from batch order validation');
    setErrorMsg(null);
    setLastResponses(null);
    setStepStatus('');

    const initialList: UnblockProductItem[] = products.map((p) => {
      const hasLakeeSku = !!p.lakeeSku && p.lakeeSku.trim().length > 0;
      return {
        ...p,
        clientSku: p.clientSku || p.sku,
        lakeeSku: p.lakeeSku || '',
        sku: p.lakeeSku || p.sku || '',
        resolvedFromCatalog: hasLakeeSku,
      };
    });
    setProductItems(initialList);

    // If all items already have lakeeSku, no need to resolve from catalog
    const needsResolving = initialList.some((item) => !item.lakeeSku && (item.productName || item.clientSku));
    if (!needsResolving) {
      setResolvingSkus(false);
      return;
    }

    let isCancelled = false;
    const resolveAll = async () => {
      setResolvingSkus(true);
      try {
        const updated = await Promise.all(
          initialList.map(async (item) => {
            if (item.lakeeSku && item.lakeeSku.trim().length > 0) {
              return {
                ...item,
                sku: item.lakeeSku.trim(),
                resolvedFromCatalog: true,
              };
            }
            if (item.productName) {
              const result = await lookupLakeeSku(item.productName, item.clientSku);
              if (result && result.defaultSku) {
                return {
                  ...item,
                  lakeeSku: result.defaultSku,
                  sku: result.defaultSku,
                  resolvedFromCatalog: true,
                };
              }
            }
            return item;
          })
        );
        if (!isCancelled) {
          setProductItems(updated);
        }
      } catch (err) {
        console.warn('Error auto-resolving SKUs:', err);
      } finally {
        if (!isCancelled) {
          setResolvingSkus(false);
        }
      }
    };

    resolveAll();

    return () => {
      isCancelled = true;
    };
  }, [isOpen, products, lookupLakeeSku]);

  const handleUpdateItemSku = (index: number, newSku: string) => {
    setProductItems((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, sku: newSku, lakeeSku: newSku } : item
      )
    );
  };

  const validProducts = useMemo(
    () => productItems.filter((p) => p.sku && p.sku.trim().length > 0),
    [productItems]
  );
  const totalOrdersAffected = validProducts.reduce((acc, curr) => acc + (curr.orderCount || 1), 0);
  const isSingle = validProducts.length === 1;

  // The button should only be disabled if loading, or if no valid SKU exists, or if resolving without any SKU
  const isResolvingWithoutSku = resolvingSkus && validProducts.length === 0;
  const isButtonDisabled = loading || isResolvingWithoutSku || validProducts.length === 0;

  // 1. Payloads for BLOCK API (from /admin/products/list)
  const blockStatusPayload = useMemo(
    () =>
      validProducts.map((p) => ({
        sku: p.sku.trim(),
        statusCode: 'BLOCKED',
        reason: 'Product blocked before unblock cycle',
      })),
    [validProducts]
  );

  const blockOfflinePayload = useMemo(
    () =>
      validProducts.map((p) => ({
        sku: p.sku.trim(),
        offlineStatusCode: 'OFFLINE',
        reason: 'Product set offline before online cycle',
      })),
    [validProducts]
  );

  // 2. Payloads for UNBLOCK API (from /admin/products/list)
  const unblockStatusPayload = useMemo(
    () =>
      validProducts.map((p) => ({
        sku: p.sku.trim(),
        statusCode: 'ACTIVE',
        reason: reason.trim() || 'Unblocked from batch order validation',
      })),
    [validProducts, reason]
  );

  const unblockOfflinePayload = useMemo(
    () =>
      validProducts.map((p) => ({
        sku: p.sku.trim(),
        offlineStatusCode: 'ONLINE',
        reason: reason.trim() || 'Unblocked from batch order validation',
      })),
    [validProducts, reason]
  );

  // Generate cURL commands for terminal testing & console logging
  const { blockStatusCurl, blockOfflineCurl, unblockStatusCurl, unblockOfflineCurl } = useMemo(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const bStatusBody = JSON.stringify(blockStatusPayload);
    const bOfflineBody = JSON.stringify(blockOfflinePayload);
    const uStatusBody = JSON.stringify(unblockStatusPayload);
    const uOfflineBody = JSON.stringify(unblockOfflinePayload);

    const bStatus = `curl --location --request PUT 'https://v2.lakeetech.com/prod/products/status/bulk' \\\n  --header 'Content-Type: application/json' \\\n  --header 'Accept: application/x-ndjson' \\\n  --header 'Authorization: Bearer ${token || '<YOUR_ACCESS_TOKEN>'}' \\\n  --data '${bStatusBody.replace(/'/g, `'\\''`)}'`;

    const bOffline = `curl --location --request PUT 'https://v2.lakeetech.com/prod/products/offline-status/bulk' \\\n  --header 'Content-Type: application/json' \\\n  --header 'Accept: application/x-ndjson' \\\n  --header 'Authorization: Bearer ${token || '<YOUR_ACCESS_TOKEN>'}' \\\n  --data '${bOfflineBody.replace(/'/g, `'\\''`)}'`;

    const uStatus = `curl --location --request PUT 'https://v2.lakeetech.com/prod/products/status/bulk' \\\n  --header 'Content-Type: application/json' \\\n  --header 'Accept: application/x-ndjson' \\\n  --header 'Authorization: Bearer ${token || '<YOUR_ACCESS_TOKEN>'}' \\\n  --data '${uStatusBody.replace(/'/g, `'\\''`)}'`;

    const uOffline = `curl --location --request PUT 'https://v2.lakeetech.com/prod/products/offline-status/bulk' \\\n  --header 'Content-Type: application/json' \\\n  --header 'Accept: application/x-ndjson' \\\n  --header 'Authorization: Bearer ${token || '<YOUR_ACCESS_TOKEN>'}' \\\n  --data '${uOfflineBody.replace(/'/g, `'\\''`)}'`;

    return {
      blockStatusCurl: bStatus,
      blockOfflineCurl: bOffline,
      unblockStatusCurl: uStatus,
      unblockOfflineCurl: uOffline,
    };
  }, [blockStatusPayload, blockOfflinePayload, unblockStatusPayload, unblockOfflinePayload]);

  if (!isOpen) return null;

  // Execute Block API -> Immediately Unblock API -> Validate Again
  const handleConfirmUnblock = async () => {
    if (validProducts.length === 0) {
      toast.error('Please enter a valid Lakee SKU (defaultSku) to unblock.');
      setErrorMsg('No valid product SKUs to unblock. Please enter the Lakee SKU above.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setLastResponses(null);

    const toastId = toast.loading(
      isSingle
        ? `Unblocking product ${validProducts[0].sku}: passing block then unblock...`
        : `Unblocking ${validProducts.length} products: passing block then unblock...`
    );

    try {
      // =========================================================================
      // STEP 1: PASS BLOCK API (Status -> BLOCKED & OfflineStatus -> OFFLINE)
      // (Using APIs from /admin/products/list)
      // =========================================================================
      setStepStatus('1/3: Passing Block API (BLOCKED / OFFLINE)...');

      console.group('%c🚀 [STEP 1: PASS BLOCK API] Setting status to BLOCKED & OFFLINE', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'https://v2.lakeetech.com/prod/products/status/bulk');
      console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'PUT');
      console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', blockStatusPayload);
      console.log('\n%c📋 cURL Command (Status -> BLOCKED):', 'color: #ef4444; font-weight: bold;');
      console.log(blockStatusCurl);

      await axiosInstance.put('/prod/products/status/bulk', blockStatusPayload, {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      try {
        console.log('PUT /prod/products/offline-status/bulk (OFFLINE):', blockOfflinePayload);
        console.log(blockOfflineCurl);
        await axiosInstance.put('/prod/products/offline-status/bulk', blockOfflinePayload, {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/x-ndjson',
          },
          responseType: 'text',
          transformResponse: [(data) => data],
        });
      } catch (offlineBlockErr) {
        console.warn('Offline status block call warning:', offlineBlockErr);
      }
      console.groupEnd();

      // =========================================================================
      // STEP 2: IMMEDIATELY PASS UNBLOCK API (Status -> ACTIVE & OfflineStatus -> ONLINE)
      // (Using APIs from /admin/products/list)
      // =========================================================================
      setStepStatus('2/3: Passing Unblock API (ACTIVE / ONLINE)...');

      console.group('%c🚀 [STEP 2: PASS UNBLOCK API] Setting status to ACTIVE & ONLINE', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'https://v2.lakeetech.com/prod/products/status/bulk');
      console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'PUT');
      console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', unblockStatusPayload);
      console.log('\n%c📋 cURL Command (Status -> ACTIVE):', 'color: #10b981; font-weight: bold;');
      console.log(unblockStatusCurl);

      const statusRes = await axiosInstance.put('/prod/products/status/bulk', unblockStatusPayload, {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      console.group('%c📥 [STEP 2 RESPONSE: STATUS API (ACTIVE)]', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', statusRes.status, statusRes.statusText);
      console.log('Raw Data:', statusRes.data);
      const parsedStatusData = parseProductsResponse(statusRes.data);
      console.log('Parsed Data:', parsedStatusData);
      console.groupEnd();

      if (parsedStatusData.length === 1 && parsedStatusData[0]?.success === false) {
        throw new Error(parsedStatusData[0]?.message || 'Backend rejected product status update');
      }

      let parsedOfflineData: any[] = [];
      try {
        console.log('PUT /prod/products/offline-status/bulk (ONLINE):', unblockOfflinePayload);
        console.log(unblockOfflineCurl);
        const offlineRes = await axiosInstance.put('/prod/products/offline-status/bulk', unblockOfflinePayload, {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/x-ndjson',
          },
          responseType: 'text',
          transformResponse: [(data) => data],
        });
        parsedOfflineData = parseProductsResponse(offlineRes.data);
      } catch (offlineUnblockErr) {
        console.warn('Offline status unblock call warning:', offlineUnblockErr);
      }
      console.groupEnd();

      setLastResponses({
        statusApi: parsedStatusData,
        offlineApi: parsedOfflineData,
      });

      // =========================================================================
      // STEP 3: REVALIDATE STAGING ROW(S) & BATCH
      // =========================================================================
      setStepStatus('3/3: Revalidating orders & batch...');

      const allStagingIds = Array.from(new Set(validProducts.flatMap((p) => p.stagingIds || []).filter(Boolean)));
      if (allStagingIds.length > 0) {
        console.group('%c⚡ [STEP 3: SYNCHRONOUS STAGING ROW REVALIDATION]', 'color: #8b5cf6; font-weight: bold; font-size: 13px;');
        for (const sId of allStagingIds) {
          try {
            console.log(`Revalidating Staging Row #${sId}...`);
            const sRes = await batchOrderService.revalidateStagingRow(sId);
            console.log(`✅ Staging Row #${sId} Revalidation Response:`, sRes);
          } catch (rowErr) {
            console.warn(`Staging row #${sId} revalidation error:`, rowErr);
          }
        }
        console.groupEnd();
      }

      toast.success(
        isSingle
          ? `Product ${validProducts[0].sku} unblocked & set ONLINE! Revalidating batch...`
          : `Successfully unblocked & set ONLINE ${validProducts.length} products! Revalidating batch...`,
        { id: toastId }
      );

      // Trigger batch re-validation and close modal
      try {
        await onSuccess();
      } catch (onSuccessErr) {
        console.warn('onSuccess callback error:', onSuccessErr);
      }
      onClose();
    } catch (err: any) {
      let errMsg = err.message || 'Failed to unblock product(s).';
      if (err.response?.data) {
        if (typeof err.response.data === 'string') {
          try {
            const parsed = JSON.parse(err.response.data);
            errMsg = parsed.message || parsed.error || err.response.data;
          } catch {
            errMsg = err.response.data;
          }
        } else if (typeof err.response.data === 'object') {
          errMsg = err.response.data.message || err.response.data.error || JSON.stringify(err.response.data);
        }
      }

      console.group('%c❌ [UNBLOCK PRODUCT] API Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('Error Message:', errMsg);
      if (err.response) {
        console.log('%cStatus Code:', 'color: #ef4444; font-weight: bold;', err.response.status, err.response.statusText);
        console.log('%cResponse Headers:', 'color: #64748b;', err.response.headers);
        console.log('%cResponse Data:', 'color: #ef4444; font-weight: bold;', err.response.data);
      }
      console.log('Full Error Object:', err);
      console.groupEnd();

      setErrorMsg(errMsg);
      setLastResponses({ statusApi: err.response?.data || err.message });
      toast.error(errMsg, { id: toastId });
    } finally {
      setLoading(false);
      setStepStatus('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between p-6 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/40">
              <Unlock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isSingle ? `Unblock Product & Revalidate` : `Unblock ${validProducts.length} Products & Revalidate`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Passes <strong>BLOCK</strong> then <strong>UNBLOCK</strong> in Lakee catalog and revalidates batch.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Target Status Flow Badges */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-900/40 dark:bg-emerald-950/30 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <p className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400">Product Status Flow</p>
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1">
                  <span>BLOCKED</span>
                  <ArrowRight className="h-3 w-3" />
                  <span>ACTIVE</span>
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 dark:border-blue-900/40 dark:bg-blue-950/30 flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div>
                <p className="text-[10px] uppercase font-bold text-blue-700 dark:text-blue-400">Offline Status Flow</p>
                <p className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1">
                  <span>OFFLINE</span>
                  <ArrowRight className="h-3 w-3" />
                  <span>ONLINE</span>
                </p>
              </div>
            </div>
          </div>

          {/* Product Items List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Products to Unblock</span>
              {resolvingSkus && (
                <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Resolving Lakee SKUs from catalog...
                </span>
              )}
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
              {productItems.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-xs shadow-2xs dark:border-slate-800 dark:bg-slate-800/60 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {item.productName || 'Unnamed Product'}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                        {item.clientSku && (
                          <span>
                            Client SKU: <strong className="font-mono text-slate-700 dark:text-slate-300">{item.clientSku}</strong>
                          </span>
                        )}
                        {item.orderCount && item.orderCount > 0 && (
                          <span>• {item.orderCount} order{item.orderCount > 1 ? 's' : ''}</span>
                        )}
                      </div>
                    </div>

                    {item.resolvedFromCatalog && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/40 shrink-0">
                        <Check className="h-3 w-3" />
                        Lakee SKU Matched
                      </span>
                    )}
                  </div>

                  {/* Lakee SKU Input */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Lakee SKU (defaultSku) to Unblock: <span className="text-red-500">*</span>
                      </label>
                      {!item.sku?.trim() && (
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">SKU Required</span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={item.sku}
                        onChange={(e) => handleUpdateItemSku(idx, e.target.value)}
                        placeholder="Enter Lakee defaultSku (e.g. APR-TEX-OTH-0057)"
                        disabled={loading}
                        className={`w-full rounded-xl border px-3 py-1.5 font-mono text-xs font-bold shadow-2xs focus:outline-hidden focus:ring-1 ${
                          !item.sku?.trim()
                            ? 'border-amber-300 bg-amber-50/50 text-amber-900 focus:border-amber-500 focus:ring-amber-500 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200'
                            : 'border-slate-300 bg-white text-blue-600 focus:border-blue-500 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {totalOrdersAffected > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Total orders affected in batch #{batchId || 'current'}: <strong className="text-slate-700 dark:text-slate-200 font-bold">{totalOrdersAffected}</strong>
              </p>
            )}
          </div>

          {/* Reason Field */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Unblock Reason / Remarks
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for unblocking product..."
              disabled={loading}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-blue-500 focus:outline-hidden focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {/* Error Message if any */}
          {errorMsg && (
            <div className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-600 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-900/40 space-y-1">
              <div className="flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 p-4 px-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmUnblock}
            disabled={isButtonDisabled}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 active:bg-emerald-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{stepStatus || 'Unblocking & Revalidating...'}</span>
              </>
            ) : isResolvingWithoutSku ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>Resolving SKU from Catalog...</span>
              </>
            ) : validProducts.length === 0 ? (
              <>
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Enter Lakee SKU to Unblock</span>
              </>
            ) : (
              <>
                <Unlock className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">
                  {isSingle
                    ? 'Unblock Product'
                    : `Unblock ${validProducts.length} Products`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
