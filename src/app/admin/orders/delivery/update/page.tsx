import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DeliveryUpdateClient from './components/DeliveryUpdateClient';
import { Truck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Delivery Update | LakeeShop Admin',
  description: 'Search order by AWB and update delivery status to DELIVERED.',
};

export default function DeliveryUpdatePage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Delivery Update"
      pageSubtitle="Search orders by Airwaybill (AWB) number and update delivery status to DELIVERED"
      pageIcon={<Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <DeliveryUpdateClient />
    </AdminLayout>
  );
}
