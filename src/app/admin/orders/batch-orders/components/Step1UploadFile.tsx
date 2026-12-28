'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Upload,
  Trash2,
  ArrowRight,
  Search,
  FileUp,
  Loader2,
  RefreshCw,
  AlertCircle,
  Calendar,
  Filter,
  Download,
  Tag,
  FileText,
  Plus,
  Merge,
  ChevronDown,
  Check,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/lib/axios';
import { batchOrderService } from '@/services/batchOrder.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { BatchOrderItem } from '@/types/batchOrder';
import { DeleteBatchModal } from './DeleteBatchModal';
import { CreateSingleOrderModal } from './CreateSingleOrderModal';
import { CreateOrderModal } from './CreateOrderModal';
import { CombineOrdersModal } from './CombineOrdersModal';

interface Step1UploadFormProps {
  onBatchCreated: (
    batchId: number,
    uploadResult?: any,
    clientId?: number,
    businessUnitId?: number,
    clientName?: string
  ) => void;
}

export const Step1UploadForm: React.FC<Step1UploadFormProps> = ({ onBatchCreated }) => {
  const router = useRouter();
  const defaultClientOptions = [
    { id: '6', name: 'AXIS BANK (AXIS)', buId: '6' },
    { id: '34', name: 'EARNEST', buId: '6' },
    { id: '35', name: 'XOXODAY', buId: '6' },
    { id: '36', name: 'HDFC BANK', buId: '6' },
    { id: '37', name: 'ICICI BANK', buId: '6' },
  ];

  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(true);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [businessUnitId, setBusinessUnitId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [orderFileDate, setOrderFileDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [uploading, setUploading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSingleOrderModal, setShowSingleOrderModal] = useState<boolean>(false);
  const [showCreateOrderModal, setShowCreateOrderModal] = useState<boolean>(false);
  const [showCombineModal, setShowCombineModal] = useState<boolean>(false);

  // Column mapping template states
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const prevClientIdRef = useRef<string>('');
  const userChangedTemplateRef = useRef<boolean>(false);

  // Searchable client dropdown states
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const [highlightedClientIndex, setHighlightedClientIndex] = useState<number>(0);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Fetch mapping templates for clients

  useEffect(() => {
    let isMounted = true;
    const fetchTemplates = async () => {
      try {
        const response = await axiosInstance.get<string>('/order/client-mapping/template/list', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
          responseType: 'text',
          transformResponse: [(data) => data],
        });
        const raw = response.data;
        let list: any[] = [];
        if (typeof raw === 'string') {
          list = raw
            .split(/\r?\n/)
            .filter((l) => l.trim().length > 0)
            .map((l) => {
              try {
                return JSON.parse(l);
              } catch {
                return null;
              }
            })
            .filter(Boolean);
        } else if (Array.isArray(raw)) {
          list = raw;
        }
        if (isMounted) setTemplates(list);
      } catch (err) {
        console.warn('Could not load mapping templates in upload form:', err);
      }
    };
    fetchTemplates();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch real clients dynamically from /client API

  useEffect(() => {
    let isMounted = true;
    const fetchClients = async () => {
      try {
        setLoadingClients(true);
        const data = await singleOrderService.getClients();
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setClients(data);
        }
      } catch (err) {
        console.warn('Failed to load dynamic clients for batch upload, using defaults:', err);
      } finally {
        if (isMounted) setLoadingClients(false);
      }
    };
    fetchClients();
    return () => {
      isMounted = false;
    };
  }, []);

  // Close dropdown on outside click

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
    return clients.length > 0
      ? clients.map((c) => ({
          id: c.id.toString(),
          name: `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`,
          buId: c.businessUnits?.[0]?.id?.toString() || '',
        }))
      : defaultClientOptions;
  }, [clients]);

  const filteredClientOptions = useMemo(() => {
    if (!clientSearchQuery.trim()) return clientOptions;
    const q = clientSearchQuery.toLowerCase();
    return clientOptions.filter((c) => c.name.toLowerCase().includes(q));
  }, [clientOptions, clientSearchQuery]);

  // Combined options including default "Select" for keyboard navigation
  const selectableOptions = useMemo(() => {
    const list: Array<{ id: string; name: string; buId: string }> = [];
    if (!clientSearchQuery || 'select'.includes(clientSearchQuery.toLowerCase())) {
      list.push({ id: '', name: 'Select', buId: '' });
    }
    list.push(...filteredClientOptions);
    return list;
  }, [clientSearchQuery, filteredClientOptions]);

  // Reset highlighted index when search query or dropdown open state changes

  useEffect(() => {
    setHighlightedClientIndex(0);
  }, [clientSearchQuery, isClientDropdownOpen]);

  const handleSelectClient = (clientIdStr: string, fallbackBuId: string) => {
    setSelectedClientId(clientIdStr);
    if (!clientIdStr) {
      setBusinessUnitId('');
    } else {
      const client = clients.find((item) => item.id.toString() === clientIdStr);
      if (client && client.businessUnits && client.businessUnits.length > 0) {
        setBusinessUnitId(client.businessUnits[0].id.toString());
      } else {
        setBusinessUnitId(fallbackBuId || '');
      }
    }
    setIsClientDropdownOpen(false);
    setClientSearchQuery('');
    setHighlightedClientIndex(0);
  };

  const selectedClientObj = clientOptions.find((c) => c.id === selectedClientId);

  const currentClient = clients.find((c) => c.id.toString() === selectedClientId);
  const availableBUs =
    currentClient?.businessUnits && currentClient.businessUnits.length > 0
      ? currentClient.businessUnits
      : [];

  const clientTemplates = useMemo(() => {
    if (!selectedClientId) return [];
    return templates
      .filter((t) => String(t.clientId) === String(selectedClientId))
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
  }, [templates, selectedClientId]);

  useEffect(() => {
    const isNewClient = prevClientIdRef.current !== selectedClientId;
    if (isNewClient) {
      userChangedTemplateRef.current = false;
    }

    if (!selectedClientId) {
      setSelectedTemplateId('');
      prevClientIdRef.current = '';
      return;
    }

    if (clientTemplates.length > 0) {
      // Find the template with the latest (highest) numerical ID
      const latestTemplate = clientTemplates.reduce((latest, curr) => {
        return Number(curr.id || 0) > Number(latest?.id || 0) ? curr : latest;
      }, clientTemplates[0]);

      if (latestTemplate && latestTemplate.id != null) {
        // By default select latest ID (e.g. ID: 140) if client changed or not yet manually overridden
        if (isNewClient || !userChangedTemplateRef.current) {
          setSelectedTemplateId(latestTemplate.id.toString());
        }
      }
    } else {
      setSelectedTemplateId('');
    }

    prevClientIdRef.current = selectedClientId;
  }, [selectedClientId, clientTemplates]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setErrorMessage(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId) {
      setErrorMessage('Please select a Client Name.');
      return;
    }
    if (!businessUnitId) {
      setErrorMessage('Please select a Business Unit.');
      return;
    }
    if (!selectedFile) {
      setErrorMessage('Please select an Order Excel file to upload.');
      return;
    }

    setUploading(true);
    setErrorMessage(null);

    const clientName =
      clientOptions.find((c) => c.id === selectedClientId)?.name || selectedClientId;

    console.group(
      '%c📦 [BATCH ORDER UPLOAD INITIATED]',
      'background: #1e40af; color: #ffffff; font-size: 13px; font-weight: bold; padding: 4px 10px; border-radius: 6px;'
    );
    console.log('%cSelected Client:', 'font-weight: bold; color: #2563eb;', {
      clientId: selectedClientId,
      clientName,
      businessUnitId,
    });
    console.log('%cFile Details:', 'font-weight: bold; color: #059669;', {
      name: selectedFile.name,
      size: `${selectedFile.size} bytes (${(selectedFile.size / 1024).toFixed(2)} KB)`,
      type: selectedFile.type || 'spreadsheet',
      lastModified: new Date(selectedFile.lastModified).toLocaleString(),
    });
    console.log('%cBatch Meta:', 'font-weight: bold; color: #7c3aed;', {
      orderFileDate,
      batchType: 1,
    });
    console.groupEnd();

    try {
      const res = await batchOrderService.uploadBatch(
        Number(selectedClientId),
        Number(businessUnitId),
        1,
        selectedFile,
        selectedTemplateId ? Number(selectedTemplateId) : undefined
      );

      console.group(
        '%c🎉 [BATCH ORDER UPLOAD COMPLETED]',
        'background: #15803d; color: #ffffff; font-size: 13px; font-weight: bold; padding: 4px 10px; border-radius: 6px;'
      );
      console.log('Upload Response:', res);
      const batchData = res?.data || res;
      const primaryBatchId = batchData?.batchId;
      const allBatchIds: number[] =
        Array.isArray(batchData?.batchIds) && batchData.batchIds.length > 0
          ? batchData.batchIds
          : primaryBatchId
            ? [primaryBatchId]
            : [];

      console.log('Parsed Batch Data:', batchData);
      console.log('Primary Batch ID Assigned:', primaryBatchId);
      console.log('All Batch IDs Generated (Multiple Programs):', allBatchIds);
      console.log('Row Breakdown:', {
        totalRows: batchData?.totalRows,
        savedRows: batchData?.savedRows,
        failedRows: batchData?.failedRows,
      });
      if (batchData?.failures && batchData.failures.length > 0) {
        console.warn('⚠️ Staging Failures Reported:', batchData.failures);
      }
      if (batchData?.duplicateBatchId) {
        console.warn('⚠️ Duplicate Batch Detected:', batchData.duplicateBatchId);
      }
      console.groupEnd();

      if (!primaryBatchId && allBatchIds.length === 0) {
        throw new Error(res?.message || 'Upload succeeded but batch ID was not returned.');
      }

      const effectiveBatchId = primaryBatchId || allBatchIds[0];

      // Trigger async validation for ALL generated program batches in parallel
      console.log(
        `%c⏳ Triggering async validation for ${allBatchIds.length} program batch(es)...`,
        'color: #9333ea; font-weight: bold;',
        allBatchIds
      );
      await Promise.all(
        allBatchIds.map((id) =>
          batchOrderService.validateBatch(id).catch((valErr) => {
            console.warn(`Validation trigger failed for program batch #${id}:`, valErr);
          })
        )
      );

      // Refresh recent batches table so all newly generated batches appear
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('refreshRecentBatches'));
      }

      onBatchCreated(
        effectiveBatchId,
        {
          ...batchData,
          batchId: effectiveBatchId,
          batchIds: allBatchIds,
          clientId: Number(selectedClientId),
          businessUnitId: Number(businessUnitId),
        },
        Number(selectedClientId),
        Number(businessUnitId),
        clientName
      );
    } catch (err: any) {
      console.group(
        '%c🚨 [BATCH ORDER UPLOAD FAILED]',
        'background: #b91c1c; color: #ffffff; font-size: 13px; font-weight: bold; padding: 4px 10px; border-radius: 6px;'
      );
      console.error('Error Message:', err.message);
      console.log('HTTP Status:', err.response?.status);
      console.log('Response Error Body:', err.response?.data);
      console.log('Axios Error Object:', err);
      console.groupEnd();

      let msg = err.response?.data?.message || err.message || 'Error uploading order file.';
      const lower = msg.toLowerCase();

      if (
        lower.includes('duplicate upload') ||
        (lower.includes('duplicate') && lower.includes('file_hash')) ||
        (lower.includes('unique constraint') && lower.includes('file_hash'))
      ) {
        msg =
          'Duplicate File Upload Detected: This exact order file has already been uploaded for this client. Please upload a new order spreadsheet or resume processing the existing batch from the table below.';
      } else if (lower.includes('bad sql grammar') || lower.includes('executemany')) {
        msg = `Database Error: ${msg}`;
      }
      setErrorMessage(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div className="font-semibold">{errorMessage}</div>
        </div>
      )}

      {/* Header Row: Heading + Combine API Orders Button + Create Order Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-2.5 gap-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400 shrink-0">
            <FileUp className="h-4 w-4" />
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Batch Order Excel Upload
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Select client details and upload batch order spreadsheet (.xlsx, .csv)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => router.push('/admin/orders/master-config/column-mapping')}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300 transition-all shrink-0 active:scale-95 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Client Column Mapping</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCombineModal(true)}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 text-xs font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-900/60 dark:bg-purple-950/60 dark:text-purple-300 transition-all shrink-0 active:scale-95"
          >
            <Merge className="h-3.5 w-3.5" />
            <span>Combine API Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSingleOrderModal(true)}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 transition-all shrink-0 active:scale-95 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Api Order Create</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateOrderModal(true)}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 transition-all shrink-0 active:scale-95 cursor-pointer shadow-2xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Order</span>
          </button>
        </div>
      </div>

      {/* Single Order Creation Modal */}
      <CreateSingleOrderModal
        isOpen={showSingleOrderModal}
        onClose={() => setShowSingleOrderModal(false)}
        onOrderCreated={() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('refreshRecentBatches'));
          }
        }}
      />

      {/* Direct Order Creation Modal (POST /order/single-order) */}
      <CreateOrderModal
        isOpen={showCreateOrderModal}
        onClose={() => setShowCreateOrderModal(false)}
        onOrderCreated={() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('refreshRecentBatches'));
          }
        }}
      />

      {/* Combine Orders Modal */}
      <CombineOrdersModal
        isOpen={showCombineModal}
        onClose={() => setShowCombineModal(false)}
        onSuccess={() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('refreshRecentBatches'));
          }
        }}
      />

      <form onSubmit={handleUploadSubmit} className="mt-2.5">
        <div className="flex flex-wrap items-end gap-3">
          {/* Client Name (Searchable Dropdown) */}
          <div className="w-full sm:w-56 lg:w-64 relative" ref={clientDropdownRef}>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
              <span>
                Client Name <span className="text-red-500">*</span>
              </span>
              {loadingClients && (
                <span className="text-[10px] text-slate-400 font-normal">Loading...</span>
              )}
            </label>
            <button
              type="button"
              disabled={loadingClients}
              onClick={() => {
                setIsClientDropdownOpen((prev) => !prev);
                setTimeout(() => clientSearchInputRef.current?.focus(), 50);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                  e.preventDefault();
                  setIsClientDropdownOpen(true);
                  setTimeout(() => clientSearchInputRef.current?.focus(), 50);
                }
              }}
              className="w-full h-8 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white flex items-center justify-between text-left transition-colors cursor-pointer"
            >
              <span
                className={`truncate mr-1.5 ${selectedClientId ? 'text-slate-900 dark:text-white font-semibold' : 'text-slate-400 dark:text-slate-500 font-normal'}`}
              >
                {selectedClientObj ? selectedClientObj.name : 'Select'}
              </span>
              <ChevronDown
                size={14}
                className={`text-slate-400 shrink-0 transition-transform duration-150 ${isClientDropdownOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {/* Dropdown with search in list */}
            {isClientDropdownOpen && (
              <div className="absolute left-0 top-full mt-1 w-full min-w-[260px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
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
                          setHighlightedClientIndex((prev) =>
                            prev < selectableOptions.length - 1 ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedClientIndex((prev) =>
                            prev > 0 ? prev - 1 : selectableOptions.length - 1
                          );
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          const target =
                            selectableOptions[highlightedClientIndex] || selectableOptions[0];
                          if (target) {
                            handleSelectClient(target.id, target.buId);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setIsClientDropdownOpen(false);
                        }
                      }}
                      placeholder="Search client (or use ↑↓)..."
                      className="w-full h-7 pl-8 pr-7 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {clientSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setClientSearchQuery('')}
                        className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Options List */}
                <div className="max-h-56 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                  {selectableOptions.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">No clients found</div>
                  ) : (
                    selectableOptions.map((opt, idx) => {
                      const isSelected = selectedClientId === opt.id;
                      const isHighlighted = idx === highlightedClientIndex;
                      return (
                        <button
                          key={opt.id || 'select-default'}
                          type="button"
                          ref={(el) => {
                            if (isHighlighted && el) {
                              el.scrollIntoView({ block: 'nearest' });
                            }
                          }}
                          onMouseEnter={() => setHighlightedClientIndex(idx)}
                          onClick={() => handleSelectClient(opt.id, opt.buId)}
                          className={`w-full px-2.5 py-1.5 text-xs text-left rounded-lg flex items-center justify-between transition-colors ${
                            isHighlighted
                              ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 font-bold ring-1 ring-blue-500/30'
                              : isSelected
                                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                          }`}
                        >
                          <span className="truncate mr-2">{opt.name}</span>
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

          {/* Business Unit */}
          <div className="w-full sm:w-44 lg:w-48">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
              Business Unit <span className="text-red-500">*</span>
            </label>
            <select
              value={businessUnitId}
              onChange={(e) => setBusinessUnitId(e.target.value)}
              disabled={!selectedClientId || availableBUs.length === 0}
              className="w-full h-8 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="">Select Business Unit</option>
              {availableBUs.map((bu) => (
                <option key={bu.id} value={bu.id.toString()}>
                  {bu.unitName || bu.unitCode || `BU #${bu.id}`} (ID: {bu.id})
                </option>
              ))}
            </select>
          </div>

          {/* Mapping Template (Shown when client has templates) */}
          {clientTemplates.length > 0 && (
            <div className="w-full sm:w-44 lg:w-48">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span>Mapping Template</span>
                <span className="text-[10px] text-slate-400 font-normal">Optional</span>
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => {
                  userChangedTemplateRef.current = true;
                  setSelectedTemplateId(e.target.value);
                }}
                className="w-full h-8 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Default / Auto Detect</option>
                {clientTemplates.map((t) => (
                  <option key={t.id} value={t.id.toString()}>
                    {t.templateName || `Template #${t.id}`} (ID: {t.id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Order File Date */}
          <div className="w-full sm:w-40 lg:w-44">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
              Order File Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={orderFileDate}
              onChange={(e) => setOrderFileDate(e.target.value)}
              className="w-full h-8 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {/* Order File */}
          <div className="flex-1 min-w-[240px]">
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Order File (.xlsx, .csv) <span className="text-red-500">*</span>
              </label>
              {selectedFile && (
                <span
                  title={`Ready: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`}
                  className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 truncate max-w-[200px]"
                >
                  Ready: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </span>
              )}
            </div>
            <div className="flex h-8 items-center rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-blue-600 file:px-2 file:py-0.5 file:text-[11px] file:font-semibold file:text-white hover:file:bg-blue-700 cursor-pointer"
              />
            </div>
          </div>

          {/* Upload Button */}
          <div className="shrink-0">
            <button
              type="submit"
              disabled={uploading}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-bold text-white shadow hover:bg-blue-700 disabled:opacity-50 transition-all"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Upload Batch File
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

interface RecentOrderBatchesCardProps {
  onResumeBatch: (
    batchId: number,
    batchNo?: string,
    clientId?: number,
    businessUnitId?: number,
    clientName?: string
  ) => void;
}

// Helper to determine status details and UI badges
const getBatchStatusDetails = (b: BatchOrderItem) => {
  const totalCount = b.totalOrderCount ?? b.totalRows ?? 0;
  const passCount = b.passCount ?? b.savedRows ?? b.passRows ?? 0;
  const failCount = b.failCount ?? b.failedRows ?? 0;
  const warningCount = b.warningCount ?? b.warningRows ?? 0;

  // 1. Evaluate by numeric batchStatus enum first if present (highest priority from backend)
  const val = b.batchStatus !== undefined ? b.batchStatus : b.status;
  const num = Number(val);

  if (!isNaN(num) && num > 0) {
    switch (num) {
      case 1:
        return {
          code: 1,
          label: 'RECEIVED',
          badgeClass:
            'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
        };
      case 2:
        return {
          code: 2,
          label: 'VALIDATED',
          badgeClass:
            'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
        };
      case 3:
        return {
          code: 3,
          label: 'SUBMITTED',
          badgeClass:
            'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
        };
      case 4:
        return {
          code: 4,
          label: 'FAILED',
          badgeClass:
            'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
        };
      case 5:
        return {
          code: 5,
          label: 'MOVED / CANCELLED',
          badgeClass:
            'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        };
      default:
        break;
    }
  }

  // 2. If 0 failures and passCount > 0 (or passCount === totalCount), batch is PASSED/VALIDATED
  if (failCount === 0 && passCount > 0 && totalCount > 0) {
    return {
      code: 2,
      label: 'VALIDATED',
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    };
  }

  // 3. If there are warnings or passed rows, batch is in validation state
  if (warningCount > 0 || passCount > 0) {
    return {
      code: 2,
      label: 'VALIDATED',
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    };
  }

  // 4. If all failed (failCount > 0 with 0 warnings and 0 pass) -> FAILED
  if (failCount > 0 && passCount === 0 && warningCount === 0) {
    return {
      code: 4,
      label: 'FAILED',
      badgeClass:
        'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
    };
  }

  const str = String(val || '').toUpperCase();
  if (str.includes('RECEIV') || str.includes('UPLOAD')) {
    return {
      code: 1,
      label: 'RECEIVED',
      badgeClass:
        'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    };
  }
  if (str.includes('VALIDAT') || str.includes('PASS')) {
    return {
      code: 2,
      label: 'VALIDATED',
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    };
  }
  if (str.includes('SUBMIT')) {
    return {
      code: 3,
      label: 'SUBMITTED',
      badgeClass:
        'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    };
  }
  if (str.includes('FAIL')) {
    return {
      code: 4,
      label: 'FAILED',
      badgeClass:
        'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
    };
  }
  if (str.includes('MOVE') || str.includes('CANCEL')) {
    return {
      code: 5,
      label: 'MOVED / CANCELLED',
      badgeClass:
        'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    };
  }

  return {
    code: 0,
    label: str || 'UNKNOWN',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400',
  };
};

// Helper to determine Source details and UI badges
const getSourceDetails = (sourceId?: number | string) => {
  const num = Number(sourceId);
  switch (num) {
    case 1:
      return {
        code: 1,
        label: 'EXCEL',
        badgeClass:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      };
    case 2:
      return {
        code: 2,
        label: 'API',
        badgeClass:
          'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
      };
    case 3:
      return {
        code: 3,
        label: 'B2B',
        badgeClass:
          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      };
    case 4:
      return {
        code: 4,
        label: 'MANUAL',
        badgeClass:
          'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
      };
    default:
      return {
        code: 0,
        label: sourceId !== undefined && sourceId !== null ? String(sourceId) : 'EXCEL',
        badgeClass:
          'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400',
      };
  }
};

export const RecentOrderBatchesCard: React.FC<RecentOrderBatchesCardProps> = ({
  onResumeBatch,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [filterStartDate, setFilterStartDate] = useState<string>(todayStr);
  const [filterEndDate, setFilterEndDate] = useState<string>(todayStr);
  const [filterClientId, setFilterClientId] = useState<string>('ALL');
  const [filterBatchStatus, setFilterBatchStatus] = useState<string>('DEFAULT');
  const [filterSourceId, setFilterSourceId] = useState<string>('ALL');

  const [batchList, setBatchList] = useState<BatchOrderItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [batchToDelete, setBatchToDelete] = useState<BatchOrderItem | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const [filterClients, setFilterClients] = useState<ClientItem[]>([]);

  useEffect(() => {
    let isMounted = true;
    singleOrderService
      .getClients()
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setFilterClients(data);
        }
      })
      .catch((err) => {
        console.warn('Failed to load clients in recent batches filter:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const clientOptions =
    filterClients.length > 0
      ? filterClients.map((c) => ({
          id: c.id.toString(),
          name: `${c.clientName || c.clientCode}${c.clientCode ? ` (${c.clientCode})` : ''}`,
        }))
      : [
          { id: '6', name: 'AXIS BANK (AXIS)' },
          { id: '34', name: 'EARNEST' },
          { id: '35', name: 'XOXODAY' },
          { id: '36', name: 'HDFC BANK' },
          { id: '37', name: 'ICICI BANK' },
        ];

  const handleDownloadCount = async (
    e: React.MouseEvent,
    batchId: number | undefined,
    type: 'ALL' | 'PASS' | 'WARN' | 'FAIL',
    batchNo?: string
  ) => {
    e.stopPropagation();
    if (!batchId) return;
    const key = `${batchId}_${type}`;
    try {
      setDownloadingKey(key);
      await batchOrderService.downloadBatchOrders(batchId, type, batchNo);
    } catch (err) {
      console.error(`Failed to download ${type} orders for batch ${batchId}:`, err);
      alert(`Failed to download ${type} orders file. Please try again.`);
    } finally {
      setDownloadingKey(null);
    }
  };

  const fetchBatches = useCallback(async () => {
    setLoadingBatches(true);
    try {
      const res = await batchOrderService.getBatchList({
        startDate: filterStartDate,
        endDate: filterEndDate,
        clientId: filterClientId !== 'ALL' ? filterClientId : undefined,
        batchStatus:
          filterBatchStatus !== 'DEFAULT' && filterBatchStatus !== 'ALL'
            ? filterBatchStatus
            : undefined,
        sourceId: filterSourceId !== 'ALL' ? filterSourceId : undefined,
      });

      const list = Array.isArray(res) ? res : (res as any)?.data || [];
      console.log('[/order/batch/list in Step1UploadFile]:', list.length, 'batches:', list);
      if (Array.isArray(list)) {
        setBatchList(list);
      } else {
        setBatchList([]);
      }
    } catch (err) {
      console.warn('Could not fetch batch list:', err);
      setBatchList([]);
    } finally {
      setLoadingBatches(false);
    }
  }, [filterStartDate, filterEndDate, filterClientId, filterBatchStatus, filterSourceId]);

  useEffect(() => {
    fetchBatches();

    const handleRefresh = () => {
      fetchBatches();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('refreshRecentBatches', handleRefresh);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('refreshRecentBatches', handleRefresh);
      }
    };
  }, [fetchBatches]);

  const handleDeleteTrigger = (batch: BatchOrderItem) => {
    setBatchToDelete(batch);
  };

  const filteredBatches = batchList.filter((b) => {
    const matchesSearch =
      !searchQuery ||
      b.batchNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.clientName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.clientCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.programName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.orderFileName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(b.batchId || b.id).includes(searchQuery);

    if (!matchesSearch) return false;

    if (filterSourceId !== 'ALL' && b.sourceId !== undefined && b.sourceId !== null) {
      if (Number(b.sourceId) !== Number(filterSourceId)) {
        return false;
      }
    }

    const statusDetails = getBatchStatusDetails(b);

    if (filterBatchStatus === 'DEFAULT') {
      // By default display 2 (VALIDATED) and 1 (RECEIVED) status list
      return statusDetails.code === 1 || statusDetails.code === 2;
    } else if (filterBatchStatus !== 'ALL') {
      return statusDetails.code === Number(filterBatchStatus);
    }

    return true;
  });

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
        {/* Row 1: Title and date range on a single line */}
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Order Batches</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Fetched for date range ({filterStartDate} to {filterEndDate})
          </span>
        </div>

        {/* Row 2: All filters in next row */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {/* Date Range Picker */}
          <div className="flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800">
            <Calendar className="h-3 w-3 text-slate-400 shrink-0" />
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none text-xs"
            />
            <span className="text-slate-400 text-[11px]">to</span>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none text-xs"
            />
          </div>

          {/* Client Filter Dropdown */}
          <div className="flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800">
            <Filter className="h-3 w-3 text-slate-400 shrink-0" />
            <select
              value={filterClientId}
              onChange={(e) => setFilterClientId(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none text-xs font-medium cursor-pointer"
            >
              <option value="ALL">All Clients</option>
              {clientOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Source ID Filter Dropdown */}
          <div className="flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800">
            <Filter className="h-3 w-3 text-slate-400 shrink-0" />
            <select
              value={filterSourceId}
              onChange={(e) => setFilterSourceId(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none text-xs font-medium cursor-pointer"
            >
              <option value="ALL">All Sources (Default)</option>
              <option value="1">1: EXCEL</option>
              <option value="2">2: API</option>
              <option value="3">3: B2B</option>
              <option value="4">4: MANUAL</option>
            </select>
          </div>

          {/* Batch Status Filter Dropdown */}
          <div className="flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800">
            <Tag className="h-3 w-3 text-slate-400 shrink-0" />
            <select
              value={filterBatchStatus}
              onChange={(e) => setFilterBatchStatus(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none text-xs font-medium cursor-pointer"
            >
              <option value="DEFAULT">RECEIVED & VALIDATED</option>
              <option value="ALL">All Statuses</option>
              <option value="1">RECEIVED</option>
              <option value="2">VALIDATED</option>
              <option value="3">SUBMITTED</option>
              <option value="4">FAILED</option>
              <option value="5">MOVED / CANCELLED</option>
            </select>
          </div>

          {/* Refresh Button */}
          <button
            onClick={fetchBatches}
            title="Refresh order batches"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 transition-colors shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
          </button>

          {/* Search Box */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search batch or file..."
              className="h-7 w-44 sm:w-48 rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <Search className="absolute left-2 top-2 h-3 w-3 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">CLIENT NAME</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">BATCH NO & FILE</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">SOURCE</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">UPLOADED AT</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">STATUS</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">TOTAL</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">PASS</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">WARN</th>
              <th className="px-3 py-2 font-semibold uppercase text-[11px]">FAIL</th>
              <th className="px-3 py-2 text-center font-semibold uppercase text-[11px]">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loadingBatches ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-slate-500">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" />
                  <span className="mt-2 block text-xs">Loading order batches...</span>
                </td>
              </tr>
            ) : filteredBatches.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-slate-500">
                  No order batches found for date range ({filterStartDate} to {filterEndDate}) and
                  selected filters.
                </td>
              </tr>
            ) : (
              filteredBatches.map((b) => {
                const targetBatchId = b.batchId || b.id;
                const clientDisplayName = b.clientName || b.clientCode || 'N/A';
                const dateStr = b.uploadedAt
                  ? b.uploadedAt.replace('T', ' ').substring(0, 16)
                  : b.orderDate || new Date().toISOString().split('T')[0];
                const batchNoStr = b.batchNo || (targetBatchId ? `202600${targetBatchId}` : 'N/A');
                const totalCount = b.totalOrderCount ?? b.totalRows ?? 0;
                const passCount = b.passCount ?? b.savedRows ?? b.passRows ?? 0;
                const warningCount = b.warningCount ?? b.warningRows ?? 0;
                const failCount = b.failCount ?? b.failedRows ?? 0;
                const statusInfo = getBatchStatusDetails(b);
                const sourceInfo = getSourceDetails(b.sourceId);

                return (
                  <tr
                    key={targetBatchId || Math.random()}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                      <div>{clientDisplayName}</div>
                      {b.programName && (
                        <div className="text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                          {b.programName}
                        </div>
                      )}
                      {b.businessUnitName &&
                        b.businessUnitName.trim().toLowerCase() !==
                          clientDisplayName.trim().toLowerCase() &&
                        b.businessUnitName.trim().toLowerCase() !==
                          (b.clientCode || '').trim().toLowerCase() && (
                          <div className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                            {b.businessUnitName}
                          </div>
                        )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {batchNoStr}
                      </div>
                      {b.orderFileName && (
                        <div
                          className="flex items-center gap-1 text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate max-w-[180px]"
                          title={b.orderFileName}
                        >
                          <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">{b.orderFileName}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${sourceInfo.badgeClass}`}
                      >
                        {sourceInfo.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {dateStr}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={(e) => handleDownloadCount(e, targetBatchId, 'ALL', batchNoStr)}
                        disabled={downloadingKey === `${targetBatchId}_ALL`}
                        title="Click to download ALL orders excel"
                        className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer group transition-colors"
                      >
                        <span>{totalCount}</span>
                        {downloadingKey === `${targetBatchId}_ALL` ? (
                          <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                        ) : (
                          <Download className="h-3 w-3 text-slate-400 opacity-60 group-hover:opacity-100 group-hover:text-blue-600 transition-opacity" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={(e) => handleDownloadCount(e, targetBatchId, 'PASS', batchNoStr)}
                        disabled={downloadingKey === `${targetBatchId}_PASS`}
                        title="Click to download PASS orders excel"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 hover:underline cursor-pointer group transition-colors"
                      >
                        <span>{passCount}</span>
                        {downloadingKey === `${targetBatchId}_PASS` ? (
                          <Loader2 className="h-3 w-3 animate-spin text-emerald-600" />
                        ) : (
                          <Download className="h-3 w-3 text-emerald-500/60 opacity-60 group-hover:opacity-100 group-hover:text-emerald-600 transition-opacity" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={(e) => handleDownloadCount(e, targetBatchId, 'WARN', batchNoStr)}
                        disabled={downloadingKey === `${targetBatchId}_WARN`}
                        title="Click to download WARN orders excel"
                        className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 hover:underline cursor-pointer group transition-colors"
                      >
                        <span>{warningCount}</span>
                        {downloadingKey === `${targetBatchId}_WARN` ? (
                          <Loader2 className="h-3 w-3 animate-spin text-amber-600" />
                        ) : (
                          <Download className="h-3 w-3 text-amber-500/60 opacity-60 group-hover:opacity-100 group-hover:text-amber-600 transition-opacity" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={(e) => handleDownloadCount(e, targetBatchId, 'FAIL', batchNoStr)}
                        disabled={downloadingKey === `${targetBatchId}_FAIL`}
                        title="Click to download FAIL orders excel"
                        className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400 hover:text-red-700 hover:underline cursor-pointer group transition-colors"
                      >
                        <span>{failCount}</span>
                        {downloadingKey === `${targetBatchId}_FAIL` ? (
                          <Loader2 className="h-3 w-3 animate-spin text-red-600" />
                        ) : (
                          <Download className="h-3 w-3 text-red-500/60 opacity-60 group-hover:opacity-100 group-hover:text-red-600 transition-opacity" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      {statusInfo.label === 'SUBMITTED' || statusInfo.code === 3 ? (
                        <span className="text-slate-400 text-xs italic font-medium">Submitted</span>
                      ) : (
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() =>
                              targetBatchId &&
                              onResumeBatch(
                                targetBatchId,
                                batchNoStr,
                                b.clientId,
                                b.businessUnitId,
                                b.clientName
                              )
                            }
                            title="Resume Batch Wizard"
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 transition-colors"
                          >
                            <span>Resume</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => handleDeleteTrigger(b)}
                            title="Delete Batch"
                            className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-100 dark:bg-red-950 dark:text-red-400 transition-colors"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <DeleteBatchModal
        isOpen={!!batchToDelete}
        onClose={() => setBatchToDelete(null)}
        onSuccess={fetchBatches}
        batchToDelete={batchToDelete}
      />
    </div>
  );
};

// Backward compatibility export
export const Step1UploadFile = Step1UploadForm;
