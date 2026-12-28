'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { 
  FileSpreadsheet, UploadCloud, CheckCircle2, AlertTriangle, RefreshCw, 
  Plus, Search, Eye, Download, ArrowLeft, Layers, Building2, 
  Tag, ShieldAlert, Check, X, FileText, ExternalLink, Calendar, ArrowRight, 
  Loader2, Sparkles, Filter, ChevronLeft, ChevronRight, Info, ShieldCheck, Power,
  ChevronDown, Trash2, Copy, PanelLeft, PanelRight
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';

interface BusinessUnit {
  id: number;
  clientId: number;
  unitCode?: string;
  unitName?: string;
  legalName?: string;
}

interface ClientItem {
  id: number;
  clientCode: string;
  clientName: string;
  legalName?: string;
  logoUrl?: string;
  businessUnits?: BusinessUnit[];
}

interface TemplateItem {
  id: number;
  clientId: number;
  businessUnitId: number;
  templateName: string;
  originalFileName?: string;
  filePath?: string;
  sheetName?: string;
  headerRowNumber?: number;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface ExcelHeader {
  columnIndex: number;
  columnHeader: string;
}

interface SystemField {
  id: number;
  fieldCode: string;
  fieldName: string;
  targetColumn?: string;
  dataType?: string;
  isRequired?: boolean;
  dateFormat?: string | null;
}

interface MappingRow {
  systemFieldId: number;
  columnHeader: string;
  columnIndex: number;
  dateFormat?: string | null;
  priority: number;
}

const DEFAULT_SYSTEM_FIELDS: SystemField[] = [
  { id: 1, fieldCode: 'CLIENT_ORDER_NO', fieldName: 'Client Order Number', targetColumn: 'client_order_no', dataType: 'STRING', isRequired: true },
  { id: 2, fieldCode: 'CLIENT_ORDER_LINE_NO', fieldName: 'Client Order Line No', targetColumn: 'client_order_line_no', dataType: 'STRING', isRequired: false },
  { id: 3, fieldCode: 'ORDER_DATE', fieldName: 'Order Date', targetColumn: 'order_date', dataType: 'DATE', isRequired: true, dateFormat: 'yyyy-MM-dd' },
  { id: 4, fieldCode: 'ORDER_DATE_TIME', fieldName: 'Order Date Time', targetColumn: 'order_date_time', dataType: 'DATETIME', isRequired: false, dateFormat: 'yyyy-MM-dd HH:mm:ss' },
  { id: 5, fieldCode: 'PO_DATE', fieldName: 'PO Date', targetColumn: 'po_date', dataType: 'DATE', isRequired: false, dateFormat: 'yyyy-MM-dd' },
  { id: 6, fieldCode: 'PO_NUMBER', fieldName: 'PO Number', targetColumn: 'po_number', dataType: 'STRING', isRequired: false },
  { id: 7, fieldCode: 'REDEMPTION_POINT', fieldName: 'Redemption Point', targetColumn: 'redemption_point', dataType: 'NUMBER', isRequired: false },
  { id: 8, fieldCode: 'REDEMPTION_AMOUNT', fieldName: 'Redemption Amount', targetColumn: 'redemption_amount', dataType: 'NUMBER', isRequired: false },
  { id: 9, fieldCode: 'PRODUCT_CODE', fieldName: 'Product Code', targetColumn: 'product_code', dataType: 'STRING', isRequired: true },
  { id: 10, fieldCode: 'PRODUCT_NAME', fieldName: 'Product Name', targetColumn: 'product_name', dataType: 'STRING', isRequired: true },
  { id: 12, fieldCode: 'QUANTITY', fieldName: 'Quantity', targetColumn: 'quantity', dataType: 'NUMBER', isRequired: true },
  { id: 13, fieldCode: 'CUSTOMER_FIRST_NAME', fieldName: 'Customer First Name', targetColumn: 'customer_first_name', dataType: 'STRING', isRequired: true },
  { id: 14, fieldCode: 'CUSTOMER_LAST_NAME', fieldName: 'Customer Last Name', targetColumn: 'customer_last_name', dataType: 'STRING', isRequired: false },
  { id: 15, fieldCode: 'MOBILE', fieldName: 'Mobile Number', targetColumn: 'mobile', dataType: 'STRING', isRequired: true },
  { id: 16, fieldCode: 'ALTERNATE_MOBILE', fieldName: 'Alternate Mobile Number', targetColumn: 'alternate_mobile', dataType: 'STRING', isRequired: false },
  { id: 17, fieldCode: 'EMAIL', fieldName: 'Email', targetColumn: 'email', dataType: 'STRING', isRequired: false },
  { id: 18, fieldCode: 'ADDRESS_LINE1', fieldName: 'Address Line 1', targetColumn: 'address_line1', dataType: 'STRING', isRequired: true },
  { id: 19, fieldCode: 'ADDRESS_LINE2', fieldName: 'Address Line 2', targetColumn: 'address_line2', dataType: 'STRING', isRequired: false },
  { id: 20, fieldCode: 'ADDRESS_LINE3', fieldName: 'Address Line 3', targetColumn: 'address_line3', dataType: 'STRING', isRequired: false },
  { id: 21, fieldCode: 'ADDRESS_LINE4', fieldName: 'Address Line 4', targetColumn: 'address_line4', dataType: 'STRING', isRequired: false },
  { id: 22, fieldCode: 'LANDMARK', fieldName: 'Landmark', targetColumn: 'landmark', dataType: 'STRING', isRequired: false },
  { id: 23, fieldCode: 'CITY', fieldName: 'City', targetColumn: 'city', dataType: 'STRING', isRequired: true },
  { id: 24, fieldCode: 'STATE', fieldName: 'State', targetColumn: 'state', dataType: 'STRING', isRequired: true },
  { id: 25, fieldCode: 'PINCODE', fieldName: 'Pincode', targetColumn: 'pincode', dataType: 'STRING', isRequired: true },
  { id: 41, fieldCode: 'REDEMPTION_TYPE', fieldName: 'Redemption Type', targetColumn: 'redemption_type', dataType: 'STRING', isRequired: false },
];

const CANONICAL_FIELD_ORDER: string[] = [
  'CLIENT_ORDER_NO',
  'CLIENT_ORDER_LINE_NO',
  'ORDER_DATE',
  'ORDER_DATE_TIME',
  'PO_DATE',
  'PO_NUMBER',
  'REDEMPTION_POINT',
  'REDEMPTION_AMOUNT',
  'PRODUCT_CODE',
  'PRODUCT_NAME',
  'QUANTITY',
  'CUSTOMER_FIRST_NAME',
  'CUSTOMER_LAST_NAME',
  'MOBILE',
  'ALTERNATE_MOBILE',
  'EMAIL',
  'ADDRESS_LINE1',
  'ADDRESS_LINE2',
  'ADDRESS_LINE3',
  'ADDRESS_LINE4',
  'LANDMARK',
  'CITY',
  'STATE',
  'PINCODE',
  'REDEMPTION_TYPE',
];

const CANONICAL_ORDER_MAP = new Map<string, number>(
  CANONICAL_FIELD_ORDER.map((code, index) => [code.toUpperCase(), index])
);

export const alignSystemFields = (fields: SystemField[]): SystemField[] => {
  if (!Array.isArray(fields) || fields.length === 0) return [];

  const seen = new Set<string>();
  const uniqueFields: SystemField[] = [];
  fields.forEach((f) => {
    const key = f.fieldCode ? f.fieldCode.toUpperCase().trim() : String(f.id);
    if (!seen.has(key)) {
      seen.add(key);
      uniqueFields.push(f);
    }
  });

  return uniqueFields.sort((a, b) => {
    const codeA = (a.fieldCode || '').toUpperCase().trim();
    const codeB = (b.fieldCode || '').toUpperCase().trim();

    // Explicit Rule: ORDER_DATE must strictly come before ORDER_DATE_TIME
    if (codeA === 'ORDER_DATE' && codeB === 'ORDER_DATE_TIME') return -1;
    if (codeA === 'ORDER_DATE_TIME' && codeB === 'ORDER_DATE') return 1;

    const rankA = CANONICAL_ORDER_MAP.has(codeA) ? CANONICAL_ORDER_MAP.get(codeA)! : 1000 + (a.id || 0);
    const rankB = CANONICAL_ORDER_MAP.has(codeB) ? CANONICAL_ORDER_MAP.get(codeB)! : 1000 + (b.id || 0);

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    return (a.id || 0) - (b.id || 0);
  });
};

const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (typeof raw === 'string') {
    const items: any[] = [];
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (trimmed) {
        try {
          items.push(JSON.parse(trimmed));
        } catch (e) {
          console.error('Error parsing NDJSON line:', trimmed, e);
        }
      }
    });
    return items;
  }
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
  }
  return [];
};

const DATE_FORMAT_OPTIONS = [
  'dd-MM-yyyy',
  'dd/MM/yyyy',
  'yyyy-MM-dd',
  'yyyyMMdd',
  'dd.MM.yyyy',
  'dd-MMM-yyyy',
  'dd/MMM/yyyy',
  'MM/dd/yyyy',
  'MM-dd-yyyy',
  'd-M-yyyy',
  'd/M/yyyy',
  'MM/dd/yy',
  'dd/MM/yy',
  'dd-MM-yy',
  'yy-MM-dd',
];

const DATETIME_FORMAT_OPTIONS = [
  'dd/MM/yyyy HH:mm:ss',
  'dd-MM-yyyy HH:mm:ss',
  'yyyy-MM-dd HH:mm:ss',
  'MM/dd/yyyy HH:mm:ss',
  'MM/dd/yy HH:mm',
  'MM/dd/yy HH:mm:ss',
  'dd/MM/yy HH:mm',
  'dd-MM-yy HH:mm',
  'dd/MM/yyyy HH:mm',
  'dd-MM-yyyy HH:mm',
  'yyyy-MM-dd HH:mm',
  'MM/dd/yyyy HH:mm',
  'yyyy/MM/dd HH:mm:ss',
  'yyyyMMddHHmmss',
  "yyyy-MM-dd'T'HH:mm:ss",
];

interface HeaderSearchSelectProps {
  value: number | '';
  onChange: (colIndex: string) => void;
  headers: ExcelHeader[];
  usedColumnMap: Record<number, { sysFieldId: number; fieldName: string }>;
  currentFieldId: number;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
}

interface SelectableHeaderOption {
  isUnmap?: boolean;
  columnIndex: number;
  columnHeader: string;
  isUsedByOther?: boolean;
  otherFieldName?: string;
}

