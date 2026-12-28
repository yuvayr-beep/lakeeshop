'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  X,
  Plus,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Info,
  Clock,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { batchOrderService } from '@/services/batchOrder.service';

export const DATE_FORMAT_OPTIONS = [
  'dd-MM-yyyy',
  'dd/MM/yyyy',
  'yyyy-MM-dd',
  'yyyyMMdd',
  'dd.MM.yyyy',
  'dd-MMM-yyyy',
  'dd/MMM/yyyy',
  'MM/dd/yyyy',
  'MM-dd-yyyy',
  'd-M-yyyy',
  'd/M/yyyy',
  'MM/dd/yy',
  'dd/MM/yy',
  'dd-MM-yy',
  'yy-MM-dd',
];

export const DATETIME_FORMAT_OPTIONS = [
  'dd/MM/yyyy HH:mm:ss',
  'dd-MM-yyyy HH:mm:ss',
  'yyyy-MM-dd HH:mm:ss',
  'MM/dd/yyyy HH:mm:ss',
  'MM/dd/yy HH:mm',
  'MM/dd/yy HH:mm:ss',
  'dd/MM/yy HH:mm',
  'dd-MM-yy HH:mm',
  'dd/MM/yyyy HH:mm',
  'dd-MM-yyyy HH:mm',
  'yyyy-MM-dd HH:mm',
  'MM/dd/yyyy HH:mm',
  'yyyy/MM/dd HH:mm:ss',
  'yyyyMMddHHmmss',
  "yyyy-MM-dd'T'HH:mm:ss",
];

export const SUPPORTED_DATE_FIELDS = [
  { code: 'ORDER_DATE', label: 'Primary Order Date', defaultFormat: 'dd/MM/yyyy' },
  { code: 'ORDER_DATE_TIME', label: 'Order Date and Time', defaultFormat: 'MM/dd/yy HH:mm' },
  { code: 'PO_DATE', label: 'Purchase Order Date', defaultFormat: 'dd/MM/yyyy' },
];

export interface DateFieldConfigItem {
  fieldCode: string;
  dateFormat: string;
}

export interface FixDateFormatModalProps {
  isOpen: boolean;
  onClose: () => void;
  batchId: number;
  templateId?: number | null;
  clientId?: number | null;
  failures?: any[];
  onSuccess?: (summary?: any) => void;
}

// Helper: Extract text from error item
export const getErrorReasonText = (f: any): string => {
  if (!f) return '';
  if (typeof f === 'string') return f;
  if (typeof f === 'object') {
    return f.reason || f.message || f.errorMessage || f.error || JSON.stringify(f);
  }
  return String(f);
};

// Helper: Check if error is date format related
export const isDateFormatFailure = (text: string): boolean => {
  if (!text) return false;
  return (
    /invalid\s+(date|datetime)\s+format/i.test(text) ||
    /date format/i.test(text) ||
    /datetime format/i.test(text) ||
    /(supplied|expected).*date/i.test(text) ||
    (text.includes('Supplied:') && text.includes('Expected:'))
  );
};

