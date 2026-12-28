import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { CancelledOrdersReportClient } from './components/CancelledOrdersReportClient';
import { XCircle, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Cancelled Orders Report | LakeeShop ERP',
  description: 'Audit report of all cancelled orders and executions with customer, product, and value metrics.',
};

export default function CancelledOrdersPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Cancelled Orders Report"
      pageSubtitle="Audit report of all cancelled orders and executions with date range filters, client insights, and Excel export"
      pageIcon={<XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-rose-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Cancelled Orders Report...
            </span>
          </div>
        }
      >
        <CancelledOrdersReportClient />
      </Suspense>
    </AdminLayout>
  );
}
