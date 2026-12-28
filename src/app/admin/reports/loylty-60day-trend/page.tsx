import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import LoyltyTrendClient from './components/LoyltyTrendClient';
import { TrendingUp } from 'lucide-react';

export default function Loylty60DayProgramTrendPage() {
  return (
    <AdminLayout
      pageTitle="Loylty 60-Day Program Trend"
      pageSubtitle="Track 60-day bi-weekly trend analytics for loyalty program orders grouped in 10-day intervals by bank prefix."
      pageIcon={<TrendingUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
      screenFit={true}
    >
      <LoyltyTrendClient />
    </AdminLayout>
  );
}
