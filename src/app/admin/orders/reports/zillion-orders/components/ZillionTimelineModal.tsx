'use client';

import React, { useEffect, useState } from 'react';
import { History, Loader2, CheckCircle2, Clock, AlertCircle, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import {
  zillionOrdersService,
  ZillionTimelineItem,
} from '@/services/zillionOrders.service';

interface ZillionTimelineModalProps {
  open: boolean;
  onClose: () => void;
  zillionOrderId: number | string | null;
  orderId?: number | string | null;
}

export default function ZillionTimelineModal({
  open,
  onClose,
  zillionOrderId,
  orderId,
}: ZillionTimelineModalProps) {
  const [loading, setLoading] = useState<boolean>(false);
  const [timelineList, setTimelineList] = useState<ZillionTimelineItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !zillionOrderId) {
      setTimelineList([]);
      setError(null);
      return;
    }

    const fetchTimeline = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await zillionOrdersService.getZillionOrderTimeline(zillionOrderId);
        setTimelineList(data || []);
      } catch (err: any) {
        console.error('Failed to load Zillion order timeline:', err);
        setError(
          err.response?.data?.message || err.message || 'Failed to load timeline records'
        );
        setTimelineList([]);
      } finally {
        setLoading(false);
      }
    };

    fetchTimeline();
  }, [open, zillionOrderId]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Zillion Order Timeline"
      subtitle={`Order #${orderId || zillionOrderId} Timeline & Audit Trail`}
      size="xl"
      footer={
        <div className="flex items-center justify-end w-full">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3">
            <Loader2 size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Fetching timeline audit trail...
            </span>
          </div>
        ) : error ? (
          <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-2xl flex items-center gap-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        ) : timelineList.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            <Clock size={28} className="mx-auto mb-2 opacity-40" />
            <span>No timeline entries found for this Zillion order.</span>
          </div>
        ) : (
          <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Lakee Order ID</th>
                    <th className="py-2.5 px-3">Batch ID</th>
                    <th className="py-2.5 px-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {timelineList.map((item, idx) => (
                    <tr
                      key={item.zillionTimelineId || idx}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                        {item.action || 'Event'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                          {item.status || 'LOGGED'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                        {item.lakeeOrderId ? `#${item.lakeeOrderId}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                        {item.batchId ? `#${item.batchId}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.remarks || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
