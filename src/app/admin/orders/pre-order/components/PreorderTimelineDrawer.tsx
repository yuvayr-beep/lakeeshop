'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Clock,
  CheckCircle2,
  AlertCircle,
  Truck,
  RotateCcw,
  Package,
  User,
  FileText,
  AlertTriangle,
  Loader2,
  Layers,
} from 'lucide-react';
import {
  OrderExecutionItem,
  OrderExecutionTimelineItem,
  EXECUTION_STATUS_NAMES,
} from '@/types/preorder';
import { preorderService } from '@/services/preorder.service';
import PreorderStatusBadge from './PreorderStatusBadge';

interface PreorderTimelineDrawerProps {
  execution: OrderExecutionItem | null;
  onClose: () => void;
}

export default function PreorderTimelineDrawer({
  execution,
  onClose,
}: PreorderTimelineDrawerProps) {
  const [timeline, setTimeline] = useState<OrderExecutionTimelineItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!execution) return;

    const fetchTimeline = async () => {
      setLoading(true);
      setError('');
      try {
        const execId = Number(execution.id ?? execution.executionId);
        const events = await preorderService.getExecutionTimeline(execId);
        setTimeline(events);
      } catch (err: any) {
        console.warn('Failed to fetch execution timeline from API:', err);
        // Fallback to inline timeline if present on execution object
        if (execution.timeline && execution.timeline.length > 0) {
          setTimeline(execution.timeline);
        } else {
          setError('Unable to load live timeline events for this execution.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchTimeline();
  }, [execution]);

  if (!execution) return null;

  const getActionIcon = (status: number, action?: string) => {
    const act = (action || '').toUpperCase();
    if (act.includes('SHORTAGE') || act.includes('WAREHOUSE_SHORTAGE')) {
      return <AlertTriangle size={15} className="text-amber-500" />;
    }
    if (act.includes('RELEASE') || act.includes('STOCK_RELEASE')) {
      return <RotateCcw size={15} className="text-blue-500" />;
    }
    if (act.includes('PREORDER') || act.includes('CONVERT')) {
      return <Clock size={15} className="text-orange-500" />;
    }
    if (status === 2) return <Package size={15} className="text-blue-500" />;
    if (status === 3) return <Layers size={15} className="text-orange-500" />;
    if (status === 4 || status === 5) return <Truck size={15} className="text-teal-500" />;
    if (status === 6) return <FileText size={15} className="text-purple-500" />;
    if (status === 7) return <CheckCircle2 size={15} className="text-emerald-500" />;
    if (status === 15) return <AlertCircle size={15} className="text-rose-500" />;
    return <Clock size={15} className="text-slate-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-sm flex justify-end transition-opacity">
      {/* Clickable Backdrop */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer Container */}
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col z-10 border-l border-slate-200 dark:border-slate-800">
        {/* Drawer Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between bg-slate-50/50 dark:bg-slate-950/50">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded border border-blue-200/60 dark:border-blue-900/40">
                {execution.executionRefNo}
              </span>
              <span className="text-xs text-slate-400">ID: #{execution.executionId}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Pre-Order Execution Timeline
            </h3>
            <div className="pt-1">
              <PreorderStatusBadge execution={execution} />
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Order Details Summary Card */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950/30 border-b border-slate-200 dark:border-slate-800 text-xs space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                Client / BU
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {execution.clientName || 'Direct Client'}
                {execution.businessUnitName ? ` (${execution.businessUnitName})` : ''}
              </p>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                Client Order Ref
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {execution.clientOrderNo || execution.orderRefNo || '-'}
              </p>
            </div>
            <div className="col-span-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                Product / SKU
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {execution.productName || execution.productCode || '-'}
                {execution.quantity ? ` × ${execution.quantity}` : ''}
              </p>
            </div>
            {execution.awbNumber && (
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">
                  AWB / Courier
                </span>
                <p className="font-mono font-semibold text-teal-600 dark:text-teal-400 truncate">
                  {execution.awbNumber} {execution.courierName ? `(${execution.courierName})` : ''}
                </p>
              </div>
            )}
            {execution.preorderDate && (
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">
                  Pre-Order Date
                </span>
                <p className="font-medium text-slate-700 dark:text-slate-300">
                  {new Date(execution.preorderDate).toLocaleDateString()}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Timeline Events Content */}
        <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
              <Loader2 size={24} className="animate-spin text-blue-500" />
              <p className="text-xs">Fetching event audit log...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs">
              <p className="font-semibold mb-1">Audit Notice</p>
              <p>{error}</p>
            </div>
          ) : timeline.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 text-center">
              <Clock size={32} className="text-slate-300 dark:text-slate-700 mb-2" />
              <p className="text-sm font-medium">No timeline events recorded yet</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                As the execution undergoes stock assignment, shortage logging, release, or logistics
                events, chronological logs will appear here.
              </p>
            </div>
          ) : (
            <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
              {timeline.map((event, idx) => {
                const statusName =
                  event.statusName ||
                  EXECUTION_STATUS_NAMES[event.status] ||
                  `STATUS_${event.status}`;

                return (
                  <div key={event.id || idx} className="relative group">
                    {/* Event Icon Pin */}
                    <div className="absolute -left-6 top-1 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 flex items-center justify-center shadow-xs">
                      {getActionIcon(event.status, event.action)}
                    </div>

                    {/* Event Details Card */}
                    <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1.5 transition-all group-hover:border-blue-300 dark:group-hover:border-blue-700">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {event.action || statusName}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {event.createdAt ? new Date(event.createdAt).toLocaleString() : 'Recent'}
                        </span>
                      </div>

                      {event.remarks && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal bg-white dark:bg-slate-900/60 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                          {event.remarks}
                        </p>
                      )}

                      <div className="flex items-center gap-3 pt-1 text-[10px] text-slate-400">
                        {event.createdBy && (
                          <span className="flex items-center gap-1">
                            <User size={10} /> User #{event.createdBy}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Layers size={10} /> Status: {statusName} ({event.status})
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
