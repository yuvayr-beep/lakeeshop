import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import CarrierBillIngestionClient from './CarrierBillIngestionClient';
import { Truck, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Carrier Bill Ingestion | LakeeShop ERP',
  description: 'Upload carrier logistics billing actuals, reconcile AWB freight charges, and audit shipping invoices.',
};

export default function CarrierBillIngestionPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Carrier Bill Ingestion"
      pageSubtitle="Ingest carrier billing spreadsheets, record true AWB freight expenses, and reconcile carrier invoice actuals"
      pageIcon={<Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading carrier bill ingestion desk...
            </span>
          </div>
        }
      >
        <CarrierBillIngestionClient />
      </Suspense>
    </AdminLayout>
  );
}
