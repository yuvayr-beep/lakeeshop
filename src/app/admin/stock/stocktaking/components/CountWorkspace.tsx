'use client';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Barcode, Download, Upload, Plus, Trash2, Edit2, ShieldCheck,
  CheckCircle2, AlertTriangle, ArrowLeft, Loader2, RotateCcw,
  Search, FileSpreadsheet, Layers, QrCode, Sparkles, PackagePlus,
  Send, RefreshCw
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  StocktakingSession, StocktakingEvent, StocktakingDetail,
  StocktakingDetailRequestDto, SESSION_STATUSES, DETAIL_STATUSES
} from '../types';
import { downloadBlob, getCurrentUserId, parseNdjsonOrJson } from '../utils';
import VarianceReviewModal from './VarianceReviewModal';
import OpenStockReconcileModal from './OpenStockReconcileModal';

interface CountWorkspaceProps {
  session: StocktakingSession;
  event?: StocktakingEvent | null;
  onBack: () => void;
  onSessionUpdated: (updatedSession: StocktakingSession) => void;
}

export default function CountWorkspace({
  session,
  event,
  onBack,
  onSessionUpdated
}: CountWorkspaceProps) {
  // Session details list
  const [details, setDetails] = useState<StocktakingDetail[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | '1' | '0' | '2'>('all');

  // Input tabs: 'scanner' | 'form' | 'excel'
  const [entryMode, setEntryMode] = useState<'scanner' | 'form' | 'excel'>('scanner');

  // Single Entry Form State
  const [formLocation, setFormLocation] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formBarcode, setFormBarcode] = useState('');
  const [formQty, setFormQty] = useState<number | ''>(1);
  const [formRemarks, setFormRemarks] = useState('');
  const [isSubmittingSingle, setIsSubmittingSingle] = useState(false);

  // Scanner Batch Mode State
  const [scannerLocation, setScannerLocation] = useState('RACK-A1');
  const [scannerSkuInput, setScannerSkuInput] = useState('');
  const [scannerQty, setScannerQty] = useState<number>(1);
  const [batchQueue, setBatchQueue] = useState<StocktakingDetailRequestDto[]>([]);
  const [isSubmittingBatch, setIsSubmittingBatch] = useState(false);
  const scannerInputRef = useRef<HTMLInputElement>(null);

  // Excel Upload State
  const [uploadingExcel, setUploadingExcel] = useState(false);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  // Modals
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);

  // Editing existing detail
  const [editingDetail, setEditingDetail] = useState<StocktakingDetail | null>(null);
  const [editQty, setEditQty] = useState<number | ''>('');
  const [editRemarks, setEditRemarks] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const isSessionEditable = session.status === 1; // Draft only
  const statusInfo = SESSION_STATUSES[session.status] || { label: 'Unknown', badge: 'bg-slate-100' };

  // Fetch Session Count Details
  const fetchDetails = async () => {
    setLoadingDetails(true);
    try {
      const res = await axiosInstance.get(`/stock/stocktaking-details`, {
        params: { sessionId: session.id, size: 500 },
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data]
      });
      const list = parseNdjsonOrJson<StocktakingDetail>(res.data);
      setDetails(list);
    } catch (err) {
      console.error('Error loading session details:', err);
      toast.error('Failed to load count details.');
    } finally {
      setLoadingDetails(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [session.id]);

  // Refresh Session metadata
  const reloadSession = async () => {
    try {
      const res = await axiosInstance.get(`/stock/stocktaking-sessions/${session.id}`);
      const fresh = res.data?.data || res.data;
      if (fresh && fresh.id) {
        onSessionUpdated(fresh);
      }
    } catch (err) {
      console.warn('Failed to refresh session:', err);
    }
    fetchDetails();
  };

  // Submit Session (Auditor locks entries: PATCH /status?status=2)
  const handleSubmitSession = async () => {
    if (!window.confirm('Are you sure you want to submit this counting session? All physical count details will be frozen into read-only mode for supervisor verification.')) {
      return;
    }

    try {
      const res = await axiosInstance.patch(`/stock/stocktaking-sessions/${session.id}/status?status=2`, null);
      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Session submitted successfully! Count details are now locked.');
        reloadSession();
      } else {
        toast.error(res.data?.message || 'Failed to submit session.');
      }
    } catch (err: any) {
      console.error('Error submitting session:', err);
      toast.error(err.response?.data?.message || 'Failed to submit session.');
    }
  };

  // Download Count Excel Template
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const res = await axiosInstance.get(`/stock/stocktaking-sessions/${session.id}/template`, {
        responseType: 'blob'
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      downloadBlob(blob, `stocktaking_count_template_session_${session.id}.xlsx`);
      toast.success('Count template downloaded successfully.');
    } catch (err) {
      console.error('Error downloading template:', err);
      toast.error('Failed to download counting template.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Bulk Excel Physical Count Upload
  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];

    setUploadingExcel(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await axiosInstance.post(
        `/stock/stocktaking-sessions/${session.id}/upload-details`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      const result = res.data?.data || res.data;
      if (result) {
        toast.success(`Processed ${result.totalRows || 0} rows: ${result.passRows || 0} passed, ${result.failRows || 0} failed.`);
      } else {
        toast.success('Physical count sheet uploaded successfully.');
      }
      fetchDetails();
    } catch (err: any) {
      console.error('Error uploading count sheet:', err);
      toast.error(err.response?.data?.message || 'Excel upload failed.');
    } finally {
      setUploadingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  // Single Item Count Submission
  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formLocation.trim() || !formSku.trim()) {
      toast.error('Location Code and SKU are mandatory.');
      return;
    }
    const qtyNum = Number(formQty);
    if (isNaN(qtyNum) || qtyNum < 0) {
      toast.error('Physical quantity must be a non-negative number.');
      return;
    }

    setIsSubmittingSingle(true);

    try {
      const res = await axiosInstance.post(
        `/stock/stocktaking-details?sessionId=${session.id}`,
        {
          locationCode: formLocation.trim().toUpperCase(),
          sku: formSku.trim(),
          barcode: formBarcode.trim() || null,
          physicalQty: qtyNum,
          remarks: formRemarks.trim() || undefined
        }
      );

      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Count record saved.');
        setFormSku('');
        setFormBarcode('');
        setFormQty(1);
        setFormRemarks('');
        fetchDetails();
      } else {
        toast.error(res.data?.message || 'Failed to save count.');
      }
    } catch (err: any) {
      console.error('Error saving single detail:', err);
      toast.error(err.response?.data?.message || 'Failed to save count.');
    } finally {
      setIsSubmittingSingle(false);
    }
  };

  // Add Item to Scanner Batch Queue
  const handleAddScannerItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannerLocation.trim()) {
      toast.error('Current location code is required.');
      return;
    }
    if (!scannerSkuInput.trim()) {
      toast.error('Please scan or enter product SKU / barcode.');
      return;
    }

    const newItem: StocktakingDetailRequestDto = {
      locationCode: scannerLocation.trim().toUpperCase(),
      sku: scannerSkuInput.trim(),
      barcode: '',
      physicalQty: scannerQty || 1,
      remarks: 'Barcode gun scan'
    };

    setBatchQueue((prev) => [newItem, ...prev]);
    setScannerSkuInput('');
    setScannerQty(1);
    if (scannerInputRef.current) scannerInputRef.current.focus();
  };

  // Submit High-Speed Batch to Backend
  const handleSubmitBatch = async () => {
    if (batchQueue.length === 0) return;

    setIsSubmittingBatch(true);

    try {
      const res = await axiosInstance.post(
        `/stock/stocktaking-details/batch?sessionId=${session.id}`,
        batchQueue
      );

      const result = res.data?.data || res.data;
      toast.success(`Batch saved! ${result?.passRows || batchQueue.length} counts ingested successfully.`);
      setBatchQueue([]);
      fetchDetails();
    } catch (err: any) {
      console.error('Batch save error:', err);
      toast.error(err.response?.data?.message || 'Batch save failed.');
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  // Edit Physical Count
  const handleSaveEdit = async () => {
    if (!editingDetail) return;
    const qty = Number(editQty);
    if (isNaN(qty) || qty < 0) {
      toast.error('Physical quantity must be a non-negative number.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await axiosInstance.put(`/stock/stocktaking-details/${editingDetail.id}`, {
        physicalQty: qty,
        remarks: editRemarks.trim()
      });
      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Physical count updated.');
        setEditingDetail(null);
        fetchDetails();
      } else {
        toast.error(res.data?.message || 'Failed to update count.');
      }
    } catch (err: any) {
      console.error('Error editing detail:', err);
      toast.error(err.response?.data?.message || 'Failed to update count.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Soft Delete / Void Detail
  const handleSoftDelete = async (detailId: number) => {
    if (!window.confirm('Void this count entry? (Row will be soft-deleted and preserved for audit safety)')) {
      return;
    }

    try {
      const res = await axiosInstance.delete(`/stock/stocktaking-details/${detailId}`);
      if (res.data?.code === 200 || res.status === 200) {
        toast.success('Count record marked as VOID.');
        fetchDetails();
      } else {
        toast.error(res.data?.message || 'Failed to void count.');
      }
    } catch (err: any) {
      console.error('Error voiding detail:', err);
      toast.error(err.response?.data?.message || 'Failed to void count.');
    }
  };

  // Filtered details
  const filteredDetails = useMemo(() => {
    return details.filter((d) => {
      if (statusFilter !== 'all' && String(d.status) !== statusFilter) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        d.sku?.toLowerCase().includes(q) ||
        d.productName?.toLowerCase().includes(q) ||
        d.locationCode?.toLowerCase().includes(q) ||
        d.barcode?.toLowerCase().includes(q) ||
        String(d.id).includes(q)
      );
    });
  }, [details, searchQuery, statusFilter]);

  // Aggregate stats
  const stats = useMemo(() => {
    const active = details.filter((d) => d.status !== 0);
    const totalPhysical = active.reduce((acc, d) => acc + (Number(d.physicalQty) || 0), 0);
    const totalSystem = active.reduce((acc, d) => acc + (Number(d.systemQty) || 0), 0);
    const netVariance = totalPhysical - totalSystem;
    const surplusCount = active.filter((d) => d.variance > 0).length;
    const deficitCount = active.filter((d) => d.variance < 0).length;
    const balancedCount = active.filter((d) => d.variance === 0).length;

    return {
      totalItems: active.length,
      totalPhysical,
      totalSystem,
      netVariance,
      surplusCount,
      deficitCount,
      balancedCount
    };
  }, [details]);

  return (
    <div className="space-y-6 w-full animate-in fade-in">
      {/* Top Navigation Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shrink-0"
            title="Back to Sessions"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base font-black text-slate-800 dark:text-slate-100">
                Session #{session.id}
              </h4>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusInfo.badge}`}>
                {statusInfo.label}
              </span>
              <span className="text-xs text-slate-400 font-medium">
                • {event?.eventName || `Event #${session.eventId}`}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Zone: <strong className="text-slate-700 dark:text-slate-300">{session.remarks || 'General'}</strong>
              {session.sessionDate && ` • ${new Date(session.sessionDate).toLocaleDateString()}`}
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Refresh */}
          <button
            onClick={reloadSession}
            disabled={loadingDetails}
            className="p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 transition-all"
            title="Refresh Details"
          >
            <RefreshCw size={14} className={loadingDetails ? 'animate-spin' : ''} />
          </button>

          {/* Download Count Template */}
          <button
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
            className="px-3.5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-all flex items-center gap-1.5"
            title="Download multi-sheet Excel template for physical counting"
          >
            {downloadingTemplate ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            Count Template (.xlsx)
          </button>

          {/* Submit Session (Auditor Freeze) */}
          {session.status === 1 && (
            <button
              onClick={handleSubmitSession}
              disabled={details.length === 0}
              className="px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
              title="Lock physical count entries for supervisor sign-off"
            >
              <Send size={13} />
              Submit Session
            </button>
          )}

          {/* Manager Variance Review */}
          <button
            onClick={() => setIsReviewModalOpen(true)}
            className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm transition-all flex items-center gap-1.5"
          >
            <ShieldCheck size={14} />
            Variance Review & Sign-Off
          </button>

          {/* Open Stock Upload Reconciliation */}
          {session.status === 3 && (
            <button
              onClick={() => setIsReconcileModalOpen(true)}
              className="px-4 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-md transition-all flex items-center gap-1.5"
            >
              <PackagePlus size={14} />
              Upload Open Stock
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Items</span>
          <span className="text-lg font-black text-slate-800 dark:text-slate-100 tabular-nums">{stats.totalItems}</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">System Qty</span>
          <span className="text-lg font-black text-slate-700 dark:text-slate-300 tabular-nums">{stats.totalSystem}</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Physical Qty</span>
          <span className="text-lg font-black text-blue-600 dark:text-blue-400 tabular-nums">{stats.totalPhysical}</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Net Variance</span>
          <span className={`text-lg font-black tabular-nums ${stats.netVariance > 0 ? 'text-emerald-600' : stats.netVariance < 0 ? 'text-rose-600' : 'text-slate-600'}`}>
            {stats.netVariance > 0 ? `+${stats.netVariance}` : stats.netVariance}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">Surplus (+units)</span>
          <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{stats.surplusCount}</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 block">Deficit (-units)</span>
          <span className="text-lg font-black text-rose-600 dark:text-rose-400 tabular-nums">{stats.deficitCount}</span>
        </div>
      </div>

      {/* Count Entry Section (Active when session is in Draft) */}
      {isSessionEditable ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {/* Mode Switcher Tabs */}
          <div className="bg-slate-50 dark:bg-slate-950 px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-xl">
              <button
                onClick={() => setEntryMode('scanner')}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  entryMode === 'scanner'
                    ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                <Barcode size={14} />
                High-Speed Scanner Batch
              </button>
              <button
                onClick={() => setEntryMode('form')}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  entryMode === 'form'
                    ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                <Plus size={14} />
                Single Count Entry
              </button>
              <button
                onClick={() => setEntryMode('excel')}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  entryMode === 'excel'
                    ? 'bg-white dark:bg-slate-900 text-[var(--primary)] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                <FileSpreadsheet size={14} />
                Bulk Excel Upload
              </button>
            </div>

            <span className="text-[11px] text-slate-500 font-semibold">
              Status: <span className="text-sky-600 font-bold">Draft (Editing Active)</span>
            </span>
          </div>

          <div className="p-5">
            {/* MODE 1: Scanner Batch Entry */}
            {entryMode === 'scanner' && (
              <div className="space-y-4">
                <form onSubmit={handleAddScannerItem} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Current Location Code *
                    </label>
                    <input
                      type="text"
                      value={scannerLocation}
                      onChange={(e) => setScannerLocation(e.target.value)}
                      placeholder="e.g. RACK-A1"
                      className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl font-mono uppercase font-bold"
                      required
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Scan SKU / Barcode * (Auto-Focus Ready)
                    </label>
                    <div className="relative">
                      <input
                        ref={scannerInputRef}
                        type="text"
                        value={scannerSkuInput}
                        onChange={(e) => setScannerSkuInput(e.target.value)}
                        placeholder="Scan or type product SKU / barcode gun input..."
                        className="w-full h-10 pl-3 pr-8 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl font-mono font-semibold"
                        required
                        autoFocus
                      />
                      <span className="absolute right-3 top-3 text-slate-400">
                        <Barcode size={15} />
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <div className="w-24">
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={scannerQty}
                        onChange={(e) => setScannerQty(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-center"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex-1 h-10 px-4 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      <Plus size={14} /> Add
                    </button>
                  </div>
                </form>

                {/* Batch Queue Preview */}
                {batchQueue.length > 0 && (
                  <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/40 bg-sky-50/30 dark:bg-sky-955/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-sky-800 dark:text-sky-300">
                        Batch Scanned Queue ({batchQueue.length} items ready to save)
                      </span>
                      <button
                        onClick={() => setBatchQueue([])}
                        className="text-[10px] font-bold text-rose-500 hover:text-rose-700"
                      >
                        Clear Queue
                      </button>
                    </div>

                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                      {batchQueue.map((item, idx) => (
                        <div key={`queue-${idx}`} className="px-3 py-2 flex items-center justify-between">
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            <strong>{item.locationCode}</strong>: {item.sku}
                          </span>
                          <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                            Qty: {item.physicalQty}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={handleSubmitBatch}
                      disabled={isSubmittingBatch}
                      className="w-full py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                    >
                      {isSubmittingBatch ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Save Batch to Session ({batchQueue.length} Items)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* MODE 2: Single Count Entry */}
            {entryMode === 'form' && (
              <form onSubmit={handleSingleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Location Code *
                    </label>
                    <input
                      type="text"
                      value={formLocation}
                      onChange={(e) => setFormLocation(e.target.value)}
                      placeholder="e.g. RACK-A1"
                      className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl font-mono uppercase font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Product SKU *
                    </label>
                    <input
                      type="text"
                      value={formSku}
                      onChange={(e) => setFormSku(e.target.value)}
                      placeholder="e.g. PRD-1001"
                      className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl font-mono font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Unit Barcode (Optional)
                    </label>
                    <input
                      type="text"
                      value={formBarcode}
                      onChange={(e) => setFormBarcode(e.target.value)}
                      placeholder="e.g. bc-9921"
                      className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Physical Qty Counted *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formQty}
                      onChange={(e) => setFormQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                      placeholder="1"
                      className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-bold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                    Auditor Remarks
                  </label>
                  <input
                    type="text"
                    value={formRemarks}
                    onChange={(e) => setFormRemarks(e.target.value)}
                    placeholder="e.g. Recounted shelf, found misplaced carton..."
                    className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmittingSingle || !formLocation || !formSku}
                    className="px-6 py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSubmittingSingle ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    Save Count Tally
                  </button>
                </div>
              </form>
            )}

            {/* MODE 3: Bulk Excel Upload */}
            {entryMode === 'excel' && (
              <div className="space-y-4">
                <div className="p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[var(--primary)] rounded-2xl text-center bg-slate-50/50 dark:bg-slate-950 transition-all">
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx, .xls"
                    onChange={handleUploadExcel}
                    className="hidden"
                  />
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <FileSpreadsheet size={24} />
                    </div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Upload Completed Physical Count Spreadsheet (.xlsx)
                    </span>
                    <p className="text-[11px] text-slate-400 max-w-sm">
                      Columns parsed: <code>Location Code</code>, <code>SKU</code>, <code>Unit Barcode</code>, <code>Physical Qty</code>, <code>Remarks</code>. Zero DB IDs required.
                    </p>
                    <button
                      type="button"
                      onClick={() => excelInputRef.current?.click()}
                      disabled={uploadingExcel}
                      className="mt-2 px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {uploadingExcel ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                      Choose File to Upload
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 text-xs font-semibold">
            <ShieldCheck size={16} className="text-amber-500" />
            <span>Counting entries are frozen because this session is in <strong>{statusInfo.label}</strong> status.</span>
          </div>
          <span className="text-[11px] text-slate-500">Read-Only Mode</span>
        </div>
      )}

      {/* Physical vs System Variance Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Table Controls */}
        <div className="bg-slate-50 dark:bg-slate-950 px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h6 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Count Tallies & Variance Breakdown ({filteredDetails.length})
            </h6>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Search */}
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, name, location..."
                className="w-48 sm:w-60 h-9 pl-3 pr-8 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-[var(--primary)]"
              />
              <Search size={13} className="absolute right-2.5 top-2.5 text-slate-400" />
            </div>

            {/* Filter by status */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none"
            >
              <option value="all">All Details</option>
              <option value="1">Active Counts Only</option>
              <option value="0">Void Records</option>
              <option value="2">Corrected (Reconciled)</option>
            </select>
          </div>
        </div>

        {/* Table Content */}
        {loadingDetails ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
            <span>Loading count details & calculating variances...</span>
          </div>
        ) : filteredDetails.length === 0 ? (
          <div className="py-20 text-center text-xs text-slate-400">
            No count records found for this session. Use the entry panel above to start counting.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase text-[10px]">
                  <th className="py-3 px-4 text-center w-12">#</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Product SKU & Name</th>
                  <th className="py-3 px-4 text-center">System Qty</th>
                  <th className="py-3 px-4 text-center">Physical Qty</th>
                  <th className="py-3 px-4 text-center">Variance</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Remarks</th>
                  {isSessionEditable && <th className="py-3 px-4 text-center w-24">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                {filteredDetails.map((detail, idx) => {
                  const detailStatus = DETAIL_STATUSES[detail.status] || { label: 'Active', badge: 'bg-emerald-50 text-emerald-700' };
                  const isVoid = detail.status === 0;

                  return (
                    <tr
                      key={`detail-${detail.id || idx}`}
                      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                        isVoid ? 'opacity-50 bg-slate-50/40 dark:bg-slate-900/40' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-mono text-slate-400 text-[11px]">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 uppercase bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                          {detail.locationCode || `LOC-${detail.locationId}`}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {detail.productName || detail.sku || `Product #${detail.productId}`}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                          <span>SKU: {detail.sku || `ID-${detail.productId}`}</span>
                          {detail.barcode && <span>Barcode: {detail.barcode}</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center font-bold tabular-nums text-slate-600 dark:text-slate-400">
                        {detail.systemQty}
                      </td>
                      <td className="py-3 px-4 text-center font-black tabular-nums text-blue-600 dark:text-blue-400">
                        {detail.physicalQty}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                          detail.variance > 0
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : detail.variance < 0
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}>
                          {detail.variance > 0 ? `+${detail.variance} Surplus` : detail.variance < 0 ? `${detail.variance} Deficit` : 'Balanced'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${detailStatus.badge}`}>
                          {detailStatus.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-500 max-w-[160px] truncate" title={detail.remarks || ''}>
                        {detail.remarks || '—'}
                      </td>
                      {isSessionEditable && (
                        <td className="py-3 px-4 text-center">
                          {!isVoid && (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => {
                                  setEditingDetail(detail);
                                  setEditQty(detail.physicalQty);
                                  setEditRemarks(detail.remarks || '');
                                }}
                                className="p-1 text-slate-500 hover:text-[var(--primary)] hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-all"
                                title="Edit Physical Count"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                onClick={() => handleSoftDelete(detail.id)}
                                className="p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-all"
                                title="Void Count Record"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Detail Modal */}
      {editingDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl p-5 space-y-4">
            <h5 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Edit Physical Count
            </h5>
            <div className="text-xs text-slate-500 space-y-1">
              <div>SKU: <strong className="text-slate-800 dark:text-slate-200">{editingDetail.sku}</strong></div>
              <div>Location: <strong className="text-slate-800 dark:text-slate-200">{editingDetail.locationCode}</strong></div>
              <div>System Qty: <strong>{editingDetail.systemQty}</strong></div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                New Physical Qty *
              </label>
              <input
                type="number"
                min={0}
                value={editQty}
                onChange={(e) => setEditQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1">
                Audit Reason / Remarks
              </label>
              <input
                type="text"
                value={editRemarks}
                onChange={(e) => setEditRemarks(e.target.value)}
                placeholder="Recounted after inspection..."
                className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDetail(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSavingEdit || editQty === ''}
                className="px-4 py-2 text-xs font-bold bg-[var(--primary)] text-white rounded-xl shadow-md"
              >
                {isSavingEdit ? 'Saving...' : 'Update Count'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Variance Review Modal */}
      <VarianceReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        session={session}
        event={event}
        onSessionUpdated={reloadSession}
        onOpenReconcile={() => setIsReconcileModalOpen(true)}
      />

      {/* Open Stock Reconcile Modal */}
      <OpenStockReconcileModal
        isOpen={isReconcileModalOpen}
        onClose={() => setIsReconcileModalOpen(false)}
        session={session}
        onSuccess={reloadSession}
      />
    </div>
  );
}
