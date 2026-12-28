'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  RefreshCw,
  Check,
  AlertCircle,
  Loader2,
  Eye,
  Search,
  Database,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import {
  cleanNullableDescription,
  formatProductDescriptionPair,
  hasEncodingMojibake,
  htmlToFormattedPlainText,
  isProperlyFormattedHtml,
  needsDescriptionFormatting,
} from '@/lib/descriptionFormatter';
import { parseProductsNdjson } from '@/lib/productCatalogSearch';
import { getMediaViewUrl } from '@/services/mediaApi';

export interface DescriptionFormatProductInput {
  id: string | number;
  sku?: string;
  defaultSku?: string;
  name?: string;
  baseProductName?: string;
  longDescription?: string | null;
  longDescriptionHtml?: string | null;
}

interface BulkDescriptionFormatModalProps {
  open: boolean;
  onClose: () => void;
  initialProducts: DescriptionFormatProductInput[];
  onUpdated: () => void;
  singleProductMode?: boolean;
  preselectedOnly?: boolean;
}

interface ScanCandidate {
  id: string;
  sku: string;
  name: string;
  currentPlain: string;
  currentHtml: string;
  nextPlain: string;
  nextHtml: string;
  issueTag:
    | 'Missing HTML'
    | 'Unformatted HTML'
    | 'Special Characters'
    | 'Collapsed Plain Text'
    | 'Formatted';
  needsFix: boolean;
}

function classifyIssue(plain: string, html: string): ScanCandidate['issueTag'] {
  if (!html) return 'Missing HTML';
  if (hasEncodingMojibake(plain) || hasEncodingMojibake(html)) return 'Special Characters';
  if (!isProperlyFormattedHtml(html)) return 'Unformatted HTML';
  if (needsDescriptionFormatting(plain, html)) return 'Collapsed Plain Text';
  return 'Formatted';
}

function buildScanCandidate(p: DescriptionFormatProductInput): ScanCandidate | null {
  const plain = cleanNullableDescription(p.longDescription);
  const html = cleanNullableDescription(p.longDescriptionHtml);
  if (!plain && !html) return null;

  const formatted = formatProductDescriptionPair(plain, html);
  const issueTag = classifyIssue(plain, html);

  return {
    id: String(p.id),
    sku: String(p.sku || p.defaultSku || ''),
    name: String(p.name || p.baseProductName || `Product #${p.id}`),
    currentPlain: plain,
    currentHtml: html,
    nextPlain: formatted.longDescription,
    nextHtml: formatted.longDescriptionHtml,
    issueTag,
    needsFix: issueTag !== 'Formatted',
  };
}