function HeaderSearchSelect({
  value,
  onChange,
  headers,
  usedColumnMap,
  currentFieldId,
  isOpen,
  onOpenChange,
  disabled = false,
}: HeaderSearchSelectProps) {
  const [search, setSearch] = useState('');
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Close when clicked outside
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onOpenChange(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onOpenChange]);

  // Handle openUpward positioning and auto-focus
  useEffect(() => {
    if (isOpen && containerRef.current) {
      setSearch('');
      const rect = containerRef.current.getBoundingClientRect();
      const scrollParent = containerRef.current.closest('.overflow-y-auto') as HTMLElement | null;

      if (scrollParent) {
        const parentRect = scrollParent.getBoundingClientRect();
        const spaceBelowInModal = parentRect.bottom - rect.bottom;
        const spaceAboveInModal = rect.top - parentRect.top;

        setOpenUpward(spaceBelowInModal < 240 && spaceAboveInModal > spaceBelowInModal);
      } else {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenUpward(spaceBelow < 240);
      }

      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const selectedHeader = useMemo(() => {
    if (value === '' || value === -1 || value === undefined) return null;
    return headers.find((h) => Number(h.columnIndex) === Number(value)) || null;
  }, [headers, value]);

  const selectableOptions = useMemo<SelectableHeaderOption[]>(() => {
    const list: SelectableHeaderOption[] = [];
    const q = search.toLowerCase().trim();

    // Show '-- Do Not Map --' option if no search or matches unmap keywords
    if (!q || 'do not map none clear unmap'.includes(q)) {
      list.push({
        isUnmap: true,
        columnIndex: -1,
        columnHeader: '-- Do Not Map --',
      });
    }

    // Filter headers
    const filtered = !q
      ? headers
      : headers.filter((h) => {
          const colName = (h.columnHeader || '').toLowerCase();
          const colIdxStr = String(h.columnIndex);
          return (
            colName.includes(q) ||
            colIdxStr === q ||
            `col ${colIdxStr}`.includes(q) ||
            `[col ${colIdxStr}]`.includes(q)
          );
        });

    filtered.forEach((h) => {
      const isUsedByOther =
        usedColumnMap[h.columnIndex] &&
        usedColumnMap[h.columnIndex].sysFieldId !== currentFieldId;
      const otherFieldName = isUsedByOther ? usedColumnMap[h.columnIndex].fieldName : '';

      list.push({
        columnIndex: h.columnIndex,
        columnHeader: h.columnHeader,
        isUsedByOther,
        otherFieldName,
      });
    });

    return list;
  }, [headers, search, usedColumnMap, currentFieldId]);

  // Keep highlighted index in sync
  useEffect(() => {
    if (selectableOptions.length > 0) {
      const selectedIdx = selectableOptions.findIndex((opt) => {
        if (opt.isUnmap) return value === '' || value === -1;
        return String(opt.columnIndex) === String(value);
      });
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    } else {
      setHighlightedIndex(0);
    }
  }, [selectableOptions, value]);

  // Scroll active item into view
  useEffect(() => {
    if (isOpen && listRef.current) {
      const activeEl = listRef.current.children[highlightedIndex] as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < selectableOptions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : selectableOptions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (selectableOptions.length > 0 && highlightedIndex >= 0 && highlightedIndex < selectableOptions.length) {
        const item = selectableOptions[highlightedIndex];
        if (item.isUnmap) {
          onChange('');
          onOpenChange(false);
        } else if (!item.isUsedByOther) {
          onChange(String(item.columnIndex));
          onOpenChange(false);
        } else {
          toast.error(
            `Column "[Col ${item.columnIndex}] ${item.columnHeader}" is already mapped to ${item.otherFieldName || 'another field'}.`
          );
        }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onOpenChange(false);
    }
  };

  const isMapped = selectedHeader !== null;

  return (
    <div className={`relative w-full ${isOpen ? 'z-[60]' : 'z-0'}`} ref={containerRef}>
      <div className="flex items-center gap-1.5 w-full">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              onOpenChange(!isOpen);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!isOpen && !disabled) {
                onOpenChange(true);
              }
            }
          }}
          className={`flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border text-left flex items-center justify-between transition-all outline-none ${
            disabled
              ? 'bg-slate-100/70 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed'
              : isOpen
              ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : isMapped
              ? 'border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-medium hover:border-blue-400'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="truncate pr-2">
            {isMapped ? (
              <span className="flex items-center gap-1.5 truncate">
                <span className="font-mono text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded shrink-0 font-semibold">
                  Col {selectedHeader.columnIndex}
                </span>
                <span className="truncate font-semibold text-slate-800 dark:text-white" title={selectedHeader.columnHeader}>
                  {selectedHeader.columnHeader}
                </span>
              </span>
            ) : (
              <span className="text-slate-400 font-normal">-- Do Not Map --</span>
            )}
          </div>
          <ChevronDown
            size={14}
            className={`text-slate-400 shrink-0 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
          />
        </button>

        {isMapped && !disabled && (
          <button
            type="button"
            title="Clear mapping"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0 cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {isOpen && !disabled && (
        <div
          className={`absolute left-0 w-full min-w-[280px] z-[70] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in duration-100 ${
            openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {/* Search Header */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 sticky top-0 z-10 flex items-center gap-1.5">
            <Search size={13} className="text-slate-400 shrink-0 ml-1" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search column header or index..."
              className="w-full h-7 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 dark:text-slate-200 font-medium"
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

          {/* Options List */}
          <div
            ref={listRef}
            className="overflow-y-auto max-h-52 py-1 divide-y divide-slate-50 dark:divide-slate-800/60"
          >
            {selectableOptions.length > 0 ? (
              selectableOptions.map((opt, itemIdx) => {
                const isSelected = opt.isUnmap
                  ? !isMapped
                  : String(value) === String(opt.columnIndex);
                const isHighlighted = itemIdx === highlightedIndex;

                if (opt.isUnmap) {
                  return (
                    <button
                      key="__unmap__"
                      type="button"
                      onMouseEnter={() => setHighlightedIndex(itemIdx)}
                      onClick={() => {
                        onChange('');
                        onOpenChange(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        isHighlighted
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold'
                          : isSelected
                          ? 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-semibold'
                          : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="italic text-slate-500 dark:text-slate-400">-- Do Not Map --</span>
                      {isSelected && <Check size={13} className="text-slate-600 dark:text-slate-400" />}
                    </button>
                  );
                }

                return (
                  <button
                    key={opt.columnIndex}
                    type="button"
                    disabled={opt.isUsedByOther}
                    onMouseEnter={() => {
                      if (!opt.isUsedByOther) setHighlightedIndex(itemIdx);
                    }}
                    onClick={() => {
                      if (!opt.isUsedByOther) {
                        onChange(String(opt.columnIndex));
                        onOpenChange(false);
                      }
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between ${
                      opt.isUsedByOther
                        ? 'opacity-50 cursor-not-allowed bg-slate-50/50 dark:bg-slate-900/30'
                        : isHighlighted
                        ? 'bg-blue-100/90 dark:bg-blue-900/50 text-blue-900 dark:text-blue-100 font-semibold ring-1 ring-blue-400/40 cursor-pointer'
                        : isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold cursor-pointer'
                        : 'text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate pr-2">
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                        [Col {opt.columnIndex}]
                      </span>
                      <span className="truncate font-medium" title={opt.columnHeader}>
                        {opt.columnHeader}
                      </span>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5 ml-2">
                      {opt.isUsedByOther && (
                        <span
                          className="text-[10px] font-normal text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-900/40 max-w-[150px] truncate"
                          title={`Already mapped to ${opt.otherFieldName}`}
                        >
                          Mapped: {opt.otherFieldName}
                        </span>
                      )}
                      {isSelected && (
                        <CheckCircle2 size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-4 text-xs text-slate-400 text-center">
                No matching Excel header found
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ColumnMappingClient() {
  // Main Data States
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [loadingClients, setLoadingClients] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [clientFilter, setClientFilter] = useState<number | ''>('');

  // Searchable Client Filter Dropdown States
  const [clientFilterSearch, setClientFilterSearch] = useState<string>('');
  const [isClientFilterOpen, setIsClientFilterOpen] = useState<boolean>(false);
  const [highlightedFilterIndex, setHighlightedFilterIndex] = useState<number>(0);
  const clientFilterRef = useRef<HTMLDivElement>(null);
  const clientFilterInputRef = useRef<HTMLInputElement>(null);

  // Searchable Client Modal Dropdown States (Upload Modal)
  const [modalClientSearch, setModalClientSearch] = useState<string>('');
  const [isModalClientDropdownOpen, setIsModalClientDropdownOpen] = useState<boolean>(false);
  const [highlightedModalClientIndex, setHighlightedModalClientIndex] = useState<number>(0);
  const modalClientDropdownRef = useRef<HTMLDivElement>(null);
  const modalClientInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientFilterRef.current && !clientFilterRef.current.contains(e.target as Node)) {
        setIsClientFilterOpen(false);
      }
      if (modalClientDropdownRef.current && !modalClientDropdownRef.current.contains(e.target as Node)) {
        setIsModalClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Upload Modal / Wizard States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);

  // Form Inputs - Step 1 Upload
  const [selectedClientId, setSelectedClientId] = useState<number | ''>('');
  const [selectedBuId, setSelectedBuId] = useState<number | ''>('');
  const [templateName, setTemplateName] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [headerRowNumber, setHeaderRowNumber] = useState<number | ''>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isViewOnly, setIsViewOnly] = useState(false);

  // Pricing Source Validation & Configuration States
  const [checkingPricingSource, setCheckingPricingSource] = useState(false);
  const [showPricingSourceWarning, setShowPricingSourceWarning] = useState(false);
  const [pricingSourceWarningMessage, setPricingSourceWarningMessage] = useState('');
  const [pricingSourceOptions, setPricingSourceOptions] = useState<any[]>([]);
  const [loadingPricingSourceOptions, setLoadingPricingSourceOptions] = useState(false);
  const [pricingSourceConfigId, setPricingSourceConfigId] = useState<number | null>(null);
  const [pricingSourceValue, setPricingSourceValue] = useState<string>('');
  const [savingPricingSource, setSavingPricingSource] = useState<boolean>(false);

  // Center-screen Success/Error Feedback Popup State
  const [feedbackPopup, setFeedbackPopup] = useState<{
    isOpen: boolean;
    type: 'success' | 'error';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: '',
  });

  // Uploading / Parsing States
  const [uploading, setUploading] = useState(false);
  const [savingMapping, setSavingMapping] = useState(false);

  // Step 2 Mapping Grid States
  const [activeTemplateId, setActiveTemplateId] = useState<number | null>(null);
  const [excelHeaders, setExcelHeaders] = useState<ExcelHeader[]>([]);
  const [systemFields, setSystemFields] = useState<SystemField[]>([]);

  // Aligned System Fields: Guarantees ORDER_DATE is always placed before ORDER_DATE_TIME
  const alignedSystemFields = useMemo(() => {
    return alignSystemFields(systemFields.length > 0 ? systemFields : DEFAULT_SYSTEM_FIELDS);
  }, [systemFields]);
  const [fieldMappings, setFieldMappings] = useState<Record<number, { columnIndex: number; columnHeader: string; dateFormat: string }>>({});
  const [openDropdownFieldId, setOpenDropdownFieldId] = useState<number | null>(null);
  // Uploaded Excel Headers Reference Panel states
  const [isExcelPanelVisible, setIsExcelPanelVisible] = useState<boolean>(true);
  const [excelPanelSide, setExcelPanelSide] = useState<'right' | 'left'>('right');
  const [excelPanelSearch, setExcelPanelSearch] = useState<string>('');
  const [excelPanelFilter, setExcelPanelFilter] = useState<'all' | 'mapped' | 'unmapped'>('all');
  const [copiedColIndex, setCopiedColIndex] = useState<number | null>(null);

  // Fetch Templates
  const fetchTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      const response = await axiosInstance.get<string>('/order/client-mapping/template/list', {
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjson(response.data);
      setTemplates(parsed);
    } catch (err) {
      console.error('Failed to fetch template list:', err);
      toast.error('Failed to load column mapping templates.');
      setTemplates([]);
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  // Fetch Clients
  const fetchClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const response = await axiosInstance.get<string>('/client', {
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjson(response.data);
      setClients(parsed);
    } catch (err) {
      console.error('Failed to fetch clients:', err);
      setClients([]);
    } finally {
      setLoadingClients(false);
    }
  }, []);

  // Fetch Pricing Source Master Options (EXCEL, SYSTEM, HYBRID, etc.)
  const fetchPricingSourceOptions = useCallback(async () => {
    setLoadingPricingSourceOptions(true);
    try {
      const response = await axiosInstance.get<string>('/client/config/pricing-source/master', {
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjson(response.data);
      if (parsed && parsed.length > 0) {
        setPricingSourceOptions(parsed);
      } else {
        setPricingSourceOptions([
          { code: 1, source: 'EXCEL' },
          { code: 2, source: 'SYSTEM' },
          { code: 3, source: 'HYBRID' },
        ]);
      }
    } catch (err) {
      console.error('Failed to fetch pricing source master options:', err);
      setPricingSourceOptions([
        { code: 1, source: 'EXCEL' },
        { code: 2, source: 'SYSTEM' },
        { code: 3, source: 'HYBRID' },
      ]);
    } finally {
      setLoadingPricingSourceOptions(false);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
    fetchClients();
    fetchPricingSourceOptions();
  }, [fetchTemplates, fetchClients, fetchPricingSourceOptions]);

  // Selected Client Object
  const selectedClientObj = useMemo(() => {
    if (!selectedClientId) return null;
    return clients.find((c) => c.id === Number(selectedClientId)) || null;
  }, [clients, selectedClientId]);

  // Business Units for selected client
  const availableBusinessUnits = useMemo(() => {
    return selectedClientObj?.businessUnits || [];
  }, [selectedClientObj]);

  // Modal client options & filtering
  const filteredModalClients = useMemo(() => {
    if (!modalClientSearch.trim()) return clients;
    const q = modalClientSearch.toLowerCase();
    return clients.filter((c) => {
      const name = (c.clientName || '').toLowerCase();
      const code = (c.clientCode || '').toLowerCase();
      return name.includes(q) || code.includes(q);
    });
  }, [clients, modalClientSearch]);

  const selectableModalClientOptions = useMemo(() => {
    const list: Array<{ id: number | ''; label: string }> = [];
    if (!modalClientSearch || 'select client'.includes(modalClientSearch.toLowerCase())) {
      list.push({ id: '', label: 'Select Client' });
    }
    filteredModalClients.forEach((c) => {
      list.push({
        id: c.id,
        label: `${c.clientName} (${c.clientCode})`,
      });
    });
    return list;
  }, [modalClientSearch, filteredModalClients]);

  useEffect(() => {
    setHighlightedModalClientIndex(0);
  }, [modalClientSearch, isModalClientDropdownOpen]);

  const handleSelectModalClient = (cId: number | '') => {
    handleClientChange(cId);
    setIsModalClientDropdownOpen(false);
    setModalClientSearch('');
    setHighlightedModalClientIndex(0);
  };

  const selectedModalClientName = useMemo(() => {
    if (!selectedClientId) return 'Select Client';
    const found = clients.find((c) => c.id === Number(selectedClientId));
    return found ? `${found.clientName} (${found.clientCode})` : 'Select Client';
  }, [clients, selectedClientId]);

  // Handle Client selection change + auto-select single BU
  const handleClientChange = (cId: number | '') => {
    setSelectedClientId(cId);
    setShowPricingSourceWarning(false);
    if (!cId) {
      setSelectedBuId('');
      return;
    }
    const targetClient = clients.find((c) => c.id === cId);
    const bus = targetClient?.businessUnits || [];
    if (bus.length === 1) {
      setSelectedBuId(bus[0].id);
      checkPricingSourceConfig(cId, bus[0].id);
    } else {
      setSelectedBuId('');
    }
  };

  // Handle Business Unit selection change
  const handleBuChange = (buId: number | '') => {
    setSelectedBuId(buId);
    setShowPricingSourceWarning(false);
    if (selectedClientId && buId) {
      checkPricingSourceConfig(Number(selectedClientId), buId);
    } else {
      setPricingSourceConfigId(null);
      setPricingSourceValue('');
    }
  };

  // Pricing Source Check API Validation & Load Existing Config
  const checkPricingSourceConfig = async (cId: number, buId: number) => {
    setCheckingPricingSource(true);
    try {
      const response = await axiosInstance.get<string>(
        `/client/config/${cId}?configKey=PRICING_SOURCE&businessUnitId=${buId}`,
        {
          headers: { Accept: 'application/x-ndjson' },
          responseType: 'text',
          transformResponse: [(data) => data],
        }
      );
      const parsed = parseNdjson(response.data);
      let configObj = null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        configObj = parsed.find((item: any) => item.configKey === 'PRICING_SOURCE') || parsed[0];
      } else if (response.data && typeof response.data === 'object') {
        configObj = response.data;
      }

      if (configObj && (configObj.id || configObj.configValue)) {
        setPricingSourceConfigId(configObj.id || null);
        setPricingSourceValue(configObj.configValue || '');
        setShowPricingSourceWarning(!configObj.configValue);
      } else {
        setPricingSourceConfigId(null);
        setPricingSourceValue('');
        setShowPricingSourceWarning(true);
        setPricingSourceWarningMessage(
          'PRICING_SOURCE is not assigned for this Client & Business Unit. Please select Config Value (Pricing Source) below to auto-save.'
        );
      }
    } catch (err) {
      console.warn('Pricing source check warning:', err);
      setPricingSourceConfigId(null);
      setPricingSourceValue('');
      setShowPricingSourceWarning(true);
      setPricingSourceWarningMessage(
        'PRICING_SOURCE is not assigned for this Client & Business Unit. Please select Config Value (Pricing Source) below to auto-save.'
      );
    } finally {
      setCheckingPricingSource(false);
    }
  };

  // Auto-Save Pricing Source alone on dropdown selection change
  const handlePricingSourceChange = async (newValue: string) => {
    setPricingSourceValue(newValue);

    if (!newValue) {
      setShowPricingSourceWarning(true);
      setPricingSourceWarningMessage('Config Value (Pricing Source) is required.');
      return;
    }

    if (!selectedClientId || !selectedBuId) {
      toast.error('Please select both Client and Business Unit first.');
      return;
    }

    setSavingPricingSource(true);
    const toastId = toast.loading(`Auto-saving Pricing Source: ${newValue}...`);
    const payload = {
      clientId: Number(selectedClientId),
      businessUnitId: Number(selectedBuId),
      configKey: 'PRICING_SOURCE',
      configValue: newValue,
    };

    try {
      let res;
      if (pricingSourceConfigId) {
        res = await axiosInstance.put(`/client/config/${pricingSourceConfigId}`, payload);
      } else {
        res = await axiosInstance.post('/client/config', payload);
      }

      if (res.data?.success !== false) {
        toast.success(`Pricing Source set to "${newValue}" successfully!`, { id: toastId });
        const cfgData = res.data?.data || res.data;
        if (cfgData && cfgData.id) {
          setPricingSourceConfigId(cfgData.id);
        }
        setShowPricingSourceWarning(false);
      } else {
        toast.error(res.data?.message || 'Failed to save Pricing Source.', { id: toastId });
      }
    } catch (err: any) {
      console.error('Save pricing source error:', err);
      toast.error(err.response?.data?.message || 'Failed to save Pricing Source.', { id: toastId });
    } finally {
      setSavingPricingSource(false);
    }
  };

  // Auto-Match Helper Logic: Order Date has First Preference over Order Date Time
  const autoMatchColumns = useCallback((sysFields: SystemField[], headers: ExcelHeader[]) => {
    const initialMap: Record<number, { columnIndex: number; columnHeader: string; dateFormat: string }> = {};
    const claimedColumns = new Set<number>();
    const orderedSysFields = alignSystemFields(sysFields);

    const cleanStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const assignMapping = (field: SystemField, header: ExcelHeader) => {
      claimedColumns.add(header.columnIndex);
      const fCode = cleanStr(field.fieldCode);
      let defaultDateFormat = '';
      if (field.dataType === 'DATETIME' || fCode === 'orderdatetime') {
        defaultDateFormat = field.dateFormat || 'yyyy-MM-dd HH:mm:ss';
      } else if (field.dataType === 'DATE' || fCode.includes('date')) {
        defaultDateFormat = field.dateFormat || 'yyyy-MM-dd';
      }
      initialMap[field.id] = {
        columnIndex: header.columnIndex,
        columnHeader: header.columnHeader,
        dateFormat: defaultDateFormat,
      };
    };

    // Phase 1: EXACT MATCH (Highest Confidence & Priority)
    // Evaluates aligned fields so ORDER_DATE is checked before ORDER_DATE_TIME
    orderedSysFields.forEach((field) => {
      const fName = cleanStr(field.fieldName);
      const fCode = cleanStr(field.fieldCode);

      const exactHeader = headers.find((h) => {
        if (claimedColumns.has(h.columnIndex)) return false;
        const hName = cleanStr(h.columnHeader);
        return hName === fName || hName === fCode;
      });

      if (exactHeader) {
        assignMapping(field, exactHeader);
      }
    });

    // Phase 2: High-Confidence Pattern / Semantic Matching
    // ORDER_DATE has first preference for any Order Date column
    orderedSysFields.forEach((field) => {
      if (initialMap[field.id]) return; // already mapped in exact match

      const fCode = cleanStr(field.fieldCode);

      const matchedHeader = headers.find((h) => {
        if (claimedColumns.has(h.columnIndex)) return false;
        const hName = cleanStr(h.columnHeader);

        // ORDER_DATE: First preference for Order Date columns (must not be time-specific)
        if (fCode === 'orderdate') {
          const hasTimeKeywords = hName.includes('time') || hName.includes('timestamp');
          if (!hasTimeKeywords) {
            if (
              hName.includes('orderdate') ||
              hName.includes('clientorderdate') ||
              hName.includes('creationdate') ||
              hName === 'orderdt' ||
              hName === 'orddate' ||
              hName === 'date'
            ) {
              return true;
            }
          }
          return false;
        }

        // ORDER_DATE_TIME: Must specifically denote datetime/time
        if (fCode === 'orderdatetime') {
          const hasTimeKeywords = hName.includes('time') || hName.includes('timestamp') || hName.includes('datetime');
          if (hasTimeKeywords) {
            if (
              hName.includes('orderdatetime') ||
              hName.includes('orderdateandtime') ||
              hName.includes('creationdatetime') ||
              hName.includes('clientorderdatetime') ||
              ((hName.includes('order') || hName.includes('clientorder') || hName.includes('creation')) && (hName.includes('datetime') || hName.includes('time') || hName.includes('timestamp')))
            ) {
              return true;
            }
          }
          return false;
        }

        // PO_DATE
        if (fCode === 'podate') {
          return !hName.includes('time') && (hName === 'podate' || hName.includes('purchaseorderdate') || hName.includes('podate'));
        }

        if (fCode === 'clientorderno' && (hName.includes('poorder') || hName.includes('purchaseorder') || hName.includes('orderref') || hName.includes('orderno') || hName.includes('orderid') || hName.includes('clientorderno') || hName.includes('clientordernumber'))) return true;
        if (fCode === 'clientorderlineno' && (hName.includes('orderlineno') || hName.includes('orderline') || hName.includes('lineno') || hName.includes('lineitem'))) return true;
        if (fCode === 'productcode' && (hName.includes('itemcode') || hName.includes('productcode') || hName.includes('sku') || hName.includes('itemsku'))) return true;
        if (fCode === 'productname' && (hName.includes('productname') || hName.includes('itemname') || hName.includes('productdesc') || hName.includes('itemdesc'))) return true;
        if (fCode === 'quantity' && (hName.includes('orderqty') || hName.includes('quantity') || hName.includes('qty'))) return true;
        if (fCode === 'customerfirstname' && (hName.includes('firstname') || hName.includes('memberfirst') || hName.includes('customername') || hName.includes('custname'))) return true;
        if (fCode === 'customerlastname' && (hName.includes('lastname') || hName.includes('memberlast'))) return true;
        if (fCode === 'mobile' && ((hName.includes('mobile') || hName.includes('phone') || hName.includes('telephone') || hName.includes('contactno')) && !hName.includes('alt'))) return true;
        if (fCode === 'alternatemobile' && (hName.includes('altmobile') || hName.includes('altphone') || hName.includes('alternate'))) return true;
        if (fCode === 'email' && (hName.includes('email') || hName.includes('mail'))) return true;
        if (fCode === 'addressline1' && (hName === 'add1' || hName.includes('address1') || hName.includes('addressline1') || hName.includes('addr1'))) return true;
        if (fCode === 'addressline2' && (hName === 'add2' || hName.includes('address2') || hName.includes('addressline2') || hName.includes('addr2'))) return true;
        if (fCode === 'addressline3' && (hName === 'add3' || hName.includes('address3') || hName.includes('addressline3') || hName.includes('addr3'))) return true;
        if (fCode === 'addressline4' && (hName === 'add4' || hName.includes('address4') || hName.includes('addressline4') || hName.includes('addr4'))) return true;
        if (fCode === 'landmark' && hName.includes('landmark')) return true;
        if (fCode === 'city' && (hName === 'city' || hName.includes('city'))) return true;
        if (fCode === 'state' && (hName === 'state' || hName.includes('state'))) return true;
        if (fCode === 'country' && (hName === 'country' || hName.includes('country'))) return true;
        if (fCode === 'pincode' && (hName.includes('postcode') || hName.includes('pincode') || hName.includes('zip') || hName.includes('postalcode'))) return true;
        if (fCode === 'redemptionpoint' && (hName.includes('redemptionpoint') || hName.includes('points') || hName.includes('point'))) return true;
        if (fCode === 'redemptionamount' && (hName.includes('redemptionamount') || hName.includes('pointsvalue') || hName.includes('amount'))) return true;
        if (fCode === 'ponumber' && (hName.includes('ponumber') || hName.includes('pono') || hName.includes('purchaseorderno'))) return true;
        if (fCode === 'redemptiontype' && hName.includes('redemptiontype')) return true;

        return false;
      });

      if (matchedHeader) {
        assignMapping(field, matchedHeader);
      }
    });

    // Phase 3: Fallback for Required ORDER_DATE if still unmapped
    const orderDateField = orderedSysFields.find((f) => cleanStr(f.fieldCode) === 'orderdate');
    if (orderDateField && !initialMap[orderDateField.id]) {
      const fallbackHeader = headers.find((h) => {
        if (claimedColumns.has(h.columnIndex)) return false;
        const hName = cleanStr(h.columnHeader);
        return hName.includes('order') && hName.includes('date');
      });
      if (fallbackHeader) {
        assignMapping(orderDateField, fallbackHeader);
      }
    }

    setFieldMappings(initialMap);
  }, []);

  // Compute map of which Excel column index is used by which System Field
  const usedColumnMap = useMemo(() => {
    const map: Record<number, { sysFieldId: number; fieldName: string }> = {};
    Object.entries(fieldMappings).forEach(([sysIdStr, val]) => {
      if (val && val.columnIndex !== -1 && val.columnHeader) {
        const sysId = Number(sysIdStr);
        const sysField = alignedSystemFields.find((sf) => sf.id === sysId);
        if (sysField) {
          map[val.columnIndex] = {
            sysFieldId: sysId,
            fieldName: sysField.fieldName,
          };
        }
      }
    });
    return map;
  }, [fieldMappings, alignedSystemFields]);

  // Count of uniquely mapped Excel columns
  const mappedColumnCount = useMemo(() => {
    return Object.keys(usedColumnMap).length;
  }, [usedColumnMap]);

  // Sorted Excel Headers (Col 0, Col 1, Col 2, etc.)
  const sortedExcelHeaders = useMemo(() => {
    return [...excelHeaders].sort((a, b) => Number(a.columnIndex ?? 0) - Number(b.columnIndex ?? 0));
  }, [excelHeaders]);

  // Filtered Excel Headers for Reference Panel
  const filteredExcelHeaders = useMemo(() => {
    const q = excelPanelSearch.toLowerCase().trim();
    return sortedExcelHeaders.filter((header) => {
      const isMapped = !!usedColumnMap[header.columnIndex];
      if (excelPanelFilter === 'mapped' && !isMapped) return false;
      if (excelPanelFilter === 'unmapped' && isMapped) return false;

      if (!q) return true;
      const colName = (header.columnHeader || '').toLowerCase();
      const colIdxStr = String(header.columnIndex);
      return (
        colName.includes(q) ||
        colIdxStr === q ||
        `col ${colIdxStr}`.includes(q) ||
        `col #${colIdxStr}`.includes(q) ||
        `[col ${colIdxStr}]`.includes(q) ||
        (isMapped && usedColumnMap[header.columnIndex].fieldName.toLowerCase().includes(q))
      );
    });
  }, [sortedExcelHeaders, excelPanelSearch, excelPanelFilter, usedColumnMap]);

  // Smooth scroll and highlight system field row
  const scrollToSystemField = (fieldId: number) => {
    const rowEl = document.getElementById(`sys-field-row-${fieldId}`);
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      rowEl.classList.add('bg-blue-100/70', 'dark:bg-blue-900/50');
      setTimeout(() => {
        rowEl.classList.remove('bg-blue-100/70', 'dark:bg-blue-900/50');
      }, 1500);
    }
  };

  // Handle selecting an Excel column for a system field with duplicate validation
  const handleSelectColumnForField = (fieldId: number, selectedVal: string) => {
    const currentMapping = fieldMappings[fieldId] || { columnIndex: -1, columnHeader: '', dateFormat: '' };

    if (selectedVal === '') {
      setFieldMappings((prev) => ({
        ...prev,
        [fieldId]: { columnIndex: -1, columnHeader: '', dateFormat: currentMapping.dateFormat },
      }));
      return;
    }

    const colIdx = Number(selectedVal);
    const headerObj = excelHeaders.find((h) => h.columnIndex === colIdx);
    if (!headerObj) return;

    // Duplicate Check Validation
    const existingUse = usedColumnMap[colIdx];
    if (existingUse && existingUse.sysFieldId !== fieldId) {
      toast.error(
        `Column "[Col ${colIdx}] ${headerObj.columnHeader}" is already mapped to "${existingUse.fieldName}". Each Excel column can only be selected once.`
      );
      return;
    }

    setFieldMappings((prev) => ({
      ...prev,
      [fieldId]: {
        columnIndex: colIdx,
        columnHeader: headerObj.columnHeader,
        dateFormat: currentMapping.dateFormat,
      },
    }));
  };

  // Handle Step 1 Upload Submission
  const handleUploadTemplate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedClientId || !selectedBuId) {
      toast.error('Please select both Client and Business Unit.');
      return;
    }
    if (!pricingSourceValue) {
      toast.error('Please select Config Value (Pricing Source).');
      return;
    }
    if (showPricingSourceWarning) {
      toast.error('Cannot proceed. PRICING_SOURCE configuration is missing.');
      return;
    }
    if (!templateName.trim()) {
      toast.error('Please enter a Template Name.');
      return;
    }
    if (!selectedFile) {
      toast.error('Please select an Excel file to upload.');
      return;
    }

    setUploading(true);
    const toastId = toast.loading('Uploading and parsing Excel template headers...');

    const formData = new FormData();
    formData.append('file', selectedFile);

    const queryParams = new URLSearchParams({
      clientId: String(selectedClientId),
      businessUnitId: String(selectedBuId),
      templateName: templateName.trim(),
    });

    if (sheetName.trim()) {
      queryParams.append('sheetName', sheetName.trim());
    }

    if (headerRowNumber) {
      queryParams.append('headerRowNumber', String(headerRowNumber));
    }

    try {
      const response = await axiosInstance.post(
        `/order/client-mapping/template/upload?${queryParams.toString()}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      if (response.data?.success && response.data?.data) {
        toast.success('Template uploaded successfully!', { id: toastId });
        const resData = response.data.data;
        setActiveTemplateId(resData.templateId);
        setExcelHeaders(resData.headers || []);
        const aligned = alignSystemFields(resData.systemFields && resData.systemFields.length > 0 ? resData.systemFields : DEFAULT_SYSTEM_FIELDS);
        setSystemFields(aligned);
        autoMatchColumns(aligned, resData.headers || []);
        setWizardStep(2);
      } else {
        toast.error(response.data?.message || 'Failed to upload template file.', { id: toastId });
      }
    } catch (err: any) {
      console.error('Upload Error:', err);
      toast.error(err.response?.data?.message || 'Upload failed. Please check file format.', { id: toastId });
    } finally {
      setUploading(false);
    }
  };

  // Handle Step 2 Save Mapping Submission
  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!activeTemplateId || !selectedClientId) {
      toast.error('Template ID or Client ID is missing.');
      return;
    }

    // Validate Required Fields
    const unmappedRequired = alignedSystemFields.filter((field) => {
      if (!field.isRequired) return false;
      const m = fieldMappings[field.id];
      return !m || m.columnIndex === -1 || !m.columnHeader;
    });

    if (unmappedRequired.length > 0) {
      const names = unmappedRequired.map((f) => f.fieldName).join(', ');
      toast.error(`Please map all mandatory fields: ${names}`);
      return;
    }

    // Validate No Duplicate Column Mappings
    const usedColIndices = new Set<number>();
    for (const [sysIdStr, mapVal] of Object.entries(fieldMappings)) {
      if (mapVal && mapVal.columnIndex !== -1 && mapVal.columnHeader) {
        if (usedColIndices.has(mapVal.columnIndex)) {
          const dupHeader = excelHeaders.find((h) => h.columnIndex === mapVal.columnIndex);
          toast.error(
            `Duplicate column mapping detected: "[Col ${mapVal.columnIndex}] ${dupHeader?.columnHeader || ''}" is assigned to multiple fields. Each Excel column can only be mapped once.`
          );
          return;
        }
        usedColIndices.add(mapVal.columnIndex);
      }
    }

    setSavingMapping(true);
    const toastId = toast.loading('Saving column mappings...');

    const mappingsArray: MappingRow[] = [];
    Object.entries(fieldMappings).forEach(([sysFieldIdStr, mapVal]) => {
      if (mapVal && mapVal.columnIndex !== -1 && mapVal.columnHeader) {
        mappingsArray.push({
          systemFieldId: Number(sysFieldIdStr),
          columnHeader: mapVal.columnHeader,
          columnIndex: mapVal.columnIndex,
          dateFormat: mapVal.dateFormat?.trim() || null,
          priority: 1,
        });
      }
    });

    // Sort mappings according to aligned system fields order
    const fieldOrderMap = new Map<number, number>();
    alignedSystemFields.forEach((sf, idx) => {
      fieldOrderMap.set(sf.id, idx);
    });
    mappingsArray.sort((a, b) => {
      const orderA = fieldOrderMap.has(a.systemFieldId) ? fieldOrderMap.get(a.systemFieldId)! : 999;
      const orderB = fieldOrderMap.has(b.systemFieldId) ? fieldOrderMap.get(b.systemFieldId)! : 999;
      return orderA - orderB;
    });

    const payload = {
      clientId: Number(selectedClientId),
      templateId: activeTemplateId,
      mappings: mappingsArray,
    };

    try {
      const response = await axiosInstance.post('/order/client-mapping/template/save', payload);
      if (response.data?.success !== false) {
        toast.dismiss(toastId);
        setIsModalOpen(false);
        resetFormState();
        fetchTemplates();
        setFeedbackPopup({
          isOpen: true,
          type: 'success',
          title: 'Success',
          message: 'Column mapping saved successfully!',
        });
      } else {
        toast.dismiss(toastId);
        const errMsg = response.data?.message || 'Failed to save column mappings.';
        setFeedbackPopup({
          isOpen: true,
          type: 'error',
          title: 'Save Failed',
          message: errMsg,
        });
      }
    } catch (err: any) {
      console.error('Save Mapping Error:', err);
      toast.dismiss(toastId);
      const errMsg = err.response?.data?.message || 'Failed to save column mappings. Please try again.';
      setFeedbackPopup({
        isOpen: true,
        type: 'error',
        title: 'Save Failed',
        message: errMsg,
      });
    } finally {
      setSavingMapping(false);
    }
  };

  // Open Edit Mapping for Existing Template
  const handleEditTemplate = async (template: TemplateItem) => {
    setIsViewOnly(true);
    setSelectedClientId(template.clientId);
    setSelectedBuId(template.businessUnitId);
    setTemplateName(template.templateName);
    setSheetName(template.sheetName || 'data');
    setHeaderRowNumber(template.headerRowNumber || 1);
    setActiveTemplateId(template.id);

    const toastId = toast.loading('Loading template details...');
    try {
      const response = await axiosInstance.get(`/order/client-mapping/template/${template.id}`);
      const rawData = response.data;
      const mappingList: any[] = Array.isArray(rawData?.data)
        ? rawData.data
        : Array.isArray(rawData)
        ? rawData
        : [];

      if (mappingList.length > 0) {
        // Extract Excel Headers from mapping array
        const headerMap = new Map<number, string>();
        mappingList.forEach((m) => {
          if (m.columnIndex !== undefined && m.columnIndex !== null && m.columnIndex >= 0) {
            headerMap.set(m.columnIndex, m.columnHeader?.trim() || `Column ${m.columnIndex}`);
          }
        });
        const extractedHeaders: ExcelHeader[] = Array.from(headerMap.entries())
          .map(([columnIndex, columnHeader]) => ({ columnIndex, columnHeader }))
          .sort((a, b) => a.columnIndex - b.columnIndex);

        // Extract System Fields from mapping array
        const fieldMap = new Map<number, SystemField>();
        mappingList.forEach((m) => {
          fieldMap.set(m.systemFieldId, {
            id: m.systemFieldId,
            fieldCode: m.fieldCode,
            fieldName: m.fieldName,
            targetColumn: m.targetColumn,
            dataType: m.dataType,
            isRequired: m.isRequired,
            dateFormat: m.dateFormat || undefined,
          });
        });

        // Merge with existing preloaded systemFields & DEFAULT_SYSTEM_FIELDS so all unmapped system fields are also displayed
        const extractedFields = Array.from(fieldMap.values());
        
        systemFields.forEach((sf) => {
          if (!fieldMap.has(sf.id)) {
            extractedFields.push(sf);
            fieldMap.set(sf.id, sf);
          }
        });

        DEFAULT_SYSTEM_FIELDS.forEach((dsf) => {
          if (!fieldMap.has(dsf.id)) {
            extractedFields.push(dsf);
            fieldMap.set(dsf.id, dsf);
          }
        });

        // Populate fieldMappings state map
        const mapState: Record<number, { columnIndex: number; columnHeader: string; dateFormat: string }> = {};
        mappingList.forEach((m) => {
          mapState[m.systemFieldId] = {
            columnIndex: m.columnIndex,
            columnHeader: m.columnHeader,
            dateFormat: m.dateFormat || '',
          };
        });

        const aligned = alignSystemFields(extractedFields);
        setExcelHeaders(extractedHeaders);
        setSystemFields(aligned);
        setFieldMappings(mapState);

        setWizardStep(2);
        setIsModalOpen(true);
        toast.dismiss(toastId);
      } else if (rawData?.data?.headers || rawData?.headers) {
        // Alternative response structure fallback
        const dataObj = rawData.data || rawData;
        const aligned = alignSystemFields(dataObj.systemFields && dataObj.systemFields.length > 0 ? dataObj.systemFields : DEFAULT_SYSTEM_FIELDS);
        setExcelHeaders(dataObj.headers || []);
        setSystemFields(aligned);
        if (dataObj.mappings && Array.isArray(dataObj.mappings)) {
          const mapState: Record<number, { columnIndex: number; columnHeader: string; dateFormat: string }> = {};
          dataObj.mappings.forEach((m: any) => {
            mapState[m.systemFieldId] = {
              columnIndex: m.columnIndex,
              columnHeader: m.columnHeader,
              dateFormat: m.dateFormat || '',
            };
          });
          setFieldMappings(mapState);
        } else {
          autoMatchColumns(aligned, dataObj.headers || []);
        }
        setWizardStep(2);
        setIsModalOpen(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Failed to load template configuration details.', { id: toastId });
      }
    } catch (err: any) {
      console.error('Fetch template detail error:', err);
      toast.error('Could not load template details. You can re-upload to map.', { id: toastId });
    }
  };

    // Open Date Format Edit Modal for a Template
  const handleOpenDateEditModal = async (template: TemplateItem) => {
    setDateEditTemplate(template);
    setDateEditBatchId('');
    setIsDateEditModalOpen(true);
    setLoadingDateEdit(true);

    try {
      const response = await axiosInstance.get(`/order/client-mapping/template/${template.id}`);
      const rawData = response.data;
      const mappingList: any[] = Array.isArray(rawData?.data)
        ? rawData.data
        : Array.isArray(rawData)
        ? rawData
        : [];

      // Extract all date/datetime fields mapped in this template
      const foundDateItems: { fieldCode: string; fieldName: string; dateFormat: string }[] = [];

      mappingList.forEach((m: any) => {
        const isDateType = m.dataType === 'DATE' || m.dataType === 'DATETIME';
        const isDateCode = (m.fieldCode || '').toUpperCase().includes('DATE');
        const isDateCol = (m.targetColumn || '').toLowerCase().includes('date');

        if (isDateType || isDateCode || isDateCol) {
          foundDateItems.push({
            fieldCode: m.fieldCode || 'ORDER_DATE',
            fieldName: m.fieldName || m.fieldCode || 'Order Date',
            dateFormat: m.dateFormat || 'dd/MM/yyyy',
          });
        }
      });

      // If no date fields were found in mapping, provide default standard date fields
      if (foundDateItems.length === 0) {
        foundDateItems.push(
          { fieldCode: 'ORDER_DATE', fieldName: 'Order Date', dateFormat: 'dd/MM/yyyy' }
        );
      }

      foundDateItems.sort((a, b) => {
        const codeA = (a.fieldCode || '').toUpperCase();
        const codeB = (b.fieldCode || '').toUpperCase();
        if (codeA === 'ORDER_DATE' && codeB === 'ORDER_DATE_TIME') return -1;
        if (codeA === 'ORDER_DATE_TIME' && codeB === 'ORDER_DATE') return 1;
        return 0;
      });

      setDateEditItems(foundDateItems);
    } catch (err: any) {
      console.warn('Failed to load template details for date format edit:', err);
      // Fallback: provide standard order date fields so user can still update
      setDateEditItems([
        { fieldCode: 'ORDER_DATE', fieldName: 'Order Date', dateFormat: 'dd/MM/yyyy' },
        { fieldCode: 'PO_DATE', fieldName: 'PO Date', dateFormat: 'dd/MM/yyyy' },
      ]);
    } finally {
      setLoadingDateEdit(false);
    }
  };

  const handleAddDateField = () => {
    const existingCodes = new Set(dateEditItems.map((i) => i.fieldCode));
    let nextCode = 'ORDER_DATE';
    let nextName = 'Order Date';
    if (existingCodes.has('ORDER_DATE')) {
      if (!existingCodes.has('ORDER_DATE_TIME')) {
        nextCode = 'ORDER_DATE_TIME';
        nextName = 'Order Date Time';
      } else if (!existingCodes.has('PO_DATE')) {
        nextCode = 'PO_DATE';
        nextName = 'PO Date';
      } else {
        nextCode = `DATE_FIELD_${dateEditItems.length + 1}`;
        nextName = `Date Field #${dateEditItems.length + 1}`;
      }
    }
    setDateEditItems((prev) => [
      ...prev,
      { fieldCode: nextCode, fieldName: nextName, dateFormat: 'dd/MM/yyyy' },
    ]);
  };

  const handleRemoveDateField = (index: number) => {
    setDateEditItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateDateFieldItem = (index: number, key: 'fieldCode' | 'dateFormat', value: string) => {
    setDateEditItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [key]: value } : item))
    );
  };

  // Save Date Format via PATCH/PUT /order/client-mapping/template/{templateId}/date-format
  const handleSaveDateFormat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateEditTemplate) return;

    const validItems = dateEditItems
      .filter((item) => item.fieldCode.trim() && item.dateFormat.trim())
      .map((item) => ({
        fieldCode: item.fieldCode.trim(),
        dateFormat: item.dateFormat.trim(),
      }));

    if (validItems.length === 0) {
      toast.warning('Please configure at least one date field and format.');
      return;
    }

    setSavingDateEdit(true);
    const toastId = toast.loading(`Updating date formats for "${dateEditTemplate.templateName}"...`);

    const payload: any = {
      items: validItems,
    };
    if (dateEditBatchId.trim()) {
      payload.batchId = Number(dateEditBatchId.trim()) || dateEditBatchId.trim();
    }

    try {
      const endpoint = `/order/client-mapping/template/${dateEditTemplate.id}/date-format`;
      let res;
      try {
        res = await axiosInstance.patch(endpoint, payload);
      } catch (patchErr: any) {
        if (patchErr?.response?.status === 405 || patchErr?.response?.status === 404) {
          res = await axiosInstance.put(endpoint, payload);
        } else {
          throw patchErr;
        }
      }

      const successMsg = res?.data?.message || 'Template date format updated successfully!';
      toast.success(
        dateEditBatchId.trim()
          ? `${successMsg} Batch #${dateEditBatchId.trim()} queued for re-parsing.`
          : successMsg,
        { id: toastId }
      );

      setIsDateEditModalOpen(false);
      setDateEditTemplate(null);
      fetchTemplates();
    } catch (err: any) {
      console.error('Failed to update template date format:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to update date formats.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSavingDateEdit(false);
    }
  };


  // Delete Mapping Template
  const handleDeleteTemplate = async (template: TemplateItem) => {
    if (!window.confirm(`Are you sure you want to delete mapping template "${template.templateName}"?`)) {
      return;
    }

    const toastId = toast.loading('Deleting mapping template...');
    try {
      let success = false;
      try {
        const response = await axiosInstance.delete(`/order/client-mapping/template/${template.id}`);
        if (response.data?.success !== false) {
          success = true;
        }
      } catch (err: any) {
        if (err.response?.status === 404 || err.response?.status === 405) {
          // Fallback to soft-delete via PUT active: false
          const putRes = await axiosInstance.put(`/order/client-mapping/template/${template.id}`, {
            templateName: template.templateName,
            sheetName: template.sheetName || 'Sheet1',
            headerRowNumber: template.headerRowNumber || 1,
            active: false,
          });
          if (putRes.data?.success !== false) {
            success = true;
          }
        } else {
          throw err;
        }
      }

      toast.dismiss(toastId);
      setFeedbackPopup({
        isOpen: true,
        type: 'success',
        title: 'Template Deleted',
        message: `Mapping template "${template.templateName}" has been successfully deleted.`,
      });
      fetchTemplates();
    } catch (err: any) {
      console.error('Delete template error:', err);
      toast.dismiss(toastId);
      const errMsg = err.response?.data?.message || 'Failed to delete template.';
      setFeedbackPopup({
        isOpen: true,
        type: 'error',
        title: 'Delete Failed',
        message: errMsg,
      });
    }
  };

  // Toggle Template Active / Inactive Status (PUT /order/client-mapping/template/{id})
  const handleToggleStatus = async (template: TemplateItem) => {
    const newStatus = template.active === false ? true : false;
    const actionLabel = newStatus ? 'Activate' : 'Inactivate';
    
    const payload = {
      templateName: template.templateName,
      sheetName: template.sheetName || 'Sheet1',
      headerRowNumber: template.headerRowNumber || 1,
      active: newStatus,
    };

    const toastId = toast.loading(`${actionLabel}ing template...`);
    try {
      const response = await axiosInstance.put(`/order/client-mapping/template/${template.id}`, payload);
      if (response.data?.success !== false) {
        toast.dismiss(toastId);
        setFeedbackPopup({
          isOpen: true,
          type: 'success',
          title: 'Status Updated',
          message: `Template "${template.templateName}" has been successfully ${newStatus ? 'activated' : 'inactivated'}.`,
        });
        fetchTemplates();
      } else {
        toast.dismiss(toastId);
        const errMsg = response.data?.message || `Failed to ${actionLabel.toLowerCase()} template.`;
        setFeedbackPopup({
          isOpen: true,
          type: 'error',
          title: 'Update Failed',
          message: errMsg,
        });
      }
    } catch (err: any) {
      console.error('Toggle status error:', err);
      toast.dismiss(toastId);
      const errMsg = err.response?.data?.message || `Failed to ${actionLabel.toLowerCase()} template. Please try again.`;
      setFeedbackPopup({
        isOpen: true,
        type: 'error',
        title: 'Update Failed',
        message: errMsg,
      });
    }
  };

  // Reset Modal Form State
  const resetFormState = () => {
    setSelectedClientId('');
    setSelectedBuId('');
    setModalClientSearch('');
    setIsModalClientDropdownOpen(false);
    setHighlightedModalClientIndex(0);
    setTemplateName('');
    setSheetName('');
    setHeaderRowNumber('');
    setSelectedFile(null);
    setShowPricingSourceWarning(false);
    setWizardStep(1);
    setActiveTemplateId(null);
    setExcelHeaders([]);
    setSystemFields([]);
    setFieldMappings({});
    setIsViewOnly(false);
    setOpenDropdownFieldId(null);
  };

  // Client lookup map for fast rendering
  const clientMap = useMemo(() => {
    const map: Record<number, ClientItem> = {};
    clients.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [clients]);

  // Download Sample File via API GET /order/client-mapping/template/download/client/{clientId}?businessUnitId={businessUnitId}
  const [downloadingTemplateId, setDownloadingTemplateId] = useState<number | null>(null);
  // Date Format Edit Modal State
  const [isDateEditModalOpen, setIsDateEditModalOpen] = useState<boolean>(false);
  const [dateEditTemplate, setDateEditTemplate] = useState<TemplateItem | null>(null);
  const [dateEditItems, setDateEditItems] = useState<{ fieldCode: string; fieldName: string; dateFormat: string }[]>([]);
  const [dateEditBatchId, setDateEditBatchId] = useState<string>('');
  const [loadingDateEdit, setLoadingDateEdit] = useState<boolean>(false);
  const [savingDateEdit, setSavingDateEdit] = useState<boolean>(false);

  const handleDownloadSampleFile = async (template: TemplateItem) => {
    if (!template.id) return;
    setDownloadingTemplateId(template.id);
    const toastId = toast.loading(`Downloading sample file for "${template.templateName}"...`);
    try {
      const endpoint = template.clientId
        ? `/order/client-mapping/template/download/client/${template.clientId}`
        : `/order/client-mapping/template/download/${template.id}`;

      const params: Record<string, any> = {};
      if (template.businessUnitId) {
        params.businessUnitId = template.businessUnitId;
      }

      const response = await axiosInstance.get(endpoint, {
        params,
        responseType: 'blob',
      });

      // Extract filename from header if available
      const contentDisposition = typeof response.headers['content-disposition'] === 'string'
        ? response.headers['content-disposition']
        : undefined;
      let filename = template.originalFileName || `${template.templateName || 'template'}_${template.id}.xlsx`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';\n]+)["']?/i);
        if (match && match[1]) {
          filename = decodeURIComponent(match[1].trim());
        }
      }
      if (!filename.includes('.')) {
        filename += '.xlsx';
      }

      const contentType = typeof response.headers['content-type'] === 'string'
        ? response.headers['content-type']
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

      const blob = new Blob([response.data], {
        type: contentType,
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success('Sample file downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Download sample file error:', err);
      let errorMsg = 'Failed to download sample file.';
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          errorMsg = parsed.message || parsed.error || errorMsg;
        } catch {
          // ignore
        }
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      toast.error(errorMsg, { id: toastId });
    } finally {
      setDownloadingTemplateId(null);
    }
  };

  // Client options for Searchable Filter
  const filteredFilterClients = useMemo(() => {
    if (!clientFilterSearch.trim()) return clients;
    const q = clientFilterSearch.toLowerCase();
    return clients.filter((c) => {
      const name = (c.clientName || '').toLowerCase();
      const code = (c.clientCode || '').toLowerCase();
      return name.includes(q) || code.includes(q);
    });
  }, [clients, clientFilterSearch]);

  const selectableFilterOptions = useMemo(() => {
    const list: Array<{ id: number | ''; label: string }> = [];
    if (!clientFilterSearch || 'all clients select'.includes(clientFilterSearch.toLowerCase())) {
      list.push({ id: '', label: 'All Clients' });
    }
    filteredFilterClients.forEach((c) => {
      list.push({ id: c.id, label: `${c.clientName} (${c.clientCode})` });
    });
    return list;
  }, [clientFilterSearch, filteredFilterClients]);

  useEffect(() => {
    setHighlightedFilterIndex(0);
  }, [clientFilterSearch, isClientFilterOpen]);

  const handleSelectFilterClient = (id: number | '') => {
    setClientFilter(id);
    setCurrentPage(1);
    setIsClientFilterOpen(false);
    setClientFilterSearch('');
    setHighlightedFilterIndex(0);
  };

  const selectedFilterClientObj = clients.find((c) => c.id === clientFilter);

  // Filtered Templates List
  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const client = clientMap[t.clientId];
      const clientName = client?.clientName || '';
      const buName = client?.businessUnits?.find((b) => b.id === t.businessUnitId)?.unitName || '';
      const matchesSearch =
        t.templateName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.originalFileName && t.originalFileName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        buName.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesClientFilter = !clientFilter || t.clientId === Number(clientFilter);
      return matchesSearch && matchesClientFilter;
    });
  }, [templates, searchQuery, clientFilter, clientMap]);

  // Paginated Templates List
  const totalPages = Math.ceil(filteredTemplates.length / itemsPerPage) || 1;
  const paginatedTemplates = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredTemplates.slice(start, start + itemsPerPage);
  }, [filteredTemplates, currentPage]);

  return (
    <div className="space-y-6 pb-12 w-full">
      {/* Filters & Search Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by template, client, file..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end flex-wrap">
          {/* Searchable Client Filter Dropdown */}
          <div className="relative min-w-[210px] sm:w-60" ref={clientFilterRef}>
            <button
              type="button"
              onClick={() => {
                setIsClientFilterOpen((prev) => !prev);
                setTimeout(() => clientFilterInputRef.current?.focus(), 50);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                  e.preventDefault();
                  setIsClientFilterOpen(true);
                  setTimeout(() => clientFilterInputRef.current?.focus(), 50);
                }
              }}
              className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 px-3 text-xs text-slate-800 dark:text-white flex items-center justify-between text-left transition-all hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
            >
              <div className="flex items-center gap-2 truncate mr-1.5">
                <Filter size={13} className="text-slate-400 shrink-0" />
                <span className={`truncate ${clientFilter ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400 font-medium'}`}>
                  {selectedFilterClientObj ? `${selectedFilterClientObj.clientName} (${selectedFilterClientObj.clientCode})` : 'All Clients'}
                </span>
              </div>
              <ChevronDown size={14} className={`text-slate-400 shrink-0 transition-transform duration-150 ${isClientFilterOpen ? 'rotate-180 text-blue-600' : ''}`} />
            </button>

            {/* Dropdown with search in list */}
            {isClientFilterOpen && (
              <div className="absolute right-0 top-full mt-1 w-full min-w-[260px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                {/* Search Input */}
                <div className="p-2 border-b border-slate-100 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-900/40">
                  <div className="relative flex items-center">
                    <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                    <input
                      ref={clientFilterInputRef}
                      type="text"
                      value={clientFilterSearch}
                      onChange={(e) => setClientFilterSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedFilterIndex((prev) => (prev < selectableFilterOptions.length - 1 ? prev + 1 : 0));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedFilterIndex((prev) => (prev > 0 ? prev - 1 : selectableFilterOptions.length - 1));
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          const target = selectableFilterOptions[highlightedFilterIndex] || selectableFilterOptions[0];
                          if (target) {
                            handleSelectFilterClient(target.id);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setIsClientFilterOpen(false);
                        }
                      }}
                      placeholder="Search client (or use ↑↓)..."
                      className="w-full h-7 pl-8 pr-7 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {clientFilterSearch && (
                      <button
                        type="button"
                        onClick={() => setClientFilterSearch('')}
                        className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Options List */}
                <div className="max-h-56 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                  {selectableFilterOptions.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No clients found
                    </div>
                  ) : (
                    selectableFilterOptions.map((opt, idx) => {
                      const isSelected = clientFilter === opt.id;
                      const isHighlighted = idx === highlightedFilterIndex;
                      return (
                        <button
                          key={opt.id === '' ? 'all-clients' : `client-filter-${opt.id}`}
                          type="button"
                          ref={(el) => {
                            if (isHighlighted && el) {
                              el.scrollIntoView({ block: 'nearest' });
                            }
                          }}
                          onMouseEnter={() => setHighlightedFilterIndex(idx)}
                          onClick={() => handleSelectFilterClient(opt.id)}
                          className={`w-full px-2.5 py-1.5 text-xs text-left rounded-lg flex items-center justify-between transition-colors ${
                            isHighlighted
                              ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 font-bold ring-1 ring-blue-500/30'
                              : isSelected
                              ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                          }`}
                        >
                          <span className="truncate mr-2">{opt.label}</span>
                          {isSelected && <Check size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={fetchTemplates}
            disabled={loadingTemplates}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shadow-2xs shrink-0"
            title="Refresh Templates"
          >
            <RefreshCw size={16} className={loadingTemplates ? 'animate-spin text-blue-600' : ''} />
          </button>

          <button
            type="button"
            onClick={() => {
              resetFormState();
              setIsModalOpen(true);
            }}
            className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all duration-150 flex items-center gap-2 hover:scale-[1.02] shrink-0 cursor-pointer"
          >
            <Plus size={16} />
            <span>Create New Mapping</span>
          </button>
        </div>
      </div>

        {/* Templates Table Container */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="p-4 pl-6 w-16">S.No</th>
                  <th className="p-4">Client</th>
                  <th className="p-4">Business Unit</th>
                  <th className="p-4">Template Name</th>
                  <th className="p-4">Original File</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Sample File</th>
                  <th className="p-4 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {loadingTemplates || loadingClients ? (
                  <tr>
                    <td colSpan={8} className="p-12 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 size={24} className="animate-spin text-blue-600" />
                        <span>Loading column mapping templates...</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedTemplates.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FileSpreadsheet size={32} className="text-slate-300 dark:text-slate-700" />
                        <span className="font-semibold text-slate-600 dark:text-slate-400">No Mapping Templates Found</span>
                        <span className="text-xs text-slate-400">Click &quot;Create New Mapping&quot; to upload an Excel template file.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedTemplates.map((template, idx) => {
                    const client = clientMap[template.clientId];
                    const clientName = client?.clientName || `Client #${template.clientId}`;
                    const buName = client?.businessUnits?.find((b) => b.id === template.businessUnitId)?.unitName || `Unit #${template.businessUnitId}`;
                    const serialNumber = (currentPage - 1) * itemsPerPage + idx + 1;

                    return (
                      <tr 
                        key={template.id} 
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="p-4 pl-6 font-mono font-medium text-slate-500 dark:text-slate-400">
                          {serialNumber}
                        </td>
                        <td className="p-4 font-semibold text-slate-800 dark:text-slate-100">
                          <div className="flex items-center gap-2">
                            <Building2 size={15} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
                            <span>{clientName}</span>
                          </div>
                        </td>
                        <td className="p-4 text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                            {buName}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-slate-800 dark:text-white">
                          {template.templateName}
                        </td>
                        <td className="p-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-xs truncate" title={template.originalFileName}>
                          {template.originalFileName || '-'}
                        </td>
                        <td className="p-4 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            template.active !== false
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${template.active !== false ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {template.active !== false ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="p-4 text-center">
                          <button
                            type="button"
                            disabled={downloadingTemplateId === template.id}
                            onClick={() => handleDownloadSampleFile(template)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-semibold text-[11px] transition-colors disabled:opacity-50 cursor-pointer shadow-2xs hover:shadow-xs"
                            title={template.originalFileName ? `Download ${template.originalFileName}` : `Download template #${template.id}`}
                          >
                            {downloadingTemplateId === template.id ? (
                              <Loader2 size={13} className="animate-spin text-blue-600 dark:text-blue-400" />
                            ) : (
                              <Download size={13} />
                            )}
                            <span>{downloadingTemplateId === template.id ? 'Downloading...' : 'Download'}</span>
                          </button>
                        </td>
                        <td className="p-4 pr-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteTemplate(template)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-[11px] transition-all bg-red-50 hover:bg-red-600 hover:text-white dark:bg-red-950/40 text-red-600 dark:text-red-400 cursor-pointer"
                              title="Delete Mapping Template"
                            >
                              <Trash2 size={13} />
                              <span>Delete Mapping</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenDateEditModal(template)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-600 hover:text-white dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 font-semibold text-[11px] transition-all shadow-2xs hover:shadow-xs cursor-pointer border border-amber-200/60 dark:border-amber-800/40"
                              title="Edit Template Date Formats"
                            >
                              <Calendar size={13} />
                              <span>Edit Dates</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleEditTemplate(template)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-600 hover:text-white dark:bg-slate-800 dark:hover:bg-blue-600 text-slate-700 dark:text-slate-200 font-semibold text-[11px] transition-all"
                            >
                              <Eye size={13} />
                              <span>View Mapping</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredTemplates.length > 0 && (
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50/50 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
              <div>
                Showing <span className="font-semibold text-slate-700 dark:text-slate-300">{(currentPage - 1) * itemsPerPage + 1}</span> to{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{Math.min(currentPage * itemsPerPage, filteredTemplates.length)}</span> of{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{filteredTemplates.length}</span> templates
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="px-3 py-1 font-semibold text-slate-700 dark:text-slate-300">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

      {/* CREATE / EDIT MAPPING MODAL & WIZARD */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className={`bg-white dark:bg-slate-900 w-full ${wizardStep === 2 ? 'max-w-[95vw] 2xl:max-w-7xl' : 'max-w-5xl'} rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 my-8 overflow-hidden flex flex-col max-h-[92vh] transition-all duration-200`}>
            
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                  <FileSpreadsheet size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">
                    {wizardStep === 1
                      ? 'Upload Excel Column Template'
                      : isViewOnly
                      ? `View Column Mapping - ${templateName}`
                      : `Configure Column Mapping - ${templateName}`}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {wizardStep === 1
                      ? 'Step 1 of 2: Upload Excel file & template identifiers'
                      : isViewOnly
                      ? 'View Excel header to system order ingestion field mappings'
                      : 'Step 2 of 2: Map Excel headers to system order ingestion fields'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isViewOnly && activeTemplateId && (
                  <button
                    type="button"
                    onClick={() => {
                      const tmpl = templates.find((t) => t.id === activeTemplateId);
                      if (tmpl) handleOpenDateEditModal(tmpl);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-600 hover:text-white dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 font-semibold text-xs transition-all shadow-2xs border border-amber-200/60 dark:border-amber-800/40 cursor-pointer"
                    title="Edit Date Formats for this template"
                  >
                    <Calendar size={14} />
                    <span>Edit Dates</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetFormState();
                  }}
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Pricing Source Missing Alert Popup */}
            {showPricingSourceWarning && (
              <div className="mx-6 mt-6 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-900 dark:text-amber-300 text-xs flex items-center gap-2.5 animate-in fade-in">
                <AlertTriangle size={17} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <div>
                  <span className="font-bold block">Pricing Source Required</span>
                  <span>{pricingSourceWarningMessage || 'Please select Config Value (Pricing Source) below. It will auto-save automatically.'}</span>
                </div>
              </div>
            )}

            {/* Modal Body - Step 1: Upload Form */}
            {wizardStep === 1 && (
              <form onSubmit={handleUploadTemplate} className="p-6 space-y-6 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Select Client (Searchable Dropdown) */}
                  <div className="space-y-1.5 relative" ref={modalClientDropdownRef}>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                      <span>Select Client <span className="text-red-500">*</span></span>
                      {loadingClients && <span className="text-[10px] text-slate-400 font-normal">Loading...</span>}
                    </label>
                    <button
                      type="button"
                      disabled={loadingClients}
                      onClick={() => {
                        setIsModalClientDropdownOpen((prev) => !prev);
                        setTimeout(() => modalClientInputRef.current?.focus(), 50);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                          e.preventDefault();
                          setIsModalClientDropdownOpen(true);
                          setTimeout(() => modalClientInputRef.current?.focus(), 50);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white flex items-center justify-between text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      <span className={`truncate mr-2 ${selectedClientId ? 'text-slate-900 dark:text-white font-semibold' : 'text-slate-400 dark:text-slate-500 font-normal'}`}>
                        {selectedModalClientName}
                      </span>
                      <ChevronDown size={14} className={`text-slate-400 shrink-0 transition-transform duration-150 ${isModalClientDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
                    </button>

                    {/* Searchable Dropdown Menu */}
                    {isModalClientDropdownOpen && (
                      <div className="absolute left-0 top-full mt-1 w-full min-w-[280px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                        {/* Search Input */}
                        <div className="p-2 border-b border-slate-100 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-900/40">
                          <div className="relative flex items-center">
                            <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                            <input
                              ref={modalClientInputRef}
                              type="text"
                              value={modalClientSearch}
                              onChange={(e) => setModalClientSearch(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  setHighlightedModalClientIndex((prev) => (prev < selectableModalClientOptions.length - 1 ? prev + 1 : 0));
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  setHighlightedModalClientIndex((prev) => (prev > 0 ? prev - 1 : selectableModalClientOptions.length - 1));
                                } else if (e.key === 'Enter') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const target = selectableModalClientOptions[highlightedModalClientIndex] || selectableModalClientOptions[0];
                                  if (target) {
                                    handleSelectModalClient(target.id);
                                  }
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setIsModalClientDropdownOpen(false);
                                }
                              }}
                              placeholder="Search client (or use ↑↓)..."
                              className="w-full h-8 pl-8 pr-7 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                            {modalClientSearch && (
                              <button
                                type="button"
                                onClick={() => setModalClientSearch('')}
                                className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Options List */}
                        <div className="max-h-56 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                          {selectableModalClientOptions.length === 0 ? (
                            <div className="p-3 text-center text-xs text-slate-400">
                              No clients found
                            </div>
                          ) : (
                            selectableModalClientOptions.map((opt, idx) => {
                              const isSelected = selectedClientId === opt.id;
                              const isHighlighted = idx === highlightedModalClientIndex;
                              return (
                                <button
                                  key={opt.id === '' ? 'select-default-modal-client' : `modal-client-${opt.id}`}
                                  type="button"
                                  ref={(el) => {
                                    if (isHighlighted && el) {
                                      el.scrollIntoView({ block: 'nearest' });
                                    }
                                  }}
                                  onMouseEnter={() => setHighlightedModalClientIndex(idx)}
                                  onClick={() => handleSelectModalClient(opt.id)}
                                  className={`w-full px-2.5 py-1.5 text-xs text-left rounded-lg flex items-center justify-between transition-colors ${
                                    isHighlighted
                                      ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 font-bold ring-1 ring-blue-500/30'
                                      : isSelected
                                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                                  }`}
                                >
                                  <span className="truncate mr-2">{opt.label}</span>
                                  {isSelected && <Check size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Select Business Unit */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Select Business Unit <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      disabled={!selectedClientId}
                      value={selectedBuId}
                      onChange={(e) => handleBuChange(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors disabled:opacity-50"
                    >
                      <option value="">Select Business Unit</option>
                      {availableBusinessUnits.map((bu) => (
                        <option key={bu.id} value={bu.id}>
                          {bu.unitName || `Unit #${bu.id}`} ({bu.unitCode || 'B2C'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Config Value (Pricing Source) - Auto Saves on Selection */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                      <span>
                        Config Value (Pricing Source) <span className="text-red-500">*</span>
                      </span>
                      {checkingPricingSource ? (
                        <span className="text-[10px] text-blue-500 flex items-center gap-1 font-normal">
                          <Loader2 size={11} className="animate-spin" /> Checking...
                        </span>
                      ) : savingPricingSource ? (
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 flex items-center gap-1 font-bold">
                          <Loader2 size={11} className="animate-spin" /> Auto-saving...
                        </span>
                      ) : pricingSourceConfigId && pricingSourceValue ? (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                          <Check size={11} /> Saved (ID: {pricingSourceConfigId})
                        </span>
                      ) : null}
                    </label>
                    <select
                      required
                      disabled={!selectedBuId || checkingPricingSource || savingPricingSource}
                      value={pricingSourceValue}
                      onChange={(e) => handlePricingSourceChange(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 ${
                        !selectedBuId
                          ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-400'
                          : pricingSourceValue
                          ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-white'
                          : 'border-amber-300 dark:border-amber-700 bg-amber-50/30 dark:bg-amber-950/20 text-slate-700 dark:text-slate-300 ring-1 ring-amber-400/30'
                      }`}
                    >
                      <option value="">Select</option>
                      {pricingSourceOptions.map((opt: any, idx: number) => {
                        const val = opt.source || opt.value || opt.code || opt;
                        const label = opt.source || opt.name || opt.description || val;
                        return (
                          <option key={opt.code || opt.id || idx} value={val}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                    {!selectedBuId ? (
                      <p className="text-[10px] text-slate-400">Select Client and Business Unit first</p>
                    ) : !pricingSourceValue ? (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                        Selecting a value will auto-save the pricing source
                      </p>
                    ) : null}
                  </div>

                  {/* Template Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Template Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      placeholder="e.g. Axis Bank Order File Template"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                    />
                  </div>

                  {/* Sheet Name & Header Row */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Sheet Name <span className="text-xs font-normal text-slate-400">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={sheetName}
                        onChange={(e) => setSheetName(e.target.value)}
                        placeholder="Leave blank for first sheet (or enter sheet name)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Header Row # <span className="text-xs font-normal text-slate-400">(Optional)</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={headerRowNumber}
                        onChange={(e) => setHeaderRowNumber(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="Leave blank for row 1 (or enter row #)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* File Dropzone */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Sample Excel File (.xlsx, .xls) <span className="text-red-500">*</span>
                  </label>
                  <div className="border-2 border-dashed border-slate-200 dark:border-slate-700/80 rounded-2xl p-6 text-center hover:border-blue-500 transition-colors bg-slate-50/40 dark:bg-slate-800/20">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      required
                      id="excel-file-input"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setSelectedFile(file);
                        if (file && !templateName) {
                          const baseName = file.name.replace(/\.[^/.]+$/, "");
                          setTemplateName(baseName);
                        }
                      }}
                      className="hidden"
                    />
                    <label htmlFor="excel-file-input" className="cursor-pointer flex flex-col items-center justify-center gap-2">
                      <UploadCloud size={32} className="text-blue-600 dark:text-blue-400" />
                      {selectedFile ? (
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-white">{selectedFile.name}</p>
                          <p className="text-[11px] text-slate-400">{(selectedFile.size / 1024).toFixed(1)} KB - Click to replace</p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Click to select or drag and drop Excel sample file
                          </p>
                          <p className="text-[11px] text-slate-400">Supports .xlsx, .xls format files</p>
                        </div>
                      )}
                    </label>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      resetFormState();
                    }}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={uploading || checkingPricingSource || savingPricingSource || !pricingSourceValue || showPricingSourceWarning}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all duration-150 flex items-center gap-2 hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploading ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Uploading & Parsing Headers...</span>
                      </>
                    ) : (
                      <>
                        <span>Next: Map Columns</span>
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Modal Body - Step 2: Mapping Grid */}
            {wizardStep === 2 && (
              <form onSubmit={handleSaveMapping} className="p-6 space-y-6 overflow-y-auto flex-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 text-xs gap-3">
                  <div className="flex items-center gap-3 text-blue-900 dark:text-blue-300">
                    <Sparkles size={18} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
                    <div>
                      <span className="font-bold">Auto-Matched Columns: </span>
                      <span>Review system field mappings below. Required fields must be mapped before saving.</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setIsExcelPanelVisible((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        isExcelPanelVisible
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-slate-700/50'
                      }`}
                      title="Toggle Uploaded Excel Columns Reference Panel"
                    >
                      <FileSpreadsheet size={13} />
                      <span>{isExcelPanelVisible ? 'Hide Excel Columns' : 'Show Excel Columns'} ({excelHeaders.length})</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200">
                      Mapped Excel Columns: <strong className="text-blue-600 dark:text-blue-400">{mappedColumnCount} / {excelHeaders.length}</strong>
                    </span>
                    <span>System Fields: <strong className="text-blue-600 dark:text-blue-400">{alignedSystemFields.length}</strong></span>
                  </div>
                </div>

                {/* Content Layout: Mapping Table + Uploaded Excel Columns Reference Panel */}
                <div className="flex flex-col lg:flex-row gap-5 items-stretch h-auto lg:h-[580px] xl:h-[620px] lg:max-h-[64vh] lg:min-h-[480px]">
                  
                  {/* Mapping Table */}
                  <div className={`flex-1 min-w-0 w-full flex flex-col border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs h-[480px] lg:h-full min-h-0 ${
                    excelPanelSide === 'left' && isExcelPanelVisible ? 'lg:order-2' : 'lg:order-1'
                  }`}>
                    <div className="flex-1 overflow-y-auto min-h-0">
                      
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 z-10">
                        <tr>
                          <th className="p-3.5 pl-5 w-1/3">System Order Field</th>
                          <th className="p-3.5 w-1/6">Requirement</th>
                          <th className="p-3.5 w-2/5">Excel File Header Column</th>
                          <th className="p-3.5 pr-5 w-1/5">Date Format (If Applicable)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {alignedSystemFields.map((field) => {
                          const currentMapping = fieldMappings[field.id] || { columnIndex: -1, columnHeader: '', dateFormat: '' };
                          const isMapped = currentMapping.columnIndex !== -1 && currentMapping.columnHeader !== '';
                          const isDateTime = field.dataType === 'DATETIME' || field.fieldCode === 'ORDER_DATE_TIME';
                          const isDate = field.dataType === 'DATE' || field.fieldCode === 'ORDER_DATE' || field.fieldCode === 'PO_DATE' || field.fieldCode.toLowerCase().includes('date');
                          const isDateField = isDateTime || isDate;
                          const availableFormats = isDateTime ? DATETIME_FORMAT_OPTIONS : DATE_FORMAT_OPTIONS;

                          return (
                            <tr 
                              key={field.id} 
                              id={`sys-field-row-${field.id}`} 
                              className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-all duration-300 ${
                                openDropdownFieldId === field.id ? 'relative z-30' : 'relative z-0'
                              } ${
                                field.isRequired && !isMapped ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''
                              }`}
                            >
                              <td className="p-3.5 pl-5 font-semibold text-slate-800 dark:text-white">
                                <div>
                                  <span className="text-sm font-semibold">{field.fieldName}</span>
                                  <span className="block font-mono text-[10px] text-slate-400">{field.fieldCode}</span>
                                </div>
                              </td>

                              <td className="p-3.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  field.isRequired
                                    ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 border border-red-200 dark:border-red-900/40'
                                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                }`}>
                                  {field.isRequired ? '* Required' : 'Optional'}
                                </span>
                              </td>

                              <td className="p-3.5">
                                <HeaderSearchSelect
                                  value={currentMapping.columnIndex === -1 ? '' : currentMapping.columnIndex}
                                  onChange={(val) => handleSelectColumnForField(field.id, val)}
                                  headers={excelHeaders}
                                  usedColumnMap={usedColumnMap}
                                  currentFieldId={field.id}
                                  isOpen={openDropdownFieldId === field.id}
                                  onOpenChange={(isOpen) => setOpenDropdownFieldId(isOpen ? field.id : null)}
                                  disabled={isViewOnly}
                                />
                              </td>

                              <td className="p-3.5 pr-5">
                                {isDateField ? (
                                  <select
                                    value={currentMapping.dateFormat || ''}
                                    onChange={(e) => {
                                      const newFmt = e.target.value;
                                      setFieldMappings((prev) => ({
                                        ...prev,
                                        [field.id]: {
                                          ...currentMapping,
                                          dateFormat: newFmt,
                                        },
                                      }));
                                    }}
                                    disabled={isViewOnly}
                                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer ${
                                      currentMapping.dateFormat
                                        ? 'border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-medium'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500'
                                    } ${isViewOnly ? 'opacity-80 cursor-default' : ''}`}
                                  >
                                    <option value="">-- Select Format --</option>
                                    {currentMapping.dateFormat && !availableFormats.includes(currentMapping.dateFormat) && (
                                      <option value={currentMapping.dateFormat}>
                                        {currentMapping.dateFormat} (Saved)
                                      </option>
                                    )}
                                    {availableFormats.map((fmt) => (
                                      <option key={fmt} value={fmt}>
                                        {fmt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-slate-400 text-[11px] italic">N/A</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  
                    </div>
                  </div>

                  {/* Uploaded Excel Columns Reference Panel */}
                  {isExcelPanelVisible && (
                    <div className={`w-full lg:w-80 xl:w-96 shrink-0 flex flex-col bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs h-[480px] lg:h-full min-h-0 transition-all ${
                      excelPanelSide === 'left' ? 'lg:order-1' : 'lg:order-2'
                    }`}>
                      {/* Panel Header */}
                      <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-900/60 shrink-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                              <FileSpreadsheet size={15} />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                Uploaded Excel Columns
                              </h4>
                              <p className="text-[10px] text-slate-400">
                                {sortedExcelHeaders.length} total header columns
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setExcelPanelSide((prev) => (prev === 'right' ? 'left' : 'right'))}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title={`Dock panel to ${excelPanelSide === 'right' ? 'left' : 'right'} side`}
                            >
                              {excelPanelSide === 'right' ? <PanelLeft size={13} /> : <PanelRight size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsExcelPanelVisible(false)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Collapse panel"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Search & Filter */}
                        <div className="mt-2.5 space-y-2">
                          <div className="relative flex items-center">
                            <Search size={12} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              value={excelPanelSearch}
                              onChange={(e) => setExcelPanelSearch(e.target.value)}
                              placeholder="Search column header or col #..."
                              className="w-full h-7 pl-7 pr-6 text-[11px] bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            {excelPanelSearch && (
                              <button
                                type="button"
                                onClick={() => setExcelPanelSearch('')}
                                className="absolute right-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                              >
                                <X size={11} />
                              </button>
                            )}
                          </div>

                          {/* Filter pills */}
                          <div className="flex items-center gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setExcelPanelFilter('all')}
                              className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                                excelPanelFilter === 'all'
                                  ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              All ({sortedExcelHeaders.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setExcelPanelFilter('mapped')}
                              className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                                excelPanelFilter === 'mapped'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 hover:bg-emerald-50'
                              }`}
                            >
                              Mapped ({mappedColumnCount})
                            </button>
                            <button
                              type="button"
                              onClick={() => setExcelPanelFilter('unmapped')}
                              className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                                excelPanelFilter === 'unmapped'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              Unmapped ({Math.max(0, sortedExcelHeaders.length - mappedColumnCount)})
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Scrollable list */}
                      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 scrollbar-thin min-h-0">
                        {filteredExcelHeaders.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400">
                            No header columns match your search
                          </div>
                        ) : (
                          filteredExcelHeaders.map((header) => {
                            const usage = usedColumnMap[header.columnIndex];
                            const isMapped = !!usage;
                            return (
                              <div
                                key={header.columnIndex}
                                className={`p-2.5 rounded-xl border text-xs transition-all ${
                                  isMapped
                                    ? 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700/60 shadow-2xs hover:border-emerald-300 dark:hover:border-emerald-700/60'
                                    : 'bg-white/60 dark:bg-slate-900/40 border-dashed border-slate-200 dark:border-slate-700/50 hover:bg-white dark:hover:bg-slate-900'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1.5">
                                  <div className="flex items-start gap-1.5 min-w-0">
                                    <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 shrink-0">
                                      Col #{header.columnIndex}
                                    </span>
                                    <span
                                      className="font-semibold text-slate-900 dark:text-white truncate block leading-tight"
                                      title={header.columnHeader}
                                    >
                                      {header.columnHeader}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(header.columnHeader);
                                      setCopiedColIndex(header.columnIndex);
                                      setTimeout(() => setCopiedColIndex(null), 1500);
                                    }}
                                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded shrink-0 cursor-pointer"
                                    title="Copy column header name"
                                  >
                                    {copiedColIndex === header.columnIndex ? (
                                      <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                      <Copy size={11} />
                                    )}
                                  </button>
                                </div>

                                <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px]">
                                  {isMapped ? (
                                    <button
                                      type="button"
                                      onClick={() => scrollToSystemField(usage.sysFieldId)}
                                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer truncate max-w-[240px] font-medium"
                                      title={`Click to scroll to ${usage.fieldName} in mapping table`}
                                    >
                                      <CheckCircle2 size={11} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                                      <span className="truncate">
                                        Mapped: <strong>{usage.fieldName}</strong>
                                      </span>
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                                      <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0"></span>
                                      <span>Not mapped</span>
                                    </span>
                                  )}

                                  <span className="text-[9px] font-mono text-slate-400 shrink-0">
                                    Index: {header.columnIndex}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Panel Footer */}
                      <div className="p-2.5 px-3 border-t border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-900/60 text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between shrink-0">
                        <span>Mapping Progress:</span>
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {mappedColumnCount} / {sortedExcelHeaders.length} (
                          {Math.round((mappedColumnCount / Math.max(1, sortedExcelHeaders.length)) * 100)}%)
                        </span>
                      </div>
                    </div>
                  )}

                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                  {isViewOnly ? (
                    <div></div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setWizardStep(1)}
                      className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                      <span>Back to File Upload</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2.5">
                    {isViewOnly ? (
                      <button
                        type="button"
                        onClick={() => {
                          setIsModalOpen(false);
                          resetFormState();
                        }}
                        className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all duration-150 flex items-center gap-2 cursor-pointer"
                      >
                        <X size={15} />
                        <span>Close</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setIsModalOpen(false);
                            resetFormState();
                          }}
                          className="px-4 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingMapping}
                          className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all duration-150 flex items-center gap-2 hover:scale-[1.02] disabled:opacity-50 cursor-pointer"
                        >
                          {savingMapping ? (
                            <>
                              <Loader2 size={15} className="animate-spin" />
                              <span>Saving Mapping...</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck size={16} />
                              <span>Save & Finalize Mapping</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </form>
            )}

          </div>
        </div>
      )}

      {/* EDIT TEMPLATE DATE FORMAT MODAL */}
      {isDateEditModalOpen && dateEditTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                  <Calendar size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">
                    Edit Date Format
                  </h3>
                  <p className="text-xs text-slate-400">
                    Template: <span className="font-semibold text-slate-700 dark:text-slate-300">{dateEditTemplate.templateName}</span> (ID: #{dateEditTemplate.id})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsDateEditModalOpen(false);
                  setDateEditTemplate(null);
                }}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveDateFormat} className="p-6 space-y-5">
              {loadingDateEdit ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-2" />
                  <p className="text-xs font-semibold">Loading template date configurations...</p>
                </div>
              ) : (
                <>
                  <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-200">
                    <p className="font-bold flex items-center gap-1.5">
                      <Calendar size={14} className="text-indigo-600 dark:text-indigo-400" />
                      Direct Date Format Modification
                    </p>
                    <p className="text-[11px] opacity-80 mt-1 leading-relaxed">
                      Update the date pattern for date fields in this template via <code>/order/client-mapping/template/{dateEditTemplate.id}/date-format</code> without having to re-upload or re-map columns.
                    </p>
                  </div>

                  {/* Date Items List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Date Fields & Formats:
                      </label>
                      <button
                        type="button"
                        onClick={handleAddDateField}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <Plus size={12} />
                        <span>Add Date Field</span>
                      </button>
                    </div>

                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {dateEditItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30"
                        >
                          {/* Field Code Input */}
                          <div className="flex-1">
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                              Field Code
                            </label>
                            <input
                              type="text"
                              required
                              value={item.fieldCode}
                              onChange={(e) => handleUpdateDateFieldItem(idx, 'fieldCode', e.target.value.toUpperCase())}
                              list="date-field-codes-list" placeholder="e.g. ORDER_DATE"
                              className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>

                          {/* Date Format Select & Custom Input */}
                          <div className="flex-1">
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                              Date Format
                            </label>
                            <div className="relative">
                              <input
                                list={`date-formats-${idx}`}
                                type="text"
                                required
                                value={item.dateFormat}
                                onChange={(e) => handleUpdateDateFieldItem(idx, 'dateFormat', e.target.value)}
                                placeholder="e.g. dd/MM/yyyy"
                                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                              <datalist id={`date-formats-${idx}`}>
                                {DATE_FORMAT_OPTIONS.map((fmt) => (
                                  <option key={fmt} value={fmt} />
                                ))}
                                {DATETIME_FORMAT_OPTIONS.map((fmt) => (
                                  <option key={fmt} value={fmt} />
                                ))}
                              </datalist>
                            <datalist id="date-field-codes-list">
                              <option value="ORDER_DATE" label="Primary Order Date" />
                              <option value="ORDER_DATE_TIME" label="Order Date and Time" />
                              <option value="PO_DATE" label="Purchase Order Date" />
                            </datalist>
                            </div>
                          </div>

                          {/* Remove item button */}
                          {dateEditItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDateField(idx)}
                              className="mt-4 p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                              title="Remove date field"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Optional Batch ID */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                      <span>Batch ID <span className="text-slate-400 font-normal">(Optional)</span></span>
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">Re-parse & Validate</span>
                    </label>
                    <input
                      type="text"
                      value={dateEditBatchId}
                      onChange={(e) => setDateEditBatchId(e.target.value)}
                      placeholder="e.g. 105 (Optional: to immediately re-parse batch dates)"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <p className="text-[11px] text-slate-400">
                      If provided, the specified batch will immediately have its dates re-parsed and validated in the background.
                    </p>
                  </div>

                  {/* Modal Footer Actions */}
                  <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDateEditModalOpen(false);
                        setDateEditTemplate(null);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingDateEdit}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-indigo-500/20 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {savingDateEdit ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <Check size={14} />
                          <span>Update Date Format</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

            {/* SUCCESS / FAILURE FEEDBACK POPUP MODAL */}
      {feedbackPopup.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 text-center space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex justify-center">
              {feedbackPopup.type === 'success' ? (
                <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-500 flex items-center justify-center border-4 border-emerald-100 dark:border-emerald-900/30">
                  <CheckCircle2 size={36} />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-full bg-red-50 dark:bg-red-950/50 text-red-500 flex items-center justify-center border-4 border-red-100 dark:border-red-900/30">
                  <AlertTriangle size={36} />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                {feedbackPopup.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                {feedbackPopup.message}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setFeedbackPopup((prev) => ({ ...prev, isOpen: false }))}
                className={`w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-md transition-all duration-150 hover:scale-[1.01] ${
                  feedbackPopup.type === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {feedbackPopup.type === 'success' ? 'OK / Continue' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
