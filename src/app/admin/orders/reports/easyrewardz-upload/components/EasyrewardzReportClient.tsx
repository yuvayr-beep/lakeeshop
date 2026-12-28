'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { 
  FileSpreadsheet, Download, RefreshCw, Loader2, Search, 
  Grid, List, Eye, ExternalLink, Copy, Check, Calendar, 
  UploadCloud, FileText, Image as ImageIcon, Sparkles, X, 
  ChevronLeft, ChevronRight, Filter, ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import { easyrewardzService, getEasyrewardzLabelImageUrl } from '@/services/easyrewardz.service';
import ImageModal from '@/app/admin/components/ImageModal';
import EasyrewardzLabelThumb from '@/app/admin/orders/easyrewardz-upload/components/EasyrewardzLabelThumb';

const getTodayString = () => new Date().toISOString().slice(0, 10);

const getYesterdayString = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

export default function EasyrewardzReportClient() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayString());

  const [files, setFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(24);
  const [previewItem, setPreviewItem] = useState<{ fileName: string; url: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState<boolean>(false);
  const [downloadingBatch, setDownloadingBatch] = useState<boolean>(false);

  // Fetch report data stream
  const fetchReport = useCallback(async () => {
    if (!selectedDate) {
      toast.error('Please select a Date.');
      return;
    }

    setLoading(true);
    const toastId = toast.loading(`Streaming converted label files for ${selectedDate}...`);

    try {
      const data = await easyrewardzService.fetchFilesStream(selectedDate, selectedDate);
      setFiles(data);
      setHasSearched(true);
      setCurrentPage(1);

      if (data.length > 0) {
        toast.success(`Successfully loaded ${data.length} label files!`, { id: toastId });
      } else {
        toast.info(`No converted label files found for ${selectedDate}.`, { id: toastId });
      }
    } catch (err: any) {
      console.error('Failed to stream files:', err);
      const errMsg = err.response?.data?.message || 'Failed to fetch files report. Please try again.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  // Initial load
  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Excel Download handler
  const handleDownloadExcel = async () => {
    if (!selectedDate) {
      toast.error('Please select a Date.');
      return;
    }

    setDownloadingExcel(true);
    const toastId = toast.loading(`Generating & downloading Excel report for ${selectedDate}...`);

    try {
      await easyrewardzService.downloadExcel(selectedDate, selectedDate);
      toast.success('Excel report downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Failed to download Excel:', err);
      const errMsg = err.response?.data?.message || 'Failed to download Excel report.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Quick Preset Handlers
  const handlePresetToday = () => {
    setSelectedDate(getTodayString());
  };

  const handlePresetYesterday = () => {
    setSelectedDate(getYesterdayString());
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
    if (files.length === 0) return;
    const text = files.join('\n');
    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    toast.success(`Copied all ${files.length} filenames to clipboard!`);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  // Download filenames list as text file
  const handleDownloadList = () => {
    if (files.length === 0) return;
    const content = files.join('\r\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Easyrewardz_Upload_Files_${selectedDate}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Downloaded label filenames text list.');
  };

  // Open Preview in Modal
  const handleOpenPreview = async (fileName: string) => {
    let url = easyrewardzService.getCachedBlobUrl(fileName, selectedDate);
    if (!url) {
      try {
        url = await easyrewardzService.fetchLabelImageBlobUrl(fileName, selectedDate);
      } catch {
        url = getEasyrewardzLabelImageUrl(fileName, selectedDate);
      }
    }
    setPreviewItem({ fileName, url });
  };

  // Single Image Download
  const handleDownloadImage = (fileName: string) => {
    easyrewardzService.downloadLabelImage(fileName, selectedDate);
  };

  // Batch Image Download as ZIP
  const handleDownloadAllImages = async () => {
    const targetFiles = filteredFiles.length > 0 ? filteredFiles : files;
    if (targetFiles.length === 0) return;
    setDownloadingBatch(true);
    try {
      const zipName = `Easyrewardz_Labels_${selectedDate}.zip`;
      await easyrewardzService.downloadZip(targetFiles, zipName, selectedDate);
    } finally {
      setDownloadingBatch(false);
    }
  };

  // Filtered files
  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) return files;
    const q = searchQuery.toLowerCase().trim();
    return files.filter((f) => f.toLowerCase().includes(q));
  }, [files, searchQuery]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredFiles.length / pageSize) || 1;
  const paginatedFiles = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredFiles.slice(start, start + pageSize);
  }, [filteredFiles, currentPage, pageSize]);

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto">
      {/* Top Navigation Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-500/10 via-indigo-500/5 to-transparent border border-blue-200/60 dark:border-blue-900/40 text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-md shrink-0">
            <FileSpreadsheet size={20} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <span>Easyrewardz Upload Report</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                Live File Stream
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect all converted Easyrewardz shipping label images processed on any specific date or range. Search AWBs, preview label image files, and export to Excel.
            </p>
          </div>
        </div>

        {/* Quick Link to Upload Screen */}
        <Link
          href="/admin/orders/easyrewardz-upload"
          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <UploadCloud size={14} />
          <span>Upload New PDF</span>
        </Link>
      </div>

      {/* FILTER & DATE CONTROLS CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Single Date Picker */}
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Select Date
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="pl-3.5 pr-2.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                />
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1.5 pt-4">
              <button
                type="button"
                onClick={handlePresetToday}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                  selectedDate === getTodayString()
                    ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950 dark:border-blue-900 dark:text-blue-300 font-bold'
                    : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={handlePresetYesterday}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                  selectedDate === getYesterdayString()
                    ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950 dark:border-blue-900 dark:text-blue-300 font-bold'
                    : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Yesterday
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 pt-2 lg:pt-4 self-end lg:self-auto flex-wrap">
            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className="h-10 px-5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shadow-blue-500/20 shadow-xs flex items-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Filter size={14} />}
              <span>{loading ? 'Streaming Files...' : 'Fetch Report'}</span>
            </button>

            {/* Direct Excel Download Button */}
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="h-10 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shadow-emerald-500/20 shadow-xs flex items-center gap-2 cursor-pointer"
              title="Download Excel Report via /courier/pdf/files/stream"
            >
              {downloadingExcel ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />}
              <span>{downloadingExcel ? 'Downloading Excel...' : 'Download Excel'}</span>
            </button>

            {/* Direct ZIP Download Button */}
            <button
              type="button"
              onClick={handleDownloadAllImages}
              disabled={loading || downloadingBatch || files.length === 0}
              className="h-10 px-5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shadow-indigo-500/20 shadow-xs flex items-center gap-2 cursor-pointer"
              title={`Download all ${files.length} label images for ${selectedDate} as a ZIP file`}
            >
              {downloadingBatch ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              <span>{downloadingBatch ? 'Zipping Images...' : 'Download All (.zip)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* METRIC STATS CARDS */}
      {hasSearched && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Files */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Label Images</span>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {files.length}
              </span>
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-full">
                JPG Labels
              </span>
            </div>
          </div>

          {/* Card 2: Selected Date */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Selected Date</span>
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Calendar size={13} className="text-blue-600 dark:text-blue-400" />
              <span>{selectedDate}</span>
            </div>
            <span className="text-[10px] text-slate-400 block font-mono">
              Format: NDJSON Stream & Excel
            </span>
          </div>

          {/* Card 3: Status */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Stream Status</span>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Stream Completed</span>
            </div>
            <span className="text-[10px] text-slate-400 block font-mono">
              200 OK • Live LakeeTech API
            </span>
          </div>

          {/* Card 4: Batch Export Tools */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Export Options</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyAll}
                disabled={files.length === 0}
                className="flex-1 py-1.5 px-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                title="Copy all filenames"
              >
                {copiedAll ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                <span>{copiedAll ? 'Copied' : 'Copy All'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadList}
                disabled={files.length === 0}
                className="flex-1 py-1.5 px-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer border border-blue-200 dark:border-blue-900 disabled:opacity-40"
                title="Download filenames as text file"
              >
                <Download size={12} />
                <span>Text (.txt)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadAllImages}
                disabled={files.length === 0 || downloadingBatch}
                className="flex-1 py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer border border-indigo-200 dark:border-indigo-900 disabled:opacity-40"
                title="Download all label images zipped into one file"
              >
                {downloadingBatch ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                <span>{downloadingBatch ? 'Zipping...' : 'Download ZIP'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESULTS DISPLAY CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        {/* Result Top Action Bar with Excel Download */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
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
                placeholder="Search by label name or AWB..."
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
              Showing <strong className="text-slate-700 dark:text-slate-300">{filteredFiles.length}</strong> of {files.length}
            </span>
          </div>

          {/* Right Controls: Excel Download, View Switcher & Page Size */}
          <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
            {/* Excel Download button at top of result */}
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="h-8 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              {downloadingExcel ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />}
              <span>Download Excel</span>
            </button>

            {/* Download ZIP button at top of result */}
            <button
              type="button"
              onClick={handleDownloadAllImages}
              disabled={downloadingBatch || files.length === 0}
              className="h-8 px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Download all label images as a ZIP archive"
            >
              {downloadingBatch ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              <span>{downloadingBatch ? 'Zipping...' : 'Download ZIP'}</span>
            </button>

            {/* View Switcher */}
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

            {/* Page Size */}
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

        {/* LOADING STATE */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 size={32} className="animate-spin text-blue-600" />
            <p className="text-xs font-semibold">Streaming converted label files from server...</p>
          </div>
        ) : files.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400 text-center">
            <FileSpreadsheet size={40} className="text-slate-300 dark:text-slate-700 mb-1" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Converted Files Found</p>
            <p className="text-xs max-w-sm">
              No label files were converted on {selectedDate}. Try selecting another date or upload a new PDF.
            </p>
            <Link
              href="/admin/orders/easyrewardz-upload"
              className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              Go to Upload Screen
            </Link>
          </div>
        ) : (
          <>
            {/* VIEW MODE 1: GRID GALLERY */}
            {viewMode === 'grid' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-2">
                {paginatedFiles.length > 0 ? (
                  paginatedFiles.map((imageName, idx) => {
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
                            date={selectedDate}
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
                    No label files match "{searchQuery}"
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
                      {paginatedFiles.length > 0 ? (
                        paginatedFiles.map((imageName, idx) => {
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
                                    date={selectedDate}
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
                            No label files match "{searchQuery}"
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
                  Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong> ({filteredFiles.length} files)
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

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
