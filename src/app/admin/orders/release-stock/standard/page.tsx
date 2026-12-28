import React from 'react';
import { Metadata } from 'next';
import { ReleaseStockClient } from '../components/ReleaseStockClient';

export const metadata: Metadata = {
  title: 'Standard Release Stock | Admin Portal',
  description: 'Bulk release standard stock assignments and restore warehouse inventory reservations.',
};

const SAMPLE_REFS = [
  'ZK06369364-165009826-P1',
  'ZK06369395-165009830-P1',
];

export default function StandardReleaseStockPage() {
  return (
    <ReleaseStockClient
      type="standard"
      title="Standard Release"
      subtitle="Bulk release stock assignments and restore allocated stock to warehouse inventory"
      sampleRefNos={SAMPLE_REFS}
    />
  );
}
