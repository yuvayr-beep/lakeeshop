import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import OutscanUploadClient from './components/OutscanUploadClient';
import { UploadCloud } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Outscan Upload | LakeeShop Admin',
  description: 'Upload Excel or CSV file for bulk warehouse outscan.',
};

export default function OutscanUploadPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Outscan Upload"
      pageSubtitle="Upload batch Excel or CSV file containing Pack Reference Numbers or AWBs for warehouse outscan"
      pageIcon={<UploadCloud className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <OutscanUploadClient />
    </AdminLayout>
  );
}
