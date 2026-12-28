import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import NDayDispatchClient from './components/NDayDispatchClient';
import { Clock } from 'lucide-react';

export default function NDayDispatchPerformancePage() {
  return (
    <AdminLayout
      pageTitle="N-Day Dispatch Performance"
      pageSubtitle="Track order clearing turnaround SLA rates within N-days threshold across 7 or 30 days."
      pageIcon={<Clock className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
      screenFit={true}
    >
      <NDayDispatchClient />
    </AdminLayout>
  );
}
