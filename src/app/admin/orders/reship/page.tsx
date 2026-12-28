import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ReshipWorkbenchClient } from './components/ReshipWorkbenchClient';
import { RotateCcw, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Reshipment Workbench | Lakee ERP',
  description: 'Search, inspect eligibility, and book replacement orders with courier & stock allocation.',
};

export default function ReshipWorkbenchPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Reshipment Workbench"
      pageSubtitle="Search orders across 7 parameters, inspect stock, and book replacement reshipments"
      pageIcon={<RotateCcw className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">Loading Reshipment Workbench...</span>
          </div>
        }
      >
        <ReshipWorkbenchClient />
      </Suspense>
    </AdminLayout>
  );
}
