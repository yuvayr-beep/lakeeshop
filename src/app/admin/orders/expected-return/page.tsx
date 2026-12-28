import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ExpectedReturnClient from './components/ExpectedReturnClient';
import { RotateCcw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Expected Return | LakeeShop Admin',
  description: 'Search order and transition execution status to Expected Return (#12).',
};

export default function ExpectedReturnPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Expected Return"
      pageSubtitle="Search orders and transition executions to Expected Return status (Status #12)"
      pageIcon={<RotateCcw className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <ExpectedReturnClient />
    </AdminLayout>
  );
}
