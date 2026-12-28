import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ZillionOrdersReportClient } from './components/ZillionOrdersReportClient';
import { ShoppingBag, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Zillion Orders Report | LakeeShop ERP',
  description: 'View Zillion marketplace orders, status tracking, timeline audit trail, and Excel export.',
};

export default function ZillionOrdersReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Zillion Orders"
      pageSubtitle="Zillion marketplace orders, real-time status tracking, timeline audit, and Excel export"
      pageIcon={<ShoppingBag className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Zillion orders report...
            </span>
          </div>
        }
      >
        <ZillionOrdersReportClient />
      </Suspense>
    </AdminLayout>
  );
}
