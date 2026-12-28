'use client';
import React, { useEffect } from 'react';
import { Provider } from 'react-redux';
import { store } from '@/redux/store';
import { installGlobalFetchLogger } from '@/lib/curlLogger';

export default function ReduxProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    installGlobalFetchLogger();
  }, []);

  return <Provider store={store}>{children}</Provider>;
}
