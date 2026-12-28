'use client';
import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Plus, Layers, ShieldCheck, PackagePlus, Loader2,
  Calendar, Info, RefreshCw, Send, CheckCircle2, ChevronRight
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  StocktakingEvent, StocktakingSession, EVENT_TYPES, EVENT_STATUSES, SESSION_STATUSES
} from '../types';
import { getCurrentUserId, parseNdjsonOrJson } from '../utils';
import CreateSessionModal from './CreateSessionModal';
import VarianceReviewModal from './VarianceReviewModal';
import OpenStockReconcileModal from './OpenStockReconcileModal';

interface SessionListProps {
  event: StocktakingEvent;
  onBack: () => void;
  onSelectSession: (session: StocktakingSession) => void;
  onEventUpdated: () => void;
}

export default function SessionList({
  event,
  onBack,
  onSelectSession,
  onEventUpdated
}: SessionListProps) {
  const [sessions, setSessions] = useState<StocktakingSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Review & Reconcile Modals
  const [reviewSession, setReviewSession] = useState<StocktakingSession | null>(null);
  const [reconcileSession, setReconcileSession] = useState<StocktakingSession | null>(null);

  const eventTypeInfo = EVENT_TYPES[event.eventType] || { label: 'Audit', badge: 'bg-slate-100' };
  const eventStatusInfo = EVENT_STATUSES[event.status] || { label: 'Draft', badge: 'bg-slate-100' };

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/stock/stocktaking-sessions`, {
        params: { eventId: event.id, size: 100 },
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data]
      });
      const list = parseNdjsonOrJson<StocktakingSession>(res.data);
      setSessions(list);
    } catch (err) {
      console.error('Error fetching sessions:', err);
      toast.error('Failed to load counting sessions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [event.id]);

  // Transition Event Status (e.g. to In-Progress or Approved)
  const handleTransitionEventStatus = async (newStatus: number, statusLabel: string) => {
    if (!window.confirm(`Are you sure you want to transition this event to ${statusLabel}?`)) {
      return;
    }

    try {
      const res = await axiosInstance.patch(`/stock/stocktaking-events/${event.id}/status?status=${newStatus}`, null);
      if (res.data?.code === 200 || res.status === 200) {
        toast.success(`Event transitioned to ${statusLabel} successfully.`);
        onEventUpdated();
      } else {
        toast.error(res.data?.message || 'Failed to update event status.');
      }
    } catch (err: any) {
      console.error('Error updating event status:', err);
      toast.error(err.response?.data?.message || 'Failed to update event status.');
    }
  };

  return (
    <div className="space-y-6 w-full animate-in fade-in">
      {/* Event Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              onClick={onBack}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shrink-0 mt-0.5"
              title="Back to All Events"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
                  {event.eventName}
                </h3>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${eventTypeInfo.badge}`}>
                  {eventTypeInfo.label}
                </span>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${eventStatusInfo.badge}`}>
                  {eventStatusInfo.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                {event.remarks || 'No specific event remarks provided.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={fetchSessions}
              disabled={loading}
              className="p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 transition-all"
              title="Refresh Sessions"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>

            {/* Advance to In-Progress if Draft */}
            {event.status === 0 && (
              <button
                onClick={() => handleTransitionEventStatus(1, 'In-Progress')}
                className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm transition-all"
              >
                Start Counting (Set In-Progress)
              </button>
            )}

            {/* Close / Approve Event if Completed */}
            {event.status === 2 && (
              <button
                onClick={() => handleTransitionEventStatus(3, 'Approved')}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm transition-all"
              >
                Close & Approve Event
              </button>
            )}

            {/* Create Session Button */}
            <button
              onClick={() => setIsCreateModalOpen(true)}
              disabled={event.status === 3 || event.status === 4}
              className="px-4 py-2 text-xs font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus size={14} />
              New Counting Session
            </button>
          </div>
        </div>

        {/* Informational Guidance */}
        <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex items-center justify-between flex-wrap gap-2">
          <span>
            Sessions break down the audit into zones, aisles, or auditor tasks. Counts can be entered concurrently across sessions.
          </span>
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Total Sessions: <strong>{sessions.length}</strong>
          </span>
        </div>
      </div>

      {/* Sessions Grid / List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Counting Sessions ({sessions.length})
          </h5>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
            <span>Loading counting sessions...</span>
          </div>
        ) : sessions.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
              <Layers size={24} />
            </div>
            <h6 className="text-sm font-bold text-slate-700 dark:text-slate-300">
              No Counting Sessions Created Yet
            </h6>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Create an operational counting session to assign warehouse zones, racks, or aisles for physical tallying.
            </p>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-4 py-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5"
            >
              <Plus size={14} /> Start First Session
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sessions.map((sess) => {
              const sessStatus = SESSION_STATUSES[sess.status] || { label: 'Draft', badge: 'bg-slate-100' };

              return (
                <div
                  key={`session-${sess.id}`}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4 group"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-500">
                        Session #{sess.id}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${sessStatus.badge}`}>
                        {sessStatus.label}
                      </span>
                    </div>

                    <div>
                      <h6 className="text-sm font-bold text-slate-800 dark:text-slate-100 line-clamp-2">
                        {sess.remarks || 'General Counting Session'}
                      </h6>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1">
                        <Calendar size={11} />
                        <span>Created: {sess.createdAt ? new Date(sess.createdAt).toLocaleDateString() : 'N/A'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      onClick={() => onSelectSession(sess)}
                      className="px-3.5 py-1.5 bg-[var(--primary-light-bg)] hover:bg-[var(--primary)] text-[var(--primary)] hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                    >
                      <span>Open Workspace</span>
                      <ChevronRight size={13} />
                    </button>

                    <div className="flex items-center gap-1">
                      {/* Review sheet / approval trigger */}
                      <button
                        onClick={() => setReviewSession(sess)}
                        className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg transition-all"
                        title="Variance Review & Sign-Off"
                      >
                        <ShieldCheck size={16} />
                      </button>

                      {/* Open Stock upload if approved */}
                      {sess.status === 3 && (
                        <button
                          onClick={() => setReconcileSession(sess)}
                          className="p-1.5 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/30 rounded-lg transition-all"
                          title="Upload Open Stock Reconciliation"
                        >
                          <PackagePlus size={16} />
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

      {/* Create Session Modal */}
      <CreateSessionModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={fetchSessions}
        event={event}
      />

      {/* Review Modal */}
      {reviewSession && (
        <VarianceReviewModal
          isOpen={!!reviewSession}
          onClose={() => setReviewSession(null)}
          session={reviewSession}
          event={event}
          onSessionUpdated={() => {
            fetchSessions();
            onEventUpdated();
          }}
          onOpenReconcile={() => {
            setReconcileSession(reviewSession);
            setReviewSession(null);
          }}
        />
      )}

      {/* Open Stock Upload Reconcile Modal */}
      {reconcileSession && (
        <OpenStockReconcileModal
          isOpen={!!reconcileSession}
          onClose={() => setReconcileSession(null)}
          session={reconcileSession}
          onSuccess={() => {
            fetchSessions();
            onEventUpdated();
          }}
        />
      )}
    </div>
  );
}
