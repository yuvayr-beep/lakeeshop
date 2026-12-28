'use client';
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Download } from 'lucide-react';

interface ImageModalProps {
  src: string;
  onClose: () => void;
  alt?: string;
  fileName?: string;
  onDownload?: () => void;
}

export default function ImageModal({ src, onClose, alt, fileName, onDownload }: ImageModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const content = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity cursor-zoom-out"
        onClick={onClose}
      />

      {/* Modal Content */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl p-2 shadow-2xl max-w-3xl max-h-[85vh] flex flex-col items-center justify-center border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        {/* Top Header / Action Buttons */}
        <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="p-1.5 rounded-lg bg-slate-950/60 text-white hover:bg-blue-600 transition-colors cursor-pointer shadow-md flex items-center gap-1.5 px-3 text-xs font-semibold"
              title="Download Image"
            >
              <Download size={15} />
              <span>Download</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-950/60 text-white hover:bg-slate-950/80 transition-colors cursor-pointer"
            title="Close Preview"
          >
            <X size={18} />
          </button>
        </div>

        {/* Optional Filename Pill */}
        {fileName && (
          <div className="absolute top-4 left-4 z-10 px-3 py-1 rounded-lg bg-slate-950/70 text-white text-xs font-mono font-bold backdrop-blur-xs">
            {fileName}
          </div>
        )}

        <img
          src={src}
          alt={alt || fileName || 'Preview'}
          className="max-w-full max-h-[80vh] object-contain rounded-lg"
        />
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
}
