'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, X, Building2 } from 'lucide-react';
import { ClientItem } from '@/services/singleOrder.service';

export interface ClientSearchDropdownProps {
  clients: ClientItem[];
  selectedClientId: string; // 'ALL' or client id as string
  onSelectClient: (clientId: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export default function ClientSearchDropdown({
  clients,
  selectedClientId,
  onSelectClient,
  placeholder = 'All Clients',
  className = '',
  disabled = false,
}: ClientSearchDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Identify currently selected client
  const selectedClient = useMemo(() => {
    if (!selectedClientId || selectedClientId === 'ALL') return null;
    return clients.find((c) => String(c.id) === String(selectedClientId)) || null;
  }, [clients, selectedClientId]);

  // Filtered options: includes "ALL" as index 0, followed by filtered clients
  const filteredClients = useMemo(() => {
    if (!searchQuery.trim()) return clients;
    const q = searchQuery.toLowerCase().trim();
    return clients.filter(
      (c) => c.clientName?.toLowerCase().includes(q) || c.clientCode?.toLowerCase().includes(q)
    );
  }, [clients, searchQuery]);

  // Combined selectable list for keyboard navigation
  const selectableItems = useMemo(() => {
    const list: Array<{ id: string; label: string; code?: string; isAll: boolean }> = [
      { id: 'ALL', label: placeholder, isAll: true },
    ];
    filteredClients.forEach((c) => {
      list.push({
        id: String(c.id),
        label: c.clientName || c.clientCode,
        code: c.clientCode,
        isAll: false,
      });
    });
    return list;
  }, [filteredClients, placeholder]);

  // Focus search input when opened
  useEffect(() => {
    if (isOpen) {
      setHighlightedIndex(0);
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  // Close when clicked outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < selectableItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : selectableItems.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = selectableItems[highlightedIndex];
      if (target) {
        onSelectClient(target.id);
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  // Ensure highlighted element is visible in scroll area
  useEffect(() => {
    if (isOpen && listRef.current) {
      const activeEl = listRef.current.querySelector<HTMLElement>(
        `[data-index="${highlightedIndex}"]`
      );
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  return (
    <div
      ref={containerRef}
      className={`relative inline-block ${className}`}
      onKeyDown={handleKeyDown}
    >
      {/* Trigger Button */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between gap-2 cursor-pointer select-none transition-all ${
          isOpen
            ? 'border-blue-500 ring-2 ring-blue-500/20'
            : 'hover:border-slate-300 dark:hover:border-slate-700'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        title={
          selectedClient
            ? `${selectedClient.clientName} (${selectedClient.clientCode})`
            : placeholder
        }
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Building2 size={13} className="text-slate-400 shrink-0" />
          <span className="truncate max-w-[140px] sm:max-w-[180px] font-medium text-slate-700 dark:text-slate-200">
            {selectedClient ? selectedClient.clientName : placeholder}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedClient && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectClient('ALL');
                setIsOpen(false);
              }}
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
              title="Clear selection"
            >
              <X size={12} />
            </button>
          )}
          <ChevronDown
            size={13}
            className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </div>
      </div>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute z-50 left-0 top-full mt-1.5 w-72 max-w-[90vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2 flex flex-col space-y-1.5 animate-in fade-in zoom-in-95 duration-100">
          {/* Search Input Box */}
          <div className="relative shrink-0">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              placeholder="Search by client name or code..."
              className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setHighlightedIndex(0);
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* List of Clients */}
          <div
            ref={listRef}
            className="max-h-60 overflow-y-auto space-y-0.5 custom-scrollbar pr-0.5"
          >
            {selectableItems.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                No clients match &ldquo;{searchQuery}&rdquo;
              </div>
            ) : (
              selectableItems.map((item, idx) => {
                const isSelected =
                  item.id === selectedClientId ||
                  (item.isAll && (!selectedClientId || selectedClientId === 'ALL'));
                const isHighlighted = idx === highlightedIndex;

                return (
                  <button
                    key={item.id}
                    data-index={idx}
                    type="button"
                    onClick={() => {
                      onSelectClient(item.id);
                      setIsOpen(false);
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                        : isHighlighted
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{item.label}</span>
                      {item.code && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                          {item.code}
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <Check size={13} className="shrink-0 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
