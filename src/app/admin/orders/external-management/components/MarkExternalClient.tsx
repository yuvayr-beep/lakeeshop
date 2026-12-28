'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  FileCheck2,
  UploadCloud,
  FileSpreadsheet,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Truck,
  Store,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { externalFulfillmentService } from '@/services/externalFulfillment.service';
import { ExternalNavHeader } from './ExternalNavHeader';
import {
  ExternalFulfillmentType,
  FulfillmentSource,
  ExternalBulkUploadData,
} from '@/types/externalFulfillment';

interface MarkExternalClientProps {
  flow?: 'supplier' | 'marketplace';
}

export const MarkExternalClient: React.FC<MarkExternalClientProps> = ({ flow }) => {
  const pathname = usePathname();
  const currentFlow = flow || (pathname?.includes('/marketplace') ? 'marketplace' : 'supplier');
  const isSupplier = currentFlow === 'supplier';

  const [activeMode, setActiveMode] = useState<'bulk' | 'single'>('single');

  // Single Form States
  const [executionIdInput, setExecutionIdInput] = useState<string>('');
  const [fulfillmentSource, setFulfillmentSource] = useState<number>(
    isSupplier ? FulfillmentSource.EXTERNAL_VENDOR : FulfillmentSource.AMAZON
  );
  const [carrierCode, setCarrierCode] = useState<string>('');
  const [awbNumber, setAwbNumber] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [singleSubmitting, setSingleSubmitting] = useState<boolean>(false);

  // Bulk Upload States
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<ExternalBulkUploadData | null>(null);

  // Submit Single Form
  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanId = executionIdInput.trim();
    if (!cleanId) {
      toast.error('Please enter an Order Ref, Execution Ref, or Execution ID');
      return;
    }

    setSingleSubmitting(true);
    try {
      const { resolved, errors: resolveErrors } =
        await externalFulfillmentService.resolveExecutionIds([cleanId]);
      if (resolveErrors.length > 0 || resolved.length === 0) {
        toast.error(resolveErrors[0]?.message || `Execution not found for "${cleanId}"`);
        return;
      }

      for (const target of resolved) {
        const res = await externalFulfillmentService.markExecutionExternal(target.executionId, {
          externalFulfillmentType: isSupplier
            ? ExternalFulfillmentType.EXTERNAL_SUPPLIER
            : ExternalFulfillmentType.ECOMMERCE_DIRECT,
          fulfillmentSource: isSupplier ? FulfillmentSource.EXTERNAL_VENDOR : fulfillmentSource,
          courierId: 1,
          externalCourierName: !isSupplier && carrierCode.trim() ? carrierCode.trim() : undefined,
          awbNumber: !isSupplier && awbNumber.trim() ? awbNumber.trim() : undefined,
          remarks: remarks.trim() || undefined,
        });

        if (resolved.length === 1) {
          toast.success(
            res?.message ||
              `Execution ${target.executionRefNo} (#${target.executionId}) marked as ${
                isSupplier ? 'External Supply' : 'Marketplace Direct'
              } successfully!`
          );
        }
      }

      if (resolved.length > 1) {
        toast.success(
          `Marked ${resolved.length} executions for "${cleanId}" as ${
            isSupplier ? 'External Supply' : 'Marketplace Direct'
          } successfully!`
        );
      }

      setExecutionIdInput('');
      setCarrierCode('');
      setAwbNumber('');
      setRemarks('');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to convert execution.';
      toast.error(msg);
    } finally {
      setSingleSubmitting(false);
    }
  };

  // Download Sample Template for Upload-Mark
  const handleDownloadTemplate = () => {
    let headers: string[];
    let sampleRows: string[][];

    if (isSupplier) {
      headers = ['EXECUTION REF NO', 'FULFILLMENT SOURCE', 'EXTERNAL FULFILLMENT TYPE', 'REMARKS'];
      sampleRows = [
        ['EXE130381', 'EXTERNAL_VENDOR', '1', 'Assigned to Kent RO for drop-ship'],
        ['EXE130382', 'EXTERNAL_VENDOR', '1', 'Prestige induction cooktop order'],
        ['EXE130383', 'EXTERNAL_VENDOR', '1', 'Direct vendor dispatch'],
      ];
    } else {
      headers = [
        'EXECUTION REF NO',
        'FULFILLMENT SOURCE',
        'EXTERNAL FULFILLMENT TYPE',
        'COURIER CODE',
        'AWB NO',
        'REMARKS',
      ];
      sampleRows = [
        ['EXE45089', 'AMAZON', '2', 'DELHIVERY', 'AMZ-MCF-998877', 'Amazon MCF Order'],
        ['EXE45090', 'FLIPKART', '2', 'EKART', 'FMPC112233', 'Flipkart Direct'],
      ];
    }

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...sampleRows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      isSupplier ? 'sample_external_supplier_orders.csv' : 'sample_marketplace_direct_orders.csv'
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Downloaded sample CSV template');
  };

  // Handle Bulk Upload
  const handleBulkUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select an Excel or CSV file to upload');
      return;
    }

    setUploading(true);
    try {
      const res = await externalFulfillmentService.uploadMarkExternal(selectedFile);
      setUploadResult(res.data);
      if (res.data.failCount === 0) {
        toast.success(`Successfully converted all ${res.data.passCount} executions!`);
      } else {
        toast.info(
          `Processed ${res.data.totalCount}: ${res.data.passCount} passed, ${res.data.failCount} failed.`
        );
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to upload spreadsheet.';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6 w-full pb-16">
      {/* Top Header */}
      <ExternalNavHeader
        mode={isSupplier ? 'supplier' : 'marketplace'}
        activeMainTab={isSupplier ? 'mark' : 'mark-marketplace'}
      />

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs">
        <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
          <button
            type="button"
            onClick={() => setActiveMode('single')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeMode === 'single'
                ? isSupplier
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileCheck2 size={16} />
            <span>Single Order Conversion</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMode('bulk')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeMode === 'bulk'
                ? isSupplier
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UploadCloud size={16} />
            <span>Bulk Upload Spreadsheet (/upload-mark)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
        >
          <Download size={14} className="text-emerald-600" />
          <span>Download Sample CSV Template</span>
        </button>
      </div>

      {/* SINGLE CONVERT MODE */}
      {activeMode === 'single' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-xs max-w-2xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <div
              className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center font-bold shadow-md ${
                isSupplier ? 'bg-blue-600 shadow-blue-500/20' : 'bg-amber-600 shadow-amber-500/20'
              }`}
            >
              {isSupplier ? <Truck size={20} /> : <Store size={20} />}
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isSupplier ? 'Mark Order for External Supply' : 'Mark Order as Marketplace Direct'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {isSupplier
                  ? 'Directly assign execution to external supplier drop-ship flow'
                  : 'Directly assign execution to Amazon MCF or Flipkart Direct network'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSingleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Execution ID or Reference Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={executionIdInput}
                onChange={(e) => setExecutionIdInput(e.target.value)}
                placeholder={isSupplier ? 'e.g. 130381 or EXE130381-P1' : 'e.g. 130389 or EXE45089'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Only orders in <strong>ACCEPTED (Status 2)</strong> or unfulfilled pre-orders can be
                converted.
              </span>
            </div>

            {/* Marketplace Source (Only in Marketplace Direct flow) */}
            {!isSupplier && (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Marketplace Source
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFulfillmentSource(FulfillmentSource.AMAZON)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                      fulfillmentSource === FulfillmentSource.AMAZON
                        ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/10 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                    <span>Amazon MCF (Source 3)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFulfillmentSource(FulfillmentSource.FLIPKART)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                      fulfillmentSource === FulfillmentSource.FLIPKART
                        ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/10 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                    <span>Flipkart Direct (Source 4)</span>
                  </button>
                </div>
              </div>
            )}

            {/* Carrier & AWB (Only in Marketplace Direct flow) */}
            {!isSupplier && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Carrier Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={carrierCode}
                    onChange={(e) => setCarrierCode(e.target.value)}
                    placeholder="e.g. DELHIVERY"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono focus:ring-1 focus:ring-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    AWB Tracking No (Optional)
                  </label>
                  <input
                    type="text"
                    value={awbNumber}
                    onChange={(e) => setAwbNumber(e.target.value)}
                    placeholder="e.g. AMZ-MCF-998877"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono focus:ring-1 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>
            )}

            {/* Remarks (On both flows) */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Remarks (Optional)
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  isSupplier
                    ? 'e.g. Assigned to Supplier XYZ for direct dispatch'
                    : 'e.g. Dispatched via Amazon MCF network'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div
              className={`p-3 rounded-xl text-[11px] flex items-start gap-2 ${
                isSupplier
                  ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 border border-blue-100 dark:border-blue-900/50'
                  : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-100 dark:border-amber-900/50'
              }`}
            >
              <Info size={14} className="shrink-0 mt-0.5" />
              <span>
                {isSupplier
                  ? 'Assigns packRefNo and moves the order to Pending Supplier Dispatch for PO email.'
                  : 'If AWB tracking is provided, order moves directly to Active Shipments.'}
              </span>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={singleSubmitting || !executionIdInput.trim()}
                className={`inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-white font-bold transition-all shadow-md active:scale-95 cursor-pointer disabled:opacity-50 ${
                  isSupplier
                    ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                    : 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                }`}
              >
                {singleSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Converting...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} />
                    <span>{isSupplier ? 'Mark External Supply' : 'Mark Marketplace Direct'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BULK UPLOAD MODE */}
      {activeMode === 'bulk' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-1 flex items-center gap-2">
              <UploadCloud
                className={`h-5 w-5 ${isSupplier ? 'text-blue-600' : 'text-amber-600'}`}
              />
              <span>
                Upload {isSupplier ? 'External Supplier' : 'Marketplace Direct'} Spreadsheet
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 font-medium">
              Upload an <code>.xlsx</code> or <code>.csv</code> file to convert multiple orders in
              bulk.
            </p>

            {/* Drag & Drop Area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                  setSelectedFile(e.dataTransfer.files[0]);
                  setUploadResult(null);
                }
              }}
              className={`border-2 border-dashed rounded-3xl p-8 text-center transition-all cursor-pointer ${
                isDragging
                  ? isSupplier
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                    : 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30'
                  : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 bg-slate-50/50 dark:bg-slate-800/50'
              }`}
            >
              <input
                type="file"
                id="bulk-mark-file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setSelectedFile(e.target.files[0]);
                    setUploadResult(null);
                  }
                }}
              />
              <label htmlFor="bulk-mark-file" className="cursor-pointer block">
                <FileSpreadsheet
                  className={`h-12 w-12 mx-auto mb-3 ${
                    isSupplier
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                {selectedFile ? (
                  <div className="space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-sm">
                      {selectedFile.name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {(selectedFile.size / 1024).toFixed(1)} KB — Click to change file
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300 block text-xs">
                      Drag & Drop your manifest file here, or{' '}
                      <span
                        className={
                          isSupplier ? 'text-blue-600 underline' : 'text-amber-600 underline'
                        }
                      >
                        browse
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-400">Supports .xlsx, .xls, .csv</span>
                  </div>
                )}
              </label>
            </div>

            {/* Upload Button */}
            <div className="mt-4 flex items-center justify-end gap-3">
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setUploadResult(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900"
                >
                  Clear File
                </button>
              )}
              <button
                type="button"
                onClick={handleBulkUpload}
                disabled={!selectedFile || uploading}
                className={`inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                  isSupplier
                    ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                    : 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                }`}
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Uploading & Converting...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Start Bulk Conversion</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Results Summary */}
          {uploadResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Upload Processing Results</span>
              </h4>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">
                    Total
                  </span>
                  <span className="text-2xl font-black text-slate-900 dark:text-white">
                    {uploadResult.totalCount}
                  </span>
                </div>
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60">
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block uppercase">
                    Passed
                  </span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {uploadResult.passCount}
                  </span>
                </div>
                <div className="p-4 bg-red-50 dark:bg-red-950/40 rounded-2xl border border-red-200/80 dark:border-red-900/60">
                  <span className="text-[11px] font-bold text-red-600 dark:text-red-400 block uppercase">
                    Failed
                  </span>
                  <span className="text-2xl font-black text-red-600 dark:text-red-400">
                    {uploadResult.failCount}
                  </span>
                </div>
              </div>

              {/* Errors List */}
              {uploadResult.errors && uploadResult.errors.length > 0 && (
                <div className="p-4 bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-2xl space-y-2">
                  <span className="text-xs font-bold text-red-700 dark:text-red-300 block">
                    Validation Errors ({uploadResult.errors.length}):
                  </span>
                  <ul className="text-xs font-mono text-red-600 dark:text-red-400 space-y-1 max-h-48 overflow-y-auto">
                    {uploadResult.errors.map((err, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span>•</span>
                        <span>{err}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
