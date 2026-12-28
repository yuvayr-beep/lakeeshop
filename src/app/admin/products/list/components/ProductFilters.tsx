'use client';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, ChevronDown, Check, Search, Filter } from 'lucide-react';

interface CategoryNode {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  level: number;
  parentId: number | null;
  jsonPath: Record<string, string>;
  children: CategoryNode[];
}

interface Filters {
  categoryCode: string;
  brand: string;
  productType: string;
  modelNumber: string;
  minMrp: string;
  maxMrp: string;
  minCostPrice: string;
  maxCostPrice: string;
  isCombo: string;
  isOffline: string;
  isBlocked: string;
  isExternal: string;
}

interface ProductFiltersProps {
  filters: Filters;
  onChange: (f: Filters) => void;
  onClear: () => void;
  flatCategories: any[];
  treeCategories: CategoryNode[];
  brands: any[];
  productTypes: any[];
  statuses: any[];
  offlineStatuses: any[];
}

const compareAsc = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

function sortAndPrioritizeItems<T>(
  items: T[],
  query: string,
  getLabel: (item: T) => string,
  getSearchString?: (item: T) => string
): T[] {
  const q = query.trim().toLowerCase();
  const base = q
    ? items.filter((item) => {
        const label = String(getLabel(item) || '').toLowerCase();
        const searchStr = String((getSearchString ? getSearchString(item) : getLabel(item)) || '').toLowerCase();
        return label.includes(q) || searchStr.includes(q);
      })
    : [...items];

  return base.sort((a, b) => {
    const aLabel = String(getLabel(a) || '').trim();
    const bLabel = String(getLabel(b) || '').trim();
    if (q) {
      const aSearch = String((getSearchString ? getSearchString(a) : aLabel) || '').trim().toLowerCase();
      const bSearch = String((getSearchString ? getSearchString(b) : bLabel) || '').trim().toLowerCase();
      const aStarts = aLabel.toLowerCase().startsWith(q) || aSearch.startsWith(q);
      const bStarts = bLabel.toLowerCase().startsWith(q) || bSearch.startsWith(q);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
    }
    return compareAsc(aLabel, bLabel);
  });
}

function sortCategoryTreeAsc(nodes: CategoryNode[]): CategoryNode[] {
  return [...nodes]
    .sort((a, b) => compareAsc(String(a.categoryName || ''), String(b.categoryName || '')))
    .map((node) => ({
      ...node,
      children: node.children && node.children.length > 0 ? sortCategoryTreeAsc(node.children) : [],
    }));
}

function collectVisibleTreeCategories(nodes: CategoryNode[], expandedIds: Set<number>): CategoryNode[] {
  const result: CategoryNode[] = [];
  for (const node of nodes) {
    result.push(node);
    if (node.children && node.children.length > 0 && expandedIds.has(node.categoryId)) {
      result.push(...collectVisibleTreeCategories(node.children, expandedIds));
    }
  }
  return result;
}

