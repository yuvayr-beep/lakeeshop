import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import NewInvoiceGroupClient from './components/NewInvoiceGroupClient';
import { Layers } from 'lucide-react';

export const metadata: Metadata = {
  title: 'New Invoice Group | Admin Orders',
  description:
    'Manage Invoice Groups, separate-print program rules, courier and ship mode mappings, and bulk Excel uploads.',
};

export default function NewInvoiceGroupPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="New Invoice Group"
      pageSubtitle="Select or create an invoice print group, map client-program-courier-mode rules, and manage mappings in one view."
      pageIcon={<Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <NewInvoiceGroupClient />
    </AdminLayout>
  );
}
