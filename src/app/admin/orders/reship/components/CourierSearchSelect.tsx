'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Truck, X, ChevronDown, Check, Loader2 } from 'lucide-react';
import { ServiceableCourierItem } from '@/services/orderExceptions.service';

interface CourierSearchSelectProps {
  label?: string;
  couriers: ServiceableCourierItem[];
  selectedId: number | '';
  onSelect: (courier: ServiceableCourierItem | null) => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  shipModeBadge?: string | null;
  pincodeInfo?: string;
}

export function CourierSearchSelect({
  label = 'Courier Partner',
  couriers,
  selectedId,
  onSelect,
  loading = false,
  disabled = false,
  placeholder = '-- Select / Search Courier Partner --',
  shipModeBadge,
  pincodeInfo,
}: CourierSearchSelectProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Find currently selected courier item
  const selectedCourier = useMemo(() => {
    if (!selectedId) return null;
    return couriers.find((c) => c.id === selectedId) || null;
  }, [couriers, selectedId]);

  // Filter couriers by search query
  const filteredCouriers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return couriers;
    return couriers.filter((c) => {
      const name = (c.courierName || '').toLowerCase();
      const code = (c.courierCode || '').toLowerCase();
      return name.includes(q) || code.includes(q);
    });
  }, [couriers, searchQuery]);

  // Click outside to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const handleSelect = (courier: ServiceableCourierItem | null) => {
    onSelect(courier);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(null);
  };

  return (
    <div className="space-y-1 relative" ref={dropdownRef}>
      {/* Label with mode badge & pincode info */}
      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
        <label className="flex items-center gap-1.5">
          <span>{label}</span>
          <span className="text-slate-400 font-normal">(Optional)</span>
          {shipModeBadge && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md font-extrabold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
              {shipModeBadge}
            </span>
          )}
        </label>
        {pincodeInfo && (
          <span className="text-[10px] text-slate-400 font-normal font-mono">
            PIN: {pincodeInfo}
          </span>
        )}
      </div>

      {/* Main Select Button / Trigger */}
      <div
        onClick={() => {
          if (!disabled) setIsOpen(!isOpen);
        }}
        className={`w-full min-h-[42px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-all ${
          disabled
            ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-700'
            : isOpen
            ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white dark:bg-slate-900'
            : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-center gap-2 truncate flex-1">
          <Truck size={14} className="text-slate-400 shrink-0" />
          {loading ? (
            <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
              <Loader2 size={13} className="animate-spin" />
              <span className="text-[11px]">Loading serviceable couriers...</span>
            </div>
          ) : selectedCourier ? (
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-slate-900 dark:text-white font-bold truncate">
                {selectedCourier.courierName}
              </span>
              {selectedCourier.courierCode && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                  {selectedCourier.courierCode}
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-400 font-normal truncate">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedCourier && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Clear courier selection"
            >
              <X size={12} />
            </button>
          )}
          <ChevronDown
            size={14}
            className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </div>
      </div>

      {/* Floating Dropdown List with Search */}
      {isOpen && !disabled && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Search Header */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type courier name or code to search..."
                className="w-full text-xs font-semibold pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Couriers List */}
          <div className="max-h-56 overflow-y-auto p-1 divide-y divide-slate-100/60 dark:divide-slate-800/60 scrollbar-thin">
            {/* Clear option */}
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className="w-full px-3 py-2 text-left text-xs font-medium rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span>-- None / Select Courier --</span>
              {!selectedId && <Check size={13} className="text-blue-600 dark:text-blue-400" />}
            </button>

            {filteredCouriers.length > 0 ? (
              filteredCouriers.map((c) => {
                const isSelected = selectedId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className={`w-full px-3 py-2 text-left rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{c.courierName}</span>
                        {c.status === false && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 shrink-0">
                            Inactive
                          </span>
                        )}
                      </div>
                      {c.courierCode && (
                        <span className="text-[10px] text-slate-400 font-mono truncate">
                          Code: {c.courierCode} (ID: {c.id})
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <Check size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </button>
                );
              })
            ) : (
              <div className="py-4 text-center text-xs text-slate-400">
                {searchQuery
                  ? `No couriers match "${searchQuery}"`
                  : couriers.length === 0
                  ? 'No serviceable couriers found for this pincode & mode'
                  : 'No results'}
              </div>
            )}
          </div>

          {/* Footer note */}
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
            <span>{filteredCouriers.length} of {couriers.length} couriers</span>
            <span>GET /courier/serviceable-couriers</span>
          </div>
        </div>
      )}
    </div>
  );
}
