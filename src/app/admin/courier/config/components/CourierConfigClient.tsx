'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  ArrowLeft, Truck, Layers, MapPin, Globe, DollarSign, RefreshCw, AlertCircle, Loader2, ChevronDown
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { selectCourier } from '@/redux/slices/courierSlice';
import { CourierPartner } from '@/types/courier';
import { getMediaViewUrl } from '@/services/mediaApi';
import CourierServicesTab from './CourierServicesTab';
import CourierPincodesTab from './CourierPincodesTab';
import CourierZonesTab from './CourierZonesTab';
import CourierRatesTab from './CourierRatesTab';

// Helper to safely convert any value (including unexpected objects {}) to a clean string
export const toRenderableText = (val: any, fallback = ''): string => {
  if (val == null) return fallback;
  if (typeof val === 'string') return val.trim() || fallback;
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object') {
    try {
      const s = JSON.stringify(val);
      return s === '{}' || s === '[]' ? fallback : s;
    } catch {
      return fallback;
    }
  }
  return String(val) || fallback;
};

// Helper to robustly parse NDJSON or JSON responses
const parseCourierResponse = (raw: any): CourierPartner[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((c) => c && typeof c === 'object' && c.id != null);
  }
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) {
      return raw.data.filter((c: any) => c && typeof c === 'object' && c.id != null);
    }
    if (raw.data && typeof raw.data === 'object' && raw.data.id != null) return [raw.data];
    if (raw.id != null) return [raw];
    return [];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Try full JSON parse
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((c) => c && typeof c === 'object' && c.id != null);
      }
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.data)) {
          return parsed.data.filter((c: any) => c && typeof c === 'object' && c.id != null);
        }
        if (parsed.data && typeof parsed.data === 'object' && parsed.data.id != null) return [parsed.data];
        if (parsed.id != null) return [parsed];
      }
    } catch {
      // Fall through to NDJSON line-by-line parsing
    }

    // NDJSON line-by-line
    const list: CourierPartner[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const l = line.trim();
      if (l) {
        try {
          const item = JSON.parse(l);
          if (Array.isArray(item)) {
            item.forEach((sub) => {
              if (sub && typeof sub === 'object' && sub.id != null) list.push(sub);
            });
          } else if (item && typeof item === 'object') {
            if (Array.isArray(item.data)) {
              item.data.forEach((sub: any) => {
                if (sub && typeof sub === 'object' && sub.id != null) list.push(sub);
              });
            } else if (item.id != null) {
              list.push(item);
            }
          }
        } catch (e) {
          console.error('Error parsing NDJSON line:', l, e);
        }
      }
    });
    return list;
  }
  return [];
};

