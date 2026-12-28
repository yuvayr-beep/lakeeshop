import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import BatchPrintClient from './components/BatchPrintClient';
import { Printer } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Batch Print | Admin Orders',
  description: 'Batch first-print invoices and shipping labels by submitting order identifiers (Pack Ref No, AWB No, Execution Ref No, Order Ref No, Client Order No, Invoice No, or Batch No).',
};

export default function BatchPrintPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Batch Print"
      pageSubtitle="Validate order identifiers (comma or newline separated) and execute batch first-time prints in 1x1, 1x4, Multi, or 4x6 Zebra thermal formats."
      pageIcon={<Printer className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <BatchPrintClient />
    </AdminLayout>
  );
}
