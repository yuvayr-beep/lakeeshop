import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import OrderSalesAdjustmentsClient from './OrderSalesAdjustmentsClient';
import { ShoppingCart, RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Order Sales Price Adjustments | LakeeShop ERP',
  description: 'Adjust transaction-level selling prices, courier billings, commission margins, and tax recalculations on order lines.',
};

export default function OrderSalesAdjustmentsPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Order Sales Price Adjustments"
      pageSubtitle="Transaction-level sales price adjustments, courier line items, commission realization, and dynamic tax recalculation"
      pageIcon={<ShoppingCart className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <Suspense
        fallback={
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span className="text-xs font-semibold text-slate-500">
              Loading order sales adjustments desk...
            </span>
          </div>
        }
      >
        <OrderSalesAdjustmentsClient />
      </Suspense>
    </AdminLayout>
  );
}
