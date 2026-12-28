import { Metadata } from 'next';
import CourierLostClient from './components/CourierLostClient';

export const metadata: Metadata = {
  title: 'Courier Lost Console | LakeeShop Admin',
  description: 'Search order execution details and record shipments as lost by courier partner with audit remarks and timestamp.',
};

export default function CourierLostPage() {
  return <CourierLostClient />;
}
