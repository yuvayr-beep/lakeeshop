import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import EasyrewardzUploadClient from './components/EasyrewardzUploadClient';
import { FileText } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Easyrewardz Upload | LakeeShop Admin',
  description: 'Convert Easyrewardz shipping label PDF into individual label images.',
};

export default function EasyrewardzUploadPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Easyrewardz Upload"
      pageSubtitle="Upload Easyrewardz shipping label PDF files to convert and extract individual label images for courier dispatch"
      pageIcon={<FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <EasyrewardzUploadClient />
    </AdminLayout>
  );
}
