'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, Building2, X, Loader2 } from 'lucide-react';

export interface ClientOption {
  id: number;
  clientName: string;
  clientCode?: string;
}

interface SearchableClientSelectProps {
  clients: ClientOption[];
  selectedClientId: number | string | null;
  onChange: (id: number | string | null) => void;
  loading?: boolean;
}

export default function SearchableClientSelect({
  clients,
  selectedClientId,
  onChange,
  loading = false,
}: SearchableClientSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Autofocus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  const selectedClient = useMemo(() => {
    if (selectedClientId === null || selectedClientId === '' || selectedClientId === 'ALL') {
      return null;
    }
    return clients.find((c) => String(c.id) === String(selectedClientId)) || null;
  }, [clients, selectedClientId]);

  const filteredClients = useMemo(() => {
    if (!searchQuery.trim()) return clients;
    const q = searchQuery.toLowerCase().trim();
    return clients.filter(
      (c) =>
        c.clientName.toLowerCase().includes(q) ||
        (c.clientCode && c.clientCode.toLowerCase().includes(q)) ||
        String(c.id).includes(q)
    );
  }, [clients, searchQuery]);

  return (
    <div className="relative w-full sm:w-64" ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-blue-400 dark:hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all shadow-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Building2 size={13} className="text-slate-400 shrink-0" />
          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
            {loading ? (
              <span className="flex items-center gap-1.5 text-slate-400">
                <Loader2 size={12} className="animate-spin" /> Loading clients...
              </span>
            ) : selectedClient ? (
              `${selectedClient.clientName}${selectedClient.clientCode ? ` (${selectedClient.clientCode})` : ''}`
            ) : (
              'All Clients (No Filter)'
            )}
          </span>
        </div>
        <ChevronDown
          size={13}
          className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute left-0 mt-1.5 w-72 sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in-50 zoom-in-95 duration-100">
          
          {/* Search Input */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search client name or code..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Client List */}
          <div className="max-h-60 overflow-y-auto p-1 divide-y divide-slate-100 dark:divide-slate-800/60">
            {/* "All Clients" Option */}
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-colors ${
                selectedClientId === null || selectedClientId === '' || selectedClientId === 'ALL'
                  ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
              }`}
            >
              <div className="flex items-center gap-2">
                <Building2 size={13} className="text-slate-400" />
                <span>All Clients (No Filter)</span>
              </div>
              {(selectedClientId === null || selectedClientId === '' || selectedClientId === 'ALL') && (
                <Check size={13} className="text-blue-600 dark:text-blue-400" />
              )}
            </button>

            {/* Filtered Clients */}
            {filteredClients.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No clients match &quot;{searchQuery}&quot;
              </div>
            ) : (
              filteredClients.map((client) => {
                const isSelected = String(client.id) === String(selectedClientId);
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => {
                      onChange(client.id);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                    }`}
                  >
                    <div className="flex flex-col items-start truncate pr-2 text-left">
                      <span className="truncate">{client.clientName}</span>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span>ID: {client.id}</span>
                        {client.clientCode && (
                          <span className="px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                            {client.clientCode}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <Check size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer showing count */}
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 text-[10px] text-slate-400 border-t border-slate-100 dark:border-slate-800 flex justify-between">
            <span>{filteredClients.length} clients</span>
            {selectedClient && <span>Selected: ID {selectedClient.id}</span>}
          </div>

        </div>
      )}
    </div>
  );
}
