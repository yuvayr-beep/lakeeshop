import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { MarkExternalClient } from '../components/MarkExternalClient';
import { FileCheck2 } from 'lucide-react';

export default function MarkExternalOrdersPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Mark Orders as External Fulfillment"
      pageSubtitle="Intake & conversion desk: Convert accepted executions into External Supplier Drop-Ship or Marketplace Direct"
      pageIcon={<FileCheck2 className="h-5 w-5 text-purple-600 dark:text-purple-400" />}
    >
      <MarkExternalClient />
    </AdminLayout>
  );
}
