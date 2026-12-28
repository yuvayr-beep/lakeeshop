'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  X, Plus, Trash2, Loader2, FileText, CheckCircle2, AlertTriangle, 
  Layers, Building2, Package, Truck, Compass, ChevronDown, Search,
  Check, Pencil, Lock
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoiceGroup,
  InvoiceGroupDetail,
  ClientItem,
  ClientProgram,
  CourierServiceItem,
  CreateInvoiceGroupPayload,
  EditInvoiceGroupPayload,
} from '@/types/invoiceGroup';
import { invoiceGroupService } from '@/services/invoiceGroup.service';

interface InvoiceGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialGroup?: InvoiceGroup | null;
  clients: ClientItem[];
  courierServices: CourierServiceItem[];
  nextSequenceNo: number;
}

interface DetailFormRow {
  rowKey?: string;
  id?: number;
  clientId: number | '';
  programId: number | '';
  courierServiceId: number | '';
  shipMode: string;
  // Metadata for rendering
  hasProgram?: boolean;
  businessUnitId?: number;
  loadingPrograms?: boolean;
  programsList?: ClientProgram[];
  isLocked?: boolean;
}

// Searchable Dropdown Component (matching product list search-with-dropdown)
const ALL_PROGRAM_OPTION: ClientProgram = {
  id: 0,
  businessUnitId: 0,
  programCode: 'ALL',
  programName: 'All Programs',
};

interface SearchSelectProps<T> {
  value: string | number | '';
  onChange: (value: any) => void;
  items: T[];
  getLabel: (item: T) => string;
  getSearchString: (item: T) => string;
  getId: (item: T) => string | number;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  menuWidthClass?: string;
  showDefaultOption?: boolean;
}

