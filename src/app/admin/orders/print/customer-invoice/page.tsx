import React from 'react';
import { Metadata } from 'next';
import AdminLayout from '@/app/admin/components/AdminLayout';
import CustomerInvoiceClient from './components/CustomerInvoiceClient';
import { Printer } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Customer Invoice | Admin Orders',
  description:
    'Validate order identifiers (Pack Ref No, AWB No, Execution Ref No, Order Ref No, Client Order No, Invoice No, or Batch No) and print 1x1 Customer Invoices.',
};

export default function CustomerInvoicePage() {
  return (
    <AdminLayout
      fullWidth={true}
      pageTitle="Customer Invoice"
      pageSubtitle="Validate order identifiers (comma or newline separated) and generate 1x1 Customer Invoice prints."
      pageIcon={<Printer className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
    >
      <CustomerInvoiceClient />
    </AdminLayout>
  );
}
