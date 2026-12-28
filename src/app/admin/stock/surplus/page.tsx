import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import SurplusStockClient from './components/SurplusStockClient';
import { PackagePlus } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Surplus Stock | LakeeShop ERP',
  description:
    'Add surplus stock entries manually by warehouse location and product SKU or via bulk Excel upload.',
};

export default function SurplusStockPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Surplus Stock"
      pageSubtitle="Add surplus inventory units manually by location & SKU or process bulk surplus uploads via Excel."
      pageIcon={<PackagePlus size={22} className="text-emerald-600 dark:text-emerald-400" />}
    >
      <SurplusStockClient />
    </AdminLayout>
  );
}
