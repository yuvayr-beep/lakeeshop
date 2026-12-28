import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DeliverySpeedClient from './components/DeliverySpeedClient';
import { Truck } from 'lucide-react';

export default function DeliverySpeedPerformancePage() {
  return (
    <AdminLayout
      pageTitle="Delivery Speed Performance"
      pageSubtitle="Track Day 1 through Day 10 cumulative order delivery metrics grouped by client or courier partner."
      pageIcon={<Truck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
      screenFit={true}
    >
      <DeliverySpeedClient />
    </AdminLayout>
  );
}
