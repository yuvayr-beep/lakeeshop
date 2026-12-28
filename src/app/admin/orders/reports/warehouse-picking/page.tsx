import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { WarehousePickingClient } from './components/WarehousePickingClient';
import { Boxes } from 'lucide-react';

export const metadata = {
  title: 'Warehouse Picking Report | Admin Portal',
  description:
    'Warehouse picking lists and invoice list batch reports for AWB-assigned orders with order drilldown and re-download capabilities.',
};

export default function WarehousePickingPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Warehouse Picking Report"
      pageSubtitle="Warehouse picking and invoice list batch reports for AWB-assigned orders (Execution Status 6)"
      pageIcon={<Boxes className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <WarehousePickingClient />
    </AdminLayout>
  );
}
