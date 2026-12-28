'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import AdminSidebar from './AdminSidebar';
import AdminTopbar from './AdminTopbar';
import AdminHorizontalNav from './AdminHorizontalNav';
import AdminFooter from './AdminFooter';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { applyThemeToDom } from '@/redux/slices/themeSlice';
import { clearProfile, fetchUserProfile } from '@/redux/slices/userSlice';
import { logout } from '@/redux/slices/authSlice';
import { clearSelectedClient } from '@/redux/slices/clientSlice';
import { clearSelectedSupplier } from '@/redux/slices/supplierSlice';
import { clearSelectedCourier } from '@/redux/slices/courierSlice';
import { AlertTriangle, X } from 'lucide-react';
import {
  dismissUnavailableService,
  getUnavailableServices,
  subscribeUnavailableServices,
  UnavailableServiceEntry,
} from '@/lib/serviceHealth';

interface AdminLayoutProps {
  children: React.ReactNode;
  fullWidth?: boolean;
  pageTitle?: string;
  pageSubtitle?: string;
  pageIcon?: React.ReactNode;
  headerAction?: React.ReactNode;
  screenFit?: boolean;
}

export default function AdminLayout({
  children,
  fullWidth = true,
  pageTitle,
  pageSubtitle,
  pageIcon,
  headerAction,
  screenFit = false,
}: AdminLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const selectedClientId = useAppSelector((state) => state.client.selectedClientId);
  const selectedSupplierId = useAppSelector((state) => state.supplier.selectedSupplierId);
  const selectedCourierId = useAppSelector((state) => state.courier.selectedCourierId);

  useEffect(() => {
    if (selectedClientId && pathname && !pathname.startsWith('/admin/clients')) {
      dispatch(clearSelectedClient());
    }
    if (selectedSupplierId && pathname && !pathname.startsWith('/admin/suppliers')) {
      dispatch(clearSelectedSupplier());
    }
    if (selectedCourierId && pathname && !pathname.startsWith('/admin/courier')) {
      dispatch(clearSelectedCourier());
    }
  }, [pathname, selectedClientId, selectedSupplierId, selectedCourierId, dispatch]);

  const themeMode = useAppSelector((s) => s.theme.mode);
  const themeColor = useAppSelector((s) => s.theme.color);
  const customHex = useAppSelector((s) => s.theme.customHex);
  const menuLayout = useAppSelector((s) => s.theme.menuLayout) || 'vertical';

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [unavailableServices, setUnavailableServices] = useState<UnavailableServiceEntry[]>([]);

  useEffect(() => {
    setUnavailableServices(getUnavailableServices());
    return subscribeUnavailableServices(() => {
      setUnavailableServices(getUnavailableServices());
    });
  }, []);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== 'undefined') {
      const savedSidebar = localStorage.getItem('adminSidebarOpen');
      if (savedSidebar === 'false') {
        setSidebarOpen(false);
      } else if (savedSidebar === null && window.innerWidth <= 1366) {
        // Auto-collapse sidebar on smaller laptop screens when no manual preference is saved
        setSidebarOpen(false);
      }
      const savedMobileSidebar = localStorage.getItem('adminMobileSidebarOpen');
      if (savedMobileSidebar === 'true') {
        setMobileSidebarOpen(true);
      }
    }
    const timer = setTimeout(() => {
      setIsInitialized(true);
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  const handleToggleSidebar = (val: boolean) => {
    setSidebarOpen(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('adminSidebarOpen', String(val));
    }
  };

  const handleToggleMobileSidebar = (val: boolean) => {
    setMobileSidebarOpen(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('adminMobileSidebarOpen', String(val));
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.replace('/');
      return;
    }
    // Restore user profile
    const phone = localStorage.getItem('userPhone');
    if (phone) {
      dispatch(fetchUserProfile(phone));
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'accessToken' && !e.newValue) {
        dispatch(clearProfile());
        dispatch(logout());
        router.replace('/');
      } else if (e.key === 'userPhone' && e.newValue) {
        dispatch(clearProfile());
        dispatch(fetchUserProfile(e.newValue));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [router, dispatch]);

  useEffect(() => {
    applyThemeToDom(themeMode, themeColor, customHex, menuLayout);
  }, [themeMode, themeColor, customHex, menuLayout]);

  useEffect(() => {
    document.documentElement.classList.add('admin-shell-lock');
    window.scrollTo(0, 0);
    return () => {
      document.documentElement.classList.remove('admin-shell-lock');
    };
  }, []);

  const isHorizontal = isMounted && menuLayout === 'horizontal';

  return (
    <div className="relative h-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950">
      <AdminSidebar
        collapsed={!sidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => handleToggleMobileSidebar(false)}
        onRequestOpen={() => handleToggleSidebar(true)}
        isInitialized={isInitialized}
        hideDesktopSidebar={isHorizontal}
      />

      <div className={`relative flex-1 flex flex-col min-w-0 h-screen overflow-hidden ${isInitialized ? 'transition-all duration-300' : ''}`}>
        <AdminTopbar
          onToggleSidebar={() => handleToggleSidebar(!sidebarOpen)}
          onMobileMenu={() => handleToggleMobileSidebar(true)}
          pageTitle={pageTitle}
          pageSubtitle={pageSubtitle}
          pageIcon={pageIcon}
          headerAction={headerAction}
          isHorizontal={isHorizontal}
        />
        {isHorizontal && <AdminHorizontalNav />}
        <main className={`admin-compact-scope flex-1 min-h-0 ${screenFit ? 'overflow-hidden flex flex-col py-2 2xl:py-3' : 'overflow-auto scrollbar-thin py-3 md:py-4 2xl:py-6'} px-2.5 sm:px-3.5 lg:px-4 2xl:px-6 w-full ${fullWidth ? '' : 'max-w-screen-2xl mx-auto'}`}>
          {unavailableServices.length > 0 && (
            <div className="mb-3 space-y-2">
              {unavailableServices.map((svc) => (
                <div
                  key={svc.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/40 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200 shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle size={14} className="shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="font-semibold truncate">{svc.label} currently not available.</span>
                    <span className="hidden sm:inline text-amber-700/90 dark:text-amber-300/90 truncate">
                      {svc.message}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissUnavailableService(svc.key)}
                    className="p-1 rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0 cursor-pointer"
                    aria-label={`Dismiss ${svc.label} alert`}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {children}
        </main>
        <AdminFooter />
      </div>

      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 md:hidden"
        />
      )}
    </div>
  );
}
