import React, { Suspense } from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import CheckStockClient from './components/CheckStockClient';
import { PackageSearch } from 'lucide-react';

export default function CheckStockPage() {
  return (
    <AdminLayout
      pageTitle="Check Stock"
      pageSubtitle="Inspect live stock counts, hierarchical breakdown, active pre-orders, client sharing, and verified suppliers by product or barcode."
      pageIcon={<PackageSearch size={22} className="text-blue-600 dark:text-blue-400" />}
      fullWidth={true}
    >
      <Suspense fallback={null}>
        <CheckStockClient />
      </Suspense>
    </AdminLayout>
  );
}
