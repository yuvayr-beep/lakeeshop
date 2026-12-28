import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import CourierManifestClient from './components/CourierManifestClient';
import { FileSpreadsheet } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Courier Manifest | LakeeShop Admin',
  description: 'Review pending outscanned shipment manifests, export Excel handover sheets, and dispatch pickup manifests via email.',
};

export default function CourierManifestPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Courier Manifest"
      pageSubtitle="Review pending outscanned shipment manifests, export Excel handover sheets, and dispatch pickup manifests via email"
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <CourierManifestClient />
    </AdminLayout>
  );
}
