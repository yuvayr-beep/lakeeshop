'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Boxes,
  Briefcase,
  ChevronDown,
  Clock,
  DollarSign,
  KeyRound,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Truck,
  User,
  Users,
} from 'lucide-react';
import {
  // mockMenuData, // Commented static menus - loaded dynamically per logged-in role
  MenuModule,
  MenuScreen,
} from '@/constants/menuData';
import { useNavigationMenu } from '@/hooks/useNavigationMenu';

const iconMap: Record<string, React.ElementType> = {
  LayoutDashboard,
  ShoppingCart,
  Package,
  User,
  BarChart3,
  Briefcase,
  KeyRound,
  Users,
  Truck,
  Boxes,
  Clock,
  DollarSign,
};

const normalizeRoute = (path?: string | null): string => {
  if (!path) return '';
  const cleaned = path.split('?')[0].trim().replace(/\/+$/, '');
  return cleaned || '/';
};

const isPathActive = (currentPath: string | null, targetPath?: string | null): boolean => {
  const normCurrent = normalizeRoute(currentPath);
  const normTarget = normalizeRoute(targetPath);
  if (!normCurrent || !normTarget) return false;
  return normCurrent === normTarget || normCurrent.startsWith(`${normTarget}/`);
};

const isExternalOrStaticHref = (href: string): boolean =>
  href.endsWith('.html') || href.includes('.html?') || href.startsWith('http');

const collectScreenHrefs = (screens: MenuScreen[], out: string[]) => {
  screens.forEach((scr) => {
    if (scr.href) out.push(normalizeRoute(scr.href));
    if (scr.subScreens && scr.subScreens.length > 0) {
      collectScreenHrefs(scr.subScreens, out);
    }
  });
};

const hasActiveScreenInTree = (
  screens: MenuScreen[] | undefined,
  isLeafActive: (path?: string | null) => boolean
): boolean => {
  if (!screens || screens.length === 0) return false;
  return screens.some((scr) => {
    if (scr.href && isLeafActive(scr.href)) return true;
    if (scr.subScreens && scr.subScreens.length > 0) {
      return hasActiveScreenInTree(scr.subScreens, isLeafActive);
    }
    return false;
  });
};