// Category tree node rendering
function TreeNode({
  node,
  selectedCodePath,
  highlightedCategoryId,
  onSelect,
  onHoverCategory,
  expandedIds,
  onToggleExpand,
  getCategoryCodePath,
  registerNodeRef,
}: {
  node: CategoryNode;
  selectedCodePath: string;
  highlightedCategoryId: number | null;
  onSelect: (codePath: string, name: string) => void;
  onHoverCategory: (id: number) => void;
  expandedIds: Set<number>;
  onToggleExpand: (id: number) => void;
  getCategoryCodePath: (id: string) => string;
  registerNodeRef: (id: number, el: HTMLDivElement | null) => void;
}) {
  const hasChildren = node.children && node.children.length > 0;
  const isExpanded = expandedIds.has(node.categoryId);
  const currentPath = getCategoryCodePath(String(node.categoryId));
  const isSelected = currentPath === selectedCodePath;
  const isHighlighted = highlightedCategoryId === node.categoryId;

  return (
    <div className="pl-3 relative">
      <div
        ref={(el) => registerNodeRef(node.categoryId, el)}
        onMouseEnter={() => onHoverCategory(node.categoryId)}
        className={`flex items-center gap-2 py-1.5 px-1.5 rounded text-xs group transition-colors ${
          isHighlighted
            ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-900 dark:text-blue-100'
            : ''
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.categoryId)}
            className="w-4 h-4 flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 transition-colors"
          >
            {isExpanded ? '▼' : '►'}
          </button>
        ) : (
          <div className="w-4 h-4" />
        )}

        <button
          type="button"
          onClick={() => onSelect(currentPath, node.categoryName)}
          className={`w-4 h-4 rounded border transition-all flex items-center justify-center flex-shrink-0 ${
            isSelected
              ? 'border-blue-600 bg-blue-600 text-white'
              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-blue-400'
          }`}
        >
          {isSelected && (
            <span className="text-[9px] leading-none">✓</span>
          )}
        </button>

        <span
          onClick={() => onSelect(currentPath, node.categoryName)}
          className={`flex items-center gap-1.5 cursor-pointer select-none truncate flex-1 ${
            isSelected
              ? 'text-blue-600 dark:text-blue-400 font-semibold'
              : isHighlighted
                ? 'text-blue-900 dark:text-blue-100 font-medium'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <span className="text-xs flex-shrink-0">
            {hasChildren ? '📁' : '📄'}
          </span>
          <span className="truncate">{node.categoryName}</span>
        </span>
      </div>

      {hasChildren && isExpanded && (
        <div className="border-l border-dashed border-slate-200 dark:border-slate-800 ml-1.5 pl-2">
          {node.children.map((child) => (
            <TreeNode
              key={child.categoryId}
              node={child}
              selectedCodePath={selectedCodePath}
              highlightedCategoryId={highlightedCategoryId}
              onSelect={onSelect}
              onHoverCategory={onHoverCategory}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              getCategoryCodePath={getCategoryCodePath}
              registerNodeRef={registerNodeRef}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Search dropdown component
function DropdownSearchSelect<T>({
  value,
  onChange,
  items,
  getLabel,
  getSearchString,
  getId,
  placeholder = 'Select...',
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  items: T[];
  getLabel: (item: T) => string;
  getSearchString: (item: T) => string;
  getId: (item: T) => string;
  placeholder?: string;
  label: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const keyboardNavRef = useRef(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedItem = items.find((item) => String(getId(item)) === value);
  const filteredItems = useMemo(
    () => sortAndPrioritizeItems(items, search, getLabel, getSearchString),
    [items, search, getLabel, getSearchString]
  );

  useEffect(() => {
    itemRefs.current = itemRefs.current.slice(0, filteredItems.length);
    if (filteredItems.length === 0) {
      setHighlightedIndex(-1);
      return;
    }
    if (!search.trim() && value) {
      const selIdx = filteredItems.findIndex((item) => String(getId(item)) === value);
      setHighlightedIndex(selIdx >= 0 ? selIdx : 0);
    } else {
      setHighlightedIndex(0);
    }
  }, [filteredItems, search, value, getId]);

  useEffect(() => {
    if (!isOpen || highlightedIndex < 0) return;
    const container = listRef.current;
    const itemEl = itemRefs.current[highlightedIndex];
    if (!container || !itemEl) return;

    const itemTop = itemEl.offsetTop;
    const itemBottom = itemTop + itemEl.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (itemTop < viewTop) {
      container.scrollTop = itemTop;
    } else if (itemBottom > viewBottom) {
      container.scrollTop = itemBottom - container.clientHeight;
    }
  }, [highlightedIndex, isOpen]);

  const openDropdown = () => {
    keyboardNavRef.current = false;
    setIsOpen(true);
    setSearch('');
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  const handleKeyNavigation = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      keyboardNavRef.current = true;
      if (!isOpen) {
        openDropdown();
        return;
      }
      if (filteredItems.length > 0) {
        setHighlightedIndex((prev) => (prev < 0 ? 0 : (prev + 1) % filteredItems.length));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      keyboardNavRef.current = true;
      if (!isOpen) {
        openDropdown();
        return;
      }
      if (filteredItems.length > 0) {
        setHighlightedIndex((prev) =>
          prev <= 0 ? filteredItems.length - 1 : prev - 1
        );
      }
    } else if (e.key === 'Enter') {
      if (isOpen && filteredItems.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        const targetIdx =
          highlightedIndex >= 0 && highlightedIndex < filteredItems.length ? highlightedIndex : 0;
        const targetId = String(getId(filteredItems[targetIdx]));
        onChange(targetId);
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    }
  };

  return (
    <div className="relative min-w-0" ref={containerRef} onKeyDown={handleKeyNavigation}>
      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
        {label}
      </label>
      <button
        type="button"
        onClick={() => {
          if (isOpen) {
            setIsOpen(false);
          } else {
            openDropdown();
          }
        }}
        className="w-full h-8 px-2.5 pr-7 text-left text-xs bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-300 flex items-center justify-between transition-all cursor-pointer"
      >
        <span className="truncate">
          {selectedItem ? getLabel(selectedItem) : placeholder}
        </span>
        <ChevronDown size={12} className="text-slate-400 flex-shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full min-w-[200px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-60 overflow-hidden flex flex-col">
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <input
              ref={searchInputRef}
              type="text"
              autoFocus
              value={search}
              onChange={(e) => {
                keyboardNavRef.current = false;
                setSearch(e.target.value);
              }}
              placeholder="Type to search & use ↑↓ / Enter..."
              className="w-full h-7 px-2 text-xs bg-slate-100/50 dark:bg-slate-950/50 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200"
            />
          </div>
          <div
            ref={listRef}
            onMouseMove={() => {
              keyboardNavRef.current = false;
            }}
            className="overflow-y-auto relative flex-1 max-h-48 py-1"
          >
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsOpen(false);
              }}
              className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              <span>Clear selection</span>
            </button>
            {filteredItems.length > 0 ? (
              filteredItems.map((item, idx) => {
                const idStr = String(getId(item));
                const isSelected = idStr === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={idStr}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => {
                      if (!keyboardNavRef.current) {
                        setHighlightedIndex(idx);
                      }
                    }}
                    onClick={() => {
                      onChange(idStr);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      isHighlighted
                        ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-900 dark:text-blue-100 font-semibold'
                        : isSelected
                          ? 'bg-blue-50/50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 font-medium'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="truncate">{getLabel(item)}</span>
                    {isSelected && <Check size={12} className="text-blue-500 flex-shrink-0" />}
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

const getBrandLabel = (b: any) => String(b?.brandName || '');
const getProductTypeLabel = (t: any) => String(t?.displayName || '');
const getProductTypeCode = (t: any) => String(t?.code || '');

export default function ProductFilters({
  filters,
  onChange,
  onClear,
  flatCategories,
  treeCategories,
  brands,
  productTypes,
  statuses,
  offlineStatuses,
}: ProductFiltersProps) {
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [highlightedCategoryIndex, setHighlightedCategoryIndex] = useState<number>(0);
  const categoryContainerRef = useRef<HTMLDivElement>(null);
  const categorySearchInputRef = useRef<HTMLInputElement>(null);
  const categoryListRef = useRef<HTMLDivElement>(null);
  const categoryItemRefs = useRef<Map<number, HTMLElement | null>>(new Map());
  const categoryKeyboardNavRef = useRef(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (categoryContainerRef.current && !categoryContainerRef.current.contains(event.target as Node)) {
        setCategoryDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const set = (key: keyof Filters, val: string) => {
    onChange({ ...filters, [key]: val });
  };

  const getCategoryCodePath = (id: string) => {
    const path: string[] = [];
    let current = flatCategories.find((c) => String(c.categoryId) === id);
    while (current) {
      path.unshift(current.categoryCode || '');
      current = flatCategories.find((c) => c.categoryId === current.parentId);
    }
    return path.filter(Boolean).join('-');
  };

  // Find selected category name
  const getSelectedCategoryName = () => {
    if (!filters.categoryCode) return 'All Categories';
    const found = flatCategories.find(
      (c) => getCategoryCodePath(String(c.categoryId)) === filters.categoryCode
    );
    return found ? found.categoryName : filters.categoryCode;
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Sorted category tree (ascending)
  const sortedTreeCategories = useMemo(
    () => sortCategoryTreeAsc(treeCategories),
    [treeCategories]
  );

  // Flat categories sorted ascending, prioritizing startsWith matches when searching
  const filteredFlatCategories = useMemo(
    () =>
      sortAndPrioritizeItems(
        flatCategories,
        categorySearch,
        (c) => String(c?.categoryName || '')
      ),
    [flatCategories, categorySearch]
  );

  const visibleTreeCategories = useMemo(
    () => collectVisibleTreeCategories(sortedTreeCategories, expandedIds),
    [sortedTreeCategories, expandedIds]
  );

  const activeCategoryItems = categorySearch.trim()
    ? filteredFlatCategories
    : visibleTreeCategories;

  useEffect(() => {
    if (activeCategoryItems.length === 0) {
      setHighlightedCategoryIndex(-1);
    } else {
      setHighlightedCategoryIndex(0);
    }
  }, [categorySearch, categoryDropdownOpen, activeCategoryItems.length]);

  const highlightedCategoryId =
    highlightedCategoryIndex >= 0 && highlightedCategoryIndex < activeCategoryItems.length
      ? activeCategoryItems[highlightedCategoryIndex]?.categoryId ?? null
      : null;

  useEffect(() => {
    if (!categoryDropdownOpen || highlightedCategoryId === null) return;
    const container = categoryListRef.current;
    const itemEl = categoryItemRefs.current.get(highlightedCategoryId);
    if (!container || !itemEl) return;

    const itemTop = itemEl.offsetTop;
    const itemBottom = itemTop + itemEl.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (itemTop < viewTop) {
      container.scrollTop = itemTop;
    } else if (itemBottom > viewBottom) {
      container.scrollTop = itemBottom - container.clientHeight;
    }
  }, [highlightedCategoryId, categoryDropdownOpen]);

  const openCategoryDropdown = () => {
    categoryKeyboardNavRef.current = false;
    setCategoryDropdownOpen(true);
    setCategorySearch('');
    window.setTimeout(() => categorySearchInputRef.current?.focus(), 0);
  };

  const handleCategoryKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      categoryKeyboardNavRef.current = true;
      if (!categoryDropdownOpen) {
        openCategoryDropdown();
        return;
      }
      if (activeCategoryItems.length > 0) {
        setHighlightedCategoryIndex((prev) =>
          prev < 0 ? 0 : (prev + 1) % activeCategoryItems.length
        );
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      categoryKeyboardNavRef.current = true;
      if (!categoryDropdownOpen) {
        openCategoryDropdown();
        return;
      }
      if (activeCategoryItems.length > 0) {
        setHighlightedCategoryIndex((prev) =>
          prev <= 0 ? activeCategoryItems.length - 1 : prev - 1
        );
      }
    } else if (e.key === 'ArrowRight' && !categorySearch.trim() && highlightedCategoryId !== null) {
      const node = activeCategoryItems[highlightedCategoryIndex];
      if (node?.children?.length > 0 && !expandedIds.has(node.categoryId)) {
        e.preventDefault();
        toggleExpand(node.categoryId);
      }
    } else if (e.key === 'ArrowLeft' && !categorySearch.trim() && highlightedCategoryId !== null) {
      const node = activeCategoryItems[highlightedCategoryIndex];
      if (node?.children?.length > 0 && expandedIds.has(node.categoryId)) {
        e.preventDefault();
        toggleExpand(node.categoryId);
      }
    } else if (e.key === 'Enter') {
      if (categoryDropdownOpen && activeCategoryItems.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        const targetIdx =
          highlightedCategoryIndex >= 0 && highlightedCategoryIndex < activeCategoryItems.length
            ? highlightedCategoryIndex
            : 0;
        const target = activeCategoryItems[targetIdx];
        if (target) {
          set('categoryCode', getCategoryCodePath(String(target.categoryId)));
          setCategoryDropdownOpen(false);
        }
      }
    } else if (e.key === 'Escape') {
      if (categoryDropdownOpen) {
        e.preventDefault();
        setCategoryDropdownOpen(false);
      }
    }
  };

  const registerCategoryNodeRef = (id: number, el: HTMLDivElement | null) => {
    categoryItemRefs.current.set(id, el);
  };

  const sortedOfflineStatuses = useMemo(
    () => [...offlineStatuses].sort((a, b) => compareAsc(String(a?.displayName || ''), String(b?.displayName || ''))),
    [offlineStatuses]
  );

  const sortedStatuses = useMemo(
    () => [...statuses].sort((a, b) => compareAsc(String(a?.displayName || ''), String(b?.displayName || ''))),
    [statuses]
  );

  return (
    <div className="bg-slate-50/50 dark:bg-slate-900/35 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 space-y-3 animate-in fade-in slide-in-from-top-3 duration-200">
      <div className="flex items-center justify-between pb-0.5 border-b border-slate-200/50 dark:border-slate-800/50">
        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
          <Filter size={13} className="text-slate-400" />
          <span className="text-xs font-bold uppercase tracking-wider">Advanced Filters</span>
        </div>
        <button
          onClick={onClear}
          className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 transition-colors font-medium cursor-pointer"
        >
          <X size={12} />
          Clear all
        </button>
      </div>

      {/* Row 1: Category Tree, Brand, Product Type, Model Number, Offline Status */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {/* 1. Category Dropdown with Tree selection */}
        <div className="relative min-w-0" ref={categoryContainerRef} onKeyDown={handleCategoryKeyDown}>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Category Tree
          </label>
          <button
            type="button"
            onClick={() => {
              if (categoryDropdownOpen) {
                setCategoryDropdownOpen(false);
              } else {
                openCategoryDropdown();
              }
            }}
            className="w-full h-8 px-2.5 pr-7 text-left text-xs bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-300 flex items-center justify-between transition-all cursor-pointer"
          >
            <span className="truncate">{getSelectedCategoryName()}</span>
            <ChevronDown size={12} className="text-slate-400 flex-shrink-0" />
          </button>

          {categoryDropdownOpen && (
            <div className="absolute z-50 mt-1 w-72 min-w-[260px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-80 overflow-hidden flex flex-col">
              <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                <div className="relative">
                  <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={categorySearchInputRef}
                    type="text"
                    autoFocus
                    value={categorySearch}
                    onChange={(e) => {
                      categoryKeyboardNavRef.current = false;
                      setCategorySearch(e.target.value);
                    }}
                    placeholder="Search category (use ↑↓ / Enter)..."
                    className="w-full h-7 pl-7 pr-2 text-xs bg-slate-100/50 dark:bg-slate-950/50 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              <div
                ref={categoryListRef}
                onMouseMove={() => {
                  categoryKeyboardNavRef.current = false;
                }}
                className="overflow-y-auto relative flex-1 p-2 max-h-60"
              >
                <button
                  type="button"
                  onClick={() => {
                    set('categoryCode', '');
                    setCategoryDropdownOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-500 mb-1 cursor-pointer"
                >
                  Clear Category Filter
                </button>

                {categorySearch ? (
                  /* Flat list matching search */
                  <div className="space-y-0.5">
                    {filteredFlatCategories.length > 0 ? (
                      filteredFlatCategories.map((c, idx) => {
                        const path = getCategoryCodePath(String(c.categoryId));
                        const isSelected = path === filters.categoryCode;
                        const isHighlighted = idx === highlightedCategoryIndex;
                        return (
                          <button
                            key={c.categoryId}
                            ref={(el) => {
                              categoryItemRefs.current.set(c.categoryId, el);
                            }}
                            type="button"
                            onMouseEnter={() => {
                              if (!categoryKeyboardNavRef.current) {
                                setHighlightedCategoryIndex(idx);
                              }
                            }}
                            onClick={() => {
                              set('categoryCode', path);
                              setCategoryDropdownOpen(false);
                            }}
                            className={`w-full text-left px-2 py-1.5 rounded text-[11px] block transition-colors cursor-pointer ${
                              isHighlighted
                                ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-900 dark:text-blue-100 font-semibold'
                                : isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 font-semibold'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="font-semibold">{c.categoryName}</div>
                            <div className="text-[9px] text-slate-400 truncate mt-0.5">{path}</div>
                          </button>
                        );
                      })
                    ) : (
                      <div className="text-center py-4 text-xs text-slate-400">No categories match search</div>
                    )}
                  </div>
                ) : (
                  /* Tree Mode */
                  <div className="space-y-0.5">
                    {sortedTreeCategories.length > 0 ? (
                      sortedTreeCategories.map((root) => (
                        <TreeNode
                          key={root.categoryId}
                          node={root}
                          selectedCodePath={filters.categoryCode}
                          highlightedCategoryId={highlightedCategoryId}
                          onSelect={(codePath) => {
                            set('categoryCode', codePath);
                            setCategoryDropdownOpen(false);
                          }}
                          onHoverCategory={(id) => {
                            if (!categoryKeyboardNavRef.current) {
                              const idx = visibleTreeCategories.findIndex((n) => n.categoryId === id);
                              if (idx >= 0) setHighlightedCategoryIndex(idx);
                            }
                          }}
                          expandedIds={expandedIds}
                          onToggleExpand={toggleExpand}
                          getCategoryCodePath={getCategoryCodePath}
                          registerNodeRef={registerCategoryNodeRef}
                        />
                      ))
                    ) : (
                      <div className="text-center py-4 text-xs text-slate-400">No categories found</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 2. Brand Dropdown search */}
        <DropdownSearchSelect
          label="Brand"
          value={filters.brand}
          onChange={(val) => set('brand', val)}
          items={brands}
          getLabel={getBrandLabel}
          getSearchString={getBrandLabel}
          getId={getBrandLabel}
          placeholder="All Brands"
        />

        {/* 3. Product Type Dropdown search */}
        <DropdownSearchSelect
          label="Product Type"
          value={filters.productType}
          onChange={(val) => set('productType', val)}
          items={productTypes}
          getLabel={getProductTypeLabel}
          getSearchString={getProductTypeLabel}
          getId={getProductTypeCode}
          placeholder="All Product Types"
        />

        {/* 4. Model Number search */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Model Number
          </label>
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search model..."
              value={filters.modelNumber}
              onChange={(e) => set('modelNumber', e.target.value)}
              className="w-full h-8 pl-7 pr-7 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
            {filters.modelNumber && (
              <button
                type="button"
                onClick={() => set('modelNumber', '')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                title="Clear model number"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* 5. Offline Status */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Offline Status
          </label>
          <select
            value={filters.isOffline}
            onChange={(e) => set('isOffline', e.target.value)}
            className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-300"
          >
            <option value="">All Offline Statuses</option>
            {sortedOfflineStatuses.map((opt) => (
              <option key={`opt-offline-${opt.statusCode}`} value={opt.statusCode}>
                {opt.displayName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 2: Block Status, MRP Range, Cost Price Range, Is Combo, Is External */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {/* 1. Block Status */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Block Status
          </label>
          <select
            value={filters.isBlocked}
            onChange={(e) => set('isBlocked', e.target.value)}
            className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-300"
          >
            <option value="">All Block Statuses</option>
            {sortedStatuses.map((opt) => (
              <option key={`opt-status-${opt.statusCode}`} value={opt.statusCode}>
                {opt.displayName}
              </option>
            ))}
          </select>
        </div>

        {/* 2. MRP Range */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            MRP Range
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              placeholder="Min"
              value={filters.minMrp}
              onChange={(e) => set('minMrp', e.target.value)}
              className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200"
            />
            <span className="text-slate-400 text-xs">-</span>
            <input
              type="number"
              placeholder="Max"
              value={filters.maxMrp}
              onChange={(e) => set('maxMrp', e.target.value)}
              className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200"
            />
          </div>
        </div>

        {/* 3. Cost Price Range */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Cost Price Range
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              placeholder="Min"
              value={filters.minCostPrice}
              onChange={(e) => set('minCostPrice', e.target.value)}
              className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200"
            />
            <span className="text-slate-400 text-xs">-</span>
            <input
              type="number"
              placeholder="Max"
              value={filters.maxCostPrice}
              onChange={(e) => set('maxCostPrice', e.target.value)}
              className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 dark:text-slate-200"
            />
          </div>
        </div>

        {/* 4. Is Combo */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Is Combo
          </label>
          <select
            value={filters.isCombo}
            onChange={(e) => set('isCombo', e.target.value)}
            className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-300"
          >
            <option value="">All</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </div>

        {/* 5. Is External */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 truncate">
            Is External
          </label>
          <select
            value={filters.isExternal}
            onChange={(e) => set('isExternal', e.target.value)}
            className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700 dark:text-slate-300"
          >
            <option value="">All</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </div>
      </div>
    </div>
  );
}
