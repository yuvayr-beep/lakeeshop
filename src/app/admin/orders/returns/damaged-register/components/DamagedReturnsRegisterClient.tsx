'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Search,
  Filter,
  Download,
  Calendar,
  Package,
  Truck,
  RotateCcw,
  Copy,
  Check,
  Eye,
  Camera,
  History,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertTriangle,
  Clock,
  Layers,
  MapPin,
  CheckCircle2,
  Image as ImageIcon,
  FileSpreadsheet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DamagedRecordItem,
  DamagedAuditLogItem,
  DamagedRecordsFilter,
} from '@/types/returns';
import { returnsService } from '@/services/returns.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

export default function DamagedReturnsRegisterClient() {
  const [loading, setLoading] = useState<boolean>(true);
  const [records, setRecords] = useState<DamagedRecordItem[]>([]);

  // Filters
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'COURIER_RETURN' | 'REVERSE_PICKUP'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modals & Drawers
  const [selectedRecordForDetails, setSelectedRecordForDetails] = useState<DamagedRecordItem | null>(null);
  const [selectedRecordForPhoto, setSelectedRecordForPhoto] = useState<DamagedRecordItem | null>(null);
  const [selectedRecordForAudit, setSelectedRecordForAudit] = useState<DamagedRecordItem | null>(null);
  const [auditLogs, setAuditLogs] = useState<DamagedAuditLogItem[]>([]);
  const [loadingAudit, setLoadingAudit] = useState<boolean>(false);

  // Add photo state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);

  // Lightbox
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const data = await returnsService.getDamagedRecords({
        source: sourceFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        search: searchQuery || undefined,
      });

      // If backend returns empty, provide initial seed records from session or sample quarantined entries
      if (data.length === 0) {
        const sessionStored = returnsService.loadSessionHistory();
        const damagedFromSession = sessionStored
          .filter((s) => s.stockStatus !== 'AVAILABLE')
          .map((s, idx) => ({
            id: s.id,
            damagedCode: `#DMG-${3000 + idx}`,
            productName: s.productName,
            sku: s.sku || 'SKU-PRD-102',
            brand: 'Lakee Brand',
            source: s.returnCategory === 'RTO' ? 'COURIER_RETURN' : 'REVERSE_PICKUP',
            awbNumber: s.identifier,
            packRefNo: s.orderRefNo,
            orderRefNo: s.orderRefNo,
            clientName: s.clientName || 'Partner Client',
            courierName: 'DELHIVERY',
            quantity: 1,
            createdAt: new Date(s.timestamp).toISOString(),
            daysInQuarantine: 1,
            remarks: s.remarks || 'Quarantined transit damage observed at desk intake',
            evidenceFileUrls: s.evidenceFileUrl ? [s.evidenceFileUrl] : [],
            status: s.stockStatus,
            resolutionStatus: 'Awaiting Technical Review',
            operatorName: 'Desk Operator',
          }));

        setRecords(damagedFromSession);
      } else {
        setRecords(data);
      }
    } catch (err: any) {
      console.error('Failed to load damaged records:', err);
      toast.error('Failed to load damaged returns register');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [sourceFilter, fromDate, toDate]);

  // Open Audit Drawer
  const handleOpenAudit = async (record: DamagedRecordItem) => {
    setSelectedRecordForAudit(record);
    try {
      setLoadingAudit(true);
      const logs = await returnsService.getDamagedAudit(record.id);
      setAuditLogs(logs);
    } catch (err) {
      toast.error('Failed to load audit history');
    } finally {
      setLoadingAudit(false);
    }
  };

  // Handle Attach Photo
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleUploadAdditionalPhoto = async () => {
    if (!selectedRecordForPhoto || !photoFile) return;

    try {
      setUploadingPhoto(true);
      const url = await returnsService.attachDamagedMedia(selectedRecordForPhoto.id, photoFile);

      // Update record in local state
      setRecords((prev) =>
        prev.map((rec) => {
          if (rec.id === selectedRecordForPhoto.id) {
            const urls = rec.evidenceFileUrls ? [...rec.evidenceFileUrls, url] : [url];
            return { ...rec, evidenceFileUrls: urls };
          }
          return rec;
        })
      );

      toast.success('Additional photo attached successfully');
      setSelectedRecordForPhoto(null);
      setPhotoFile(null);
      setPhotoPreview(null);
    } catch (err) {
      toast.error('Failed to attach photo to damaged record');
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Export Excel
  const handleExportExcel = async () => {
    try {
      setDownloadingExcel(true);
      await returnsService.downloadDamagedExcel({
        source: sourceFilter,
      });
      toast.success('Damaged register Excel exported successfully');
    } catch (err) {
      // Fallback CSV export
      handleFallbackExportCSV();
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleFallbackExportCSV = () => {
    if (filteredRecords.length === 0) {
      toast.error('No damaged records to export.');
      return;
    }

    const headers = [
      'Damaged ID',
      'Product Name',
      'SKU',
      'Origin Source',
      'AWB Number',
      'Order Ref',
      'Client',
      'Intake Date',
      'Days Quarantined',
      'Status',
      'Remarks',
      'Proof Photos',
    ];

    const rows = filteredRecords.map((r) => [
      `"${r.damagedCode || r.id}"`,
      `"${r.productName.replace(/"/g, '""')}"`,
      `"${r.sku || ''}"`,
      r.source,
      `"${r.awbNumber || ''}"`,
      `"${r.orderRefNo || ''}"`,
      `"${r.clientName || ''}"`,
      `"${new Date(r.createdAt).toLocaleString()}"`,
      r.daysInQuarantine ?? 1,
      r.status,
      `"${(r.remarks || '').replace(/"/g, '""')}"`,
      `"${(r.evidenceFileUrls || []).join(' | ')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `damaged_returns_register_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Damaged register exported as CSV.');
  };

  const copyToClipboard = (text: string, key: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied "${text}"`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Client-side filtering
  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      if (sourceFilter !== 'ALL' && rec.source !== sourceFilter) return false;
      if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const pMatch = rec.productName.toLowerCase().includes(q);
        const skuMatch = rec.sku?.toLowerCase().includes(q);
        const awbMatch = rec.awbNumber?.toLowerCase().includes(q);
        const packMatch = rec.packRefNo?.toLowerCase().includes(q);
        const dmgMatch = rec.damagedCode?.toLowerCase().includes(q);
        const remMatch = rec.remarks?.toLowerCase().includes(q);
        return pMatch || skuMatch || awbMatch || packMatch || dmgMatch || remMatch;
      }
      return true;
    });
  }, [records, sourceFilter, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  const rtoCount = useMemo(
    () => records.filter((r) => r.source === 'COURIER_RETURN').length,
    [records]
  );
  const reverseCount = useMemo(
    () => records.filter((r) => r.source === 'REVERSE_PICKUP').length,
    [records]
  );

  return (
    <div className="space-y-4 animate-fadeIn w-full pb-20">
      {/* =================================================================== */}
      {/* TOP HEADER & METRICS BAR */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <ShieldAlert size={16} className="text-rose-600 dark:text-rose-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Damaged Returns Register
                </h3>
              </div>

              {/* Total Quarantine Stat */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Quarantined Pool:</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {records.length} Units
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:border-slate-800 hidden sm:block shrink-0" />

              {/* Breakdown */}
              <div className="flex items-center gap-2 shrink-0 text-[11px]">
                <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-semibold">
                  {rtoCount} Courier RTO Transit Damage
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 font-semibold">
                  {reverseCount} Reverse Pickup Defects
                </span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={downloadingExcel || records.length === 0}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {downloadingExcel ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>Export Damaged Register</span>
              </button>

              <Link
                href="/admin/orders/returns/intake"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Return Intake Desk</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Origin Source Filter */}
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/60">
              {(['ALL', 'COURIER_RETURN', 'REVERSE_PICKUP'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => {
                    setSourceFilter(src);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                    sourceFilter === src
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {src === 'ALL'
                    ? 'All Returns'
                    : src === 'COURIER_RETURN'
                    ? 'Courier RTO'
                    : 'Reverse Pickup'}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold text-xs focus:outline-hidden"
            >
              <option value="ALL">All Conditions</option>
              <option value="DAMAGED">DAMAGED (Crushed / Liquid)</option>
              <option value="DEFECTIVE">DEFECTIVE (Customer DOA)</option>
            </select>

            {/* Date Pickers */}
            <div className="flex items-center gap-1.5 text-slate-500">
              <Calendar size={13} />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2 py-1 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <span>to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2 py-1 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          {/* Search Box */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search SKU, Product, AWB..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 w-48 sm:w-64 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            />
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* DAMAGED REGISTER DATA TABLE */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Quarantined Returns Items ({filteredRecords.length})
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">
            Damaged units isolated from sellable inventory awaiting supervisor review
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Damaged ID</th>
                <th className="py-2.5 px-3">Product / SKU</th>
                <th className="py-2.5 px-3">Origin Source</th>
                <th className="py-2.5 px-3">Tracking Refs</th>
                <th className="py-2.5 px-3">Intake Date</th>
                <th className="py-2.5 px-3">Desk Remarks</th>
                <th className="py-2.5 px-3 text-center">Proof Media</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Row Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <Loader2 size={20} className="animate-spin inline-block mr-2" />
                    <span>Loading damaged returns register...</span>
                  </td>
                </tr>
              ) : paginatedRecords.length > 0 ? (
                paginatedRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* Damaged ID */}
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                      <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-[11px]">
                        {rec.damagedCode || `#DMG-${rec.id}`}
                      </span>
                    </td>

                    {/* Product / SKU */}
                    <td className="py-2.5 px-3 max-w-xs">
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate" title={rec.productName}>
                        {rec.productName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 flex items-center gap-1.5">
                        <span>{rec.sku || 'SKU-N/A'}</span>
                        {rec.brand && <span>&bull; {rec.brand}</span>}
                      </div>
                    </td>

                    {/* Origin Source */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {rec.source === 'COURIER_RETURN' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                          <Truck size={10} />
                          Courier RTO
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                          <RotateCcw size={10} />
                          Reverse Pickup
                        </span>
                      )}
                    </td>

                    {/* Tracking Refs */}
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {rec.awbNumber ? (
                        <div className="flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                          <span>{rec.awbNumber}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(rec.awbNumber!, `awb_${rec.id}`)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            {copiedKey === `awb_${rec.id}` ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                      {rec.orderRefNo && (
                        <div className="text-[10px] text-slate-400">Ref: {rec.orderRefNo}</div>
                      )}
                    </td>

                    {/* Intake Date */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="text-slate-800 dark:text-slate-200 font-semibold">
                        {new Date(rec.createdAt).toLocaleDateString()}
                      </div>
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        {rec.daysInQuarantine ?? 1}d in quarantine
                      </span>
                    </td>

                    {/* Desk Remarks */}
                    <td className="py-2.5 px-3 max-w-xs truncate text-slate-600 dark:text-slate-300" title={rec.remarks || ''}>
                      {rec.remarks || 'No notes entered'}
                    </td>

                    {/* Proof Media Thumbnails */}
                    <td className="py-2.5 px-3 text-center">
                      {rec.evidenceFileUrls && rec.evidenceFileUrls.length > 0 ? (
                        <div className="flex items-center justify-center gap-1">
                          {rec.evidenceFileUrls.slice(0, 2).map((imgUrl, i) => (
                            <img
                              key={i}
                              src={imgUrl}
                              alt="Damage Proof"
                              onClick={() => setLightboxImageUrl(imgUrl)}
                              className="w-7 h-7 object-cover rounded cursor-pointer border border-slate-200 hover:scale-105 transition-transform"
                            />
                          ))}
                          {rec.evidenceFileUrls.length > 2 && (
                            <span className="text-[10px] text-slate-400 font-bold">
                              +{rec.evidenceFileUrls.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px]">No Photo</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {rec.status === 'DAMAGED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          DAMAGED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          DEFECTIVE
                        </span>
                      )}
                    </td>

                    {/* Row Actions */}
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedRecordForDetails(rec)}
                          className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                          title="View Details"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedRecordForPhoto(rec)}
                          className="p-1 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                          title="Add Photo Evidence"
                        >
                          <Camera size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAudit(rec)}
                          className="p-1 rounded-lg text-slate-500 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors"
                          title="Audit Log"
                        >
                          <History size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 text-xs">
                    No damaged or defective items found matching your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredRecords.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                {PER_PAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <span>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, filteredRecords.length)} of{' '}
                {filteredRecords.length}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2 py-1 text-xs font-semibold">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* DETAILS MODAL */}
      {/* =================================================================== */}
      {selectedRecordForDetails && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setSelectedRecordForDetails(null)}
        >
          <div
            className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert size={18} className="text-rose-600" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Damaged Record Details: {selectedRecordForDetails.damagedCode}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecordForDetails(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Product Name</span>
                <p className="font-bold text-slate-800 dark:text-slate-100">{selectedRecordForDetails.productName}</p>
                <p className="text-[11px] text-slate-500">SKU: {selectedRecordForDetails.sku}</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Origin / Carrier</span>
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  {selectedRecordForDetails.source === 'COURIER_RETURN' ? 'Courier RTO' : 'Reverse Pickup'}
                </p>
                <p className="text-[11px] text-slate-500">AWB: {selectedRecordForDetails.awbNumber || 'N/A'}</p>
              </div>

              <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Desk Observation & Remarks</span>
                <p className="text-slate-700 dark:text-slate-200 text-xs">
                  {selectedRecordForDetails.remarks || 'No remarks recorded.'}
                </p>
              </div>
            </div>

            {/* Photo Gallery */}
            <div className="space-y-2">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <ImageIcon size={13} className="text-blue-500" />
                <span>Damage Photo Gallery</span>
              </h5>
              {selectedRecordForDetails.evidenceFileUrls && selectedRecordForDetails.evidenceFileUrls.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {selectedRecordForDetails.evidenceFileUrls.map((imgUrl, i) => (
                    <img
                      key={i}
                      src={imgUrl}
                      alt={`Damage Proof ${i + 1}`}
                      onClick={() => setLightboxImageUrl(imgUrl)}
                      className="w-full h-28 object-cover rounded-xl cursor-pointer hover:opacity-90 border border-slate-200 transition-opacity"
                    />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No photos attached to this record.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ADD PHOTO MODAL */}
      {/* =================================================================== */}
      {selectedRecordForPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setSelectedRecordForPhoto(null)}
        >
          <div
            className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Camera size={16} className="text-emerald-600" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Attach Proof Photo ({selectedRecordForPhoto.damagedCode})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecordForPhoto(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              {photoPreview ? (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200">
                  <img src={photoPreview} alt="Preview" className="w-full h-44 object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoFile(null);
                      setPhotoPreview(null);
                    }}
                    className="absolute top-2 right-2 p-1.5 bg-black/70 text-white rounded-full hover:bg-black"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <label className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-6 text-center flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-emerald-500 transition-colors">
                  <Camera size={24} className="text-slate-400" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Select or Capture Photo
                  </span>
                  <span className="text-[11px] text-slate-400">Supports JPEG, PNG, WEBP</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedRecordForPhoto(null)}
                  disabled={uploadingPhoto}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleUploadAdditionalPhoto}
                  disabled={!photoFile || uploadingPhoto}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer"
                >
                  {uploadingPhoto ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  <span>Attach Photo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* AUDIT LOG DRAWER */}
      {/* =================================================================== */}
      {selectedRecordForAudit && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-end animate-fadeIn"
          onClick={() => setSelectedRecordForAudit(null)}
        >
          <div
            className="w-full max-w-md h-full bg-white dark:bg-slate-900 shadow-2xl p-5 flex flex-col space-y-4 animate-slideInRight"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <History size={16} className="text-purple-600" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Audit History: {selectedRecordForAudit.damagedCode}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecordForAudit(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {loadingAudit ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <Loader2 size={16} className="animate-spin inline-block mr-2" />
                  <span>Loading audit logs...</span>
                </div>
              ) : auditLogs.length > 0 ? (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{log.event}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">By: {log.actionByName || 'System'}</p>
                    {log.notes && <p className="text-slate-600 dark:text-slate-300 mt-1">{log.notes}</p>}
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 italic text-center py-6">No audit history found.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LIGHTBOX */}
      {/* =================================================================== */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] bg-slate-900 rounded-3xl p-2 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 hover:bg-black text-white transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Enlarged proof"
              className="max-h-[80vh] w-auto object-contain rounded-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
