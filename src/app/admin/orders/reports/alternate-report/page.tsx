import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { AlternateReportClient } from './components/AlternateReportClient';
import { ArrowLeftRight, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Alternate Report | LakeeShop ERP',
  description: 'Audit report of all alternate assigned orders and executions with product mapping and value metrics.',
};

export default function AlternateReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Alternate Report"
      pageSubtitle="Audit report comparing requested original products vs assigned alternate products with date range filters, client insights, and Excel export"
      pageIcon={<ArrowLeftRight className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Alternate Report...
            </span>
          </div>
        }
      >
        <AlternateReportClient />
      </Suspense>
    </AdminLayout>
  );
}
