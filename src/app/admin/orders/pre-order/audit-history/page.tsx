import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import PreorderAuditHistoryClient from './components/PreorderAuditHistoryClient';
import { History } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Pre-Order Audit & History | LAKEEE ERP',
  description: 'Historical audit trail and reconciliation for all pre-order executions',
};

export default function PreorderAuditHistoryPage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Pre-Order Audit & History"
      pageSubtitle="Complete historical trail and reconciliation of all pre-order executions"
      pageIcon={<History className="h-5 w-5 text-purple-500" />}
    >
      <PreorderAuditHistoryClient />
    </AdminLayout>
  );
}
