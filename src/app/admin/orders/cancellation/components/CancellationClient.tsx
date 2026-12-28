'use client';

import React, { useState, useMemo } from 'react';
import {
  XCircle,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Package,
  Truck,
  FileText,
  RefreshCw,
  Search,
  ArrowRight,
  ArchiveRestore,
  Trash2,
  Info,
  Check,
  X,
  Copy,
  ChevronDown,
  ChevronUp,
  Calendar,
  MapPin,
  User,
  Clock,
  Sparkles,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { orderExceptionsService } from '@/services/orderExceptions.service';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
  OrderTimelineItem,
} from '@/services/statusCheckReport.service';
import {
  fetchFullStatusCheckDetails,
  renderStatusCheckBadge,
  getLatestTimelineStatusDisplay,
} from '@/app/admin/components/StatusCheckDetailsView';
import { BulkCancellationTab } from './BulkCancellationTab';
import { useAppSelector } from '@/redux/hooks';
import { toast } from 'sonner';

type CancelMode = 'SEARCH_CANCEL' | 'BULK_CANCEL' | 'CANCEL_STAGING' | 'REVOKE_EXECUTION' | 'DIRECT_EXECUTION';

const CANCEL_REASONS = [
  'Cancelled on customer request',
  'Duplicate order placed by customer',
  'Item out of stock / Cannot fulfill',
  'Consignee address unserviceable / Incomplete delivery address',
  'Payment failed or disputed by bank',
  'Fraudulent / High-risk order flagged',
  'Custom Reason',
];

const REVOKE_REASONS = [
  'Cancelled by mistake / Reinstated by customer',
  'Address issue resolved by support team',
  'Inventory replenished / Stock now available',
  'Admin authorization to restore order',
  'Custom Reason',
];

