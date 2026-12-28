'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UploadCloud,
  FileText,
  AlertTriangle,
  Building2,
  Hash,
  Calendar,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { InvoiceGroupUploadResponse } from '@/types/invoiceGroup';
import { invoiceGroupService } from '@/services/invoiceGroup.service';

interface InvoiceGroupUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function InvoiceGroupUploadModal({
  isOpen,
  onClose,
  onSuccess,
}: InvoiceGroupUploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<InvoiceGroupUploadResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form Reset / Refresh Handler
  const resetForm = useCallback(() => {
    setSelectedFile(null);
    setFileName('');
    setUploading(false);
    setDownloadingTemplate(false);
    setDragActive(false);
    setUploadResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen, resetForm]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  // Template Download Handler
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    const toastId = toast.loading('Downloading Invoice Group Excel Template...');

    try {
      const data = await invoiceGroupService.downloadTemplate();
      const blob = new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'invoice_groups_template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success('Template downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Failed to download invoice group template:', err);
      const errMsg = err.response?.data?.message || 'Failed to download template. Please try again.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Drag and Drop Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      validateAndSetFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      validateAndSetFile(file);
    }
  };

  const validateAndSetFile = (file: File) => {
    const validExtensions = ['.xlsx', '.xls'];
    const hasValidExt = validExtensions.some((ext) => file.name.toLowerCase().endsWith(ext));

    if (!hasValidExt) {
      toast.error('Invalid file format. Please upload an Excel (.xlsx or .xls) file.');
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    setUploadResult(null);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Upload Submission Handler
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      toast.error('Please select an Excel file to upload.');
      return;
    }

    setUploading(true);
    const toastId = toast.loading('Uploading and processing invoice groups file...');

    try {
      const res = await invoiceGroupService.uploadInvoiceGroupExcel(selectedFile);
      setUploadResult(res);

      const passCount = res?.passCount ?? 0;
      const failCount = res?.failCount ?? 0;
      const totalCount = res?.totalOrderCount ?? passCount + failCount;

      if (failCount > 0) {
        toast.warning(
          `Upload completed with warnings: ${passCount} passed, ${failCount} failed.`,
          { id: toastId }
        );
      } else {
        toast.success(
          `Successfully processed ${passCount || totalCount} invoice group record(s)!`,
          { id: toastId }
        );
      }

      // Notify parent to refresh groups list
      onSuccess();
    } catch (err: any) {
      console.error('Invoice group upload error:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to upload invoice groups Excel file. Please verify column formats.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden space-y-0 animate-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Bulk Excel Upload
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Import invoice group mappings via spreadsheet template
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={resetForm}
              title="Reset Form"
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 text-xs">
          
          {/* Template Download Card */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50">
            <div className="space-y-0.5 pr-2">
              <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <FileText size={15} className="text-blue-600 dark:text-blue-400" />
                <span>Need standard template?</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Download the official sample Excel file formatted for invoice groups upload
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-2xs whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {downloadingTemplate ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Downloading...</span>
                </>
              ) : (
                <>
                  <Download size={13} />
                  <span>Download Template</span>
                </>
              )}
            </button>
          </div>

          {/* Upload Result Summary View (After upload) */}
          {uploadResult ? (
            <div className="space-y-4 p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 animate-in fade-in duration-200">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      Upload Batch Processed Successfully
                    </h4>
                    <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80">
                      File <span className="font-mono font-bold">{uploadResult.orderFileName || fileName}</span> has been ingested.
                    </p>
                  </div>
                </div>
              </div>

              {/* Summary Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Total Count</span>
                  <p className="text-lg font-extrabold text-slate-800 dark:text-white mt-0.5">
                    {uploadResult.totalOrderCount ?? (uploadResult.passCount ?? 0) + (uploadResult.failCount ?? 0)}
                  </p>
                </div>

                <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-emerald-200 dark:border-emerald-900/40 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">Passed</span>
                  <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {uploadResult.passCount ?? 0}
                  </p>
                </div>

                <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/40 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold text-rose-500">Failed</span>
                  <p className="text-lg font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                    {uploadResult.failCount ?? 0}
                  </p>
                </div>

                <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-900/40 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold text-amber-500">Warnings</span>
                  <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                    {uploadResult.warningCount ?? 0}
                  </p>
                </div>
              </div>

              {/* Batch Metadata Details */}
              <div className="bg-white/80 dark:bg-slate-900/80 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 font-medium">
                {uploadResult.batchNo && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Hash size={13} />
                      Batch Number:
                    </span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {uploadResult.batchNo} {uploadResult.batchId ? `(#${uploadResult.batchId})` : ''}
                    </span>
                  </div>
                )}

                {(uploadResult.clientName || uploadResult.clientCode) && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Building2 size={13} />
                      Client:
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {uploadResult.clientName || uploadResult.clientCode}
                      {uploadResult.businessUnitName && ` - ${uploadResult.businessUnitName}`}
                    </span>
                  </div>
                )}

                {uploadResult.uploadedAt && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Calendar size={13} />
                      Uploaded At:
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {new Date(uploadResult.uploadedAt).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  Upload Another File
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-sm cursor-pointer"
                >
                  Done & Close
                </button>
              </div>
            </div>
          ) : (
            /* File Upload Form */
            <form onSubmit={handleUploadSubmit} className="space-y-5">
              
              {/* Dropzone Box */}
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-3xl p-8 text-center transition-all cursor-pointer ${
                  dragActive
                    ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 scale-[1.01]'
                    : selectedFile
                    ? 'border-emerald-500/80 bg-emerald-50/20 dark:bg-emerald-950/10'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="w-14 h-14 rounded-2xl bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3 shadow-xs">
                  <UploadCloud size={28} className={dragActive ? 'animate-bounce' : ''} />
                </div>

                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  {dragActive ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                      Drop your Excel file here...
                    </span>
                  ) : selectedFile ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {fileName}
                    </span>
                  ) : (
                    <span>
                      Drag & Drop Excel file here, or{' '}
                      <span className="text-emerald-600 dark:text-emerald-400 underline">
                        click to browse
                      </span>
                    </span>
                  )}
                </p>

                <p className="text-[11px] text-slate-400 mt-1 mb-4">
                  Supports Microsoft Excel (.xlsx, .xls) files up to 20MB
                </p>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow transition-colors"
                >
                  <FileSpreadsheet size={15} />
                  <span>Select Excel File</span>
                </button>

                {selectedFile && (
                  <div className="mt-4 p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 max-w-sm mx-auto flex items-center justify-between text-left shadow-2xs">
                    <div className="flex items-center gap-2.5 overflow-hidden pr-2">
                      <FileSpreadsheet size={18} className="text-emerald-600 shrink-0" />
                      <div className="truncate">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {selectedFile.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatFileSize(selectedFile.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        resetForm();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      title="Remove file"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={uploading || !selectedFile}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-bold transition-all flex items-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Uploading & Processing...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud size={16} />
                      <span>Start Upload</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
