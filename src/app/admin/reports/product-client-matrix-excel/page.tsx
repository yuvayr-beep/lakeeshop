import React from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ProductClientMatrixExcelClient from './components/ProductClientMatrixExcelClient';
import { FileSpreadsheet } from 'lucide-react';

export default function ProductClientMatrixExcelPage() {
  return (
    <AdminLayout
      pageTitle="Product-Client Matrix Excel"
      pageSubtitle="Generate and download the comprehensive cross-matrix export of catalog products, client mappings, and pricing."
      pageIcon={<FileSpreadsheet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
      screenFit={false}
    >
      <ProductClientMatrixExcelClient />
    </AdminLayout>
  );
}
