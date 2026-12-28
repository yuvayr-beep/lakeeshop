import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import StocktakingClient from './components/StocktakingClient';
import { ClipboardCheck } from 'lucide-react';

export default function StocktakingPage() {
  return (
    <AdminLayout
      pageTitle="Stock Taking"
      pageSubtitle="Physical inventory audit campaigns, barcode cycle counting, variance analysis, and post-audit open stock upload reconciliation."
      pageIcon={<ClipboardCheck size={22} className="text-blue-600 dark:text-blue-400" />}
      fullWidth={true}
    >
      <StocktakingClient />
    </AdminLayout>
  );
}
