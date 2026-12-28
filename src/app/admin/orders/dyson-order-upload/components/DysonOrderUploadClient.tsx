'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  UploadCloud,
  Download,
  FileSpreadsheet,
  Search,
  RefreshCw,
  Printer,
  Link2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
  Info,
  CheckSquare,
  Square,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { dysonClaimService, extractDysonErrorMessage } from '@/services/dysonClaim.service';
import type { DysonClaimRecord, DysonClaimUploadResponseData } from '@/types/dysonClaim';
import MapDysonOrderModal from './MapDysonOrderModal';

const TEMPLATE_COLUMNS = [
  'Invoice No',
  'Invoice Date',
  'Software Code',
  'Product',
  'Quantity',
  'Price (Ex.GST) Each',
  'Tax Rate',
  'Price Inc GST-Each',
  'Taxable Amt',
  'Tax Amount',
  'Serial No',
];

function formatCurrency(val?: number | null): string {
  if (val === undefined || val === null || Number.isNaN(Number(val))) return '₹0.00';
  return `₹${Number(val).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function isRowMapped(row: DysonClaimRecord): boolean {
  return Boolean(row.executionId || row.orderRefNo || row.packRefNo || row.awbNumber);
}

export default function DysonOrderUploadClient() {
  // Upload & Template states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [uploadSummary, setUploadSummary] = useState<DysonClaimUploadResponseData | null>(null);
  const [showColumnsHint, setShowColumnsHint] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filter states
  const [invNoFilter, setInvNoFilter] = useState<string>('');
  const [serialNoFilter, setSerialNoFilter] = useState<string>('');
  const [prodCodeFilter, setProdCodeFilter] = useState<string>('');
  const [mappedFilter, setMappedFilter] = useState<'ALL' | 'MAPPED' | 'UNMAPPED'>('ALL');
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(50);

  // Data states
  const [records, setRecords] = useState<DysonClaimRecord[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [printingIds, setPrintingIds] = useState<boolean>(false);
  const [printingSingleId, setPrintingSingleId] = useState<number | null>(null);

  // Mapping Modal
  const [mappingRecord, setMappingRecord] = useState<DysonClaimRecord | null>(null);

  const fetchClaims = useCallback(
    async (targetPage = page) => {
      setLoadingList(true);
      try {
        const mappedParam =
          mappedFilter === 'MAPPED' ? true : mappedFilter === 'UNMAPPED' ? false : undefined;

        const data = await dysonClaimService.listClaims({
          invNo: invNoFilter,
          serialNo: serialNoFilter,
          prodCode: prodCodeFilter,
          mapped: mappedParam,
          page: targetPage,
          size: pageSize,
        });

        setRecords(data);
        setSelectedIds((prev) =>
          prev.filter((id) => {
            const match = data.find((r) => r.id === id);
            return Boolean(match && isRowMapped(match));
          })
        );
      } catch (err: unknown) {
        toast.error(extractDysonErrorMessage(err, 'Failed to load Dyson claim records'));
      } finally {
        setLoadingList(false);
      }
    },
    [invNoFilter, serialNoFilter, prodCodeFilter, mappedFilter, page, pageSize]
  );

  useEffect(() => {
    fetchClaims(page);
  }, [fetchClaims, page]);

  const mappedRecordsOnPage = useMemo(() => records.filter((r) => isRowMapped(r)), [records]);

  const unmappedCountOnPage = records.length - mappedRecordsOnPage.length;

  const allMappedSelected =
    mappedRecordsOnPage.length > 0 && mappedRecordsOnPage.every((r) => selectedIds.includes(r.id));

  // File Selection Handlers
  const handleSelectFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Please select a valid .xlsx Excel file matching the Dyson template.');
      return;
    }
    setSelectedFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      handleSelectFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.[0]) {
      handleSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    const toastId = toast.loading('Downloading Dyson upload template...');
    try {
      await dysonClaimService.downloadTemplate();
      toast.success('Template downloaded: dyson_upload_template.xlsx', { id: toastId });
    } catch (err: unknown) {
      toast.error(extractDysonErrorMessage(err, 'Failed to download template'), {
        id: toastId,
      });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleUploadExcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select a Dyson claim .xlsx file first.');
      return;
    }

    setUploading(true);
    const toastId = toast.loading(`Uploading "${selectedFile.name}"...`);
    try {
      const res = await dysonClaimService.uploadExcel(selectedFile);
      if (res?.success === false) {
        throw new Error(res.message || 'Upload failed');
      }
      setUploadSummary(res.data);
      toast.success(
        res?.message ||
          `Uploaded ${res?.data?.uploadedCount ?? 0} Dyson claim record(s) (Upload #${res?.data?.uploadId ?? ''})`,
        { id: toastId }
      );
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setPage(0);
      await fetchClaims(0);
    } catch (err: unknown) {
      toast.error(extractDysonErrorMessage(err, 'Failed to upload Dyson claim Excel'), {
        id: toastId,
      });
    } finally {
      setUploading(false);
    }
  };

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 0) {
      setPage(0);
    } else {
      fetchClaims(0);
    }
  };

  const handleResetFilters = () => {
    setInvNoFilter('');
    setSerialNoFilter('');
    setProdCodeFilter('');
    setMappedFilter('ALL');
    setPage(0);
  };

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllMapped = () => {
    if (allMappedSelected) {
      const pageMappedIds = new Set(mappedRecordsOnPage.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !pageMappedIds.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...mappedRecordsOnPage.map((r) => r.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleBatchPrint1x1 = async (downloadOnly = false) => {
    if (selectedIds.length === 0) {
      toast.error('Select at least one mapped Dyson claim row to print.');
      return;
    }

    setPrintingIds(true);
    const toastId = toast.loading(
      `Generating 1x1 Supplier Claim PDF for ${selectedIds.length} record(s)...`
    );
    try {
      const result = await dysonClaimService.print1x1Pdf(selectedIds, { downloadOnly });
      toast.success(
        `${downloadOnly ? 'Downloaded' : 'Generated'} ${result.fileName} (${Math.max(1, Math.round(result.sizeBytes / 1024))} KB)`,
        { id: toastId }
      );
    } catch (err: unknown) {
      toast.error(extractDysonErrorMessage(err, 'Failed to generate 1x1 Supplier Claim PDF'), {
        id: toastId,
      });
    } finally {
      setPrintingIds(false);
    }
  };

  const handleSinglePrint1x1 = async (record: DysonClaimRecord) => {
    if (!isRowMapped(record)) {
      toast.error('Map this Dyson claim row to an order before printing.');
      return;
    }

    setPrintingSingleId(record.id);
    const toastId = toast.loading(`Generating 1x1 Claim PDF for ${record.invNo}...`);
    try {
      const result = await dysonClaimService.print1x1Pdf([record.id]);
      toast.success(`Generated ${result.fileName}`, { id: toastId });
    } catch (err: unknown) {
      toast.error(extractDysonErrorMessage(err, 'Failed to generate 1x1 Claim PDF'), {
        id: toastId,
      });
    } finally {
      setPrintingSingleId(null);
    }
  };

  const handleRowMapped = (updated: DysonClaimRecord) => {
    setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  return (
    <div className="space-y-4">
      {/* Top Upload & Template Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UploadCloud className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Upload Dyson Supplier Discount-Claim Excel
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Download the standard 11-column template, upload Dyson claim `.xlsx`, map rows to
              orders/AWBs, and print 1x1 Tax Invoice PDFs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowColumnsHint((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <Info className="h-3.5 w-3.5 text-blue-500" />
              Excel Columns (11)
              {showColumnsHint ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors disabled:opacity-50"
            >
              {downloadingTemplate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Download Template
            </button>
          </div>
        </div>

        {showColumnsHint && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-3">
            <div className="text-[11px] font-semibold text-blue-800 dark:text-blue-300 mb-2">
              Required Columns in Sheet1 (`dyson_upload_template.xlsx`) — Invoice Date formats:
              dd-MM-yyyy, yyyy-MM-dd, or dd/MM/yyyy
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_COLUMNS.map((col, idx) => (
                <span
                  key={col}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-blue-200/80 dark:border-slate-700"
                >
                  <span className="text-blue-600 dark:text-blue-400 font-bold">{idx + 1}.</span>
                  {col}
                </span>
              ))}
            </div>
          </div>
        )}

        <form
          onSubmit={handleUploadExcel}
          className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3"
        >
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center flex-shrink-0">
                <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="min-w-0">
                {selectedFile ? (
                  <>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {selectedFile.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {(selectedFile.size / 1024).toFixed(1)} KB • Ready to upload
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Click to browse or drag & drop Dyson `.xlsx` file here
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Only `.xlsx` workbooks matching `dyson_upload_template.xlsx`
                    </div>
                  </>
                )}
              </div>
            </div>

            {selectedFile && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                title="Clear selected file"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4" />
                Upload Dyson Excel
              </>
            )}
          </button>
        </form>

        {/* Last Upload Result Banner */}
        {uploadSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>
                <strong>Upload #{uploadSummary.uploadId}</strong> completed: inserted{' '}
                <strong>{uploadSummary.uploadedCount}</strong> record(s). Map each unmapped row
                below to an order before printing 1x1 PDF.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setUploadSummary(null)}
              className="p-1 rounded-md text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Filters & Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Filter Bar */}
        <form
          onSubmit={handleApplyFilters}
          className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Invoice No
              </label>
              <input
                type="text"
                value={invNoFilter}
                onChange={(e) => setInvNoFilter(e.target.value)}
                placeholder="e.g. C190239169"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Serial No
              </label>
              <input
                type="text"
                value={serialNoFilter}
                onChange={(e) => setSerialNoFilter(e.target.value)}
                placeholder="e.g. 4TB-IN-UMA0117A"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Software / Product Code
              </label>
              <input
                type="text"
                value={prodCodeFilter}
                onChange={(e) => setProdCodeFilter(e.target.value)}
                placeholder="e.g. HBC-BUC-HST-0100"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Mapping Status
              </label>
              <select
                value={mappedFilter}
                onChange={(e) => {
                  setMappedFilter(e.target.value as 'ALL' | 'MAPPED' | 'UNMAPPED');
                  setPage(0);
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                <option value="ALL">All Records</option>
                <option value="UNMAPPED">Unmapped Only</option>
                <option value="MAPPED">Mapped Only</option>
              </select>
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={loadingList}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-slate-800 dark:bg-blue-600 hover:bg-slate-900 dark:hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" />
                Search
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                title="Reset filters"
                className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => fetchClaims(page)}
                disabled={loadingList}
                title="Refresh list"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Batch Selection & Print Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                Loaded: {records.length}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold">
                Mapped: {mappedRecordsOnPage.length}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold">
                Unmapped: {unmappedCountOnPage}
              </span>

              {mappedRecordsOnPage.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllMapped}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                >
                  {allMappedSelected ? (
                    <>
                      <CheckSquare className="h-3.5 w-3.5" />
                      Unselect All Mapped
                    </>
                  ) : (
                    <>
                      <Square className="h-3.5 w-3.5" />
                      Select All Mapped ({mappedRecordsOnPage.length})
                    </>
                  )}
                </button>
              )}

              {selectedIds.length > 0 && (
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {selectedIds.length} row(s) selected
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBatchPrint1x1(false)}
                disabled={printingIds || selectedIds.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {printingIds ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" />
                )}
                Print 1x1 PDF {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
              </button>

              <button
                type="button"
                onClick={() => handleBatchPrint1x1(true)}
                disabled={printingIds || selectedIds.length === 0}
                title="Download 1x1 Supplier Claim PDF"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </button>
            </div>
          </div>
        </form>

        {/* Records Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-3 w-10 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllMapped}
                    disabled={mappedRecordsOnPage.length === 0}
                    title="Select all mapped rows on current page"
                    className="inline-flex items-center justify-center text-slate-500 dark:text-slate-300 disabled:opacity-30"
                  >
                    {allMappedSelected ? (
                      <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Claim ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Dyson Invoice</th>
                <th className="py-2.5 px-3">Product & Serial No</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Qty / Unit (Ex.GST)</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Tax / Taxable / Total</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Order Mapping</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {loadingList ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                    Loading Dyson claim records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <FileSpreadsheet className="h-8 w-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    No Dyson claim records found. Upload a template Excel or adjust filters.
                  </td>
                </tr>
              ) : (
                records.map((row) => {
                  const mapped = isRowMapped(row);
                  const isChecked = selectedIds.includes(row.id);
                  const totalAmt = Number(row.taxable || 0) + Number(row.taxAmount || 0);

                  return (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors ${
                        isChecked ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={!mapped}
                          onChange={() => toggleSelectRow(row.id)}
                          title={
                            mapped
                              ? 'Select row for 1x1 batch print'
                              : 'Map row to an order before printing 1x1 PDF'
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:opacity-35 disabled:cursor-not-allowed"
                        />
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap align-top">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          #{row.id}
                        </div>
                        {row.uploadId !== null && row.uploadId !== undefined && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Upload #{row.uploadId}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap align-top">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.invNo || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Date: {row.invDt || '—'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top min-w-[230px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                          {row.prodName || '—'}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                            {row.prodCode || '—'}
                          </span>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            S/N: {row.serialNo || '—'}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap text-right align-top">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Qty: {row.qty ?? 0}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Ex.GST: {formatCurrency(row.eachPrice)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Inc.GST: {formatCurrency(row.eachPriceInclTax)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap text-right align-top">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(totalAmt)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Taxable: {formatCurrency(row.taxable)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          GST {row.taxRate ?? 0}%: {formatCurrency(row.taxAmount)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top min-w-[180px]">
                        {mapped ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              Mapped
                            </span>
                            <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5">
                              {row.orderRefNo && (
                                <div>
                                  Order:{' '}
                                  <span className="font-mono font-semibold">{row.orderRefNo}</span>
                                </div>
                              )}
                              {row.awbNumber && (
                                <div>
                                  AWB:{' '}
                                  <span className="font-mono font-semibold">{row.awbNumber}</span>
                                </div>
                              )}
                              {row.packRefNo && (
                                <div>
                                  Pack: <span className="font-mono">{row.packRefNo}</span>
                                </div>
                              )}
                              {row.executionId && (
                                <div className="text-slate-500 dark:text-slate-400">
                                  Exec ID: <span className="font-mono">{row.executionId}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                            <AlertCircle className="h-3 w-3" />
                            Unmapped
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMappingRecord(row)}
                            title={mapped ? 'Update Order Mapping' : 'Map Row to Order'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                              mapped
                                ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                                : 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'
                            }`}
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            {mapped ? 'Re-Map' : 'Map Order'}
                          </button>

                          {mapped && (
                            <button
                              type="button"
                              onClick={() => handleSinglePrint1x1(row)}
                              disabled={printingSingleId === row.id}
                              title="Print 1x1 Supplier Claim PDF"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
                            >
                              {printingSingleId === row.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Printer className="h-3.5 w-3.5" />
                              )}
                              Print 1x1
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs">
          <div className="text-slate-600 dark:text-slate-300">
            Showing page <strong>{page + 1}</strong> ({records.length} record
            {records.length === 1 ? '' : 's'})
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Rows:
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(0);
                }}
                className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value={20}>20 rows</option>
                <option value={50}>50 rows</option>
                <option value={100}>100 rows</option>
                <option value={200}>200 rows</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0 || loadingList}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="px-2 font-semibold text-slate-700 dark:text-slate-200">
                Page {page + 1}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={records.length < pageSize || loadingList}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Order Mapping Modal */}
      <MapDysonOrderModal
        open={Boolean(mappingRecord)}
        record={mappingRecord}
        onClose={() => setMappingRecord(null)}
        onMapped={handleRowMapped}
      />
    </div>
  );
}
