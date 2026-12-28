import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { SupplierFulfillmentClient } from '../../components/SupplierFulfillmentClient';
import { Truck } from 'lucide-react';

export default function SupplierAwaitingAwbPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Awaiting Supplier AWB"
      pageSubtitle="Vendor Drop-Ship PO Model (Type 1): Orders emailed to suppliers awaiting vendor shipment and AWB tracking"
      pageIcon={<Truck className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <SupplierFulfillmentClient initialTab="awaiting-awb" />
    </AdminLayout>
  );
}