export default function AdminHorizontalNav() {
  const pathname = usePathname();
  const { menuModules: visibleMenuData, loading: menuLoading, error: menuError, refreshMenu } = useNavigationMenu();

  const [openModuleCode, setOpenModuleCode] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const navRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeLeafHref = useMemo(() => {
    const normPath = normalizeRoute(pathname);
    if (!normPath) return '';

    const candidateHrefs: string[] = [];
    visibleMenuData.forEach((mod) => {
      if (mod.href) candidateHrefs.push(normalizeRoute(mod.href));
      if (mod.screens) collectScreenHrefs(mod.screens, candidateHrefs);
    });

    let bestMatch = '';
    for (const candidate of candidateHrefs) {
      if (!candidate) continue;
      if (normPath === candidate || normPath.startsWith(`${candidate}/`)) {
        if (candidate.length > bestMatch.length) {
          bestMatch = candidate;
        }
      }
    }
    return bestMatch;
  }, [visibleMenuData, pathname]);

  const isLeafActive = (targetPath?: string | null) => {
    const normTarget = normalizeRoute(targetPath);
    return Boolean(normTarget && activeLeafHref && normTarget === activeLeafHref);
  };

  const isModuleActive = (mod: MenuModule): boolean => {
    if (mod.href) return isLeafActive(mod.href) || isPathActive(pathname, mod.href);
    return hasActiveScreenInTree(mod.screens, isLeafActive);
  };

  // Auto-close dropdown and pre-expand active sub-group on route change
  useEffect(() => {
    setOpenModuleCode(null);
    const activeGroups: Record<string, boolean> = {};
    visibleMenuData.forEach((mod) => {
      mod.screens?.forEach((scr) => {
        if (hasActiveScreenInTree(scr.subScreens, isLeafActive)) {
          activeGroups[scr.code] = true;
        }
      });
    });
    setExpandedGroups(activeGroups);
  }, [pathname, visibleMenuData, activeLeafHref]);

  // Outside click closes dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenModuleCode(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clearHoverTimer = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const handleModuleMouseEnter = (mod: MenuModule) => {
    clearHoverTimer();
    if (!mod.href && mod.screens && mod.screens.length > 0) {
      setOpenModuleCode(mod.code);
    } else {
      setOpenModuleCode(null);
    }
  };

  const handleModuleMouseLeave = () => {
    clearHoverTimer();
    hoverCloseTimerRef.current = setTimeout(() => {
      setOpenModuleCode(null);
    }, 180);
  };

  const toggleGroup = (code: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [code]: !prev[code],
    }));
  };

  const renderScreenLink = (screen: MenuScreen, isNested = false) => {
    const targetHref = screen.href || screen.subScreens?.[0]?.href;
    if (!targetHref) return null;

    const active = isLeafActive(targetHref);
    const commonClass = `w-full flex items-center gap-2 rounded-lg transition-all ${
      isNested ? 'px-2.5 py-1.5 text-[11px] font-medium' : 'px-3 py-2 text-xs font-semibold'
    } ${
      active
        ? 'font-semibold shadow-xs'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
    }`;

    if (isExternalOrStaticHref(targetHref)) {
      return (
        <a
          key={screen.code}
          href={targetHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setOpenModuleCode(null)}
          className={commonClass}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
          <span className="truncate">{screen.title}</span>
        </a>
      );
    }

    return (
      <Link
        key={screen.code}
        href={targetHref}
        prefetch={false}
        onClick={() => setOpenModuleCode(null)}
        style={active ? { backgroundColor: 'var(--primary)', color: '#ffffff' } : undefined}
        className={commonClass}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            active ? 'bg-white' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        />
        <span className="truncate">{screen.title}</span>
      </Link>
    );
  };

  return (
    <nav
      ref={navRef}
      className="hidden md:block bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700/60 px-4 md:px-6 z-[29] relative shrink-0"
      aria-label="Horizontal Admin Navigation"
    >
      <div className="flex items-center flex-wrap gap-1 py-1.5">
        {menuLoading && visibleMenuData.length === 0 && (
          <div className="flex items-center gap-2 py-0.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-7 w-24 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        )}
        {!menuLoading && menuError && visibleMenuData.length === 0 && (
          <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            <span>Menu service currently not available</span>
            <button
              type="button"
              onClick={refreshMenu}
              className="underline hover:no-underline font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
        {visibleMenuData.map((module, modIndex) => {
          const IconComp = iconMap[module.icon || 'LayoutDashboard'] || LayoutDashboard;
          const displayTitle = module.title || module.module;
          const active = isModuleActive(module);
          const isOpen = openModuleCode === module.code;
          const alignRight = modIndex >= visibleMenuData.length - 4;

          if (module.href) {
            return (
              <Link
                key={module.code}
                href={module.href}
                prefetch={false}
                onMouseEnter={() => handleModuleMouseEnter(module)}
                style={
                  active
                    ? { backgroundColor: 'var(--primary-light-bg)', color: 'var(--primary)' }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <IconComp size={14} className="shrink-0" />
                <span>{displayTitle}</span>
              </Link>
            );
          }

          const hasScreens = module.screens && module.screens.length > 0;

          return (
            <div
              key={module.code}
              className="relative"
              onMouseEnter={() => handleModuleMouseEnter(module)}
              onMouseLeave={handleModuleMouseLeave}
            >
              <button
                type="button"
                onClick={() => {
                  if (!hasScreens) return;
                  setOpenModuleCode((prev) => (prev === module.code ? null : module.code));
                }}
                style={
                  active || isOpen
                    ? { backgroundColor: 'var(--primary-light-bg)', color: 'var(--primary)' }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <IconComp size={14} className="shrink-0" />
                <span>{displayTitle}</span>
                {hasScreens && (
                  <ChevronDown
                    size={12}
                    className={`shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                  />
                )}
              </button>

              {hasScreens && isOpen && (
                <div
                  className={`absolute top-full mt-1 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-xl p-2 z-50 max-h-[72vh] overflow-y-auto scrollbar-thin space-y-0.5 ${
                    alignRight ? 'right-0' : 'left-0'
                  }`}
                >
                  <div className="px-2.5 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <IconComp size={12} style={{ color: 'var(--primary)' }} />
                    <span>{displayTitle}</span>
                  </div>

                  {module.screens.map((screen) => {
                    if (screen.subScreens && screen.subScreens.length > 0) {
                      const hasActiveSub = hasActiveScreenInTree(screen.subScreens, isLeafActive);
                      const isGroupExpanded = Boolean(expandedGroups[screen.code]);

                      return (
                        <div key={screen.code} className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => toggleGroup(screen.code)}
                            style={hasActiveSub ? { color: 'var(--primary)' } : undefined}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              hasActiveSub
                                ? 'bg-slate-100 dark:bg-slate-800 font-bold'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  hasActiveSub ? '' : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                                style={hasActiveSub ? { backgroundColor: 'var(--primary)' } : undefined}
                              />
                              <span className="truncate">{screen.title}</span>
                            </div>
                            <ChevronDown
                              size={12}
                              className={`shrink-0 transition-transform duration-150 ${
                                isGroupExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isGroupExpanded && (
                            <div className="ml-3 pl-2.5 border-l border-slate-100 dark:border-slate-800 space-y-0.5 pb-1">
                              {screen.subScreens.map((sub) => renderScreenLink(sub, true))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return renderScreenLink(screen, false);
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
