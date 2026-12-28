import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import BatchesHistoryClient from './components/BatchesHistoryClient';
import { History } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Batches History | Admin Orders',
  description: 'Historical audit and tracking of invoice print batches and picking list batches. View batch records, download packing slips, and re-download spreadsheets.',
};

export default function BatchesHistoryPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Batches History"
      pageSubtitle="Audit and manage historical print batches and picking invoice list batches. View orders, download batch packing slips, and re-download original Excel spreadsheets."
      pageIcon={<History className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <BatchesHistoryClient />
    </AdminLayout>
  );
}