// Helper: Suggest date/datetime format based on sample string
export const suggestFormatFromSample = (sample: string, isDatetimeHint = false): string => {
  if (!sample) return isDatetimeHint ? 'MM/dd/yy HH:mm' : 'dd/MM/yyyy';
  const trimmed = sample.trim();

  // Pattern: MM/dd/yy HH:mm or dd/MM/yy HH:mm (e.g. 11/16/26 10:23)
  if (/^\d{1,2}\/\d{1,2}\/\d{2}\s+\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.split(':').length === 3 ? 'MM/dd/yy HH:mm:ss' : 'MM/dd/yy HH:mm';
  }
  // Pattern: MM/dd/yyyy HH:mm:ss or dd/MM/yyyy HH:mm:ss (e.g. 11/16/2026 10:23)
  if (/^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.split(':').length === 3 ? 'dd/MM/yyyy HH:mm:ss' : 'dd/MM/yyyy HH:mm';
  }
  // Pattern: dd-MM-yyyy HH:mm or dd-MM-yy HH:mm
  if (/^\d{1,2}-\d{1,2}-\d{2}\s+\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return 'dd-MM-yy HH:mm';
  }
  if (/^\d{1,2}-\d{1,2}-\d{4}\s+\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.split(':').length === 3 ? 'dd-MM-yyyy HH:mm:ss' : 'dd-MM-yyyy HH:mm';
  }
  // Pattern: yyyy-MM-dd HH:mm:ss
  if (/^\d{4}-\d{1,2}-\d{1,2}\s+\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.split(':').length === 3 ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd HH:mm';
  }
  // Date only:
  if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(trimmed)) return 'dd-MM-yyyy';
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) return 'dd/MM/yyyy';
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) return 'yyyy-MM-dd';
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(trimmed)) return 'dd.MM.yyyy';
  if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(trimmed)) return 'MM/dd/yy';
  if (/^\d{1,2}-\d{1,2}-\d{2}$/.test(trimmed)) return 'dd-MM-yy';
  if (/^\d{8}$/.test(trimmed)) return 'yyyyMMdd';

  return isDatetimeHint ? 'MM/dd/yy HH:mm' : 'dd/MM/yyyy';
};

