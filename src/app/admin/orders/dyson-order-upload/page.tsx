import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DysonOrderUploadClient from './components/DysonOrderUploadClient';
import { FileSpreadsheet } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Dyson Order Upload | LakeeShop Admin',
  description:
    'Upload Dyson supplier discount-claim Excel files, map claim invoices to ERP orders/AWBs, and print 1x1 supplier claim Tax Invoice PDFs.',
};

export default function DysonOrderUploadPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Dyson Order Upload"
      pageSubtitle="Upload Dyson claim Excel sheets, map claim rows to ERP orders/AWBs, and print 1x1 Tax Invoice PDFs"
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <DysonOrderUploadClient />
    </AdminLayout>
  );
}
