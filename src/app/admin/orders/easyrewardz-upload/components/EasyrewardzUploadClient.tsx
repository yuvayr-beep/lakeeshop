'use client';

import React, { useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import { 
  UploadCloud, FileText, CheckCircle2, AlertCircle, Trash2, 
  RefreshCw, Loader2, Sparkles, Download, Copy, Check, 
  ExternalLink, Eye, Grid, List, Search, ArrowRight, 
  ChevronLeft, ChevronRight, Layers, FileCheck, X, Image as ImageIcon,
  FileSpreadsheet
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { 
  easyrewardzService, 
  getEasyrewardzLabelImageUrl 
} from '@/services/easyrewardz.service';
import ImageModal from '@/app/admin/components/ImageModal';
import EasyrewardzLabelThumb from './EasyrewardzLabelThumb';

interface PdfConvertResponse {
  success: boolean;
  message: string;
  data: string[];
  timestamp?: string;
}

export default function EasyrewardzUploadClient() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [resultData, setResultData] = useState<PdfConvertResponse | null>(null);
  const [lastUploadedFileName, setLastUploadedFileName] = useState<string>('');
  const [integrityError, setIntegrityError] = useState<boolean>(false);

  // UI States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(24);
  const [previewItem, setPreviewItem] = useState<{ fileName: string; url: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState<boolean>(false);
  const [downloadingBatch, setDownloadingBatch] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Validate and set file
  const handleSelectFile = (file: File) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      toast.error('Only PDF files (.pdf) are supported. Please select a valid Easyrewardz label PDF.');
      return;
    }
    setSelectedFile(file);
    setIntegrityError(false);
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

  // Convert PDF
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      toast.error('Please select an Easyrewardz PDF file to convert.');
      return;
    }

    setUploading(true);
    setIntegrityError(false);
    const toastId = toast.loading(`Converting "${selectedFile.name}" into label images...`);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await axiosInstance.post<PdfConvertResponse>(
        '/courier/pdf/convert',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      if (response.data?.success) {
        setResultData(response.data);
        setLastUploadedFileName(selectedFile.name);
        setCurrentPage(1);
        setSearchQuery('');

        const count = response.data.data?.length || 0;
        toast.success(response.data.message || `Successfully converted PDF into ${count} label images!`, { id: toastId });

        // Smooth scroll to results below
        setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      } else {
        toast.error(response.data?.message || 'Conversion failed. Please verify the PDF format.', { id: toastId });
      }
    } catch (err: any) {
      console.error('PDF Conversion Error:', err);
      let errMsg = err.response?.data?.message;
      if (err.response?.status === 413) {
        const sizeMb = selectedFile ? (selectedFile.size / (1024 * 1024)).toFixed(1) : 'large';
        errMsg = `PDF file is too large (${sizeMb} MB). Server rejected the upload with HTTP 413 (Content Too Large). Please increase client_max_body_size in Nginx.`;
      } else if (err.response?.status === 409 || String(errMsg).toLowerCase().includes('integrity')) {
        setIntegrityError(true);
        errMsg = 'Database integrity violation (409): The shipping labels or AWBs in this PDF already exist in the database (duplicate entry), or this PDF has already been converted. Please check the Easyrewardz Upload Report to see already converted files.';
      } else if (!errMsg) {
        errMsg = 'Failed to convert PDF file. Please try again.';
      }
      toast.error(errMsg, { id: toastId, duration: 8000 });
    } finally {
      setUploading(false);
    }
  };

  // Reset form
  const handleReset = () => {
    setSelectedFile(null);
    setResultData(null);
    setIntegrityError(false);
    setSearchQuery('');
    setCurrentPage(1);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    toast.info('Screen reset. You can now upload a new PDF file.');
  };

  // Open Preview in Modal
  const handleOpenPreview = async (fileName: string) => {
    let url = easyrewardzService.getCachedBlobUrl(fileName);
    if (!url) {
      try {
        url = await easyrewardzService.fetchLabelImageBlobUrl(fileName);
      } catch {
        url = getEasyrewardzLabelImageUrl(fileName);
      }
    }
    setPreviewItem({ fileName, url });
  };

  // Single Image Download
  const handleDownloadImage = (fileName: string) => {
    easyrewardzService.downloadLabelImage(fileName);
  };

  // Copy single filename
  const handleCopyFilename = (filename: string) => {
    navigator.clipboard.writeText(filename);
    setCopiedKey(filename);
    toast.success(`Copied: ${filename}`);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === filename ? null : prev));
    }, 1500);
  };

  // Copy all filenames
  const handleCopyAll = () => {
    if (!resultData?.data || resultData.data.length === 0) return;
    const text = resultData.data.join('\n');
    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    toast.success(`Copied all ${resultData.data.length} label filenames to clipboard!`);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  // Download filenames list as text file
  const handleDownloadList = () => {
    if (!resultData?.data || resultData.data.length === 0) return;
    const content = resultData.data.join('\r\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const timestampStr = new Date().toISOString().slice(0, 10);
    link.download = `easyrewardz_labels_${timestampStr}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Downloaded label filenames list.');
  };

  // Batch Download all images into a single ZIP file
  const handleDownloadAllImages = async () => {
    if (!resultData?.data || resultData.data.length === 0) return;
    setDownloadingBatch(true);
    try {
      const zipName = lastUploadedFileName
        ? `${lastUploadedFileName.replace(/\.[^/.]+$/, '')}_labels.zip`
        : `Easyrewardz_Labels_${new Date().toISOString().slice(0, 10)}.zip`;

      await easyrewardzService.downloadZip(resultData.data, zipName);
    } finally {
      setDownloadingBatch(false);
    }
  };

  // Format file size
  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Format timestamp
  const formatTimestamp = (isoStr?: string) => {
    if (!isoStr) return '-';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return isoStr;
    }
  };

  // Filtered converted images
  const allImages = resultData?.data || [];
  const filteredImages = useMemo(() => {
    if (!searchQuery.trim()) return allImages;
    const q = searchQuery.toLowerCase().trim();
    return allImages.filter((name) => name.toLowerCase().includes(q));
  }, [allImages, searchQuery]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredImages.length / pageSize) || 1;
  const paginatedImages = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredImages.slice(start, start + pageSize);
  }, [filteredImages, currentPage, pageSize]);

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto">
      {/* Informative Header Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-500/10 via-indigo-500/5 to-transparent border border-blue-200/60 dark:border-blue-900/40 text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-md shrink-0">
            <FileText size={20} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <span>Easyrewardz Shipping Label Converter</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                PDF to Image
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Upload multi-page shipping label PDF documents from Easyrewardz. The engine parses and converts each page into individual high-resolution label images (.jpg) for barcode scanning and warehouse dispatch.
            </p>
          </div>
        </div>

        {/* Action Shortcuts */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <Link
            href="/admin/orders/reports/easyrewardz-upload"
            className="px-4 py-2 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-900 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet size={14} className="text-blue-600 dark:text-blue-400" />
            <span>Upload Reports</span>
          </Link>

          {resultData && (
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Upload Another File</span>
            </button>
          )}
        </div>
      </div>

      {/* STAGE 1: UPLOAD CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UploadCloud size={18} className="text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">Select PDF Label File</h3>
          </div>
          {selectedFile && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Selected: <strong className="text-slate-700 dark:text-slate-200">{selectedFile.name}</strong>
            </span>
          )}
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-5">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf,application/pdf"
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
            <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
              {uploading ? (
                <Loader2 size={28} className="animate-spin text-blue-600 dark:text-blue-400" />
              ) : (
                <FileText size={28} />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                {selectedFile ? selectedFile.name : 'Click to browse or drag and drop Easyrewardz PDF file here'}
              </h3>
              <p className="text-xs text-slate-400">
                Accepts <span className="font-semibold text-slate-600 dark:text-slate-300">.pdf</span> format (e.g. Labels_20261031_113546.pdf)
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
          <div className="flex items-center justify-between pt-2 gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-red-500 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Remove Selected File</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="h-11 px-8 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-blue-500/20 shadow-md flex items-center gap-2 cursor-pointer ml-auto disabled:cursor-not-allowed"
            >
              {uploading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Converting PDF to Label Images...</span>
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  <span>Upload & Convert PDF</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Database Integrity Violation (409) Guidance Alert */}
      {integrityError && (
        <div className="p-5 rounded-3xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs shadow-sm animate-fade-in space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertCircle size={20} />
            </div>
            <div className="space-y-1 flex-1">
              <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Database Integrity Conflict (HTTP 409)
              </h4>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                The server rejected this upload with <strong>&quot;Database integrity violation&quot;</strong>. This occurs when the shipping labels, AWBs, or file records inside this PDF <strong>already exist in the database</strong> (unique constraint violation), or this exact PDF was already converted previously.
              </p>
            </div>
          </div>

          <div className="pl-12 grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 border-t border-amber-200/60 dark:border-amber-800/60 text-[11px] text-slate-600 dark:text-slate-400">
            <div>
              <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">Check Existing Converted Labels:</p>
              <p>The label images from this batch may already have been converted. Open the Easyrewardz Upload Report to view and download them.</p>
            </div>
            <div>
              <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">Verify PDF Label Uniqueness:</p>
              <p>Ensure this PDF does not contain duplicate pages or labels for orders that were already processed in earlier batches.</p>
            </div>
          </div>

          <div className="pl-12 pt-1 flex items-center gap-3">
            <Link
              href="/admin/orders/reports/easyrewardz-upload"
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5"
            >
              <Eye size={13} />
              <span>Open Easyrewardz Upload Report</span>
            </Link>
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs font-semibold hover:bg-amber-100/60 dark:hover:bg-amber-900/40 rounded-xl transition-all"
            >
              Try Another File
            </button>
          </div>
        </div>
      )}

      {/* STAGE 2: RESULTS SECTION */}
      {resultData && (
        <div ref={resultsRef} className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
          {/* Success Banner */}
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-emerald-900 dark:text-emerald-300">
              <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <span className="font-bold text-sm block">{resultData.message || 'PDF Converted Successfully'}</span>
                <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                  Processed on {formatTimestamp(resultData.timestamp)} • Images rendered & ready for download via GET /courier/pdf/image/:fileName
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-600 text-white shadow-2xs">
                {resultData.data?.length || 0} Labels Ready
              </span>
            </div>
          </div>

          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Total Labels */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Labels Converted</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {resultData.data?.length || 0}
                </span>
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-full">
                  Images (.jpg)
                </span>
              </div>
            </div>

            {/* Card 2: Source File */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Source Document</span>
              <div className="truncate text-sm font-bold text-slate-800 dark:text-slate-100" title={lastUploadedFileName || 'PDF File'}>
                {lastUploadedFileName || 'PDF File'}
              </div>
              <span className="text-[10px] text-slate-400 block font-mono">
                {selectedFile ? formatFileSize(selectedFile.size) : 'PDF Document'}
              </span>
            </div>

            {/* Card 3: Execution Timestamp */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Conversion Time</span>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {formatTimestamp(resultData.timestamp)}
              </div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Complete
              </span>
            </div>

            {/* Card 4: Quick Actions */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Batch Operations</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadAllImages}
                  disabled={downloadingBatch}
                  className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  title="Download all label images zipped into one file"
                >
                  {downloadingBatch ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                  <span>{downloadingBatch ? 'Zipping...' : 'Download All (.zip)'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyAll}
                  className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  title="Copy all image filenames"
                >
                  {copiedAll ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                  <span>{copiedAll ? 'Copied' : 'Copy'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadList}
                  className="py-1.5 px-2.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer border border-blue-200 dark:border-blue-900"
                  title="Download filenames as text file"
                >
                  <FileText size={12} />
                  <span>TXT</span>
                </button>
              </div>
            </div>
          </div>

          {/* Results Gallery Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
            {/* Filter and Control Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-72">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search by label or AWB..."
                    className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                <span className="text-xs text-slate-400 font-medium whitespace-nowrap">
                  Showing <strong className="text-slate-700 dark:text-slate-300">{filteredImages.length}</strong> of {allImages.length}
                </span>
              </div>

              {/* View Switcher & Page Size */}
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Grid view"
                  >
                    <Grid size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      viewMode === 'table'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Table view"
                  >
                    <List size={15} />
                  </button>
                </div>

                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                >
                  <option value={12}>12 per page</option>
                  <option value={24}>24 per page</option>
                  <option value={48}>48 per page</option>
                  <option value={100}>100 per page</option>
                </select>
              </div>
            </div>

            {/* VIEW MODE 1: GRID GALLERY */}
            {viewMode === 'grid' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-2">
                {paginatedImages.length > 0 ? (
                  paginatedImages.map((imageName, idx) => {
                    const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                    const cleanAwb = imageName.replace(/\.[^/.]+$/, '');
                    const isCopied = copiedKey === imageName;

                    return (
                      <div
                        key={imageName}
                        className="group bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 overflow-hidden hover:shadow-md hover:border-blue-400 dark:hover:border-blue-600 transition-all flex flex-col"
                      >
                        {/* Thumbnail Container */}
                        <div className="relative aspect-[3/4] bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden border-b border-slate-100 dark:border-slate-800">
                          <EasyrewardzLabelThumb
                            fileName={imageName}
                            className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-200 cursor-zoom-in"
                            onClick={() => handleOpenPreview(imageName)}
                          />

                          {/* Index Badge */}
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-slate-900/70 text-white font-mono text-[9px] font-bold backdrop-blur-xs">
                            #{globalIdx}
                          </span>

                          {/* Hover Overlay Controls */}
                          <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 pointer-events-none group-hover:pointer-events-auto">
                            <button
                              type="button"
                              onClick={() => handleOpenPreview(imageName)}
                              className="w-8 h-8 rounded-xl bg-white text-slate-800 hover:bg-blue-600 hover:text-white shadow-md flex items-center justify-center transition-colors cursor-pointer"
                              title="Zoom Preview"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadImage(imageName)}
                              className="w-8 h-8 rounded-xl bg-white text-slate-800 hover:bg-emerald-600 hover:text-white shadow-md flex items-center justify-center transition-colors cursor-pointer"
                              title="Download Image"
                            >
                              <Download size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Card Info Footer */}
                        <div className="p-2.5 flex flex-col justify-between flex-1 gap-1.5 bg-white dark:bg-slate-900">
                          <div className="space-y-0.5">
                            <span className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 truncate block" title={imageName}>
                              {imageName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono block">
                              AWB: {cleanAwb}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadImage(imageName)}
                              className="flex-1 py-1 px-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-lg text-[10px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer border border-emerald-200 dark:border-emerald-900"
                              title="Download image file"
                            >
                              <Download size={11} />
                              <span>Save</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyFilename(imageName)}
                              className={`flex-1 py-1 px-1.5 rounded-lg text-[10px] font-bold font-mono transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                                isCopied
                                  ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                              title="Copy image filename"
                            >
                              {isCopied ? <Check size={11} className="text-blue-600" /> : <Copy size={11} />}
                              <span>{isCopied ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="col-span-full py-12 text-center text-slate-400">
                    No label images match "{searchQuery}"
                  </div>
                )}
              </div>
            )}

            {/* VIEW MODE 2: TABLE LIST */}
            {viewMode === 'table' && (
              <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="p-3.5 pl-5 w-12 text-center">#</th>
                        <th className="p-3.5 w-20 text-center">Preview</th>
                        <th className="p-3.5">Image Filename</th>
                        <th className="p-3.5">AWB / Identifier</th>
                        <th className="p-3.5 text-center">Format</th>
                        <th className="p-3.5 pr-5 text-center w-36">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paginatedImages.length > 0 ? (
                        paginatedImages.map((imageName, idx) => {
                          const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                          const cleanAwb = imageName.replace(/\.[^/.]+$/, '');
                          const isCopied = copiedKey === imageName;

                          return (
                            <tr key={imageName} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="p-3.5 pl-5 text-center font-bold text-slate-400">{globalIdx}</td>
                              <td className="p-3.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleOpenPreview(imageName)}
                                  className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex items-center justify-center mx-auto cursor-zoom-in hover:ring-2 hover:ring-blue-500"
                                >
                                  <EasyrewardzLabelThumb
                                    fileName={imageName}
                                    className="w-full h-full object-contain p-0.5"
                                  />
                                </button>
                              </td>
                              <td className="p-3.5 font-mono font-bold text-slate-800 dark:text-slate-100">
                                {imageName}
                              </td>
                              <td className="p-3.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                                {cleanAwb}
                              </td>
                              <td className="p-3.5 text-center">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  JPG Image
                                </span>
                              </td>
                              <td className="p-3.5 pr-5 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPreview(imageName)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors cursor-pointer"
                                    title="View Full Size"
                                  >
                                    <Eye size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadImage(imageName)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                                    title="Download Image"
                                  >
                                    <Download size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyFilename(imageName)}
                                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                      isCopied
                                        ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                    title="Copy Filename"
                                  >
                                    {isCopied ? <Check size={15} /> : <Copy size={15} />}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            No label images match "{searchQuery}"
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong> ({filteredImages.length} images)
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={14} />
                  </button>

                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum = i + 1;
                    if (totalPages > 5 && currentPage > 3) {
                      pageNum = currentPage - 3 + i;
                      if (pageNum > totalPages) pageNum = totalPages - (4 - i);
                    }
                    if (pageNum < 1) pageNum = 1;

                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`w-8 h-8 rounded-xl font-bold transition-colors cursor-pointer ${
                          currentPage === pageNum
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Image Full Size Modal */}
      {previewItem && (
        <ImageModal
          src={previewItem.url}
          fileName={previewItem.fileName}
          onDownload={() => handleDownloadImage(previewItem.fileName)}
          onClose={() => setPreviewItem(null)}
          alt="Easyrewardz Label Preview"
        />
      )}
    </div>
  );
}
