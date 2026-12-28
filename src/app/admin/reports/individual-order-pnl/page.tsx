import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import IndividualOrderPnlClient from './components/IndividualOrderPnlClient';
import { Receipt } from 'lucide-react';

export default function IndividualOrderPnlPage() {
  return (
    <AdminLayout
      pageTitle="Individual Order P&L"
      pageSubtitle="Granular order line item profitability analysis with 4-tier cost fallback, 3-tier courier fallback, GST leakage, and net profit calculations."
      pageIcon={<Receipt className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
      screenFit={true}
    >
      <IndividualOrderPnlClient />
    </AdminLayout>
  );
}
