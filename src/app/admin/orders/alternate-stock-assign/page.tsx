import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import AlternateStockAssignClient from './components/AlternateStockAssignClient';
import { Shuffle } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Alternate Stock Assign | Lakee Shop Admin',
  description: 'Allocate approved alternate product SKUs to fulfill order executions with insufficient primary stock.',
};

export default function AlternateStockAssignPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Alternate Stock Assign"
      pageSubtitle="Allocate approved alternate product SKUs to fulfill order executions with insufficient stock"
      pageIcon={<Shuffle className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <AlternateStockAssignClient />
    </AdminLayout>
  );
}
