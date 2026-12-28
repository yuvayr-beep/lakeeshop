'use client';

import React, { useEffect, useState } from 'react';
import { Package, ZoomIn } from 'lucide-react';
import ImageModal from '@/app/admin/components/ImageModal';
import { getMediaViewUrl } from '@/services/mediaApi';
import { statusCheckReportService } from '@/services/statusCheckReport.service';

interface ProductThumbnailPreviewProps {
  imageUrl?: string | null;
  productId?: number | string | null;
  sku?: string | null;
  productName?: string | null;
  sizeClass?: string;
}

export default function ProductThumbnailPreview({
  imageUrl,
  productId,
  sku,
  productName,
  sizeClass = 'w-14 h-14',
}: ProductThumbnailPreviewProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string>(() => getMediaViewUrl(imageUrl));
  const [hasError, setHasError] = useState(false);
  const [expandedOpen, setExpandedOpen] = useState(false);

  useEffect(() => {
    const normalized = getMediaViewUrl(imageUrl);
    setHasError(false);
    if (normalized) {
      setResolvedUrl(normalized);
      return;
    }

    setResolvedUrl('');
    if (!productId && !sku) return;

    let cancelled = false;
    statusCheckReportService.getProductMedia(productId, sku).then((res) => {
      if (!cancelled && res?.imageUrl) {
        setResolvedUrl(getMediaViewUrl(res.imageUrl));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, productId, sku]);

  if (!resolvedUrl || hasError) {
    return (
      <div
        className={`${sizeClass} rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 flex items-center justify-center shrink-0 text-slate-300 dark:text-slate-600`}
        title="No product image available"
      >
        <Package size={20} />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setExpandedOpen(true);
        }}
        className={`${sizeClass} rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden shrink-0 relative group cursor-zoom-in hover:ring-2 hover:ring-emerald-500/50 transition-all shadow-2xs`}
        title="Click to view full-size product image"
      >
        <img
          src={resolvedUrl}
          alt={productName || sku || 'Product'}
          onError={() => setHasError(true)}
          className="w-full h-full object-contain p-0.5"
        />
        <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
          <ZoomIn size={15} />
        </span>
      </button>

      {expandedOpen && (
        <ImageModal
          src={resolvedUrl}
          alt={productName || sku || 'Product Image'}
          fileName={sku || productName || undefined}
          onClose={() => setExpandedOpen(false)}
        />
      )}
    </>
  );
}
