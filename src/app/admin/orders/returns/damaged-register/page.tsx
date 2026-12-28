import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import DamagedReturnsRegisterClient from './components/DamagedReturnsRegisterClient';
import { ShieldAlert } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Damaged Returns Register | LakeeShop Admin',
  description: 'Log of damaged and defective units received at the desk with proof photos and audit history.',
};

export default function DamagedReturnsRegisterPage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Damaged Returns Register"
      pageSubtitle="Complete quarantine log of damaged transit parcels and defective customer returns received at the desk"
      pageIcon={<ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400" />}
    >
      <DamagedReturnsRegisterClient />
    </AdminLayout>
  );
}
