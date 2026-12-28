import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import GstHsnManagementClient from './components/GstHsnManagementClient';
import { ShieldCheck } from 'lucide-react';

export default function GstHsnPortalPage() {
  return (
    <AdminLayout
      pageTitle="HSN/SAC GST Portal"
      pageSubtitle="Browse, search, verify, create, update, and manage official GST HSN/SAC codes and descriptions."
      pageIcon={<ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
      screenFit={true}
    >
      <GstHsnManagementClient />
    </AdminLayout>
  );
}
