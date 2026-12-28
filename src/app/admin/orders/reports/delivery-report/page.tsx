import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { DeliveryReportClient } from './components/DeliveryReportClient';
import { Truck, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Delivery Report | LakeeShop ERP',
  description: 'Delivered order executions and dispatch telemetry by delivery date with client filters and Excel export.',
};

export default function DeliveryReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Delivery Report"
      pageSubtitle="Audit report of delivered order executions with client filters, date range selection, and Excel export"
      pageIcon={<Truck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-emerald-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Delivery Report...
            </span>
          </div>
        }
      >
        <DeliveryReportClient />
      </Suspense>
    </AdminLayout>
  );
}
