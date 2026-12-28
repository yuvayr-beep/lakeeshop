import React from 'react';
import { Metadata } from 'next';
import { ReleaseStockClient } from '../components/ReleaseStockClient';

export const metadata: Metadata = {
  title: 'Ecommerce Stock Release | Admin Portal',
  description: 'Bulk release ecommerce direct fulfillment stock and order assignments.',
};

const SAMPLE_REFS = [
  'ZK03369047-165009539-P1',
  'ZK03369027-165009537-P1',
];

export default function EcommerceReleaseStockPage() {
  return (
    <ReleaseStockClient
      type="ecommerce-direct"
      title="Ecommerce Release"
      subtitle="Bulk release direct e-commerce fulfillment allocations and stock assignments"
      sampleRefNos={SAMPLE_REFS}
    />
  );
}
