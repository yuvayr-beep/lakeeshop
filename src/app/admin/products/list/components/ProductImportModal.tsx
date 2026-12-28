'use client';
import React, { useState, useEffect, useRef } from 'react';
import { X, Upload, Download, FileText, Check, AlertCircle, RefreshCw, CheckSquare, Square, Info, Search } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  formatProductDescriptionPair,
  needsDescriptionFormatting,
} from '@/lib/descriptionFormatter';

interface ProductImportModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialMode: 'create' | 'edit' | 'status' | 'offline';
}

type Mode = 'create' | 'edit' | 'status' | 'offline';

const MODE_CONFIG = {
  create: {
    title: 'Create Upload',
    subtitle: 'Bulk Product Creation',
    templateUrl: '/prod/products/addition-template?clientId=0',
    uploadUrl: '/prod/products/addition-upload',
    description: 'Use this template to create new products in bulk. SKU code will be automatically generated or mapped.'
  },
  edit: {
    title: 'Edit Upload',
    subtitle: 'Bulk Product Edit & Update',
    templateUrl: '/prod/products/edit-template',
    uploadUrl: '/prod/products/edit-upload',
    description: 'Generate a custom template by selecting fields you wish to edit, then upload the updated sheet.'
  },
  status: {
    title: 'Status Upload',
    subtitle: 'Bulk Product Status Update',
    templateUrl: '/prod/products/status/template',
    uploadUrl: '/prod/products/edit-upload', // Wait, the prompt says the Status Upload uses '/prod/products/edit-upload' or '/prod/products/status/upload'?
    // Let's re-read cURL request:
    // Update API: POST 'https://v2.lakeetech.com/prod/products/edit-upload'
    description: 'Bulk update product status (Active, Blocked, Temp Blocked) using the status template.'
  },
  offline: {
    title: 'Offline Upload',
    subtitle: 'Bulk Offline Status Update',
    templateUrl: '/prod/products/offline-status/template',
    uploadUrl: '/prod/products/offline-status/upload',
    description: 'Bulk update offline status codes (Online, Offline, Temp Offline) using the offline status template.'
  }
};

