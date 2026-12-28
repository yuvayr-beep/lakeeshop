import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import AwbConcurrencyClient from './components/AwbConcurrencyClient';
import { Gauge } from 'lucide-react';

export const metadata: Metadata = {
  title: 'AWB Concurrency | Master Configuration',
  description: 'View and configure per-courier AWB assignment job concurrency limits.',
};

export default function AwbConcurrencyPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="AWB Concurrency"
      pageSubtitle="View courier services and inspect or update AWB assignment job concurrency limits."
      pageIcon={<Gauge className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <AwbConcurrencyClient />
    </AdminLayout>
  );
}
