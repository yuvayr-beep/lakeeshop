'use client';
import React, { useState } from 'react';
import { ArrowUp, ArrowDown, ArrowUpDown, Edit2, Eye, EyeOff, ChevronLeft, ChevronRight, X, Image as ImageIcon } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import { Product } from '../data/mockProducts';
import StockBreakdownModal from '../../components/StockBreakdownModal';

export interface HierarchicalStockItem {
  productId: number;
  productCode?: string;
  productName?: string;
  relationRole?: string;
  availableQty: number;
}

export interface HierarchicalStockBreakdownDto {
  productId: number;
  productCode?: string;
  productName?: string;
  relationRole?: string;
  individualQty: number;
  totalQty: number;
  breakdown?: HierarchicalStockItem[];
}

interface ProductTableProps {
  products: Product[];
  allProducts: Product[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  sortCol: keyof Product;
  sortDir: 'asc' | 'desc';
  onSort: (col: keyof Product) => void;
  onEdit?: (p: Product) => void;
  onView?: (p: Product) => void;
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  onPageChange: (p: number) => void;
  onPerPageChange: (n: number) => void;
  stockMap?: Record<string | number, number>;
  stockBreakdownMap?: Record<string | number, HierarchicalStockBreakdownDto>;
  showAllActive?: boolean;
}

const statusConfig: Record<string, { label: string; variant: 'success' | 'warning' | 'muted' | 'danger' }> = {
  ACTIVE: { label: 'Active', variant: 'success' },
  active: { label: 'Active', variant: 'success' },
  BLOCKED: { label: 'Blocked', variant: 'danger' },
  inactive: { label: 'Inactive', variant: 'warning' },
  TEMP_BLOCKED: { label: 'Temporary Blocked', variant: 'warning' },
  discontinued: { label: 'Discontinued', variant: 'muted' },
};

const offlineStatusConfig: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'muted' }> = {
  ONLINE: { label: 'Online', variant: 'success' },
  OFFLINE: { label: 'Offline', variant: 'danger' },
  TEMP_OFFLINE: { label: 'Temporary Offline', variant: 'warning' },
};

function SortIcon({ col, sortCol, sortDir }: { col: string; sortCol: string; sortDir: 'asc' | 'desc' }) {
  if (col !== sortCol) return <ArrowUpDown size={11} className="text-black dark:text-slate-400 ml-1" />;
  return sortDir === 'asc'
    ? <ArrowUp size={11} className="text-blue-600 ml-1" />
    : <ArrowDown size={11} className="text-blue-600 ml-1" />;
}

const PER_PAGE_OPTIONS = [10, 20, 25, 50, 100];

interface ImageCarouselModalProps {
  images: Product['images'];
  productName: string;
  open: boolean;
  onClose: () => void;
}

