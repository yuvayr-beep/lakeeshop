'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  Truck,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Download,
  Copy,
  Check,
  Volume2,
  VolumeX,
  UploadCloud,
  FileSpreadsheet,
  X,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  MessageSquare,
  Package,
  MapPin,
  User,
  Phone,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { DeliveryRecord } from '@/types/delivery';
import { deliveryService } from '@/services/delivery.service';
import {
  playSuccessBeep,
  playErrorBeep,
  isTransitionFailedMessage,
} from '@/services/outscan.service';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
} from '@/services/statusCheckReport.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

const formatLocalTime = (date: Date = new Date()): string => {
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const seconds = date.getSeconds().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const formattedHours = (hours % 12 || 12).toString().padStart(2, '0');
  return `${formattedHours}:${minutes}:${seconds} ${ampm}`;
};

const getTodayDateStr = (): string => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getCurrentTimeStr = (): string => {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const QUICK_REMARK_OPTIONS = [
  'Delivered to consignee',
  'Received by customer',
  'Left with security / reception',
  'Delivered with customer OTP',
  'Delivered to neighbor / family',
];

export default function DeliveryUpdateClient() {
  const [isMounted, setIsMounted] = useState<boolean>(false);

  // Search state
  const [awbInput, setAwbInput] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [orderDetails, setOrderDetails] = useState<StatusCheckReportDetails | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Delivery update form state
  const [deliveryDate, setDeliveryDate] = useState<string>(getTodayDateStr());
  const [deliveryTime, setDeliveryTime] = useState<string>(getCurrentTimeStr());
  const [remarks, setRemarks] = useState<string>('Delivered to consignee');
  const [updating, setUpdating] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // History state
  const [deliveryHistory, setDeliveryHistory] = useState<DeliveryRecord[]>([]);
  const [lastUpdateResult, setLastUpdateResult] = useState<{
    status: 'SUCCESS' | 'FAILED';
    identifier: string;
    awbNumber?: string | null;
    message: string;
  } | null>(null);

  // History table filtering & pagination
  const [historySearch, setHistorySearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsMounted(true);
    const stored = deliveryService.loadHistory();
    setDeliveryHistory(stored);

    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 150);
  }, []);

  const updateHistory = (records: DeliveryRecord[]) => {
    setDeliveryHistory(records);
    deliveryService.saveHistory(records);
  };

  const focusSearchInput = () => {
    setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 50);
  };

  // Search order details via /order/executions/status-check
  const handleSearchOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanQuery = awbInput.trim();
    if (!cleanQuery) {
      toast.error('Please enter an Execution Ref No, AWB, or Order Ref to search.');
      focusSearchInput();
      return;
    }

    try {
      setSearching(true);
      setSearchError(null);
      setOrderDetails(null);

      const details = await statusCheckReportService.getStatusCheckDetails(cleanQuery);

      if (
        !details ||
        (!details.executionRefNo &&
          !details.awbNumber &&
          !details.orderRefNo &&
          !details.clientOrderNo)
      ) {
        setSearchError(`No order details found for "${cleanQuery}"`);
        if (soundEnabled) playErrorBeep();
        toast.error(`Order details not found for "${cleanQuery}".`);
        return;
      }

      setOrderDetails(details);
      if (!details.executionRefNo) {
        toast.warning(`Found order for "${cleanQuery}", but executionRefNo is missing.`);
      } else {
        toast.success(
          `Found order (${details.executionRefNo}) for "${cleanQuery}"`
        );
      }
      // Refresh time to current
      setDeliveryDate(getTodayDateStr());
      setDeliveryTime(getCurrentTimeStr());
    } catch (err: any) {
      console.error('Failed to search order details:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to search order details.';
      setSearchError(msg);
      if (soundEnabled) playErrorBeep();
      toast.error(msg);
    } finally {
      setSearching(false);
    }
  };

  // Submit delivery status update (DELIVERED, statusId = 11) using executionRefNo
  const handleConfirmDelivery = async () => {
    const executionRefNo = orderDetails?.executionRefNo?.trim() || '';
    if (!executionRefNo) {
      toast.error('Execution Ref No (executionRefNo) from status-check is required to update delivery.');
      return;
    }

    if (!deliveryDate) {
      toast.error('Please select delivery date.');
      return;
    }

    const time = deliveryTime || '18:00';
    const combinedIsoDateTime = `${deliveryDate}T${time}:00`;
    const awb = orderDetails?.awbNumber?.trim() || '';

    try {
      setUpdating(true);
      const response = await deliveryService.updateDeliveryStatus(
        executionRefNo,
        combinedIsoDateTime,
        remarks
      );

      const isFailed =
        !response.success || isTransitionFailedMessage(response.message);

      const finalStatus: 'SUCCESS' | 'FAILED' = isFailed ? 'FAILED' : 'SUCCESS';
      const responseMessage =
        response.message || (isFailed ? 'Delivery update failed' : 'Delivery updated successfully');

      if (isFailed) {
        if (soundEnabled) playErrorBeep();
        toast.error(`Delivery update failed: ${responseMessage}`);
      } else {
        if (soundEnabled) playSuccessBeep();
        toast.success(`Execution ${executionRefNo} marked as DELIVERED successfully!`);
      }

      const newRecord: DeliveryRecord = {
        id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        executionRefNo,
        awbNumber: awb || executionRefNo,
        orderRefNo: orderDetails?.orderRefNo || null,
        clientOrderNo: orderDetails?.clientOrderNo || null,
        clientName: orderDetails?.clientName || null,
        productName: orderDetails?.productName || orderDetails?.clientProductName || null,
        quantity: orderDetails?.quantity || null,
        courierName: orderDetails?.courierName || null,
        deliveryDate: `${deliveryDate} ${time}`,
        remarks: remarks.trim() || 'Delivered to consignee',
        status: finalStatus,
        message: responseMessage,
        updatedAt: formatLocalTime(),
        timestamp: Date.now(),
      };

      const updatedHistory = [newRecord, ...deliveryHistory];
      updateHistory(updatedHistory);

      setLastUpdateResult({
        status: finalStatus,
        identifier: executionRefNo,
        awbNumber: awb || null,
        message: responseMessage,
      });

      // Reset search for next order
      setOrderDetails(null);
      setAwbInput('');
      setRemarks('Delivered to consignee');
      focusSearchInput();
    } catch (err: any) {
      if (soundEnabled) playErrorBeep();
      console.error('Delivery update error:', err);
      const errorMsg =
        err?.response?.data?.message || err?.message || 'Failed to update delivery status.';
      toast.error(errorMsg);

      const failedRecord: DeliveryRecord = {
        id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        executionRefNo,
        awbNumber: awb || executionRefNo,
        orderRefNo: orderDetails?.orderRefNo || null,
        clientOrderNo: orderDetails?.clientOrderNo || null,
        clientName: orderDetails?.clientName || null,
        productName: orderDetails?.productName || null,
        quantity: orderDetails?.quantity || null,
        courierName: orderDetails?.courierName || null,
        deliveryDate: `${deliveryDate} ${time}`,
        remarks: remarks.trim() || 'Delivered to consignee',
        status: 'FAILED',
        message: errorMsg,
        updatedAt: formatLocalTime(),
        timestamp: Date.now(),
      };

      const updatedHistory = [failedRecord, ...deliveryHistory];
      updateHistory(updatedHistory);

      setLastUpdateResult({
        status: 'FAILED',
        identifier: executionRefNo,
        awbNumber: awb || null,
        message: errorMsg,
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleClearHistory = () => {
    if (deliveryHistory.length === 0) return;
    if (confirm('Are you sure you want to clear the delivery update session history?')) {
      deliveryService.clearHistory();
      setDeliveryHistory([]);
      setLastUpdateResult(null);
      toast.success('Delivery history cleared.');
      focusSearchInput();
    }
  };

  const handleExportCSV = () => {
    if (deliveryHistory.length === 0) {
      toast.error('No delivery records to export.');
      return;
    }

    const headers = [
      '#',
      'Execution Ref No',
      'AWB Number',
      'Client Name',
      'Client Order No',
      'Order Ref No',
      'Product Name',
      'Quantity',
      'Courier Name',
      'Delivery Date & Time',
      'Remarks',
      'Result Status',
      'Response Message',
      'Updated Time',
    ];

    const rows = deliveryHistory.map((rec, index) => [
      index + 1,
      `"${rec.executionRefNo || ''}"`,
      `"${rec.awbNumber || ''}"`,
      `"${(rec.clientName || '').replace(/"/g, '""')}"`,
      `"${rec.clientOrderNo || ''}"`,
      `"${rec.orderRefNo || ''}"`,
      `"${(rec.productName || '').replace(/"/g, '""')}"`,
      rec.quantity || '',
      `"${rec.courierName || ''}"`,
      `"${rec.deliveryDate || ''}"`,
      `"${(rec.remarks || '').replace(/"/g, '""')}"`,
      rec.status,
      `"${(rec.message || '').replace(/"/g, '""')}"`,
      `"${rec.updatedAt || ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `delivery_update_report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Delivery report exported successfully.');
  };

  const copyToClipboard = (text: string, key: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied "${text}"`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Filter history
  const filteredHistory = useMemo(() => {
    return deliveryHistory.filter((rec) => {
      if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
      if (historySearch.trim()) {
        const query = historySearch.toLowerCase().trim();
        const execMatch = rec.executionRefNo?.toLowerCase().includes(query);
        const awbMatch = rec.awbNumber.toLowerCase().includes(query);
        const orderRefMatch = rec.orderRefNo?.toLowerCase().includes(query);
        const clientMatch = rec.clientName?.toLowerCase().includes(query);
        const msgMatch = rec.message.toLowerCase().includes(query);
        const remarksMatch = rec.remarks.toLowerCase().includes(query);
        return execMatch || awbMatch || orderRefMatch || clientMatch || msgMatch || remarksMatch;
      }
      return true;
    });
  }, [deliveryHistory, statusFilter, historySearch]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const paginatedHistory = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredHistory.slice(start, start + pageSize);
  }, [filteredHistory, currentPage, pageSize]);

  const successCount = useMemo(
    () => deliveryHistory.filter((r) => r.status === 'SUCCESS').length,
    [deliveryHistory]
  );
  const failedCount = useMemo(
    () => deliveryHistory.filter((r) => r.status === 'FAILED').length,
    [deliveryHistory]
  );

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
                <Truck size={16} className="text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Delivery Update Overview
                </h3>
              </div>

              {/* Identifier Mode: execution_ref_no */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Identifier:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                  <Truck size={13} className="text-blue-600 dark:text-blue-400" />
                  Execution Ref No (<code className="font-mono text-[11px]">execution_ref_no</code>)
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:border-slate-800 hidden sm:block shrink-0" />

              {/* Target Status */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Target Status:</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                  <CheckCircle2 size={12} />
                  OUTSCAN_DONE &rarr; DELIVERED (11)
                </span>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Sound Toggle */}
              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className={`p-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  soundEnabled
                    ? 'text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'
                    : 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60'
                }`}
                title={soundEnabled ? 'Sound alerts enabled' : 'Sound alerts muted'}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span className="hidden sm:inline">{soundEnabled ? 'Audio On' : 'Muted'}</span>
              </button>

              {/* Delivery Upload Link */}
              <Link
                href="/admin/orders/delivery/upload"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <UploadCloud size={13} />
                <span>Delivery Upload</span>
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

        {/* =================================================================== */}
        {/* AWB SEARCH BAR */}
        {/* =================================================================== */}
        <div className="pt-1">
          <form onSubmit={handleSearchOrder} className="flex flex-col sm:flex-row items-stretch gap-2.5">
            <div className="relative flex-1">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <Search size={16} />
              </div>
              <input
                ref={searchInputRef}
                type="text"
                value={awbInput}
                onChange={(e) => {
                  setAwbInput(e.target.value);
                  setSearchError(null);
                }}
                disabled={searching || updating}
                placeholder="Enter or scan Execution Ref No, AWB, Pack Ref, or Order Ref..."
                className="w-full pl-10 pr-10 py-2.5 text-xs font-mono font-medium rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
              />
              {awbInput && (
                <button
                  type="button"
                  onClick={() => {
                    setAwbInput('');
                    setOrderDetails(null);
                    setSearchError(null);
                    focusSearchInput();
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!awbInput.trim() || searching || updating}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-2xl shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {searching ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Searching Order...</span>
                </>
              ) : (
                <>
                  <Search size={14} />
                  <span>Search Order</span>
                </>
              )}
            </button>
          </form>

          {searchError && (
            <div className="mt-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 animate-fadeIn">
              <AlertCircle size={15} className="shrink-0 text-rose-600" />
              <span>{searchError}</span>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* FETCHED ORDER DETAILS & DELIVERY UPDATE FORM */}
      {/* =================================================================== */}
      {orderDetails && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-5 animate-scaleIn">
          {/* Order Header / Badges */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Package size={18} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                  <span>Execution Ref:</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400">
                    {orderDetails.executionRefNo || 'N/A'}
                  </span>
                  {orderDetails.executionRefNo && (
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(orderDetails.executionRefNo || '', 'headExec')
                      }
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      title="Copy Execution Ref No"
                    >
                      {copiedKey === 'headExec' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    </button>
                  )}
                  {orderDetails.awbNumber && (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 font-semibold">
                      (AWB: {orderDetails.awbNumber})
                    </span>
                  )}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Client: <strong className="text-slate-700 dark:text-slate-200">{orderDetails.clientName || 'N/A'}</strong> &bull; Order Ref:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">{orderDetails.orderRefNo || 'N/A'}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {orderDetails.deliveryDate ? (
                <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 size={13} />
                  Already Delivered ({new Date(orderDetails.deliveryDate).toLocaleDateString()})
                </span>
              ) : orderDetails.outscanDate ? (
                <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                  Outscanned / In Transit
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Ready for Delivery
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setOrderDetails(null);
                  setAwbInput('');
                  focusSearchInput();
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Dismiss"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* Courier Info */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                <Truck size={12} /> Courier Partner
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100">
                {orderDetails.courierName || 'N/A'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ship Mode: <strong className="text-slate-700 dark:text-slate-300">{orderDetails.shipMode || 'SURFACE'}</strong>
              </p>
            </div>

            {/* Order Identifiers */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                <Package size={12} /> Order References
              </span>
              <p className="font-mono text-slate-800 dark:text-slate-100 truncate" title={orderDetails.clientOrderNo || ''}>
                Client Order: <strong>{orderDetails.clientOrderNo || 'N/A'}</strong>
              </p>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate" title={orderDetails.orderRefNo || ''}>
                Ref: {orderDetails.orderRefNo || 'N/A'}
              </p>
            </div>

            {/* Product Info */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Product & Quantity
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100 truncate" title={orderDetails.productName || orderDetails.clientProductName || ''}>
                {orderDetails.productName || orderDetails.clientProductName || 'Item'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Qty: <strong className="text-blue-600 dark:text-blue-400">{orderDetails.quantity ?? 1}</strong>
              </p>
            </div>

            {/* Destination / Customer */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                <MapPin size={12} /> Consignee Destination
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                {orderDetails.customerFirstName ? `${orderDetails.customerFirstName} ${orderDetails.customerLastName || ''}` : 'Customer'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {[orderDetails.city, orderDetails.state, orderDetails.pincode].filter(Boolean).join(', ') || 'Address not listed'}
              </p>
            </div>
          </div>

          {/* =================================================================== */}
          {/* DELIVERY UPDATE FORM (BOTTOM SECTION) */}
          {/* =================================================================== */}
          <div className="bg-slate-50/80 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/60 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                  <span>Update Delivery Status</span>
                </h5>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select delivery date & time and enter remarks to mark as <strong>DELIVERED (Status ID: 11)</strong>.
                </p>
              </div>

              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                Status Date: <strong className="text-blue-600 dark:text-blue-400">{deliveryDate}T{deliveryTime || '18:00'}:00</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Delivery Date */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Calendar size={13} className="text-blue-500" />
                  <span>Delivery Date *</span>
                </label>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* Delivery Time */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Clock size={13} className="text-blue-500" />
                  <span>Delivery Time (Default) *</span>
                </label>
                <input
                  type="time"
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* Quick Tags Helper */}
              <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Quick Remark Templates
                </span>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {QUICK_REMARK_OPTIONS.slice(0, 3).map((tag, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRemarks(tag)}
                      className="px-2 py-1 text-[10px] font-medium rounded-lg bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:text-blue-600 transition-colors cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Remarks Textarea */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <MessageSquare size={13} className="text-blue-500" />
                <span>Delivery Remarks</span>
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter remarks e.g. Delivered to customer, OTP verified, etc."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            {/* Confirm Button */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setOrderDetails(null);
                  focusSearchInput();
                }}
                disabled={updating}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelivery}
                disabled={updating || !orderDetails.executionRefNo?.trim()}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-2 cursor-pointer"
              >
                {updating ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Updating Delivery...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} />
                    <span>Confirm & Mark as DELIVERED</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LAST UPDATE RESULT BANNER */}
      {/* =================================================================== */}
      {lastUpdateResult && (
        <div
          className={`p-4 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 animate-fadeIn ${
            lastUpdateResult.status === 'SUCCESS'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {lastUpdateResult.status === 'SUCCESS' ? (
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle size={18} className="text-rose-600 shrink-0" />
            )}
            <div>
              <p className="font-bold">
                Execution Ref {lastUpdateResult.identifier}
                {lastUpdateResult.awbNumber ? ` (AWB ${lastUpdateResult.awbNumber})` : ''}: {lastUpdateResult.status}
              </p>
              <p className="text-[11px] opacity-90">{lastUpdateResult.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastUpdateResult(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* DELIVERY UPDATE SESSION HISTORY TABLE */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4">
        {/* Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Delivery Update Session Log ({deliveryHistory.length})
            </h4>
            <div className="flex items-center gap-1.5 ml-2">
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                {successCount} Success
              </span>
              {failedCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                  {failedCount} Failed
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter buttons */}
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/60 text-[11px]">
              {(['ALL', 'SUCCESS', 'FAILED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Search History */}
            <div className="relative">
              <input
                type="text"
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search history..."
                className="pl-7 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 w-36 sm:w-44 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
              />
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={deliveryHistory.length === 0}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>

            {/* Clear History */}
            <button
              type="button"
              onClick={handleClearHistory}
              disabled={deliveryHistory.length === 0}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 size={13} />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* History Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Execution Ref / AWB</th>
                <th className="py-2.5 px-3">Client / Order Ref</th>
                <th className="py-2.5 px-3">Delivery Date & Time</th>
                <th className="py-2.5 px-3">Remarks</th>
                <th className="py-2.5 px-3 text-center">Result Status</th>
                <th className="py-2.5 px-3">Response Message</th>
                <th className="py-2.5 px-3 text-right">Updated At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
              {paginatedHistory.length > 0 ? (
                paginatedHistory.map((rec, idx) => {
                  const serialNo = (currentPage - 1) * pageSize + idx + 1;
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">{serialNo}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-1.5">
                          <span>{rec.executionRefNo || rec.awbNumber}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(rec.executionRefNo || rec.awbNumber, `awb_${rec.id}`)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            title="Copy Identifier"
                          >
                            {copiedKey === `awb_${rec.id}` ? (
                              <Check size={12} className="text-emerald-500" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </div>
                        {rec.executionRefNo && rec.awbNumber && rec.awbNumber !== rec.executionRefNo && (
                          <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                            AWB: {rec.awbNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {rec.clientName || 'N/A'}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {rec.orderRefNo || rec.clientOrderNo || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {rec.deliveryDate}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs truncate" title={rec.remarks}>
                        {rec.remarks}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {rec.status === 'SUCCESS' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 size={11} />
                            SUCCESS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertCircle size={11} />
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-sm truncate text-slate-500 dark:text-slate-400 text-[11px]" title={rec.message}>
                        {rec.message}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {rec.updatedAt}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    {deliveryHistory.length === 0
                      ? 'No delivery updates performed in this session yet. Search an AWB above to begin.'
                      : 'No records matching current filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        {filteredHistory.length > 0 && (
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
                {Math.min(currentPage * pageSize, filteredHistory.length)} of{' '}
                {filteredHistory.length}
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
    </div>
  );
}
