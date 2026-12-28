import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { UploadShippingClient } from '../../components/UploadShippingClient';
import { UploadCloud } from 'lucide-react';

export default function MarketplaceUploadManifestPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Bulk Upload Marketplace Manifests"
      pageSubtitle="Upload Amazon MCF or Flipkart carrier tracking and AWB numbers"
      pageIcon={<UploadCloud className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
    >
      <UploadShippingClient flow="marketplace" />
    </AdminLayout>
  );
}
