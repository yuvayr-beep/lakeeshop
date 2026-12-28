'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Compass,
  ChevronDown,
  Search,
  X,
  ArrowUpRight,
  CornerDownLeft,
  LayoutGrid,
  Loader2,
} from 'lucide-react';
import {
  // mockMenuData, // Commented static menus - loaded dynamically per logged-in role
  MenuModule,
  MenuScreen,
} from '@/constants/menuData';
import { useNavigationMenu } from '@/hooks/useNavigationMenu';

interface GoToPageItem {
  id: string;
  title: string;
  href: string;
  moduleTitle: string;
  breadcrumb: string;
  code: string;
  isExternal: boolean;
}

const hasScreenPermission = (screen: MenuScreen): boolean => {
  if (Array.isArray(screen.actions) && screen.actions.length === 0) {
    return false;
  }
  return true;
};

const flattenMenuPages = (modules: MenuModule[]): GoToPageItem[] => {
  const pages: GoToPageItem[] = [];
  const seen = new Set<string>();

  const pushPage = (
    title: string,
    href: string,
    moduleTitle: string,
    parents: string[],
    code: string
  ) => {
    const cleanHref = href.trim();
    if (!cleanHref) return;
    const dedupeKey = `${code}::${cleanHref}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const isExternal =
      cleanHref.endsWith('.html') || cleanHref.includes('.html?') || cleanHref.startsWith('http');

    pages.push({
      id: dedupeKey,
      title,
      href: cleanHref,
      moduleTitle,
      breadcrumb: parents.join(' › '),
      code,
      isExternal,
    });
  };

  const walkScreens = (screens: MenuScreen[], moduleTitle: string, parents: string[]) => {
    for (const screen of screens) {
      if (!hasScreenPermission(screen)) continue;

      if (screen.subScreens && screen.subScreens.length > 0) {
        if (screen.href) {
          pushPage(screen.title, screen.href, moduleTitle, parents, screen.code);
        }
        walkScreens(screen.subScreens, moduleTitle, [...parents, screen.title]);
      } else if (screen.href) {
        pushPage(screen.title, screen.href, moduleTitle, parents, screen.code);
      }
    }
  };

  for (const mod of modules) {
    const modTitle = mod.title || mod.module;
    if (mod.href) {
      pushPage(modTitle, mod.href, modTitle, [modTitle], mod.code);
    }
    if (mod.screens && mod.screens.length > 0) {
      walkScreens(mod.screens, modTitle, [modTitle]);
    }
  }

  return pages;
};

export default function GlobalGoToMenu() {
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const topbarInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const { menuModules: visibleModules, loading: menuLoading } = useNavigationMenu();

  const allPages = useMemo(() => {
    return flattenMenuPages(visibleModules);
  }, [visibleModules]);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allPages;
    const terms = q.split(/\s+/).filter(Boolean);
    return allPages.filter((item) => {
      const haystack = `${item.title} ${item.breadcrumb} ${item.href} ${item.code}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [allPages, searchQuery]);

  // Reset highlight when search changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery, open]);

  // Focus mobile search input when opened on small viewports
  useEffect(() => {
    if (open && typeof window !== 'undefined' && window.innerWidth < 768) {
      const t = setTimeout(() => {
        mobileInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(t);
    }
  }, [open]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleNavigate = (item: GoToPageItem) => {
    setOpen(false);
    setSearchQuery('');
    if (item.isExternal) {
      window.open(item.href, '_blank', 'noopener,noreferrer');
    } else {
      router.push(item.href);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredPages.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % filteredPages.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + filteredPages.length) % filteredPages.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredPages[highlightedIndex] || filteredPages[0];
      if (target) {
        handleNavigate(target);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Desktop Topbar Search Box (GO TO PAGE) */}
      <div
        onClick={() => {
          if (!open) setOpen(true);
          topbarInputRef.current?.focus();
        }}
        className={`hidden md:flex items-center gap-1 2xl:gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 border rounded-xl pl-2 pr-1 py-0.5 2xl:pl-2.5 2xl:pr-1.5 2xl:py-1 transition-all cursor-text ${
          open
            ? 'ring-2 ring-blue-500/30 border-blue-500 bg-white dark:bg-slate-900'
            : 'border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-700'
        }`}
      >
        <Compass size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
        <input
          ref={topbarInputRef}
          type="text"
          value={searchQuery}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="GO TO PAGE"
          aria-label="GO TO PAGE"
          aria-expanded={open}
          aria-haspopup="true"
          className="w-20 lg:w-24 xl:w-28 2xl:w-36 bg-transparent text-[11px] 2xl:text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 placeholder:font-bold focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSearchQuery('');
              topbarInputRef.current?.focus();
            }}
            className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
            title="Clear"
          >
            <X size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((prev) => !prev);
          }}
          className="px-1.5 py-0.5 2xl:px-2 2xl:py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] 2xl:text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer shrink-0"
          title="GO TO PAGE"
        >
          <span>Go</span>
          <ChevronDown
            size={12}
            className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Mobile Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex md:hidden items-center gap-1 px-2.5 h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
          open
            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
            : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 hover:bg-blue-100 dark:hover:bg-blue-900/50'
        }`}
        title="GO TO PAGE"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Compass size={15} />
        <span className="hidden xs:inline">GO TO PAGE</span>
      </button>

      {/* Bigger Dropdown with Hyperlink List */}
      {open && (
        <div className="fixed inset-x-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-[440px] md:w-[480px] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150">
          {/* Header (+ Mobile Search Box) */}
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutGrid size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  GO TO PAGE
                </span>
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {filteredPages.length} / {allPages.length} pages
              </span>
            </div>

            <div className="relative md:hidden">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={mobileInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="GO TO PAGE"
                className="w-full pl-9 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    mobileInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Hyperlink List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 scrollbar-thin">
            {menuLoading && allPages.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <Loader2
                  size={22}
                  className="mx-auto text-blue-600 dark:text-blue-400 animate-spin"
                />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Loading permitted pages...
                </p>
              </div>
            ) : filteredPages.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1.5">
                <Search size={24} className="mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {allPages.length === 0
                    ? 'No permitted pages available for your role'
                    : 'No matching permitted pages found'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {allPages.length === 0
                    ? 'Ask your administrator to assign screen permissions to your role.'
                    : 'Only pages permitted for your role appear in this search.'}
                </p>
              </div>
            ) : (
              filteredPages.map((item, idx) => {
                const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`);
                const isHighlighted = idx === highlightedIndex;

                const rowClasses = `flex items-center justify-between gap-3 px-4 py-2.5 transition-colors cursor-pointer group ${
                  isActive
                    ? 'bg-blue-50/90 dark:bg-blue-950/40'
                    : isHighlighted
                      ? 'bg-slate-100/90 dark:bg-slate-800/70'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`;

                const innerContent = (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold truncate ${
                            isActive
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                          }`}
                        >
                          {item.title}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase bg-blue-600 text-white shrink-0">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400 truncate">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          {item.breadcrumb}
                        </span>
                        <span>•</span>
                        <span className="font-mono truncate">{item.href}</span>
                      </div>
                    </div>

                    <ArrowUpRight
                      size={14}
                      className={`shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                        isActive || isHighlighted
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-300 dark:text-slate-600 group-hover:text-blue-500'
                      }`}
                    />
                  </>
                );

                if (item.isExternal) {
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        setOpen(false);
                        setSearchQuery('');
                      }}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={rowClasses}
                    >
                      {innerContent}
                    </a>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    prefetch={false}
                    onClick={() => {
                      setOpen(false);
                      setSearchQuery('');
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={rowClasses}
                  >
                    {innerContent}
                  </Link>
                );
              })
            )}
          </div>

          {/* Footer Hint */}
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
            <span>Click any page or press Enter to navigate</span>
            <span className="hidden sm:inline-flex items-center gap-1 font-mono">
              <CornerDownLeft size={10} /> Enter • Esc to close
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
