'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  UploadCloud,
  FileSpreadsheet,
  ScanBarcode,
  Package,
  Truck,
  Loader2,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
  Download,
  RotateCcw,
  FileDown,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  outscanService,
  playSuccessBeep,
  playErrorBeep,
} from '@/services/outscan.service';
import { OutscanBarcodeType, OutscanUploadData } from '@/types/outscan';

export default function OutscanUploadClient() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [identifierType, setIdentifierType] = useState<OutscanBarcodeType>('PACK_REF_NO');
  const [uploading, setUploading] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<OutscanUploadData | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setUploadResult(null); // Reset previous results on new file select
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
      setUploadResult(null);
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadResult(null);
  };

  const handleDownloadTemplate = async () => {
    try {
      setDownloadingTemplate(true);
      await outscanService.downloadUploadTemplate('xlsx');
      toast.success('Sample outscan template downloaded successfully.');
    } catch (err: any) {
      console.error('Failed to download template:', err);
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to download sample template.';
      toast.error(msg);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select an Excel or CSV file to upload.');
      return;
    }

    try {
      setUploading(true);
      setUploadResult(null);

      // Default statusId = 7 (OUTSCAN_DONE)
      const res = await outscanService.uploadOutscanFile(selectedFile, identifierType, 7);

      if (res && res.data) {
        setUploadResult(res.data);
        if (res.data.failCount === 0 && res.data.passCount > 0) {
          playSuccessBeep();
          toast.success(
            res.message || `Successfully outscanned all ${res.data.passCount} items to OUTSCAN_DONE.`
          );
        } else if (res.data.passCount > 0 && res.data.failCount > 0) {
          playErrorBeep();
          toast.warning(
            `Completed with errors: ${res.data.passCount} passed, ${res.data.failCount} failed.`
          );
        } else if (res.data.failCount > 0) {
          playErrorBeep();
          toast.error(
            res.message || `Outscan failed for all ${res.data.failCount} items in the sheet.`
          );
        } else {
          playSuccessBeep();
          toast.success(res.message || 'File processed successfully.');
        }
      } else {
        toast.info(res?.message || 'File processed successfully.');
      }
    } catch (err: any) {
      playErrorBeep();
      console.error('Outscan upload error:', err);
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to upload and process outscan sheet.';
      toast.error(msg);

      if (err?.response?.data?.data) {
        setUploadResult(err.response.data.data);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleExportErrorsCSV = () => {
    if (!uploadResult?.errors || uploadResult.errors.length === 0) return;

    const headers = ['Row', 'Identifier / Barcode', 'Error Reason'];
    const rows = uploadResult.errors.map((item, index) => {
      const rowNo = item.row ?? index + 1;
      const id = item.identifier || item.barcode || '';
      const reason = item.error || item.reason || item.message || JSON.stringify(item);
      return [
        `"${rowNo}"`,
        `"${String(id).replace(/"/g, '""')}"`,
        `"${String(reason).replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `outscan_upload_errors_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 animate-fadeIn w-full pb-20">
      {/* =================================================================== */}
      {/* TOP OVERVIEW & ACTIONS BAR */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <UploadCloud size={16} className="text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Outscan Upload Overview
                </h3>
              </div>

              {/* Mode stat */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Package size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Target Mode:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {identifierType === 'PACK_REF_NO' ? 'Pack Ref Number' : 'Airwaybill (AWB)'}{' '}
                  <span className="text-[11px] font-normal text-emerald-600 dark:text-emerald-400">
                    (Target: OUTSCAN_DONE)
                  </span>
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:border-slate-800 hidden sm:block shrink-0" />

              {/* File stat */}
              <div className="flex items-center gap-1.5 shrink-0">
                <FileText size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Selected File:</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {selectedFile ? selectedFile.name : 'None selected'}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    {selectedFile
                      ? `(${(selectedFile.size / 1024).toFixed(1)} KB)`
                      : '(.xlsx / .csv)'}
                  </span>
                </span>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Sample Template Download */}
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                title="Download status_upload_template.xlsx"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {downloadingTemplate ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Download size={13} />
                )}
                <span>Download Sample Template</span>
              </button>

              {/* Live Scanner Link */}
              <Link
                href="/admin/orders/outscan/scan"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <ScanBarcode size={13} />
                <span>Live Barcode Scanner</span>
              </Link>

              {/* Courier Manifest Link */}
              <Link
                href="/admin/orders/outscan/manifest"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet size={13} />
                <span>Courier Manifest</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Upload Config & Drag-Drop Controls */}
        <div className="space-y-4 pt-1">
          {/* Radio Selection Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                Barcode Identifier Mode:
              </span>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-800/60 gap-1">
                <label
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                    identifierType === 'PACK_REF_NO'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:white'
                  }`}
                >
                  <input
                    type="radio"
                    name="uploadType"
                    value="PACK_REF_NO"
                    checked={identifierType === 'PACK_REF_NO'}
                    onChange={() => setIdentifierType('PACK_REF_NO')}
                    className="sr-only"
                  />
                  <Package size={13} />
                  <span>Pack Ref No (Default)</span>
                </label>

                <label
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                    identifierType === 'AWB'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="uploadType"
                    value="AWB"
                    checked={identifierType === 'AWB'}
                    onChange={() => setIdentifierType('AWB')}
                    className="sr-only"
                  />
                  <Truck size={13} />
                  <span>Airwaybill (AWB)</span>
                </label>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl">
              <Info size={13} className="text-blue-500" />
              <span>
                Target Status: <strong className="text-slate-700 dark:text-slate-200 font-bold">OUTSCAN_DONE</strong>
              </span>
            </div>
          </div>

          {/* Drag & Drop File Zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-7 text-center flex flex-col items-center justify-center gap-3 transition-all ${
              isDragging
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                : selectedFile
                ? 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 bg-slate-50/30 dark:bg-slate-800/20'
            }`}
          >
            {selectedFile ? (
              <div className="flex flex-col items-center gap-2 animate-scaleIn">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-2xs">
                  <FileSpreadsheet size={26} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Size: {(selectedFile.size / 1024).toFixed(1)} KB &bull; Type:{' '}
                    {selectedFile.name.endsWith('.csv') ? 'CSV File' : 'Excel Spreadsheet'}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <label className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer">
                    Change File
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleClearFile}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <X size={13} />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-2xs">
                  <FileSpreadsheet size={24} />
                </div>

                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Select or drag & drop Excel / CSV file
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Supports <strong className="text-slate-600 dark:text-slate-300">.xlsx</strong>,{' '}
                    <strong className="text-slate-600 dark:text-slate-300">.xls</strong>, and{' '}
                    <strong className="text-slate-600 dark:text-slate-300">.csv</strong> formats
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 mt-1">
                  <label className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer">
                    Browse File
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    disabled={downloadingTemplate}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingTemplate ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    <span>Download Sample Template</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>Selected mode:</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {identifierType === 'PACK_REF_NO' ? 'PACK_REF_NO' : 'AWB'}
              </span>
              <span>&bull; Target Status:</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">OUTSCAN_DONE</span>
            </div>

            <div className="flex items-center gap-2">
              {selectedFile && (
                <button
                  type="button"
                  onClick={handleClearFile}
                  disabled={uploading}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={!selectedFile || uploading}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Processing Upload...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Upload & Process Outscan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* UPLOAD RESULTS SUMMARY SECTION */}
      {/* =================================================================== */}
      {uploadResult && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-fadeIn">
          {/* Result Header & Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              {uploadResult.failCount === 0 ? (
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 size={18} />
                </div>
              ) : uploadResult.passCount > 0 ? (
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <AlertTriangle size={18} />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <XCircle size={18} />
                </div>
              )}
              <div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {uploadResult.failCount === 0
                    ? 'Outscan Batch Completed Successfully'
                    : uploadResult.passCount > 0
                    ? 'Outscan Batch Completed with Failures'
                    : 'Outscan Batch Failed'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {uploadResult.failCount === 0
                    ? `All ${uploadResult.passCount} items were transitioned to OUTSCAN_DONE.`
                    : `${uploadResult.passCount} of ${uploadResult.totalCount} items succeeded. ${uploadResult.failCount} failed.`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {uploadResult.errors && uploadResult.errors.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportErrorsCSV}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown size={13} />
                  <span>Download Errors (.csv)</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleClearFile}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Upload Another File</span>
              </button>
            </div>
          </div>

          {/* Metric Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Rows
                </span>
                <p className="text-lg font-black text-slate-800 dark:text-slate-100">
                  {uploadResult.totalCount}
                </p>
              </div>
              <FileSpreadsheet size={22} className="text-slate-400" />
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/50 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                  Passed (Outscanned)
                </span>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {uploadResult.passCount}
                </p>
              </div>
              <CheckCircle2 size={22} className="text-emerald-500" />
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/50 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                  Failed
                </span>
                <p className="text-lg font-black text-rose-600 dark:text-rose-400">
                  {uploadResult.failCount}
                </p>
              </div>
              <XCircle size={22} className="text-rose-500" />
            </div>
          </div>

          {/* Errors Detail List if any */}
          {uploadResult.errors && uploadResult.errors.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>Failed Rows Detail ({uploadResult.errors.length})</span>
                </h5>
                <span className="text-[11px] text-slate-400">
                  Review the items below that failed transition
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/20 dark:bg-rose-950/10 max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-rose-100/60 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 uppercase font-bold text-[10px] tracking-wider sticky top-0 backdrop-blur-xs">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Identifier / Barcode</th>
                      <th className="py-2.5 px-3">Failure Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rose-100 dark:divide-rose-900/40 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                    {uploadResult.errors.map((err, idx) => {
                      const rowNum = err.row ?? idx + 1;
                      const identifier = err.identifier || err.barcode || '-';
                      const reason =
                        err.error ||
                        err.reason ||
                        err.message ||
                        (typeof err === 'string' ? err : JSON.stringify(err));

                      return (
                        <tr
                          key={idx}
                          className="hover:bg-rose-100/40 dark:hover:bg-rose-900/20 transition-colors"
                        >
                          <td className="py-2 px-3 text-slate-400 font-sans">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-600 dark:text-slate-300">
                            {rowNum}
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">
                            {identifier}
                          </td>
                          <td className="py-2 px-3 font-sans text-rose-600 dark:text-rose-400">
                            {reason}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
