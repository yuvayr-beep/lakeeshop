'use client';
import React, { useState, useEffect } from 'react';
import { X, Calendar, Plus, Edit2, Loader2, Info } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { StocktakingEvent, EVENT_TYPES } from '../types';
import { getCurrentUserId } from '../utils';

interface CreateEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingEvent?: StocktakingEvent | null;
}

export default function CreateEventModal({
  isOpen,
  onClose,
  onSuccess,
  editingEvent
}: CreateEventModalProps) {
  const [eventName, setEventName] = useState('');
  const [eventType, setEventType] = useState<number>(1);
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editingEvent) {
      setEventName(editingEvent.eventName || '');
      setEventType(editingEvent.eventType || 1);
      setRemarks(editingEvent.remarks || '');
    } else {
      setEventName('');
      setEventType(1);
      setRemarks('');
    }
  }, [editingEvent, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventName.trim()) {
      toast.error('Event Name is required.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (editingEvent) {
        // Edit existing Draft event
        const res = await axiosInstance.put(`/stock/stocktaking-events/${editingEvent.id}`, {
          eventName: eventName.trim(),
          eventType: Number(eventType),
          remarks: remarks.trim()
        });
        if (res.data?.code === 200 || res.status === 200) {
          toast.success('Stocktaking event updated successfully.');
          onSuccess();
          onClose();
        } else {
          toast.error(res.data?.message || 'Failed to update event.');
        }
      } else {
        // Create new event
        const res = await axiosInstance.post('/stock/stocktaking-events', {
          eventName: eventName.trim(),
          eventType: Number(eventType),
          remarks: remarks.trim()
        });
        if (res.data?.code === 200 || res.status === 200) {
          toast.success('Stocktaking event created successfully.');
          onSuccess();
          onClose();
        } else {
          toast.error(res.data?.message || 'Failed to create event.');
        }
      }
    } catch (err: any) {
      console.error('Error submitting event:', err);
      const msg = err.response?.data?.message || 'Failed to save event.';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-slate-50 dark:bg-slate-950 px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--primary-light-bg)] flex items-center justify-center text-[var(--primary)]">
              {editingEvent ? <Edit2 size={16} /> : <Calendar size={16} />}
            </div>
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {editingEvent ? 'Edit Stocktaking Event' : 'Create New Stocktake Event'}
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {editingEvent ? 'Modify event parameters (Draft status only)' : 'Initiate an inventory cycle count or audit campaign'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Event Name *
            </label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="e.g., Annual Warehouse Stocktake 2026, Q3 Spot-Check"
              className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-semibold"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Event Type / Frequency *
            </label>
            <select
              value={eventType}
              onChange={(e) => setEventType(Number(e.target.value))}
              className="w-full h-10 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200 font-semibold"
            >
              {Object.entries(EVENT_TYPES).map(([code, item]) => (
                <option key={`type-${code}`} value={code}>
                  {item.label} — {item.desc}
                </option>
              ))}
            </select>
            <span className="text-[10px] text-slate-400 block mt-1">
              Select <strong>Ad-hoc</strong> or <strong>Spot-check</strong> for sudden stock investigations or found unrecorded physical inventory.
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Remarks & Scope
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Specify warehouse location, aisle coverage, or auditor teams involved..."
              rows={3}
              className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-[var(--primary)] rounded-xl focus:outline-none text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="p-3 bg-blue-50 dark:bg-blue-955/20 border border-blue-200 dark:border-blue-900/30 rounded-xl flex items-start gap-2.5 text-xs text-blue-700 dark:text-blue-300">
            <Info size={16} className="text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
            <span className="text-[11px] leading-relaxed">
              Events are initially created in <strong>Draft (0)</strong>. Once configured, you can advance the event to <strong>In-Progress (1)</strong> to begin creating counting sessions and logging physical tallies.
            </span>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !eventName.trim()}
              className="px-5 py-2.5 text-xs font-bold text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : editingEvent ? (
                <Edit2 size={14} />
              ) : (
                <Plus size={14} />
              )}
              {editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
