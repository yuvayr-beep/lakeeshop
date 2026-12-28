'use client';
import React, { useState, useRef, useMemo } from 'react';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Sparkles,
  RefreshCw,
  Eye,
  Check,
  Send
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import {
  REFERENCE_CLIENTS,
  REFERENCE_BUSINESS_UNITS,
  REFERENCE_PRICE_TYPES,
  TEMPLATE_COLUMNS,
  detectClientFromOldErpRows,
  convertOldErpRows,
  buildClientShareWorkbook
} from '../utils/clientShareConverter';

interface ClientShareMigrationModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  defaultClientCode?: string;
}

export default function ClientShareMigrationModal({
  open,
  onClose,
  onSuccess,
  defaultClientCode
}: ClientShareMigrationModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRawRows, setParsedRawRows] = useState<any[]>([]);
  const [sourceColumns, setSourceColumns] = useState<string[]>([]);
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Configuration
  const [selectedClientCode, setSelectedClientCode] = useState<string>(defaultClientCode || 'AXIS');
  const [selectedBuCode, setSelectedBuCode] = useState<string>('B2B');
  const [selectedPriceType, setSelectedPriceType] = useState<string>('REGULAR');
  const [validFromDate, setValidFromDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [detectedClientMessage, setDetectedClientMessage] = useState<string | null>(null);

  // Active view tab: 'preview' | 'mapping'
  const [activeTab, setActiveTab] = useState<'preview' | 'mapping'>('preview');
  const [uploadingToErp, setUploadingToErp] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update BU Code when client selection changes
  const handleClientChange = (code: string) => {
    setSelectedClientCode(code);
    const client = REFERENCE_CLIENTS.find((c) => c.clientCode === code);
    if (client) {
      const bu = REFERENCE_BUSINESS_UNITS.find(
        (b) =>
          b.buName.toLowerCase() === client.clientName.toLowerCase() ||
          b.buCode.toLowerCase() === client.clientCode.toLowerCase()
      );
      if (bu) {
        setSelectedBuCode(bu.buCode);
      }
    }
  };

  // Handle file parsing
  const processFile = async (uploadedFile: File) => {
    setParsing(true);
    setFile(uploadedFile);
    try {
      const buffer = await uploadedFile.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      const sheet = wb.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json(sheet) as any[];

      if (rows.length === 0) {
        toast.error('The selected file contains no data rows.');
        setParsedRawRows([]);
        setSourceColumns([]);
        setParsing(false);
        return;
      }

      setParsedRawRows(rows);
      setSourceColumns(Object.keys(rows[0]));

      // Auto-detect client
      const detected = detectClientFromOldErpRows(rows);
      if (detected) {
        setSelectedClientCode(detected.clientCode);
        setSelectedBuCode(detected.buCode);
        setDetectedClientMessage(
          `Auto-detected ${detected.clientName} (Client Code: ${detected.clientCode}, BU: ${detected.buCode})`
        );
        toast.success(`Matched Client: ${detected.clientName}`);
      } else {
        setDetectedClientMessage(null);
      }

      toast.success(`Successfully loaded ${rows.length} rows from ${uploadedFile.name}`);
    } catch (err: any) {
      console.error('File parsing error:', err);
      toast.error('Failed to parse file. Please upload a valid CSV or XLSX.');
    } finally {
      setParsing(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  // Converted rows memoized
  const convertedRows = useMemo(() => {
    if (parsedRawRows.length === 0) return [];
    return convertOldErpRows(parsedRawRows, {
      clientCode: selectedClientCode,
      buCode: selectedBuCode,
      priceType: selectedPriceType,
      validFromDate: validFromDate
    });
  }, [parsedRawRows, selectedClientCode, selectedBuCode, selectedPriceType, validFromDate]);

  // Export & Download XLSX
  const handleDownloadExcel = () => {
    if (convertedRows.length === 0) {
      toast.error('No converted data available to download.');
      return;
    }

    try {
      const wb = buildClientShareWorkbook(convertedRows);
      const filename = `${selectedClientCode}_Client_Product_Share_Ready_${Date.now()}.xlsx`;
      XLSX.writeFile(wb, filename);
      toast.success(`Downloaded ${filename} (${convertedRows.length} rows)`);
    } catch (err: any) {
      console.error('Excel download error:', err);
      toast.error('Failed to generate Excel file');
    }
  };

  // Direct Upload to New ERP API
  const handleDirectUploadToErp = async () => {
    if (convertedRows.length === 0) {
      toast.error('No data to upload.');
      return;
    }

    setUploadingToErp(true);
    const toastId = toast.loading('Building Excel and uploading to Lakee ERP...');

    try {
      const wb = buildClientShareWorkbook(convertedRows);
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const fileToUpload = new File(
        [blob],
        `${selectedClientCode}_client_share_upload_${Date.now()}.xlsx`,
        { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
      );

      const formData = new FormData();
      formData.append('file', fileToUpload);

      const response = await axiosInstance.post('/prod/client-product-share/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/x-ndjson, application/json, */*'
        }
      });

      console.log('Upload response:', response.data);
      toast.success(`Successfully uploaded ${convertedRows.length} shares to ERP!`, {
        id: toastId
      });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Direct upload failed:', err);
      const errorMsg =
        err?.response?.data?.message || err?.message || 'Upload failed. Please verify format.';
      toast.error(`Upload error: ${errorMsg}`, { id: toastId });
    } finally {
      setUploadingToErp(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm">
              <ArrowRightLeft size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Old ERP to New ERP Product Share Converter
                <span className="text-[11px] font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full">
                  50+ Clients Ready
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload Old ERP Excel/CSV, map columns automatically into the 25-column template, and download or upload directly.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top Grid: Dropzone & Settings */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* File Dropzone (7 Cols) */}
            <div className="md:col-span-7 flex flex-col">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                <FileSpreadsheet size={14} className="text-blue-600" />
                Upload Old ERP File (.csv, .xlsx, .xls)
              </label>
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex-1 border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 min-h-[160px] ${
                  dragActive
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                    : file
                    ? 'border-emerald-400/60 bg-emerald-50/20 dark:bg-emerald-950/10 hover:border-emerald-500'
                    : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 bg-slate-50/30 dark:bg-slate-950/20'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) processFile(e.target.files[0]);
                  }}
                />
                {parsing ? (
                  <div className="flex flex-col items-center gap-2 text-blue-600">
                    <RefreshCw size={26} className="animate-spin" />
                    <span className="text-xs font-semibold">Parsing file records...</span>
                  </div>
                ) : file ? (
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center mb-2">
                      <CheckCircle2 size={24} />
                    </div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white max-w-xs truncate">
                      {file.name}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                      {parsedRawRows.length} rows loaded ({sourceColumns.length} columns)
                    </span>
                    <span className="text-[10px] text-slate-400 mt-1">Click or drag another file to replace</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center mb-2">
                      <Upload size={22} />
                    </div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Drag & Drop Old ERP File Here
                    </span>
                    <span className="text-[11px] text-slate-400 mt-1">
                      Supports Old_erp.csv or Excel (.xlsx / .xls)
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Target Settings (5 Cols) */}
            <div className="md:col-span-5 bg-slate-50/60 dark:bg-slate-950/30 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 block flex items-center gap-1.5">
                  <Sparkles size={14} className="text-amber-500" />
                  Target Client & Configuration
                </span>

                {detectedClientMessage && (
                  <div className="mb-3 px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Check size={13} className="shrink-0" />
                    <span>{detectedClientMessage}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                      Client
                    </label>
                    <select
                      value={selectedClientCode}
                      onChange={(e) => handleClientChange(e.target.value)}
                      className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      {REFERENCE_CLIENTS.map((c) => (
                        <option key={c.clientCode} value={c.clientCode}>
                          {c.clientName} ({c.clientCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                        Business Unit Code
                      </label>
                      <input
                        type="text"
                        value={selectedBuCode}
                        onChange={(e) => setSelectedBuCode(e.target.value)}
                        className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none uppercase"
                        placeholder="e.g. B2B"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                        Price Type
                      </label>
                      <select
                        value={selectedPriceType}
                        onChange={(e) => setSelectedPriceType(e.target.value)}
                        className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        {REFERENCE_PRICE_TYPES.map((pt) => (
                          <option key={pt.code} value={pt.code}>
                            {pt.code} ({pt.displayName})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                      Valid From Date
                    </label>
                    <input
                      type="date"
                      value={validFromDate}
                      onChange={(e) => setValidFromDate(e.target.value)}
                      className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
                <span>Output Format: Exact 25 Template Columns</span>
                <span className="font-semibold text-blue-600 dark:text-blue-400">All reference sheets included</span>
              </div>
            </div>
          </div>

          {/* Middle Tabs: Data Preview / Column Mapping */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    activeTab === 'preview'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Converted Preview ({convertedRows.length} rows)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('mapping')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    activeTab === 'mapping'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Column Mapping Details (25 Columns)
                </button>
              </div>

              {convertedRows.length > 0 && (
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Ready to Export: <span className="text-slate-900 dark:text-white font-bold">{convertedRows.length}</span> items
                </div>
              )}
            </div>

            {/* Tab 1: Preview Table */}
            {activeTab === 'preview' && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                {convertedRows.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    Please upload an Old ERP file above to preview converted rows.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[300px]">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-50 dark:bg-slate-950/60 sticky top-0 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300">
                        <tr>
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Client Code</th>
                          <th className="py-2 px-3">BU Code</th>
                          <th className="py-2 px-3">SKU Code</th>
                          <th className="py-2 px-3">Client SKU</th>
                          <th className="py-2 px-3">Cost (Base)</th>
                          <th className="py-2 px-3">Shipping</th>
                          <th className="py-2 px-3">Transfer Price</th>
                          <th className="py-2 px-3">Selling Price</th>
                          <th className="py-2 px-3">Price Type</th>
                          <th className="py-2 px-3">Valid From</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                        {convertedRows.slice(0, 15).map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-3 text-slate-400">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-blue-600 dark:text-blue-400">{row['Client Code']}</td>
                            <td className="py-2 px-3">{row['Business Unit Code']}</td>
                            <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">{row['SKU Code']}</td>
                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{row['Client SKU Code']}</td>
                            <td className="py-2 px-3 font-sans">₹{Number(row['Base Price']).toFixed(2)}</td>
                            <td className="py-2 px-3 font-sans">₹{Number(row['Shipping Price']).toFixed(2)}</td>
                            <td className="py-2 px-3 font-sans font-semibold text-emerald-600 dark:text-emerald-400">
                              ₹{Number(row['Transfer Price']).toFixed(2)}
                            </td>
                            <td className="py-2 px-3 font-sans font-semibold text-indigo-600 dark:text-indigo-400">
                              ₹{Number(row['Selling Price']).toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-slate-500 font-sans">{row['Price Type']}</td>
                            <td className="py-2 px-3 text-slate-400 font-sans">{row['Valid From']}</td>
                            <td className="py-2 px-3 font-sans">
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                {row['Status']}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {convertedRows.length > 15 && (
                  <div className="py-2 px-4 bg-slate-50/60 dark:bg-slate-950/40 text-[11px] text-slate-500 text-center border-t border-slate-200 dark:border-slate-800 font-medium">
                    Showing first 15 of {convertedRows.length} total converted records.
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Column Mapping Table */}
            {activeTab === 'mapping' && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 max-h-[300px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 sticky top-0 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300">
                    <tr>
                      <th className="py-2 px-3 w-12">#</th>
                      <th className="py-2 px-3">New ERP Template Column (25)</th>
                      <th className="py-2 px-3">Old ERP Source Column</th>
                      <th className="py-2 px-3">Transformation Rule / Default</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {TEMPLATE_COLUMNS.map((col, idx) => {
                      let source = 'Constant / Default';
                      let rule = '';
                      if (col === 'Client Code') {
                        source = 'Client Name';
                        rule = `Mapped to Client Code (${selectedClientCode})`;
                      } else if (col === 'Business Unit Code') {
                        source = 'Client Name';
                        rule = `Mapped to BU Code (${selectedBuCode})`;
                      } else if (col === 'Product SKU' || col === 'SKU Code') {
                        source = 'SKU Code';
                        rule = 'Direct match';
                      } else if (col === 'Client SKU Code') {
                        source = 'Client Prod Code';
                        rule = 'Fallback to SKU Code if blank';
                      } else if (col === 'Base Price' || col === 'Lakee Price') {
                        source = 'Cost Price';
                        rule = 'Numerical parse (fallback 0)';
                      } else if (col === 'Shipping Price' || col === 'Courier Price' || col === 'Lakee Courier Price') {
                        source = 'Shipping Cost';
                        rule = 'Numerical parse (fallback 0)';
                      } else if (col === 'Transfer Price') {
                        source = 'Transfer Price';
                        rule = 'Fallback: Cost Price + Shipping Cost';
                      } else if (col === 'Selling Price') {
                        source = 'Client Sell Price';
                        rule = 'Fallback: Transfer Price';
                      } else if (col === 'Price Type') {
                        source = 'Configured';
                        rule = selectedPriceType;
                      } else if (col === 'Valid From') {
                        source = 'Configured';
                        rule = validFromDate;
                      } else if (col === 'Is Listed' || col === 'Status') {
                        source = 'Constant';
                        rule = 'TRUE';
                      } else if (col === 'Is Featured') {
                        source = 'Constant';
                        rule = 'FALSE';
                      } else if (col === 'Min Qty') {
                        source = 'Constant';
                        rule = '1';
                      } else {
                        source = 'Constant';
                        rule = '0';
                      }

                      return (
                        <tr key={col} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{col}</td>
                          <td className="py-2 px-3 font-medium text-blue-600 dark:text-blue-400 font-mono text-[11px]">
                            {source}
                          </td>
                          <td className="py-2 px-3 text-slate-500 text-[11px]">{rule}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={convertedRows.length === 0}
              onClick={handleDownloadExcel}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-sm"
            >
              <Download size={14} />
              Download Ready Excel ({convertedRows.length} Rows)
            </button>

            <button
              type="button"
              disabled={convertedRows.length === 0 || uploadingToErp}
              onClick={handleDirectUploadToErp}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-sm"
            >
              {uploadingToErp ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Send size={14} />
                  Upload Directly to ERP
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
