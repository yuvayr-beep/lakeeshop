import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ApiStatusUpdateClient from './components/ApiStatusUpdateClient';
import { RefreshCw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Api Status Update | Orders',
  description:
    'Upload Excel sheets to update order statuses via LAPIX templates, verify execution results, and inspect batch-wise API logs.',
};

export default function ApiStatusUpdatePage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Api Status Update"
      pageSubtitle="Execute bulk order status updates via LAPIX API templates, verify per-order results, and audit batch logs"
      pageIcon={<RefreshCw size={22} className="text-blue-600 dark:text-blue-400" />}
    >
      <ApiStatusUpdateClient />
    </AdminLayout>
  );
}
