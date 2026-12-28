import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ReversePickupClient from './components/ReversePickupClient';
import { Undo2 } from 'lucide-react';

export const metadata = {
  title: 'Reverse Pickup | Lakee Shop Admin',
  description:
    'Validate order eligibility, attach customer media proof, and create reverse pickup requests',
};

export default function ReversePickupPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Reverse Pickup"
      pageSubtitle="Lookup delivered orders, verify eligibility, attach media proof, and create reverse pickup executions"
      pageIcon={<Undo2 className="h-5 w-5 text-violet-600 dark:text-violet-400" />}
    >
      <ReversePickupClient />
    </AdminLayout>
  );
}
