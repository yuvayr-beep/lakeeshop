import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { DownloadListClient } from './components/DownloadListClient';
import { FileSpreadsheet } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Download Invoice List | Admin Portal',
  description: 'Download pending invoice list picking spreadsheet and generate batch for warehouse execution.',
};

export default function DownloadListPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Download Invoice List"
      pageSubtitle="Preview orders with assigned Stock, Courier, and AWB, and download the official picking sheet."
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <DownloadListClient />
    </AdminLayout>
  );
}
