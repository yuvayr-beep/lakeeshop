'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  CheckSquare,
  Square,
  Search,
  RefreshCw,
  Info,
  FileSpreadsheet,
  Layers,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';

interface Client {
  id: number;
  clientCode: string;
  clientName: string;
  legalName?: string;
}

interface ClientProductExportModalProps {
  open: boolean;
  onClose: () => void;
  client: Client;
}

interface PriceType {
  priceTypeId: number;
  code: string;
  displayName: string;
}

const DEFAULT_PRICE_TYPES: PriceType[] = [
  { priceTypeId: 1, code: 'REGULAR', displayName: 'Regular Price' },
  { priceTypeId: 2, code: 'OFFER', displayName: 'Offer Price' },
  { priceTypeId: 3, code: 'SEASONAL', displayName: 'Seasonal Price' },
  { priceTypeId: 4, code: 'FESTIVAL', displayName: 'Festival Price' },
];

const DEFAULT_FIELDS: string[] = [
  'clientId',
  'productSku',
  'skuCode',
  'priceTypeId',
  'clientSkuCode',
  'minQty',
  'bufferStock',
  'leadTimeDays',
  'basePrice',
  'shippingPrice',
  'taxPrice',
  'customerDiscount',
  'sellingPrice',
  'transferPrice',
  'courierPrice',
  'lakeePrice',
  'lakeeCourierPrice',
  'commissionPercent',
  'discountPercent',
  'validFrom',
  'validTo',
  'isListed',
  'isFeatured',
  'shareStatus',
  'status',
];

