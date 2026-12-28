'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Search,
  Loader2,
  X,
  Activity,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
} from '@/services/statusCheckReport.service';
import {
  StatusCheckSummaryBanner,
  StatusCheckDetailsView,
  fetchFullStatusCheckDetails,
} from './StatusCheckDetailsView';
import { toast } from 'sonner';

export default function GlobalStatusCheckSearch() {
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingTimeline, setLoadingTimeline] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [details, setDetails] = useState<StatusCheckReportDetails | null>(null);
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string>('');
  const [mounted, setMounted] = useState<boolean>(false);

  const fullReportHref = useMemo(() => {
    const q = (lastSearchedQuery || identifierInput).trim();
    return q
      ? `/admin/orders/reports/status-check?q=${encodeURIComponent(q)}`
      : '/admin/orders/reports/status-check';
  }, [lastSearchedQuery, identifierInput]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  const handleSearch = useCallback(
    async (queryParam?: string) => {
      const query = (queryParam !== undefined ? queryParam : identifierInput).trim();
      if (!query) {
        toast.error('Please enter a reference identifier (e.g. LK007506759_0001).');
        return;
      }

      setModalOpen(true);
      setLastSearchedQuery(query);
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
          err?.response?.data?.message || err?.message || 'Failed to fetch status check report.';
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [identifierInput]
  );

  const handleRefreshTimeline = async () => {
    if (!details) return;
    const cId =
      details.childOrderId ||
      details.child_order_id ||
      (details.childOrderRefNo?.includes('-') ? details.childOrderRefNo.split('-')[1] : null);
    if (!cId) {
      toast.error('No Child Order ID found to refresh timeline.');
      return;
    }
    setLoadingTimeline(true);
    try {
      const childTimeline = await statusCheckReportService.getChildTimeline(cId);
      if (childTimeline && childTimeline.length > 0) {
        setDetails((prev) => (prev ? { ...prev, timeline: childTimeline } : prev));
        toast.success(`Refreshed timeline (${childTimeline.length} events)`);
      } else {
        toast.info('No events found in child timeline.');
      }
    } catch {
      toast.error('Failed to refresh child timeline.');
    } finally {
      setLoadingTimeline(false);
    }
  };

  return (
    <>
      {/* Desktop Topbar Inline Status Check Search Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
        className="hidden md:flex items-center gap-1 2xl:gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl pl-2 pr-1 py-0.5 2xl:pl-2.5 2xl:pr-1 2xl:py-1 focus-within:ring-2 focus-within:ring-amber-500/30 focus-within:border-amber-500 transition-all"
      >
        <Search size={14} className="text-amber-500 shrink-0" />
        <input
          type="text"
          value={identifierInput}
          onChange={(e) => setIdentifierInput(e.target.value)}
          placeholder="Status Check (AWB, Pack, Order Ref...)"
          aria-label="Status Check Search"
          className="w-24 lg:w-28 xl:w-32 2xl:w-44 bg-transparent text-[11px] 2xl:text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
        />
        {identifierInput && (
          <button
            type="button"
            onClick={() => setIdentifierInput('')}
            className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
            title="Clear"
          >
            <X size={13} />
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className="px-2 py-0.5 2xl:px-2.5 2xl:py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] 2xl:text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
          title="Search Order Status"
        >
          {loading ? <Loader2 size={12} className="animate-spin" /> : <span>Check</span>}
        </button>
      </form>

      {/* Mobile Search Trigger Button */}
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="flex md:hidden items-center justify-center w-9 h-9 rounded-xl text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 transition-all cursor-pointer"
        title="Quick Status Check"
        aria-label="Quick Status Check"
      >
        <Search size={16} />
      </button>

      {/* Full-Viewport Portal Popup Modal */}
      {mounted &&
        modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-5 md:p-8 bg-slate-900/65 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setModalOpen(false);
              }
            }}
          >
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-6xl w-full shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
              {/* Modal Header with Search Box */}
              <div className="px-5 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Activity size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        Quick Order Status Check
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Searches Execution Ref, Pack Ref, AWB No, Order Ref, Client Order No, PO No
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={fullReportHref}
                      onClick={() => setModalOpen(false)}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
                    >
                      <ExternalLink size={13} />
                      <span>Full Report Page</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      aria-label="Close Status Check Popup"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Search Form inside Popup */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSearch();
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="relative flex-1">
                    <Search
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      size={16}
                    />
                    <input
                      type="text"
                      value={identifierInput}
                      onChange={(e) => setIdentifierInput(e.target.value)}
                      placeholder="LK007506759_0001"
                      autoFocus
                      className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 pl-10 pr-9 py-2 text-xs font-semibold focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all"
                    />
                    {identifierInput && (
                      <button
                        type="button"
                        onClick={() => setIdentifierInput('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="h-9 px-5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-amber-500/20 shadow-2xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {loading ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Search size={14} />
                    )}
                    <span>Search Status</span>
                  </button>
                </form>

                {details && !loading && (
                  <StatusCheckSummaryBanner
                    details={details}
                    identifierInput={lastSearchedQuery || identifierInput}
                  />
                )}
              </div>

              {/* Scrollable Body */}
              <div className="p-5 overflow-y-auto flex-1 space-y-5 scrollbar-thin">
                {loading && (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
                    <Loader2 size={28} className="animate-spin text-amber-500" />
                    <p className="text-xs font-semibold">
                      Fetching order status &amp; lifecycle timeline for{' '}
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {lastSearchedQuery}
                      </span>
                      ...
                    </p>
                  </div>
                )}

                {!loading && errorMsg && (
                  <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {!loading && !errorMsg && !details && (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                      <Search size={24} />
                    </div>
                    <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                      Search Any Order Identifier
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Enter Execution Ref, Pack Ref, AWB No, Order Ref, Client Order No, or PO No
                      above to view complete status and timeline right on this screen.
                    </p>
                  </div>
                )}

                {!loading && details && (
                  <StatusCheckDetailsView
                    details={details}
                    loadingTimeline={loadingTimeline}
                    onRefreshTimeline={handleRefreshTimeline}
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
