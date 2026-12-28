import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ReturnedReportClient } from './components/ReturnedReportClient';
import { RotateCcw, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Returned Report | LakeeShop ERP',
  description:
    'Audit report of returned order executions (Status 13) by return date with client, courier, ship mode filters and Excel export.',
};

export default function ReturnedReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Returned Report"
      pageSubtitle="Returned order executions (RTO / Return Received) by return date range with client filters and Excel export"
      pageIcon={<RotateCcw className="h-5 w-5 text-rose-600 dark:text-rose-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-rose-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Returned Report...
            </span>
          </div>
        }
      >
        <ReturnedReportClient />
      </Suspense>
    </AdminLayout>
  );
}
