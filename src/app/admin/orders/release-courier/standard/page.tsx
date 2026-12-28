import React from 'react';
import { Metadata } from 'next';
import { ReleaseCourierClient } from '../components/ReleaseCourierClient';

export const metadata: Metadata = {
  title: 'Release Courier | Admin Portal',
  description: 'Release assigned courier and roll back status to ACCEPTED for orders in COURIER_ASSIGNED (4) or AWB_ASSIGNED (5).',
};

const SAMPLE_PACK_REFS = ['2611009417', '2611009418'];
const SAMPLE_AWBS = ['7115510007464', '7115510007465'];

export default function ReleaseCourierStandardPage() {
  return (
    <ReleaseCourierClient
      mode="standard"
      title="Release Courier"
      subtitle="Release assigned courier and roll back order status to ACCEPTED"
      allowedStatuses={[4, 5]}
      allowedStatusLabels="COURIER_ASSIGNED (4), AWB_ASSIGNED (5)"
      samplePackRefs={SAMPLE_PACK_REFS}
      sampleAwbs={SAMPLE_AWBS}
    />
  );
}
