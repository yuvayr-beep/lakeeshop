import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { OrderDetailsClient } from './components/OrderDetailsClient';
import { FileCheck2 } from 'lucide-react';

export default function OrderDetailsPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Order Details"
      pageSubtitle="Search, inspect, and manually edit order information, customer addresses, line items, and POs"
      pageIcon={<FileCheck2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <OrderDetailsClient />
    </AdminLayout>
  );
}
