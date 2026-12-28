import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DerivedPricingDeskClient from './DerivedPricingDeskClient';
import { Calculator, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Derived Courier Pricing Desk | LakeeShop ERP',
  description: 'Statistical IQR outlier removal engine for derived average shipping prices and master courier rate reconciliation.',
};

export default function DerivedPricingDeskPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Derived Courier Pricing Desk (IQR)"
      pageSubtitle="Interquartile Range (IQR) statistical outlier removal engine, shipment freight distribution cleaning, and bulk rate reconciliation"
      pageIcon={<Calculator className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Calculating statistical derived courier pricing...
            </span>
          </div>
        }
      >
        <DerivedPricingDeskClient />
      </Suspense>
    </AdminLayout>
  );
}
