'use client';

import React, { useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  PhoneCall,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Trash2,
  RefreshCw,
  Loader2,
  Sparkles,
  Info,
  ShieldCheck,
  Search,
  Copy,
  Check,
  ArrowRight,
  ExternalLink,
  RotateCcw,
  Boxes,
  Truck,
  FileText,
} from 'lucide-react';
import {
  easyrewardzPhoneUploadService,
  PhoneUploadResponse,
  PhoneUploadFailureItem,
} from '@/services/easyrewardzPhoneUpload.service';
import { getActiveUserId } from '@/services/alternateStockAssign.service';
import { toast } from 'sonner';

export default function EasyrewardzPhoneUploadClient() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [resultData, setResultData] = useState<PhoneUploadResponse | null>(null);
  const [lastUploadedFileName, setLastUploadedFileName] = useState<string>('');

  // Client ID configuration (defaults to 24 for EasyRewardz)
  const [clientId, setClientId] = useState<number>(24);

  // Failure search filter & pagination
  const [failureSearchQuery, setFailureSearchQuery] = useState<string>('');
  const [copiedFailed, setCopiedFailed] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Validate and select file (.xlsx or .csv)
  const handleSelectFile = (file: File) => {
    const validExtensions = ['.xlsx', '.csv'];
    const lowerName = file.name.toLowerCase();
    const isValid = validExtensions.some((ext) => lowerName.endsWith(ext));

    if (!isValid) {
      toast.error('Only Excel (.xlsx) or CSV (.csv) files are supported.');
      return;
    }
    setSelectedFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectFile(e.dataTransfer.files[0]);
    }
  };

  // Download official template
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    const toastId = toast.loading('Downloading official EasyRewardz phone template...');
    try {
      await easyrewardzPhoneUploadService.downloadTemplate();
      toast.success('Template downloaded: easyrewardz_phone_upload_template.xlsx', {
        id: toastId,
      });
    } catch (err: any) {
      console.error('Template download error:', err);
      toast.error(
        err.response?.data?.message || err.message || 'Failed to download official template.',
        { id: toastId }
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Submit and upload file
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      toast.error('Please select an Excel or CSV file to upload.');
      return;
    }

    setUploading(true);
    const toastId = toast.loading(`Uploading and processing "${selectedFile.name}"...`);

    try {
      const activeUserId = getActiveUserId();
      const res = await easyrewardzPhoneUploadService.uploadPhoneNumbers(
        selectedFile,
        clientId,
        activeUserId
      );

      setResultData(res);
      setLastUploadedFileName(selectedFile.name);

      if (res.data.failureCount === 0) {
        toast.success(
          `All ${res.data.successCount} orders updated and released successfully!`,
          { id: toastId }
        );
      } else {
        toast.warning(
          `Processed: ${res.data.successCount} succeeded, ${res.data.failureCount} failed.`,
          { id: toastId }
        );
      }
    } catch (err: any) {
      console.error('Upload phone numbers error:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to process EasyRewardz phone numbers upload.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setUploading(false);
    }
  };

  // Reset form
  const handleReset = () => {
    setSelectedFile(null);
    setResultData(null);
    setFailureSearchQuery('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Filtered failures list
  const failuresList = resultData?.data?.failures || [];
  const filteredFailures = useMemo(() => {
    if (!failureSearchQuery.trim()) return failuresList;
    const q = failureSearchQuery.toLowerCase().trim();
    return failuresList.filter((item) => {
      const searchable = [item.clientOrderNo, item.phoneNo, item.reason]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [failuresList, failureSearchQuery]);

  // Copy failed records to clipboard
  const handleCopyFailures = () => {
    if (failuresList.length === 0) return;
    const header = 'Client Order No\tPhone No\tReason';
    const rows = failuresList.map(
      (f) => `${f.clientOrderNo}\t${f.phoneNo}\t${f.reason}`
    );
    navigator.clipboard.writeText([header, ...rows].join('\n'));
    setCopiedFailed(true);
    toast.success(`Copied ${failuresList.length} failed record(s) to clipboard`);
    setTimeout(() => setCopiedFailed(false), 2000);
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto">
      {/* HEADER BANNER */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-600/10 via-indigo-600/5 to-transparent border border-blue-200/70 dark:border-blue-900/40 text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-md shadow-blue-500/20 shrink-0">
            <PhoneCall size={22} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Easy Rewards Phone Number Upload & Re-fulfillment</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                Client ID: {clientId}
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Update real customer phone numbers for EasyRewardz orders that failed external courier delivery. This operation clears hold, preserves physical pack allocation, and moves orders to <span className="font-semibold text-slate-700 dark:text-slate-300">STOCK_ASSIGNED (3)</span> for internal warehouse courier allocation.
            </p>
          </div>
        </div>

        {/* Action Shortcuts */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-md shadow-blue-500/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {downloadingTemplate ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
            <span>Download Official Template</span>
          </button>

          {resultData && (
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Upload Another File</span>
            </button>
          )}
        </div>
      </div>

      {/* STAGE 1: UPLOAD ZONE CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <UploadCloud size={18} className="text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              Upload Customer Phone Numbers (.xlsx / .csv)
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Target Client:
            </span>
            <select
              value={clientId}
              onChange={(e) => setClientId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value={24}>24 - EasyRewardz</option>
              <option value={10}>10 - EasyRewardz (Legacy Ref)</option>
            </select>
          </div>
        </div>

        {/* Template Format Instructions Banner */}
        <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/50 rounded-2xl flex items-start gap-3 text-xs">
          <Info size={16} className="text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <span className="font-bold text-blue-950 dark:text-blue-200 block">
              Header Validation Requirements:
            </span>
            <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
              Your uploaded file must strictly contain the exact set headers:{' '}
              <span className="font-mono font-bold text-blue-700 dark:text-blue-300">
                Client Order No
              </span>{' '}
              and{' '}
              <span className="font-mono font-bold text-blue-700 dark:text-blue-300">
                Phone No
              </span>
              . Phone numbers must be valid 10-digit Indian mobile numbers (starting with 6, 7, 8, or 9). Leading country codes (+91, 91) will be cleaned automatically.
            </p>
          </div>
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-5">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="hidden"
          />

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-3xl p-10 cursor-pointer transition-all text-center space-y-3 ${
              selectedFile
                ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                : 'border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-blue-50/30'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto shadow-xs">
              {uploading ? (
                <Loader2 size={28} className="animate-spin text-blue-600 dark:text-blue-400" />
              ) : (
                <FileSpreadsheet size={28} />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                {selectedFile
                  ? selectedFile.name
                  : 'Click to browse or drag and drop populated Excel or CSV file here'}
              </h3>
              <p className="text-xs text-slate-400">
                Supports <span className="font-semibold text-slate-600 dark:text-slate-300">.xlsx</span> and <span className="font-semibold text-slate-600 dark:text-slate-300">.csv</span> formats
              </p>
            </div>

            {selectedFile && (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-blue-600 text-white rounded-full text-xs font-mono font-bold shadow-xs animate-in fade-in">
                <CheckCircle2 size={14} />
                <span>{selectedFile.name}</span>
                <span className="opacity-80">({formatFileSize(selectedFile.size)})</span>
              </div>
            )}
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              {selectedFile && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 text-slate-400 hover:text-red-500 font-semibold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Remove Selected File</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs px-6 py-2.5 transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {uploading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <PhoneCall size={16} />
                )}
                <span>Upload & Re-fulfill Orders</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* STAGE 2: PROCESSING RESULT & METRICS SUMMARY */}
      {resultData && resultData.data && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-6 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <span>Upload Processing Results</span>
                {lastUploadedFileName && (
                  <span className="text-xs font-mono text-slate-400 font-normal">
                    ({lastUploadedFileName})
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {resultData.message || 'Operation executed successfully.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/admin/orders/courier-assignment"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 hover:bg-blue-100 transition-all cursor-pointer"
              >
                <Truck size={14} />
                <span>Go to Courier Assignment</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>

          {/* Metric Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60 rounded-2xl p-4 text-center">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Rows Processed
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block font-mono">
                {resultData.data.totalRecords}
              </span>
            </div>

            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 text-center">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Successfully Updated & Released
              </span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block font-mono">
                {resultData.data.successCount}
              </span>
            </div>

            <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-2xl p-4 text-center">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Failed / Invalid Rows
              </span>
              <span className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 block font-mono">
                {resultData.data.failureCount}
              </span>
            </div>
          </div>

          {/* Re-fulfillment State Guarantee Details */}
          <div className="bg-slate-50/70 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
              <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
              <span>Automated State Transitions Applied to Successful Orders:</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                <span>Phone updated on parent & execution</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                <span>Operational HOLD removed (is_hold = false)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                <span>Status set to STOCK_ASSIGNED (3)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                <span>Physical stock & packRefNo preserved</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                <span>External AWB preserved for client billing</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                <span>Timeline audit logged (COURIER_RELEASED)</span>
              </div>
            </div>
          </div>

          {/* FAILURES BREAKDOWN TABLE */}
          {failuresList.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <XCircle size={16} className="text-rose-500" />
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                    Failed Records Breakdown ({failuresList.length})
                  </h4>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative w-48 sm:w-64">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filter failed orders..."
                      value={failureSearchQuery}
                      onChange={(e) => setFailureSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-2.5 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white transition-all focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyFailures}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition-all cursor-pointer shadow-2xs"
                  >
                    {copiedFailed ? (
                      <Check size={13} className="text-emerald-500" />
                    ) : (
                      <Copy size={13} />
                    )}
                    <span>Copy Failures</span>
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-rose-50/70 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 font-bold uppercase tracking-wider text-[10px] sticky top-0 z-10 border-b border-rose-200 dark:border-rose-900/60">
                      <tr>
                        <th className="py-2 px-3 w-12 text-center">#</th>
                        <th className="py-2 px-3">Client Order No</th>
                        <th className="py-2 px-3">Phone No Submitted</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Failure Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredFailures.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            No failed records match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredFailures.map((item, idx) => (
                          <tr
                            key={`${item.clientOrderNo}-${idx}`}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                              {item.clientOrderNo || 'N/A'}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                              {item.phoneNo || 'Empty'}
                            </td>
                            <td className="py-2 px-3">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                                <XCircle size={10} /> FAIL
                              </span>
                            </td>
                            <td className="py-2 px-3 text-rose-600 dark:text-rose-400 font-medium">
                              {item.reason}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
