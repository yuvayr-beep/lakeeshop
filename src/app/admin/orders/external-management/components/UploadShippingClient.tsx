'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Truck,
  RotateCcw,
  Sparkles,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { externalFulfillmentService } from '@/services/externalFulfillment.service';
import { ExternalNavHeader } from './ExternalNavHeader';
import { ExternalBulkUploadData } from '@/types/externalFulfillment';

interface UploadShippingClientProps {
  flow?: 'supplier' | 'marketplace';
}

export const UploadShippingClient: React.FC<UploadShippingClientProps> = ({ flow }) => {
  const pathname = usePathname();
  const currentFlow = flow || (pathname?.includes('/marketplace') ? 'marketplace' : 'supplier');
  const isMarketplace = currentFlow === 'marketplace';

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<ExternalBulkUploadData | null>(null);

  // Download Sample CSV Template
  const handleDownloadTemplate = () => {
    const headers = ['EXECUTION REF NO', 'COURIER CODE', 'AWB NO'];
    const sampleRows = [
      ['EXE45012', 'DELHIVERY', 'DEL77889911'],
      ['EXE45013', 'BLUEDART', 'BLU99887766'],
      ['EXE45014', 'TRACKON', 'TRK11223344'],
      ['EXE45089', 'AMAZON_LOGISTICS', 'AMZ-MCF-998877'],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...sampleRows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `External_Shipping_AWB_Template.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success('Shipping upload template downloaded!');
  };

  // Submit Bulk Upload
  const handleUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select an Excel or CSV file to upload');
      return;
    }

    setUploading(true);
    try {
      const res = await externalFulfillmentService.uploadShipping(selectedFile);
      setUploadResult(res.data);
      if (res.data.failCount === 0) {
        toast.success(`Successfully updated shipping details for all ${res.data.passCount} executions!`);
      } else {
        toast.info(
          `Processed ${res.data.totalCount}: ${res.data.passCount} passed, ${res.data.failCount} failed.`
        );
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to upload shipping spreadsheet.';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6 w-full pb-16">
      {/* Top Header */}
      <ExternalNavHeader
        mode={isMarketplace ? 'marketplace' : 'supplier'}
        activeMainTab={isMarketplace ? 'upload-manifest' : 'upload-shipping'}
      />

      {/* Main Upload Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="h-5 w-5 text-emerald-600" />
              <span>Bulk Courier Tracking Spreadsheet Upload</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
              Assigns external courier name & AWB number, moves execution status to <strong>AWB_ASSIGNED (Status 5)</strong>, and updates courier-service.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer self-start sm:self-auto"
          >
            <Download size={14} className="text-emerald-600" />
            <span>Download 3-Column CSV Template</span>
          </button>
        </div>

        {/* Drag & Drop Box */}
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
              ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30'
              : 'border-slate-300 dark:border-slate-700 hover:border-emerald-400 bg-slate-50/50 dark:bg-slate-800/50'
          }`}
        >
          <input
            type="file"
            id="shipping-file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                setSelectedFile(e.target.files[0]);
                setUploadResult(null);
              }
            }}
          />
          <label htmlFor="shipping-file" className="cursor-pointer block">
            <FileSpreadsheet className="h-12 w-12 mx-auto text-emerald-600 dark:text-emerald-400 mb-3" />
            {selectedFile ? (
              <div className="space-y-1">
                <span className="font-mono font-bold text-sm text-slate-900 dark:text-white block">
                  {selectedFile.name}
                </span>
                <span className="text-xs text-slate-400 block">
                  ({(selectedFile.size / 1024).toFixed(1)} KB) • Click or drag another file to replace
                </span>
              </div>
            ) : (
              <div className="space-y-1">
                <span className="font-bold text-xs text-slate-700 dark:text-slate-300 block">
                  Drag and drop your shipping spreadsheet here, or <strong className="text-emerald-600 underline">browse files</strong>
                </span>
                <span className="text-[11px] text-slate-400 block">
                  File must contain headers: <code>EXECUTION REF NO</code>, <code>COURIER CODE</code>, <code>AWB NO</code>
                </span>
              </div>
            )}
          </label>
        </div>

        {/* Info Box */}
        <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 rounded-2xl flex items-start gap-2.5 text-xs">
          <Info size={15} className="text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-[11px] text-emerald-950 dark:text-emerald-200 font-medium space-y-1">
            <div>
              <strong>Automated Backend Handling:</strong> The system assigns <code>courierId = 1L</code> (generic External Carrier), preserves your custom <code>COURIER CODE</code> in <code>external_courier_name</code>, sets status to <strong>AWB_ASSIGNED (5)</strong>, and syncs internal invoices in <code>courier-service</code>.
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500">
            {selectedFile ? 'Spreadsheet ready to upload.' : 'Select an Excel or CSV file to continue.'}
          </span>

          <div className="flex items-center gap-2">
            {selectedFile && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setUploadResult(null);
                }}
                className="px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
              >
                Clear File
              </button>
            )}

            <button
              type="button"
              disabled={!selectedFile || uploading}
              onClick={handleUpload}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-emerald-500/20 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing Tracking Numbers...</span>
                </>
              ) : (
                <>
                  <UploadCloud size={15} />
                  <span>Upload Shipping & AWB Numbers</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Results Card */}
      {uploadResult && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>Upload Processing Summary</span>
          </h4>

          {/* Metric Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl">
              <span className="text-[11px] font-bold text-slate-400 block uppercase">Total Rows</span>
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {uploadResult.totalCount}
              </span>
            </div>
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60">
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block uppercase">Assigned</span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {uploadResult.passCount}
              </span>
            </div>
            <div className="p-4 bg-red-50 dark:bg-red-950/40 rounded-2xl border border-red-200/80 dark:border-red-900/60">
              <span className="text-[11px] font-bold text-red-600 dark:text-red-400 block uppercase">Failed</span>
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
  );
};
