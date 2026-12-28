import { redirect } from 'next/navigation';

export default function ExternalManagementRootPage() {
  redirect('/admin/orders/external-management/supplier/pending');
}
