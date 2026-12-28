import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { CourierApiLogClient } from './components/CourierApiLogClient';
import { FileCode2 } from 'lucide-react';

export const metadata = {
  title: 'Courier API and Log Report | Admin Portal',
  description: 'Complete audit trail and real-time execution logs of all AWB assignment attempts across all modes.',
};

export default function CourierApiLogPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Courier API and Log Report"
      pageSubtitle="Unified audit trail of every single AWB assignment attempt across all carrier modes"
      pageIcon={<FileCode2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <CourierApiLogClient />
    </AdminLayout>
  );
}
