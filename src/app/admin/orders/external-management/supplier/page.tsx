import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { SupplierFulfillmentClient } from '../components/SupplierFulfillmentClient';
import { Truck } from 'lucide-react';

export default function SupplierFulfillmentPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="External Supplier Fulfillment Desk"
      pageSubtitle="Vendor Drop-Ship PO Model (Type 1): Automated PO generation, email dispatch, and tracking"
      pageIcon={<Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <SupplierFulfillmentClient initialTab="pending" />
    </AdminLayout>
  );
}
