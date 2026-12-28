import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ReshipReportClient } from './components/ReshipReportClient';
import { RotateCcw, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Reship Report | LakeeShop ERP',
  description: 'Audit report of reship and reverse pickup order executions across statuses with execution type, status, and client filters.',
};

export default function ReshipReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Reship Report"
      pageSubtitle="Audit report of reship and reverse pickup order executions with execution type, status, and client filters"
      pageIcon={<RotateCcw className="h-5 w-5 text-purple-600 dark:text-purple-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-purple-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading Reship Report...
            </span>
          </div>
        }
      >
        <ReshipReportClient />
      </Suspense>
    </AdminLayout>
  );
}
