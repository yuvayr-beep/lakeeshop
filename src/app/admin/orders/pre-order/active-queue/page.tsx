import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ActivePreorderQueueClient from './components/ActivePreorderQueueClient';
import { Layers } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Active Pre-Order Queue | LAKEEE ERP',
  description: 'Manage live advance pre-orders and warehouse shortage allocations',
};

export default function ActivePreorderQueuePage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Active Pre-Order Queue"
      pageSubtitle="Live queue of advance pre-orders and warehouse shortage allocations"
      pageIcon={<Layers className="h-5 w-5 text-blue-500" />}
    >
      <ActivePreorderQueueClient />
    </AdminLayout>
  );
}
