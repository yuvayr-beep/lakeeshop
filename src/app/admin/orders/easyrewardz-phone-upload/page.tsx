import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import EasyrewardzPhoneUploadClient from './components/EasyrewardzPhoneUploadClient';
import { PhoneCall } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Easy Rewards Phone Number Upload | LakeeShop Admin',
  description:
    'Upload validated customer phone numbers for EasyRewardz orders that failed external courier delivery to release hold and re-fulfill internally.',
};

export default function EasyrewardzPhoneUploadPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Easy Rewards Phone Number Upload"
      pageSubtitle="Upload validated customer phone numbers for EasyRewardz orders that failed delivery to clear hold and re-fulfill internally"
      pageIcon={<PhoneCall className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <EasyrewardzPhoneUploadClient />
    </AdminLayout>
  );
}
