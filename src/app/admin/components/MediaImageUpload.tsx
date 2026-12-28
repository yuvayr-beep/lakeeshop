'use client';

import React, { useState, useRef } from 'react';
import { Upload, Image as ImageIcon, X, Loader2, FolderOpen, Eye, Link as LinkIcon, Check } from 'lucide-react';
import { uploadMediaFile, getMediaViewUrl, StorageProviderType } from '@/services/mediaApi';
import { toast } from 'sonner';
import ImageModal from './ImageModal';

interface MediaImageUploadProps {
  value?: string | null;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  folderPath?: string;
  provider?: StorageProviderType;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

export default function MediaImageUpload({
  value,
  onChange,
  label = 'Logo Image',
  helperText = 'Upload PNG, JPG, WEBP or SVG',
  folderPath = 'logos',
  provider = 'LOCAL',
  disabled = false,
  className = '',
  compact = false,
}: MediaImageUploadProps) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const rawUrl = value || '';
  const displayUrl = rawUrl ? getMediaViewUrl(rawUrl) : '';

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a valid image file (PNG, JPG, WEBP, SVG, etc.)');
      return;
    }

    setUploading(true);
    setImageError(false);
    const toastId = toast.loading(`Uploading ${file.name}...`);
    try {
      const res = await uploadMediaFile(file, provider, folderPath);
      const uploadedUrl = res.publicUrl || res.url || res.fileKey || '';
      if (!uploadedUrl) {
        throw new Error('Media server did not return a valid URL.');
      }
      onChange(uploadedUrl);
      toast.success('Logo uploaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Failed to upload logo:', err);
      toast.error(`Upload failed: ${err.message || 'Server error'}`, { id: toastId });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled || uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setImageError(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Label & Actions */}
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <ImageIcon size={13} className="text-blue-500" />
          <span>{label}</span>
          {uploading && (
            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-normal animate-pulse">
              (Uploading...)
            </span>
          )}
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowUrlInput(!showUrlInput)}
            className="text-[11px] text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 font-medium flex items-center gap-1 transition-colors"
          >
            <LinkIcon size={11} />
            <span>{showUrlInput ? 'Hide URL' : 'Direct URL'}</span>
          </button>
          <a
            href="/admin/products/explorer"
            target="_blank"
            rel="noreferrer"
            className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
            title="Browse media files in Explorer"
          >
            <FolderOpen size={11} />
            <span className="hidden sm:inline">Explorer</span>
          </a>
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled || uploading}
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />

      {/* Main Container */}
      {rawUrl && !uploading ? (
        <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
          {/* Logo Thumbnail */}
          <div
            onClick={() => setPreviewOpen(true)}
            className="relative group w-14 h-14 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-1 flex items-center justify-center overflow-hidden shrink-0 cursor-zoom-in shadow-2xs"
            title="Click to view full preview"
          >
            {!imageError ? (
              <img
                src={displayUrl}
                alt="Logo preview"
                className="w-full h-full object-contain transition-transform group-hover:scale-105"
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-400 text-center">
                <ImageIcon size={18} />
                <span className="text-[9px] font-medium mt-0.5">Broken</span>
              </div>
            )}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
              <Eye size={14} />
            </div>
          </div>

          {/* Details & Actions */}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {rawUrl.split('/').pop() || 'Uploaded Logo'}
            </p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono truncate mt-0.5">
              {rawUrl}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-2xs"
              >
                Change
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={handleRemove}
                className="px-2.5 py-1 text-[11px] font-semibold bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 rounded-md transition-all cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Upload Dropzone */
        <div
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !uploading) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-xl transition-all cursor-pointer flex flex-col items-center justify-center text-center ${
            compact ? 'p-3' : 'p-4'
          } ${
            dragging
              ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 scale-[0.99]'
              : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/60 bg-slate-50/40 hover:bg-slate-50 dark:bg-slate-900/30 dark:hover:bg-slate-900/50'
          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          {uploading ? (
            <div className="flex flex-col items-center justify-center py-2 space-y-1.5">
              <Loader2 size={24} className="animate-spin text-blue-600 dark:text-blue-400" />
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                Uploading to media server...
              </p>
              <p className="text-[10px] text-slate-400">Please wait a moment</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center space-y-1 pointer-events-none">
              <div
                className={`p-2 rounded-xl transition-transform ${
                  dragging
                    ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 scale-110'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                <Upload size={18} className={dragging ? 'text-blue-600' : 'text-slate-500'} />
              </div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {dragging ? (
                  <span className="text-blue-600">Drop logo here</span>
                ) : (
                  <span>
                    Click to upload logo or <span className="text-blue-600 dark:text-blue-400 underline">drag & drop</span>
                  </span>
                )}
              </p>
              <p className="text-[10px] text-slate-400 dark:text-slate-500">{helperText}</p>
            </div>
          )}
        </div>
      )}

      {/* Optional Direct URL Input */}
      {showUrlInput && (
        <div className="animate-in fade-in duration-200 pt-1">
          <div className="relative">
            <input
              type="text"
              value={rawUrl}
              disabled={disabled}
              onChange={(e) => {
                setImageError(false);
                onChange(e.target.value);
              }}
              placeholder="e.g. http://94.249.213.81:5017/media/view?key=..."
              className="w-full h-8 px-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 transition-all pr-8"
            />
            {rawUrl && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
              >
                <X size={12} />
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            You can paste an existing media key, relative path or direct URL here.
          </p>
        </div>
      )}

      {/* Full preview modal */}
      {previewOpen && displayUrl && (
        <ImageModal src={displayUrl} onClose={() => setPreviewOpen(false)} />
      )}
    </div>
  );
}
