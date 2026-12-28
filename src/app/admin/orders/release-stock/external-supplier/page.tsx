import React from 'react';
import { Metadata } from 'next';
import { ReleaseStockClient } from '../components/ReleaseStockClient';

export const metadata: Metadata = {
  title: 'External Supplier Stock Release | Admin Portal',
  description: 'Bulk release external supplier stock assignments and revert executions.',
};

const SAMPLE_REFS = [
  'ZK03369047-165009539-P1',
  'ZK03369027-165009537-P1',
];

export default function ExternalSupplierReleaseStockPage() {
  return (
    <ReleaseStockClient
      type="external-supplier"
      title="External Supplier Release"
      subtitle="Bulk release external supplier stock assignments and revert execution allocations"
      sampleRefNos={SAMPLE_REFS}
    />
  );
}
