'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2, Package, X, Check, RefreshCw } from 'lucide-react';
import { singleOrderService, CatalogProduct } from '@/services/singleOrder.service';

interface ProductSearchSelectProps {
  label: string;
  selectedProductId: number | null;
  selectedProductName?: string;
  selectedProductSku?: string;
  onSelect: (product: { id: number; name: string; sku: string }) => void;
  onClear?: () => void;
  placeholder?: string;
  required?: boolean;
  helpText?: string;
  badgeText?: string;
}

export function ProductSearchSelect({
  label,
  selectedProductId,
  selectedProductName = '',
  selectedProductSku = '',
  onSelect,
  onClear,
  placeholder = 'Type product name or SKU to search...',
  required = false,
  helpText,
  badgeText,
}: ProductSearchSelectProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [results, setResults] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Sync display text when selected product changes from parent
  useEffect(() => {
    if (selectedProductName) {
      setSearchQuery(selectedProductName);
    } else if (selectedProductSku) {
      setSearchQuery(selectedProductSku);
    } else if (!selectedProductId) {
      setSearchQuery('');
    }
  }, [selectedProductId, selectedProductName, selectedProductSku]);

  // Click outside listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced search (minimum 3 characters)
  useEffect(() => {
    if (!isOpen) return;
    const q = searchQuery.trim();
    if (!q || q.length < 3) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await singleOrderService.searchCatalogProducts(q);
        setResults(data || []);
      } catch (err) {
        console.error('Failed to search products:', err);
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, isOpen]);

  const handleSelectProduct = (product: CatalogProduct) => {
    const pName = product.baseProductName || product.defaultSku || 'Product';
    const pSku = product.defaultSku || '';
    setSearchQuery(pName);
    onSelect({
      id: product.id,
      name: pName,
      sku: pSku,
    });
    setIsOpen(false);
  };

  const handleClear = () => {
    setSearchQuery('');
    setResults([]);
    if (onClear) {
      onClear();
    }
  };

  return (
    <div className="space-y-1 relative" ref={dropdownRef}>
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          {label} {required && <span className="text-rose-500 font-extrabold">*</span>}
        </label>
        {badgeText && (
          <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/80 px-2 py-0.5 rounded-md">
            {badgeText}
          </span>
        )}
      </div>

      <div className="relative flex items-center">
        <span className="absolute left-3 text-slate-400 pointer-events-none">
          {loading ? <Loader2 size={14} className="animate-spin text-blue-500" /> : <Search size={14} />}
        </span>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className="w-full text-xs font-semibold pl-9 pr-8 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-h-[38px]"
        />

        {searchQuery && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
            title="Clear product selection"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {helpText && <p className="text-[10px] text-slate-400">{helpText}</p>}

      {/* Dropdown Results Popup */}
      {isOpen && (
        <div className="absolute left-0 top-full z-50 mt-1 w-full max-h-60 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin animate-in fade-in zoom-in-95 duration-100">
          {loading ? (
            <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin text-blue-500" />
              <span>Searching products catalog...</span>
            </div>
          ) : results.length > 0 ? (
            results.map((product) => {
              const isSelected = selectedProductId === product.id;
              return (
                <div
                  key={product.id}
                  onClick={() => handleSelectProduct(product)}
                  className={`p-2.5 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors cursor-pointer flex items-center justify-between text-xs ${
                    isSelected ? 'bg-blue-50 dark:bg-blue-950/60 font-bold' : ''
                  }`}
                >
                  <div className="space-y-0.5 max-w-[85%]">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {product.baseProductName || product.defaultSku || 'Product'}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      <span>SKU: {product.defaultSku || 'N/A'}</span>
                      {product.sellingPrice !== undefined && (
                        <>
                          <span>•</span>
                          <span>₹{product.sellingPrice}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {isSelected && <Check size={14} className="text-blue-600 shrink-0" />}
                </div>
              );
            })
          ) : searchQuery.trim().length >= 3 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              No products found matching &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : searchQuery.trim().length > 0 ? (
            <div className="p-4 text-center text-xs text-amber-600 dark:text-amber-400">
              Type at least 3 characters to search products ({searchQuery.trim().length}/3).
            </div>
          ) : (
            <div className="p-4 text-center text-xs text-slate-400">
              Type at least 3 characters to search product catalog...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
