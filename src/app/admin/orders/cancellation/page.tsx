import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { CancellationClient } from './components/CancellationClient';
import { XCircle, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Order Cancellation & Revocation Console | Lakee ERP',
  description: 'Validate and cancel active order executions with automatic stock & courier release, or restore mistakenly cancelled orders.',
};

export default function CancellationPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Order Cancellation & Revocation Console"
      pageSubtitle="Safely cancel active orders with automatic stock recovery & waybill deactivation, or restore mistakenly cancelled lines"
      pageIcon={<XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-rose-600" />
            <span className="text-xs font-semibold text-slate-500">Loading Cancellation Console...</span>
          </div>
        }
      >
        <CancellationClient />
      </Suspense>
    </AdminLayout>
  );
}
