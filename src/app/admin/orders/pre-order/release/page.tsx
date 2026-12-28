import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import PreorderReleaseClient from './components/PreorderReleaseClient';
import { RotateCcw } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Pre-Order Release | LAKEEE ERP',
  description:
    'Release active advance pre-orders and warehouse shortage allocations back to ACCEPTED (2)',
};

export default function PreorderReleasePage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Pre-Order Release"
      pageSubtitle="Release active pre-order allocations and revert executions to ACCEPTED (2)"
      pageIcon={<RotateCcw className="h-5 w-5 text-blue-600" />}
    >
      <PreorderReleaseClient />
    </AdminLayout>
  );
}
