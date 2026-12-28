import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { UploadShippingClient } from '../components/UploadShippingClient';
import { UploadCloud } from 'lucide-react';

export default function UploadShippingPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Upload External Shipping & AWB Numbers"
      pageSubtitle="Bulk Courier Tracking Intake: Assign tracking codes to external shipments and update courier-service"
      pageIcon={<UploadCloud className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
    >
      <UploadShippingClient />
    </AdminLayout>
  );
}
