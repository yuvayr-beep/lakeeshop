import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { SupplierFulfillmentClient } from '../../components/SupplierFulfillmentClient';
import { Truck } from 'lucide-react';

export default function SupplierSentBatchesPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Sent External Supplier Batches"
      pageSubtitle="Vendor Drop-Ship PO Model (Type 1): Batch dispatch log, email status, and PO Excel re-downloads"
      pageIcon={<Truck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <SupplierFulfillmentClient initialTab="batches" />
    </AdminLayout>
  );
}
