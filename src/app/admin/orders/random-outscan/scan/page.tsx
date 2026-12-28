import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import RandomOutscanClient from './components/RandomOutscanClient';
import { ScanBarcode } from 'lucide-react';

export const metadata = {
  title: 'Random Outscan | Admin Portal',
  description: 'Scan Pack Ref No for random shipment outscan',
};

export default function RandomOutscanPage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Random Outscan"
      pageSubtitle="Scan Pack Ref No to record random outscan verification and shipment details."
      pageIcon={<ScanBarcode className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <RandomOutscanClient />
    </AdminLayout>
  );
}
