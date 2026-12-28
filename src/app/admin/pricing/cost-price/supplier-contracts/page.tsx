import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import SupplierContractsClient from './SupplierContractsClient';
import { Briefcase, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Supplier Contract Pricing | LakeeShop ERP',
  description: 'Manage supplier contract procurement rates, MOQ, lead times, preferred vendor rankings, and price audit history.',
};

export default function SupplierContractsPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Supplier Contract Pricing"
      pageSubtitle="Supplier contract purchase rates, MOQ, delivery lead times, and historical price revision audit logs"
      pageIcon={<Briefcase className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading supplier contracts matrix...
            </span>
          </div>
        }
      >
        <SupplierContractsClient />
      </Suspense>
    </AdminLayout>
  );
}
