import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { HeaderOrderReportClient } from './components/HeaderOrderReportClient';
import { Layers, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Header Order Report | LakeeShop ERP',
  description: 'Detailed list report for operational header counts and backlog metrics',
};

export default function HeaderOrdersReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Header Order Report"
      pageSubtitle="Live execution listing, status tracking, channel filters, and Excel download"
      pageIcon={<Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">Loading order report...</span>
          </div>
        }
      >
        <HeaderOrderReportClient />
      </Suspense>
    </AdminLayout>
  );
}
