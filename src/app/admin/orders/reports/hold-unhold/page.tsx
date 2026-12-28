import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { HoldUnholdReportClient } from './components/HoldUnholdReportClient';
import { ShieldAlert, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Hold UnHold Report | LakeeShop ERP',
  description: 'Audit report of all orders currently placed on operational hold with hold reasons and Excel export.',
};

export default function HoldUnholdReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Hold UnHold Report"
      pageSubtitle="Audit report of all orders currently placed on operational hold with hold reasons and Excel export"
      pageIcon={<ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-amber-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Hold UnHold Report...
            </span>
          </div>
        }
      >
        <HoldUnholdReportClient />
      </Suspense>
    </AdminLayout>
  );
}
