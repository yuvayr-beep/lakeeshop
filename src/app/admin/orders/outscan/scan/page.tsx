import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ScanForOutscanClient from './components/ScanForOutscanClient';
import { ScanBarcode } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Scan for Outscan | LakeeShop Admin',
  description: 'Transitions shipment lifecycle status to OUTSCAN_DONE via barcode scanning.',
};

export default function ScanForOutscanPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Scan for Outscan"
      pageSubtitle="Transitions warehouse shipment lifecycle status to OUTSCAN_DONE (Status 7) by scanning Pack Reference Number or AWB"
      pageIcon={<ScanBarcode className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <ScanForOutscanClient />
    </AdminLayout>
  );
}
