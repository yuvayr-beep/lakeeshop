import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ClientShipModePrintClient from './components/ClientShipModePrintClient';
import { Printer } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Client & Ship Mode | Admin Orders',
  description: 'Batch print first-time invoices and shipping labels by Client and Ship Mode.',
};

export default function ClientShipModePrintPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Client & Ship Mode"
      pageSubtitle="Batch print first-time invoices and shipping labels grouped by Client and Ship Mode across thermal stickers (1x1), 4-up sheet labels (1x4), multi-item packing slips, or 4x6 Zebra thermal labels."
      pageIcon={<Printer className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <ClientShipModePrintClient />
    </AdminLayout>
  );
}
