import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import EasyrewardzReportClient from './components/EasyrewardzReportClient';
import { FileSpreadsheet } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Easyrewardz Upload Report | LakeeShop Admin',
  description: 'View converted Easyrewardz shipping label image streams, search AWBs, and download Excel reports.',
};

export default function EasyrewardzUploadReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Easyrewardz Upload Report"
      pageSubtitle="Stream converted Easyrewardz label image files, filter by date range, search label AWBs, and export to Excel"
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <EasyrewardzReportClient />
    </AdminLayout>
  );
}
