import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { MarkExternalClient } from '../../components/MarkExternalClient';
import { Store } from 'lucide-react';

export default function MarketplaceMarkPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Mark Orders as Marketplace Direct"
      pageSubtitle="Marketplace 3PL intake: Convert accepted executions into Amazon MCF or Flipkart Direct shipments"
      pageIcon={<Store className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <MarkExternalClient flow="marketplace" />
    </AdminLayout>
  );
}
