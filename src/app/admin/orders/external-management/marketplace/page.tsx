import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { MarketplaceDirectClient } from '../components/MarketplaceDirectClient';
import { Store } from 'lucide-react';

export default function MarketplaceDirectPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Marketplace Direct Fulfillment Desk"
      pageSubtitle="Marketplace 3PL Model (Type 2): Amazon Multi-Channel Fulfillment (MCF) and Flipkart Direct"
      pageIcon={<Store className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <MarketplaceDirectClient initialTab="active" />
    </AdminLayout>
  );
}