function ImageCarouselModal({ images, productName, open, onClose }: ImageCarouselModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);

  if (!open) return null;

  const current = images[currentIndex];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700/60">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-white truncate pr-4">{productName}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex-shrink-0">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center overflow-hidden min-h-[280px] relative">
          <img
            src={current.url}
            alt={current.alt}
            className="max-w-full max-h-full object-contain"
          />
          {images.length > 1 && (
            <>
              <button
                onClick={() => setCurrentIndex((i) => (i - 1 + images.length) % images.length)}
                className="absolute left-2 p-2 rounded-full bg-white/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 shadow-sm"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => setCurrentIndex((i) => (i + 1) % images.length)}
                className="absolute right-2 p-2 rounded-full bg-white/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 shadow-sm"
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-700/60">
            <p className="text-[10px] text-slate-400 text-center mb-2">{currentIndex + 1} of {images.length}</p>
            <div className="flex gap-2 justify-center overflow-x-auto">
              {images.map((img, idx) => (
                <button
                  key={`thumb-${idx}`}
                  onClick={() => setCurrentIndex(idx)}
                  className={`flex-shrink-0 w-14 h-14 rounded-lg border-2 overflow-hidden transition-colors ${idx === currentIndex ? 'border-blue-500' : 'border-slate-200 dark:border-slate-700'
                    }`}
                >
                  <img src={img.url} alt={img.alt} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProductTable({
  products, allProducts, selectedIds, onSelectionChange,
  sortCol, sortDir, onSort, onEdit, onView,
  page, perPage, total, totalPages, onPageChange, onPerPageChange, stockMap, stockBreakdownMap, showAllActive = false,
}: ProductTableProps) {
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedStockBreakdownProduct, setSelectedStockBreakdownProduct] = useState<Product | null>(null);

  const allPageIds = products.map((p) => p.id);
  const allSelected = allPageIds.length > 0 && allPageIds.every((id) => selectedIds.includes(id));
  const someSelected = allPageIds.some((id) => selectedIds.includes(id));

  const toggleAll = () => {
    if (allSelected) {
      onSelectionChange(selectedIds.filter((id) => !allPageIds.includes(id)));
    } else {
      onSelectionChange([...new Set([...selectedIds, ...allPageIds])]);
    }
  };

  const toggleOne = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((s) => s !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const cols: { key: keyof Product; label: string; sortable?: boolean }[] = [
    { key: 'isCombo', label: '', sortable: false },
    { key: 'id', label: 'Image', sortable: false },
    { key: 'sku', label: 'SKU', sortable: true },
    { key: 'name', label: 'Product Name', sortable: true },
    { key: 'stockQty', label: 'Avl Stock', sortable: true },
    // { key: 'category', label: 'Category', sortable: true },
    { key: 'brand', label: 'Brand', sortable: true },
    { key: 'productTypeName', label: 'Product Type', sortable: true },
    { key: 'modelName', label: 'Model', sortable: true },
    // { key: 'taxSlab', label: 'Tax', sortable: true },
    { key: 'createdAt', label: 'Created At', sortable: true },
    { key: 'productStatusCode', label: 'Status', sortable: true },
    { key: 'offlineStatusCode', label: 'Offline', sortable: true },
  ];

  const start = total === 0 ? 0 : showAllActive ? 1 : (page - 1) * perPage + 1;
  const end = showAllActive ? total : Math.min(page * perPage, total);

  const pageNumbers: (number | string)[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (page > 3) pageNumbers.push('...');
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pageNumbers.push(i);
    if (page < totalPages - 2) pageNumbers.push('...');
    pageNumbers.push(totalPages);
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 rounded-xl overflow-hidden shadow-xs">
      <div className="flex-1 overflow-auto scrollbar-thin relative min-h-0">
        <table className="w-full text-sm min-w-[1200px] border-separate border-spacing-0">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 shadow-2xs">
            <tr>
              <th className="sticky top-0 z-10 px-3 py-3 w-10 bg-slate-50 dark:bg-slate-800 border-b-2 border-slate-200 dark:border-slate-700/80">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                  onChange={toggleAll}
                  className="w-4 h-4 rounded border-slate-300 accent-blue-600 cursor-pointer"
                />
              </th>
              {cols.map((col) => (
                <th
                  key={`th-${col.key}-${col.label}`}
                  className={`sticky top-0 z-10 px-3 py-3 text-xs font-600 text-black dark:text-slate-400 whitespace-nowrap bg-slate-50 dark:bg-slate-800 border-b-2 border-slate-200 dark:border-slate-700/80 ${col.key === 'stockQty' ? 'text-center' : 'text-left'
                    } ${col.key === 'isCombo' ? 'w-10' : ''
                    } ${col.sortable ? 'cursor-pointer hover:text-black/80 dark:hover:text-slate-200 select-none' : ''
                    }`}
                  onClick={() => col.sortable && onSort(col.key)}
                >
                  <span className={`inline-flex items-center gap-0.5 ${col.key === 'stockQty' ? 'justify-center' : ''}`}>
                    {col.label}
                    {col.sortable && <SortIcon col={col.key} sortCol={sortCol} sortDir={sortDir} />}
                  </span>
                </th>
              ))}
              <th className="sticky top-0 z-10 px-3 py-3 text-xs font-600 text-black dark:text-slate-400 text-center w-20 bg-slate-50 dark:bg-slate-800 border-b-2 border-slate-200 dark:border-slate-700/80">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p, i) => {
              const isSelected = selectedIds.includes(p.id);
              return (
                <tr
                  key={p.id}
                  className={`border-b border-slate-100 dark:border-slate-800 last:border-0 transition-colors group ${isSelected
                    ? 'bg-blue-50 dark:bg-blue-900/10'
                    : i % 2 === 0
                      ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40' : 'bg-slate-50/50 dark:bg-slate-800/20 hover:bg-slate-100 dark:hover:bg-slate-800/40'
                    }`}
                >
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleOne(p.id)}
                      className="w-4 h-4 rounded border-slate-300 accent-blue-600 cursor-pointer"
                    />
                  </td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    {p.isCombo ? (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-orange-600 dark:bg-orange-700 text-white font-bold text-xs shadow-sm hover:scale-105 transition-transform select-none" title="Combo Product">
                        C
                      </span>
                    ) : (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-600 dark:bg-emerald-700 text-white font-bold text-xs shadow-sm hover:scale-105 transition-transform select-none" title="Single Product">
                        P
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    {p.images && p.images.length > 0 ? (
                      <button
                        onClick={() => {
                          setSelectedProduct(p);
                          setImageModalOpen(true);
                        }}
                        className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-400 overflow-hidden transition-colors"
                        title="View images"
                      >
                        <img src={p.images[0].url} alt={p.images[0].alt} className="w-full h-full object-cover" />
                      </button>
                    ) : (
                      <div className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400">
                        <ImageIcon size={14} />
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-blue-600 dark:text-blue-400 font-semibold whitespace-nowrap border-b border-slate-100 dark:border-slate-800">{p.sku}</td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="min-w-[280px]">
                      <p className="text-xs font-semibold text-black dark:text-slate-200 leading-snug break-words">{p.name}</p>
                      {p.hsnCode && <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">HSN: {p.hsnCode}</p>}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs whitespace-nowrap text-center border-b border-slate-100 dark:border-slate-800">
                    {(stockMap && stockMap[p.id] === undefined && (!stockBreakdownMap || !stockBreakdownMap[p.id])) ? (
                      <span className="text-xs text-slate-400 animate-pulse font-mono">...</span>
                    ) : (
                      (() => {
                        const breakdown = stockBreakdownMap?.[p.id];
                        const count = breakdown ? breakdown.totalQty : (stockMap && stockMap[p.id] !== undefined ? stockMap[p.id] : (p.stockQty ?? 0));
                        const indQty = breakdown ? breakdown.individualQty : count;
                        const role = breakdown?.relationRole;
                        const items = breakdown?.breakdown || [];

                        const tooltipLines = [];
                        if (breakdown) {
                          tooltipLines.push(`Role: ${role || 'N/A'}`);
                          tooltipLines.push(`Individual Qty: ${indQty}`);
                          tooltipLines.push(`Total Qty: ${count}`);
                          if (items.length > 0) {
                            tooltipLines.push('Breakdown:');
                            items.forEach((it: HierarchicalStockItem) => {
                              tooltipLines.push(` - ${it.productName || it.productCode || it.productId} (${it.relationRole || 'ITEM'}): ${it.availableQty}`);
                            });
                          }
                        } else {
                          tooltipLines.push(`Stock: ${count}`);
                        }

                        return (
                          <div 
                            onClick={() => setSelectedStockBreakdownProduct(p)}
                            className="flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:scale-105 transition-transform group/stock" 
                            title={tooltipLines.join('\n') + '\nClick to view full stock breakdown'}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Available Stock" />
                              <span className={`font-bold tabular-nums text-sm ${count === 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-200'}`}>
                                {count}
                              </span>
                              {role && role !== 'INDEPENDENT' && (
                                <span className={`px-1.5 py-0.5 text-[9px] font-black rounded uppercase tracking-wider ${
                                  role === 'PARENT' 
                                    ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800' 
                                    : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                }`}>
                                  {role}
                                </span>
                              )}
                            </div>
                            {breakdown && (indQty !== count || role === 'PARENT') && (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                Indiv: {indQty}
                              </span>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </td>
                  {/* <td className="px-3 py-3 text-xs text-black dark:text-slate-400 whitespace-nowrap">{p.category}</td> */}
                  <td className="px-3 py-3 text-xs text-black dark:text-slate-400 whitespace-nowrap border-b border-slate-100 dark:border-slate-800">{p.brand}</td>
                  <td className="px-3 py-3 text-xs text-black dark:text-slate-400 whitespace-nowrap border-b border-slate-100 dark:border-slate-800">{p.productTypeName}</td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="max-w-[140px]">
                      <p className="text-xs font-medium text-black dark:text-slate-200 truncate">{p.modelName}</p>
                      <p className="text-[10px] text-black dark:text-slate-400 truncate">{p.modelNumber}</p>
                    </div>
                  </td>
                  {/* <td className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">{p.taxSlab}</td> */}
                  <td className="px-3 py-3 whitespace-nowrap border-b border-slate-100 dark:border-slate-800">
                    {(() => {
                      if (!p.createdAt) {
                        return <span className="text-xs text-slate-400 dark:text-slate-500">-</span>;
                      }
                      const d = new Date(p.createdAt);
                      if (isNaN(d.getTime())) {
                        return (
                          <span className="text-xs font-mono text-black dark:text-slate-300">
                            {p.createdAt.replace('T', ' ').split('.')[0]}
                          </span>
                        );
                      }
                      const datePart = d.toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      });
                      const timePart = d.toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: true,
                      });
                      return (
                        <div className="leading-tight tabular-nums">
                          <p className="text-xs font-medium text-black dark:text-slate-200">{datePart}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase">{timePart}</p>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    {(() => {
                      const statusCode = p.productStatusCode || (p.status === 'active' ? 'ACTIVE' : 'BLOCKED');
                      const statusInfo = statusConfig[statusCode] || { label: statusCode, variant: 'muted' };
                      const labelParts = statusInfo.label.split(' ');
                      return (
                        <Badge variant={statusInfo.variant} size="sm" className="flex-col text-center justify-center items-center py-1">
                          {labelParts.map((part, idx) => (
                            <span key={idx} className="block leading-tight">{part}</span>
                          ))}
                        </Badge>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    {(() => {
                      const offlineCode = p.offlineStatusCode || 'ONLINE';
                      const offlineInfo = offlineStatusConfig[offlineCode] || { label: offlineCode, variant: 'muted' };
                      const labelParts = offlineInfo.label.split(' ');
                      return (
                        <Badge variant={offlineInfo.variant} size="sm" className="flex-col text-center justify-center items-center py-1">
                          {labelParts.map((part, idx) => (
                            <span key={idx} className="block leading-tight">{part}</span>
                          ))}
                        </Badge>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        onClick={() => onView && onView(p)}
                        className="group/btn p-1 rounded-lg text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-colors cursor-pointer"
                        title="View product details (opens in next tab)"
                      >
                        <Eye size={15} className="transition-transform duration-200 ease-out group-hover/btn:scale-125" />
                      </button>
                      {onEdit && (
                        <button
                          onClick={() => onEdit(p)}
                          className="group/btn p-1 rounded-lg text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 transition-colors cursor-pointer"
                          title="Edit product (opens in next tab)"
                        >
                          <Edit2 size={15} className="transition-transform duration-200 ease-out group-hover/btn:scale-125" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedProduct && (
        <ImageCarouselModal
          images={selectedProduct.images}
          productName={selectedProduct.name}
          open={imageModalOpen}
          onClose={() => { setImageModalOpen(false); setSelectedProduct(null); }}
        />
      )}

      {/* Pagination */}
      <div className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-800/30">
        <div className="flex items-center gap-3">
          <span className="text-xs text-black dark:text-slate-400 tabular-nums">
            Showing {start}–{end} of {total} products
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-black dark:text-slate-400">Per page:</span>
            {showAllActive ? (
              <span className="inline-flex items-center h-7 px-2.5 text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-md">
                ALL
              </span>
            ) : (
              <select
                value={perPage}
                onChange={(e) => onPerPageChange(Number(e.target.value))}
                className="h-7 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 text-black dark:text-slate-300"
              >
                {PER_PAGE_OPTIONS.map((opt) => (
                  <option key={`per-page-${opt}`} value={opt}>{opt}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {!showAllActive && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page === 1}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-black dark:text-slate-400 transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            {pageNumbers.map((pn, idx) =>
              typeof pn === 'string' ? (
                <span key={`ellipsis-${idx}`} className="px-1 text-xs text-black dark:text-slate-400">…</span>
              ) : (
                <button
                  key={`page-${pn}`}
                  onClick={() => onPageChange(pn)}
                  className={`w-7 h-7 rounded-lg text-xs font-medium transition-colors ${pn === page
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-black dark:text-slate-400'
                    }`}
                >
                  {pn}
                </button>
              )
            )}
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page === totalPages}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-black dark:text-slate-400 transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      <StockBreakdownModal
        isOpen={!!selectedStockBreakdownProduct}
        onClose={() => setSelectedStockBreakdownProduct(null)}
        breakdown={selectedStockBreakdownProduct ? (stockBreakdownMap?.[selectedStockBreakdownProduct.id] || null) : null}
        productName={selectedStockBreakdownProduct?.name}
        productCode={selectedStockBreakdownProduct?.sku || (selectedStockBreakdownProduct as any)?.defaultSku}
        fallbackQty={selectedStockBreakdownProduct ? (stockMap?.[selectedStockBreakdownProduct.id] ?? selectedStockBreakdownProduct.stockQty ?? 0) : 0}
      />
    </div>
  );
}
