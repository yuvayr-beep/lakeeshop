'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Truck,
  Search,
  RefreshCw,
  Download,
  Upload,
  Edit3,
  Trash2,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Package,
  DollarSign,
  Scale,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  pricingService,
  CourierActualCostItem,
  CourierPartnerOption,
} from '@/services/pricing.service';

const PER_PAGE_OPTIONS = [10, 20, 50, 100];

interface CarrierBillUploadResult {
  success: boolean;
  fileName?: string;
  message: string;
  timestamp?: string;
  totalCount?: number;
  passedCount?: number;
  matchedCount?: number;
  unmatchedCount?: number;
  failedCount?: number;
  errors: any[];
}

export default function CarrierBillIngestionClient() {
  const [actuals, setActuals] = useState<CourierActualCostItem[]>([]);
  const [couriers, setCouriers] = useState<CourierPartnerOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [selectedCourier, setSelectedCourier] = useState<string>('ALL');
  const [searchAwb, setSearchAwb] = useState<string>('');

  // Pagination (client-side)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(20);

  // Upload area state
  const [showUploadArea, setShowUploadArea] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<CarrierBillUploadResult | null>(null);

  // Edit Modal
  const [editingItem, setEditingItem] = useState<CourierActualCostItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    courierCode: '',
    awbNumber: '',
    billedWeight: 0,
    actualCost: 0,
  });
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  // Delete State
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Load couriers
  useEffect(() => {
    pricingService.getCourierPartners().then((res) => setCouriers(res));
  }, []);

  // Fetch actuals
  const fetchActuals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pricingService.getCourierActuals({
        courierCode: selectedCourier !== 'ALL' ? selectedCourier : undefined,
        awbNumber: searchAwb.trim() || undefined,
      });
      setActuals(data);
    } catch (err: any) {
      console.error('Failed to fetch courier actuals:', err);
      toast.error('Failed to load courier actuals');
    } finally {
      setLoading(false);
    }
  }, [selectedCourier, searchAwb]);

  useEffect(() => {
    fetchActuals();
  }, [fetchActuals]);

  // Filtered actuals
  const filteredActuals = useMemo(() => {
    return actuals.filter((item) => {
      if (selectedCourier !== 'ALL' && item.courierCode?.toUpperCase() !== selectedCourier.toUpperCase()) {
        return false;
      }
      if (searchAwb) {
        const q = searchAwb.toLowerCase();
        const awb = (item.awbNumber || '').toLowerCase();
        const code = (item.courierCode || '').toLowerCase();
        if (!awb.includes(q) && !code.includes(q)) return false;
      }
      return true;
    });
  }, [actuals, selectedCourier, searchAwb]);

  // Metrics
  const metrics = useMemo(() => {
    const totalAwbs = filteredActuals.length;
    const totalFreight = filteredActuals.reduce((acc, a) => acc + (a.actualCost || 0), 0);
    const avgCost = totalAwbs > 0 ? totalFreight / totalAwbs : 0;
    const uniqueCarriers = new Set(filteredActuals.map((a) => a.courierCode)).size;
    return { totalAwbs, totalFreight, avgCost, uniqueCarriers };
  }, [filteredActuals]);

  // Pagination slice
  const paginatedActuals = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredActuals.slice(start, start + itemsPerPage);
  }, [filteredActuals, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredActuals.length / itemsPerPage));

  // Template Download Handler
  const handleDownloadTemplate = async () => {
    const toastId = toast.loading('Downloading courier bill upload template...');
    try {
      await pricingService.downloadCourierBillTemplate();
      toast.success('Template downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to download carrier template', { id: toastId });
    }
  };

  // Drag and drop handlers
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
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setSelectedFile(file);
    }
  };

  // Upload Carrier Bill Handler
  const handleUploadBill = async () => {
    if (!selectedFile) {
      toast.error('Please choose an Excel file to upload');
      return;
    }
    setUploading(true);
    const uploadedFileName = selectedFile.name;
    const toastId = toast.loading('Uploading and ingesting carrier invoice actuals...');
    try {
      const rawRes = await pricingService.uploadCourierBill(selectedFile);
      let parsedRes: any = rawRes;
      if (typeof rawRes === 'string') {
        try {
          parsedRes = JSON.parse(rawRes);
        } catch {
          parsedRes = { success: true, message: rawRes };
        }
      }

      const payloadData = parsedRes?.data && typeof parsedRes.data === 'object' ? parsedRes.data : parsedRes || {};
      const errorsList: any[] = Array.isArray(payloadData?.errors)
        ? payloadData.errors
        : Array.isArray(parsedRes?.errors)
          ? parsedRes.errors
          : [];

      const totalCount =
        typeof payloadData?.totalCount === 'number' ? payloadData.totalCount : undefined;
      const passedCount =
        typeof payloadData?.passedCount === 'number' ? payloadData.passedCount : undefined;
      const matchedCount =
        typeof payloadData?.matchedCount === 'number' ? payloadData.matchedCount : undefined;
      const unmatchedCount =
        typeof payloadData?.unmatchedCount === 'number' ? payloadData.unmatchedCount : undefined;
      const failedCount =
        typeof payloadData?.failedCount === 'number' ? payloadData.failedCount : errorsList.length;

      const isSuccess = parsedRes?.success !== false;
      const summaryMsg =
        parsedRes?.message ||
        (isSuccess
          ? 'Carrier bill uploaded and recorded successfully!'
          : 'Carrier bill upload completed with errors.');

      if (!isSuccess || ((failedCount ?? 0) > 0 && (passedCount ?? 0) === 0)) {
        toast.error(summaryMsg, { id: toastId });
      } else if ((failedCount ?? 0) > 0 || errorsList.length > 0) {
        toast.warning(summaryMsg, { id: toastId });
      } else {
        toast.success(summaryMsg, { id: toastId });
      }

      setUploadResult({
        success: isSuccess,
        fileName: uploadedFileName,
        message: summaryMsg,
        timestamp: parsedRes?.timestamp,
        totalCount,
        passedCount,
        matchedCount,
        unmatchedCount,
        failedCount,
        errors: errorsList,
      });

      setSelectedFile(null);
      setShowUploadArea(false);
      fetchActuals();
    } catch (err: any) {
      console.error(err);
      const errData = err?.response?.data;
      const nestedData = errData?.data && typeof errData.data === 'object' ? errData.data : errData;
      const errMsg =
        errData?.message || err?.message || 'Failed to upload carrier bill';
      const errorsList: any[] = Array.isArray(nestedData?.errors)
        ? nestedData.errors
        : Array.isArray(errData?.errors)
          ? errData.errors
          : [errMsg];

      toast.error(errMsg, { id: toastId });
      setUploadResult({
        success: false,
        fileName: uploadedFileName,
        message: errMsg,
        timestamp: errData?.timestamp,
        totalCount: typeof nestedData?.totalCount === 'number' ? nestedData.totalCount : undefined,
        passedCount: typeof nestedData?.passedCount === 'number' ? nestedData.passedCount : undefined,
        matchedCount: typeof nestedData?.matchedCount === 'number' ? nestedData.matchedCount : undefined,
        unmatchedCount: typeof nestedData?.unmatchedCount === 'number' ? nestedData.unmatchedCount : undefined,
        failedCount: typeof nestedData?.failedCount === 'number' ? nestedData.failedCount : errorsList.length,
        errors: errorsList,
      });
    } finally {
      setUploading(false);
    }
  };

  // Edit Single AWB
  const handleOpenEdit = (item: CourierActualCostItem) => {
    setEditingItem(item);
    setEditFormData({
      courierCode: item.courierCode,
      awbNumber: item.awbNumber,
      billedWeight: item.billedWeight || 0.5,
      actualCost: item.actualCost || 0,
    });
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setIsUpdating(true);
    try {
      await pricingService.updateCourierActual(editingItem.id, editFormData);
      toast.success(`Updated actual cost for AWB ${editingItem.awbNumber}`);
      setEditingItem(null);
      fetchActuals();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to update AWB actual cost');
    } finally {
      setIsUpdating(false);
    }
  };

  // Delete Single AWB
  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this recorded courier actual?')) return;
    setDeletingId(id);
    try {
      await pricingService.deleteCourierActual(id);
      toast.success('Courier actual deleted');
      fetchActuals();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to delete courier actual');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Recorded AWBs
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {metrics.totalAwbs.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Package size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Billed Freight
            </p>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              ₹{metrics.totalFreight.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <DollarSign size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Cost / Shipment
            </p>
            <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              ₹{metrics.avgCost.toFixed(2)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Truck size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Carriers
            </p>
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {metrics.uniqueCarriers}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Scale size={20} />
          </div>
        </div>
      </div>

      {/* Upload Zone (Collapsible) */}
      {showUploadArea && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 dark:border-blue-900/50 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Upload size={18} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Carrier Bill Ingestion Dropzone
              </h3>
            </div>
            <button
              onClick={() => setShowUploadArea(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={16} />
            </button>
          </div>

          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-900/10'
                : 'border-slate-300 dark:border-slate-700 hover:border-blue-400'
            }`}
          >
            <input
              type="file"
              id="bill-upload-input"
              accept=".xlsx,.xls"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setSelectedFile(e.target.files[0]);
                }
              }}
              className="hidden"
            />
            <label
              htmlFor="bill-upload-input"
              className="cursor-pointer flex flex-col items-center justify-center gap-2"
            >
              <FileSpreadsheet size={36} className="text-blue-600 dark:text-blue-400" />
              <p className="font-semibold text-slate-700 dark:text-slate-200 text-xs">
                {selectedFile ? selectedFile.name : 'Select or drag & drop carrier invoice .xlsx here'}
              </p>
              <p className="text-[11px] text-slate-400">
                Requires Courier Code, AWB Number, Billed Weight, and Actual Cost columns
              </p>
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium"
            >
              <Download size={13} />
              Download official Carrier Bill Template (.xlsx)
            </button>

            <button
              type="button"
              onClick={handleUploadBill}
              disabled={!selectedFile || uploading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              {uploading ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}
              Ingest Carrier Bill
            </button>
          </div>
        </div>
      )}

      {/* Filter and Action Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Carrier filter */}
          <div className="w-full sm:w-48">
            <select
              value={selectedCourier}
              onChange={(e) => {
                setSelectedCourier(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="ALL">All Carriers</option>
              {couriers.map((c) => (
                <option key={c.id || c.courierCode} value={c.courierCode}>
                  {c.courierName} ({c.courierCode})
                </option>
              ))}
            </select>
          </div>

          {/* AWB search */}
          <div className="relative flex-1 min-w-[200px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search AWB Number / Courier..."
              value={searchAwb}
              onChange={(e) => {
                setSearchAwb(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          {(selectedCourier !== 'ALL' || searchAwb) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCourier('ALL');
                setSearchAwb('');
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              Clear
            </button>
          )}

          <div className="flex-1" />

          <button
            type="button"
            onClick={fetchActuals}
            className="h-9 w-9 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Refresh List"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="h-9 px-3 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Download size={14} className="text-blue-600 dark:text-blue-400" />
            Bill Template
          </button>

          <button
            type="button"
            onClick={() => setShowUploadArea((prev) => !prev)}
            className="h-9 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Upload size={14} />
            {showUploadArea ? 'Hide Upload Zone' : 'Upload Carrier Bill'}
          </button>
        </div>
      </div>

      {/* Actuals Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Carrier</th>
                <th className="py-3 px-4">AWB Number</th>
                <th className="py-3 px-4 text-center">Billed Weight</th>
                <th className="py-3 px-4 text-right">Actual Billed Freight (₹)</th>
                <th className="py-3 px-4">Recorded Date</th>
                <th className="py-3 px-4">Uploaded By</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={20} className="animate-spin text-blue-600" />
                      <span>Loading carrier actuals...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedActuals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Truck size={28} className="text-slate-300 dark:text-slate-600" />
                      <span>No carrier actuals recorded matching filters</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedActuals.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.courierName || item.courierCode}
                      </span>
                      <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 font-mono text-slate-600 dark:text-slate-400">
                        {item.courierCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {item.awbNumber}
                    </td>
                    <td className="py-3 px-4 text-center text-slate-700 dark:text-slate-300">
                      {item.billedWeight ? `${item.billedWeight} kg` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(item.actualCost || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {item.createdByName || 'Operations'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                        title="Edit Cost"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={deletingId === item.id}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                        title="Delete Record"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300 font-medium"
            >
              {PER_PAGE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <span className="ml-2">
              Showing {filteredActuals.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredActuals.length)} of {filteredActuals.length} records
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 font-medium">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => (p < totalPages ? p + 1 : p))}
              disabled={currentPage >= totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Edit Single Actual Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit AWB Actual Freight Cost
                </h3>
                <p className="text-xs font-mono text-blue-600 dark:text-blue-400 mt-0.5">
                  AWB: {editingItem.awbNumber}
                </p>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Carrier Code
                </label>
                <input
                  type="text"
                  value={editFormData.courierCode}
                  onChange={(e) =>
                    setEditFormData((prev) => ({ ...prev, courierCode: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  AWB Number
                </label>
                <input
                  type="text"
                  value={editFormData.awbNumber}
                  onChange={(e) =>
                    setEditFormData((prev) => ({ ...prev, awbNumber: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Billed Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.billedWeight}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        billedWeight: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Actual Freight Cost (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.actualCost}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        actualCost: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-emerald-600 dark:text-emerald-400 font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isUpdating}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isUpdating ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Response & Errors Popup Modal */}
      {uploadResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    !uploadResult.success
                      ? 'bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400'
                      : (uploadResult.failedCount ?? 0) > 0 || uploadResult.errors.length > 0
                        ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {!uploadResult.success ? (
                    <AlertCircle size={20} />
                  ) : (uploadResult.failedCount ?? 0) > 0 || uploadResult.errors.length > 0 ? (
                    <AlertTriangle size={20} />
                  ) : (
                    <CheckCircle2 size={20} />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {!uploadResult.success
                      ? 'Carrier Bill Upload Failed'
                      : (uploadResult.failedCount ?? 0) > 0 || uploadResult.errors.length > 0
                        ? 'Upload Completed with Errors'
                        : 'Carrier Bill Upload Completed'}
                  </h3>
                  {uploadResult.fileName && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                      {uploadResult.fileName}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUploadResult(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Close summary modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* API Response Message */}
            <div
              className={`rounded-2xl border p-3.5 text-xs font-medium leading-relaxed ${
                !uploadResult.success
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300'
                  : (uploadResult.failedCount ?? 0) > 0 || uploadResult.errors.length > 0
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {uploadResult.message}
            </div>

            {/* Counts Breakdown */}
            {(uploadResult.totalCount !== undefined ||
              uploadResult.passedCount !== undefined ||
              uploadResult.matchedCount !== undefined ||
              uploadResult.unmatchedCount !== undefined ||
              uploadResult.failedCount !== undefined) && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Total Rows
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {(uploadResult.totalCount ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Passed
                  </p>
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {(uploadResult.passedCount ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Matched
                  </p>
                  <p className="text-sm font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                    {(uploadResult.matchedCount ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Unmatched
                  </p>
                  <p className="text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                    {(uploadResult.unmatchedCount ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Failed
                  </p>
                  <p className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                    {(uploadResult.failedCount ?? 0).toLocaleString()}
                  </p>
                </div>
              </div>
            )}

            {/* Error List */}
            {uploadResult.errors.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertCircle size={14} />
                    Errors ({uploadResult.errors.length})
                  </h4>
                </div>
                <div className="max-h-64 overflow-y-auto rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/30 dark:bg-slate-950 divide-y divide-rose-100 dark:divide-slate-800">
                  {uploadResult.errors.map((errItem, idx) => {
                    const isObj = errItem && typeof errItem === 'object';
                    const rowLabel = isObj
                      ? errItem.rowNumber ?? errItem.row ?? errItem.line ?? idx + 1
                      : idx + 1;
                    const awbLabel = isObj
                      ? errItem.awbNumber ?? errItem.awb ?? errItem.identifier
                      : undefined;
                    const errText = isObj
                      ? errItem.message ||
                        errItem.error ||
                        errItem.reason ||
                        errItem.detail ||
                        JSON.stringify(errItem)
                      : String(errItem);

                    return (
                      <div
                        key={idx}
                        className="px-3.5 py-2.5 text-xs flex items-start gap-2.5 text-slate-700 dark:text-slate-200"
                      >
                        <span className="shrink-0 px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-mono text-[11px] font-semibold">
                          #{rowLabel}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          {awbLabel && (
                            <p className="font-mono font-semibold text-slate-900 dark:text-white">
                              AWB: {String(awbLabel)}
                            </p>
                          )}
                          <p className="text-rose-700 dark:text-rose-300 break-words">
                            {errText}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>No row errors reported.</span>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={() => setUploadResult(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
