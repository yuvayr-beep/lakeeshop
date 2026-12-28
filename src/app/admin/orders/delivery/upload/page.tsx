import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DeliveryUploadClient from './components/DeliveryUploadClient';
import { UploadCloud } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Delivery Upload | LakeeShop Admin',
  description: 'Upload Excel or CSV file containing AWB numbers to mark orders as DELIVERED.',
};

export default function DeliveryUploadPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Delivery Upload"
      pageSubtitle="Upload batch Excel or CSV file containing Airwaybill (AWB) numbers to mark orders as DELIVERED"
      pageIcon={<UploadCloud className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <DeliveryUploadClient />
    </AdminLayout>
  );
}
