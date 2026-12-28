import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { MarketplaceDirectClient } from '../../components/MarketplaceDirectClient';
import { Store } from 'lucide-react';

export default function MarketplaceDeliveredPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Marketplace Delivered Archive"
      pageSubtitle="Marketplace 3PL Model (Type 2): Historical records of completed Amazon MCF and Flipkart shipments"
      pageIcon={<Store className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
    >
      <MarketplaceDirectClient initialTab="delivered" />
    </AdminLayout>
  );
}
