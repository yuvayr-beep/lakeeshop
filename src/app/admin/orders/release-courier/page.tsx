import { redirect } from 'next/navigation';

export default function ReleaseCourierIndexPage() {
  redirect('/admin/orders/release-courier/standard');
}
