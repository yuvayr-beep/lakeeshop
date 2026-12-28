import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { PreorderReportClient } from './components/PreorderReportClient';
import { CalendarClock, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Preorder Report | LakeeShop ERP',
  description: 'Audit report of all preorder order executions with preorder date, type, reason, and fulfillment metrics.',
};

export default function PreorderReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Preorder Report"
      pageSubtitle="Audit report of all preorder executions, release schedules, shortage reasons, client insights, and Excel export"
      pageIcon={<CalendarClock className="h-5 w-5 text-amber-500 dark:text-amber-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-amber-500" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Preorder Report...
            </span>
          </div>
        }
      >
        <PreorderReportClient />
      </Suspense>
    </AdminLayout>
  );
}