export function CancellationClient() {
  const userProfile = useAppSelector((s) => s.user.profile);
  const userRoles = useMemo(() => {
    return (userProfile as any)?.roles || [];
  }, [userProfile]);

  const isAdmin = useMemo(() => {
    return (
      userRoles.includes('ADMIN') ||
      userRoles.includes('SUPER-USER') ||
      userRoles.includes('SUPER_USER') ||
      userRoles.includes('SUPER_ADMIN')
    );
  }, [userRoles]);

  // Mode Selection
  const [mode, setMode] = useState<CancelMode>('SEARCH_CANCEL');

  // Search State for Status Check API
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [searchExecuted, setSearchExecuted] = useState<boolean>(false);
  const [matchedExecutions, setMatchedExecutions] = useState<StatusCheckReportDetails[]>([]);

  // Direct / Staging Input States
  const [directTargetId, setDirectTargetId] = useState<string>('');
  const [selectedReason, setSelectedReason] = useState<string>(CANCEL_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [cancelRemarkPreset, setCancelRemarkPreset] = useState<string>(CANCEL_REASONS[0]);
  const [cancelRemarks, setCancelRemarks] = useState<string>(CANCEL_REASONS[0]);

  // Processing & Confirmation States
  const [processing, setProcessing] = useState<boolean>(false);
  const [selectedExecutionForCancel, setSelectedExecutionForCancel] = useState<StatusCheckReportDetails | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedTimelines, setExpandedTimelines] = useState<Record<number, boolean>>({});

  // Revoke Cancellation Lookup & Centered Confirmation/Response Modal States
  const [revokeLookupLoading, setRevokeLookupLoading] = useState<boolean>(false);
  const [revokeLookupQuery, setRevokeLookupQuery] = useState<string>('');
  const [revokeLookupDetails, setRevokeLookupDetails] = useState<StatusCheckReportDetails | null>(null);
  const [revokeLookupError, setRevokeLookupError] = useState<string>('');
  const [revokeModalState, setRevokeModalState] = useState<{
    open: boolean;
    execution: StatusCheckReportDetails;
    reason: string;
    submitting: boolean;
    result: {
      success: boolean;
      message: string;
      code?: string;
      rawResponse?: any;
      updatedStatus?: number | null;
      updatedStatusName?: string | null;
      timestamp: string;
    } | null;
  } | null>(null);

  const [lastActionResult, setLastActionResult] = useState<{
    success: boolean;
    message: string;
    remarks?: string;
    executionId?: number | string;
    orderRefNo?: string;
    timestamp?: string;
  } | null>(null);

  const effectiveReason = useMemo(() => {
    if (selectedReason === 'Custom Reason') {
      return customReason.trim() || 'Manual cancellation action';
    }
    return selectedReason;
  }, [selectedReason, customReason]);

  const effectiveRevokeReason = useMemo(() => {
    if (selectedReason === 'Custom Reason') {
      return customReason.trim() || 'Restoration requested by operator';
    }
    return selectedReason || 'Restoration requested by operator';
  }, [selectedReason, customReason]);

  // Copy helper
  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    toast.success(`Copied "${text}" to clipboard`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Toggle timeline
  const toggleTimeline = (execId: number) => {
    setExpandedTimelines((prev) => ({
      ...prev,
      [execId]: !prev[execId],
    }));
  };

  // 1. Search Order Details using Status Check API (POST /order/executions/status-check)
  const handleSearchOrder = async (queryToSearch?: string) => {
    const q = (queryToSearch !== undefined ? queryToSearch : searchQuery).trim();
    if (!q) {
      toast.warning('Please enter an Order Ref No, Execution Ref No, or Client Order No');
      return;
    }

    setSearching(true);
    setSearchExecuted(true);
    setLastActionResult(null);

    try {
      const results = await orderExceptionsService.searchExecutionsByStatusCheck(q);
      setMatchedExecutions(results || []);
      if (!results || results.length === 0) {
        toast.info(`No order executions found for "${q}"`);
      } else {
        toast.success(`Found ${results.length} execution record${results.length > 1 ? 's' : ''}`);
      }
    } catch (err: any) {
      console.error('Status check search failed:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to search order status');
      setMatchedExecutions([]);
    } finally {
      setSearching(false);
    }
  };

  // 2. Open confirmation modal for cancelling an execution
  const handleInitiateCancel = (execution: StatusCheckReportDetails) => {
    if (!execution.executionId) {
      toast.error('Execution ID is missing from this record');
      return;
    }

    // Safety checks
    if (execution.executionStatus === 15 || execution.executionStatusName === 'CANCELLED') {
      toast.warning('This order execution is already cancelled');
      return;
    }

    if (execution.executionStatus && execution.executionStatus >= 7) {
      toast.error('Cannot cancel an order that has already been OUTSCANNED or DELIVERED');
      return;
    }

    setSelectedExecutionForCancel(execution);
    setCancelRemarkPreset(CANCEL_REASONS[0]);
    setCancelRemarks(CANCEL_REASONS[0]);
    setShowConfirmModal(true);
  };

  // 3. Execute Cancellation (POST /order/execution/cancel/{executionId} with { remarks })
  const handleConfirmCancelExecution = async () => {
    if (!selectedExecutionForCancel || !selectedExecutionForCancel.executionId) return;

    const remarks = cancelRemarks.trim();
    if (!remarks) {
      toast.warning('Please enter cancellation remarks');
      return;
    }

    const execId = selectedExecutionForCancel.executionId;
    const orderRef = selectedExecutionForCancel.orderRefNo || selectedExecutionForCancel.executionRefNo || String(execId);

    setProcessing(true);
    setShowConfirmModal(false);

    try {
      const res = await orderExceptionsService.cancelOrderExecution(execId, remarks);

      if (res && res.success) {
        toast.success(res.message || `Order execution #${execId} cancelled successfully!`);
        setLastActionResult({
          success: true,
          message: res.message || 'Order execution cancelled successfully',
          remarks,
          executionId: execId,
          orderRefNo: orderRef,
          timestamp: res.timestamp || new Date().toISOString(),
        });

        // Automatically re-fetch status to show immediate CANCELLED update
        const queryToRefresh = searchQuery.trim() || orderRef;
        if (queryToRefresh) {
          try {
            const refreshed = await orderExceptionsService.searchExecutionsByStatusCheck(queryToRefresh);
            setMatchedExecutions(refreshed || []);
          } catch {
            // If refresh fails, manually update local state status to 15 (CANCELLED)
            setMatchedExecutions((prev) =>
              prev.map((item) =>
                item.executionId === execId
                  ? {
                      ...item,
                      executionStatus: 15,
                      executionStatusName: 'CANCELLED',
                      orderLineStatus: 15,
                    }
                  : item
              )
            );
          }
        }
      } else {
        toast.error(res?.message || 'Failed to cancel execution');
        setLastActionResult({
          success: false,
          message: res?.message || 'Server rejected cancellation request',
          executionId: execId,
          orderRefNo: orderRef,
        });
      }
    } catch (err: any) {
      console.error('Cancellation error:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to execute cancellation';
      toast.error(errMsg);
      setLastActionResult({
        success: false,
        message: errMsg,
        executionId: execId,
        orderRefNo: orderRef,
      });
    } finally {
      setProcessing(false);
      setSelectedExecutionForCancel(null);
    }
  };

  // 4. Lookup Order/Execution via Status Check API (/admin/orders/reports/status-check) for Revoke Cancellation
  const handleLookupForRevoke = async (queryInput?: string): Promise<StatusCheckReportDetails | null> => {
    const q = (queryInput !== undefined ? queryInput : directTargetId).trim();
    if (!q) {
      toast.warning('Please enter an Order Ref No, Execution Ref No, Pack Ref No, Client Order No, or Execution ID');
      return null;
    }

    setRevokeLookupLoading(true);
    setRevokeLookupError('');
    setRevokeLookupQuery(q);

    try {
      const details = await fetchFullStatusCheckDetails(q);
      if (!details || !details.executionId) {
        const msg = details
          ? `Found record for "${q}", but it does not contain a numeric Execution ID.`
          : `No order execution details found in status check for "${q}".`;
        setRevokeLookupDetails(null);
        setRevokeLookupError(msg);
        toast.error(msg);
        return null;
      }

      setRevokeLookupDetails(details);
      toast.success(`Resolved Execution ID #${details.executionId} for "${q}"`);
      return details;
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to check order status';
      setRevokeLookupDetails(null);
      setRevokeLookupError(msg);
      toast.error(msg);
      return null;
    } finally {
      setRevokeLookupLoading(false);
    }
  };

  // Open centered themed confirmation modal for Revoke Cancellation
  const openRevokeModal = (execution: StatusCheckReportDetails, reasonText?: string) => {
    if (!execution.executionId) {
      toast.error('Execution ID is missing from the status-check response');
      return;
    }
    setRevokeModalState({
      open: true,
      execution,
      reason: (reasonText || effectiveRevokeReason || 'Restoration requested by operator').trim(),
      submitting: false,
      result: null,
    });
  };

  // Resolve input via status-check API (if not yet resolved) and open centered Revoke Confirmation modal
  const handleInitiateRevokeFromInput = async () => {
    const q = directTargetId.trim();
    if (!q) {
      toast.warning('Please enter an identifier to revoke');
      return;
    }

    const resolved =
      revokeLookupDetails && revokeLookupQuery === q && revokeLookupDetails.executionId
        ? revokeLookupDetails
        : await handleLookupForRevoke(q);

    if (resolved?.executionId) {
      openRevokeModal(resolved, effectiveRevokeReason);
    }
  };

  // Execute Revoke Cancellation (POST /order/execution/cancel-revoke/{numericExecutionId}) inside centered modal
  const handleConfirmRevokeExecution = async () => {
    if (!revokeModalState || !revokeModalState.execution.executionId) return;

    const targetExecution = revokeModalState.execution;
    const execId = targetExecution.executionId!;
    const reason = revokeModalState.reason;
    const orderRef = targetExecution.orderRefNo || targetExecution.executionRefNo || String(execId);

    setRevokeModalState((prev) => (prev ? { ...prev, submitting: true } : prev));
    setProcessing(true);

    try {
      const res = await orderExceptionsService.revokeExecutionCancel(execId, reason);
      const isSuccess = Boolean(
        res &&
          (res.success === true ||
            res.status === true ||
            String(res.status || '').toLowerCase() === 'success' ||
            (String(res.code || '') === '200' && String(res.status || '').toLowerCase() !== 'error'))
      );

      let updatedStatus: number | null | undefined = targetExecution.executionStatus;
      let updatedStatusName: string | null | undefined = targetExecution.executionStatusName;

      if (isSuccess) {
        const refreshQuery = revokeLookupQuery.trim() || searchQuery.trim() || String(execId);
        try {
          const refreshedDetails = await fetchFullStatusCheckDetails(refreshQuery);
          if (refreshedDetails) {
            const latestDisplay = getLatestTimelineStatusDisplay(
              refreshedDetails,
              statusCheckReportService.getCachedExecutionStatusMap()
            );
            updatedStatus = latestDisplay.executionStatus ?? refreshedDetails.executionStatus;
            updatedStatusName = latestDisplay.statusName ?? refreshedDetails.executionStatusName;
            setRevokeLookupDetails(refreshedDetails);
          }
        } catch {
          updatedStatus = 2;
          updatedStatusName = 'ACCEPTED';
        }

        if (mode === 'SEARCH_CANCEL' && searchQuery.trim()) {
          handleSearchOrder();
        }

        const successMsg = res.message || res.content || `Cancellation revoked for Execution #${execId}!`;
        toast.success(successMsg);
        setLastActionResult({
          success: true,
          message: successMsg,
          executionId: execId,
          orderRefNo: orderRef,
          timestamp: res.timestamp || new Date().toISOString(),
        });

        setRevokeModalState((prev) =>
          prev
            ? {
                ...prev,
                submitting: false,
                result: {
                  success: true,
                  message: successMsg,
                  code: res.code ? String(res.code) : '200',
                  rawResponse: res,
                  updatedStatus,
                  updatedStatusName,
                  timestamp: res.timestamp || new Date().toISOString(),
                },
              }
            : null
        );
      } else {
        const failMsg = res?.message || res?.content || 'Failed to revoke cancellation';
        toast.error(failMsg);
        setRevokeModalState((prev) =>
          prev
            ? {
                ...prev,
                submitting: false,
                result: {
                  success: false,
                  message: failMsg,
                  code: res?.code ? String(res.code) : undefined,
                  rawResponse: res,
                  timestamp: new Date().toISOString(),
                },
              }
            : null
        );
      }
    } catch (err: any) {
      const errData = err?.response?.data;
      const errMsg = errData?.message || err?.message || 'Error revoking cancellation';
      toast.error(errMsg);
      setRevokeModalState((prev) =>
        prev
          ? {
              ...prev,
              submitting: false,
              result: {
                success: false,
                message: errMsg,
                code: errData?.code ? String(errData.code) : err?.response?.status ? String(err.response.status) : undefined,
                rawResponse: errData || { message: errMsg },
                timestamp: new Date().toISOString(),
              },
            }
          : null
      );
    } finally {
      setProcessing(false);
    }
  };

  // Helper for Status Badge Color
  const getStatusBadge = (statusNum?: number | null, statusName?: string | null) => {
    const s = String(statusName || '').toUpperCase();
    const num = Number(statusNum || 0);

    if (num === 15 || s === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
          <XCircle size={12} className="text-rose-600" />
          <span>CANCELLED (15)</span>
        </span>
      );
    }
    if (num === 4 || s === 'COURIER_ASSIGNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
          <Truck size={12} className="text-blue-600" />
          <span>COURIER_ASSIGNED (4)</span>
        </span>
      );
    }
    if (num === 3 || s === 'STOCK_ASSIGNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <Package size={12} className="text-amber-600" />
          <span>STOCK_ASSIGNED (3)</span>
        </span>
      );
    }
    if (num === 2 || s === 'ACCEPTED' || s === 'ORDER_ACCEPTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
          <CheckCircle2 size={12} className="text-indigo-600" />
          <span>ACCEPTED (2)</span>
        </span>
      );
    }
    if (num >= 7) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          <CheckCircle2 size={12} className="text-emerald-600" />
          <span>{s || `STATUS ${num}`}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
        <span>{s || `STATUS ${num}`}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4.5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0 shadow-xs border border-rose-100 dark:border-rose-900/40">
              <XCircle size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  Order Cancellation Console
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                  Status Search & Cancel
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                First verify order execution details via status API (<span className="font-mono text-slate-700 dark:text-slate-300">/order/executions/status-check</span>), retrieve Execution ID, and execute cancellation (<span className="font-mono text-slate-700 dark:text-slate-300">/order/execution/cancel/&#123;executionId&#125;</span>).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-1.5 shadow-xs grid grid-cols-2 lg:grid-cols-4 gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => {
            setMode('SEARCH_CANCEL');
            setSelectedReason(CANCEL_REASONS[0]);
            setCustomReason('');
            setLastActionResult(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer ${
            mode === 'SEARCH_CANCEL'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Search size={14} />
          <span>Search & Cancel Execution</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('BULK_CANCEL');
            setLastActionResult(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer ${
            mode === 'BULK_CANCEL'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers size={14} />
          <span>Bulk Cancel</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('CANCEL_STAGING');
            setSelectedReason(CANCEL_REASONS[0]);
            setCustomReason('');
            setLastActionResult(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer ${
            mode === 'CANCEL_STAGING'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Trash2 size={14} />
          <span>Cancel Staging Upload</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('REVOKE_EXECUTION');
            setSelectedReason(REVOKE_REASONS[0]);
            setCustomReason('');
            setLastActionResult(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer ${
            mode === 'REVOKE_EXECUTION'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ArchiveRestore size={14} />
          <span>Revoke Cancellation</span>
        </button>
      </div>

      {/* 3. PRIMARY MODE: SEARCH & CANCEL EXECUTION */}
      {mode === 'SEARCH_CANCEL' && (
        <div className="space-y-4">
          
          {/* Search Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-rose-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Step 1: Search Order Details via Status Check API
                </h2>
              </div>
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                POST /order/executions/status-check
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSearchOrder();
              }}
              className="space-y-3"
            >
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Enter Order Ref No, Execution Ref No, or Client Order No (e.g. ZK06369298)..."
                    className="w-full h-11 pl-10 pr-9 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all"
                  />
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={searching || !searchQuery.trim()}
                  className="h-11 px-6 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-40 cursor-pointer shrink-0"
                >
                  {searching ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Checking Status...</span>
                    </>
                  ) : (
                    <>
                      <Search size={14} />
                      <span>Search Details</span>
                    </>
                  )}
                </button>
              </div>

              {/* Sample queries chips */}
              <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-400">Quick Test Samples:</span>
                {['ZK06369298', 'ZK06369422-165009859-P1', 'RS008117608_0001'].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setSearchQuery(sample);
                      handleSearchOrder(sample);
                    }}
                    className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-600 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-300 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </form>
          </div>

          {/* Last Action Result Status Card */}
          {lastActionResult && (
            <div
              className={`rounded-2xl p-4 border shadow-sm flex items-start gap-3 animate-in fade-in zoom-in-95 duration-100 ${
                lastActionResult.success
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
              }`}
            >
              {lastActionResult.success ? (
                <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle size={20} className="text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 text-xs">
                <h4 className="font-bold text-sm">
                  {lastActionResult.success ? 'Order Execution Cancelled' : 'Cancellation Failed'}
                </h4>
                <p className="mt-0.5 font-medium">{lastActionResult.message}</p>
                {lastActionResult.remarks && (
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    Remarks: <strong className="font-semibold">{lastActionResult.remarks}</strong>
                  </p>
                )}
                {lastActionResult.executionId && (
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>Execution ID: <strong>{lastActionResult.executionId}</strong></span>
                    <span>•</span>
                    <span>Order Ref: <strong>{lastActionResult.orderRefNo}</strong></span>
                    {lastActionResult.timestamp && (
                      <>
                        <span>•</span>
                        <span>Time: {new Date(lastActionResult.timestamp).toLocaleTimeString()}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
              <button
                onClick={() => setLastActionResult(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Search Results Display */}
          {searchExecuted && !searching && matchedExecutions.length === 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                <Search size={20} />
              </div>
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No matching order executions found
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                The identifier <code className="font-mono text-slate-600 dark:text-slate-300 font-bold">&quot;{searchQuery}&quot;</code> did not match any active or historical executions in the status check database.
              </p>
            </div>
          )}

          {/* Matched Executions Cards */}
          {matchedExecutions.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Step 2: Review Execution Details ({matchedExecutions.length} record{matchedExecutions.length > 1 ? 's' : ''})
                </h3>
                <span className="text-xs text-slate-400">
                  Select an execution to cancel via <code className="font-mono">POST /order/execution/cancel/&#123;id&#125;</code>
                </span>
              </div>

              {matchedExecutions.map((item, idx) => {
                const execId = item.executionId;
                const isCancelled = item.executionStatus === 15 || item.executionStatusName === 'CANCELLED';
                const isOutscanned = item.executionStatus && item.executionStatus >= 7;
                const isExpanded = !!expandedTimelines[Number(execId || idx)];

                return (
                  <div
                    key={execId || idx}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
                  >
                    {/* Execution Top Bar */}
                    <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        {/* Execution ID Badge */}
                        <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-slate-400">Execution ID:</span>
                          <span className="font-mono text-sm font-extrabold text-blue-600 dark:text-blue-400">
                            #{execId || 'N/A'}
                          </span>
                          {execId && (
                            <button
                              type="button"
                              onClick={() => handleCopy(String(execId))}
                              title="Copy Execution ID"
                              className="text-slate-400 hover:text-blue-600 cursor-pointer ml-1"
                            >
                              {copiedId === String(execId) ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                            </button>
                          )}
                        </div>

                        {/* Status Badge */}
                        {getStatusBadge(item.executionStatus, item.executionStatusName)}

                        {/* Client Name */}
                        {item.clientName && (
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-200/60 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                            {item.clientName}
                          </span>
                        )}
                      </div>

                      {/* Execution Identifiers */}
                      <div className="flex items-center gap-4 text-xs font-mono">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase mr-1">Order Ref:</span>
                          <strong className="text-slate-900 dark:text-white font-bold">{item.orderRefNo || '-'}</strong>
                        </div>
                        {item.clientOrderNo && (
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase mr-1">Client Order:</span>
                            <span className="text-slate-700 dark:text-slate-300">{item.clientOrderNo}</span>
                          </div>
                        )}
                        {item.executionRefNo && (
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase mr-1">Ref:</span>
                            <span className="text-slate-600 dark:text-slate-400">{item.executionRefNo}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Details Grid: Customer, Product, Fulfillment */}
                    <div className="p-4.5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      
                      {/* Column 1: Customer & Address */}
                      <div className="space-y-2 border-r border-slate-100 dark:border-slate-800 pr-2">
                        <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                          <User size={13} className="text-blue-500" />
                          <span>Customer & Destination</span>
                        </div>
                        <div className="space-y-1 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                          <p className="font-bold text-slate-900 dark:text-white text-xs">
                            {[item.customerFirstName, item.customerLastName].filter(Boolean).join(' ') || 'Customer'}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                            📞 {item.mobile || 'No Mobile'}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 flex items-start gap-1 text-[11px] pt-1">
                            <MapPin size={12} className="shrink-0 mt-0.5 text-slate-400" />
                            <span>{[item.city, item.state].filter(Boolean).join(', ')} - <strong className="font-mono">{item.pincode}</strong></span>
                          </p>
                          {item.orderDate && (
                            <p className="text-[10px] text-slate-400 pt-1 flex items-center gap-1 font-mono">
                              <Calendar size={11} /> Order Date: {item.orderDate}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Column 2: Product & Pricing */}
                      <div className="space-y-2 border-r border-slate-100 dark:border-slate-800 pr-2">
                        <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                          <Package size={13} className="text-purple-500" />
                          <span>Product Details & Value</span>
                        </div>
                        <div className="space-y-1.5 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                          <p className="font-bold text-slate-900 dark:text-white leading-tight">
                            {item.productName || item.clientProductName || 'Product'}
                          </p>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>SKU: <code className="font-mono font-bold text-slate-800 dark:text-slate-200">{item.productCode || item.clientProductCode}</code></span>
                            <span>Qty: <strong className="font-mono font-bold text-slate-900 dark:text-white">{item.quantity || item.executionQty || 1}</strong></span>
                          </div>
                          {item.totalAmount !== undefined && (
                            <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
                              <span className="text-[11px] text-slate-500">Order Amount:</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                                ₹{Number(item.totalAmount || 0).toLocaleString()}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Column 3: Logistics & Carrier */}
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                          <Truck size={13} className="text-emerald-500" />
                          <span>Fulfillment & Waybill</span>
                        </div>
                        <div className="space-y-1.5 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">Courier:</span>
                            <strong className="text-slate-800 dark:text-slate-200 font-bold">{item.courierName || 'Not Assigned'}</strong>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">Ship Mode:</span>
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{item.shipMode || 'SURFACE'}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">AWB Number:</span>
                            <strong className="font-mono text-slate-900 dark:text-white">
                              {item.awbNumber || <span className="text-slate-400 font-normal">Pending AWB</span>}
                            </strong>
                          </div>
                          {item.courierAssignDate && (
                            <div className="text-[10px] text-slate-400 pt-1">
                              Assigned: {new Date(item.courierAssignDate).toLocaleString()}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Timeline History Section (Collapsible) */}
                    {item.timeline && item.timeline.length > 0 && (
                      <div className="px-4.5 pb-2 border-t border-slate-100 dark:border-slate-800/60">
                        <button
                          type="button"
                          onClick={() => toggleTimeline(Number(execId || idx))}
                          className="py-2.5 flex items-center justify-between w-full text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Clock size={13} className="text-blue-500" />
                            <span>Execution History Timeline ({item.timeline.length} events)</span>
                          </span>
                          <span className="flex items-center gap-1 text-[11px] text-slate-400">
                            {isExpanded ? 'Hide Timeline' : 'Show Timeline'}
                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </span>
                        </button>

                        {isExpanded && (
                          <div className="pb-3 pt-1 space-y-2 animate-in fade-in duration-100">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {item.timeline.map((event, eventIdx) => (
                                <div
                                  key={event.id || eventIdx}
                                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1 text-xs"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-800 dark:text-slate-200">
                                      {event.actionName || event.statusName || `Action #${event.actionType}`}
                                    </span>
                                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                      Status {event.status}
                                    </span>
                                  </div>
                                  {event.remarks && (
                                    <p className="text-[11px] text-slate-500 truncate">
                                      Remarks: {event.remarks}
                                    </p>
                                  )}
                                  {event.createdAt && (
                                    <p className="text-[10px] text-slate-400 font-mono">
                                      {new Date(event.createdAt).toLocaleString()}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Bar Footer */}
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-slate-500">
                        {isCancelled ? (
                          <span className="flex items-center gap-1.5 text-rose-600 font-bold">
                            <XCircle size={14} />
                            <span>This order execution is already cancelled (Stock & Waybill released).</span>
                          </span>
                        ) : isOutscanned ? (
                          <span className="flex items-center gap-1.5 text-amber-600 font-semibold">
                            <AlertTriangle size={14} />
                            <span>Outscanned order. Physically dispatched orders cannot be cancelled.</span>
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            Cancelling releases physical stock in <code className="font-mono font-bold text-slate-700 dark:text-slate-300">lstock</code> and flags waybill in <code className="font-mono font-bold text-slate-700 dark:text-slate-300">lcourier</code>.
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        {isCancelled ? (
                          <button
                            type="button"
                            onClick={() => openRevokeModal(item, 'Restoration requested by operator')}
                            disabled={processing || !execId}
                            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-40"
                          >
                            <ArchiveRestore size={14} />
                            <span>Revoke Cancellation</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleInitiateCancel(item)}
                            disabled={processing || isOutscanned || !execId}
                            className="flex items-center gap-1.5 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-40"
                          >
                            <XCircle size={14} />
                            <span>Cancel Order Execution (#{execId || 'N/A'})</span>
                          </button>
                        )}
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BULK CANCEL MODE */}
      {mode === 'BULK_CANCEL' && <BulkCancellationTab />}

      {/* 4. CANCEL STAGING MODE */}
      {mode === 'CANCEL_STAGING' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Trash2 className="h-4 w-4 text-rose-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Cancel Staging Upload Line
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Raw Staging Upload Row ID *
              </label>
              <input
                type="text"
                placeholder="Enter staging ID (e.g. 50421)..."
                value={directTargetId}
                onChange={(e) => setDirectTargetId(e.target.value)}
                className="w-full text-xs font-mono font-bold px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Cancellation Reason *
              </label>
              <select
                value={selectedReason}
                onChange={(e) => setSelectedReason(e.target.value)}
                className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={processing || !directTargetId.trim()}
              onClick={async () => {
                setProcessing(true);
                try {
                  const res = await orderExceptionsService.cancelStagingRow(directTargetId.trim(), effectiveReason);
                  if (res && res.status) {
                    toast.success(res.message || 'Staging row cancelled');
                    setDirectTargetId('');
                  } else {
                    toast.error(res?.message || 'Action failed');
                  }
                } catch (err: any) {
                  toast.error(err?.message || 'Error cancelling staging line');
                } finally {
                  setProcessing(false);
                }
              }}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm cursor-pointer disabled:opacity-40"
            >
              Cancel Staging Line
            </button>
          </div>
        </div>
      )}

      {/* 5. REVOKE CANCELLATION MODE */}
      {mode === 'REVOKE_EXECUTION' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ArchiveRestore className="h-4 w-4 text-emerald-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Revoke Cancellation (Restore to ACCEPTED 2)
                </h3>
              </div>
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                Lookup → POST /order/execution/cancel-revoke/&#123;executionId&#125;
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLookupForRevoke();
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Order Ref / Execution Ref / Pack Ref / Execution ID *
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        placeholder="e.g. ZJ16513622-01-P1-R1, ZK06369298, or 130379"
                        value={directTargetId}
                        onChange={(e) => {
                          setDirectTargetId(e.target.value);
                          setRevokeLookupError('');
                        }}
                        className="w-full text-xs font-mono font-bold px-3 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                      {directTargetId && (
                        <button
                          type="button"
                          onClick={() => {
                            setDirectTargetId('');
                            setRevokeLookupDetails(null);
                            setRevokeLookupQuery('');
                            setRevokeLookupError('');
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={revokeLookupLoading || !directTargetId.trim()}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      {revokeLookupLoading ? (
                        <>
                          <RefreshCw size={13} className="animate-spin" />
                          <span>Looking up...</span>
                        </>
                      ) : (
                        <>
                          <Search size={13} />
                          <span>Lookup</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Revocation Reason *
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedReason}
                      onChange={(e) => setSelectedReason(e.target.value)}
                      className="flex-1 min-w-0 text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    >
                      {REVOKE_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={processing || revokeLookupLoading || !directTargetId.trim()}
                      onClick={handleInitiateRevokeFromInput}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <ArchiveRestore size={13} />
                      <span>Revoke &amp; Restore</span>
                    </button>
                  </div>
                </div>
              </div>

              {selectedReason === 'Custom Reason' && (
                <div className="text-xs">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Custom Revocation Reason
                  </label>
                  <input
                    type="text"
                    placeholder="Enter custom reason for revoking cancellation..."
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </form>

            {revokeLookupError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{revokeLookupError}</span>
              </div>
            )}

            {!revokeLookupDetails && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] text-slate-400">
                  Click <strong className="text-slate-600 dark:text-slate-300">Lookup</strong> to fetch status from{' '}
                  <code className="font-mono text-slate-600 dark:text-slate-300">/order/executions/status-check</code> and resolve the numeric{' '}
                  <strong className="text-slate-600 dark:text-slate-300">executionId</strong>.
                </p>
              </div>
            )}
          </div>

          {/* Merged Order Details & Revoke Action Section */}
          {revokeLookupDetails && (() => {
            const latestDisplay = getLatestTimelineStatusDisplay(
              revokeLookupDetails,
              statusCheckReportService.getCachedExecutionStatusMap()
            );
            const resolvedStatusCode = latestDisplay.executionStatus ?? revokeLookupDetails.executionStatus;
            const resolvedStatusName = latestDisplay.statusName ?? revokeLookupDetails.executionStatusName;
            const isCancelled =
              resolvedStatusCode === 15 || String(resolvedStatusName || '').toUpperCase() === 'CANCELLED';

            return (
              <div className="border-t border-slate-200 dark:border-slate-800 animate-in fade-in duration-150">
                <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-xl shadow-2xs">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Execution ID:</span>
                      <span className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                        #{revokeLookupDetails.executionId}
                      </span>
                      {revokeLookupDetails.executionId && (
                        <button
                          type="button"
                          onClick={() => handleCopy(String(revokeLookupDetails.executionId))}
                          title="Copy Execution ID"
                          className="text-slate-400 hover:text-emerald-600 cursor-pointer ml-1"
                        >
                          {copiedId === String(revokeLookupDetails.executionId) ? (
                            <Check size={13} className="text-emerald-500" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Current Status:</span>
                      {renderStatusCheckBadge(
                        resolvedStatusCode,
                        resolvedStatusName,
                        revokeLookupDetails.isHold
                      )}
                    </div>

                    {(revokeLookupDetails.resolvedClientName || revokeLookupDetails.clientName) && (
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-200/60 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                        {revokeLookupDetails.resolvedClientName || revokeLookupDetails.clientName}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono flex-wrap">
                    {revokeLookupDetails.orderRefNo && (
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase mr-1">Order Ref:</span>
                        <strong className="text-slate-900 dark:text-white">{revokeLookupDetails.orderRefNo}</strong>
                      </div>
                    )}
                    {revokeLookupDetails.executionRefNo && (
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase mr-1">Exec Ref:</span>
                        <strong className="text-slate-700 dark:text-slate-300">{revokeLookupDetails.executionRefNo}</strong>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                    <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <User size={11} className="text-blue-500" />
                      <span>Customer</span>
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {[revokeLookupDetails.customerFirstName, revokeLookupDetails.customerLastName]
                        .filter(Boolean)
                        .join(' ') || 'Customer'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">{revokeLookupDetails.mobile || 'No Mobile'}</p>
                    <p className="text-[11px] text-slate-500">
                      {[revokeLookupDetails.city, revokeLookupDetails.state].filter(Boolean).join(', ')}
                      {revokeLookupDetails.pincode ? ` - ${revokeLookupDetails.pincode}` : ''}
                    </p>
                  </div>

                  <div className="space-y-1 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                    <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Package size={11} className="text-purple-500" />
                      <span>Product</span>
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white leading-tight">
                      {revokeLookupDetails.productName || revokeLookupDetails.clientProductName || 'Product'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      SKU: {revokeLookupDetails.productCode || revokeLookupDetails.clientProductCode || 'N/A'} • Qty:{' '}
                      {revokeLookupDetails.quantity || revokeLookupDetails.executionQty || 1}
                    </p>
                    {revokeLookupDetails.clientOrderNo && (
                      <p className="text-[11px] font-mono text-slate-500">
                        Client Order: {revokeLookupDetails.clientOrderNo}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                    <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Truck size={11} className="text-emerald-500" />
                      <span>Fulfillment</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Courier: <strong>{revokeLookupDetails.courierName || 'Not Assigned'}</strong>
                    </p>
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      AWB: <strong>{revokeLookupDetails.awbNumber || 'Pending AWB'}</strong>
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Ship Mode: {revokeLookupDetails.shipMode || 'SURFACE'}
                    </p>
                  </div>
                </div>

                {!isCancelled && (
                  <div className="px-4 pb-4">
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                      <AlertTriangle size={15} className="shrink-0" />
                      <span>
                        Current status is <strong>{resolvedStatusName || resolvedStatusCode}</strong> (not{' '}
                        <strong>CANCELLED (15)</strong>). Revoke cancellation typically restores cancelled executions to ACCEPTED (2).
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && selectedExecutionForCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            
            {/* Header */}
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Confirm Order Cancellation
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Execution ID: <strong className="text-rose-600 font-bold">#{selectedExecutionForCancel.executionId}</strong>
                </p>
              </div>
            </div>

            {/* Content & Details */}
            <div className="text-xs space-y-3 text-slate-600 dark:text-slate-300">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1.5 border border-slate-200/60 dark:border-slate-700/60">
                <div className="flex justify-between">
                  <span className="text-slate-400">Order Ref No:</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">{selectedExecutionForCancel.orderRefNo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Customer:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedExecutionForCancel.customerFirstName || 'Customer'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Product:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[260px]">{selectedExecutionForCancel.productName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Status:</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">{selectedExecutionForCancel.executionStatusName || selectedExecutionForCancel.executionStatus}</span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Cancellation Remarks <span className="text-rose-500">*</span>
                </label>
                <select
                  value={cancelRemarkPreset}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCancelRemarkPreset(val);
                    setCancelRemarks(val === 'Custom Reason' ? '' : val);
                  }}
                  className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                >
                  {CANCEL_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={cancelRemarks}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCancelRemarks(val);
                    setCancelRemarkPreset(CANCEL_REASONS.includes(val) && val !== 'Custom Reason' ? val : 'Custom Reason');
                  }}
                  placeholder="Enter cancellation remarks (e.g. Cancelled on customer request)..."
                  className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>

              <div className="text-[11px] text-slate-500 font-mono break-all">
                API: POST /order/execution/cancel/{selectedExecutionForCancel.executionId} &rarr;{' '}
                {JSON.stringify({ remarks: cancelRemarks.trim() || '...' })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowConfirmModal(false);
                  setSelectedExecutionForCancel(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                No, Keep Order
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelExecution}
                disabled={processing || !cancelRemarks.trim()}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {processing ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Cancelling...</span>
                  </>
                ) : (
                  <span>Yes, Cancel Execution</span>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Revoke Cancellation Centered Confirmation & Response Modal */}
      {revokeModalState?.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-100"
          onClick={(e) => {
            if (e.target === e.currentTarget && !revokeModalState.submitting) {
              setRevokeModalState(null);
            }
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            {revokeModalState.result ? (
              /* Step 2: API Response View */
              <>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        revokeModalState.result.success
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600'
                          : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600'
                      }`}
                    >
                      {revokeModalState.result.success ? (
                        <CheckCircle2 size={20} />
                      ) : (
                        <AlertTriangle size={20} />
                      )}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {revokeModalState.result.success
                          ? 'Cancellation Revoked'
                          : 'Revocation Failed'}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        Execution ID:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          #{revokeModalState.execution.executionId}
                        </strong>
                        {revokeModalState.result.code ? ` • Code ${revokeModalState.result.code}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevokeModalState(null)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div
                  className={`p-3.5 rounded-2xl border text-xs font-semibold ${
                    revokeModalState.result.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {revokeModalState.result.message}
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1.5 border border-slate-200/60 dark:border-slate-700/60 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Execution Ref No:</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {revokeModalState.execution.executionRefNo || '-'}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Order Ref No:</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {revokeModalState.execution.orderRefNo || '-'}
                    </strong>
                  </div>
                  {revokeModalState.result.success && (
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400">Updated Status:</span>
                      {renderStatusCheckBadge(
                        revokeModalState.result.updatedStatus,
                        revokeModalState.result.updatedStatusName,
                        false,
                        true
                      )}
                    </div>
                  )}
                </div>

                {revokeModalState.result.rawResponse && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      API Response
                    </span>
                    <pre className="p-3 rounded-xl bg-slate-950 text-slate-200 text-[11px] font-mono overflow-x-auto max-h-40">
                      {JSON.stringify(revokeModalState.result.rawResponse, null, 2)}
                    </pre>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRevokeModalState(null)}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </>
            ) : (
              /* Step 1: Confirmation View */
              <>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                      <ArchiveRestore size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Confirm Revoke Cancellation
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        Execution ID:{' '}
                        <strong className="text-emerald-600 font-bold">
                          #{revokeModalState.execution.executionId}
                        </strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={revokeModalState.submitting}
                    onClick={() => setRevokeModalState(null)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="text-xs space-y-3 text-slate-600 dark:text-slate-300">
                  <p className="text-slate-600 dark:text-slate-300">
                    Are you sure you want to revoke cancellation for Execution{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      #{revokeModalState.execution.executionId}
                    </strong>{' '}
                    and restore it to <strong>ACCEPTED (2)</strong>?
                  </p>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1.5 border border-slate-200/60 dark:border-slate-700/60">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Execution Ref No:</span>
                      <strong className="font-mono text-slate-800 dark:text-slate-200">
                        {revokeModalState.execution.executionRefNo || '-'}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Order Ref No:</span>
                      <strong className="font-mono text-slate-800 dark:text-slate-200">
                        {revokeModalState.execution.orderRefNo || '-'}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Customer:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {[
                          revokeModalState.execution.customerFirstName,
                          revokeModalState.execution.customerLastName,
                        ]
                          .filter(Boolean)
                          .join(' ') || 'Customer'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Product:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[260px]">
                        {revokeModalState.execution.productName ||
                          revokeModalState.execution.clientProductName ||
                          '-'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400">Current Status:</span>
                      {(() => {
                        const latest = getLatestTimelineStatusDisplay(
                          revokeModalState.execution,
                          statusCheckReportService.getCachedExecutionStatusMap()
                        );
                        return renderStatusCheckBadge(
                          latest.executionStatus ?? revokeModalState.execution.executionStatus,
                          latest.statusName ?? revokeModalState.execution.executionStatusName,
                          revokeModalState.execution.isHold,
                          true
                        );
                      })()}
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Reason:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 text-right max-w-[260px]">
                        {revokeModalState.reason}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 font-mono">
                    API: POST /order/execution/cancel-revoke/{revokeModalState.execution.executionId}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={revokeModalState.submitting}
                    onClick={() => setRevokeModalState(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-40"
                  >
                    No, Keep Cancelled
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRevokeExecution}
                    disabled={revokeModalState.submitting}
                    className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-40"
                  >
                    {revokeModalState.submitting ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>Revoking...</span>
                      </>
                    ) : (
                      <span>Yes, Revoke Cancellation</span>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