export const FixDateFormatModal: React.FC<FixDateFormatModalProps> = ({
  isOpen,
  onClose,
  batchId,
  templateId: initialTemplateId,
  clientId,
  failures = [],
  onSuccess,
}) => {
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | string>(
    initialTemplateId ? String(initialTemplateId) : ''
  );
  const [templates, setTemplates] = useState<any[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(false);
  const [applyToBatch, setApplyToBatch] = useState<boolean>(true);
  const [autoRevalidate, setAutoRevalidate] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [standaloneOnly, setStandaloneOnly] = useState<boolean>(false);

  // Parse failure items to detect date issues
  const diagnostic = useMemo(() => {
    const dateErrors: Array<{
      rowNo: number | string;
      reason: string;
      supplied?: string;
      expected?: string;
      isDateTime: boolean;
      inferredFieldCode: string;
    }> = [];

    const suppliedSamples: string[] = [];
    const expectedSamples: string[] = [];
    const fieldsToConfigure = new Set<string>();

    failures.forEach((f, idx) => {
      const text = getErrorReasonText(f);
      if (isDateFormatFailure(text)) {
        const rowNo =
          typeof f === 'object' && f !== null
            ? f.rowNo ?? f.rowNumber ?? f.row_no ?? f.row ?? idx + 1
            : idx + 1;

        const suppliedMatch = text.match(/supplied[:\s]+['"]?([^'",\)]+)['"]?/i);
        const expectedMatch = text.match(/expected[:\s]+['"]?([^'",\)]+)['"]?/i);
        const supplied = suppliedMatch ? suppliedMatch[1].trim() : '';
        const expected = expectedMatch ? expectedMatch[1].trim() : '';
        const isDateTime =
          /datetime/i.test(text) ||
          Boolean(expected && /HH|mm|ss/i.test(expected)) ||
          Boolean(supplied && /:\d{2}/.test(supplied));
        const isPO = /\bpo\b|purchase/i.test(text);

        const inferredFieldCode = isDateTime ? 'ORDER_DATE_TIME' : isPO ? 'PO_DATE' : 'ORDER_DATE';
        fieldsToConfigure.add(inferredFieldCode);

        if (supplied && !suppliedSamples.includes(supplied)) {
          suppliedSamples.push(supplied);
        }
        if (expected && !expectedSamples.includes(expected)) {
          expectedSamples.push(expected);
        }

        dateErrors.push({
          rowNo,
          reason: text,
          supplied,
          expected,
          isDateTime,
          inferredFieldCode,
        });
      }
    });

    return {
      dateErrors,
      count: dateErrors.length,
      suppliedSamples,
      expectedSamples,
      fieldsToConfigure: Array.from(fieldsToConfigure),
    };
  }, [failures]);

  // Date field configs state
  const [items, setItems] = useState<DateFieldConfigItem[]>([
    { fieldCode: 'ORDER_DATE_TIME', dateFormat: 'MM/dd/yy HH:mm' },
    { fieldCode: 'ORDER_DATE', dateFormat: 'dd/MM/yyyy' },
    { fieldCode: 'PO_DATE', dateFormat: 'dd/MM/yyyy' },
  ]);

  // Auto-tune items when diagnostic changes
  useEffect(() => {
    if (diagnostic.dateErrors.length > 0) {
      const newItems: DateFieldConfigItem[] = [];
      const primarySample = diagnostic.suppliedSamples[0] || '';
      const hasDateTime = diagnostic.dateErrors.some((d) => d.isDateTime);

      if (hasDateTime || diagnostic.fieldsToConfigure.includes('ORDER_DATE_TIME')) {
        const suggested = suggestFormatFromSample(primarySample, true);
        newItems.push({ fieldCode: 'ORDER_DATE_TIME', dateFormat: suggested });
      }

      if (diagnostic.fieldsToConfigure.includes('ORDER_DATE') || newItems.length === 0) {
        const dateSample = diagnostic.suppliedSamples.find((s) => !s.includes(':')) || primarySample;
        const suggested = suggestFormatFromSample(dateSample, false);
        newItems.push({ fieldCode: 'ORDER_DATE', dateFormat: suggested });
      }

      if (diagnostic.fieldsToConfigure.includes('PO_DATE')) {
        newItems.push({ fieldCode: 'PO_DATE', dateFormat: 'dd/MM/yyyy' });
      }

      // Always ensure at least ORDER_DATE_TIME and ORDER_DATE are present for safety
      if (!newItems.some((i) => i.fieldCode === 'ORDER_DATE_TIME')) {
        newItems.unshift({ fieldCode: 'ORDER_DATE_TIME', dateFormat: 'MM/dd/yy HH:mm' });
      }
      if (!newItems.some((i) => i.fieldCode === 'ORDER_DATE')) {
        newItems.push({ fieldCode: 'ORDER_DATE', dateFormat: 'dd/MM/yyyy' });
      }

      setItems(newItems);
    }
  }, [diagnostic]);

  // Fetch client mapping templates if not provided
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    const loadTemplates = async () => {
      try {
        setLoadingTemplates(true);
        const list = await batchOrderService.getClientMappingTemplates();
        if (isMounted && Array.isArray(list)) {
          setTemplates(list);
          if (!selectedTemplateId && list.length > 0) {
            // Find template matching clientId if known
            if (clientId) {
              const clientList = list.filter((t) => Number(t.clientId) === Number(clientId));
              const matched = clientList.reduce((max, curr) => Number(curr.id || 0) > Number(max?.id || 0) ? curr : max, clientList[0]);
              if (matched) {
                setSelectedTemplateId(matched.id);
                return;
              }
            }
            setSelectedTemplateId(list[0].id);
          }
        }
      } catch (err) {
        console.warn('Could not load mapping templates list:', err);
      } finally {
        if (isMounted) setLoadingTemplates(false);
      }
    };
    loadTemplates();
    return () => {
      isMounted = false;
    };
  }, [isOpen, clientId, selectedTemplateId]);

  if (!isOpen) return null;

  const handleAddItem = () => {
    const existing = new Set(items.map((i) => i.fieldCode));
    let nextCode = 'ORDER_DATE';
    let nextFormat = 'dd/MM/yyyy';
    if (!existing.has('ORDER_DATE_TIME')) {
      nextCode = 'ORDER_DATE_TIME';
      nextFormat = 'MM/dd/yy HH:mm';
    } else if (!existing.has('PO_DATE')) {
      nextCode = 'PO_DATE';
      nextFormat = 'dd/MM/yyyy';
    } else {
      nextCode = `DATE_FIELD_${items.length + 1}`;
    }
    setItems([...items, { fieldCode: nextCode, dateFormat: nextFormat }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      toast.error('At least one date field is required');
      return;
    }
    setItems(items.filter((_, idx) => idx !== index));
  };

  const handleUpdateItem = (index: number, key: keyof DateFieldConfigItem, value: string) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [key]: value };
    setItems(updated);
  };

  const handleQuickApplyFormat = (fieldCode: string, format: string) => {
    setItems((prev) =>
      prev.map((item) => (item.fieldCode === fieldCode ? { ...item, dateFormat: format } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items
      .filter((i) => i.fieldCode.trim() && i.dateFormat.trim())
      .map((i) => ({
        fieldCode: i.fieldCode.trim().toUpperCase(),
        dateFormat: i.dateFormat.trim(),
      }));

    if (validItems.length === 0) {
      toast.error('Please specify at least one valid date field and format');
      return;
    }

    const effectiveTemplateId = selectedTemplateId ? Number(selectedTemplateId) : null;

    if (!effectiveTemplateId && !standaloneOnly) {
      toast.error('Please select or specify a Mapping Template ID, or choose Standalone Re-parse');
      return;
    }

    setIsSubmitting(true);
    try {
      if (effectiveTemplateId && !standaloneOnly) {
        // 2.1 Update Template Date Format (and Optionally Re-parse Batch)
        toast.loading('Updating template date format & re-parsing batch...', { id: 'date-reparse' });
        await batchOrderService.updateTemplateDateFormat(effectiveTemplateId, {
          batchId: applyToBatch ? batchId : undefined,
          items: validItems,
        });
      } else {
        // 2.2 Standalone Batch Date Re-parse
        toast.loading('Triggering standalone batch date re-parse...', { id: 'date-reparse' });
        await batchOrderService.reparseBatchDates(batchId);
      }

      // Optional trigger validation wizard refresh
      if (autoRevalidate) {
        await batchOrderService.validateBatch(batchId).catch((valErr) => {
          console.warn('Re-validation trigger caught error:', valErr);
        });
      }

      // Fetch fresh batch summary
      let updatedSummary: any = null;
      try {
        updatedSummary = await batchOrderService.getBatchSummary(batchId);
      } catch (sumErr) {
        console.warn('Could not fetch updated batch summary:', sumErr);
      }

      // Dispatch global window events so all components refresh
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('batch-summary-updated', {
            detail: { batchId, data: updatedSummary },
          })
        );
        window.dispatchEvent(
          new CustomEvent('batch-revalidated', {
            detail: { batchId, data: updatedSummary },
          })
        );
        window.dispatchEvent(new CustomEvent('refreshRecentBatches'));
      }

      toast.success(
        `Batch #${batchId} dates re-parsed successfully! Parsing validation updated.`,
        { id: 'date-reparse' }
      );

      if (onSuccess) {
        onSuccess(updatedSummary);
      }
      onClose();
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.message || err?.message || 'Failed to re-parse batch date format';
      toast.error(errMsg, { id: 'date-reparse' });
      console.error('Date re-parse failure:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStandaloneOnlyReparse = async () => {
    setIsSubmitting(true);
    try {
      toast.loading(`Triggering date re-parse for Batch #${batchId}...`, { id: 'standalone-reparse' });
      await batchOrderService.reparseBatchDates(batchId);
      if (autoRevalidate) {
        await batchOrderService.validateBatch(batchId).catch(() => {});
      }
      const updatedSummary = await batchOrderService.getBatchSummary(batchId).catch(() => null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('batch-summary-updated', {
            detail: { batchId, data: updatedSummary },
          })
        );
        window.dispatchEvent(
          new CustomEvent('batch-revalidated', {
            detail: { batchId, data: updatedSummary },
          })
        );
      }
      toast.success(`Batch #${batchId} re-parsed successfully!`, { id: 'standalone-reparse' });
      if (onSuccess) onSuccess(updatedSummary);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Standalone re-parse failed', {
        id: 'standalone-reparse',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-4 bg-slate-50/60 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Fix Date Format & Re-validate Batch
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Batch #{batchId} — Update template date patterns to match file contents
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Diagnostic Alert Banner if failures detected */}
          {diagnostic.count > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/40 p-4 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div className="flex-1 text-xs">
                  <span className="font-bold text-amber-900 dark:text-amber-200">
                    {diagnostic.count} Row Failure{diagnostic.count > 1 ? 's' : ''} Identified:
                  </span>{' '}
                  <span className="text-amber-800 dark:text-amber-300">
                    File contains date/datetime values that mismatch expected patterns.
                  </span>
                </div>
              </div>

              {/* Sample Comparison Pill Box */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                {diagnostic.suppliedSamples.length > 0 && (
                  <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 p-2.5 border border-amber-200/80 dark:border-amber-900/40">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Sample Values in File (Supplied):
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1 font-mono font-bold text-amber-700 dark:text-amber-300">
                      {diagnostic.suppliedSamples.slice(0, 3).map((s, idx) => (
                        <span key={idx} className="bg-amber-100/70 dark:bg-amber-900/40 px-1.5 py-0.5 rounded">
                          &apos;{s}&apos;
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {diagnostic.expectedSamples.length > 0 && (
                  <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 p-2.5 border border-amber-200/80 dark:border-amber-900/40">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Previously Expected Pattern:
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1 font-mono text-slate-700 dark:text-slate-300">
                      {diagnostic.expectedSamples.slice(0, 3).map((e, idx) => (
                        <span key={idx} className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          {e}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Suggestion Notification */}
              {diagnostic.suppliedSamples.some((s) => /^\d{1,2}\/\d{1,2}\/\d{2}/.test(s)) && (
                <div className="flex items-center gap-2 text-[11px] text-amber-900 dark:text-amber-200 pt-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  <span>
                    Detected 2-digit year (e.g. <code>26</code> instead of <code>2026</code>). Recommended format:{' '}
                    <strong className="font-mono text-amber-800 dark:text-amber-300">MM/dd/yy HH:mm</strong>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Template Selection */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-blue-600" />
                <span>Client Mapping Template:</span>
              </label>
              <button
                type="button"
                onClick={() => setStandaloneOnly(!standaloneOnly)}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {standaloneOnly ? 'Switch to Template Update Mode' : 'Standalone Re-parse Only?'}
              </button>
            </div>

            {!standaloneOnly ? (
              <div className="space-y-1.5">
                {templates.length > 0 ? (
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">-- Select Template --</option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        #{tpl.id} - {tpl.templateName || `Template #${tpl.id}`} {tpl.clientName ? `(${tpl.clientName})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={selectedTemplateId}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      placeholder="Enter Template ID (e.g. 105)"
                      required
                      className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {loadingTemplates && <RefreshCw className="h-4 w-4 animate-spin text-slate-400" />}
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  Updates <code>/order/client-mapping/template/{'{templateId}'}/date-format</code> so future batch uploads use this format automatically.
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 p-3 text-xs text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                <span className="font-bold">Standalone Re-parse Mode:</span> This will invoke{' '}
                <code>POST /order/staging/reparse-dates/{batchId}</code> directly without modifying template definitions.
              </div>
            )}
          </div>

          {/* Date Fields Configuration Section */}
          {!standaloneOnly && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Date Fields &amp; Expected Formats:
                </label>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Date Field</span>
                </button>
              </div>

              {/* Items List */}
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40"
                  >
                    {/* Field Code */}
                    <div className="flex-1">
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                        Field Code
                      </label>
                      <input
                        list="modal-date-field-codes"
                        type="text"
                        required
                        value={item.fieldCode}
                        onChange={(e) => handleUpdateItem(idx, 'fieldCode', e.target.value.toUpperCase())}
                        placeholder="e.g. ORDER_DATE_TIME"
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    {/* Format with Datalist */}
                    <div className="flex-1">
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                        Date Pattern
                      </label>
                      <input
                        list={`date-format-list-${idx}`}
                        type="text"
                        required
                        value={item.dateFormat}
                        onChange={(e) => handleUpdateItem(idx, 'dateFormat', e.target.value)}
                        placeholder="e.g. MM/dd/yy HH:mm"
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <datalist id={`date-format-list-${idx}`}>
                        <option value="MM/dd/yy HH:mm" label="11/16/26 10:23 (Common 2-digit Year)" />
                        <option value="MM/dd/yy HH:mm:ss" label="11/16/26 10:23:00" />
                        <option value="dd/MM/yyyy HH:mm:ss" label="16/11/2026 10:23:00" />
                        <option value="dd-MM-yyyy HH:mm:ss" label="16-11-2026 10:23:00" />
                        <option value="yyyy-MM-dd HH:mm:ss" label="2026-11-16 10:23:00" />
                        <option value="dd-MM-yyyy" label="15-11-2026" />
                        <option value="dd/MM/yyyy" label="15/11/2026" />
                        <option value="yyyy-MM-dd" label="2026-11-15" />
                        <option value="MM/dd/yyyy" label="11/15/2026" />
                        <option value="dd.MM.yyyy" label="15.11.2026" />
                        <option value="dd-MMM-yyyy" label="15-Nov-2026" />
                        <option value="dd/MMM/yyyy" label="15/Nov/2026" />
                      </datalist>
                    </div>

                    {/* Delete button */}
                    <div className="pt-4">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        title="Remove field"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Format Shortcuts */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <span className="text-slate-400 font-medium">Quick presets:</span>
                <button
                  type="button"
                  onClick={() => handleQuickApplyFormat('ORDER_DATE_TIME', 'MM/dd/yy HH:mm')}
                  className="rounded-lg bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700 border border-blue-200 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900 cursor-pointer"
                >
                  ORDER_DATE_TIME &rarr; MM/dd/yy HH:mm
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickApplyFormat('ORDER_DATE', 'dd/MM/yyyy')}
                  className="rounded-lg bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900 cursor-pointer"
                >
                  ORDER_DATE &rarr; dd/MM/yyyy
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickApplyFormat('ORDER_DATE', 'dd-MM-yyyy')}
                  className="rounded-lg bg-purple-50 px-2 py-0.5 font-mono text-[10px] font-bold text-purple-700 border border-purple-200 hover:bg-purple-100 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900 cursor-pointer"
                >
                  ORDER_DATE &rarr; dd-MM-yyyy
                </button>
              </div>
            </div>
          )}

          {/* Datalist for Supported Field Codes */}
          <datalist id="modal-date-field-codes">
            <option value="ORDER_DATE" label="Primary Order Date" />
            <option value="ORDER_DATE_TIME" label="Order Date and Time" />
            <option value="PO_DATE" label="Purchase Order Date" />
          </datalist>

          {/* Execution Options */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {!standaloneOnly && (
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToBatch}
                  onChange={(e) => setApplyToBatch(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="font-semibold">
                  Apply to current batch (Batch #{batchId}) to immediately re-parse and validate records
                </span>
              </label>
            )}

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRevalidate}
                onChange={(e) => setAutoRevalidate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Trigger full validation check after re-parsing completes</span>
            </label>
          </div>

          {/* Modal Footer Controls */}
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>

            <div className="flex items-center gap-2">
              {standaloneOnly ? (
                <button
                  type="button"
                  onClick={handleStandaloneOnlyReparse}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 text-xs font-bold shadow-md shadow-blue-600/20 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  <span>{isSubmitting ? 'Re-parsing Batch...' : 'Re-parse Dates Now'}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-5 py-2 text-xs font-bold shadow-md shadow-amber-600/20 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Calendar className="h-4 w-4" />}
                  <span>{isSubmitting ? 'Updating & Re-parsing...' : 'Update & Re-validate'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
