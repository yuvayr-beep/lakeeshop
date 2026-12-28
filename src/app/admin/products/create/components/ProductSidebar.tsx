'use client';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ImagePlus, X, Plus, Upload, ChevronDown, Loader2, FolderOpen, Search } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { logProductApiCurl, logProductApiResponse, logProductApiError } from '../ProductCreateScreen';
import { toast } from 'sonner';
import { uploadMediaFile, getMediaViewUrl } from '@/services/mediaApi';

const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (typeof raw === 'object') {
    if (raw && 'success' in raw && 'data' in raw) {
      return parseNdjson(raw.data);
    }
    return Array.isArray(raw) ? raw : [raw];
  }
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      if ('success' in parsed && 'data' in parsed) {
        return parseNdjson(parsed.data);
      }
      return Array.isArray(parsed) ? parsed : [parsed];
    }
  } catch {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          const parsedLine = JSON.parse(line);
          if (parsedLine && typeof parsedLine === 'object' && 'success' in parsedLine && 'data' in parsedLine) {
            return parsedLine.data;
          }
          return parsedLine;
        } catch {
          return line;
        }
      });
  }
  return [trimmed];
};

function Panel({ title, badge, headerActions, children }: { title: React.ReactNode; badge?: string; headerActions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between rounded-t-xl">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide flex items-center gap-1">{title}</span>
        <div className="flex items-center gap-2">
          {badge && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">{badge}</span>
          )}
          {headerActions}
        </div>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

interface ProductImageBoxProps {
  image?: string | null;
  onChange?: (url: string | null) => void;
}

export function ProductImageBox({ image: propImage, onChange }: ProductImageBoxProps = {}) {
  const [localImage, setLocalImage] = useState<string | null>(null);
  const image = propImage !== undefined ? propImage : localImage;
  const setImage = (val: string | null) => {
    if (onChange) onChange(val);
    else setLocalImage(val);
  };
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (PNG, JPG, WEBP, etc.)');
      return;
    }

    setUploading(true);
    const toastId = toast.loading(`Uploading ${file.name}...`);
    try {
      const res = await uploadMediaFile(file, 'LOCAL');
      const uploadedUrl = res.publicUrl || res.url || '';
      if (!uploadedUrl) {
        throw new Error('Media server did not return a valid URL.');
      }
      setImage(uploadedUrl);
      toast.success('Product image uploaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Failed to upload product image:', err);
      toast.error(`Upload failed: ${err.message || 'Server error'}`, { id: toastId });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <Panel
      title="Product Image"
      badge={uploading ? 'Uploading...' : image ? '1 Image' : undefined}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={uploading}
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      {image ? (
        <div className="relative group rounded-xl overflow-hidden aspect-square border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 shadow-xs">
          <img
            src={getMediaViewUrl(image)}
            alt="Product preview"
            className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-200"
          />
          {uploading ? (
            <div className="absolute inset-0 bg-slate-950/70 flex flex-col items-center justify-center gap-2 text-white">
              <Loader2 size={24} className="animate-spin text-indigo-400" />
              <span className="text-xs font-semibold">Uploading new image...</span>
            </div>
          ) : (
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-semibold bg-white text-slate-800 rounded-lg hover:bg-slate-100 shadow-sm transition-all cursor-pointer"
              >
                Change
              </button>
              <button
                type="button"
                onClick={() => setImage(null)}
                className="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 shadow-sm transition-all cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (uploading) return;
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
          className={`w-full aspect-square rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-3 transition-all cursor-pointer ${
            dragging
              ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-900/20'
              : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
          } ${uploading ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center ${
              dragging
                ? 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
            }`}
          >
            {uploading ? (
              <Loader2 size={22} className="animate-spin text-indigo-600" />
            ) : (
              <Upload size={20} className={dragging ? 'text-indigo-600' : 'text-slate-400'} />
            )}
          </div>
          <div className="text-center px-4">
            {uploading ? (
              <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Uploading to media server...
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Drop product image here
                </p>
                <p className="text-xs text-slate-400 mt-0.5">or click to browse</p>
                <p className="text-[10px] text-slate-400 mt-1">Supports PNG, JPG, WEBP</p>
              </>
            )}
          </div>
        </button>
      )}

      <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
        <a
          href="/admin/products/explorer"
          target="_blank"
          rel="noreferrer"
          className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
        >
          <FolderOpen size={12} />
          <span>Browse Media Explorer</span>
        </a>
      </div>
    </Panel>
  );
}

interface ProductGalleryBoxProps {
  images?: string[];
  onChange?: (urls: string[]) => void;
}

export function ProductGalleryBox({ images: propImages, onChange }: ProductGalleryBoxProps = {}) {
  const [localImages, setLocalImages] = useState<string[]>([]);
  const images = propImages !== undefined ? propImages : localImages;
  const setImages = (val: string[] | ((prev: string[]) => string[])) => {
    if (onChange) {
      if (typeof val === 'function') {
        onChange(val(images));
      } else {
        onChange(val);
      }
    } else {
      setLocalImages(val);
    }
  };
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (rawFiles.length === 0) {
      toast.error('Please select valid image files');
      return;
    }

    setUploading(true);
    setUploadProgress({ current: 0, total: rawFiles.length });
    const toastId = toast.loading(`Uploading 1 of ${rawFiles.length} gallery images...`);

    const newUploadedUrls: string[] = [];
    let failedCount = 0;

    for (let i = 0; i < rawFiles.length; i++) {
      const file = rawFiles[i];
      setUploadProgress({ current: i + 1, total: rawFiles.length });
      toast.loading(`Uploading ${i + 1} of ${rawFiles.length}: ${file.name}`, { id: toastId });

      try {
        const res = await uploadMediaFile(file, 'LOCAL');
        const url = res.publicUrl || res.url || '';
        if (url) {
          newUploadedUrls.push(url);
        } else {
          failedCount++;
        }
      } catch (err) {
        console.error(`Failed to upload gallery image ${file.name}:`, err);
        failedCount++;
      }
    }

    if (newUploadedUrls.length > 0) {
      setImages((prev) => [...prev, ...newUploadedUrls]);
      if (failedCount === 0) {
        toast.success(`Successfully uploaded ${newUploadedUrls.length} gallery image${newUploadedUrls.length > 1 ? 's' : ''}!`, { id: toastId });
      } else {
        toast.warning(
          `Uploaded ${newUploadedUrls.length} image${newUploadedUrls.length > 1 ? 's' : ''} (${failedCount} failed).`,
          { id: toastId }
        );
      }
    } else {
      toast.error('Failed to upload gallery images. Please try again.', { id: toastId });
    }

    setUploading(false);
    setUploadProgress(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <Panel
      title="Gallery"
      badge={
        uploading && uploadProgress
          ? `${uploadProgress.current}/${uploadProgress.total}`
          : images.length > 0
          ? `${images.length}`
          : undefined
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        disabled={uploading}
        onChange={(e) => e.target.files && handleFiles(e.target.files)}
      />

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mb-3">
          {images.map((img, i) => (
            <div
              key={`${img}-${i}`}
              className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 shadow-xs"
            >
              <img
                src={getMediaViewUrl(img)}
                alt={`Gallery image ${i + 1}`}
                className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-200"
              />
              <button
                type="button"
                onClick={() => setImages(images.filter((_, idx) => idx !== i))}
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-red-600 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all text-white shadow-sm cursor-pointer"
                title="Remove image"
              >
                <X size={12} strokeWidth={2.5} />
              </button>
              <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-mono text-white/90">
                #{i + 1}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Drop area / Add button */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (uploading) return;
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        className={`w-full transition-all ${
          dragging ? 'rounded-xl border-2 border-dashed border-indigo-500 bg-indigo-50/40 dark:bg-indigo-900/20 p-2' : ''
        }`}
      >
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className={`w-full flex items-center justify-center gap-2 h-10 text-xs font-bold rounded-xl border transition-all cursor-pointer shadow-xs ${
            uploading
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
              : 'text-indigo-650 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/20 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/30'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 size={14} className="animate-spin text-indigo-600" />
              <span>Uploading {uploadProgress?.current} of {uploadProgress?.total}...</span>
            </>
          ) : (
            <>
              <ImagePlus size={15} />
              <span>{images.length > 0 ? 'Add more images' : 'Upload gallery images'}</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
        <a
          href="/admin/products/explorer"
          target="_blank"
          rel="noreferrer"
          className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
        >
          <FolderOpen size={12} />
          <span>Browse Media Explorer</span>
        </a>
      </div>
    </Panel>
  );
}

export function SearchSelect<T>({
  value,
  onChange,
  items,
  getLabel,
  getSearchString,
  getId,
  placeholder = 'Search...',
}: {
  value: string;
  onChange: (value: string) => void;
  items: T[];
  getLabel: (item: T) => string;
  getSearchString: (item: T) => string;
  getId: (item: T) => string;
  placeholder?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [openUpward, setOpenUpward] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 220);
    }
  }, [isOpen]);

  const selectedItem = items.find((item) => String(getId(item)) === value);

  const filteredItems = items.filter((item) =>
    getSearchString(item).toLowerCase().includes(search.toLowerCase())
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (filteredItems.length > 0) {
        const firstId = String(getId(filteredItems[0]));
        onChange(firstId);
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  return (
    <div className={`relative flex-1 ${isOpen ? 'z-50' : 'z-1'}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          setSearch('');
        }}
        className="w-full h-9 px-3 pr-8 text-left text-sm bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-950 dark:text-white font-medium flex items-center justify-between"
      >
        <span className="truncate">
          {selectedItem ? getLabel(selectedItem) : placeholder}
        </span>
        <ChevronDown size={14} className="text-slate-500 dark:text-slate-400 flex-shrink-0" />
      </button>

      {isOpen && (
        <div className={`absolute z-50 w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg shadow-lg max-h-60 overflow-hidden flex flex-col animate-in fade-in-50 duration-200 ${
          openUpward ? 'bottom-full mb-1 slide-in-from-bottom-1' : 'mt-1 slide-in-from-top-1'
        }`}>
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Type to search & press Enter..."
              className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-950 dark:text-white font-medium"
            />
          </div>
          <div className="overflow-y-auto flex-1 max-h-48 py-1">
            {filteredItems.length > 0 ? (
              filteredItems.map((item) => {
                const idStr = String(getId(item));
                return (
                  <button
                    key={idStr}
                    type="button"
                    onClick={() => {
                      onChange(idStr);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/55 flex flex-col gap-0.5 ${
                      idStr === value ? 'bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 font-medium' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div>{getLabel(item)}</div>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-xs text-slate-400 text-center">No matches found</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface SidebarSelectBoxProps {
  title: string;
  items: { id: number; name: string }[];
  selected: string;
  onSelect: (id: string) => void;
  onAdd: (name: string) => void;
  addTitle: string;
}

function SidebarSelectBox({ title, items, selected, onSelect, onAdd, addTitle }: SidebarSelectBoxProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');

  const handleCreate = () => {
    if (!name.trim()) return;
    onAdd(name.trim());
    setName('');
    setShowCreate(false);
  };

  return (
    <Panel title={title}>
      <div className="flex gap-2">
        <SearchSelect
          value={selected}
          onChange={onSelect}
          items={items}
          getLabel={(item) => item.name}
          getSearchString={(item) => item.name}
          getId={(item) => String(item.id)}
          placeholder={`Select ${title}`}
        />
        <button type="button" onClick={() => setShowCreate(true)} className="flex items-center gap-1 px-3 h-9 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap">
          <Plus size={13} /> Add
        </button>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center px-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl w-full max-w-sm overflow-hidden border border-slate-200 dark:border-slate-700">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{addTitle}</span>
              <button type="button" onClick={() => setShowCreate(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><X size={14} /></button>
            </div>
            <div className="p-4">
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-full h-9 px-3 text-sm bg-white dark:bg-slate-950 border border-slate-400 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-950 dark:text-white font-medium placeholder:text-slate-500" />
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">Cancel</button>
              <button type="button" onClick={handleCreate} className="px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

interface CategoryNode {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  level: number;
  parentId: number | null;
  jsonPath: Record<string, string>;
  children: CategoryNode[];
}

const getCategoryCodePath = (id: string, flatList: any[]) => {
  const path: string[] = [];
  let current = flatList.find(c => String(c.categoryId) === id);
  while (current) {
    path.unshift(current.categoryCode || '');
    current = flatList.find(c => c.categoryId === current.parentId);
  }
  return path.filter(Boolean).join('-');
};

const getAncestors = (id: string, flatList: any[]) => {
  const ancestors = new Set<number>();
  let current = flatList.find(c => String(c.categoryId) === id);
  while (current && current.parentId) {
    ancestors.add(current.parentId);
    current = flatList.find(c => c.categoryId === current.parentId);
  }
  return ancestors;
};

function TreeNode({
  node,
  selectedId,
  onSelect,
  expandedIds,
  onToggleExpand,
  codePathById,
}: {
  node: CategoryNode;
  selectedId: string;
  onSelect: (id: string) => void;
  expandedIds: Set<number>;
  onToggleExpand: (id: number) => void;
  codePathById?: Map<number, string>;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.categoryId);
  const isSelected = String(node.categoryId) === selectedId;
  const nodeCodePath = codePathById?.get(node.categoryId) || node.categoryCode || '';

  return (
    <div className="pl-3 relative">
      <div className="flex items-center gap-2 py-1 text-sm group whitespace-nowrap">
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.categoryId)}
            className="w-4 h-4 flex-shrink-0 flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 transition-colors"
          >
            {isExpanded ? '▼' : '►'}
          </button>
        ) : (
          <div className="w-4 h-4 flex-shrink-0" />
        )}

        <button
          type="button"
          disabled={hasChildren}
          onClick={() => onSelect(String(node.categoryId))}
          className={`w-4 h-4 rounded border transition-all flex items-center justify-center flex-shrink-0 ${hasChildren
            ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 cursor-not-allowed'
            : isSelected
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-indigo-400'
            }`}
        >
          {isSelected && !hasChildren && (
            <span className="text-[10px] leading-none">✓</span>
          )}
        </button>

        <span
          onClick={() => {
            if (hasChildren) {
              onToggleExpand(node.categoryId);
            } else {
              onSelect(String(node.categoryId));
            }
          }}
          className={`flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap ${hasChildren
            ? 'text-slate-600 dark:text-slate-400 font-medium'
            : isSelected
              ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
        >
          <span className="text-sm flex-shrink-0">
            {hasChildren ? '📁' : '📄'}
          </span>
          <span>{node.categoryName}</span>
          {nodeCodePath && (
            <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 font-normal">
              ({nodeCodePath})
            </span>
          )}
        </span>
      </div>

      {hasChildren && isExpanded && (
        <div className="border-l border-dashed border-slate-200 dark:border-slate-800 ml-1.5 pl-2">
          {node.children.map((child) => (
            <TreeNode
              key={child.categoryId}
              node={child}
              selectedId={selectedId}
              onSelect={onSelect}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              codePathById={codePathById}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function CategoriesBox({ categoryId, onCategoryChange }: { categoryId: string; onCategoryChange: (id: string) => void }) {
  const [flatCategories, setFlatCategories] = useState<any[]>([]);
  const [treeCategories, setTreeCategories] = useState<CategoryNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [categorySearch, setCategorySearch] = useState('');
  const [searchExpandedIds, setSearchExpandedIds] = useState<Set<number>>(new Set());
  const [focusedCategoryId, setFocusedCategoryId] = useState<string>(categoryId || '');

  useEffect(() => {
    setFocusedCategoryId(categoryId || '');
  }, [categoryId]);

  const [showCreate, setShowCreate] = useState(false);
  const [newCategory, setNewCategory] = useState({
    categoryName: '',
    categoryCode: '',
    parentId: ''
  });

  const handleCreateCategory = async () => {
    if (!newCategory.categoryName.trim()) {
      toast.error('Category Name is required');
      return;
    }
    if (!newCategory.categoryCode.trim()) {
      toast.error('Category Code is required');
      return;
    }

    const categoryCodeUpper = newCategory.categoryCode.trim().toUpperCase();
    const parentIdVal = newCategory.parentId ? Number(newCategory.parentId) : null;

    // Duplication Check: ONLY for parent categories (parentId is null)
    if (parentIdVal === null) {
      const codeExists = flatCategories.some(
        (c) => c.categoryCode && c.categoryCode.toUpperCase() === categoryCodeUpper
      );
      if (codeExists) {
        toast.error('Category code already exists for parent category');
        return;
      }
    }

    try {
      const parentNode = parentIdVal
        ? flatCategories.find((c) => c.categoryId === parentIdVal)
        : null;
      const levelVal = parentNode ? parentNode.level + 1 : 1;

      const payload = {
        categoryName: newCategory.categoryName.trim(),
        categoryCode: categoryCodeUpper,
        parentId: parentIdVal,
        level: levelVal,
        clientId: 0
      };

      logProductApiCurl('POST', '/prod/categories', payload, 'application/json');
      const response = await axiosInstance.post('/prod/categories', payload);
      logProductApiResponse('POST', '/prod/categories', response.status, response.data);
      const created = response.data;

      const updatedFlat = [...flatCategories, created];
      setFlatCategories(updatedFlat);

      const map = new Map<number, CategoryNode>();
      const roots: CategoryNode[] = [];

      updatedFlat.forEach((cat: any) => {
        map.set(cat.categoryId, {
          ...cat,
          children: []
        });
      });

      updatedFlat.forEach((cat: any) => {
        const node = map.get(cat.categoryId)!;
        if (cat.parentId === null || cat.parentId === undefined || !map.has(cat.parentId)) {
          roots.push(node);
        } else {
          const parentNode = map.get(cat.parentId)!;
          parentNode.children.push(node);
        }
      });

      setTreeCategories(roots);
      onCategoryChange(String(created.categoryId));
      
      setNewCategory({ categoryName: '', categoryCode: '', parentId: '' });
      setShowCreate(false);
      toast.success('Category created successfully');
    } catch (err: any) {
      console.error('Failed to create Category:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to create Category');
    }
  };

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setLoading(true);
        const response = await axiosInstance.get('/prod/categories/client/0/export');
        const parsed = parseNdjson(response.data);
        setFlatCategories(parsed);

        const map = new Map<number, CategoryNode>();
        const roots: CategoryNode[] = [];

        parsed.forEach((cat) => {
          map.set(cat.categoryId, {
            ...cat,
            children: [],
          });
        });

        parsed.forEach((cat) => {
          const node = map.get(cat.categoryId)!;
          if (cat.parentId === null || cat.parentId === undefined || !map.has(cat.parentId)) {
            roots.push(node);
          } else {
            const parentNode = map.get(cat.parentId)!;
            parentNode.children.push(node);
          }
        });

        setTreeCategories(roots);
      } catch (err) {
        console.error('Failed to fetch categories:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchCategories();
  }, []);

  useEffect(() => {
    if (categoryId && flatCategories.length > 0) {
      const ancestors = getAncestors(categoryId, flatCategories);
      setExpandedIds((prev) => {
        const next = new Set(prev);
        ancestors.forEach((id) => next.add(id));
        return next;
      });
    }
  }, [categoryId, flatCategories]);

  const codePathById = useMemo(() => {
    const byId = new Map<number, any>();
    flatCategories.forEach((c) => {
      if (c && c.categoryId !== undefined && c.categoryId !== null) {
        byId.set(Number(c.categoryId), c);
      }
    });
    const paths = new Map<number, string>();
    flatCategories.forEach((c) => {
      const cid = Number(c?.categoryId);
      if (!cid) return;
      const parts: string[] = [];
      let curr: any = c;
      const visited = new Set<number>();
      while (curr && !visited.has(Number(curr.categoryId))) {
        visited.add(Number(curr.categoryId));
        if (curr.categoryCode) parts.unshift(String(curr.categoryCode));
        curr =
          curr.parentId !== null && curr.parentId !== undefined
            ? byId.get(Number(curr.parentId))
            : undefined;
      }
      paths.set(cid, parts.filter(Boolean).join('-'));
    });
    return paths;
  }, [flatCategories]);

  const { displayedTree, computedSearchExpandedIds } = useMemo(() => {
    const rawQuery = categorySearch.trim().toLowerCase();
    if (!rawQuery) {
      return {
        displayedTree: treeCategories,
        computedSearchExpandedIds: new Set<number>(),
      };
    }

    const tokens = rawQuery.split(/\s+/).filter(Boolean);
    const expandIds = new Set<number>();

    const filterNode = (node: CategoryNode): CategoryNode | null => {
      const fullCodePath = (codePathById.get(node.categoryId) || node.categoryCode || '').toLowerCase();
      const nameLower = (node.categoryName || '').toLowerCase();
      const ownCodeLower = (node.categoryCode || '').toLowerCase();
      const haystack = `${nameLower} ${ownCodeLower} ${fullCodePath}`;

      const selfMatches =
        fullCodePath === rawQuery ||
        ownCodeLower === rawQuery ||
        haystack.includes(rawQuery) ||
        tokens.every((tok) => haystack.includes(tok));

      const filteredChildren = node.children
        .map(filterNode)
        .filter((child): child is CategoryNode => child !== null);

      if (filteredChildren.length > 0) {
        expandIds.add(node.categoryId);
        return { ...node, children: filteredChildren };
      }

      if (selfMatches) {
        return node;
      }

      return null;
    };

    const roots = treeCategories
      .map(filterNode)
      .filter((n): n is CategoryNode => n !== null);

    return { displayedTree: roots, computedSearchExpandedIds: expandIds };
  }, [categorySearch, treeCategories, codePathById]);

  useEffect(() => {
    if (categorySearch.trim()) {
      setSearchExpandedIds(computedSearchExpandedIds);
    } else {
      setSearchExpandedIds(new Set());
    }
  }, [categorySearch, computedSearchExpandedIds]);

  const isSearchingCategories = categorySearch.trim().length > 0;
  const activeExpandedIds = isSearchingCategories ? searchExpandedIds : expandedIds;

  const toggleExpand = (id: number) => {
    const isCurrentlyExpanded = activeExpandedIds.has(id);
    const setter = isSearchingCategories ? setSearchExpandedIds : setExpandedIds;
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

    if (!isCurrentlyExpanded) {
      setFocusedCategoryId(String(id));
    } else {
      const collapsed = flatCategories.find((c) => Number(c?.categoryId) === id);
      const parentIdStr =
        collapsed && collapsed.parentId !== null && collapsed.parentId !== undefined
          ? String(collapsed.parentId)
          : '';
      setFocusedCategoryId(parentIdStr || categoryId || '');
    }
  };

  const handleSelectCategory = (id: string) => {
    setFocusedCategoryId(id);
    onCategoryChange(id);
  };

  const displayCategoryId = focusedCategoryId || categoryId;
  const codePath =
    (displayCategoryId ? codePathById.get(Number(displayCategoryId)) : '') ||
    getCategoryCodePath(displayCategoryId, flatCategories);

  return (
    <Panel
      title={<>Categories <span className="text-red-500 font-bold">*</span></>}
      headerActions={
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="flex items-center justify-center p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors text-indigo-600 dark:text-indigo-400"
          title="Add Category"
        >
          <Plus size={14} />
        </button>
      }
    >
      <div className="space-y-3">
        {displayCategoryId && codePath && (
          <div className="text-red-600 dark:text-red-500 font-bold text-sm font-mono tracking-wide">
            {codePath}
          </div>
        )}

        {/* Search by category name or code */}
        {!loading && (
          <div className="relative">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              placeholder="Search name or code (e.g. HOK-KAP-AFY)..."
              className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {categorySearch && (
              <button
                type="button"
                onClick={() => setCategorySearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-slate-400 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-lg justify-center">
            <span className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            Loading categories…
          </div>
        ) : (
          <div className="max-h-96 overflow-auto scrollbar-thin">
            {/* <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Root
            </div> */}
            {displayedTree.length > 0 ? (
              <div className="space-y-1 min-w-max pr-2">
                {displayedTree.map((root) => (
                  <TreeNode
                    key={root.categoryId}
                    node={root}
                    selectedId={categoryId}
                    onSelect={handleSelectCategory}
                    expandedIds={activeExpandedIds}
                    onToggleExpand={toggleExpand}
                    codePathById={codePathById}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-slate-400">
                {isSearchingCategories ? 'No matching categories found' : 'No categories found'}
              </div>
            )}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Add Category</span>
              <button type="button" onClick={() => setShowCreate(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><X size={14} /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Category Name *</label>
                <input
                  type="text"
                  value={newCategory.categoryName}
                  onChange={(e) => {
                    const name = e.target.value;
                    const code = name.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
                    setNewCategory({ ...newCategory, categoryName: name, categoryCode: code });
                  }}
                  placeholder="Category Name"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Category Code *</label>
                <input
                  type="text"
                  value={newCategory.categoryCode}
                  onChange={(e) => setNewCategory({ ...newCategory, categoryCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]+/g, '_') })}
                  placeholder="e.g. ELECTRONICS"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Parent Category</label>
                <select
                  value={newCategory.parentId}
                  onChange={(e) => setNewCategory({ ...newCategory, parentId: e.target.value })}
                  className="w-full h-9 px-2 text-xs bg-slate-50 dark:bg-slate-950/20 border border-slate-300 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
                >
                  <option value="">None (Root Category)</option>
                  {flatCategories.map((c) => (
                    <option key={`parent-opt-box-${c.categoryId}`} value={c.categoryId}>
                      {c.categoryName} ({c.categoryCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">Cancel</button>
              <button type="button" onClick={handleCreateCategory} className="px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

export function BrandBox({ brandId, onBrandChange }: { brandId: string; onBrandChange: (id: string) => void }) {
  const [brands, setBrands] = useState<{ id: number; name: string }[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newBrand, setNewBrand] = useState({
    brandName: '',
    description: '',
    logoUrl: '',
    email: '',
    ccEmail: ''
  });



  useEffect(() => {
    const fetchBrands = async () => {
      try {
        const response = await axiosInstance.get('/prod/brands', {
          headers: { 'accept': 'application/x-ndjson' }
        });
        const parsed = parseNdjson(response.data);
        setBrands(parsed.map((b: any) => ({ id: b.brandId, name: b.brandName })));
      } catch (err) {
        console.warn('Failed to load brands from API, using defaults:', err);
        setBrands([
          { id: 6, name: 'FABER' },
          { id: 5, name: 'Bajaj' },
          { id: 1, name: 'Samsung' },
          { id: 2, name: 'Apple' },
          { id: 3, name: 'HUL' },
          { id: 4, name: 'Dabur' },
          { id: 7, name: 'ITC' },
        ]);
      }
    };
    fetchBrands();
  }, []);

  const handleCreate = async () => {
    if (!newBrand.brandName.trim()) {
      toast.error('Brand Name is required');
      return;
    }
    try {
      const payload = {
        brandName: newBrand.brandName.trim(),
        description: newBrand.description.trim() || null,
        logoUrl: newBrand.logoUrl.trim() || null,
        email: newBrand.email.trim() || null,
        ccEmail: newBrand.ccEmail.trim() || null
      };
      const response = await axiosInstance.post('/prod/brands', payload);
      const created = response.data;
      const mapped = { id: created.brandId, name: created.brandName };
      setBrands((prev) => [...prev, mapped]);
      onBrandChange(String(created.brandId));
      setNewBrand({ brandName: '', description: '', logoUrl: '', email: '', ccEmail: '' });
      setShowCreate(false);
      toast.success('Brand created successfully');
    } catch (err: any) {
      console.error('Failed to create Brand:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to create Brand');
    }
  };

  return (
    <Panel title={<>Brand <span className="text-red-500 font-bold">*</span></>}>
      <div className="flex gap-2">
        <SearchSelect
          value={brandId}
          onChange={onBrandChange}
          items={brands}
          getLabel={(item) => item.name || (item as any).brandName || (item as any).brand_name || ''}
          getSearchString={(item) => item.name || (item as any).brandName || (item as any).brand_name || ''}
          getId={(item) => String(item.id ?? (item as any).brandId ?? (item as any).brand_id ?? '')}
          placeholder="Select Brand"
        />
        <button type="button" onClick={() => setShowCreate(true)} className="flex items-center justify-center p-2 h-9 w-9 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex-shrink-0">
          <Plus size={16} />
        </button>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Add Brand</span>
              <button type="button" onClick={() => setShowCreate(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><X size={14} /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Brand Name *</label>
                <input
                  type="text"
                  value={newBrand.brandName}
                  onChange={(e) => setNewBrand({ ...newBrand, brandName: e.target.value })}
                  placeholder="Brand Name"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Description</label>
                <input
                  type="text"
                  value={newBrand.description}
                  onChange={(e) => setNewBrand({ ...newBrand, description: e.target.value })}
                  placeholder="Description"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Logo URL</label>
                <input
                  type="text"
                  value={newBrand.logoUrl}
                  onChange={(e) => setNewBrand({ ...newBrand, logoUrl: e.target.value })}
                  placeholder="e.g. lakeeshop.com"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Email</label>
                <input
                  type="email"
                  value={newBrand.email}
                  onChange={(e) => setNewBrand({ ...newBrand, email: e.target.value })}
                  placeholder="e.g. brand@gmail.com"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">CC Email</label>
                <input
                  type="email"
                  value={newBrand.ccEmail}
                  onChange={(e) => setNewBrand({ ...newBrand, ccEmail: e.target.value })}
                  placeholder="e.g. brand-cc@gmail.com"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all"
                />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">Cancel</button>
              <button type="button" onClick={handleCreate} className="px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

export function ProductTypeBox({ productTypeId, onProductTypeChange }: { productTypeId: string; onProductTypeChange: (id: string) => void }) {
  const [productTypes, setProductTypes] = useState<{ id: number; name: string }[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newType, setNewType] = useState({
    code: '',
    displayName: '',
    namingTemplate: '{brand} {model_name} {capacity} {color}'
  });



  useEffect(() => {
    const fetchProductTypes = async () => {
      try {
        const response = await axiosInstance.get('/prod/types', {
          headers: { 'accept': 'application/x-ndjson' }
        });
        const parsed = parseNdjson(response.data);
        setProductTypes(parsed.map((t: any) => ({ id: t.productTypeId, name: t.displayName })));
      } catch (err) {
        console.warn('Failed to load product types from API, using defaults:', err);
        setProductTypes([
          { id: 4, name: 'Kitchen Appliances' },
          { id: 1, name: 'Smart Phone2Test' },
          { id: 2, name: 'Simple Product' },
          { id: 3, name: 'Laptops' },
          { id: 5, name: 'Accessories' },
        ]);
      }
    };
    fetchProductTypes();
  }, []);

  const handleCreate = async () => {
    if (!newType.displayName.trim()) {
      toast.error('Product Type Name is required');
      return;
    }
    if (!newType.code.trim()) {
      toast.error('Type Code is required');
      return;
    }
    try {
      const payload = {
        code: newType.code.trim(),
        displayName: newType.displayName.trim(),
        namingTemplate: newType.namingTemplate.trim() || null
      };
      const response = await axiosInstance.post('/prod/types', payload);
      const created = response.data;
      const mapped = { id: created.productTypeId, name: created.displayName };
      setProductTypes((prev) => [...prev, mapped]);
      onProductTypeChange(String(created.productTypeId));
      setNewType({ code: '', displayName: '', namingTemplate: '{brand} {model_name} {capacity} {color}' });
      setShowCreate(false);
      toast.success('Product Type created successfully');
    } catch (err: any) {
      console.error('Failed to create Product Type:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to create Product Type');
    }
  };

  return (
    <Panel title={<>Product Type <span className="text-red-500 font-bold">*</span></>}>
      <div className="flex gap-2">
        <SearchSelect
          value={productTypeId}
          onChange={onProductTypeChange}
          items={productTypes}
          getLabel={(item) => item.name || (item as any).displayName || (item as any).productTypeName || ''}
          getSearchString={(item) => `${item.name || (item as any).displayName || (item as any).productTypeName || ''} ${(item as any).code || ''}`}
          getId={(item) => String(item.id ?? (item as any).productTypeId ?? (item as any).product_type_id ?? '')}
          placeholder="Select Product Type"
        />
        <button type="button" onClick={() => setShowCreate(true)} className="flex items-center justify-center p-2 h-9 w-9 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex-shrink-0">
          <Plus size={16} />
        </button>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Add Product Type</span>
              <button type="button" onClick={() => setShowCreate(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><X size={14} /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Product Type Name *</label>
                <input
                  type="text"
                  value={newType.displayName}
                  onChange={(e) => {
                    const name = e.target.value;
                    const code = name.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
                    setNewType({ ...newType, displayName: name, code });
                  }}
                  placeholder="Product Type Name (e.g. Smart Phone)"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Type Code *</label>
                <input
                  type="text"
                  value={newType.code}
                  onChange={(e) => setNewType({ ...newType, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]+/g, '_') })}
                  placeholder="e.g. PHONE1"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Naming Template</label>
                <input
                  type="text"
                  value={newType.namingTemplate}
                  onChange={(e) => setNewType({ ...newType, namingTemplate: e.target.value })}
                  placeholder="e.g. {brand} {model_name} {capacity} {color}"
                  className="w-full h-9 px-3 text-sm bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-300 hover:border-slate-400 dark:border-slate-700/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 transition-all"
                />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">Cancel</button>
              <button type="button" onClick={handleCreate} className="px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
