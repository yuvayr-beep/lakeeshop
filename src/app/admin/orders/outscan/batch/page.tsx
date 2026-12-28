import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import OutscanBatchClient from './components/OutscanBatchClient';
import { ListChecks } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Outscan Batch | LakeeShop Admin',
  description: 'Batch process multiple warehouse shipment outscans via Pack Reference Numbers or AWBs.',
};

export default function OutscanBatchPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Outscan Batch"
      pageSubtitle="Batch transition multiple warehouse shipments to OUTSCAN_DONE (Status 7) by entering multiple Pack Reference Numbers or AWBs"
      pageIcon={<ListChecks className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <OutscanBatchClient />
    </AdminLayout>
  );
}
