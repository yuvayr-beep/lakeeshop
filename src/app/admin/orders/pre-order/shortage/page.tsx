import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import WarehouseShortageClient from './components/WarehouseShortageClient';
import { AlertTriangle } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Record Warehouse Shortage | LAKEEE ERP',
  description: 'Record missing warehouse items for invoiced orders and delink physical inventory',
};

export default function WarehouseShortagePage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Record Warehouse Shortage"
      pageSubtitle="Quarantine missing physical stock post-invoice and flag as Shortage Pre-Order"
      pageIcon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
    >
      <WarehouseShortageClient />
    </AdminLayout>
  );
}
