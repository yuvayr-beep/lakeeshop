import { redirect } from 'next/navigation';

export default function InvoiceListIndexPage() {
  redirect('/admin/orders/invoice-list/download-list');
}
