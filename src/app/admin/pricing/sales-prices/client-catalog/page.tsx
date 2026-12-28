import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ClientCatalogPricingClient from './ClientCatalogPricingClient';
import { BadgePercent, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Client Catalog Sales Pricing | LakeeShop ERP',
  description: 'Manage the 5 commercial sales price components across client catalog bindings, commissions, and bulk rate revisions.',
};

export default function ClientCatalogPricingPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Client Catalog Sales Pricing"
      pageSubtitle="Commercial client selling prices, Lakee realization baselines, courier billings, and commission structure"
      pageIcon={<BadgePercent className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading client catalog sales prices...
            </span>
          </div>
        }
      >
        <ClientCatalogPricingClient />
      </Suspense>
    </AdminLayout>
  );
}
