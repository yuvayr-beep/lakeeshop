import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ListReportClient } from './components/ListReportClient';
import { History } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Invoice List Report & Batch History | Admin Portal',
  description: 'Historical audit log of generated invoice list picking batches with order inspection and re-download capability.',
};

export default function ListReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Invoice List Report"
      pageSubtitle="Historical log of generated invoice list picking batches with order drilldown and re-download capability."
      pageIcon={<History className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <ListReportClient />
    </AdminLayout>
  );
}
