import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ExpectedReturnBulkClient from './components/ExpectedReturnBulkClient';
import { Layers } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Expected Return Bulk | LakeeShop Admin',
  description: 'Batch search orders and transition execution statuses to Expected Return (#12).',
};

export default function ExpectedReturnBulkPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Expected Return Bulk"
      pageSubtitle="Batch search orders and transition executions to Expected Return status (Status #12)"
      pageIcon={<Layers className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <ExpectedReturnBulkClient />
    </AdminLayout>
  );
}
