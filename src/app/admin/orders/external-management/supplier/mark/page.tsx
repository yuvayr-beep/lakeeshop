import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { MarkExternalClient } from '../../components/MarkExternalClient';
import { Truck } from 'lucide-react';

export default function SupplierMarkPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Mark Orders for External Supply"
      pageSubtitle="Vendor drop-ship intake: Convert accepted executions into vendor purchase orders"
      pageIcon={<Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <MarkExternalClient flow="supplier" />
    </AdminLayout>
  );
}
