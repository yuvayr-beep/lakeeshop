'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  FileSpreadsheet,
  Download,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  RefreshCw,
  FileCheck2,
  Check,
  X,
  FileText,
} from 'lucide-react';
import { toast } from 'sonner';
import { orderEditService } from '@/services/orderEdit.service';
import { OrderBulkUpdateStreamItem } from '@/types/orderEdit';

export const DynamicBulkEditTab: React.FC = () => {
  // 37 Editable fields loaded dynamically
  const [allFields, setAllFields] = useState<string[]>([]);
  const [loadingFields, setLoadingFields] = useState<boolean>(true);
  const [selectedFields, setSelectedFields] = useState<string[]>([
    'Customer First Name',
    'Customer Last Name',
    'Mobile',
    'Address Line 1',
    'City',
    'State',
    'Pincode',
    'PO Number',
  ]);

  // Order Scope selection
  const [childRefNosInput, setChildRefNosInput] = useState<string>('');
  const [prepopulateAll, setPrepopulateAll] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);

  // Upload States
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<{
    passed: number;
    failed: number;
    total: number;
  }>({ passed: 0, failed: 0, total: 0 });
  const [streamResults, setStreamResults] = useState<OrderBulkUpdateStreamItem[]>([]);

  // Load fields
  useEffect(() => {
    const fetchFields = async () => {
      setLoadingFields(true);
      try {
        const fields = await orderEditService.getEditableFields();
        setAllFields(fields);
      } catch (err) {
        console.error('Failed to load editable fields:', err);
      } finally {
        setLoadingFields(false);
      }
    };
    fetchFields();
  }, []);

  // Parse order ref numbers
  const parsedRefs = useMemo(() => {
    if (!childRefNosInput.trim()) return [];
    return childRefNosInput
      .split(/[\r\n,;\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
  }, [childRefNosInput]);

  // Presets
  const applyPreset = (presetName: string) => {
    switch (presetName) {
      case 'address':
        setSelectedFields([
          'Customer First Name',
          'Customer Last Name',
          'Mobile',
          'Alternate Mobile',
          'Email',
          'Address Line 1',
          'Address Line 2',
          'Address Line 3',
          'Address Line 4',
          'City',
          'State',
          'Pincode',
        ]);
        toast.info('Applied "Customer & Address" preset');
        break;
      case 'productName':
        // Legacy Parity: /modules/ProdNameChangeBatch.php
        setSelectedFields(['Product Name', 'Product Code']);
        toast.info('Applied "Batch Product Name Change" preset (Legacy Parity)');
        break;
      case 'pricing':
        setSelectedFields([
          'Client Unit Price',
          'Client Unit Courier Price',
          'Lakee Unit Price',
          'Taxable Amount',
          'Tax Amount',
          'Total Amount',
          'Tax Percentage',
          'HSN Code',
        ]);
        toast.info('Applied "Pricing & Taxes" preset');
        break;
      case 'po':
        setSelectedFields(['PO Number', 'Order Date', 'Order Date Time']);
        toast.info('Applied "PO & Date Metadata" preset');
        break;
      case 'all':
        setSelectedFields([...allFields]);
        toast.info('Selected all 37 fields');
        break;
      case 'clear':
        setSelectedFields([]);
        toast.info('Cleared field selection');
        break;
    }
  };

  const toggleField = (field: string) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  // Download Excel Template
  const handleDownloadTemplate = async () => {
    if (selectedFields.length === 0) {
      toast.error('Please select at least one field to edit');
      return;
    }

    if (!prepopulateAll && parsedRefs.length === 0) {
      toast.error('Please enter at least one Child Order Ref No or toggle "Pre-populate All Active Orders"');
      return;
    }

    setDownloadingTemplate(true);
    try {
      await orderEditService.downloadEditTemplate({
        fields: selectedFields,
        childOrderRefNos: prepopulateAll ? undefined : parsedRefs,
        prepopulateAll,
      });
      toast.success('Downloaded custom Excel edit template!');
    } catch (err: any) {
      console.error('Failed to download template:', err);
      toast.error(err.response?.data?.message || 'Failed to generate Excel template');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Handle Upload
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error('Please select an Excel file (.xlsx) to upload');
      return;
    }

    setIsUploading(true);
    setStreamResults([]);
    setUploadProgress({ passed: 0, failed: 0, total: 0 });

    try {
      const summary = await orderEditService.uploadEditedExcel(uploadFile, (item) => {
        setStreamResults((prev) => [item, ...prev]);
        setUploadProgress((p) => ({
          total: p.total + 1,
          passed: item.success ? p.passed + 1 : p.passed,
          failed: !item.success ? p.failed + 1 : p.failed,
        }));
      });

      if (summary.failed === 0) {
        toast.success(`Successfully updated all ${summary.passed} orders!`);
      } else {
        toast.info(
          `Processed ${summary.total} rows: ${summary.passed} passed, ${summary.failed} failed.`
        );
      }
    } catch (err: any) {
      console.error('Bulk edit upload failed:', err);
      toast.error(err.message || 'Failed to process spreadsheet upload.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* 2-Column Split: Step 1 & 2 on Left, Step 3 (Upload) on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: FIELD SELECTION & TEMPLATE GENERATION (Cols 7) */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* Card: Select Editable Fields */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center font-bold">
                  <SlidersHorizontal size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Step 1: Choose Fields to Edit
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Select any of the 37 parent or child order fields to include in the Excel template
                  </p>
                </div>
              </div>

              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                {selectedFields.length} of {allFields.length} selected
              </span>
            </div>

            {/* Presets Bar */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                Presets:
              </span>
              <button
                type="button"
                onClick={() => applyPreset('address')}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                Customer & Address
              </button>
              <button
                type="button"
                onClick={() => applyPreset('productName')}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 transition-colors cursor-pointer flex items-center gap-1"
                title="Replaces legacy /modules/ProdNameChangeBatch.php"
              >
                <Sparkles size={11} />
                <span>Product Name Change</span>
              </button>
              <button
                type="button"
                onClick={() => applyPreset('pricing')}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                Pricing & Taxes
              </button>
              <button
                type="button"
                onClick={() => applyPreset('po')}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                PO Metadata
              </button>
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="px-2 py-1 text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => applyPreset('clear')}
                className="px-2 py-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Clear
              </button>
            </div>

            {/* Checkboxes Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto custom-scrollbar p-1">
              {allFields.map((field) => {
                const isSelected = selectedFields.includes(field);
                return (
                  <button
                    key={field}
                    type="button"
                    onClick={() => toggleField(field)}
                    className={`flex items-center gap-2 p-2 rounded-xl text-left border text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'border-purple-500 bg-purple-50/70 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 font-bold'
                        : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 text-white ${
                        isSelected ? 'bg-purple-600' : 'border border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check size={11} strokeWidth={3} />}
                    </div>
                    <span className="truncate">{field}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card: Order Scope & Download */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center font-bold">
                <Download size={16} />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Step 2: Define Order Scope & Download Template
                </h4>
                <p className="text-[11px] text-slate-400 font-medium">
                  Enter target child order references to populate existing values into the spreadsheet
                </p>
              </div>
            </div>

            {/* Scope Selection */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-xs text-slate-700 dark:text-slate-300">
                  Target Child Order References
                </label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prepopulateAll}
                      onChange={(e) => setPrepopulateAll(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Export All Active Orders</span>
                  </label>
                  {!prepopulateAll && (
                    <span className="text-[11px] font-bold text-blue-600">
                      {parsedRefs.length} orders
                    </span>
                  )}
                </div>
              </div>

              {!prepopulateAll && (
                <textarea
                  rows={4}
                  value={childRefNosInput}
                  onChange={(e) => setChildRefNosInput(e.target.value)}
                  placeholder="Paste Child Order References (one per line, comma or space separated)...&#10;e.g.&#10;ZK06369286-165009866-P1&#10;ZK06369364-165009826-P1"
                  className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-white resize-none"
                />
              )}
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate || selectedFields.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {downloadingTemplate ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Generating Pre-populated Excel...</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet size={16} />
                  <span>Download Dynamic Edit Template ({selectedFields.length} Fields)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: STEP 3 - UPLOAD & STREAMING PROGRESS (Cols 5) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold">
                <UploadCloud size={16} />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Step 3: Upload Edited Spreadsheet
                </h4>
                <p className="text-[11px] text-slate-400 font-medium">
                  Streaming NDJSON row-by-row validation & update
                </p>
              </div>
            </div>

            {/* Upload Form */}
            <form onSubmit={handleUpload} className="space-y-4">
              <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center hover:border-blue-500 transition-colors bg-slate-50/50 dark:bg-slate-800/50">
                <FileSpreadsheet size={32} className="mx-auto text-slate-400 mb-2" />
                <label className="cursor-pointer block">
                  <span className="font-bold text-xs text-blue-600 hover:underline">
                    Choose Excel file (.xlsx)
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <p className="text-[11px] text-slate-400 mt-1">
                  {uploadFile ? uploadFile.name : 'Upload the completed edit template'}
                </p>
              </div>

              <button
                type="submit"
                disabled={isUploading || !uploadFile}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-emerald-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isUploading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Processing Stream ({uploadProgress.total} rows)...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={16} />
                    <span>Upload & Apply Bulk Changes</span>
                  </>
                )}
              </button>
            </form>

            {/* Live Streaming Results Bar */}
            {(isUploading || streamResults.length > 0) && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 block">PROCESSED</span>
                    <span className="text-sm font-black text-slate-800 dark:text-white">
                      {uploadProgress.total}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                    <span className="text-[10px] font-bold block">PASSED</span>
                    <span className="text-sm font-black">
                      {uploadProgress.passed}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                    <span className="text-[10px] font-bold block">FAILED</span>
                    <span className="text-sm font-black">
                      {uploadProgress.failed}
                    </span>
                  </div>
                </div>

                {/* Stream Item Log */}
                <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scrollbar p-1">
                  {streamResults.map((res, idx) => (
                    <div
                      key={`${res.childOrderRefNo}-${idx}`}
                      className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                        res.success
                          ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200'
                          : 'border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {res.success ? (
                        <CheckCircle2 size={14} className="shrink-0 text-emerald-600 mt-0.5" />
                      ) : (
                        <AlertCircle size={14} className="shrink-0 text-rose-600 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="font-mono font-bold block truncate">
                          {res.childOrderRefNo}
                        </span>
                        <span className="text-[10px] opacity-80 block">{res.message}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
