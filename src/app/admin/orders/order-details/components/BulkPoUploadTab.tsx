'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileSpreadsheet,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Check,
  X,
  FileCheck2,
  AlertTriangle,
  Building2,
  ChevronDown,
  Download,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { orderEditService } from '@/services/orderEdit.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { PoUploadResponseData, PoUploadPreviewRow } from '@/types/orderEdit';

export const BulkPoUploadTab: React.FC = () => {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);
  const [selectedClientId, setSelectedClientId] = useState<string>('');

  const [poFile, setPoFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<PoUploadResponseData | null>(null);

  // Preview States
  const [previewRows, setPreviewRows] = useState<PoUploadPreviewRow[]>([]);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);

  // Confirmation States
  const [isConfirming, setIsConfirming] = useState<boolean>(false);
  const [isAborting, setIsAborting] = useState<boolean>(false);

  // Searchable Client Dropdown States
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const [highlightedClientIndex, setHighlightedClientIndex] = useState<number>(0);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);
  const clientTriggerRef = useRef<HTMLButtonElement>(null);

  // Close client dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setIsClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clientOptions = useMemo(() => {
    return clients.map((c) => ({
      id: String(c.id),
      label: `${c.clientName}${c.clientCode ? ` (${c.clientCode})` : ''}`,
    }));
  }, [clients]);

  const filteredClientOptions = useMemo(() => {
    const q = clientSearchQuery.trim().toLowerCase();
    if (!q) return clientOptions;
    return clientOptions.filter((c) => c.label.toLowerCase().includes(q));
  }, [clientOptions, clientSearchQuery]);

  const selectableClientOptions = useMemo(() => {
    const q = clientSearchQuery.trim().toLowerCase();
    const list: Array<{ id: string; label: string }> = [];
    if (!q || 'select client'.includes(q)) {
      list.push({ id: '', label: 'Select client' });
    }
    list.push(...filteredClientOptions);
    return list;
  }, [filteredClientOptions, clientSearchQuery]);

  // Reset highlighted index to first match when search query changes
  useEffect(() => {
    setHighlightedClientIndex(0);
  }, [clientSearchQuery]);

  const selectedClientObj = useMemo(
    () => clientOptions.find((c) => c.id === selectedClientId),
    [clientOptions, selectedClientId]
  );

  const openClientDropdown = () => {
    const selectedIdx = selectableClientOptions.findIndex((c) => c.id === selectedClientId);
    setHighlightedClientIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setIsClientDropdownOpen(true);
    setTimeout(() => clientSearchInputRef.current?.focus(), 30);
  };

  const handleSelectClient = (clientIdStr: string) => {
    setSelectedClientId(clientIdStr);
    setIsClientDropdownOpen(false);
    setClientSearchQuery('');
    setHighlightedClientIndex(0);
    setTimeout(() => clientTriggerRef.current?.focus(), 0);
  };

  // Load clients
  useEffect(() => {
    const fetchClients = async () => {
      setLoadingClients(true);
      try {
        const clientData = await singleOrderService.getClients();
        setClients(clientData || []);
      } catch (err) {
        console.warn('Failed to load clients list:', err);
      } finally {
        setLoadingClients(false);
      }
    };
    fetchClients();
  }, []);

  // Upload PO Excel
  const handleUploadPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId) {
      toast.error('Please select a client');
      return;
    }
    if (!poFile) {
      toast.error('Please select an Excel file containing PO Numbers');
      return;
    }

    setIsUploading(true);
    try {
      const res = await orderEditService.uploadPo(selectedClientId, poFile);
      setUploadResult(res);
      toast.success(
        `Parsed ${res.totalRows} orders: ${res.passedCount} valid, ${res.failedCount} failed.`
      );

      // If there are failures, fetch preview
      if (res.failedCount > 0) {
        loadPreview(res.uploadId);
      }
    } catch (err: any) {
      console.error('PO upload failed:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to upload PO spreadsheet');
    } finally {
      setIsUploading(false);
    }
  };

  const loadPreview = async (uploadId: string) => {
    setLoadingPreview(true);
    try {
      const previewData = await orderEditService.previewPoUpload(uploadId);
      setPreviewRows(previewData.items || []);
    } catch (err) {
      console.warn('Failed to load PO preview:', err);
    } finally {
      setLoadingPreview(false);
    }
  };

  // Confirm changes
  const handleConfirm = async () => {
    if (!uploadResult) return;
    setIsConfirming(true);
    try {
      await orderEditService.confirmPoUpload(uploadResult.uploadId);
      toast.success('Successfully applied PO numbers to active orders!');
      setUploadResult(null);
      setPoFile(null);
      setPreviewRows([]);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to confirm PO upload');
    } finally {
      setIsConfirming(false);
    }
  };

  // Abort session
  const handleAbort = async () => {
    if (!uploadResult) return;
    setIsAborting(true);
    try {
      await orderEditService.abortPoUpload(uploadResult.uploadId);
      toast.info('PO Upload session aborted cleanly');
      setUploadResult(null);
      setPoFile(null);
      setPreviewRows([]);
    } catch (err: any) {
      toast.error('Failed to abort session');
    } finally {
      setIsAborting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const link = document.createElement('a');
    link.href = '/assets/templates/bulk_po_number_upload_template.xlsx';
    link.download = 'bulk_po_number_upload_template.xlsx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Template downloaded: bulk_po_number_upload_template.xlsx');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      
      {/* Upload Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                Bulk PO Number Ingestion & Confirmation
              </h4>
              <p className="text-xs text-slate-400 font-medium">
                Upload client purchase order numbers in bulk from Excel (.xlsx) with verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold transition-colors cursor-pointer"
          >
            <Download size={14} />
            Download Template
          </button>
        </div>

        {/* Step 1 Form */}
        {!uploadResult && (
          <form onSubmit={handleUploadPo} className="space-y-4 text-xs">
            {/* Client Picker (Searchable Dropdown) */}
            <div className="relative" ref={clientDropdownRef}>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                <span>
                  Target Client <span className="text-red-500">*</span>
                </span>
                {loadingClients && (
                  <span className="text-[10px] text-slate-400 font-normal">Loading...</span>
                )}
              </label>
              <button
                ref={clientTriggerRef}
                type="button"
                disabled={loadingClients}
                onClick={() => {
                  if (isClientDropdownOpen) {
                    setIsClientDropdownOpen(false);
                  } else {
                    openClientDropdown();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                    e.preventDefault();
                    openClientDropdown();
                  }
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-800 dark:text-slate-200 cursor-pointer flex items-center justify-between text-left transition-colors"
              >
                <span
                  className={`truncate mr-2 ${selectedClientObj ? 'text-slate-800 dark:text-slate-200 font-semibold' : 'text-slate-400 font-normal'}`}
                >
                  {selectedClientObj
                    ? selectedClientObj.label
                    : loadingClients
                      ? 'Loading clients...'
                      : 'Select client'}
                </span>
                <ChevronDown
                  size={14}
                  className={`text-slate-400 shrink-0 transition-transform duration-150 ${isClientDropdownOpen ? 'rotate-180 text-blue-600' : ''}`}
                />
              </button>

              {isClientDropdownOpen && (
                <div className="absolute left-0 top-full mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                  {/* Search Input */}
                  <div className="p-2 border-b border-slate-100 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-900/40">
                    <div className="relative flex items-center">
                      <Search
                        size={13}
                        className="absolute left-2.5 text-slate-400 pointer-events-none"
                      />
                      <input
                        ref={clientSearchInputRef}
                        type="text"
                        value={clientSearchQuery}
                        onChange={(e) => setClientSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            if (selectableClientOptions.length > 0) {
                              setHighlightedClientIndex((prev) =>
                                prev < selectableClientOptions.length - 1 ? prev + 1 : 0
                              );
                            }
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (selectableClientOptions.length > 0) {
                              setHighlightedClientIndex((prev) =>
                                prev > 0 ? prev - 1 : selectableClientOptions.length - 1
                              );
                            }
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            const target =
                              selectableClientOptions[highlightedClientIndex] ||
                              selectableClientOptions[0];
                            if (target) {
                              handleSelectClient(target.id);
                            }
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setIsClientDropdownOpen(false);
                            clientTriggerRef.current?.focus();
                          }
                        }}
                        placeholder="Search client (use ↑↓ arrows & Enter)..."
                        className="w-full h-8 pl-8 pr-7 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      {clientSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setClientSearchQuery('');
                            clientSearchInputRef.current?.focus();
                          }}
                          className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Options List */}
                  <div className="max-h-60 overflow-y-auto p-1 space-y-0.5 custom-scrollbar">
                    {selectableClientOptions.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400">No clients found</div>
                    ) : (
                      selectableClientOptions.map((opt, idx) => {
                        const isSelected = selectedClientId === opt.id;
                        const isHighlighted = idx === highlightedClientIndex;
                        return (
                          <button
                            key={opt.id || 'select-client-default'}
                            type="button"
                            ref={(el) => {
                              if (isHighlighted && el) {
                                el.scrollIntoView({ block: 'nearest' });
                              }
                            }}
                            onMouseEnter={() => setHighlightedClientIndex(idx)}
                            onClick={() => handleSelectClient(opt.id)}
                            className={`w-full px-3 py-2 text-xs text-left rounded-lg flex items-center justify-between transition-colors cursor-pointer ${
                              isHighlighted
                                ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 font-bold ring-1 ring-blue-500/30'
                                : isSelected
                                  ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                            }`}
                          >
                            <span className="truncate mr-2">{opt.label}</span>
                            {isSelected && (
                              <Check
                                size={13}
                                className="text-blue-600 dark:text-blue-400 shrink-0"
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* File Dropzone */}
            <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center hover:border-blue-500 transition-colors bg-slate-50/50 dark:bg-slate-800/50">
              <UploadCloud size={32} className="mx-auto text-slate-400 mb-2" />
              <label className="cursor-pointer block">
                <span className="font-bold text-xs text-blue-600 hover:underline">
                  Select Excel file (.xlsx)
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => setPoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              <p className="text-[11px] text-slate-400 mt-1 font-mono">
                {poFile ? poFile.name : 'Must contain columns: "Client Order No" and "PO Number"'}
              </p>
            </div>

            <button
              type="submit"
              disabled={isUploading || !poFile}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isUploading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Parsing PO Spreadsheet...</span>
                </>
              ) : (
                <>
                  <FileCheck2 size={15} />
                  <span>Validate & Preview PO Numbers</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* Step 2 & 3: Results Summary & Confirmation */}
        {uploadResult && (
          <div className="space-y-4 animate-in fade-in">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 block">
                Upload Summary
              </span>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 block">TOTAL ORDERS</span>
                  <span className="text-base font-black text-slate-900 dark:text-white">
                    {uploadResult.totalRows}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                  <span className="text-[10px] font-bold block">VALID MATCHES</span>
                  <span className="text-base font-black">
                    {uploadResult.passedCount}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  <span className="text-[10px] font-bold block">FAILURES / MISMATCH</span>
                  <span className="text-base font-black">
                    {uploadResult.failedCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Failed Preview List */}
            {uploadResult.failedCount > 0 && previewRows.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-rose-600 flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>Validation Errors ({previewRows.length} rows)</span>
                </span>
                <div className="max-h-48 overflow-y-auto space-y-1 custom-scrollbar">
                  {previewRows.map((r, i) => (
                    <div
                      key={i}
                      className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 text-[11px] flex items-center justify-between"
                    >
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {r.clientOrderNo || `Row #${r.rowNumber}`}
                      </span>
                      <span className="text-rose-600 font-medium">
                        {r.errorMessage || 'Order not found in active state'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Confirm or Abort Buttons */}
            <div className="flex items-center gap-3 pt-3">
              <button
                type="button"
                onClick={handleAbort}
                disabled={isAborting || isConfirming}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isAborting ? 'Aborting...' : 'Abort Session'}
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={isConfirming || isAborting || uploadResult.passedCount === 0}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-emerald-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isConfirming ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Applying PO Numbers...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    <span>Confirm & Apply PO Numbers ({uploadResult.passedCount})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
