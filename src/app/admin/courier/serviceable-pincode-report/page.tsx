import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ServiceablePincodeReportClient from './components/ServiceablePincodeReportClient';
import { FileSpreadsheet } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Serviceable Pincode Report | Admin',
  description: 'Download and inspect serviceable pincode reports by courier partner, shipping mode, and pincode.',
};

export default function ServiceablePincodeReportPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Serviceable Pincode Report"
      pageSubtitle="Courier > Serviceable Pincode Report"
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <ServiceablePincodeReportClient />
    </AdminLayout>
  );
}
