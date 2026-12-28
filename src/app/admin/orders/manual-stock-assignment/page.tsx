import { Metadata } from 'next';
import ManualStockAssignClient from './components/ManualStockAssignClient';

export const metadata: Metadata = {
  title: 'Stock Assign Manual | LakeeShop Admin',
  description: 'Search reference identifiers and manually allocate warehouse stock execution-by-execution.',
};

export default function ManualStockAssignmentPage() {
  return <ManualStockAssignClient />;
}