export default function ClientProductExportModal({
  open,
  onClose,
  client,
}: ClientProductExportModalProps) {
  const [fields, setFields] = useState<string[]>(DEFAULT_FIELDS);
  const [selectedFields, setSelectedFields] = useState<string[]>(DEFAULT_FIELDS);
  const [loadingFields, setLoadingFields] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [skuInputText, setSkuInputText] = useState('');
  const [fieldSearchQuery, setFieldSearchQuery] = useState('');
  const [priceTypes, setPriceTypes] = useState<PriceType[]>(DEFAULT_PRICE_TYPES);
  const [selectedPriceTypeId, setSelectedPriceTypeId] = useState<number>(1);

  useEffect(() => {
    if (open) {
      setSkuInputText('');
      setFieldSearchQuery('');
      setSelectedPriceTypeId(1);
      fetchFields();
      fetchPriceTypes();
    }
  }, [open]);

  const fetchPriceTypes = async () => {
    try {
      const response = await axiosInstance.get('/prod/price-types', {
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      if (typeof response.data === 'string') {
        const lines = response.data.trim().split(/\r?\n/).filter(Boolean);
        const pts: PriceType[] = [];
        lines.forEach((l) => {
          try {
            const p = JSON.parse(l);
            if (p && p.priceTypeId) {
              pts.push({
                priceTypeId: p.priceTypeId,
                code: p.code || `PRICE_${p.priceTypeId}`,
                displayName: p.displayName || p.code || `Price Type #${p.priceTypeId}`,
              });
            }
          } catch {}
        });
        if (pts.length > 0) {
          setPriceTypes(pts);
        }
      }
    } catch {
      setPriceTypes(DEFAULT_PRICE_TYPES);
    }
  };

  const fetchFields = async () => {
    setLoadingFields(true);
    try {
      const response = await axiosInstance.get('/prod/client-product-share/fields');
      if (response.data?.success && Array.isArray(response.data?.data) && response.data.data.length > 0) {
        setFields(response.data.data);
        setSelectedFields(response.data.data);
      } else {
        // Fallback to default fields
        setFields(DEFAULT_FIELDS);
        setSelectedFields(DEFAULT_FIELDS);
      }
    } catch (err) {
      console.warn('Failed to fetch /prod/client-product-share/fields, using default fields:', err);
      setFields(DEFAULT_FIELDS);
      setSelectedFields(DEFAULT_FIELDS);
    } finally {
      setLoadingFields(false);
    }
  };

  if (!open) return null;

  const filteredFields = fields.filter((f) =>
    f.toLowerCase().includes(fieldSearchQuery.toLowerCase().trim())
  );

  const toggleField = (field: string) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const selectAllFields = () => {
    if (fieldSearchQuery.trim()) {
      setSelectedFields((prev) => Array.from(new Set([...prev, ...filteredFields])));
    } else {
      setSelectedFields(fields);
    }
  };

  const selectNoFields = () => {
    if (fieldSearchQuery.trim()) {
      setSelectedFields((prev) => prev.filter((f) => !filteredFields.includes(f)));
    } else {
      setSelectedFields([]);
    }
  };

  const parsedSkus = skuInputText.trim()
    ? skuInputText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const handleExport = async () => {
    if (selectedFields.length === 0) {
      toast.error('Please select at least one field to export');
      return;
    }

    setDownloading(true);
    const toastId = toast.loading(`Generating export for ${client.clientName}...`);

    try {
      const payload = {
        clientId: client.id,
        priceTypeId: Number(selectedPriceTypeId) || 1,
        skus: parsedSkus,
        fields: selectedFields,
        prepopulateAll: true,
      };

      const response = await axiosInstance.post('/prod/client-product-share/export', payload, {
        responseType: 'blob',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json, */*',
        },
      });

      const contentType = String(response.headers['content-type'] || '');
      const isJson = contentType.includes('application/json');

      if (isJson) {
        const text = await response.data.text();
        const resData = JSON.parse(text);
        if (resData?.success && resData?.data?.downloadUrl) {
          const downloadUrl = resData.data.downloadUrl;
          const filename =
            downloadUrl.split('/').pop() ||
            `CLIENT_SHARE_EXPORT_${client.clientCode || client.id}_${Date.now()}.xlsx`;

          try {
            const fileRes = await fetch(downloadUrl);
            if (fileRes.ok) {
              const blob = await fileRes.blob();
              const blobUrl = window.URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = blobUrl;
              a.download = filename;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              window.URL.revokeObjectURL(blobUrl);
            } else {
              throw new Error('Blob fetch failed');
            }
          } catch {
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = filename;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          }

          toast.success(resData?.data?.message || 'Export generated and downloaded successfully!', {
            id: toastId,
          });
          onClose();
        } else {
          toast.error(resData?.message || 'Failed to generate export file', { id: toastId });
        }
      } else {
        // Direct Blob Excel Download
        const blob = new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const blobUrl = window.URL.createObjectURL(blob);
        const filename = `CLIENT_SHARE_EXPORT_${client.clientCode || client.id}_${Date.now()}.xlsx`;
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);

        toast.success('Client products exported and downloaded successfully!', { id: toastId });
        onClose();
      }
    } catch (err: any) {
      console.error('Client product share export error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to export client products', {
        id: toastId,
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal Container */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 rounded-xl">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                  Client Product Export
                </h2>
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400">
                  {client.clientCode}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Combined export for <span className="font-semibold text-slate-700 dark:text-slate-300">{client.clientName}</span> across Draft, Approved, and Blocked statuses.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal content body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-4">
          {/* Info Banner */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950/20 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-xs flex items-start gap-2.5">
            <Info size={15} className="text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
              This customized export prepares an Excel spreadsheet containing all shared products for this client. You can select specific fields to include and optionally filter by SKUs.
            </p>
          </div>

          {/* Price Type Selection Card */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900 space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              Price Type Filter
            </label>
            <select
              value={selectedPriceTypeId}
              onChange={(e) => setSelectedPriceTypeId(Number(e.target.value))}
              className="w-full text-xs p-2.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 rounded-xl focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 outline-none transition-all font-medium text-slate-700 dark:text-slate-300"
            >
              {priceTypes.map((pt) => (
                <option key={pt.priceTypeId} value={pt.priceTypeId}>
                  {pt.displayName} (Type #{pt.priceTypeId})
                </option>
              ))}
            </select>
          </div>

          {/* Specific SKUs Filter Card */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Specific SKUs (Optional)
              </span>
              {parsedSkus.length > 0 && (
                <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded font-semibold">
                  {parsedSkus.length} SKU{parsedSkus.length > 1 ? 's' : ''} specified
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Leave blank to export all products for this client, or enter specific SKUs separated by commas or new lines.
            </p>
            <textarea
              rows={2}
              value={skuInputText}
              onChange={(e) => setSkuInputText(e.target.value)}
              placeholder="e.g. APR-ACS-FSJ-0005, APR-ACS-FSJ-0002"
              className="w-full text-xs p-2.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 rounded-xl focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 outline-none resize-none font-mono"
            />
          </div>

          {/* Fields Selection Card */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900 space-y-3 flex flex-col">
            <div className="flex items-center justify-between flex-shrink-0 flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Select Fields to Export ({selectedFields.length} of {fields.length})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={selectAllFields}
                  className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Select All {fieldSearchQuery.trim() ? 'Filtered' : ''}
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  type="button"
                  onClick={selectNoFields}
                  className="text-[10px] font-bold text-slate-500 hover:underline"
                >
                  Deselect All {fieldSearchQuery.trim() ? 'Filtered' : ''}
                </button>
              </div>
            </div>

            {/* Search Input Box */}
            <div className="relative flex-shrink-0">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={fieldSearchQuery}
                onChange={(e) => setFieldSearchQuery(e.target.value)}
                placeholder="Search fields (e.g. sku, price, leadTime, status)..."
                className="w-full pl-9 pr-8 py-1.5 text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 rounded-lg focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 outline-none transition-all"
              />
              {fieldSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFieldSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Fields Grid */}
            {loadingFields ? (
              <div className="flex items-center justify-center text-slate-400 text-xs gap-1.5 py-6">
                <RefreshCw size={14} className="animate-spin" />
                <span>Loading available fields...</span>
              </div>
            ) : filteredFields.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-slate-400 text-xs text-center">
                <Info size={18} className="mb-1 text-slate-300 dark:text-slate-600" />
                <span>No fields matching &quot;{fieldSearchQuery}&quot;</span>
              </div>
            ) : (
              <div className="overflow-y-auto scrollbar-thin max-h-[220px] grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1 text-slate-700 dark:text-slate-300">
                {filteredFields.map((field) => {
                  const isSelected = selectedFields.includes(field);
                  return (
                    <button
                      key={field}
                      type="button"
                      onClick={() => toggleField(field)}
                      className="flex items-center gap-1.5 text-left p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg text-[11px] font-medium transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700/60"
                    >
                      {isSelected ? (
                        <CheckSquare size={13} className="text-blue-600 flex-shrink-0" />
                      ) : (
                        <Square size={13} className="text-slate-400 flex-shrink-0" />
                      )}
                      <span className="truncate" title={field}>
                        {field}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {selectedFields.length}
            </span>{' '}
            of {fields.length} fields selected
            {parsedSkus.length > 0 && (
              <span className="ml-1.5 text-blue-600 dark:text-blue-400">
                ({parsedSkus.length} SKU{parsedSkus.length > 1 ? 's' : ''})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={downloading}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={downloading || loadingFields || selectedFields.length === 0}
              className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95"
            >
              {downloading ? (
                <RefreshCw size={13} className="animate-spin" />
              ) : (
                <Download size={13} />
              )}
              {downloading ? 'Exporting...' : 'Download Excel'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
