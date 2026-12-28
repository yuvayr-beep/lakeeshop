'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, Loader2, AlertCircle, Activity } from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
} from '@/services/statusCheckReport.service';
import {
  StatusCheckSummaryBanner,
  StatusCheckDetailsView,
  fetchFullStatusCheckDetails,
} from '@/app/admin/components/StatusCheckDetailsView';
import { toast } from 'sonner';

export default function StatusCheckReportClient() {
  const searchParams = useSearchParams();
  const lastAutoSearchedRef = useRef<string>('');
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [details, setDetails] = useState<StatusCheckReportDetails | null>(null);
  const [loadingTimeline, setLoadingTimeline] = useState<boolean>(false);

  // Search Handler
  const handleSearch = useCallback(
    async (queryParam?: string) => {
      const query = (queryParam !== undefined ? queryParam : identifierInput).trim();
      if (!query) {
        toast.error('Please enter a reference identifier (e.g. LK007506759_0001).');
        return;
      }

      setLoading(true);
      setErrorMsg('');
      setDetails(null);

      try {
        const enrichedData = await fetchFullStatusCheckDetails(query);
        if (!enrichedData) {
          setErrorMsg(`No order execution details found for identifier "${query}".`);
          toast.error('No matching records found.');
        } else {
          setDetails(enrichedData);
          toast.success(`Loaded details for "${query}"`);
        }
      } catch (err: any) {
        const msg =
          err.response?.data?.message || err.message || 'Failed to fetch status check report.';
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [identifierInput]
  );

  // Auto-populate and trigger search when navigated from topbar Quick Order Status Check popup (?q=...)
  useEffect(() => {
    const paramQuery = (searchParams.get('q') || searchParams.get('identifier') || '').trim();
    if (!paramQuery || lastAutoSearchedRef.current === paramQuery) return;
    lastAutoSearchedRef.current = paramQuery;
    setIdentifierInput(paramQuery);
    handleSearch(paramQuery);
  }, [searchParams, handleSearch]);

  // Refresh Timeline from Child Timeline API
  const handleRefreshTimeline = async () => {
    if (!details) return;
    const cId =
      details.childOrderId ||
      details.child_order_id ||
      (details.childOrderRefNo?.includes('-') ? details.childOrderRefNo.split('-')[1] : null);
    const execId = details.executionId ?? null;
    if (!cId && !execId) {
      toast.error('No Child Order ID or Execution ID found to refresh timeline.');
      return;
    }
    setLoadingTimeline(true);
    try {
      let refreshedTimeline = cId ? await statusCheckReportService.getChildTimeline(cId) : [];
      if ((!refreshedTimeline || refreshedTimeline.length === 0) && execId) {
        refreshedTimeline = await statusCheckReportService.getExecutionTimeline(execId);
      }
      if (refreshedTimeline && refreshedTimeline.length > 0) {
        setDetails((prev) => (prev ? { ...prev, timeline: refreshedTimeline } : prev));
        toast.success(`Refreshed timeline (${refreshedTimeline.length} events)`);
      } else {
        toast.info('No events found in timeline.');
      }
    } catch {
      toast.error('Failed to refresh timeline.');
    } finally {
      setLoadingTimeline(false);
    }
  };

  return (
    <AdminLayout
      pageTitle="Status Check Report"
      pageSubtitle="Real-time order status tracking, lifecycle event timeline, and courier assignment details across reference identifiers."
      pageIcon={<Activity size={22} className="text-amber-500" />}
    >
      <div className="space-y-6 pb-16">
        {/* IDENTIFIER SEARCH & MATCHED SUMMARY COMBINED CARD */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Searches Execution Ref, Pack Ref, AWB No, Order Ref, Client Order No, PO No
            </label>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                type="text"
                value={identifierInput}
                onChange={(e) => setIdentifierInput(e.target.value)}
                placeholder="LK007506759_0001"
                className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 pl-10 pr-4 py-2.5 text-xs font-semibold focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all shadow-2xs"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-10 px-6 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-amber-500/20 shadow-2xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
              <span>Search Status</span>
            </button>
          </form>

          {details && (
            <StatusCheckSummaryBanner details={details} identifierInput={identifierInput} />
          )}
        </div>

        {/* ERROR STATE */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* NO DATA STATE */}
        {!details && !loading && !errorMsg && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Search size={28} />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              No Order Selected
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Enter any identifier like Execution Ref, Pack Ref, AWB No, Order Ref, Client Order
              No, or PO No above to view complete order status and timeline.
            </p>
          </div>
        )}

        {/* DETAILS DISPLAY SECTIONS */}
        {details && (
          <StatusCheckDetailsView
            details={details}
            loadingTimeline={loadingTimeline}
            onRefreshTimeline={handleRefreshTimeline}
          />
        )}
      </div>
    </AdminLayout>
  );
}
