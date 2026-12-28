import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import FirstDayDispatchClient from './components/FirstDayDispatchClient';
import { Send } from 'lucide-react';

export default function FirstDayDispatchReportPage() {
  return (
    <AdminLayout
      pageTitle="First Day Dispatch Report"
      pageSubtitle="Track same-day order dispatch percentages and client turnaround SLA performance across 7 or 30 days."
      pageIcon={<Send className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
      screenFit={true}
    >
      <FirstDayDispatchClient />
    </AdminLayout>
  );
}
