'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Download, Search, Loader2, FileSpreadsheet, 
  Truck, MapPin, Filter, X, CheckCircle2
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { CourierPartner } from '@/types/courier';

export default function ServiceablePincodeReportClient() {
  // Couriers list state
  const [couriers, setCouriers] = useState<CourierPartner[]>([]);
  const [loadingCouriers, setLoadingCouriers] = useState<boolean>(true);

  // Filter States (All filters are optional)
  const [selectedCourierId, setSelectedCourierId] = useState<string>('');
  const [shipMode, setShipMode] = useState<'ALL' | 'DP' | 'SURFACE'>('ALL');
  const [pincode, setPincode] = useState<string>('');
  const [debouncedPincode, setDebouncedPincode] = useState<string>('');

  // Download State
  const [downloading, setDownloading] = useState<boolean>(false);
  const [downloadSeconds, setDownloadSeconds] = useState<number>(0);

  // Timer for download duration
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (downloading) {
      setDownloadSeconds(0);
      interval = setInterval(() => {
        setDownloadSeconds((s) => s + 1);
      }, 1000);
    } else {
      setDownloadSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [downloading]);

  // Debounce pincode input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPincode(pincode.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [pincode]);

  // NDJSON & JSON Parser helper
  const parseNdjson = useCallback(<T,>(raw: any): T[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.filter((item) => item && typeof item === 'object');
    }
    if (typeof raw === 'object') {
      if (Array.isArray(raw.data)) {
        return raw.data.filter((item: any) => item && typeof item === 'object');
      }
      if (raw.data && typeof raw.data === 'object') return [raw.data];
      return [raw];
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return [];

      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter((item) => item && typeof item === 'object');
        }
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) {
            return parsed.data.filter((item: any) => item && typeof item === 'object');
          }
          if (parsed.data && typeof parsed.data === 'object') return [parsed.data];
          return [parsed];
        }
      } catch {}

      const list: T[] = [];
      trimmed.split(/\r?\n/).forEach((line) => {
        const l = line.trim();
        if (l) {
          try {
            const item = JSON.parse(l);
            if (Array.isArray(item)) {
              item.forEach((sub) => {
                if (sub && typeof sub === 'object') list.push(sub);
              });
            } else if (item && typeof item === 'object') {
              if (Array.isArray(item.data)) {
                item.data.forEach((sub: any) => {
                  if (sub && typeof sub === 'object') list.push(sub);
                });
              } else {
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
  }, []);

  // Fetch Couriers using /courier (same as /admin/courier/partners)
  const fetchCouriers = useCallback(async () => {
    setLoadingCouriers(true);
    try {
      const response = await axiosInstance.get('/courier', {
        responseType: 'text',
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      const parsed = parseNdjson<CourierPartner>(response.data);
      const sorted = parsed.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      setCouriers(sorted);
    } catch (err) {
      console.error('Failed to load couriers:', err);
      toast.error('Failed to load courier partners list');
    } finally {
      setLoadingCouriers(false);
    }
  }, [parseNdjson]);

  useEffect(() => {
    fetchCouriers();
  }, [fetchCouriers]);

  // Selected courier partner object
  const selectedCourier = useMemo(() => {
    if (!selectedCourierId) return null;
    return couriers.find((c) => String(c.id) === String(selectedCourierId)) || null;
  }, [couriers, selectedCourierId]);

  // Construct download params (all filters optional)
  const getDownloadParams = useCallback(() => {
    const params: Record<string, any> = {};

    if (selectedCourierId && selectedCourierId !== 'ALL') {
      params.courierId = Number(selectedCourierId);
    }

    if (shipMode && shipMode !== 'ALL') {
      params.shipMode = shipMode;
    }

    const pin = (debouncedPincode || pincode).trim();
    if (pin) {
      params.pincode = pin;
    }

    return params;
  }, [selectedCourierId, shipMode, debouncedPincode, pincode]);

  const extractErrorMessage = async (err: any): Promise<string> => {
    if (err?.code === 'ECONNABORTED' || err?.message?.includes('timeout')) {
      return 'Request timed out while preparing the file. The dataset is large, please try again or filter by courier/mode.';
    }
    if (err?.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const json = JSON.parse(text);
        if (json.message) return json.message;
        if (json.error) return json.error;
        if (text && text.length < 300) return text;
      } catch {}
    }
    return err?.response?.data?.message || err?.message || 'Failed to download serviceable pincodes report.';
  };

  // Download Serviceable Pincodes File
  const handleDownload = async () => {
    setDownloading(true);
    const toastId = toast.loading('Preparing serviceable pincodes download (this may take a moment for large datasets)...');

    try {
      const params = getDownloadParams();
      const queryStr = new URLSearchParams(params).toString();
      const pathWithQuery = `/courier/serviceable-pincodes/download${queryStr ? `?${queryStr}` : ''}`;
      const directUrl = `https://v2.lakeetech.com${pathWithQuery}`;
      
      console.log(`[Serviceable Pincode Report Download] Fast Direct Request (matching Swagger):\nGET ${directUrl}`);

      let responseData: any;
      let responseHeaders: any = {};

      try {
        // 1. Direct call to backend (matches Swagger, fast ~10-15s, avoids Next.js node proxy buffer)
        const res = await axiosInstance.get(directUrl, {
          responseType: 'blob',
          timeout: 180000,
          headers: {
            Accept: '*/*',
          },
        });
        responseData = res.data;
        responseHeaders = res.headers;
      } catch (directErr: any) {
        console.warn('Direct request failed, attempting local proxy fallback...', directErr);

        // 2. Fallback: via Next.js proxy
        const res = await axiosInstance.get(pathWithQuery, {
          responseType: 'blob',
          timeout: 180000,
          headers: {
            Accept: '*/*',
          },
        });
        responseData = res.data;
        responseHeaders = res.headers;
      }

      // Filename deduction from header or default
      let filename = `serviceable_pincodes${params.courierId ? `_courier_${params.courierId}` : '_all'}${params.shipMode ? `_${params.shipMode}` : ''}${params.pincode ? `_${params.pincode}` : ''}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      
      const disposition = responseHeaders?.['content-disposition'];
      if (disposition && typeof disposition === 'string') {
        const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
        if (filenameMatch && filenameMatch[1]) {
          try {
            filename = decodeURIComponent(filenameMatch[1].replace(/['"]/g, '').trim());
          } catch {
            filename = filenameMatch[1].replace(/['"]/g, '').trim();
          }
        }
      }

      const blob = responseData instanceof Blob
        ? responseData
        : new Blob([responseData], {
            type: String(responseHeaders?.['content-type'] || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
          });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success('Report downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error('Download report failed:', err);
      const msg = await extractErrorMessage(err);
      toast.error(msg, { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedCourierId('');
    setShipMode('ALL');
    setPincode('');
    setDebouncedPincode('');
  };

  const hasFilters = Boolean(selectedCourierId) || shipMode !== 'ALL' || Boolean(pincode);

  return (
    <div className="space-y-6">
      {/* Header Info Banner */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-600 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-sm">
              <FileSpreadsheet size={14} />
              <span>Logistics Intelligence & Export</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Serviceable Pincode Report</h1>
            <p className="text-blue-100 text-xs sm:text-sm max-w-2xl leading-relaxed">
              Export serviceable pincodes across all or selected courier partners. Filter by specific courier, delivery shipping mode (DP or SURFACE), and target pincode, or download the entire dataset directly without any filters.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-2 px-6 py-3 bg-white text-blue-700 hover:bg-blue-50 disabled:opacity-50 font-bold text-sm rounded-xl shadow-md transition-all active:scale-95"
            >
              {downloading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>{downloadSeconds > 0 ? `Downloading (${downloadSeconds}s)...` : 'Downloading...'}</span>
                </>
              ) : (
                <>
                  <Download size={18} />
                  <span>Download Report</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Filter Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">Report Filters (Optional)</h2>
            <span className="text-xs text-slate-400">All filters are optional. You can download the entire report with or without filters.</span>
          </div>
          {hasFilters && (
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 hover:underline transition-all"
            >
              <X size={14} />
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. Courier Partner Dropdown (Optional) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Truck size={14} className="text-slate-500" />
                Courier Partner
              </span>
              {loadingCouriers && (
                <span className="text-[11px] font-normal text-slate-400 flex items-center gap-1">
                  <Loader2 size={10} className="animate-spin" /> Loading
                </span>
              )}
            </label>
            <select
              value={selectedCourierId}
              onChange={(e) => setSelectedCourierId(e.target.value)}
              disabled={loadingCouriers}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
            >
              <option value="">All Couriers (All Partners)</option>
              {couriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courierName} {c.courierCode ? `(${c.courierCode})` : ''} {c.status === false ? '[Inactive]' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              Leave as &quot;All Couriers&quot; to export serviceable pincodes across all partners
            </p>
          </div>

          {/* 2. Ship Mode Dropdown (Optional) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Filter size={14} className="text-slate-500" />
              Shipping Mode (shipMode)
            </label>
            <select
              value={shipMode}
              onChange={(e) => setShipMode(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
            >
              <option value="ALL">All Modes / Both (DP & SURFACE)</option>
              <option value="DP">DP (Direct Pin / Express)</option>
              <option value="SURFACE">SURFACE</option>
            </select>
            <p className="text-[11px] text-slate-400">
              {shipMode === 'ALL'
                ? 'Exports both DP and SURFACE pincodes'
                : `Filter strictly by ${shipMode} mode`}
            </p>
          </div>

          {/* 3. Pincode Input (Optional) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin size={14} className="text-slate-500" />
              Pincode (Optional)
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="e.g. 600028..."
                className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              />
              {pincode && (
                <button
                  onClick={() => setPincode('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">Leave blank to export all serviceable pincodes</p>
          </div>
        </div>

        {/* Action & Filter Summary Bar */}
        <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-200/60 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Selected Scope:</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-semibold text-xs border border-blue-200/50 dark:border-blue-800/50">
              <Truck size={13} />
              {selectedCourier ? selectedCourier.courierName : 'All Couriers'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 font-semibold text-xs border border-indigo-200/50 dark:border-indigo-800/50">
              <Filter size={13} />
              Mode: {shipMode === 'ALL' ? 'Both (DP & SURFACE)' : shipMode}
            </span>
            {pincode.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-semibold text-xs border border-amber-200/50 dark:border-amber-800/50">
                <MapPin size={13} />
                Pincode: {pincode.trim()}
              </span>
            )}
          </div>

          <button
            onClick={handleDownload}
            disabled={downloading}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all active:scale-95"
          >
            {downloading ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>{downloadSeconds > 0 ? `Downloading (${downloadSeconds}s)...` : 'Downloading File...'}</span>
              </>
            ) : (
              <>
                <Download size={15} />
                <span>Download Serviceable Pincodes</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Dataset Overview & Instructions Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <CheckCircle2 size={14} className="text-emerald-500" />
          Export Dataset Details
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-300">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <span className="font-bold text-slate-800 dark:text-slate-100 block">Comprehensive Coverage</span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Export includes serviceable postal codes, handling city and branch routing codes, state classifications, and expected delivery turnaround days.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <span className="font-bold text-slate-800 dark:text-slate-100 block">Service & Payment Modes</span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Provides granular visibility on COD availability, prepaid delivery eligibility, and operational routing modes (DP Direct Pin vs SURFACE).
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <span className="font-bold text-slate-800 dark:text-slate-100 block">Real-time Data Export</span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Generated directly from the master logistics serviceability index via <code>/courier/serviceable-pincodes/download</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
