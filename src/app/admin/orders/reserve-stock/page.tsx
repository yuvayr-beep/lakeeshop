import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ReserveStockClient from './components/ReserveStockClient';
import { ShieldCheck } from 'lucide-react';

export const metadata = {
  title: 'Reserve Stock | Lakee Shop Admin',
  description:
    'Reserve inventory units for client advance requests/POs, release stock back or to orders, and cancel active reservations.',
};

export default function ReserveStockPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Reserve Stock"
      pageSubtitle="Block available inventory for client advance POs, track reservations, release units, or cancel holds"
      pageIcon={<ShieldCheck className="h-5 w-5 text-emerald-500" />}
    >
      <ReserveStockClient />
    </AdminLayout>
  );
}
