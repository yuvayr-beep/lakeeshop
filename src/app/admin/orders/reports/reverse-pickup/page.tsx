import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ReversePickupReportClient } from './components/ReversePickupReportClient';
import { RotateCcw, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Reverse Pickup Report | LakeeShop ERP',
  description:
    'Preview and export reverse pickup tickets, complaints, customer addresses, package dimensions, and execution references.',
};

export default function ReversePickupReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Reverse Pickup Report"
      pageSubtitle="Preview and export reverse pickup tickets, complaints, package dimensions, and RVP AWB status"
      pageIcon={<RotateCcw className="h-5 w-5 text-orange-600 dark:text-orange-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-orange-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Reverse Pickup Report...
            </span>
          </div>
        }
      >
        <ReversePickupReportClient />
      </Suspense>
    </AdminLayout>
  );
}
