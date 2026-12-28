import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { MarketplaceDirectClient } from '../../components/MarketplaceDirectClient';
import { Store } from 'lucide-react';

export default function MarketplaceActivePage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Active Marketplace Shipments"
      pageSubtitle="Marketplace 3PL Model (Type 2): Amazon MCF and Flipkart Direct in-transit tracking"
      pageIcon={<Store className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <MarketplaceDirectClient initialTab="active" />
    </AdminLayout>
  );
}
