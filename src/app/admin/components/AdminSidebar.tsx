'use client';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  User,
  ChevronDown,
  LogOut,
  BarChart3,
  Briefcase,
  KeyRound,
  Users,
  Truck,
  X,
  Boxes,
  Clock,
  DollarSign,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  // mockMenuData, // Commented static menus - loaded dynamically per logged-in role
  MenuModule,
  MenuScreen,
} from '@/constants/menuData';
import { useNavigationMenu, clearNavigationMenuCache } from '@/hooks/useNavigationMenu';
import { useAppDispatch } from '@/redux/hooks';
import { logout } from '@/redux/slices/authSlice';
import { clearProfile } from '@/redux/slices/userSlice';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';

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

// Helper to precisely check active route (exact match or proper nested sub-path)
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

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onRequestOpen: () => void;
  isInitialized?: boolean;
  hideDesktopSidebar?: boolean;
}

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

interface SidebarContentProps {
  menuModules: MenuModule[];
  menuLoading: boolean;
  menuError?: string | null;
  onRetryMenu?: () => void;
  isCollapsed: boolean;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onRequestOpen: () => void;
  pathname: string | null;
  expandedModule: string | null;
  expandedScreen: string | null;
  onToggleModule: (code: string, e?: React.MouseEvent) => void;
  onToggleScreen: (code: string, e?: React.MouseEvent) => void;
  onLogout: () => void;
  scrollRef?: React.Ref<HTMLDivElement>;
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
}

