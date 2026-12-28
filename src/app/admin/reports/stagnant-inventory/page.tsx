import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import StagnantInventoryReportClient from './components/StagnantInventoryReportClient';
import { BarChart3 } from 'lucide-react';

export default function StagnantInventoryReportPage() {
  return (
    <AdminLayout
      pageTitle="Stagnant Inventory Report"
      pageSubtitle="Track and analyze dead stock, aging inventory duration, and dormant capital."
      pageIcon={<BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
      screenFit={true}
    >
      <StagnantInventoryReportClient />
    </AdminLayout>
  );
}
