import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import RandomOutscanReportClient from './components/RandomOutscanReportClient';
import { FileSpreadsheet } from 'lucide-react';

export const metadata = {
  title: 'Random Outscan Report | Admin Portal',
  description: 'View, filter, and export random outscan logs',
};

export default function RandomOutscanReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Random Outscan Report"
      pageSubtitle="Review scanned pack references, courier details, scan statuses, and export reports to Excel."
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <RandomOutscanReportClient />
    </AdminLayout>
  );
}
