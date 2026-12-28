import React from 'react';
import { Metadata } from 'next';
import { ReleaseCourierClient } from '../components/ReleaseCourierClient';

export const metadata: Metadata = {
  title: 'Escalated Release Courier | Admin Portal',
  description: 'Escalated release for invoice printed orders in COURIER_ASSIGNED (4), AWB_ASSIGNED (5), or INVOICE_PRINTED (6).',
};

const SAMPLE_PACK_REFS = ['2611009417', '2611009418'];
const SAMPLE_AWBS = ['7115510007464', '7115510007465'];

export default function ReleaseCourierEscalatedPage() {
  return (
    <ReleaseCourierClient
      mode="escalated"
      title="Escalated Release"
      subtitle="Escalated release for invoice printed orders with courier assignments"
      allowedStatuses={[4, 5, 6]}
      allowedStatusLabels="COURIER_ASSIGNED (4), AWB_ASSIGNED (5), INVOICE_PRINTED (6)"
      samplePackRefs={SAMPLE_PACK_REFS}
      sampleAwbs={SAMPLE_AWBS}
    />
  );
}
