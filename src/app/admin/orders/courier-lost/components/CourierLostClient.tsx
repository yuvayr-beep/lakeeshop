'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { 
  PackageX, Package, Search, Loader2, Truck, CheckCircle2, 
  AlertTriangle, Clock, RotateCcw, RefreshCw, Copy, Check, 
  ExternalLink, Calendar, User, MapPin, FileText, ArrowRight, 
  Sparkles, Trash2, Info, ChevronDown, ChevronRight, ShieldAlert,
  Send, Layers
} from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { courierLostService, MarkCourierLostResponse } from '@/services/courierLost.service';
import { statusCheckReportService, StatusCheckReportDetails, OrderTimelineItem } from '@/services/statusCheckReport.service';
import { toast } from 'sonner';

export default function CourierLostClient() {
  // Search States
  const [searchInput, setSearchInput] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [searchExecuted, setSearchExecuted] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [executions, setExecutions] = useState<StatusCheckReportDetails[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  // Active Execution
  const activeExecution = useMemo<StatusCheckReportDetails | null>(() => {
    if (executions.length === 0) return null;
    return executions[selectedIndex] || executions[0] || null;
  }, [executions, selectedIndex]);

  // Form States for Courier Lost Action
  const [targetExecutionRefNo, setTargetExecutionRefNo] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('Courier lost');
  const [statusDate, setStatusDate] = useState<string>(() => new Date().toISOString());
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Modals & UI States
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [successResponse, setSuccessResponse] = useState<MarkCourierLostResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Timeline State
  const [timelineEvents, setTimelineEvents] = useState<OrderTimelineItem[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState<boolean>(false);
  const [showTimelineSection, setShowTimelineSection] = useState<boolean>(true);

  // Sync target execution ref when active execution changes
  useEffect(() => {
    if (activeExecution) {
      const ref = activeExecution.executionRefNo || 
                   (activeExecution as any).execution_ref_no || 
                   activeExecution.matchedValue || 
                   '';
      setTargetExecutionRefNo(ref);
      loadTimelineForExecution(activeExecution);
    } else {
      setTargetExecutionRefNo('');
      setTimelineEvents([]);
    }
  }, [activeExecution]);

  // Load Child Timeline for the current execution
  const loadTimelineForExecution = async (item: StatusCheckReportDetails) => {
    const cId = item.childOrderId ?? 
                (item as any).child_order_id ?? 
                (item.childOrderRefNo?.includes('-') ? item.childOrderRefNo.split('-')[1] : null);
    if (!cId) {
      setTimelineEvents(item.timeline || []);
      return;
    }

    setLoadingTimeline(true);
    try {
      const timeline = await statusCheckReportService.getChildTimeline(cId);
      if (timeline && timeline.length > 0) {
        setTimelineEvents(timeline);
      } else {
        setTimelineEvents(item.timeline || []);
      }
    } catch (err) {
      console.warn('Could not load child timeline:', err);
      setTimelineEvents(item.timeline || []);
    } finally {
      setLoadingTimeline(false);
    }
  };

  // Search Handler
  const handleSearch = useCallback(async (customQuery?: string) => {
    const q = (customQuery !== undefined ? customQuery : searchInput).trim();
    if (!q) {
      toast.warning('Please enter an Execution Ref No, Order Ref No, or Client Order No.');
      return;
    }

    setSearching(true);
    setErrorMsg('');
    setSearchExecuted(true);
    setExecutions([]);
    setSelectedIndex(0);

    try {
      const results = await courierLostService.searchExecutions(q);
      if (!results || results.length === 0) {
        setErrorMsg(`No order execution records found for identifier "${q}".`);
        toast.error('No matching records found.');
      } else {
        setExecutions(results);
        toast.success(`Found ${results.length} order execution record${results.length > 1 ? 's' : ''}`);
      }
    } catch (err: any) {
      console.error('Courier lost status check search error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to search order details.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSearching(false);
    }
  }, [searchInput]);

  // Set Current Timestamp Helper
  const handleSetCurrentTime = () => {
    const nowIso = new Date().toISOString();
    setStatusDate(nowIso);
    toast.info('Status date updated to current time');
  };

  // Copy Helper
  const handleCopy = (text: string, key: string, label: string) => {
    if (!text || text === 'N/A') return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied ${label}: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Submit Handler: Mark as Courier Lost
  // POST /order/execution/lost/{executionRefNo}?remarks={remarks}&statusDate={statusDate}
  const handleMarkLost = async () => {
    const refNo = targetExecutionRefNo.trim();
    if (!refNo) {
      toast.error('Target Execution Ref No is required.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading(`Marking execution "${refNo}" as LOST...`);

    try {
      const res = await courierLostService.markExecutionAsLost(
        refNo,
        remarks.trim() || 'Courier lost',
        statusDate.trim() || new Date().toISOString()
      );

      toast.success(res.message || 'Execution successfully marked as LOST', { id: toastId });
      setSuccessResponse(res);
      setShowConfirmModal(false);
      setShowSuccessModal(true);
    } catch (err: any) {
      console.error('Mark Courier Lost Error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to mark execution as LOST.';
      toast.error(msg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  // Date Formatter
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'medium',
      });
    } catch (e) {
      return dateStr;
    }
  };

  // Preset Remarks
  const PRESET_REMARKS = [
    'Courier lost',
    'Lost in transit',
    'Untraceable at courier hub',
    'Courier confirmed shipment loss',
    'Package missing after dispatch',
    'Damaged and lost by courier partner',
  ];

  // Check if current execution is already lost
  const isAlreadyLost = useMemo(() => {
    if (!activeExecution) return false;
    const statusNum = activeExecution.executionStatus ?? activeExecution.status;
    const statusName = activeExecution.executionStatusName || '';
    return statusNum === 12 || statusName.toUpperCase().includes('LOST');
  }, [activeExecution]);

  return (
    <AdminLayout
      pageTitle="Courier Lost"
      pageSubtitle="Search order execution details and record shipments as lost by courier partner with audit remarks and timestamp."
      pageIcon={<PackageX size={22} className="text-rose-500" />}
    >
      <div className="space-y-6 pb-20">

        {/* 1. SEARCH IDENTIFIER CARD */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                1. Search Order Execution Details
              </label>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Fetch full execution, product, customer, courier and lifecycle details before recording courier loss.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const sample = 'ZK22615077-138224-P1';
                  setSearchInput(sample);
                  handleSearch(sample);
                }}
                className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 font-semibold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1 border border-amber-200/60 dark:border-amber-800/60"
              >
                <Sparkles size={13} className="text-amber-500" />
                <span>Sample Ref (ZK22615077-138224-P1)</span>
              </button>

              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setExecutions([]);
                    setErrorMsg('');
                    setSearchExecuted(false);
                  }}
                  className="px-2.5 py-1.5 text-slate-400 hover:text-rose-500 font-semibold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="flex flex-col sm:flex-row items-center gap-3"
          >
            <div className="relative flex-1 w-full">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                <Search size={17} />
              </div>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Enter Execution Ref (ZK22615077-138224-P1), Order Ref (ZK22615077), AWB No, Pack Ref, Client Order No..."
                className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-xs font-mono font-semibold focus:border-rose-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all shadow-2xs"
              />
            </div>

            <button
              type="submit"
              disabled={searching || !searchInput.trim()}
              className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-rose-500/20 shadow-2xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
              <span>Search Order Status</span>
            </button>
          </form>
        </div>

        {/* ERROR STATE */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* MULTIPLE EXECUTIONS SELECTOR TABS (IF MORE THAN 1) */}
        {executions.length > 1 && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Layers size={15} className="text-rose-500" />
              <span>Multiple Executions Found ({executions.length}). Select the target execution to mark as lost:</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {executions.map((item, idx) => {
                const isSelected = selectedIndex === idx;
                const ref = item.executionRefNo || (item as any).execution_ref_no || `Execution #${idx + 1}`;
                const statusName = item.executionStatusName || `Status #${item.executionStatus ?? item.status ?? 'N/A'}`;
                const isLost = (item.executionStatus ?? item.status) === 12 || statusName.toUpperCase().includes('LOST');

                return (
                  <button
                    key={item.executionId || idx}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`p-3 rounded-2xl text-left border transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-400 dark:border-rose-700 shadow-xs'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-white truncate">
                        {ref}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                        isLost 
                          ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {statusName}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.productName || item.clientProductName || 'Product'} (Qty: {item.quantity ?? 1})
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ACTIVE ORDER EXECUTION DETAILS */}
        {activeExecution && (
          <div className="space-y-6 animate-in fade-in duration-300">

            {/* STATUS BANNER */}
            {isAlreadyLost ? (
              <div className="p-4 rounded-3xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-start gap-3 text-amber-800 dark:text-amber-300">
                <AlertTriangle size={20} className="shrink-0 text-amber-600 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-bold">
                    This execution is currently in LOST status (Status #12).
                  </p>
                  <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                    You may re-submit with updated audit remarks or date if required by operations.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-3xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
                    <Truck size={20} />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Ready to Record Courier Loss
                    </h3>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Target Execution: <strong className="text-rose-600 dark:text-rose-400">{targetExecutionRefNo}</strong> | Current Status: <strong>{activeExecution.executionStatusName || `Status #${activeExecution.executionStatus ?? activeExecution.status}`}</strong>
                    </p>
                  </div>
                </div>

                <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs border border-emerald-300 dark:border-emerald-800">
                  {activeExecution.executionStatusName || `Active Status #${activeExecution.executionStatus ?? activeExecution.status}`}
                </span>
              </div>
            )}

            {/* 3-CARD DETAILS GRID */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

              {/* CARD 1: IDENTIFIERS & DATES */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                    <FileText size={16} />
                    <h4 className="text-xs font-bold uppercase tracking-wider">Identifiers & Dates</h4>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">Section 1</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Execution Ref No</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-sm">
                        {activeExecution.executionRefNo || (activeExecution as any).execution_ref_no || 'N/A'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeExecution.executionRefNo || '', 'execRef', 'Execution Ref')}
                        className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        title="Copy Execution Ref No"
                      >
                        {copiedKey === 'execRef' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Execution ID</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      #{activeExecution.executionId || (activeExecution as any).id || 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Order Ref No</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {activeExecution.orderRefNo || 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Client Order No</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {activeExecution.clientOrderNo || 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Child Order ID</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      #{activeExecution.childOrderId ?? (activeExecution as any).child_order_id ?? (activeExecution.childOrderRefNo?.includes('-') ? activeExecution.childOrderRefNo.split('-')[1] : null) ?? 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Order Date</span>
                    <span className="font-mono text-slate-600 dark:text-slate-400">
                      {activeExecution.orderDate || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* CARD 2: CUSTOMER & DESTINATION */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <User size={16} />
                    <h4 className="text-xs font-bold uppercase tracking-wider">Customer & Client</h4>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">Section 2</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Customer Name</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                      {activeExecution.customerFirstName || activeExecution.customerLastName
                        ? `${activeExecution.customerFirstName || ''} ${activeExecution.customerLastName || ''}`.trim()
                        : 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Mobile Number</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {activeExecution.mobile || 'N/A'}
                      </span>
                      {activeExecution.mobile && (
                        <button
                          type="button"
                          onClick={() => handleCopy(activeExecution.mobile || '', 'mob', 'Mobile')}
                          className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        >
                          {copiedKey === 'mob' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Destination</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {activeExecution.city || 'N/A'}, {activeExecution.state || 'N/A'} ({activeExecution.pincode || 'N/A'})
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Client Name</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {activeExecution.clientName || 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Business Unit</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {activeExecution.businessUnitName || 'B2C Operations'}
                    </span>
                  </div>
                </div>
              </div>

              {/* CARD 3: PRODUCT & LOGISTICS */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
                    <Package size={16} />
                    <h4 className="text-xs font-bold uppercase tracking-wider">Product & Logistics</h4>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">Section 3</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Product Name</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2">
                      {activeExecution.productName || activeExecution.clientProductName || 'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Product Code / SKU</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                      {activeExecution.productCode || activeExecution.clientProductCode || 'N/A'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Quantity</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {activeExecution.quantity ?? 1} unit(s)
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Ship Mode</span>
                      <span className="font-mono font-semibold text-purple-600 dark:text-purple-400">
                        {activeExecution.shipMode || 'SURFACE'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">Courier Partner</span>
                    <span className="font-bold text-purple-600 dark:text-purple-400">
                      {activeExecution.courierName || 'Not Assigned'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">AWB / Waybill No</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {activeExecution.awbNumber || (activeExecution as any).courier_awb_no || 'N/A'}
                      </span>
                      {activeExecution.awbNumber && (
                        <button
                          type="button"
                          onClick={() => handleCopy(activeExecution.awbNumber || '', 'awb', 'AWB')}
                          className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        >
                          {copiedKey === 'awb' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* 2. ACTION FORM: MARK AS COURIER LOST */}
            <div className="bg-gradient-to-br from-rose-50/50 via-white to-amber-50/30 dark:from-rose-950/20 dark:via-slate-900 dark:to-amber-950/10 rounded-3xl border border-rose-200/80 dark:border-rose-900/60 p-6 shadow-2xs space-y-5">
              <div className="flex items-center justify-between border-b border-rose-100 dark:border-rose-900/40 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-500 text-white flex items-center justify-center font-bold shadow-md shadow-rose-500/20">
                    <PackageX size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      2. Execute Courier Lost Action
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Submit request to mark execution as LOST: <code className="font-mono text-rose-600 dark:text-rose-400">POST /order/execution/lost/{targetExecutionRefNo}</code>
                    </p>
                  </div>
                </div>

                <div className="hidden sm:block text-right">
                  <span className="text-[10px] font-mono text-slate-400 block">HTTP Method</span>
                  <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-mono font-bold text-[10px]">
                    POST
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* LEFT: TARGET EXECUTION REF & STATUS DATE */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Target Execution Ref No *
                    </label>
                    <input
                      type="text"
                      value={targetExecutionRefNo}
                      onChange={(e) => setTargetExecutionRefNo(e.target.value)}
                      placeholder="e.g. ZK22615077-138224-P1"
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-rose-600 dark:text-rose-400 focus:outline-none focus:border-rose-500 shadow-2xs"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Path variable passed to <code className="font-mono text-slate-500">/order/execution/lost/&#123;executionRefNo&#125;</code>
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Status Date (ISO Timestamp) *
                      </label>
                      <button
                        type="button"
                        onClick={handleSetCurrentTime}
                        className="text-[10px] text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Clock size={11} />
                        <span>Reset to Now</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={statusDate}
                      onChange={(e) => setStatusDate(e.target.value)}
                      placeholder="e.g. 2026-11-23T12:25:35.731Z"
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-rose-500 shadow-2xs"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block font-mono">
                      Formatted: {formatDate(statusDate)}
                    </span>
                  </div>
                </div>

                {/* RIGHT: REMARKS & PRESET CHIPS */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Audit Remarks *
                    </label>
                    <input
                      type="text"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="e.g. Courier lost"
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-rose-500 shadow-2xs"
                    />
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
                      Quick Preset Remarks:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_REMARKS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setRemarks(preset)}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                            remarks === preset
                              ? 'bg-rose-500 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

              </div>

              {/* ACTION TRIGGER BUTTON */}
              <div className="pt-4 border-t border-rose-100 dark:border-rose-900/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <ShieldAlert size={16} className="text-amber-500 shrink-0" />
                  <span>
                    Confirming this action will update the execution lifecycle to <strong>LOST</strong> and record the loss timestamp.
                  </span>
                </div>

                <button
                  type="button"
                  disabled={submitting || !targetExecutionRefNo.trim()}
                  onClick={() => setShowConfirmModal(true)}
                  className="w-full sm:w-auto h-11 px-8 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-extrabold text-xs rounded-2xl transition-all shadow-rose-600/30 shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PackageX size={16} />
                  <span>Mark as Courier Lost</span>
                </button>
              </div>
            </div>

            {/* 3. LIFECYCLE TIMELINE CARD (COLLAPSIBLE) */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div 
                  onClick={() => setShowTimelineSection((prev) => !prev)}
                  className="flex items-center gap-2 cursor-pointer select-none"
                >
                  <Clock className="text-amber-500" size={17} />
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                    3. Order Lifecycle Timeline ({timelineEvents.length} Events)
                  </h3>
                  <div className="text-slate-400 ml-1">
                    {showTimelineSection ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => activeExecution && loadTimelineForExecution(activeExecution)}
                  disabled={loadingTimeline}
                  className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                  title="Refresh child timeline"
                >
                  <RefreshCw size={11} className={loadingTimeline ? 'animate-spin text-amber-500' : ''} />
                  <span>Refresh Timeline</span>
                </button>
              </div>

              {showTimelineSection && (
                <div className="max-h-[300px] overflow-y-auto pr-2">
                  {loadingTimeline ? (
                    <div className="flex items-center justify-center py-10 gap-2 text-xs text-slate-400">
                      <Loader2 size={16} className="animate-spin text-amber-500" />
                      <span>Loading child timeline events...</span>
                    </div>
                  ) : timelineEvents.length === 0 ? (
                    <p className="text-xs text-slate-400 font-medium text-center py-8">
                      No lifecycle timeline events logged for this order.
                    </p>
                  ) : (
                    <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                      {timelineEvents.map((event, idx) => {
                        const statusCode =
                          event.executionStatus ??
                          (typeof event.status === 'number' ? event.status : null);
                        const isReship = event.executionType === 2;

                        return (
                          <div key={event.id || idx} className="relative">
                            <div className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full ${isReship ? 'bg-purple-600' : 'bg-amber-500'} text-white flex items-center justify-center ring-4 ring-white dark:ring-slate-900 shadow-xs`}>
                              {isReship ? <RotateCcw size={10} /> : <CheckCircle2 size={11} />}
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3 border border-slate-100 dark:border-slate-800 space-y-1">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {statusCode !== null && (
                                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-mono font-bold text-[10px]">
                                      Status #{statusCode}
                                    </span>
                                  )}
                                  {isReship && (
                                    <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-mono font-extrabold text-[10px] border border-purple-200 dark:border-purple-800">
                                      Reship #{event.executionId}
                                    </span>
                                  )}
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                    {event.remarks?.startsWith('{')
                                      ? 'Courier Service Assignment Executed'
                                      : (event.remarks || event.reason || `Lifecycle Status ${statusCode || event.status}`)}
                                  </span>
                                </div>

                                <span className="text-[10px] font-mono text-slate-400">
                                  {formatDate(event.actionTime || event.createdAt)}
                                </span>
                              </div>

                              {event.reason && event.reason !== event.remarks && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                                  Reason: {event.reason}
                                </p>
                              )}

                              {(event.awbNumber || event.packRefNo || event.actionSource) && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  {event.awbNumber && (
                                    <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-mono font-bold text-[10px]">
                                      AWB: {event.awbNumber}
                                    </span>
                                  )}
                                  {event.packRefNo && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-mono font-bold text-[10px]">
                                      Pack: {event.packRefNo}
                                    </span>
                                  )}
                                  {event.actionSource && (
                                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                                      via {event.actionSource}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        )}

        {/* INITIAL EMPTY STATE */}
        {executions.length === 0 && !searching && !errorMsg && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 flex items-center justify-center mx-auto">
              <PackageX size={28} />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              No Order Execution Searched Yet
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Enter an Execution Ref No (or use the sample button above) to inspect the order details and mark it as LOST.
            </p>
          </div>
        )}

        {/* CONFIRMATION MODAL */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Confirm Mark as Courier Lost
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Are you sure you want to mark this shipment as LOST?
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Target Execution:</span>
                  <strong className="font-mono text-rose-600 dark:text-rose-400">{targetExecutionRefNo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Customer:</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {activeExecution?.customerFirstName || ''} {activeExecution?.customerLastName || ''}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Product:</span>
                  <strong className="text-slate-800 dark:text-slate-200 truncate max-w-[240px]">
                    {activeExecution?.productName || activeExecution?.clientProductName || 'N/A'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Remarks:</span>
                  <strong className="text-slate-800 dark:text-slate-200">{remarks}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Status Date:</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">{statusDate}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleMarkLost}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-extrabold text-xs transition-all shadow-md shadow-rose-600/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 size={15} className="animate-spin" /> : <PackageX size={15} />}
                  <span>Yes, Mark as Lost</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUCCESS MODAL */}
        {showSuccessModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-md shadow-emerald-500/20">
                  <CheckCircle2 size={30} />
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {successResponse?.message || 'Execution successfully marked as LOST'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  The order execution has been recorded as lost by courier partner in the Lakee ERP backend.
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Returned Data (Execution ID):</span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-mono font-extrabold text-xs">
                    #{successResponse?.data || activeExecution?.executionId || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Execution Ref No:</span>
                  <strong className="font-mono text-rose-600 dark:text-rose-400">{targetExecutionRefNo}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Remarks:</span>
                  <strong className="text-slate-800 dark:text-slate-200">{remarks}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Timestamp:</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    {successResponse?.timestamp || statusDate}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowSuccessModal(false);
                    // Re-trigger search to update view with fresh status
                    handleSearch(targetExecutionRefNo);
                  }}
                  className="w-full sm:flex-1 h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Refresh Status Check</span>
                </button>

                <Link
                  href={`/admin/orders/reship?q=${encodeURIComponent(activeExecution?.orderRefNo || targetExecutionRefNo)}`}
                  className="w-full sm:flex-1 h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/20 cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>Go to Reshipment</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowSuccessModal(false)}
                  className="w-full sm:w-auto h-10 px-4 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </AdminLayout>
  );
}