export default function BulkDescriptionFormatModal({
  open,
  onClose,
  initialProducts,
  onUpdated,
  singleProductMode = false,
  preselectedOnly = false,
}: BulkDescriptionFormatModalProps) {
  const [candidates, setCandidates] = useState<ScanCandidate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [onlyUnformatted, setOnlyUnformatted] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [scanningAll, setScanningAll] = useState<boolean>(false);
  const [catalogScanned, setCatalogScanned] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveProgress, setSaveProgress] = useState<{
    current: number;
    total: number;
    succeeded: number;
    failed: number;
  } | null>(null);
  const [failedDetails, setFailedDetails] = useState<Array<{ sku: string; message: string }>>([]);

  // Seed initial scan from currently loaded products when modal opens
  useEffect(() => {
    if (!open) return;
    const list = initialProducts
      .map((p) => buildScanCandidate(p))
      .filter((c): c is ScanCandidate => c !== null);
    setCandidates(list);
    setSelectedIds(
      new Set(
        (singleProductMode || preselectedOnly ? list : list.filter((c) => c.needsFix)).map(
          (c) => c.id
        )
      )
    );
    setOnlyUnformatted(!singleProductMode && !preselectedOnly);
    setSearchQuery('');
    setExpandedId(singleProductMode && list.length > 0 ? list[0].id : null);
    setCatalogScanned(false);
    setSaveProgress(null);
    setFailedDetails([]);
  }, [open, initialProducts, singleProductMode, preselectedOnly]);

  const handleScanEntireCatalog = async () => {
    setScanningAll(true);
    const toastId = toast.loading(
      'Scanning entire product catalog for unformatted descriptions...'
    );
    try {
      const collected = new Map<string, ScanCandidate>();
      const PAGE_SIZE = 2000;
      for (let page = 0; page < 20; page++) {
        const res = await axiosInstance.get<string>(
          `/prod/products?sortOrder=desc&page=${page}&size=${PAGE_SIZE}`,
          {
            headers: { Accept: 'application/x-ndjson, application/json, */*' },
            responseType: 'text',
            transformResponse: [(d) => d],
          }
        );
        const batch = parseProductsNdjson<any>(res.data);
        if (batch.length === 0) break;

        for (const item of batch) {
          const cand = buildScanCandidate(item);
          if (cand && !collected.has(cand.id)) {
            collected.set(cand.id, cand);
          }
        }

        const headerTotalRaw =
          res.headers?.['x-total-count'] ??
          res.headers?.['x-total-elements'] ??
          res.headers?.['total-count'];
        const headerTotal = headerTotalRaw ? parseInt(String(headerTotalRaw), 10) : NaN;
        if (!Number.isNaN(headerTotal) && headerTotal > 0) {
          if (collected.size >= headerTotal) break;
        } else if (batch.length < PAGE_SIZE) {
          break;
        }
      }

      const fullList = Array.from(collected.values());
      setCandidates(fullList);
      setSelectedIds(new Set(fullList.filter((c) => c.needsFix).map((c) => c.id)));
      setCatalogScanned(true);
      const needsFixCount = fullList.filter((c) => c.needsFix).length;
      toast.success(
        `Scanned ${fullList.length} products with descriptions (${needsFixCount} need formatting).`,
        { id: toastId }
      );
    } catch (err: any) {
      console.error('Catalog description scan failed:', err);
      toast.error(err?.message || 'Failed to scan full catalog.', { id: toastId });
    } finally {
      setScanningAll(false);
    }
  };

  const visibleCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (onlyUnformatted && !c.needsFix) return false;
      if (!q) return true;
      return c.sku.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    });
  }, [candidates, onlyUnformatted, searchQuery]);

  const unformattedCount = useMemo(() => candidates.filter((c) => c.needsFix).length, [candidates]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected =
    visibleCandidates.length > 0 && visibleCandidates.every((c) => selectedIds.has(c.id));

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleCandidates.forEach((c) => next.delete(c.id));
      } else {
        visibleCandidates.forEach((c) => next.add(c.id));
      }
      return next;
    });
  };

  const updateCandidateHtml = (id: string, nextHtml: string) => {
    const nextPlain = htmlToFormattedPlainText(nextHtml);
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, nextHtml, nextPlain } : c)));
  };

  const handleSaveSelected = async () => {
    const targets = candidates.filter((c) => selectedIds.has(c.id));
    if (targets.length === 0) {
      toast.error('Select at least one product to convert and save.');
      return;
    }

    setSaving(true);
    setFailedDetails([]);
    setSaveProgress({ current: 0, total: targets.length, succeeded: 0, failed: 0 });
    const toastId = toast.loading(`Updating descriptions (0 / ${targets.length})...`);

    let succeeded = 0;
    let failed = 0;
    const errorsList: Array<{ sku: string; message: string }> = [];
    const updatedIds = new Set<string>();

    const CONCURRENCY = 3;
    let nextIdx = 0;

    async function worker() {
      while (nextIdx < targets.length) {
        const idx = nextIdx++;
        const target = targets[idx];
        try {
          // Fetch full authoritative product payload before PUT so no unrelated fields are cleared
          const getRes = await axiosInstance.get(`/prod/products/${target.id}`);
          const parsedList = parseProductsNdjson<any>(getRes.data);
          let data = parsedList[0];
          if (
            data &&
            typeof data === 'object' &&
            'data' in data &&
            data.data &&
            typeof data.data === 'object'
          ) {
            data = data.data;
          }
          if (!data || !data.id) {
            throw new Error('Could not load full product details');
          }

          const comboPayload =
            data.isCombo && Array.isArray(data.comboItems) && data.comboItems.length > 0
              ? data.comboItems.map((c: any) => ({
                  componentProductId: c.componentProductId,
                  quantity: c.quantity,
                }))
              : (data.comboItems ?? null);

          const normalizedImagesPayload =
            Array.isArray(data.images) && data.images.length > 0
              ? data.images
                  .map((img: any, imgIdx: number) => {
                    if (typeof img === 'string') {
                      const cleanUrl = getMediaViewUrl(img) || img.trim();
                      return cleanUrl
                        ? {
                            alt: imgIdx === 0 ? 'Front view' : `Gallery view ${imgIdx}`,
                            url: cleanUrl,
                            priority: imgIdx + 1,
                          }
                        : null;
                    }
                    if (img && typeof img === 'object') {
                      const cleanUrl =
                        (typeof img.url === 'string' && img.url.trim()) ||
                        (typeof img.publicUrl === 'string' && img.publicUrl.trim()) ||
                        getMediaViewUrl(img);
                      if (!cleanUrl) return null;
                      return {
                        alt:
                          typeof img.alt === 'string' && img.alt.trim()
                            ? img.alt.trim()
                            : imgIdx === 0
                              ? 'Front view'
                              : `Gallery view ${imgIdx}`,
                        url: cleanUrl,
                        priority:
                          typeof img.priority === 'number' && !Number.isNaN(img.priority)
                            ? img.priority
                            : imgIdx + 1,
                      };
                    }
                    return null;
                  })
                  .filter(Boolean)
              : (data.images ?? null);

          const payload = {
            ...data,
            baseProductName: data.baseProductName || target.name,
            defaultSku: data.defaultSku || target.sku,
            shortDescription: cleanNullableDescription(data.shortDescription) || null,
            longDescription: target.nextPlain || null,
            longDescriptionHtml: target.nextHtml || null,
            images: normalizedImagesPayload,
            comboItems: comboPayload,
          };

          await axiosInstance.put(`/prod/products/${target.id}`, payload);
          succeeded++;
          updatedIds.add(target.id);
        } catch (err: any) {
          failed++;
          const respData = err?.response?.data;
          const validationErr =
            Array.isArray(respData?.errors) && respData.errors.length > 0
              ? respData.errors.map((e: any) => e?.message || String(e)).join(', ')
              : '';
          const msg =
            validationErr ||
            respData?.message ||
            respData?.error ||
            err?.message ||
            'Update failed';
          errorsList.push({ sku: target.sku || `#${target.id}`, message: msg });
        }

        const done = succeeded + failed;
        setSaveProgress({ current: done, total: targets.length, succeeded, failed });
        toast.loading(`Updating descriptions (${done} / ${targets.length})...`, { id: toastId });
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, targets.length) }, () => worker())
    );

    setSaving(false);
    setFailedDetails(errorsList);
    setCandidates((prev) =>
      prev.map((c) =>
        updatedIds.has(c.id)
          ? {
              ...c,
              currentPlain: c.nextPlain,
              currentHtml: c.nextHtml,
              issueTag: 'Formatted',
              needsFix: false,
            }
          : c
      )
    );
    setSelectedIds((prev) => {
      const next = new Set(prev);
      updatedIds.forEach((id) => next.delete(id));
      return next;
    });

    if (failed === 0) {
      toast.success(`Successfully formatted and saved ${succeeded} product(s)!`, { id: toastId });
    } else {
      const reasonSuffix = errorsList[0]?.message ? ` (${errorsList[0].message})` : '';
      toast.warning(`Saved ${succeeded} product(s), ${failed} failed.${reasonSuffix}`, {
        id: toastId,
      });
    }

    if (succeeded > 0) {
      onUpdated();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Check &amp; Format Product Descriptions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Detect unformatted descriptions and convert them into structured HTML &amp; clean
                multi-line plain text
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Filter & Scan Toolbar */}
        {!singleProductMode && (
          <div className="px-6 py-3 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-64">
                <Search
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by SKU or product name..."
                  className="w-full h-8 pl-8 pr-6 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyUnformatted}
                  onChange={(e) => setOnlyUnformatted(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600"
                />
                <span>Unformatted Only ({unformattedCount})</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleScanEntireCatalog}
                disabled={scanningAll || saving}
                className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                {scanningAll ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Database size={13} />
                )}
                <span>{catalogScanned ? 'Rescan Full Catalog' : 'Scan Entire Catalog'}</span>
              </button>

              <button
                type="button"
                onClick={toggleSelectAllVisible}
                disabled={visibleCandidates.length === 0 || saving}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                {allVisibleSelected ? 'Unselect Visible' : 'Select Visible'}
              </button>
            </div>
          </div>
        )}

        {/* Save Progress / Errors Banner */}
        {(saveProgress || failedDetails.length > 0) && (
          <div className="px-6 py-2.5 bg-indigo-50/70 dark:bg-indigo-950/20 border-b border-indigo-200/70 dark:border-indigo-900/50 text-xs flex flex-col gap-1">
            {saveProgress && (
              <div className="flex items-center justify-between font-semibold text-indigo-800 dark:text-indigo-200">
                <span className="flex items-center gap-1.5">
                  {saving ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={13} className="text-emerald-600" />
                  )}
                  Progress: {saveProgress.current} / {saveProgress.total} (Succeeded:{' '}
                  {saveProgress.succeeded}, Failed: {saveProgress.failed})
                </span>
              </div>
            )}
            {failedDetails.length > 0 && (
              <div className="text-[11px] text-rose-600 dark:text-rose-400">
                Failed SKUs: {failedDetails.map((f) => `${f.sku} (${f.message})`).join(', ')}
              </div>
            )}
          </div>
        )}

        {/* List Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3 scrollbar-thin text-xs">
          {visibleCandidates.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {onlyUnformatted
                  ? 'No unformatted descriptions found in this view!'
                  : 'No products with descriptions match your filter.'}
              </p>
              {!catalogScanned && (
                <p className="text-xs text-slate-400">
                  Click &ldquo;Scan Entire Catalog&rdquo; above to check all products across all
                  pages.
                </p>
              )}
            </div>
          ) : (
            visibleCandidates.map((item) => {
              const isSelected = selectedIds.has(item.id);
              const isExpanded = expandedId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border transition-colors ${
                    isSelected
                      ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/20 dark:bg-indigo-950/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        disabled={saving}
                        className="w-4 h-4 rounded text-indigo-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {item.sku} · ID #{item.id}
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                          item.needsFix
                            ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                        }`}
                      >
                        {item.issueTag}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={12} />
                        <span>{isExpanded ? 'Hide Preview' : 'Preview'}</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Left: Existing Raw vs Formatted Plain */}
                      <div className="space-y-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                            Current Stored Plain Description
                          </span>
                          <pre className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] whitespace-pre-wrap max-h-40 overflow-y-auto scrollbar-thin text-slate-600 dark:text-slate-300">
                            {item.currentPlain || '(empty)'}
                          </pre>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block mb-1">
                            New Formatted Plain Text (saved to longDescription)
                          </span>
                          <pre className="p-3 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/10 border border-emerald-200 dark:border-emerald-900/50 text-[11px] whitespace-pre-wrap max-h-48 overflow-y-auto scrollbar-thin text-slate-700 dark:text-slate-200">
                            {item.nextPlain || '(empty)'}
                          </pre>
                        </div>
                      </div>

                      {/* Right: Rendered HTML Preview & Editable HTML */}
                      <div className="space-y-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block mb-1">
                            Rendered HTML Preview
                          </span>
                          <div
                            className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-indigo-200 dark:border-indigo-900/50 prose prose-xs dark:prose-invert max-w-none text-xs max-h-48 overflow-y-auto scrollbar-thin"
                            dangerouslySetInnerHTML={{ __html: item.nextHtml }}
                          />
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                            Generated HTML (saved to longDescriptionHtml — editable)
                          </span>
                          <textarea
                            rows={6}
                            value={item.nextHtml}
                            onChange={(e) => updateCandidateHtml(item.id, e.target.value)}
                            className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            {selectedIds.size > 0 ? (
              <span>
                <strong>{selectedIds.size}</strong> product(s) selected for HTML &amp; plain-text
                formatting
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <AlertCircle size={13} /> Select products above to convert and save.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSaveSelected}
              disabled={saving || selectedIds.size === 0}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              {saving ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Converting &amp; Saving...</span>
                </>
              ) : (
                <>
                  <Check size={13} />
                  <span>Convert &amp; Save Selected ({selectedIds.size})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