function SearchSelect<T>({
  value,
  onChange,
  items,
  getLabel,
  getSearchString,
  getId,
  placeholder = 'Search...',
  disabled = false,
  loading = false,
  onOpenChange,
  menuWidthClass,
  showDefaultOption = false,
}: SearchSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isOpenRef = useRef(false);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const handleToggle = useCallback(
    (open: boolean) => {
      if (isOpenRef.current === open) return;
      isOpenRef.current = open;
      setIsOpen(open);
      if (open) setSearch('');
      onOpenChange?.(open);
    },
    [onOpenChange]
  );

  // Close dropdown on outside click - only attach listener when THIS dropdown is currently open
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        handleToggle(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, handleToggle]);

  // Determine if dropdown should open upward based on modal scroll viewport space
  useEffect(() => {
    if (isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const scrollParent = containerRef.current.closest('.overflow-y-auto') as HTMLElement | null;

      if (scrollParent) {
        const parentRect = scrollParent.getBoundingClientRect();
        const spaceBelowInModal = parentRect.bottom - rect.bottom;
        const spaceAboveInModal = rect.top - parentRect.top;

        // If space below in modal container is less than 230px and there is more room above
        setOpenUpward(spaceBelowInModal < 230 && spaceAboveInModal > spaceBelowInModal);
      } else {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenUpward(spaceBelow < 230);
      }

      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const selectedItem = items.find((item) => String(getId(item)) === String(value));

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter((item) => getSearchString(item).toLowerCase().includes(q));
  }, [items, search, getSearchString]);

  // Sync highlighted item index whenever search or filtered list changes
  useEffect(() => {
    if (filteredItems.length > 0) {
      const selectedIdx = filteredItems.findIndex(
        (item) => String(getId(item)) === String(value)
      );
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    } else {
      setHighlightedIndex(0);
    }
  }, [filteredItems, value, getId]);

  // Ensure highlighted element is automatically scrolled into view inside the dropdown list
  useEffect(() => {
    if (isOpen && listRef.current) {
      const activeEl = listRef.current.children[highlightedIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < filteredItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : filteredItems.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (filteredItems.length > 0 && highlightedIndex >= 0 && highlightedIndex < filteredItems.length) {
        onChange(getId(filteredItems[highlightedIndex]));
        handleToggle(false);
      }
    } else if (e.key === 'Tab') {
      if (filteredItems.length > 0 && highlightedIndex >= 0 && highlightedIndex < filteredItems.length) {
        onChange(getId(filteredItems[highlightedIndex]));
      }
      handleToggle(false);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleToggle(false);
    }
  };

  return (
    <div className={`relative w-full ${isOpen ? 'z-[50]' : 'z-0'}`} ref={containerRef}>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => {
          if (!disabled && !loading) {
            handleToggle(!isOpen);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!isOpen && !disabled && !loading) {
              handleToggle(true);
            }
          }
        }}
        className={`w-full px-3 py-1.5 text-xs rounded-lg border text-left flex items-center justify-between transition-all outline-none ${
          disabled
            ? 'bg-slate-100 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800 cursor-not-allowed'
            : isOpen
            ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-slate-400'
        }`}
      >
        <span className="truncate pr-2 font-medium" title={selectedItem ? getLabel(selectedItem) : ''}>
          {loading ? (
            <span className="flex items-center gap-1.5 text-slate-400">
              <Loader2 size={12} className="animate-spin text-blue-500" />
              Loading...
            </span>
          ) : selectedItem ? (
            getLabel(selectedItem)
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>
        <ChevronDown size={14} className="text-slate-400 shrink-0" />
      </button>

      {isOpen && !disabled && (
        <div
          className={`absolute left-0 z-[60] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl max-h-56 overflow-hidden flex flex-col animate-in fade-in ${
            menuWidthClass || 'w-full'
          } ${openUpward ? 'bottom-full mb-1' : 'top-full mt-1'}`}
        >
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10 flex items-center gap-1.5">
            <Search size={13} className="text-slate-400 shrink-0 ml-1" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search or filter..."
              className="w-full h-7 px-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 dark:text-slate-200 font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 mr-1 p-0.5 rounded cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div
            ref={listRef}
            className="overflow-y-auto flex-1 max-h-44 py-1 divide-y divide-slate-50 dark:divide-slate-800/60"
          >
            {showDefaultOption && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  handleToggle(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer border-b border-slate-100 dark:border-slate-800/60 ${
                  !value
                    ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 font-medium'
                }`}
              >
                <span>{placeholder}</span>
                {!value && <CheckCircle2 size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />}
              </button>
            )}
            {filteredItems.length > 0 ? (
              filteredItems.map((item, itemIdx) => {
                const idVal = getId(item);
                const isSelected = String(idVal) === String(value);
                const isHighlighted = itemIdx === highlightedIndex;

                return (
                  <button
                    key={String(idVal)}
                    type="button"
                    onMouseEnter={() => setHighlightedIndex(itemIdx)}
                    onClick={() => {
                      onChange(idVal);
                      handleToggle(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isHighlighted
                        ? 'bg-blue-100/90 dark:bg-blue-900/50 text-blue-900 dark:text-blue-100 font-semibold ring-1 ring-blue-400/40'
                        : isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold'
                        : 'text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="truncate pr-2" title={getLabel(item)}>
                      {getLabel(item)}
                    </span>
                    {isSelected && <CheckCircle2 size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">No results found</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function InvoiceGroupModal({
  isOpen,
  onClose,
  onSuccess,
  initialGroup,
  clients,
  courierServices,
  nextSequenceNo,
}: InvoiceGroupModalProps) {
  const isEdit = Boolean(initialGroup?.id);

  // Main Form State
  const [groupName, setGroupName] = useState('');
  const [remarks, setRemarks] = useState('');
  const [sequenceNo, setSequenceNo] = useState<number>(1);

  // Dynamic details array
  const [detailRows, setDetailRows] = useState<DetailFormRow[]>([]);
  const [saving, setSaving] = useState(false);

  // Track active row with an open dropdown to lift its card z-index above all other cards and footer
  const [openDropdownRow, setOpenDropdownRow] = useState<number | null>(null);

  // Programs cache keyed by businessUnitId (using ref so updating cache never re-triggers modal re-initialization)
  const buProgramsCacheRef = useRef<Record<number, ClientProgram[]>>({});

  // Helper to fetch programs for a business unit ID
  const fetchProgramsForBu = useCallback(async (buId: number): Promise<ClientProgram[]> => {
    if (buProgramsCacheRef.current[buId]) return buProgramsCacheRef.current[buId];
    try {
      const progs = await invoiceGroupService.getClientPrograms(buId);
      buProgramsCacheRef.current[buId] = progs;
      return progs;
    } catch (err) {
      console.error(`Failed to load programs for businessUnit ${buId}:`, err);
      return [];
    }
  }, []);

  const createEmptyRow = useCallback((): DetailFormRow => {
    return {
      rowKey: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      clientId: '',
      programId: 0, // Default to 0 (All Programs)
      courierServiceId: '',
      shipMode: '', // Empty initially so first option "-- Select --" shows
      hasProgram: false,
      businessUnitId: undefined,
      loadingPrograms: false,
      programsList: [],
      isLocked: false,
    };
  }, []);

  // Track initialization so active user edits / row additions inside the open modal are never wiped
  const hasInitializedRef = useRef(false);
  const lastGroupIdRef = useRef<number | null | undefined>(undefined);

  // Initialize Modal state when opening or initialGroup changes
  useEffect(() => {
    if (!isOpen) {
      hasInitializedRef.current = false;
      lastGroupIdRef.current = undefined;
      return;
    }

    const currentGroupId = initialGroup?.id ?? null;
    // Prevent re-initialization if the modal is already open and initialized for this group
    if (hasInitializedRef.current && lastGroupIdRef.current === currentGroupId) {
      return;
    }

    hasInitializedRef.current = true;
    lastGroupIdRef.current = currentGroupId;

    if (initialGroup) {
      setGroupName(initialGroup.groupName || '');
      setRemarks(initialGroup.remarks || '');
      setSequenceNo(initialGroup.sequenceNo ?? 1);

      // Pre-fill details
      if (initialGroup.details && initialGroup.details.length > 0) {
        const mappedRows: DetailFormRow[] = initialGroup.details.map((d, i) => {
          const client = clients.find((c) => c.id === d.clientId);
          const bu = client?.businessUnits?.[0];
          const hasProg = Boolean(bu?.hasProgram);

          return {
            rowKey: `existing-${d.id || i}-${Date.now()}`,
            id: d.id,
            clientId: d.clientId,
            programId: d.programId ?? 0,
            courierServiceId: d.courierServiceId,
            shipMode: d.shipMode || 'SURFACE',
            hasProgram: hasProg,
            businessUnitId: bu?.id,
            loadingPrograms: false,
            programsList: bu?.id && buProgramsCacheRef.current[bu.id] ? buProgramsCacheRef.current[bu.id] : [],
            isLocked: true,
          };
        });

        setDetailRows(mappedRows);

        // Fetch programs for rows with business units that aren't loaded yet
        mappedRows.forEach(async (row) => {
          if (row.businessUnitId && (!row.programsList || row.programsList.length === 0)) {
            setDetailRows((prev) =>
              prev.map((r) => (r.rowKey === row.rowKey ? { ...r, loadingPrograms: true } : r))
            );
            const progs = await fetchProgramsForBu(row.businessUnitId);
            setDetailRows((prev) =>
              prev.map((r) =>
                r.rowKey === row.rowKey
                  ? { ...r, loadingPrograms: false, programsList: progs }
                  : r
              )
            );
          }
        });
      } else {
        const emptyRow = createEmptyRow();
        setDetailRows([emptyRow]);
        if (emptyRow.businessUnitId) {
          fetchProgramsForBu(emptyRow.businessUnitId).then((progs) => {
            setDetailRows((prev) =>
              prev.map((r) => (r.rowKey === emptyRow.rowKey ? { ...r, programsList: progs } : r))
            );
          });
        }
      }
    } else {
      // Create mode defaults
      setGroupName('');
      setRemarks('');
      setSequenceNo(nextSequenceNo || 1);
      const emptyRow = createEmptyRow();
      setDetailRows([emptyRow]);
      if (emptyRow.businessUnitId) {
        fetchProgramsForBu(emptyRow.businessUnitId).then((progs) => {
          setDetailRows((prev) =>
            prev.map((r) => (r.rowKey === emptyRow.rowKey ? { ...r, programsList: progs } : r))
          );
        });
      }
    }
    setOpenDropdownRow(null);
  }, [isOpen, initialGroup, clients, nextSequenceNo, fetchProgramsForBu, createEmptyRow]);

  // Filter courier services based on:
  // 1. Selected Ship Mode (SURFACE, DP)
  // 2. Exclude courier services already selected in other mapping rows for the SAME client
  const getFilteredCourierServices = useCallback(
    (shipMode: string, rowIndex?: number, clientId?: number | ''): CourierServiceItem[] => {
      let list = courierServices;
      if (shipMode) {
        const mode = shipMode.toUpperCase().trim();
        if (mode === 'DP') {
          list = list.filter((cs) => {
            const type = (cs.serviceType || '').toUpperCase().trim();
            return type === 'DP' || type === 'AIR';
          });
        } else if (mode === 'SURFACE') {
          list = list.filter((cs) => {
            const type = (cs.serviceType || '').toUpperCase().trim();
            return type === 'SURFACE';
          });
        } else if (mode === 'AIR') {
          list = list.filter((cs) => {
            const type = (cs.serviceType || '').toUpperCase().trim();
            return type === 'AIR' || type === 'DP';
          });
        } else if (mode === 'EXPRESS') {
          list = list.filter((cs) => {
            const type = (cs.serviceType || '').toUpperCase().trim();
            return type === 'EXPRESS' || type === 'AIR';
          });
        } else {
          list = list.filter(
            (cs) => (cs.serviceType || '').toUpperCase().trim() === mode
          );
        }
      }

      // If rowIndex and clientId are provided, remove courier services already mapped to this SAME client in other rows
      if (typeof rowIndex === 'number' && clientId) {
        const alreadySelectedForSameClient = new Set<number>();
        detailRows.forEach((r, i) => {
          if (i !== rowIndex && r.clientId === clientId && r.courierServiceId) {
            alreadySelectedForSameClient.add(Number(r.courierServiceId));
          }
        });

        if (alreadySelectedForSameClient.size > 0) {
          list = list.filter((cs) => !alreadySelectedForSameClient.has(cs.id));
        }
      }

      return list;
    },
    [courierServices, detailRows]
  );

  // Handle Client Selection Change for a row
  const handleClientChange = async (index: number, clientIdNum: number | '') => {
    if (!clientIdNum) {
      setDetailRows((prev) =>
        prev.map((row, i) =>
          i === index
            ? {
                ...row,
                clientId: '',
                programId: 0,
                courierServiceId: '',
                hasProgram: false,
                businessUnitId: undefined,
                programsList: [],
                loadingPrograms: false,
              }
            : row
        )
      );
      return;
    }

    const selectedClient = clients.find((c) => c.id === clientIdNum);
    const bu = selectedClient?.businessUnits?.[0];
    const hasProg = Boolean(bu?.hasProgram);
    const cachedProgs = bu?.id ? buProgramsCacheRef.current[bu.id] || [] : [];

    let targetRowKey = '';

    // Update row state - Program defaults to 0 (All Programs)
    // If current courierServiceId was already mapped to this new client in another row, clear it
    setDetailRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        targetRowKey = row.rowKey || '';

        const isServiceAlreadyUsedForNewClient = prev.some(
          (otherRow, oIdx) =>
            oIdx !== index &&
            otherRow.clientId === clientIdNum &&
            otherRow.courierServiceId &&
            Number(otherRow.courierServiceId) === Number(row.courierServiceId)
        );

        return {
          ...row,
          clientId: clientIdNum,
          programId: 0, // Default to All Programs (0)
          courierServiceId: isServiceAlreadyUsedForNewClient ? '' : row.courierServiceId,
          hasProgram: hasProg,
          businessUnitId: bu?.id,
          programsList: cachedProgs,
          loadingPrograms: Boolean(bu?.id && cachedProgs.length === 0),
        };
      })
    );

    if (bu?.id && cachedProgs.length === 0) {
      const progs = await fetchProgramsForBu(bu.id);
      setDetailRows((prev) =>
        prev.map((row, i) =>
          (targetRowKey ? row.rowKey === targetRowKey : i === index)
            ? {
                ...row,
                loadingPrograms: false,
                programsList: progs,
              }
            : row
        )
      );
    }
  };

  // Handle Ship Mode Change for a row (Requirement 7)
  const handleShipModeChange = (index: number, newShipMode: string) => {
    setDetailRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;

        // If the current courierServiceId is not valid under the new ship mode or client rules, clear it
        const validServices = getFilteredCourierServices(newShipMode, index, row.clientId);
        const isValid = validServices.some((cs) => cs.id === row.courierServiceId);

        return {
          ...row,
          shipMode: newShipMode,
          courierServiceId: isValid ? row.courierServiceId : '',
        };
      })
    );
  };

  // Handle Courier Service Change for a row
  const handleCourierServiceChange = (index: number, courierServiceIdNum: number) => {
    const selectedService = courierServices.find((cs) => cs.id === courierServiceIdNum);
    const serviceType = selectedService?.serviceType || '';

    setDetailRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        // If ship mode is not selected yet, auto-populate from selected courier service
        const newMode = row.shipMode ? row.shipMode : serviceType || 'SURFACE';
        return {
          ...row,
          courierServiceId: courierServiceIdNum,
          shipMode: newMode,
        };
      })
    );
  };

  // Toggle row lock / edit mode
  const handleToggleRowLock = (index: number) => {
    const row = detailRows[index];
    if (!row) return;

    if (!row.isLocked) {
      // Validate before locking
      if (!row.clientId) {
        toast.warning(`Rule #${index + 1}: Please select a Client`);
        return;
      }
      if (!row.shipMode) {
        toast.warning(`Rule #${index + 1}: Please select a Ship Mode`);
        return;
      }
      if (!row.courierServiceId) {
        toast.warning(`Rule #${index + 1}: Please select a Courier Service`);
        return;
      }
      setDetailRows((prev) =>
        prev.map((r, i) => (i === index ? { ...r, isLocked: true } : r))
      );
      if (openDropdownRow === index) {
        setOpenDropdownRow(null);
      }
      toast.success(`Rule #${index + 1} locked & saved`);
    } else {
      // Unlock row for editing
      setDetailRows((prev) =>
        prev.map((r, i) => (i === index ? { ...r, isLocked: false } : r))
      );
    }
  };

  // Add new detail row with auto-saving/locking of previous rows
  const handleAddRow = () => {
    // 1. Validate all currently unlocked rows before adding a new row
    for (let i = 0; i < detailRows.length; i++) {
      const r = detailRows[i];
      if (!r.isLocked) {
        if (!r.clientId) {
          toast.warning(`Rule #${i + 1}: Please select a Client before adding a new row`);
          return;
        }
        if (!r.shipMode) {
          toast.warning(`Rule #${i + 1}: Please select a Ship Mode before adding a new row`);
          return;
        }
        if (!r.courierServiceId) {
          toast.warning(`Rule #${i + 1}: Please select a Courier Service before adding a new row`);
          return;
        }
      }
    }

    const prevCount = detailRows.length;
    // 2. Auto-save & lock previous rows in state
    setDetailRows((prev) => prev.map((r) => ({ ...r, isLocked: true })));
    setOpenDropdownRow(null);

    if (prevCount > 0) {
      toast.success(`Rule #${prevCount} auto-saved!`);
    }

    // 3. Append new blank row in active editing mode
    const newRow = createEmptyRow();
    newRow.isLocked = false;
    setDetailRows((prev) => [...prev, newRow]);

    if (newRow.businessUnitId && (!newRow.programsList || newRow.programsList.length === 0)) {
      setDetailRows((prev) =>
        prev.map((r) => (r.rowKey === newRow.rowKey ? { ...r, loadingPrograms: true } : r))
      );
      fetchProgramsForBu(newRow.businessUnitId).then((progs) => {
        setDetailRows((prev) =>
          prev.map((r) =>
            r.rowKey === newRow.rowKey
              ? { ...r, loadingPrograms: false, programsList: progs }
              : r
          )
        );
      });
    }
  };

  // Remove detail row
  const handleRemoveRow = (index: number) => {
    if (detailRows.length <= 1) {
      toast.warning('At least one group detail mapping is required');
      return;
    }
    setDetailRows((prev) => prev.filter((_, i) => i !== index));
    if (openDropdownRow === index) {
      setOpenDropdownRow(null);
    }
  };

  // Form Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!groupName.trim()) {
      toast.error('Please enter a Group Name');
      return;
    }

    if (detailRows.length === 0) {
      toast.error('At least one detail mapping is required');
      return;
    }

    // Validate details rows
    const seenClientServices = new Set<string>();
    for (let idx = 0; idx < detailRows.length; idx++) {
      const row = detailRows[idx];
      if (!row.clientId) {
        toast.error(`Row #${idx + 1}: Please select a Client`);
        return;
      }
      if (row.programId === '' || row.programId === null || row.programId === undefined) {
        toast.error(`Row #${idx + 1}: Please select a Program (or choose 'All Programs')`);
        return;
      }
      if (!row.shipMode) {
        toast.error(`Row #${idx + 1}: Please select a Ship Mode`);
        return;
      }
      if (!row.courierServiceId) {
        toast.error(`Row #${idx + 1}: Please select a Courier Service`);
        return;
      }

      // Check for duplicate client + courier service in the same group
      const key = `${row.clientId}_${row.courierServiceId}`;
      if (seenClientServices.has(key)) {
        const clientObj = clients.find((c) => c.id === row.clientId);
        const serviceObj = courierServices.find((cs) => cs.id === row.courierServiceId);
        toast.error(
          `Duplicate Mapping in Row #${idx + 1}: ${clientObj?.clientName || 'Client'} is already mapped to ${serviceObj?.serviceName || 'this Courier Service'}`
        );
        return;
      }
      seenClientServices.add(key);
    }

    setSaving(true);
    try {
      const formattedDetails = detailRows.map((r) => ({
        ...(isEdit && r.id ? { id: r.id } : {}),
        clientId: Number(r.clientId),
        programId: Number(r.programId || 0),
        courierServiceId: Number(r.courierServiceId),
        shipMode: r.shipMode || 'SURFACE',
      }));

      if (isEdit && initialGroup?.id) {
        const payload: EditInvoiceGroupPayload = {
          groupName: groupName.trim(),
          remarks: remarks.trim(),
          sequenceNo: Number(sequenceNo),
          details: formattedDetails,
        };

        await invoiceGroupService.updateInvoiceGroup(initialGroup.id, payload);
        toast.success('Invoice Group updated successfully!');
      } else {
        const payload: CreateInvoiceGroupPayload = {
          groupName: groupName.trim(),
          remarks: remarks.trim(),
          sequenceNo: Number(sequenceNo),
          details: formattedDetails,
        };

        await invoiceGroupService.createInvoiceGroup(payload);
        toast.success('Invoice Group created successfully!');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Invoice group submit error:', err);
      const errMsg =
        err?.response?.data?.message || err?.message || 'Failed to save Invoice Group';
      toast.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-7xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-700 text-white shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-white/10 rounded-xl backdrop-blur-md">
              <Layers className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold">
                {isEdit ? 'Edit Invoice Group' : 'Create New Invoice Group'}
              </h3>
              <p className="text-xs text-blue-100/90">
                Configure grouping, sequence numbers, client-program and courier service rules
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body - Scrollable with padding */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 min-h-[460px]">
          
          {/* Main Info Card */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Group Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Axis - Delhivery - SURFACE"
                required
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Sequence Number <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={sequenceNo}
                onChange={(e) => setSequenceNo(Number(e.target.value))}
                required
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Remarks / Description
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Standard surface delivery for Axis orders"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
              />
            </div>
          </div>

          {/* Details Mapping Section */}
          <div className="relative z-20">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Group Detail Mappings ({detailRows.length})
                </h4>
                {detailRows.some((r) => r.isLocked) && (
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                    {detailRows.filter((r) => r.isLocked).length} Auto-Saved
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors border border-blue-200 dark:border-blue-800 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Detail Row</span>
              </button>
            </div>

            {/* Column Headers for Mapping Rows (Desktop) */}
            <div className="hidden md:flex items-center gap-3 px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-100/80 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 mb-2">
              <div className="w-24 shrink-0 text-center">Rule #</div>
              <div className="flex-1 min-w-[190px]">
                Client <span className="text-red-500">*</span>
              </div>
              <div className="flex-1 min-w-[180px]">
                Program <span className="text-red-500">*</span>
              </div>
              <div className="w-36 shrink-0">
                Ship Mode <span className="text-red-500">*</span>
              </div>
              <div className="flex-[1.3] min-w-[240px]">
                Courier Service <span className="text-red-500">*</span>
              </div>
              <div className="w-16 shrink-0 text-center">Actions</div>
            </div>

            {/* List of Details Rows with generous bottom padding for popovers */}
            <div className="space-y-2.5 pb-32">
              {detailRows.map((row, idx) => {
                const isThisRowOpen = openDropdownRow === idx;
                // Descending base z-index ensures higher cards naturally stack above lower cards
                const baseZ = 20 + (detailRows.length - idx);
                const isLocked = Boolean(row.isLocked);

                // Find metadata objects for display in auto-saved state
                const selectedClient = clients.find((c) => c.id === row.clientId);
                const selectedService = courierServices.find((cs) => cs.id === row.courierServiceId);
                const selectedProg = row.programsList?.find((p) => p.id === row.programId);

                // ==============================================================
                // 1. AUTO-SAVED (LOCKED) ROW SUMMARY VIEW
                // ==============================================================
                if (isLocked) {
                  return (
                    <div
                      key={row.rowKey || idx}
                      style={{ zIndex: baseZ }}
                      className="relative p-2.5 bg-emerald-50/20 dark:bg-emerald-950/10 rounded-xl border border-emerald-300/70 dark:border-emerald-800/60 shadow-2xs hover:border-emerald-400 dark:hover:border-emerald-700 transition-all flex flex-col md:flex-row items-stretch md:items-center gap-3"
                    >
                      {/* 1. Rule # Badge with Saved Status */}
                      <div className="shrink-0 flex items-center justify-between md:justify-center md:w-24">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 rounded-lg whitespace-nowrap">
                          <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          Rule #{idx + 1}
                        </span>
                        {/* Mobile action buttons */}
                        <div className="flex md:hidden items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleRowLock(idx)}
                            className="p-1.5 text-blue-600 hover:text-blue-800 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 rounded-md transition-colors cursor-pointer"
                            title="Edit this rule"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            disabled={detailRows.length <= 1}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            title="Remove Row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* 2. Client Display (Locked) */}
                      <div className="flex-1 min-w-[190px]">
                        <label className="block md:hidden text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Client
                        </label>
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-semibold text-slate-900 dark:text-white">
                          <Building2 size={13} className="text-slate-400 shrink-0" />
                          <span className="truncate" title={selectedClient?.clientName}>
                            {selectedClient?.clientName || 'N/A'}
                          </span>
                        </div>
                      </div>

                      {/* 3. Program Display (Locked) */}
                      <div className="flex-1 min-w-[180px]">
                        <label className="block md:hidden text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Program
                        </label>
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <Package size={13} className="text-slate-400 shrink-0" />
                          <span className="truncate">
                            {row.programId === 0
                              ? 'All Programs'
                              : selectedProg?.programName || 'All Programs'}
                          </span>
                        </div>
                      </div>

                      {/* 4. Ship Mode Display (Locked) */}
                      <div className="w-full md:w-36 shrink-0">
                        <label className="block md:hidden text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Ship Mode
                        </label>
                        <div className="flex items-center justify-center px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 rounded-lg border border-amber-200 dark:border-amber-900/60 text-xs font-bold text-amber-800 dark:text-amber-300">
                          {row.shipMode || 'SURFACE'}
                        </div>
                      </div>

                      {/* 5. Courier Service Display (Locked) */}
                      <div className="flex-[1.3] min-w-[240px]">
                        <label className="block md:hidden text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Courier Service
                        </label>
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-bold text-blue-600 dark:text-blue-400">
                          <Truck size={13} className="text-blue-500 shrink-0" />
                          <span className="truncate" title={selectedService?.serviceName}>
                            {selectedService?.serviceName || 'N/A'}
                          </span>
                        </div>
                      </div>

                      {/* 6. Desktop Actions (Edit & Delete) */}
                      <div className="hidden md:flex shrink-0 items-center justify-center gap-1.5 w-16">
                        <button
                          type="button"
                          onClick={() => handleToggleRowLock(idx)}
                          className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40 rounded-lg transition-colors cursor-pointer"
                          title="Edit this rule"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          disabled={detailRows.length <= 1}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          title="Remove Row"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                }

                // ==============================================================
                // 2. ACTIVE EDITING ROW VIEW (DROPDOWNS)
                // ==============================================================
                return (
                  <div
                    key={row.rowKey || idx}
                    style={{ zIndex: isThisRowOpen ? 100 : baseZ }}
                    className={`relative p-2.5 bg-white dark:bg-slate-800/80 rounded-xl border transition-all flex flex-col md:flex-row items-stretch md:items-center gap-3 ${
                      isThisRowOpen
                        ? 'border-blue-400 dark:border-blue-600 shadow-md ring-1 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700/80 shadow-sm hover:border-blue-300 dark:hover:border-blue-700'
                    }`}
                  >
                    {/* 1. Mapping Rule # Badge */}
                    <div className="shrink-0 flex items-center justify-between md:justify-center md:w-24">
                      <span className="inline-flex items-center justify-center px-2.5 py-1 text-xs font-bold text-blue-800 dark:text-blue-300 bg-blue-100 dark:bg-blue-950 rounded-lg whitespace-nowrap">
                        Rule #{idx + 1}
                      </span>
                      {/* Mobile action buttons */}
                      <div className="flex md:hidden items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleRowLock(idx)}
                          className="p-1.5 text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 rounded-md transition-colors cursor-pointer"
                          title="Save & lock this rule"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          disabled={detailRows.length <= 1}
                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          title="Remove Row"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* 2. Client Selector */}
                    <div className="flex-1 min-w-[190px]">
                      <label className="block md:hidden text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Client <span className="text-red-500">*</span>
                      </label>
                      <SearchSelect<ClientItem>
                        value={row.clientId}
                        onChange={(val) => handleClientChange(idx, val ? Number(val) : '')}
                        items={clients}
                        getId={(c) => c.id}
                        getLabel={(c) => c.clientName}
                        getSearchString={(c) => `${c.clientName} ${c.clientCode} ${c.id}`}
                        placeholder="Select Client"
                        showDefaultOption={true}
                        menuWidthClass="w-full sm:min-w-[280px]"
                        onOpenChange={(open) => setOpenDropdownRow(open ? idx : null)}
                      />
                    </div>

                    {/* 3. Program Selector */}
                    <div className="flex-1 min-w-[180px]">
                      <label className="block md:hidden text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Program <span className="text-red-500">*</span>
                      </label>
                      <SearchSelect<ClientProgram>
                        value={row.programId ?? 0}
                        onChange={(val) =>
                          setDetailRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, programId: Number(val) } : r))
                          )
                        }
                        loading={row.loadingPrograms}
                        items={[ALL_PROGRAM_OPTION, ...(row.programsList || [])]}
                        getId={(p) => p.id}
                        getLabel={(p) => (p.id === 0 ? 'All Programs' : p.programName)}
                        getSearchString={(p) =>
                          p.id === 0
                            ? 'all programs select all 0'
                            : `${p.programName} ${p.programCode} ${p.id}`
                        }
                        placeholder="All Programs"
                        menuWidthClass="w-full sm:min-w-[260px]"
                        onOpenChange={(open) => setOpenDropdownRow(open ? idx : null)}
                      />
                    </div>

                    {/* 4. Ship Mode */}
                    <div className="w-full md:w-36 shrink-0">
                      <label className="block md:hidden text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ship Mode <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={row.shipMode || ''}
                        onChange={(e) => handleShipModeChange(idx, e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-semibold uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                      >
                        <option value="">-- Select --</option>
                        <option value="SURFACE">SURFACE</option>
                        <option value="DP">DP</option>
                      </select>
                    </div>

                    {/* 5. Courier Service Selector */}
                    <div className="flex-[1.3] min-w-[240px]">
                      <label className="block md:hidden text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Courier Service <span className="text-red-500">*</span>
                      </label>
                      <SearchSelect<CourierServiceItem>
                        value={row.courierServiceId}
                        onChange={(val) => handleCourierServiceChange(idx, Number(val))}
                        items={getFilteredCourierServices(row.shipMode, idx, row.clientId)}
                        getId={(cs) => cs.id}
                        getLabel={(cs) => cs.serviceName}
                        getSearchString={(cs) => `${cs.serviceName} ${cs.serviceCode} ${cs.serviceType} ${cs.id}`}
                        placeholder={!row.shipMode ? '-- Select Ship Mode first --' : '-- Select Service --'}
                        menuWidthClass="w-full sm:min-w-[340px]"
                        onOpenChange={(open) => setOpenDropdownRow(open ? idx : null)}
                      />
                    </div>

                    {/* 6. Desktop Actions (Save/Lock & Delete) */}
                    <div className="hidden md:flex shrink-0 items-center justify-center gap-1.5 w-16">
                      <button
                        type="button"
                        onClick={() => handleToggleRowLock(idx)}
                        className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40 rounded-lg transition-colors cursor-pointer"
                        title="Save & lock this rule"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        disabled={detailRows.length <= 1}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Remove Row"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons Footer - Stays behind dropdowns with z-0 */}
          <div className="relative z-0 flex items-center justify-end space-x-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center space-x-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isEdit ? 'Update Group' : 'Create Group'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
