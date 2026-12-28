import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { HoldUnholdClient } from './components/HoldUnholdClient';
import { ShieldAlert, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Execution Hold & Unhold Console | Lakee ERP',
  description: 'Validate and batch hold/unhold order executions before warehouse physical dispatch.',
};

export default function HoldUnholdPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Execution Hold & Unhold Console"
      pageSubtitle="Inspect business rules, evaluate outscan eligibility, and safely pause or release order fulfillment"
      pageIcon={<ShieldAlert className="h-5 w-5 text-orange-600 dark:text-orange-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-orange-600" />
            <span className="text-xs font-semibold text-slate-500">Loading Hold & Unhold Console...</span>
          </div>
        }
      >
        <HoldUnholdClient />
      </Suspense>
    </AdminLayout>
  );
}
