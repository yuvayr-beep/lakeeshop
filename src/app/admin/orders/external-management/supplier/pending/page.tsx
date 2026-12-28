import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { SupplierFulfillmentClient } from '../../components/SupplierFulfillmentClient';
import { Truck } from 'lucide-react';

export default function SupplierPendingDispatchPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Pending Supplier Dispatch"
      pageSubtitle="Vendor Drop-Ship PO Model (Type 1): Orders awaiting batch PO compilation and email dispatch"
      pageIcon={<Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <SupplierFulfillmentClient initialTab="pending" />
    </AdminLayout>
  );
}
