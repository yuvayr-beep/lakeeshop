import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import BatchReshipPrintClient from './components/BatchReshipPrintClient';
import { Printer } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Batch Reship Print | Admin Orders',
  description:
    'Batch first-print pending single reship challans/invoices and view reship preorder queues.',
};

export default function BatchReshipPrintPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Batch Reship Print"
      pageSubtitle="Print pending single reship invoices & shipping labels with automatic SURFACE companion merge, and monitor reship preorders."
      pageIcon={<Printer className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <BatchReshipPrintClient />
    </AdminLayout>
  );
}
