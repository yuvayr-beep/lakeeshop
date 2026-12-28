import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ProductCostCatalogClient from './ProductCostCatalogClient';
import { DollarSign, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Product Cost Catalog | LakeeShop ERP',
  description: 'Manage master product landed cost prices, MRP, default courier rates, and bulk Excel revisions.',
};

export default function ProductCostCatalogPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Product Cost Catalog"
      pageSubtitle="Product landed procurement cost, MRP margins, courier baselines, and dynamic template revisions"
      pageIcon={<DollarSign className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading product cost catalog...
            </span>
          </div>
        }
      >
        <ProductCostCatalogClient />
      </Suspense>
    </AdminLayout>
  );
}
