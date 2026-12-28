'use client';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Upload, Download, FileSpreadsheet, Loader2, CheckCircle2, RefreshCw } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { CourierPartner } from '@/types/courier';

interface RateBulkUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  courier: CourierPartner | null;
}

interface RateUploadRow {
  shipMode: string;
  zoneCode: string;
  slabStart: number;
  slabEnd: number;
  rate: number;
}

export default function RateBulkUploadModal({
  isOpen,
  onClose,
  onSuccess,
  courier,
}: RateBulkUploadModalProps) {
  const [uploadMode, setUploadMode] = useState<'UPSERT' | 'OVERWRITE'>('UPSERT');
  const [parsedData, setParsedData] = useState<RateUploadRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form Reset / Refresh Handler
  const resetForm = useCallback(() => {
    setUploadMode('UPSERT');
    setParsedData([]);
    setFileName('');
    setSelectedFile(null);
    setParsing(false);
    setUploading(false);
    setDragActive(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // Automatically refresh/reset the form every time the modal is opened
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

  // SheetJS Loader helper
  const loadSheetJS = () => {
    return new Promise<any>((resolve, reject) => {
      if ((window as any).XLSX) {
        resolve((window as any).XLSX);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      script.onload = () => {
        resolve((window as any).XLSX);
      };
      script.onerror = (err) => reject(err);
      document.body.appendChild(script);
    });
  };

  // Download Excel Template Handler
  const handleDownloadTemplate = async () => {
    const toastId = toast.loading('Downloading Rates Excel Template...');
    const courierId = courier?.id || 1;

    try {
      // Primary API endpoint: /courier/rates/template/download?courierId=1
      try {
        const response = await axiosInstance.get('/courier/rates/template/download', {
          params: { courierId },
          responseType: 'blob',
        });
        const blob = new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `${courier?.courierCode || 'Courier'}_Rate_Card_Template.xlsx`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast.success('Rate card template downloaded successfully!', { id: toastId });
        return;
      } catch (e1) {
        console.warn('First rate template download endpoint failed, trying /courier/rates/template...', e1);
        try {
          const response = await axiosInstance.get('/courier/rates/template', {
            params: { courierId },
            responseType: 'blob',
          });
          const blob = new Blob([response.data], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.setAttribute('download', `${courier?.courierCode || 'Courier'}_Rate_Card_Template.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success('Rate card template downloaded successfully!', { id: toastId });
          return;
        } catch (e2) {
          console.warn('API download endpoints unavailable, generating template locally via SheetJS...', e2);
        }
      }

      // Fallback local template generation
      const XLSX = await loadSheetJS();

      const sampleData = [
        {
          shipMode: 'SURFACE',
          zoneCode: 'ZONE_A',
          slabStart: 0.0,
          slabEnd: 0.5,
          rate: 35.00,
        },
        {
          shipMode: 'SURFACE',
          zoneCode: 'ZONE_A',
          slabStart: 0.51,
          slabEnd: 1.0,
          rate: 55.00,
        },
        {
          shipMode: 'DP',
          zoneCode: 'METRO',
          slabStart: 0.0,
          slabEnd: 0.5,
          rate: 50.00,
        },
        {
          shipMode: 'SURFACE',
          zoneCode: 'ROI',
          slabStart: 0.0,
          slabEnd: 0.5,
          rate: 65.00,
        },
      ];

      const ws = XLSX.utils.json_to_sheet(sampleData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'RateCardSlabs');
      XLSX.writeFile(wb, `${courier?.courierCode || 'Courier'}_Rate_Card_Template.xlsx`);
      toast.success('Template generated and downloaded successfully!', { id: toastId });
    } catch (err) {
      console.error('Failed to download rate card template:', err);
      toast.error('Failed to download rate card template file.', { id: toastId });
    }
  };

  // Drag and drop event handlers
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
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // Process File (both file selection and drag & drop)
  const processFile = async (file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(extension || '')) {
      toast.error('Invalid file type. Please upload an Excel (.xlsx, .xls) or CSV file.');
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    setParsing(true);
    setParsedData([]);

    try {
      const XLSX = await loadSheetJS();
      const reader = new FileReader();

      reader.onload = (evt) => {
        try {
          const data = new Uint8Array(evt.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheet];
          const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet);

          const formatted: RateUploadRow[] = rawRows.map((r) => ({
            shipMode: String(r.shipMode || r['Ship Mode'] || r['ship_mode'] || 'SURFACE').trim(),
            zoneCode: String(r.zoneCode || r['Zone Code'] || r['zone_code'] || '').trim(),
            slabStart: Number(r.slabStart ?? r['Slab Start'] ?? r['slab_start'] ?? 0),
            slabEnd: Number(r.slabEnd ?? r['Slab End'] ?? r['slab_end'] ?? 0),
            rate: Number(r.rate ?? r['Rate'] ?? r['rate'] ?? 0),
          })).filter((item) => item.slabEnd > item.slabStart && item.rate >= 0);

          if (formatted.length === 0) {
            toast.error('No valid rate slab rows found in Excel file.');
          } else {
            setParsedData(formatted);
            toast.success(`Parsed ${formatted.length} rate slabs from ${file.name}`);
          }
        } catch (err) {
          console.error('Sheet parsing error:', err);
          toast.error('Failed to parse Excel file format.');
        } finally {
          setParsing(false);
        }
      };

      reader.readAsArrayBuffer(file);
    } catch (err) {
      console.error(err);
      toast.error('Failed to read file.');
      setParsing(false);
    }
  };

  // Handle File Input Selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Submit Bulk Upload API Call: POST /courier/rates/upload?mode=OVERWRITE|UPSERT
  const handleUploadSubmit = async () => {
    if (!selectedFile) {
      toast.error('Please select an Excel file to upload.');
      return;
    }

    setUploading(true);
    const toastId = toast.loading(`Uploading rate card slabs in ${uploadMode} mode...`);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const res = await axiosInstance.post(
        `/courier/rates/upload?mode=${uploadMode}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      const msg = res.data?.message || `Rate card slabs uploaded successfully in ${uploadMode} mode`;
      toast.success(msg, { id: toastId });
      resetForm();
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Rate card Excel upload failed:', err);
      const errMsg = err.response?.data?.message || 'Failed to upload Rate Card Excel file.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl overflow-hidden my-8 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 flex items-center justify-center font-bold">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-white leading-tight">
                Bulk Upload Rate Card Slabs
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upload Excel spreadsheet for weight slab rates ({courier?.courierName || 'Selected Courier'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
          {/* Action Row: Download Template */}
          <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/40 flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-xs font-bold text-blue-900 dark:text-blue-200">Download Excel Template</p>
              <p className="text-[11px] text-blue-700 dark:text-blue-300 mt-0.5">
                Download formatted Excel file with sample columns for ship mode, zone code, weight slabs, and rate.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow transition-colors whitespace-nowrap"
            >
              <Download size={15} />
              Download Template
            </button>
          </div>

          {/* Mode Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              Upload Mode <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-start gap-3 ${
                  uploadMode === 'UPSERT'
                    ? 'border-[var(--primary)] bg-[var(--primary-light-bg)] text-[var(--primary)]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                }`}
              >
                <input
                  type="radio"
                  name="uploadModeRate"
                  value="UPSERT"
                  checked={uploadMode === 'UPSERT'}
                  onChange={() => setUploadMode('UPSERT')}
                  className="mt-0.5 text-[var(--primary)] focus:ring-[var(--primary)]"
                />
                <div>
                  <p className="text-xs font-bold">UPSERT Mode</p>
                  <p className="text-[10px] opacity-80 mt-0.5">Insert new rate slabs and update existing rate slab records</p>
                </div>
              </label>

              <label
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-start gap-3 ${
                  uploadMode === 'OVERWRITE'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                }`}
              >
                <input
                  type="radio"
                  name="uploadModeRate"
                  value="OVERWRITE"
                  checked={uploadMode === 'OVERWRITE'}
                  onChange={() => setUploadMode('OVERWRITE')}
                  className="mt-0.5 text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <p className="text-xs font-bold">OVERWRITE Mode</p>
                  <p className="text-[10px] opacity-80 mt-0.5">Replace all existing rate card slab configurations</p>
                </div>
              </label>
            </div>
          </div>

          {/* File Upload Box */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-3xl p-6 text-center transition-all cursor-pointer ${
              dragActive
                ? 'border-[var(--primary)] bg-[var(--primary-light-bg)] scale-[1.01]'
                : selectedFile
                ? 'border-emerald-500/80 bg-emerald-50/30 dark:bg-emerald-950/20'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="w-12 h-12 rounded-2xl bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-2">
              <Upload size={24} className={dragActive ? 'animate-bounce' : ''} />
            </div>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {dragActive ? (
                <span className="text-[var(--primary)] font-extrabold">Drop your Excel file here...</span>
              ) : selectedFile ? (
                <span className="text-emerald-600 dark:text-emerald-400">{fileName}</span>
              ) : (
                <span>
                  Drag & Drop Excel File here, or <span className="text-emerald-600 dark:text-emerald-400 underline">click to browse</span>
                </span>
              )}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 mb-3">Supports .xlsx, .xls, and .csv files</p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl cursor-pointer shadow transition-colors"
            >
              <FileSpreadsheet size={15} />
              Browse Excel File
            </button>
            {fileName && (
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-3 flex items-center justify-center gap-1.5">
                <CheckCircle2 size={14} />
                Selected: {fileName}
              </p>
            )}
          </div>

          {/* Parsed Preview Table */}
          {parsing ? (
            <div className="py-6 text-center text-xs font-semibold text-slate-400 flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-[var(--primary)]" />
              Parsing spreadsheet rows...
            </div>
          ) : parsedData.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>Preview Ready ({parsedData.length} rate slabs)</span>
                <span className="text-[11px] text-emerald-600 font-medium">Valid slab records verified</span>
              </div>
              <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 scrollbar-thin">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase font-bold sticky top-0">
                      <th className="p-2">#</th>
                      <th className="p-2">Ship Mode</th>
                      <th className="p-2">Zone</th>
                      <th className="p-2">Weight Slab (Kg)</th>
                      <th className="p-2 text-right">Rate (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {parsedData.slice(0, 10).map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2 text-slate-400 font-sans">{i + 1}</td>
                        <td className="p-2 font-bold">{row.shipMode}</td>
                        <td className="p-2 font-bold text-[var(--primary)]">{row.zoneCode || '-'}</td>
                        <td className="p-2">{row.slabStart} - {row.slabEnd} Kg</td>
                        <td className="p-2 text-right font-bold text-emerald-600">₹{row.rate.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedData.length > 10 && (
                <p className="text-[10px] text-slate-400 text-right">...and {parsedData.length - 10} more rows</p>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between gap-3">
          <div>
            {(selectedFile || parsedData.length > 0) && (
              <button
                type="button"
                onClick={resetForm}
                disabled={uploading}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <RefreshCw size={13} />
                Reset Form
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleUploadSubmit}
              disabled={uploading || !selectedFile}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white shadow-md transition-all hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              {uploading ? 'Uploading...' : `Upload Rates (${parsedData.length > 0 ? parsedData.length : 'File'})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
