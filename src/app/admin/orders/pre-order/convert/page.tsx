import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import ConvertPreorderClient from './components/ConvertPreorderClient';
import { Clock } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Convert to Pre-Order | LAKEEE ERP',
  description: 'Convert accepted orders to advance pre-orders with notional stock assignment',
};

export default function ConvertPreorderPage() {
  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Convert to Pre-Order"
      pageSubtitle="Generate notional stock assignment for accepted backordered orders"
      pageIcon={<Clock className="h-5 w-5 text-orange-500" />}
    >
      <ConvertPreorderClient />
    </AdminLayout>
  );
}
