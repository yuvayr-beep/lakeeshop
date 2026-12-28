import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import InvoicePrintConfigClient from './components/InvoicePrintConfigClient';
import { Sliders } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Invoice Print Config | Admin Orders',
  description:
    'Manage global default and client-level bulk order splitting and quantity thresholds for operations group printing.',
};

export default function InvoicePrintConfigPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Invoice Print Configuration"
      pageSubtitle="Configure global default and client-level bulk order splitting and quantity thresholds for operations group printing."
      pageIcon={<Sliders className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <InvoicePrintConfigClient />
    </AdminLayout>
  );
}
