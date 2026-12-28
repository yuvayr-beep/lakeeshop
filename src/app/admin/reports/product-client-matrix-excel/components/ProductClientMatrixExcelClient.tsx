'use client';

import React, { useState, useMemo } from 'react';
import {
  Download,
  FileSpreadsheet,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Table,
  Layers,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';

interface GeneratedReportMeta {
  filename: string;
  fileSize: number;
  timestamp: string;
  sheetNames: string[];
  totalRows: number;
  totalColumns: number;
}

export default function ProductClientMatrixExcelClient() {
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Cached generated data for in-browser preview
  const [reportMeta, setReportMeta] = useState<GeneratedReportMeta | null>(null);
  const [activeSheetIndex, setActiveSheetIndex] = useState<number>(0);
  const [sheetData, setSheetData] = useState<{ headers: string[]; rows: any[][] }>({
    headers: [],
    rows: []
  });
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);

  // Preview filtering & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // ---------------------------------------------------------------------------
  // GENERATE & DOWNLOAD REPORT
  // ---------------------------------------------------------------------------
  const handleGenerateAndDownload = async () => {
    setLoading(true);
    setError(null);
    setDownloadProgress('Connecting to report service...');

    try {
      setDownloadProgress('Generating Excel workbook...');

      const response = await axiosInstance.get('/reports/report/product-client-excel', {
        responseType: 'blob',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        },
        onDownloadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setDownloadProgress(`Streaming data: ${pct}% (${(progressEvent.loaded / (1024 * 1024)).toFixed(2)} MB)`);
          } else {
            setDownloadProgress(`Downloading: ${(progressEvent.loaded / (1024 * 1024)).toFixed(2)} MB`);
          }
        }
      });

      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      setLastBlob(blob);

      // Extract filename from headers or default
      let filename = `Product_Client_Matrix_${new Date().toISOString().split('T')[0]}.xlsx`;
      const disposition = response.headers?.['content-disposition'];
      if (disposition && typeof disposition === 'string') {
        const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (match && match[1]) {
          filename = match[1].replace(/['"]/g, '').trim();
        }
      }

      // Log response metadata to developer console
      console.groupCollapsed(
        '%c[Product-Client Matrix Excel API] %cGET %c/reports/report/product-client-excel',
        'color: #0284c7; font-weight: bold;',
        'background: #10b981; color: white; padding: 2px 6px; border-radius: 4px; font-weight: bold;',
        'color: #64748b; font-weight: normal;'
      );
      console.log('%cResponse File Details:\n', 'color: #6366f1; font-weight: bold;', {
        filename,
        fileSize: `${(blob.size / (1024 * 1024)).toFixed(2)} MB`,
        contentType: blob.type,
        status: response.status
      });
      console.groupEnd();

      // Trigger automatic browser download
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(link);

      toast.success(`Report downloaded successfully: ${filename}`);

      // Parse array buffer for preview
      try {
        setDownloadProgress('Parsing workbook for live preview...');
        const arrayBuffer = await blob.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });

        const sheetNames = workbook.SheetNames || [];
        if (sheetNames.length > 0) {
          const firstSheet = workbook.Sheets[sheetNames[0]];
          const rawRows: any[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

          if (rawRows.length > 0) {
            const rawHeaders = (rawRows[0] || []).map((h, i) =>
              h !== undefined && h !== null ? String(h) : `Col_${i + 1}`
            );
            const rowsOnly = rawRows.slice(1);

            setSheetData({
              headers: rawHeaders,
              rows: rowsOnly
            });

            setReportMeta({
              filename,
              fileSize: blob.size,
              timestamp: new Date().toLocaleString(),
              sheetNames,
              totalRows: rowsOnly.length,
              totalColumns: rawHeaders.length
            });
            setActiveSheetIndex(0);
            setCurrentPage(1);
          }
        }
      } catch (parseErr) {
        console.warn('Could not parse workbook for table preview:', parseErr);
        setReportMeta({
          filename,
          fileSize: blob.size,
          timestamp: new Date().toLocaleString(),
          sheetNames: ['Matrix'],
          totalRows: 0,
          totalColumns: 0
        });
      }
    } catch (err: any) {
      console.error('Failed to generate product client excel report:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to generate report from server.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
      setDownloadProgress('');
    }
  };

  // Re-download existing blob
  const handleRedownload = () => {
    if (!lastBlob || !reportMeta) return;
    const downloadUrl = window.URL.createObjectURL(lastBlob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = reportMeta.filename;
    document.body.appendChild(link);
    link.click();
    window.URL.revokeObjectURL(downloadUrl);
    document.body.removeChild(link);
    toast.success(`Re-downloaded ${reportMeta.filename}`);
  };

  // Switch preview sheet if multiple sheets exist
  const handleSheetChange = async (sheetIdx: number) => {
    if (!lastBlob || !reportMeta) return;
    try {
      const arrayBuffer = await lastBlob.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const targetSheetName = reportMeta.sheetNames[sheetIdx];
      const sheet = workbook.Sheets[targetSheetName];
      const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

      if (rawRows.length > 0) {
        const rawHeaders = (rawRows[0] || []).map((h, i) =>
          h !== undefined && h !== null ? String(h) : `Col_${i + 1}`
        );
        const rowsOnly = rawRows.slice(1);
        setSheetData({
          headers: rawHeaders,
          rows: rowsOnly
        });
        setActiveSheetIndex(sheetIdx);
        setCurrentPage(1);
      }
    } catch (err) {
      console.error('Error switching sheet:', err);
    }
  };

  // Filter preview rows
  const filteredRows = useMemo(() => {
    if (!searchQuery.trim()) return sheetData.rows;
    const q = searchQuery.toLowerCase().trim();
    return sheetData.rows.filter((row) =>
      row.some((cell) => cell !== undefined && cell !== null && String(cell).toLowerCase().includes(q))
    );
  }, [sheetData.rows, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  return (
    <div className="flex flex-col w-full space-y-4">
      
      {/* Loading / Streaming Status Bar (when generating with live preview open) */}
      {loading && downloadProgress && sheetData.rows.length > 0 && (
        <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium animate-pulse">
          <RefreshCw size={14} className="animate-spin text-emerald-600 dark:text-emerald-400" />
          <span>{downloadProgress}</span>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          ERROR ALERT (IF ANY)
      --------------------------------------------------------------------- */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between gap-3 text-rose-700 dark:text-rose-300 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={16} className="shrink-0 text-rose-500" />
            <span><strong>Download Error:</strong> {error}</span>
          </div>
          <button
            onClick={handleGenerateAndDownload}
            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          METADATA STATS CARDS (SHOWN ONCE GENERATED)
      --------------------------------------------------------------------- */}
      {reportMeta && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 shrink-0">
              <FileSpreadsheet size={16} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                File Details
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate block" title={reportMeta.filename}>
                {reportMeta.filename}
              </span>
              <span className="text-[10px] text-slate-400">
                {(reportMeta.fileSize / (1024 * 1024)).toFixed(2)} MB (.xlsx)
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 shrink-0">
              <Layers size={16} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Total Products
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-white block">
                {reportMeta.totalRows.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400">
                Catalog items in matrix
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 shrink-0">
              <Table size={16} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Matrix Columns
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-white block">
                {reportMeta.totalColumns.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400">
                Client & pricing headers
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 shrink-0">
              <Clock size={16} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Generated At
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                {reportMeta.timestamp}
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 size={11} /> File Ready
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------
          LIVE IN-BROWSER DATA PREVIEW (LOADED AFTER GENERATION)
      --------------------------------------------------------------------- */}
      {sheetData.rows.length > 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
          
          {/* Preview Toolbar */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
            
            <div className="flex items-center gap-2 flex-wrap">
              <Eye size={15} className="text-emerald-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Live Data Preview
              </span>
              <span className="text-[11px] text-slate-400">
                ({filteredRows.length.toLocaleString()} rows)
              </span>

              {/* Sheet tabs if multiple exist */}
              {reportMeta && reportMeta.sheetNames.length > 1 && (
                <div className="flex items-center gap-1 ml-2 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  {reportMeta.sheetNames.map((name, idx) => (
                    <button
                      key={name}
                      onClick={() => handleSheetChange(idx)}
                      className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        activeSheetIndex === idx
                          ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Search Input for Preview Rows */}
            <div className="flex items-center gap-2 ml-auto">
              <div className="relative w-56 sm:w-64">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Filter preview data..."
                  className="w-full pl-8 pr-7 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              <button
                onClick={handleGenerateAndDownload}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                title="Regenerate latest report from server"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                <span>{loading ? 'Generating...' : 'Regenerate'}</span>
              </button>

              <button
                onClick={handleRedownload}
                className="flex items-center gap-1.5 px-3 py-1 border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Download size={13} />
                <span>Save .xlsx</span>
              </button>
            </div>

          </div>

          {/* Matrix Preview Table Container */}
          <div className="overflow-x-auto overflow-y-auto max-h-[500px] relative">
            <table className="w-full text-left text-xs border-collapse font-sans">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-950 text-[11px] text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3 text-center w-12 sticky left-0 z-20 bg-slate-100 dark:bg-slate-950">
                    #
                  </th>
                  {sheetData.headers.map((header, idx) => (
                    <th
                      key={`th-${idx}`}
                      className={`py-2.5 px-3 whitespace-nowrap ${
                        idx === 0 ? 'sticky left-12 z-20 bg-slate-100 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800' : ''
                      }`}
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedRows.map((row, rIdx) => {
                  const rowNumber = (currentPage - 1) * pageSize + rIdx + 1;
                  return (
                    <tr
                      key={`row-${rIdx}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px] sticky left-0 z-10 bg-white dark:bg-slate-900">
                        {rowNumber}
                      </td>
                      {sheetData.headers.map((_, cIdx) => {
                        const cellVal = row[cIdx];
                        const displayVal = cellVal !== undefined && cellVal !== null ? String(cellVal) : '—';
                        return (
                          <td
                            key={`cell-${rIdx}-${cIdx}`}
                            className={`py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300 font-mono text-[11px] ${
                              cIdx === 0
                                ? 'sticky left-12 z-10 bg-white dark:bg-slate-900 font-bold text-slate-900 dark:text-white border-r border-slate-100 dark:border-slate-800'
                                : ''
                            }`}
                          >
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Pagination Footer */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={250}>250</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-slate-400 mr-2">
                Page <span className="font-bold text-slate-700 dark:text-slate-200">{currentPage}</span> of{' '}
                <span className="font-bold text-slate-700 dark:text-slate-200">{totalPages}</span>
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                title="Previous Page"
              >
                <ChevronLeft size={14} />
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                title="Next Page"
              >
                <ChevronRight size={14} />
              </button>
            </div>

          </div>

        </div>
      ) : (
        /* Empty / Initial State Card */
        <div className="p-8 sm:p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center space-y-3">
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <FileSpreadsheet size={36} />
          </div>
          <div className="max-w-md space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Ready to Generate Product-Client Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click the button below to generate the master catalog report.
              Your browser will automatically download the <code className="font-mono text-emerald-600 dark:text-emerald-400">.xlsx</code> spreadsheet,
              and a live searchable preview will render here.
            </p>
          </div>
          <button
            onClick={handleGenerateAndDownload}
            disabled={loading}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw size={14} className="animate-spin" />
                <span>Generating Report...</span>
              </>
            ) : (
              <>
                <Download size={14} />
                <span>Generate & Download Excel Now</span>
              </>
            )}
          </button>

          {loading && downloadProgress && (
            <div className="flex items-center gap-2 pt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium animate-pulse">
              <RefreshCw size={13} className="animate-spin" />
              <span>{downloadProgress}</span>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
