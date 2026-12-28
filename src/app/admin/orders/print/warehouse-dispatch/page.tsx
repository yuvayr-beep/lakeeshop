import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import WarehouseDispatchClient from './components/WarehouseDispatchClient';
import { ScanLine } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Warehouse Dispatch | Admin Orders',
  description: 'Fast, single-scan kiosk mode for warehouse dispatch pack stations. Scan AWB or pack ref to generate merged 2-page print stream.',
};

export default function WarehouseDispatchPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Warehouse Dispatch"
      pageSubtitle="Fast, single-scan kiosk mode for warehouse dispatch pack stations. Scan barcode (AWB, Pack Ref, Order Ref, Execution Ref) to instantly generate unified 2-page print stream (Client Packing Slip + 4x6 Thermal Invoice)."
      pageIcon={<ScanLine className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <WarehouseDispatchClient />
    </AdminLayout>
  );
}