export default function CourierConfigClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const reduxCourier = useAppSelector((state) => state.courier.selectedCourier);
  const reduxCourierRef = React.useRef<CourierPartner | null>(reduxCourier);
  useEffect(() => {
    reduxCourierRef.current = reduxCourier;
  }, [reduxCourier]);

  const [courier, setCourier] = useState<CourierPartner | null>(() => {
    if (reduxCourier && reduxCourier.id != null) return reduxCourier;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('selectedCourier');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object' && parsed.id != null) {
            return parsed;
          }
        } catch {}
      }
    }
    return null;
  });

  const [allCouriers, setAllCouriers] = useState<CourierPartner[]>([]);
  const [loadingCourier, setLoadingCourier] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'SERVICES' | 'PINCODES' | 'ZONES' | 'RATES'>('SERVICES');

  const courierIdParam = searchParams.get('courierId');

  // 1. Fetch all couriers list once
  const fetchAllCouriers = useCallback(async () => {
    try {
      const res = await axiosInstance.get('/courier', {
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      const list = parseCourierResponse(res.data);
      const sorted = list.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      setAllCouriers(sorted);
      return sorted;
    } catch (err) {
      console.error('Failed to load courier list:', err);
      return [];
    }
  }, []);

  // 2. Resolve active courier based on courierIdParam and allCouriers
  useEffect(() => {
    let isCancelled = false;

    const resolveCourier = async () => {
      const targetId = courierIdParam ? Number(courierIdParam) : null;

      // If we already have the matching courier in state, do not trigger loading flicker
      if (courier && targetId && Number(courier.id) === targetId) {
        setLoadingCourier(false);
        if (allCouriers.length === 0) {
          fetchAllCouriers();
        }
        return;
      }

      setLoadingCourier(true);
      setFetchError('');

      // Fetch or use existing allCouriers
      let couriersList = allCouriers;
      if (couriersList.length === 0) {
        couriersList = await fetchAllCouriers();
        if (isCancelled) return;
      }

      let matched: CourierPartner | undefined;

      // Check if targetId is in the list
      if (targetId && !isNaN(targetId)) {
        matched = couriersList.find((c) => Number(c.id) === targetId);
      } else if (!targetId && couriersList.length > 0) {
        matched = couriersList[0];
      }

      // Fallback: direct API fetch by ID if not found in list
      if (!matched && targetId && !isNaN(targetId)) {
        if (reduxCourierRef.current && Number(reduxCourierRef.current.id) === targetId) {
          matched = reduxCourierRef.current;
        } else if (typeof window !== 'undefined') {
          const saved = localStorage.getItem('selectedCourier');
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (parsed && Number(parsed.id) === targetId) {
                matched = parsed;
              }
            } catch {}
          }
        }

        if (!matched) {
          try {
            const directRes = await axiosInstance.get(`/courier/${targetId}`, {
              responseType: 'text',
              headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
            });
            if (isCancelled) return;
            const directParsed = parseCourierResponse(directRes.data);
            if (directParsed.length > 0) {
              matched = directParsed[0];
            }
          } catch (err) {
            console.warn(`Direct fetch for courier ID ${targetId} fallback failed:`, err);
          }
        }
      }

      if (isCancelled) return;

      if (matched) {
        setCourier(matched);
        if (!reduxCourierRef.current || reduxCourierRef.current.id !== matched.id) {
          dispatch(selectCourier(matched));
        }
        if (!courierIdParam || Number(courierIdParam) !== matched.id) {
          router.replace(`/admin/courier/config?courierId=${matched.id}`);
        }
      } else {
        setFetchError('No courier partner found for this configuration.');
      }

      setLoadingCourier(false);
    };

    resolveCourier();

    return () => {
      isCancelled = true;
    };
  }, [courierIdParam, allCouriers, fetchAllCouriers, dispatch, router]);

  // Handler for switching active courier from the dropdown
  const handleSwitchCourier = (newCourierId: number) => {
    const selected = allCouriers.find((c) => Number(c.id) === newCourierId);
    if (selected) {
      setCourier(selected);
      dispatch(selectCourier(selected));
      router.push(`/admin/courier/config?courierId=${selected.id}`);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Courier Partner Banner / Card Context */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        {loadingCourier && !courier ? (
          <div className="py-8 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
            <span className="text-xs text-slate-500 font-semibold">Loading Courier Configuration...</span>
          </div>
        ) : courier ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start md:items-center gap-4">
              <button
                type="button"
                onClick={() => router.push('/admin/courier/partners')}
                className="w-10 h-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors shadow-2xs shrink-0 cursor-pointer"
                title="Back to Courier Partners"
              >
                <ArrowLeft size={18} />
              </button>

              <div className="w-14 h-14 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 flex items-center justify-center flex-shrink-0 shadow-sm">
                {typeof courier.logoUrl === 'string' && courier.logoUrl.trim() ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={getMediaViewUrl(courier.logoUrl)}
                    alt={toRenderableText(courier.courierName, 'Courier')}
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                ) : (
                  <Truck size={28} className="text-[var(--primary)]" />
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-800 dark:text-white">
                    {toRenderableText(courier.courierName, `Courier #${courier.id}`)}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-[var(--primary-light-bg)] text-[var(--primary)]">
                    {toRenderableText(courier.courierCode, 'CODE')}
                  </span>
                  {toRenderableText(courier.vendorNo) && (
                    <span className="text-xs font-semibold text-slate-400">
                      Vendor: {toRenderableText(courier.vendorNo)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {toRenderableText(courier.businessName) && <span>{toRenderableText(courier.businessName)}</span>}
                  {toRenderableText(courier.originCityCode) && (
                    <span>Origin Hub: <strong>{toRenderableText(courier.originCityCode)}</strong> ({toRenderableText(courier.originBranchCode, 'Main')})</span>
                  )}
                  {toRenderableText(courier.websiteAddress) && (
                    <a
                      href={toRenderableText(courier.websiteAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <Globe size={13} />
                      Website
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100 dark:border-slate-800">
              {/* Courier Partner Switcher Dropdown */}
              {allCouriers.length > 0 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="courier-select" className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Switch Partner:
                  </label>
                  <select
                    id="courier-select"
                    value={courier.id}
                    onChange={(e) => handleSwitchCourier(Number(e.target.value))}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer shadow-2xs"
                  >
                    {allCouriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {toRenderableText(c.courierName, `Courier #${c.id}`)} ({toRenderableText(c.courierCode, 'CODE')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => router.push('/admin/courier/partners')}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Partners List
              </button>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-900/20 text-amber-500 mx-auto flex items-center justify-center">
              <Truck size={24} />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                {fetchError || 'No Courier Selected'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Please select an active courier partner to view and configure service setup.
              </p>
            </div>

            {allCouriers.length > 0 && (
              <div className="pt-2 flex items-center justify-center gap-2">
                <select
                  aria-label="Select Courier Partner"
                  onChange={(e) => handleSwitchCourier(Number(e.target.value))}
                  defaultValue=""
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
                >
                  <option value="" disabled>
                    -- Select a Courier Partner --
                  </option>
                  {allCouriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {toRenderableText(c.courierName, `Courier #${c.id}`)} ({toRenderableText(c.courierCode, 'CODE')})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => fetchAllCouriers()}
                className="px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={() => router.push('/admin/courier/partners')}
                className="px-4 py-2 text-xs font-bold text-white rounded-xl shadow-sm cursor-pointer transition-opacity hover:opacity-95"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                Go to Courier Partners List
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Multi-Tab Navigation */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto scrollbar-none">
        {/* Tab 1 */}
        <button
          onClick={() => setActiveTab('SERVICES')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'SERVICES'
              ? 'border-[var(--primary)] text-[var(--primary)]'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
        >
          <Layers size={16} />
          Courier Services & Modes Setup
        </button>

        {/* Tab 2: Pincode Serviceability */}
        <button
          onClick={() => setActiveTab('PINCODES')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'PINCODES'
              ? 'border-[var(--primary)] text-[var(--primary)]'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
        >
          <MapPin size={16} />
          Pincode Serviceability
        </button>

        {/* Tab 3: Courier Zones */}
        <button
          onClick={() => setActiveTab('ZONES')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'ZONES'
              ? 'border-[var(--primary)] text-[var(--primary)]'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
        >
          <Layers size={16} />
          Zones
        </button>

        {/* Tab 4: Rates */}
        <button
          onClick={() => setActiveTab('RATES')}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'RATES'
              ? 'border-[var(--primary)] text-[var(--primary)]'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
        >
          <DollarSign size={16} />
          Rates
        </button>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'SERVICES' && <CourierServicesTab courier={courier} />}

      {activeTab === 'PINCODES' && <CourierPincodesTab courier={courier} />}

      {activeTab === 'ZONES' && <CourierZonesTab courier={courier} />}

      {activeTab === 'RATES' && <CourierRatesTab courier={courier} />}
    </div>
  );
}
