import { redirect } from 'next/navigation';

export default function ReleaseStockIndexPage() {
  redirect('/admin/orders/release-stock/standard');
}
