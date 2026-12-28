import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import CohortDispatchClient from './components/CohortDispatchClient';
import { Zap } from 'lucide-react';

export default function CohortDispatchSpeedPage() {
  return (
    <AdminLayout
      pageTitle="Cohort Dispatch Speed"
      pageSubtitle="Analyze cumulative child order dispatch progression and fulfillment velocity from Day 1 to Day 7."
      pageIcon={<Zap className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
      screenFit={true}
    >
      <CohortDispatchClient />
    </AdminLayout>
  );
}
