import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import SingleOrderPrintClient from './components/SingleOrderPrintClient';
import { Printer } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Single Order Print | Admin Orders',
  description: 'First print for any single order across any client, mode, or product. Supports 4x6 Thermal, 1x1, 1x4 A4, and Multi-item formats.',
};

export default function SingleOrderPrintPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Single Order Print"
      pageSubtitle="First print for any single order across any client, mode, or product. Scan or enter order identifier (AWB, Order Ref, Pack Ref, Execution ID) and select format to generate and print PDF."
      pageIcon={<Printer className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <SingleOrderPrintClient />
    </AdminLayout>
  );
}
