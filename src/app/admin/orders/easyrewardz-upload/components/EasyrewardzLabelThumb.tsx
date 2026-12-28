'use client';

import React, { useState, useEffect } from 'react';
import { Loader2, Image as ImageIcon } from 'lucide-react';
import { easyrewardzService } from '@/services/easyrewardz.service';

interface EasyrewardzLabelThumbProps {
  fileName: string;
  date?: string;
  className?: string;
  onClick?: () => void;
  onBlobReady?: (blobUrl: string) => void;
}

export default function EasyrewardzLabelThumb({
  fileName,
  date,
  className = '',
  onClick,
  onBlobReady,
}: EasyrewardzLabelThumbProps) {
  const [blobUrl, setBlobUrl] = useState<string>(() => easyrewardzService.getCachedBlobUrl(fileName, date) || '');
  const [loading, setLoading] = useState<boolean>(!easyrewardzService.getCachedBlobUrl(fileName, date));
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const cached = easyrewardzService.getCachedBlobUrl(fileName, date);

    if (cached) {
      setBlobUrl(cached);
      setLoading(false);
      onBlobReady?.(cached);
      return;
    }

    setLoading(true);
    setError(false);

    easyrewardzService
      .fetchLabelImageBlobUrl(fileName, date)
      .then((url) => {
        if (isMounted) {
          setBlobUrl(url);
          setLoading(false);
          onBlobReady?.(url);
        }
      })
      .catch((err) => {
        console.warn(`Failed loading image for ${fileName}:`, err);
        if (isMounted) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [fileName, date, onBlobReady]);

  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center p-3 text-slate-300 dark:text-slate-600 ${className}`}>
        <Loader2 size={24} className="animate-spin text-blue-500" />
        <span className="text-[9px] text-slate-400 font-mono mt-1">Loading...</span>
      </div>
    );
  }

  if (error || !blobUrl) {
    return (
      <div className={`flex flex-col items-center justify-center p-3 text-slate-300 dark:text-slate-600 ${className}`}>
        <ImageIcon size={28} />
        <span className="text-[9px] text-slate-400 font-mono mt-1 truncate max-w-full px-1">
          {fileName}
        </span>
      </div>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={fileName}
      loading="lazy"
      className={className}
      onClick={onClick}
    />
  );
}
