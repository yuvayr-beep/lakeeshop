import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import SlowMovingInventoryReportClient from './components/SlowMovingInventoryReportClient';
import { TrendingDown } from 'lucide-react';

export default function SlowMovingInventoryReportPage() {
  return (
    <AdminLayout
      pageTitle="Slow Moving Inventory Report"
      pageSubtitle="Track low turnover products, unsold stock accumulation, and sales conversion rates."
      pageIcon={<TrendingDown className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
      screenFit={true}
    >
      <SlowMovingInventoryReportClient />
    </AdminLayout>
  );
}
