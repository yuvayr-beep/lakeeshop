import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { SupplierFulfillmentClient } from '../../components/SupplierFulfillmentClient';
import { Truck } from 'lucide-react';

export default function SupplierDeliveredPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Supplier Delivered Archive"
      pageSubtitle="Vendor Drop-Ship PO Model (Type 1): Completed external supplier fulfillment order records"
      pageIcon={<Truck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
    >
      <SupplierFulfillmentClient initialTab="delivered" />
    </AdminLayout>
  );
}
