'use client';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar, Plus, Search, Filter, RefreshCw, Loader2,
  ChevronRight, Edit2, Play, CheckCircle2, XCircle,
  FileText, Sparkles, Layers, ShieldCheck
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { StocktakingEvent, EVENT_TYPES, EVENT_STATUSES } from '../types';
import { getCurrentUserId, parseNdjsonOrJson } from '../utils';
import CreateEventModal from './CreateEventModal';

interface EventListProps {
  onSelectEvent: (event: StocktakingEvent) => void;
}

export default function EventList({ onSelectEvent }: EventListProps) {
  const [events, setEvents] = useState<StocktakingEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<StocktakingEvent | null>(null);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/stock/stocktaking-events`, {
        params: { size: 100 },
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data]
      });
      const list = parseNdjsonOrJson<StocktakingEvent>(res.data);
      setEvents(list);
    } catch (err) {
      console.error('Failed to load stocktaking events:', err);
      toast.error('Failed to load stocktaking events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  // Filter events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (typeFilter !== 'all' && String(ev.eventType) !== typeFilter) return false;
      if (statusFilter !== 'all' && String(ev.status) !== statusFilter) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        ev.eventName?.toLowerCase().includes(q) ||
        ev.remarks?.toLowerCase().includes(q) ||
        String(ev.id).includes(q)
      );
    });
  }, [events, searchQuery, typeFilter, statusFilter]);

  // Event KPI summary
  const metrics = useMemo(() => {
    const total = events.length;
    const inProgress = events.filter((e) => e.status === 1).length;
    const completed = events.filter((e) => e.status === 2).length;
    const approved = events.filter((e) => e.status === 3).length;
    return { total, inProgress, completed, approved };
  }, [events]);

  // Transition Event Status
  const handleTransitionStatus = async (eventId: number, newStatus: number, statusLabel: string) => {
    if (!window.confirm(`Are you sure you want to transition this event to ${statusLabel}?`)) {
      return;
    }

    try {
      const res = await axiosInstance.patch(`/stock/stocktaking-events/${eventId}/status?status=${newStatus}`, null);
      if (res.data?.code === 200 || res.status === 200) {
        toast.success(`Event status updated to ${statusLabel}.`);
        fetchEvents();
      } else {
        toast.error(res.data?.message || 'Failed to update event status.');
      }
    } catch (err: any) {
      console.error('Error transitioning event:', err);
      toast.error(err.response?.data?.message || 'Failed to transition event status.');
    }
  };

  return (
    <div className="space-y-6 w-full animate-in fade-in">
      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Audits</span>
            <span className="text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">{metrics.total}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Calendar size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500 block">In-Progress</span>
            <span className="text-xl font-black text-blue-600 dark:text-blue-400 tabular-nums">{metrics.inProgress}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-955/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Play size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500 block">Pending Review</span>
            <span className="text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums">{metrics.completed}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-955/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 block">Closed & Reconciled</span>
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{metrics.approved}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
        </div>
      </div>

      {/* Control Bar: Search, Filters, and New Event Button */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 flex-wrap">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search event name, remarks, ID..."
              className="w-full h-10 pl-3 pr-8 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none"
            />
            <Search size={14} className="absolute right-3 top-3 text-slate-400" />
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none font-semibold text-slate-700 dark:text-slate-300"
          >
            <option value="all">All Audit Types</option>
            {Object.entries(EVENT_TYPES).map(([code, t]) => (
              <option key={`type-${code}`} value={code}>
                {t.label}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none font-semibold text-slate-700 dark:text-slate-300"
          >
            <option value="all">All Statuses</option>
            {Object.entries(EVENT_STATUSES).map(([code, s]) => (
              <option key={`status-${code}`} value={code}>
                {s.label}
              </option>
            ))}
          </select>

          {/* Refresh */}
          <button
            onClick={fetchEvents}
            disabled={loading}
            className="h-10 w-10 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            title="Refresh Events"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Create Event Trigger */}
        <button
          onClick={() => {
            setEditingEvent(null);
            setIsModalOpen(true);
          }}
          className="px-5 py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 shrink-0"
        >
          <Plus size={15} />
          New Stocktake Event
        </button>
      </div>

      {/* Events List / Cards */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
          <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
          <span>Loading stocktaking audit events...</span>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-16 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center">
            <Calendar size={28} />
          </div>
          <h5 className="text-base font-bold text-slate-800 dark:text-slate-100">
            No Stocktaking Events Found
          </h5>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Get started by creating your first inventory audit campaign, spot-check, or physical cycle count.
          </p>
          <button
            onClick={() => {
              setEditingEvent(null);
              setIsModalOpen(true);
            }}
            className="px-5 py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5"
          >
            <Plus size={15} /> Create First Audit Event
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEvents.map((ev) => {
            const typeInfo = EVENT_TYPES[ev.eventType] || { label: 'Audit', badge: 'bg-slate-100 text-slate-700' };
            const statusInfo = EVENT_STATUSES[ev.status] || { label: 'Draft', badge: 'bg-slate-100 text-slate-700' };

            return (
              <div
                key={`event-${ev.id}`}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4 group"
              >
                <div className="space-y-3">
                  {/* Badges row */}
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${typeInfo.badge}`}>
                      {typeInfo.label}
                    </span>
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusInfo.badge}`}>
                      {statusInfo.label}
                    </span>
                  </div>

                  {/* Title & Scope */}
                  <div>
                    <h5 className="text-sm font-black text-slate-800 dark:text-slate-100 group-hover:text-[var(--primary)] transition-colors line-clamp-1">
                      {ev.eventName}
                    </h5>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {ev.remarks || 'No remarks provided.'}
                    </p>
                  </div>

                  {/* Date details */}
                  <div className="text-[11px] text-slate-400 space-y-0.5 font-medium pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span>Event ID:</span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300">#{ev.id}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Started:</span>
                      <span>{ev.startDate ? new Date(ev.startDate).toLocaleDateString() : 'Pending'}</span>
                    </div>
                    {ev.endDate && (
                      <div className="flex items-center justify-between">
                        <span>Closed:</span>
                        <span>{new Date(ev.endDate).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Controls */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    onClick={() => onSelectEvent(ev)}
                    className="px-4 py-2 bg-[var(--primary-light-bg)] hover:bg-[var(--primary)] text-[var(--primary)] hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                  >
                    <Layers size={13} />
                    <span>View Sessions</span>
                    <ChevronRight size={13} />
                  </button>

                  <div className="flex items-center gap-1">
                    {/* Edit button if Draft */}
                    {ev.status === 0 && (
                      <button
                        onClick={() => {
                          setEditingEvent(ev);
                          setIsModalOpen(true);
                        }}
                        className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all"
                        title="Edit Event Parameters"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}

                    {/* Quick advance to In-Progress if Draft */}
                    {ev.status === 0 && (
                      <button
                        onClick={() => handleTransitionStatus(ev.id, 1, 'In-Progress')}
                        className="p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-955/30 rounded-lg transition-all"
                        title="Start Audit (Set In-Progress)"
                      >
                        <Play size={14} />
                      </button>
                    )}

                    {/* Quick complete if In-Progress */}
                    {ev.status === 1 && (
                      <button
                        onClick={() => handleTransitionStatus(ev.id, 2, 'Completed')}
                        className="p-2 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-955/30 rounded-lg transition-all"
                        title="Mark Counts Completed"
                      >
                        <ShieldCheck size={14} />
                      </button>
                    )}

                    {/* Quick approve / close if Completed */}
                    {ev.status === 2 && (
                      <button
                        onClick={() => handleTransitionStatus(ev.id, 3, 'Approved')}
                        className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg transition-all"
                        title="Sign Off & Close Event"
                      >
                        <CheckCircle2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Event Modal */}
      <CreateEventModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingEvent(null);
        }}
        onSuccess={fetchEvents}
        editingEvent={editingEvent}
      />
    </div>
  );
}