export default function ProductImportModal({
  open,
  onClose,
  onSuccess,
  initialMode
}: ProductImportModalProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<any[] | null>(null);
  const [resultsFilter, setResultsFilter] = useState<'all' | 'failed' | 'success'>('failed');
  const [uploadCompletion, setUploadCompletion] = useState<{
    fileName: string;
    modeTitle: string;
    successCount: number;
    failCount: number;
    totalCount: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Custom edit template fields
  const [fields, setFields] = useState<string[]>([]);
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [prepopulateType, setPrepopulateType] = useState<'with-data' | 'without-data'>('with-data');
  const [skuInputText, setSkuInputText] = useState('');
  const [fieldSearchQuery, setFieldSearchQuery] = useState('');
  const [autoFormatDescriptions, setAutoFormatDescriptions] = useState(true);

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    setMode(initialMode);
    clearSelectedFile();
    setResults(null);
    setUploadCompletion(null);
    setResultsFilter('failed');
    setPrepopulateType('with-data');
    setSkuInputText('');
    setFieldSearchQuery('');
  }, [initialMode, open]);

  // Fetch customizable fields when switching to 'edit' mode
  useEffect(() => {
    if (mode === 'edit' && open) {
      fetchEditFields();
    }
  }, [mode, open]);

  const fetchEditFields = async () => {
    setLoadingFields(true);
    try {
      const response = await axiosInstance.get('/prod/products/edit-fields');
      if (response.data?.success && Array.isArray(response.data?.data)) {
        setFields(response.data.data);
        // By default, select all fields
        setSelectedFields(response.data.data);
      } else {
        toast.error('Failed to parse editable fields from server');
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch product edit fields');
    } finally {
      setLoadingFields(false);
    }
  };

  if (!open) return null;

  const filteredFields = fields.filter((f) =>
    f.toLowerCase().includes(fieldSearchQuery.toLowerCase().trim())
  );

  // Toggle field selection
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

  // Drag & drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (extension === 'xlsx' || extension === 'xls') {
        setSelectedFile(file);
        setUploadCompletion(null);
      } else {
        toast.error('Invalid file type. Please upload an Excel file (.xlsx or .xls)');
      }
    }
  };

  // Download template
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    const toastId = toast.loading('Generating template...');
    try {
      if (mode === 'edit') {
        let skusArr: string[] = [""];
        let finalPrepopulate = prepopulateType === 'with-data';

        if (skuInputText.trim()) {
          skusArr = skuInputText
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean);

          if (skusArr.length > 0) {
            finalPrepopulate = false;
          } else {
            skusArr = [""];
          }
        }

        // Edit template requires POST payload containing selected fields
        const payload = {
          fields: selectedFields,
          prepopulateAll: finalPrepopulate,
          skus: skusArr,
          clientId: 0
        };
        const response = await axiosInstance.post('/prod/products/edit-template', payload, {
          responseType: 'blob',
          headers: {
            Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Type': 'application/json'
          }
        });
        const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `product_edit_template_${Date.now()}.xlsx`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        // Standard templates use GET
        const config = MODE_CONFIG[mode];
        const response = await axiosInstance.get(config.templateUrl, {
          responseType: 'blob',
          headers: {
            Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          }
        });
        const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const filename = mode === 'create'
          ? `product_creation_template_${Date.now()}.xlsx`
          : mode === 'status'
            ? `product_status_update_template_${Date.now()}.xlsx`
            : `product_offline_status_template_${Date.now()}.xlsx`;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
      toast.success('Template downloaded successfully!', { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error('Failed to download template', { id: toastId });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Safe NDJSON and JSON parser helper
  const parseNdjsonSafe = (rawData: any): any[] => {
    if (!rawData) return [];
    if (Array.isArray(rawData)) return rawData;
    if (typeof rawData === 'object') {
      if (Array.isArray(rawData.data)) return rawData.data;
      return [rawData];
    }
    if (typeof rawData === 'string') {
      const trimmed = rawData.trim();
      if (!trimmed) return [];
      if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed;
          if (Array.isArray(parsed?.data)) return parsed.data;
          return [parsed];
        } catch {}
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
        .filter((item): item is any => item !== null);
    }
    return [];
  };

  // Submit excel file upload
  const handleUpload = async () => {
    if (!selectedFile) return;
    const uploadedFileName = selectedFile.name;
    const config = MODE_CONFIG[mode];
    setUploading(true);
    setResults(null);
    setUploadCompletion(null);
    const toastId = toast.loading('Uploading template data...');
    try {
      let fileToUpload: File = selectedFile;
      let autoFormattedRowCount = 0;

      if ((mode === 'create' || mode === 'edit') && autoFormatDescriptions) {
        try {
          const XLSX = await loadSheetJS();
          const buffer = await selectedFile.arrayBuffer();
          const wb = XLSX.read(buffer, { type: 'array' });
          const firstSheetName = wb.SheetNames?.[0];
          const ws = firstSheetName ? wb.Sheets[firstSheetName] : null;
          if (ws && ws['!ref']) {
            const range = XLSX.utils.decode_range(ws['!ref']);
            let plainCol = -1;
            let htmlCol = -1;
            for (let c = range.s.c; c <= range.e.c; c++) {
              const headerCell = ws[XLSX.utils.encode_cell({ r: range.s.r, c })];
              const headerNorm = String(headerCell?.v ?? '')
                .trim()
                .toLowerCase()
                .replace(/[\s_-]+/g, '');
              if (headerNorm === 'longdescription') plainCol = c;
              else if (headerNorm === 'longdescriptionhtml') htmlCol = c;
            }

            if (plainCol >= 0 || htmlCol >= 0) {
              for (let r = range.s.r + 1; r <= range.e.r; r++) {
                const plainRef = plainCol >= 0 ? XLSX.utils.encode_cell({ r, c: plainCol }) : '';
                const htmlRef = htmlCol >= 0 ? XLSX.utils.encode_cell({ r, c: htmlCol }) : '';
                const rawPlain = plainRef && ws[plainRef]?.v !== undefined ? String(ws[plainRef].v) : '';
                const rawHtml = htmlRef && ws[htmlRef]?.v !== undefined ? String(ws[htmlRef].v) : '';

                if (needsDescriptionFormatting(rawPlain, rawHtml)) {
                  const formatted = formatProductDescriptionPair(rawPlain, rawHtml);
                  if (formatted.changed) {
                    if (plainCol >= 0 && formatted.longDescription) {
                      ws[plainRef] = { t: 's', v: formatted.longDescription.replace(/\n/g, '\r\n') };
                    }
                    if (htmlCol >= 0 && formatted.longDescriptionHtml) {
                      ws[htmlRef] = { t: 's', v: formatted.longDescriptionHtml };
                    }
                    autoFormattedRowCount++;
                  }
                }
              }

              if (autoFormattedRowCount > 0) {
                const updatedOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
                fileToUpload = new File([updatedOut], selectedFile.name, {
                  type:
                    selectedFile.type ||
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                });
              }
            }
          }
        } catch (prepErr) {
          console.warn('Skipped pre-upload description auto-formatting:', prepErr);
        }
      }

      if (autoFormattedRowCount > 0) {
        toast.info(
          `Auto-formatted descriptions for ${autoFormattedRowCount} spreadsheet row(s) before upload.`
        );
      }

      const formData = new FormData();
      formData.append('file', fileToUpload);

      const response = await axiosInstance.post(config.uploadUrl, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/x-ndjson'
        },
        responseType: 'text',
        transformResponse: [(data) => data],
        timeout: 600000 // 10 minutes timeout for large batch uploads (e.g., 21,000 records)
      });

      // Parse ndjson or JSON response
      const parsedLines = parseNdjsonSafe(response.data);

      setResults(parsedLines);
      const successCount = parsedLines.filter((x) => x.success).length;
      const failCount = parsedLines.filter((x) => !x.success).length;
      setResultsFilter(failCount > 0 ? 'failed' : 'all');
      setUploadCompletion({
        fileName: uploadedFileName,
        modeTitle: config.title,
        successCount,
        failCount,
        totalCount: parsedLines.length,
      });
      clearSelectedFile();

      if (successCount > 0 && failCount === 0) {
        toast.success(`Successfully processed ${successCount} rows!`, { id: toastId });
      } else if (successCount > 0 && failCount > 0) {
        toast.warning(`Processed ${successCount} successfully, ${failCount} failed.`, { id: toastId });
      } else {
        toast.error(`Failed to process all ${failCount} rows.`, { id: toastId });
      }

      // Trigger product list refresh if any succeeded
      if (successCount > 0) {
        onSuccess();
      }
    } catch (err: any) {
      console.error('Upload error details:', err);
      // Attempt to extract NDJSON rows from error response (e.g., HTTP 400 or 422 with validation errors)
      const errData = err.response?.data;
      const parsedFromErr = parseNdjsonSafe(errData);

      if (parsedFromErr.length > 0) {
        setResults(parsedFromErr);
        const successCount = parsedFromErr.filter((x) => x.success).length;
        const failCount = parsedFromErr.filter((x) => !x.success).length;
        setResultsFilter('failed');
        setUploadCompletion({
          fileName: uploadedFileName,
          modeTitle: config.title,
          successCount,
          failCount,
          totalCount: parsedFromErr.length,
        });
        clearSelectedFile();
        toast.error(`Upload completed with ${failCount} failed rows. Download the failed list below.`, { id: toastId });
      } else {
        const errorMsg = typeof errData === 'string' && errData.length < 200
          ? errData
          : err.response?.data?.message || err.message || 'Failed to upload spreadsheet';
        toast.error(errorMsg, { id: toastId });
      }
    } finally {
      setUploading(false);
    }
  };

  const loadSheetJS = () => {
    return new Promise<any>((resolve, reject) => {
      if ((window as any).XLSX) {
        resolve((window as any).XLSX);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      script.onload = () => resolve((window as any).XLSX);
      script.onerror = (err) => reject(err);
      document.body.appendChild(script);
    });
  };

  // Download ONLY failed records in Excel (.xlsx)
  const handleDownloadFailedExcel = async () => {
    if (!results || results.length === 0) {
      toast.error('No import results to export');
      return;
    }

    const failedRows = results.filter((r) => !r.success);
    if (failedRows.length === 0) {
      toast.info('No failed records found to download.');
      return;
    }

    const toastId = toast.loading(`Generating Excel file for ${failedRows.length} failed products...`);
    try {
      const headers = ['Row Number', 'SKU', 'Product Name', 'Failure Reason / Error Message', 'Status'];
      const rows = failedRows.map((row, idx) => {
        let rowNum = String(idx + 1);
        let reason = row.message || row.error || 'Failed';

        // Extract Row N from message if present e.g. "Row 2: Invalid HSN Code: 08062010"
        const match = reason.match(/^Row\s+(\d+):\s*(.*)$/i);
        if (match) {
          rowNum = match[1];
          reason = match[2];
        }

        return [
          rowNum,
          row.sku || '-',
          row.productName || '-',
          reason,
          'Failed'
        ];
      });

      const XLSX = await loadSheetJS();
      const worksheetData = [headers, ...rows];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

      worksheet['!cols'] = [
        { wch: 14 },
        { wch: 25 },
        { wch: 45 },
        { wch: 55 },
        { wch: 12 }
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Failed Products');

      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `failed_products_${mode}_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Successfully downloaded ${failedRows.length} failed products in Excel!`, { id: toastId });
    } catch (err: any) {
      console.error('Failed to export failed rows using SheetJS, falling back to CSV:', err);
      try {
        const headers = ['Row Number', 'SKU', 'Product Name', 'Failure Reason / Error Message', 'Status'];
        const csvRows = [headers.join(',')];
        failedRows.forEach((row, idx) => {
          let rowNum = String(idx + 1);
          let reason = row.message || row.error || 'Failed';
          const match = reason.match(/^Row\s+(\d+):\s*(.*)$/i);
          if (match) {
            rowNum = match[1];
            reason = match[2];
          }
          const sku = `"${(row.sku || '-').replace(/"/g, '""')}"`;
          const name = `"${(row.productName || '-').replace(/"/g, '""')}"`;
          const cleanReason = `"${reason.replace(/"/g, '""')}"`;
          csvRows.push([rowNum, sku, name, cleanReason, 'Failed'].join(','));
        });
        const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `failed_products_${mode}_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success(`Downloaded ${failedRows.length} failed products in CSV!`, { id: toastId });
      } catch (fallbackErr) {
        toast.error('Failed to export error report', { id: toastId });
      }
    }
  };

  const handleExportErrorsExcel = async () => {
    return handleDownloadFailedExcel();
  };

  const activeConfig = MODE_CONFIG[mode];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal Container */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-10">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Bulk Product Upload
              </h2>
              {results && results.filter((x) => !x.success).length > 0 && (
                <span className="text-xs bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                  <AlertCircle size={12} />
                  {results.filter((x) => !x.success).length} Failed
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select your import type, download sample Excel file, and upload results.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {results && results.filter((x) => !x.success).length > 0 && (
              <button
                type="button"
                onClick={handleDownloadFailedExcel}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
              >
                <Download size={13} />
                <span>Download Failed Excel</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal content body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-6 flex flex-col lg:flex-row gap-6">
          {/* Left panel: Mode Selector & Details */}
          <div className="w-full lg:w-1/3 flex flex-col space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Import Type
              </label>
              <div className="flex flex-col space-y-1.5">
                {(['create', 'edit', 'status', 'offline'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      clearSelectedFile();
                      setResults(null);
                      setUploadCompletion(null);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-xs font-bold rounded-xl transition-all border flex items-center justify-between ${
                      mode === m
                        ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/80 text-blue-700 dark:text-blue-400'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200/60 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>{MODE_CONFIG[m].title}</span>
                    <span className="text-[10px] opacity-70 font-semibold">{MODE_CONFIG[m].subtitle}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Config Description */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/20 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-xs space-y-2">
              <div className="flex items-center gap-1.5 text-blue-650 dark:text-blue-400 font-bold">
                <Info size={14} />
                <span>Description</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                {activeConfig.description}
              </p>
            </div>

            {/* Template Downloader */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/20 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-xs space-y-3">
              <span className="font-bold text-slate-600 dark:text-slate-300 block">Template Generation</span>
              {mode !== 'edit' ? (
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  disabled={downloadingTemplate}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                >
                  <Download size={14} />
                  Download Excel Template
                </button>
              ) : (
                <div className="space-y-2">
                  <p className="text-[10px] text-slate-500">
                    Select product fields below to include in custom edit template:
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    disabled={downloadingTemplate || selectedFields.length === 0}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                  >
                    <Download size={14} />
                    Generate & Download
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right panel: Results Output OR Configuration & Upload Zone */}
          <div className="flex-1 flex flex-col space-y-4">
            {/* Upload Completed Message Banner */}
            {uploadCompletion && (
              <div
                className={`rounded-xl border px-4 py-3 flex items-start gap-3 text-xs animate-in fade-in ${
                  uploadCompletion.failCount === 0 && uploadCompletion.successCount > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
                    : uploadCompletion.successCount > 0
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/70 text-red-800 dark:text-red-300'
                }`}
              >
                <div className="mt-0.5 flex-shrink-0">
                  {uploadCompletion.failCount === 0 && uploadCompletion.successCount > 0 ? (
                    <Check size={16} className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle
                      size={16}
                      className={
                        uploadCompletion.successCount > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-xs">
                    {uploadCompletion.failCount === 0 && uploadCompletion.successCount > 0
                      ? 'Upload Completed'
                      : uploadCompletion.successCount > 0
                        ? 'Upload Completed with Errors'
                        : 'Upload Completed — Failed'}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5 break-all">
                    <span className="font-semibold">{uploadCompletion.fileName}</span> (
                    {uploadCompletion.modeTitle}) &mdash;{' '}
                    {uploadCompletion.failCount === 0 && uploadCompletion.successCount > 0
                      ? `All ${uploadCompletion.successCount} rows processed successfully.`
                      : uploadCompletion.successCount > 0
                        ? `${uploadCompletion.successCount} succeeded, ${uploadCompletion.failCount} failed out of ${uploadCompletion.totalCount} rows.`
                        : uploadCompletion.totalCount > 0
                          ? `${uploadCompletion.failCount} of ${uploadCompletion.totalCount} rows failed.`
                          : 'No rows were processed from this file.'}
                  </p>
                </div>
              </div>
            )}

            {/* Results output list (Displayed prominently at the TOP when results exist) */}
            {results && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 flex flex-col shadow-sm">
                {/* Header Summary */}
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs flex-wrap gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-800 dark:text-slate-100 text-xs">
                      Upload Summary:
                    </span>
                    <span className="text-[11px] bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded font-mono font-bold">
                      {results.length} Processed
                    </span>
                    {results.filter((x) => x.success).length > 0 && (
                      <span className="text-[11px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded font-bold">
                        {results.filter((x) => x.success).length} Succeeded
                      </span>
                    )}
                    {results.filter((x) => !x.success).length > 0 && (
                      <span className="text-[11px] bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-400 px-2 py-0.5 rounded font-bold flex items-center gap-1">
                        <AlertCircle size={12} />
                        {results.filter((x) => !x.success).length} Failed
                      </span>
                    )}
                  </div>

                  {/* Primary Download Button strictly for Failed Records */}
                  {results.filter((x) => !x.success).length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadFailedExcel}
                      title="Download Excel spreadsheet of only failed products"
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Download size={13} />
                      <span>Download Failed Products ({results.filter((x) => !x.success).length}) Excel</span>
                    </button>
                  )}
                </div>

                {/* Filter Sub-Tabs */}
                <div className="px-3.5 py-2 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium text-[11px] mr-1">Filter View:</span>
                  <button
                    type="button"
                    onClick={() => setResultsFilter('failed')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors flex items-center gap-1 ${
                      resultsFilter === 'failed'
                        ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>Failed</span>
                    <span className="font-mono text-[10px]">({results.filter((x) => !x.success).length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResultsFilter('success')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors flex items-center gap-1 ${
                      resultsFilter === 'success'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>Successful</span>
                    <span className="font-mono text-[10px]">({results.filter((x) => x.success).length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResultsFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors flex items-center gap-1 ${
                      resultsFilter === 'all'
                        ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>All Rows</span>
                    <span className="font-mono text-[10px]">({results.length})</span>
                  </button>
                </div>

                {/* Result Items List */}
                <div className="max-h-[260px] overflow-y-auto scrollbar-thin divide-y divide-slate-100 dark:divide-slate-800/80 p-2 space-y-1">
                  {results
                    .filter((row) => {
                      if (resultsFilter === 'failed') return !row.success;
                      if (resultsFilter === 'success') return row.success;
                      return true;
                    })
                    .map((row, idx) => (
                      <div
                        key={`res-row-${idx}`}
                        className={`flex items-start justify-between py-2 px-2.5 rounded-lg text-xs gap-3 ${
                          row.success
                            ? 'hover:bg-emerald-50/30 dark:hover:bg-emerald-950/10'
                            : 'bg-red-50/40 dark:bg-red-950/10 hover:bg-red-50/70 dark:hover:bg-red-950/20'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          {row.success ? (
                            <div className="w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <Check size={10} strokeWidth={3} />
                            </div>
                          ) : (
                            <div className="w-4 h-4 rounded-full bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <AlertCircle size={10} strokeWidth={3} />
                            </div>
                          )}
                          <div className="flex flex-col min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {row.sku || 'Row ' + (idx + 1)}
                              </span>
                              {row.productName && (
                                <span className="text-slate-600 dark:text-slate-400 truncate max-w-[280px]">
                                  {row.productName}
                                </span>
                              )}
                            </div>
                            <span className={`text-[11px] mt-0.5 ${
                              row.success
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'text-red-600 dark:text-red-400 font-semibold'
                            }`}>
                              {row.message || row.error || (row.success ? 'Successfully updated' : 'Failed to update')}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {mode === 'edit' && fields.length > 0 && (
              <div className="space-y-4">
                {/* Prepopulate Settings & SKU Filter */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900 space-y-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                    Prepopulate Settings
                  </span>
                  
                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="prepopulateType"
                        value="with-data"
                        checked={prepopulateType === 'with-data' && !skuInputText.trim()}
                        disabled={!!skuInputText.trim()}
                        onChange={() => setPrepopulateType('with-data')}
                        className="text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 w-3.5 h-3.5"
                      />
                      <span>With Data</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="prepopulateType"
                        value="without-data"
                        checked={prepopulateType === 'without-data' || !!skuInputText.trim()}
                        onChange={() => setPrepopulateType('without-data')}
                        className="text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 w-3.5 h-3.5"
                      />
                      <span>Without Data {skuInputText.trim() ? '(Forced by SKU list)' : ''}</span>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Specific SKUs (Optional, Comma or Newline Separated)
                    </label>
                    <textarea
                      rows={2}
                      value={skuInputText}
                      onChange={(e) => setSkuInputText(e.target.value)}
                      placeholder="e.g. APR-ACS-FSJ-0005, APR-ACS-FSJ-0002"
                      className="w-full text-xs p-2.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 rounded-xl focus:ring-2 focus:ring-blue-500/25 focus:border-blue-550 outline-none resize-none font-mono"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Select Fields to Edit ({selectedFields.length} of {fields.length})
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={selectAllFields}
                        className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Select All {fieldSearchQuery.trim() ? 'Filtered' : ''}
                      </button>
                      <span className="text-slate-300">|</span>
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
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={fieldSearchQuery}
                      onChange={(e) => setFieldSearchQuery(e.target.value)}
                      placeholder="Search fields (e.g. name, brand, price, hsn)..."
                      className="w-full pl-9 pr-8 py-1.5 text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 rounded-lg focus:ring-2 focus:ring-blue-500/25 focus:border-blue-550 outline-none transition-all"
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

                  {loadingFields ? (
                    <div className="py-8 flex justify-center text-slate-400 text-xs gap-1.5 items-center">
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Loading available fields...</span>
                    </div>
                  ) : filteredFields.length === 0 ? (
                    <div className="py-6 flex flex-col items-center justify-center text-slate-400 text-xs text-center">
                      <Info size={18} className="mb-1 text-slate-300 dark:text-slate-600" />
                      <span>No fields matching &quot;{fieldSearchQuery}&quot;</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-[160px] overflow-y-auto scrollbar-thin pr-1 text-slate-700 dark:text-slate-300">
                      {filteredFields.map((field) => {
                        const isSelected = selectedFields.includes(field);
                        return (
                          <button
                            key={field}
                            type="button"
                            onClick={() => toggleField(field)}
                            className="flex items-center gap-1.5 text-left p-1 hover:bg-slate-50 dark:hover:bg-slate-800 rounded text-[11px] font-medium transition-colors"
                          >
                            {isSelected ? (
                              <CheckSquare size={13} className="text-blue-600 flex-shrink-0" />
                            ) : (
                              <Square size={13} className="text-slate-400 flex-shrink-0" />
                            )}
                            <span className="truncate">{field}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
            </div>
            )}

            {/* Auto-format descriptions toggle (create/edit modes) */}
            {(mode === 'create' || mode === 'edit') && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoFormatDescriptions}
                  onChange={(e) => setAutoFormatDescriptions(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    Auto-format unformatted descriptions &amp; generate HTML before upload
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Converts plain headings &amp; bullet points in <code>longDescription</code> into
                    structured <code>longDescriptionHtml</code> and preserves clean line breaks.
                  </span>
                </div>
              </label>
            )}

            {/* Drag & Drop File Zone */}
            <div
              className={`flex-1 min-h-[180px] border-2 border-dashed rounded-2xl p-6 transition-all flex flex-col items-center justify-center text-center ${
                dragActive
                  ? 'border-blue-500 bg-blue-50/20 dark:bg-blue-950/10'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-950/5'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <label className="cursor-pointer group flex flex-col items-center justify-center space-y-3">
                <div className="p-3 bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-2xl group-hover:scale-110 transition-transform shadow-sm">
                  <Upload size={24} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {selectedFile ? (
                      <span className="text-blue-600 dark:text-blue-400">{selectedFile.name}</span>
                    ) : (
                      <span>
                        Drag & Drop your Excel file here or <span className="text-blue-600 dark:text-blue-400 hover:underline">Browse</span>
                      </span>
                    )}
                  </p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                    Accepts only .xlsx and .xls Excel files.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xls,.xlsx"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setSelectedFile(e.target.files[0]);
                      setUploadCompletion(null);
                    }
                  }}
                />
              </label>

              {/* Upload actions */}
              {selectedFile && (
                <div className="flex items-center gap-3 mt-5">
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 text-xs font-bold rounded-xl transition-all"
                  >
                    Remove File
                  </button>
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={uploading}
                    className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-md"
                  >
                    {uploading ? (
                      <RefreshCw size={13} className="animate-spin" />
                    ) : (
                      <Check size={13} />
                    )}
                    {uploading ? 'Processing...' : 'Submit Import'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Sticky Footer with Prominent Actions */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3 sticky bottom-0 z-10">
          <div className="flex items-center gap-2 text-xs">
            {results && results.filter((x) => !x.success).length > 0 ? (
              <span className="text-red-600 dark:text-red-400 font-semibold flex items-center gap-1.5">
                <AlertCircle size={15} className="flex-shrink-0" />
                <span>
                  <strong>{results.filter((x) => !x.success).length} of {results.length} rows failed</strong> during import.
                </span>
              </span>
            ) : results && results.length > 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                <Check size={15} className="flex-shrink-0" />
                <span>All {results.length} rows imported successfully!</span>
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Supports Excel (.xlsx, .xls) files.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 flex-shrink-0">
            {results && results.filter((x) => !x.success).length > 0 && (
              <button
                type="button"
                onClick={handleDownloadFailedExcel}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md"
              >
                <Download size={14} />
                <span>Download {results.filter((x) => !x.success).length} Failed Products (Excel)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 text-xs font-bold rounded-xl transition-all"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