const SidebarContent = React.memo(function SidebarContent({
  menuModules,
  menuLoading,
  menuError,
  onRetryMenu,
  isCollapsed,
  mobileOpen,
  onMobileClose,
  onRequestOpen,
  pathname,
  expandedModule,
  expandedScreen,
  onToggleModule,
  onToggleScreen,
  onLogout,
  scrollRef,
  onScroll,
}: SidebarContentProps) {
  // Resolve the single most-specific (longest) matching menu href so parent prefix routes
  // (e.g. /admin/user/roles vs /admin/user/roles/screens) don't double-highlight.
  const activeLeafHref = useMemo(() => {
    const normPath = normalizeRoute(pathname);
    if (!normPath) return '';

    const candidateHrefs: string[] = [];
    menuModules.forEach((mod) => {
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
  }, [menuModules, pathname]);

  const isLeafActive = useCallback(
    (targetPath?: string | null) => {
      const normTarget = normalizeRoute(targetPath);
      return Boolean(normTarget && activeLeafHref && normTarget === activeLeafHref);
    },
    [activeLeafHref]
  );

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700/60">
      {/* Logo */}
      <div
        className={`flex items-center justify-between px-4 py-4 border-b border-slate-100 dark:border-slate-700/60 ${isCollapsed ? 'justify-center' : ''}`}
      >
        <Image
          src={isCollapsed ? '/assets/images/small_logo.png' : '/assets/images/app_logo.png'}
          alt="LAKEEE Admin Portal"
          width={isCollapsed ? 32 : 160}
          height={isCollapsed ? 32 : 40}
          className={isCollapsed ? 'h-8 w-8 object-contain' : 'h-10 max-w-full object-contain'}
        />
        {mobileOpen && (
          <button
            type="button"
            onClick={onMobileClose}
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors md:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation - Stable scroll container that persists scroll state */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto scrollbar-thin py-3 px-2 space-y-0.5"
      >
        {menuLoading && menuModules.length === 0 && (
          <div className="space-y-2 px-1 py-2">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                className={`h-9 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse ${isCollapsed ? 'w-10 mx-auto' : 'w-full'}`}
              />
            ))}
          </div>
        )}
        {!menuLoading && menuError && menuModules.length === 0 && (
          <div className="mx-1 my-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/30 p-3 text-center">
            <AlertTriangle
              size={16}
              className="mx-auto text-amber-600 dark:text-amber-400 mb-1.5"
            />
            {!isCollapsed && (
              <>
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  Menu service currently not available
                </p>
                <p className="text-[10px] text-amber-700/80 dark:text-amber-300/80 mt-0.5 line-clamp-2">
                  {menuError}
                </p>
              </>
            )}
            {onRetryMenu && (
              <button
                type="button"
                onClick={onRetryMenu}
                title="Retry loading navigation menu"
                className="mt-2 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/60 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200 cursor-pointer"
              >
                <RefreshCw size={11} />
                {!isCollapsed && <span>Retry</span>}
              </button>
            )}
          </div>
        )}
        {menuModules.map((module) => {
          const IconComp = iconMap[module.icon || 'LayoutDashboard'] || LayoutDashboard;
          const isExpanded = expandedModule === module.code;
          const hasActiveChild = module.href
            ? isLeafActive(module.href) || isPathActive(pathname, module.href)
            : hasActiveScreenInTree(module.screens, isLeafActive);

          const buttonClasses = `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-600 transition-all duration-150 ${
            hasActiveChild
              ? 'font-bold'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-800 dark:hover:text-white'
          } ${isCollapsed ? 'justify-center' : ''}`;

          const displayTitle = module.title || module.module;

          return (
            <div key={module.code}>
              {/* Module header */}
              {module.href ? (
                <Link
                  href={module.href}
                  prefetch={false}
                  onClick={() => {
                    if (isCollapsed) onRequestOpen();
                  }}
                  style={
                    hasActiveChild
                      ? { backgroundColor: 'var(--primary-light-bg)', color: 'var(--primary)' }
                      : undefined
                  }
                  className={buttonClasses}
                  title={isCollapsed ? displayTitle : undefined}
                >
                  <IconComp size={17} className="flex-shrink-0" />
                  <AnimatePresence initial={false}>
                    {!isCollapsed && (
                      <motion.span
                        className="flex-1 text-left truncate"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                      >
                        {displayTitle}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={(e) => (isCollapsed ? onRequestOpen() : onToggleModule(module.code, e))}
                  style={
                    hasActiveChild
                      ? { backgroundColor: 'var(--primary-light-bg)', color: 'var(--primary)' }
                      : undefined
                  }
                  className={buttonClasses}
                  title={isCollapsed ? displayTitle : undefined}
                >
                  <IconComp size={17} className="flex-shrink-0" />
                  <AnimatePresence initial={false}>
                    {!isCollapsed && (
                      <motion.span
                        className="flex-1 text-left truncate"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                      >
                        {displayTitle}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {!isCollapsed && (
                    <ChevronDown
                      size={14}
                      className={`flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                    />
                  )}
                </button>
              )}

              {/* Sub-menu */}
              <AnimatePresence initial={false}>
                {!isCollapsed && isExpanded && module.screens.length > 0 && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: 'easeInOut' }}
                    className="overflow-hidden ml-3 pl-3 border-l border-slate-100 dark:border-slate-700/60 mt-0.5 mb-1 space-y-0.5"
                  >
                    {module.screens.map((screen) => {
                      if (screen.subScreens && screen.subScreens.length > 0) {
                        const isScreenExpanded = expandedScreen === screen.code;
                        const hasActiveSubChild = hasActiveScreenInTree(screen.subScreens, isLeafActive);

                        return (
                          <div key={screen.code} className="space-y-0.5" style={{ width: '100%' }}>
                            <button
                              type="button"
                              onClick={(e) => onToggleScreen(screen.code, e)}
                              style={hasActiveSubChild ? { color: 'var(--primary)' } : undefined}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-600 transition-all duration-150 cursor-pointer ${
                                hasActiveSubChild
                                  ? 'bg-slate-100 dark:bg-slate-800 font-bold'
                                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-white'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${hasActiveSubChild ? '' : 'bg-slate-300 dark:bg-slate-600'}`}
                                  style={
                                    hasActiveSubChild
                                      ? { backgroundColor: 'var(--primary)' }
                                      : undefined
                                  }
                                />
                                <span>{screen.title}</span>
                              </div>
                              <ChevronDown
                                size={12}
                                className={`flex-shrink-0 transition-transform duration-200 ${isScreenExpanded ? 'rotate-180' : ''}`}
                              />
                            </button>

                            <AnimatePresence initial={false}>
                              {isScreenExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                                  className="overflow-hidden ml-3 pl-3 border-l border-slate-100 dark:border-slate-800 mt-0.5 space-y-0.5"
                                >
                                  {screen.subScreens.map((subScreen) => {
                                    const targetHref =
                                      subScreen.href || subScreen.subScreens?.[0]?.href;

                                    if (!targetHref) {
                                      return (
                                        <div
                                          key={subScreen.code}
                                          className="flex items-center gap-2 px-3 py-1.5 rounded-md text-[11px] font-medium text-slate-400 dark:text-slate-500"
                                        >
                                          <span className="w-1 h-1 rounded-full flex-shrink-0 bg-slate-300 dark:bg-slate-600" />
                                          {subScreen.title}
                                        </div>
                                      );
                                    }

                                    const isSubActive = isLeafActive(targetHref);
                                    const isExternalOrStatic =
                                      targetHref.endsWith('.html') ||
                                      targetHref.includes('.html?') ||
                                      targetHref.startsWith('http');

                                    if (isExternalOrStatic) {
                                      return (
                                        <a
                                          key={subScreen.code}
                                          href={targetHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="flex items-center gap-2 px-3 py-1.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-white transition-all duration-150"
                                        >
                                          <span className="w-1 h-1 rounded-full flex-shrink-0 bg-slate-300 dark:bg-slate-600" />
                                          {subScreen.title}
                                        </a>
                                      );
                                    }

                                    return (
                                      <Link
                                        key={subScreen.code}
                                        href={targetHref}
                                        prefetch={false}
                                        style={
                                          isSubActive
                                            ? {
                                                backgroundColor: 'var(--primary)',
                                                color: '#ffffff',
                                              }
                                            : undefined
                                        }
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-[11px] font-medium transition-all duration-150 ${
                                          isSubActive
                                            ? 'shadow-sm font-semibold'
                                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-white'
                                        }`}
                                      >
                                        <span
                                          className={`w-1 h-1 rounded-full flex-shrink-0 ${isSubActive ? 'bg-white' : 'bg-slate-300 dark:bg-slate-600'}`}
                                        />
                                        {subScreen.title}
                                      </Link>
                                    );
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      }

                      const targetScreenHref = screen.href || screen.subScreens?.[0]?.href;

                      if (!targetScreenHref) {
                        return (
                          <div
                            key={screen.code}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 dark:text-slate-500"
                          >
                            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-slate-300 dark:bg-slate-600" />
                            {screen.title}
                          </div>
                        );
                      }

                      const isActive = isLeafActive(targetScreenHref);
                      const isExternalOrStatic =
                        targetScreenHref.endsWith('.html') ||
                        targetScreenHref.includes('.html?') ||
                        targetScreenHref.startsWith('http');

                      if (isExternalOrStatic) {
                        return (
                          <a
                            key={screen.code}
                            href={targetScreenHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-600 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-white transition-all duration-150"
                          >
                            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-slate-300 dark:bg-slate-600" />
                            {screen.title}
                          </a>
                        );
                      }

                      return (
                        <Link
                          key={screen.code}
                          href={targetScreenHref}
                          prefetch={false}
                          style={
                            isActive
                              ? { backgroundColor: 'var(--primary)', color: '#ffffff' }
                              : undefined
                          }
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-600 transition-all duration-150 ${
                            isActive
                              ? 'shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-white'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isActive ? 'bg-white' : 'bg-slate-300 dark:bg-slate-600'}`}
                          />
                          {screen.title}
                        </Link>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Logout */}
      <div
        className={`border-t border-slate-100 dark:border-slate-700/60 p-3 ${isCollapsed ? 'flex justify-center' : ''}`}
      >
        {isCollapsed ? (
          <button
            type="button"
            onClick={onLogout}
            className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/40 flex items-center justify-center transition-colors cursor-pointer"
            title="Logout"
          >
            <LogOut size={16} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-600 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
          >
            <LogOut size={16} />
            Logout
          </button>
        )}
      </div>
    </div>
  );
});

export default function AdminSidebar({
  collapsed,
  mobileOpen,
  onMobileClose,
  onRequestOpen,
  isInitialized = false,
  hideDesktopSidebar = false,
}: SidebarProps) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { menuModules: visibleMenuData, loading: menuLoading, error: menuError, refreshMenu } = useNavigationMenu();

  // Find active module/screen on render to prevent flickering/closing animations
  const initialActive = useMemo(() => {
    let activeModuleCode = visibleMenuData[0]?.code || 'DASH';
    let activeScreenCode: string | null = null;

    if (!pathname || visibleMenuData.length === 0) {
      return { moduleCode: activeModuleCode, screenCode: activeScreenCode };
    }

    const candidateHrefs: string[] = [];
    visibleMenuData.forEach((mod) => {
      if (mod.href) candidateHrefs.push(normalizeRoute(mod.href));
      if (mod.screens) collectScreenHrefs(mod.screens, candidateHrefs);
    });
    const normPath = normalizeRoute(pathname);
    let bestLeaf = '';
    for (const candidate of candidateHrefs) {
      if (candidate && (normPath === candidate || normPath.startsWith(`${candidate}/`))) {
        if (candidate.length > bestLeaf.length) bestLeaf = candidate;
      }
    }
    const matchesLeaf = (href?: string | null) => {
      const n = normalizeRoute(href);
      return Boolean(n && bestLeaf && n === bestLeaf);
    };

    const activeModule = visibleMenuData.find((module) => {
      if (module.href && matchesLeaf(module.href)) return true;
      return hasActiveScreenInTree(module.screens, matchesLeaf);
    });

    if (activeModule) {
      activeModuleCode = activeModule.code;
      const activeScreen = activeModule.screens.find((s) => {
        if (matchesLeaf(s.href)) return true;
        if (hasActiveScreenInTree(s.subScreens, matchesLeaf)) return true;
        return false;
      });

      if (activeScreen && activeScreen.subScreens) {
        activeScreenCode = activeScreen.code;
      }
    }

    return { moduleCode: activeModuleCode, screenCode: activeScreenCode };
  }, [pathname, visibleMenuData]);

  const [expandedModule, setExpandedModule] = useState<string | null>(initialActive.moduleCode);
  const [expandedScreen, setExpandedScreen] = useState<string | null>(initialActive.screenCode);

  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);

  // Restore scroll position from sessionStorage on mount and on route change
  useEffect(() => {
    const savedScroll = sessionStorage.getItem('admin_sidebar_scroll');
    if (savedScroll) {
      const scrollPos = Number(savedScroll);
      if (desktopScrollRef.current) {
        desktopScrollRef.current.scrollTop = scrollPos;
      }
      if (mobileScrollRef.current) {
        mobileScrollRef.current.scrollTop = scrollPos;
      }
    }
  }, [pathname]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    sessionStorage.setItem('admin_sidebar_scroll', String(e.currentTarget.scrollTop));
  }, []);

  const isCollapsed = collapsed && !mobileOpen;

  useEffect(() => {
    if (initialActive.moduleCode) {
      setExpandedModule(initialActive.moduleCode);
    }
    if (initialActive.screenCode) {
      setExpandedScreen(initialActive.screenCode);
    }
  }, [initialActive]);

  const toggleModule = useCallback((code: string, e?: React.MouseEvent) => {
    const isOpening = expandedModule !== code;
    setExpandedModule((prev) => (prev === code ? null : code));

    if (isOpening && e?.currentTarget) {
      const targetEl = e.currentTarget as HTMLElement;
      setTimeout(() => {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 50);
    }
  }, [expandedModule]);

  const toggleScreen = useCallback((code: string, e?: React.MouseEvent) => {
    const isOpening = expandedScreen !== code;
    setExpandedScreen((prev) => (prev === code ? null : code));

    if (isOpening && e?.currentTarget) {
      const targetEl = e.currentTarget as HTMLElement;
      setTimeout(() => {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 50);
    }
  }, [expandedScreen]);

  const handleLogout = useCallback(async () => {
    try {
      await axiosInstance.post('https://v2.lakeetech.com/auth/logout');
    } catch {
      /* proceed */
    }
    clearNavigationMenuCache();
    dispatch(clearProfile());
    dispatch(logout());
    toast.success('Logged out successfully');
    router.replace('/');
  }, [dispatch, router]);

  return (
    <>
      {/* Desktop sidebar */}
      {!hideDesktopSidebar && (
        <motion.aside
          className="hidden md:block flex-shrink-0 h-screen sticky top-0 z-50"
          animate={{ width: collapsed ? 64 : 240 }}
          transition={isInitialized ? { duration: 0.3, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
        >
          <SidebarContent
            menuModules={visibleMenuData}
            menuLoading={menuLoading}
            menuError={menuError}
            onRetryMenu={refreshMenu}
            isCollapsed={isCollapsed}
            mobileOpen={false}
            onMobileClose={onMobileClose}
            onRequestOpen={onRequestOpen}
            pathname={pathname}
            expandedModule={expandedModule}
            expandedScreen={expandedScreen}
            onToggleModule={toggleModule}
            onToggleScreen={toggleScreen}
            onLogout={handleLogout}
            scrollRef={desktopScrollRef}
            onScroll={handleScroll}
          />
        </motion.aside>
      )}

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.aside
            className="fixed inset-y-0 left-0 z-40 w-60 md:hidden"
            initial={{ x: -240 }}
            animate={{ x: 0 }}
            exit={{ x: -240 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <SidebarContent
              menuModules={visibleMenuData}
              menuLoading={menuLoading}
              menuError={menuError}
              onRetryMenu={refreshMenu}
              isCollapsed={false}
              mobileOpen={true}
              onMobileClose={onMobileClose}
              onRequestOpen={onRequestOpen}
              pathname={pathname}
              expandedModule={expandedModule}
              expandedScreen={expandedScreen}
              onToggleModule={toggleModule}
              onToggleScreen={toggleScreen}
              onLogout={handleLogout}
              scrollRef={mobileScrollRef}
              onScroll={handleScroll}
            />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
