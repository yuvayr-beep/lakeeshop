import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DispatchConfigClient from './components/DispatchConfigClient';
import { Sliders } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Dispatch Config | Admin Orders',
  description: 'Manage warehouse dispatch rules, client exclusions, and ship mode criteria for fast-track pack station dispatch.',
};

export default function DispatchConfigPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Dispatch Config"
      pageSubtitle="Configure warehouse dispatch eligibility rules, exclusion keywords (e.g. power bank), and ship mode settings for pack stations."
      pageIcon={<Sliders className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <DispatchConfigClient />
    </AdminLayout>
  );
}
