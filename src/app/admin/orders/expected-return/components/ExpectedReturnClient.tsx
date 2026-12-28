'use client';

import React, { useState, useCallback } from 'react';
import {
  Search,
  Loader2,
  Package,
  User,
  MapPin,
  FileText,
  CheckCircle2,
  Clock,
  Building2,
  Truck,
  AlertCircle,
  Calendar,
  ShieldCheck,
  ArrowRight,
  Activity,
  ChevronRight,
  Hash,
  Box,
  RefreshCw,
  Send,
  XCircle,
  Link as LinkIcon,
  RotateCcw,
} from 'lucide-react';
import { expectedReturnService, ExecutionTransitionItem } from '@/services/expectedReturn.service';
import { StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import { ExpectedReturnNavHeader } from './ExpectedReturnNavHeader';
import { toast } from 'sonner';

// Status Badge Formatting Helper
const getStatusBadge = (statusNum?: number | null, statusName?: string | null) => {
  const rawNum = statusNum !== undefined && statusNum !== null ? Number(statusNum) : null;
  let s = (statusName || '').trim().toUpperCase();

  if (!s && rawNum !== null) {
    switch (rawNum) {
      case 1: s = 'ORDER_CREATED'; break;
      case 2: s = 'ORDER_ACCEPTED'; break;
      case 3: s = 'STOCK_ASSIGNED'; break;
      case 4: s = 'COURIER_ASSIGNED'; break;
      case 5: s = 'AWB_ASSIGNED'; break;
      case 6: s = 'INVOICE_PRINTED'; break;
      case 7: s = 'OUTSCAN_DONE'; break;
      case 8: s = 'PICKUP_CONFIRMED'; break;
      case 9: s = 'IN_TRANSIT'; break;
      case 10: s = 'OUT_FOR_DELIVERY'; break;
      case 11: s = 'DELIVERED'; break;
      case 12: s = 'EXPECTING_RETURN'; break;
      case 13: s = 'RETURNED (RTO)'; break;
      case 14: s = 'LOST'; break;
      case 15: s = 'CANCELLED'; break;
      case 20: s = 'REVERSE_PICKUP_RECEIVED'; break;
      default: s = `STATUS #${rawNum}`;
    }
  }

  if (s.includes('DELIVERED')) {
    return { label: s, color: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300' };
  }
  if (s.includes('EXPECTING_RETURN') || rawNum === 12) {
    return { label: s || 'EXPECTING_RETURN', color: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300' };
  }
  if (s.includes('RETURN') || s.includes('RTO')) {
    return { label: s, color: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300' };
  }
  if (s.includes('TRANSIT') || s.includes('OUTSCAN') || s.includes('PICKUP')) {
    return { label: s, color: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300' };
  }
  if (s.includes('CANCEL') || s.includes('LOST')) {
    return { label: s, color: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300' };
  }
  return { label: s || 'N/A', color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300' };
};

export default function ExpectedReturnClient() {
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [details, setDetails] = useState<StatusCheckReportDetails | null>(null);

  // Transition Form State
  const [remarks, setRemarks] = useState<string>('Expected return initiated by operator');
  const [stockStatus, setStockStatus] = useState<string>('AVAILABLE');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState<string>('');
  const [statusDate, setStatusDate] = useState<string>(() => new Date().toISOString().slice(0, 16));
  const [transitioning, setTransitioning] = useState<boolean>(false);
  const [transitionSuccess, setTransitionSuccess] = useState<boolean>(false);

  // Search Handler
  const handleSearch = useCallback(
    async (queryParam?: string) => {
      const query = (queryParam !== undefined ? queryParam : identifierInput).trim();
      if (!query) {
        toast.error('Please enter an identifier (Order Ref, Child Ref, Execution Ref, AWB, etc.)');
        return;
      }

      setLoading(true);
      setErrorMsg('');
      setDetails(null);
      setTransitionSuccess(false);

      try {
        const data = await expectedReturnService.searchSingle(query);
        if (!data) {
          setErrorMsg(`No order execution details found for identifier "${query}".`);
          toast.error('No matching records found.');
        } else {
          setDetails(data);
          toast.success(`Found order details for "${query}"`);
        }
      } catch (err: any) {
        const msg = err.response?.data?.message || err.message || 'Failed to fetch status check report.';
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [identifierInput]
  );

  // Transition Status Handler (POST /order/execution/transition with Status #12)
  const handleTransition = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!details || !details.executionId) {
      toast.error('Cannot proceed: No valid execution ID found for this order');
      return;
    }

    setTransitioning(true);
    try {
      const transitionItem: ExecutionTransitionItem = {
        identifier: String(details.executionId),
        statusDate: statusDate ? new Date(statusDate).toISOString() : new Date().toISOString(),
        remarks: remarks.trim() || 'Expected return initiated by operator',
        stockStatus: stockStatus.trim() || 'AVAILABLE',
        evidenceFileUrl: evidenceFileUrl.trim() || null,
      };

      const res = await expectedReturnService.transitionExecutions([transitionItem], 12);
      if (res && (res.success || res.status)) {
        toast.success(res.message || 'Execution successfully transitioned to Expected Return!');
        setTransitionSuccess(true);
        // Refresh details to show updated status and timeline
        if (identifierInput.trim()) {
          handleSearch(identifierInput.trim());
        }
      } else {
        toast.error(res?.message || 'Failed to transition execution');
      }
    } catch (err: any) {
      console.error('Transition error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to transition execution to Expected Return';
      toast.error(errMsg);
    } finally {
      setTransitioning(false);
    }
  };

  const badge = getStatusBadge(details?.executionStatus, details?.executionStatusName);

  return (
    <div className="space-y-5 pb-16">
      {/* 1. Header with Dual Navigation Tabs */}
      <ExpectedReturnNavHeader
        title="Expected Return"
        subtitle="Search order execution and transition status to Expected Return (Status #12)"
      />

      {/* 2. Search Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Search Order for Expected Return
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Accepts: Order Ref, Execution Ref, Child Order Ref, Client Order No, AWB, Pack Ref
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="flex flex-col sm:flex-row gap-3 pt-1"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={identifierInput}
              onChange={(e) => setIdentifierInput(e.target.value)}
              placeholder="Enter reference identifier (e.g. ZK18609634-136312, 138221, AWB)..."
              className="w-full text-xs font-bold pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>

          <button
            type="submit"
            disabled={loading || !identifierInput.trim()}
            className="h-[42px] px-6 text-xs font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <Search size={14} />
                <span>Search Order</span>
              </>
            )}
          </button>
        </form>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* 3. Empty State before search */}
      {!details && !loading && !errorMsg && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-100 dark:border-amber-900">
            <RotateCcw size={26} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">
            No Order Searched Yet
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Enter an Order Ref No, Execution Ref, Child Order Ref, or AWB tracking number to view details and mark it as Expected Return.
          </p>
        </div>
      )}

      {/* 4. Display Matched Order Details & Expected Return Transition */}
      {details && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* ACTION CARD: MARK AS EXPECTED RETURN (STATUS #12) */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-amber-400/80 dark:border-amber-600/80 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold">
                  <RotateCcw size={16} />
                </div>
                <div>
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    Transition to Expected Return (Status #12)
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Submit execution to mark as EXPECTING_RETURN in order lifecycle.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Current Status:</span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${badge.color}`}>
                  {badge.label} (#{details.executionStatus ?? '-'})
                </span>
              </div>
            </div>

            {transitionSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-2 font-semibold">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                <span>Execution #{details.executionId} successfully updated to Expected Return (Status #12)!</span>
              </div>
            )}

            <form onSubmit={handleTransition} className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              {/* Execution ID (Read-only) */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Target Execution ID *
                </label>
                <div className="w-full text-xs font-mono font-bold px-3 py-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white flex items-center justify-between">
                  <span>#{details.executionId || 'N/A'}</span>
                  <span className="text-[10px] uppercase font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/80 px-2 py-0.5 rounded-md">
                    EXECUTION_ID
                  </span>
                </div>
              </div>

              {/* Status Date */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Status Transition Date *
                </label>
                <input
                  type="datetime-local"
                  value={statusDate}
                  onChange={(e) => setStatusDate(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Stock Status */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Stock Status *
                </label>
                <select
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="AVAILABLE">AVAILABLE (Normal Return Stock)</option>
                  <option value="DAMAGED">DAMAGED (Damaged Condition)</option>
                  <option value="UNAVAILABLE">UNAVAILABLE (Cannot Restock)</option>
                  <option value="IN_INSPECTION">IN_INSPECTION (Quality Check Required)</option>
                </select>
              </div>

              {/* Evidence File URL */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Evidence File URL (Optional)
                </label>
                <input
                  type="text"
                  value={evidenceFileUrl}
                  onChange={(e) => setEvidenceFileUrl(e.target.value)}
                  placeholder="https://.../rto_proof.mp4"
                  className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Remarks */}
              <div className="sm:col-span-9 space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Transition Remarks *
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter reason for expected return (e.g. Delivery failed, customer requested return)..."
                  className="w-full text-xs font-semibold px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Submit Button */}
              <div className="sm:col-span-3 flex items-end">
                <button
                  type="submit"
                  disabled={transitioning || !details.executionId}
                  className="w-full h-[42px] px-4 text-xs font-bold rounded-xl text-white bg-amber-600 hover:bg-amber-700 active:scale-95 shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {transitioning ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Transitioning...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Mark as Expected Return</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* ORDER DETAILS CARDS */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Order Execution Inspection
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Matched Field:</span>
                <span className="font-mono font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md">
                  {details.matchedField || 'N/A'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 1. Order & Client Info */}
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                <h4 className="text-[11px] font-extrabold text-blue-700 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <Hash size={13} /> Order & Client
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Client Name</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">{details.clientName || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Order Ref No</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{details.orderRefNo || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Client Order No</span>
                    <span className="font-mono text-slate-800 dark:text-slate-100">{details.clientOrderNo || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Child Order Ref No</span>
                    <span className="font-mono text-slate-800 dark:text-slate-100">{details.childOrderRefNo || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Order Date</span>
                    <span className="text-slate-600 dark:text-slate-300">{details.orderDate || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* 2. Customer & Address */}
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                <h4 className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <User size={13} /> Consignee Destination
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Customer Name</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {[details.customerFirstName, details.customerLastName].filter(Boolean).join(' ') || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Contact Mobile</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{details.mobile || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">City & State</span>
                    <span className="text-slate-700 dark:text-slate-200">
                      {[details.city, details.state].filter(Boolean).join(', ') || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Destination Pincode</span>
                    <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 text-[11px]">
                      {details.pincode || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Product & Quantity */}
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                <h4 className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <Package size={13} /> Product & Quantity
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Product Name</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100 line-clamp-2">{details.productName || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">SKU / Product Code</span>
                    <span className="font-mono text-slate-800 dark:text-slate-100">{details.productCode || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Quantity / Execution Qty</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {details.executionQty ?? details.quantity ?? 1} unit(s)
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Client SKU</span>
                    <span className="font-mono text-slate-600 dark:text-slate-400">{details.clientProductCode || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* 4. Logistics & Execution */}
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                <h4 className="text-[11px] font-extrabold text-purple-700 dark:text-purple-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <Truck size={13} /> Logistics & Fulfillment
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Courier Partner</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">{details.courierName || 'Not Assigned'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">AWB Tracking Number</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{details.awbNumber || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Execution Ref No</span>
                    <span className="font-mono text-slate-800 dark:text-slate-100">{details.executionRefNo || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Pack Ref No</span>
                    <span className="font-mono text-slate-800 dark:text-slate-100">{details.packRefNo || 'N/A'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Timeline History */}
            {details.timeline && details.timeline.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock size={13} /> Order Execution Timeline ({details.timeline.length} events)
                </h4>
                <div className="max-h-48 overflow-y-auto space-y-1.5 scrollbar-thin">
                  {details.timeline.map((event, idx) => (
                    <div
                      key={event.id || idx}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/40 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {event.statusName || `Status #${event.status}`}
                        </span>
                        {event.remarks && (
                          <span className="text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-md">
                            - {event.remarks}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                        {event.createdAt ? new Date(event.createdAt).toLocaleString('en-IN') : 'N/A'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
