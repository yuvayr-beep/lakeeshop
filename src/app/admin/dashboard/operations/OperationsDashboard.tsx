'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Package, Truck, AlertTriangle, Clock, Zap, Activity, Calendar, RefreshCw, TrendingUp, Building2, Layers, TrendingDown, AlertCircle } from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import axiosInstance from '@/lib/axios';

function getYesterdayDateStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPastDateStr(daysAgo: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayDateStr() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateLabel(dStr: string) {
  try {
    const parts = dStr.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    }
    return dStr;
  } catch {
    return dStr;
  }
}

const orderStatusData = [
  { name: 'Processing', value: 312, color: '#3b82f6' },
  { name: 'Shipped', value: 487, color: '#8b5cf6' },
  { name: 'Delivered', value: 1243, color: '#10b981' },
  { name: 'Returned', value: 89, color: '#f59e0b' },
  { name: 'Cancelled', value: 67, color: '#ef4444' },
];

const STATUS_CONFIG_MAP: Record<string, { label: string; color: string }> = {
  DELIVERED: { label: 'Delivered', color: '#10b981' },
  OUTSCAN_DONE: { label: 'Outscan Done', color: '#14b8a6' },
  AWB_ASSIGNED: { label: 'AWB Assigned', color: '#8b5cf6' },
  CANCELLED: { label: 'Cancelled', color: '#ef4444' },
  RETURNED: { label: 'Returned', color: '#f97316' },
  COURIER_ASSIGNED: { label: 'Courier Assigned', color: '#3b82f6' },
  REVERSE_PICKUP_CREATED: { label: 'Reverse Pickup', color: '#a855f7' },
  PICKUP_CONFIRMED: { label: 'Pickup Confirmed', color: '#06b6d4' },
  EXPECTING_RETURN: { label: 'Expecting Return', color: '#f59e0b' },
  LOST: { label: 'Lost', color: '#dc2626' },
  STOCK_ASSIGNED: { label: 'Stock Assigned', color: '#0ea5e9' },
  RECEIVED: { label: 'Received', color: '#6366f1' },
};

const orderStatusConfig: Record<string, string> = {
  Shipped: 'bg-blue-50 text-blue-700 border border-blue-200',
  Processing: 'bg-amber-50 text-amber-700 border border-amber-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Pending: 'bg-slate-100 text-slate-600 border border-slate-200',
  Cancelled: 'bg-red-50 text-red-700 border border-red-200',
};

const topClientsData = [
  { client: 'Reliance', orders: 342 },
  { client: 'Tata', orders: 287 },
  { client: 'Flipkart', orders: 256 },
  { client: 'Amazon', orders: 198 },
  { client: 'Meesho', orders: 167 },
];

const stockAlerts = [
  { sku: 'SKU-8821', warehouse: 'Chennai WH', stock: 12, damaged: 3, status: 'critical' },
  { sku: 'SKU-4432', warehouse: 'Mumbai WH', stock: 45, damaged: 0, status: 'warning' },
  { sku: 'SKU-9901', warehouse: 'Delhi WH', stock: 8, damaged: 2, status: 'critical' },
  { sku: 'SKU-3312', warehouse: 'Bangalore WH', stock: 67, damaged: 5, status: 'normal' },
  { sku: 'SKU-7721', warehouse: 'Hyderabad WH', stock: 23, damaged: 1, status: 'warning' },
];

const recentOrders = [
  { id: 'ORD-2605-001', client: 'Reliance Retail', status: 'Shipped', courier: 'BlueDart', date: '23 May 2026' },
  { id: 'ORD-2605-002', client: 'Amazon India', status: 'Processing', courier: 'Delhivery', date: '23 May 2026' },
  { id: 'ORD-2605-003', client: 'Flipkart', status: 'Delivered', courier: 'Ekart', date: '22 May 2026' },
  { id: 'ORD-2605-004', client: 'Meesho', status: 'Pending', courier: 'DTDC', date: '22 May 2026' },
  { id: 'ORD-2605-005', client: 'Tata Cliq', status: 'Cancelled', courier: '—', date: '21 May 2026' },
];

const kpiCards = [
  { label: 'Pending Stock Assign', value: 24, icon: Package, color: 'amber', severity: 'warning' },
  { label: 'Critical Stock Assign', value: 7, icon: AlertTriangle, color: 'red', severity: 'critical' },
  { label: 'Escalated Stock Assign', value: 3, icon: Zap, color: 'rose', severity: 'critical' },
  { label: 'Pending Courier Assign', value: 18, icon: Truck, color: 'blue', severity: 'normal' },
  { label: 'Pending Outscan', value: 12, icon: Clock, color: 'violet', severity: 'warning' },
  { label: 'Outscan Stock Available', value: 9, icon: Package, color: 'indigo', severity: 'normal' },
  { label: 'Pending Delivery', value: 31, icon: Truck, color: 'emerald', severity: 'normal' },
];

const colorMap: Record<string, { bg: string; icon: string; badge: string }> = {
  amber: { bg: 'bg-amber-50 dark:bg-amber-900/20', icon: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600', badge: 'bg-amber-100 text-amber-700' },
  red: { bg: 'bg-red-50 dark:bg-red-900/20', icon: 'bg-red-100 dark:bg-red-900/40 text-red-600', badge: 'bg-red-100 text-red-700' },
  rose: { bg: 'bg-rose-50 dark:bg-rose-900/20', icon: 'bg-rose-100 dark:bg-rose-900/40 text-rose-600', badge: 'bg-rose-100 text-rose-700' },
  blue: { bg: 'bg-blue-50 dark:bg-blue-900/20', icon: 'bg-blue-100 dark:bg-blue-900/40 text-blue-600', badge: 'bg-blue-100 text-blue-700' },
  violet: { bg: 'bg-violet-50 dark:bg-violet-900/20', icon: 'bg-violet-100 dark:bg-violet-900/40 text-violet-600', badge: 'bg-violet-100 text-violet-700' },
  indigo: { bg: 'bg-indigo-50 dark:bg-indigo-900/20', icon: 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600', badge: 'bg-indigo-100 text-indigo-700' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-900/20', icon: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600', badge: 'bg-emerald-100 text-emerald-700' },
};

function ReportServiceFallback({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="h-[220px] flex flex-col items-center justify-center text-center px-4">
      <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2.5">
        <AlertTriangle size={18} />
      </div>
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
        Reports Service Currently Not Available
      </p>
      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 max-w-xs line-clamp-2">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
      >
        <RefreshCw size={12} />
        Retry Report
      </button>
    </div>
  );
}

export default function OperationsDashboard() {
  const [selectedDate, setSelectedDate] = useState<string>('2026-08-27');
  const [clientViewMode, setClientViewMode] = useState<'chart' | 'grid'>('chart');
  const [metricsData, setMetricsData] = useState<any>(null);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(true);
  const [metricsError, setMetricsError] = useState<string>('');
  const [metricsRetryKey, setMetricsRetryKey] = useState<number>(0);

  // First Day Dispatch Report States
  const [dispatchPeriod, setDispatchPeriod] = useState<7 | 30>(7);
  const [dispatchRows, setDispatchRows] = useState<any[]>([]);
  const [dispatchColumns, setDispatchColumns] = useState<string[]>([]);
  const [loadingDispatch, setLoadingDispatch] = useState<boolean>(true);
  const [dispatchError, setDispatchError] = useState<string>('');
  const [dispatchRetryKey, setDispatchRetryKey] = useState<number>(0);

  // Stagnant Inventory Report States
  const [stagnantDaysWindow, setStagnantDaysWindow] = useState<number>(30);
  const [stagnantItems, setStagnantItems] = useState<any[]>([]);
  const [loadingStagnant, setLoadingStagnant] = useState<boolean>(true);
  const [stagnantError, setStagnantError] = useState<string>('');
  const [stagnantRetryKey, setStagnantRetryKey] = useState<number>(0);

  // Slow Moving Inventory Report States
  const [slowMovingDaysWindow, setSlowMovingDaysWindow] = useState<number>(30);
  const [slowMovingThreshold, setSlowMovingThreshold] = useState<number>(50);
  const [slowMovingItems, setSlowMovingItems] = useState<any[]>([]);
  const [loadingSlowMoving, setLoadingSlowMoving] = useState<boolean>(true);
  const [slowMovingError, setSlowMovingError] = useState<string>('');
  const [slowMovingRetryKey, setSlowMovingRetryKey] = useState<number>(0);

  useEffect(() => {
    let isSubscribed = true;
    setLoadingMetrics(true);
    setMetricsError('');

    async function fetchDashboardMetrics() {
      try {
        console.log('[Dashboard Metrics API Request] GET /order/sse/dashboard-metrics?date=' + selectedDate, {
          date: selectedDate,
          endpoint: `/order/sse/dashboard-metrics?date=${selectedDate}`,
        });

        const response = await axiosInstance.get(`/order/sse/dashboard-metrics?date=${selectedDate}`, {
          headers: { Accept: 'text/event-stream' },
          responseType: 'text',
        });
        if (!isSubscribed) return;

        const raw = response.data;
        let parsed: any = null;

        if (typeof raw === 'string') {
          const lines = raw.split('\n');
          for (const line of lines) {
            if (line.startsWith('data:')) {
              const jsonStr = line.replace(/^data:/, '').trim();
              try {
                parsed = JSON.parse(jsonStr);
                break;
              } catch {}
            }
          }
          if (!parsed) {
            try {
              parsed = JSON.parse(raw.trim());
            } catch {}
          }
        } else if (raw && typeof raw === 'object') {
          parsed = raw;
        }

        if (parsed && isSubscribed) {
          console.log('[Dashboard Metrics API Response Data]:', parsed);
          setMetricsData(parsed);
        }
      } catch (err: any) {
        console.warn('Error fetching dashboard metrics SSE:', err);
        if (isSubscribed) {
          setMetricsError(err?.message || 'Order Service is currently not available.');
        }
      } finally {
        if (isSubscribed) setLoadingMetrics(false);
      }
    }

    fetchDashboardMetrics();

    return () => {
      isSubscribed = false;
    };
  }, [selectedDate, metricsRetryKey]);

  // Fetch First Day Dispatch Report Data
  useEffect(() => {
    let isMounted = true;
    setLoadingDispatch(true);
    setDispatchError('');

    async function fetchFirstDayDispatchData() {
      try {
        const res = await axiosInstance.get(`/reports/report/first_day_dispatch?period=${dispatchPeriod}`);
        if (!isMounted) return;
        if (res.data && res.data.status === 'success') {
          setDispatchRows(res.data.data || []);
          setDispatchColumns(res.data.columns || []);
        }
      } catch (err: any) {
        console.warn('Error fetching first day dispatch report for dashboard:', err);
        if (isMounted) {
          setDispatchError(
            err?.message || 'Reports Service is temporarily unavailable. Please retry.'
          );
        }
      } finally {
        if (isMounted) setLoadingDispatch(false);
      }
    }

    fetchFirstDayDispatchData();

    return () => {
      isMounted = false;
    };
  }, [dispatchPeriod, dispatchRetryKey]);

  // Fetch Stagnant Inventory Report Data
  useEffect(() => {
    let isMounted = true;
    setLoadingStagnant(true);
    setStagnantError('');

    async function fetchStagnantData() {
      try {
        const fromDate = getPastDateStr(stagnantDaysWindow);
        const toDate = getTodayDateStr();
        const res = await axiosInstance.get('/reports/report/stagnant', {
          params: {
            fromdate: fromDate,
            todate: toDate,
          },
          headers: {
            accept: 'application/json',
          },
        });
        if (!isMounted) return;
        const items = Array.isArray(res.data?.data) ? res.data.data : [];
        setStagnantItems(items);
      } catch (err: any) {
        console.warn('Error fetching stagnant inventory for dashboard:', err);
        if (isMounted) {
          setStagnantError(
            err?.message || 'Reports Service is temporarily unavailable. Please retry.'
          );
        }
      } finally {
        if (isMounted) setLoadingStagnant(false);
      }
    }

    fetchStagnantData();

    return () => {
      isMounted = false;
    };
  }, [stagnantDaysWindow, stagnantRetryKey]);

  // Fetch Slow Moving Inventory Report Data
  useEffect(() => {
    let isMounted = true;
    setLoadingSlowMoving(true);
    setSlowMovingError('');

    async function fetchSlowMovingData() {
      try {
        const fromDate = getPastDateStr(slowMovingDaysWindow);
        const toDate = getTodayDateStr();
        const res = await axiosInstance.get('/reports/report/slow_moving', {
          params: {
            fromdate: fromDate,
            todate: toDate,
            percentage: slowMovingThreshold,
          },
          headers: {
            accept: 'application/json',
          },
        });
        if (!isMounted) return;
        const items = Array.isArray(res.data?.data) ? res.data.data : [];
        setSlowMovingItems(items);
      } catch (err: any) {
        console.warn('Error fetching slow moving inventory for dashboard:', err);
        if (isMounted) {
          setSlowMovingError(
            err?.message || 'Reports Service is temporarily unavailable. Please retry.'
          );
        }
      } finally {
        if (isMounted) setLoadingSlowMoving(false);
      }
    }

    fetchSlowMovingData();

    return () => {
      isMounted = false;
    };
  }, [slowMovingDaysWindow, slowMovingThreshold, slowMovingRetryKey]);

  // Transform clientOrderCounts for Orders Overview chart
  const clientOrderChartData = useMemo(() => {
    if (!metricsData || !metricsData.clientOrderCounts) return [];
    const countsMap = metricsData.clientOrderCounts as Record<string, number>;
    return Object.entries(countsMap)
      .map(([client, count]) => ({
        client,
        shortName: client.length > 14 ? `${client.substring(0, 14)}...` : client,
        orders: count,
      }))
      .filter((item) => item.orders > 0)
      .sort((a, b) => b.orders - a.orders);
  }, [metricsData]);

  // Total Client Orders Count
  const totalClientOrders = useMemo(() => {
    return clientOrderChartData.reduce((acc, curr) => acc + curr.orders, 0);
  }, [clientOrderChartData]);

  // Transform statusCounts for Order Status Pie chart & list
  const orderStatusChartData = useMemo(() => {
    if (!metricsData || !metricsData.statusCounts) return [];
    const statusCountsMap = metricsData.statusCounts as Record<string, number>;
    return Object.entries(statusCountsMap)
      .map(([statusCode, count]) => {
        const config = STATUS_CONFIG_MAP[statusCode] || {
          label: statusCode.replace(/_/g, ' '),
          color: '#64748b',
        };
        return {
          name: config.label,
          value: count,
          color: config.color,
          code: statusCode,
        };
      })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [metricsData]);

  // Daily Trend Data for First Day Dispatch Performance & Client Counts
  const dispatchDailyTrendData = useMemo(() => {
    const dateColumns = dispatchColumns.filter((c) => c !== 'slno' && c !== 'client_name');
    return dateColumns.map((dateStr) => {
      let sumRate = 0;
      let validCount = 0;
      let perfectCount = 0;
      let partialCount = 0;

      dispatchRows.forEach((row) => {
        const val = row[dateStr];
        if (val !== null && val !== undefined && !isNaN(Number(val))) {
          const rate = Number(val);
          sumRate += rate;
          validCount += 1;
          if (rate >= 100) {
            perfectCount += 1;
          } else {
            partialCount += 1;
          }
        }
      });

      const avgRate = validCount > 0 ? Number((sumRate / validCount).toFixed(1)) : 0;

      return {
        date: dateStr,
        displayDate: formatDateLabel(dateStr),
        avgDispatchRate: avgRate,
        activeClients: validCount,
        perfectClients: perfectCount,
        partialClients: partialCount,
      };
    });
  }, [dispatchRows, dispatchColumns]);

  // Stagnation Aging Distribution Data (Products vs Quantity)
  const stagnantAgingChartData = useMemo(() => {
    const buckets = [
      { name: '0-15 Days', min: 0, max: 15, count: 0, qty: 0 },
      { name: '16-30 Days', min: 16, max: 30, count: 0, qty: 0 },
      { name: '31-60 Days', min: 31, max: 60, count: 0, qty: 0 },
      { name: '61-90 Days', min: 61, max: 90, count: 0, qty: 0 },
      { name: '90+ Days', min: 91, max: Infinity, count: 0, qty: 0 },
    ];

    stagnantItems.forEach((item) => {
      const days = Number(item.stagnant_days) || 0;
      const qty = Number(item.available_qty) || 0;
      const b = buckets.find((bucket) => days >= bucket.min && days <= bucket.max);
      if (b) {
        b.count += 1;
        b.qty += qty;
      }
    });

    return buckets.map((b) => ({
      name: b.name,
      Products: b.count,
      Quantity: b.qty,
    }));
  }, [stagnantItems]);

  // Top 10 Most Stagnant Products by Inventory Units
  const top10StagnantByQty = useMemo(() => {
    return [...stagnantItems]
      .sort((a, b) => (Number(b.available_qty) || 0) - (Number(a.available_qty) || 0))
      .slice(0, 10)
      .map((item) => {
        const fullSku = item.product_code || `ID:${item.product_id}`;
        const shortSku = fullSku.length > 14 ? `${fullSku.substring(0, 14)}...` : fullSku;
        return {
          sku: fullSku,
          shortSku,
          name: item.product_name || item.product_code || 'Product',
          quantity: Number(item.available_qty) || 0,
          days: Number(item.stagnant_days) || 0,
        };
      });
  }, [stagnantItems]);

  // Slow Moving Inventory: 1. Sales Velocity Distribution Data
  const slowMovingVelocityData = useMemo(() => {
    const buckets = [
      { name: '0% (No Sales)', min: 0, max: 0, count: 0, stock: 0, orders: 0, color: '#ef4444' },
      { name: '0.1% - 10%', min: 0.001, max: 10, count: 0, stock: 0, orders: 0, color: '#f97316' },
      { name: '10.1% - 25%', min: 10.001, max: 25, count: 0, stock: 0, orders: 0, color: '#f59e0b' },
      { name: '25.1% - 40%', min: 25.001, max: 40, count: 0, stock: 0, orders: 0, color: '#3b82f6' },
      { name: `40.1% - ${slowMovingThreshold}%`, min: 40.001, max: slowMovingThreshold, count: 0, stock: 0, orders: 0, color: '#10b981' },
    ];

    slowMovingItems.forEach((item) => {
      const rate = Number(item.sales_percentage) || 0;
      const stock = Number(item.total_stock) || 0;
      const orders = Number(item.orders_qty) || 0;

      if (rate === 0) {
        buckets[0].count += 1;
        buckets[0].stock += stock;
        buckets[0].orders += orders;
      } else {
        const b = buckets.slice(1).find((bucket) => rate > bucket.min && rate <= bucket.max);
        if (b) {
          b.count += 1;
          b.stock += stock;
          b.orders += orders;
        }
      }
    });

    return buckets.map((b) => ({
      name: b.name,
      Products: b.count,
      TotalStock: b.stock,
      OrdersSold: b.orders,
      color: b.color,
    }));
  }, [slowMovingItems, slowMovingThreshold]);

  // Slow Moving Inventory: 2. Turnover Velocity Ratio (Donut Chart)
  const slowMovingPieData = useMemo(() => {
    return slowMovingVelocityData
      .filter((b) => b.Products > 0)
      .map((b) => ({
        name: b.name,
        value: b.Products,
        stock: b.TotalStock,
        color: b.color,
      }));
  }, [slowMovingVelocityData]);

  // Slow Moving Inventory: 3. Top 10 Slow Moving Products by Total Stock Volume
  const top10SlowMovingByStock = useMemo(() => {
    return [...slowMovingItems]
      .sort((a, b) => (Number(b.total_stock) || 0) - (Number(a.total_stock) || 0))
      .slice(0, 10)
      .map((item) => {
        const fullSku = item.product_code || `ID:${item.product_id}`;
        const shortSku = fullSku.length > 12 ? `${fullSku.substring(0, 12)}...` : fullSku;
        return {
          sku: fullSku,
          shortSku,
          name: item.product_name || item.product_code || 'Product',
          totalStock: Number(item.total_stock) || 0,
          orders: Number(item.orders_qty) || 0,
          salesPct: Number(item.sales_percentage) || 0,
        };
      });
  }, [slowMovingItems]);

  const DateFilterControl = (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 rounded-xl px-2.5 py-1 text-xs shadow-2xs">
        <Calendar size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hidden lg:inline shrink-0">Metrics Date:</span>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
        />
      </div>
      {selectedDate !== '2026-08-27' && (
        <button
          type="button"
          onClick={() => setSelectedDate('2026-08-27')}
          className="px-2.5 py-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800 rounded-xl transition-all cursor-pointer"
          title="Reset to 2026-08-27 (All 21 Clients Live Dataset)"
        >
          All Clients (Aug 27)
        </button>
      )}
    </div>
  );

  return (
    <AdminLayout
      pageTitle="Operations Dashboard"
      pageSubtitle={`Track orders, stock, and fulfillment performance · Date: ${selectedDate}`}
      pageIcon={<Activity className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
      headerAction={DateFilterControl}
    >
      <div className="space-y-6">
        {metricsError && !metricsData && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Order Service currently not available:</strong> {metricsError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMetricsRetryKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/50 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200 shrink-0 cursor-pointer"
            >
              <RefreshCw size={12} />
              Retry
            </button>
          </div>
        )}

        {/* KPI Cards - Temporarily commented out
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {kpiCards.map((kpi, i) => {
            const c = colorMap[kpi.color];
            return (
              <motion.div
                key={kpi.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.35 }}
                className={`${c.bg} rounded-2xl p-4 border border-white/60 dark:border-white/5 shadow-sm hover:shadow-md transition-shadow`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${c.icon}`}>
                  <kpi.icon size={16} />
                </div>
                <p className="text-2xl font-700 text-slate-800 dark:text-white tabular-nums">{kpi.value}</p>
                <p className="text-[11px] font-600 text-slate-500 dark:text-slate-400 mt-1 leading-tight">{kpi.label}</p>
              </motion.div>
            );
          })}
        </div>
        */}

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Orders Overview: Dynamic Client Orders Chart & Live Client Breakdown */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-2">
                  <span>Orders Overview by Client</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                    {clientOrderChartData.length} Clients
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {totalClientOrders.toLocaleString()} Orders
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Live Client Breakdown for <span className="font-semibold text-blue-600 dark:text-blue-400">{selectedDate}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                {loadingMetrics && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 animate-pulse font-medium">
                    <RefreshCw size={12} className="animate-spin" /> Fetching...
                  </span>
                )}
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setClientViewMode('chart')}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      clientViewMode === 'chart'
                        ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientViewMode('grid')}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      clientViewMode === 'grid'
                        ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Live Breakdown ({clientOrderChartData.length})
                  </button>
                </div>
              </div>
            </div>

            {clientOrderChartData.length > 0 ? (
              clientViewMode === 'chart' ? (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={clientOrderChartData} barSize={12} margin={{ top: 10, right: 10, left: -15, bottom: 25 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 10, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      angle={-30}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(value: any) => [`${Number(value).toLocaleString()} Orders`, 'Client Orders']}
                      labelFormatter={(label, payload) => {
                        if (payload && payload.length > 0) {
                          return payload[0].payload.client;
                        }
                        return label;
                      }}
                      contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 24px rgba(0,0,0,0.08)', fontSize: 12 }}
                    />
                    <Bar dataKey="orders" name="Client Orders" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                /* Live Client Breakdown Grid (matching preview_sse_dashboard.html) */
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[280px] overflow-y-auto pr-1">
                  {clientOrderChartData.map((item) => (
                    <div
                      key={item.client}
                      className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between hover:border-blue-500/40 transition-all"
                    >
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate mr-2" title={item.client}>
                        {item.client}
                      </span>
                      <span className="text-sm font-extrabold text-blue-600 dark:text-sky-400 font-mono shrink-0">
                        {item.orders.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
                <Package size={28} className="opacity-40 mb-2" />
                <span className="text-xs">No client orders recorded for {selectedDate}</span>
              </div>
            )}
          </div>

        {/* Order Status Pie & Breakdown */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-700 text-slate-800 dark:text-white">Order Status</h3>
              <span className="text-[10px] font-bold text-slate-400">
                Total: {orderStatusChartData.reduce((acc, curr) => acc + curr.value, 0).toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-3">Live status counts from API</p>

            {orderStatusChartData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={170}>
                  <PieChart>
                    <Pie data={orderStatusChartData} cx="50%" cy="50%" innerRadius={48} outerRadius={75} paddingAngle={2} dataKey="value">
                      {orderStatusChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => [val.toLocaleString(), 'Orders']}
                      contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                <div className="space-y-1.5 mt-2 max-h-44 overflow-y-auto scrollbar-thin pr-1">
                  {orderStatusChartData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs py-0.5 border-b border-slate-50 dark:border-slate-800/40 last:border-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="text-slate-600 dark:text-slate-400 truncate">{item.name}</span>
                      </div>
                      <span className="font-600 text-slate-800 dark:text-slate-200 tabular-nums ml-2">{item.value.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-xs text-slate-400">
                No status metrics available
              </div>
            )}
          </div>
        </div>
      </div>

      {/* First Day Dispatch Analytics: Single Row (2 Columns: Performance Trend & Client Count) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Daily Same-Day Dispatch Performance Trend */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <TrendingUp size={16} className="text-emerald-500" />
                Daily Same-Day Dispatch Performance Trend
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Average same-day dispatch percentage across all active clients ({dispatchPeriod} Days)
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              {loadingDispatch && (
                <RefreshCw size={12} className="animate-spin text-emerald-600 dark:text-emerald-400" />
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setDispatchPeriod(7)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    dispatchPeriod === 7
                      ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  7D
                </button>
                <button
                  type="button"
                  onClick={() => setDispatchPeriod(30)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    dispatchPeriod === 30
                      ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  30D
                </button>
              </div>
            </div>
          </div>

          {dispatchDailyTrendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={dispatchDailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="opsDispatchRateGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  formatter={(val: any) => [`${val}%`, 'Avg Dispatch Rate']}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <Area
                  type="monotone"
                  dataKey="avgDispatchRate"
                  name="Same-Day Dispatch %"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#opsDispatchRateGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : dispatchError ? (
            <ReportServiceFallback
              message={dispatchError}
              onRetry={() => setDispatchRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <TrendingUp size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No dispatch data recorded for this period</span>
            </div>
          )}
        </div>

        {/* Chart 2: Daily Client Count: 100% Same-Day vs Incomplete Dispatches */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <Building2 size={16} className="text-indigo-500" />
                Daily Client Count: 100% Same-Day vs Incomplete Dispatches
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Clients achieving 100% same-day order dispatch vs partial dispatches
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              {loadingDispatch && (
                <RefreshCw size={12} className="animate-spin text-indigo-600 dark:text-indigo-400" />
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setDispatchPeriod(7)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    dispatchPeriod === 7
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  7D
                </button>
                <button
                  type="button"
                  onClick={() => setDispatchPeriod(30)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    dispatchPeriod === 30
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  30D
                </button>
              </div>
            </div>
          </div>

          {dispatchDailyTrendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={dispatchDailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: any, name: any) => [`${val} Clients`, name]}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <Bar dataKey="perfectClients" fill="#10b981" radius={[4, 4, 0, 0]} name="100% Same Day" stackId="a" />
                <Bar dataKey="partialClients" fill="#f59e0b" radius={[4, 4, 0, 0]} name="< 100% Incomplete" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          ) : dispatchError ? (
            <ReportServiceFallback
              message={dispatchError}
              onRetry={() => setDispatchRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <Building2 size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No client dispatch activity for this period</span>
            </div>
          )}
        </div>
      </div>

      {/* Stagnant Inventory Analytics: Single Row (2 Columns: Aging Distribution & Top 10 Stagnant Products) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Stagnation Aging Distribution (Products vs Quantity) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <Layers size={16} className="text-blue-500" />
                Stagnation Aging Distribution (Products vs Quantity)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Distribution of dormant stock grouped by aging duration ({stagnantDaysWindow} Days Window)
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              {loadingStagnant && (
                <RefreshCw size={12} className="animate-spin text-blue-600 dark:text-blue-400" />
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setStagnantDaysWindow(30)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    stagnantDaysWindow === 30
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  30D
                </button>
                <button
                  type="button"
                  onClick={() => setStagnantDaysWindow(60)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    stagnantDaysWindow === 60
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  60D
                </button>
                <button
                  type="button"
                  onClick={() => setStagnantDaysWindow(90)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    stagnantDaysWindow === 90
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  90D
                </button>
              </div>
            </div>
          </div>

          {stagnantItems.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={stagnantAgingChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: any, name: any) => [`${val.toLocaleString()} ${name === 'Products' ? 'SKUs' : 'Units'}`, name]}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <Bar dataKey="Products" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Products" />
                <Bar dataKey="Quantity" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Quantity" />
              </BarChart>
            </ResponsiveContainer>
          ) : stagnantError ? (
            <ReportServiceFallback
              message={stagnantError}
              onRetry={() => setStagnantRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <Layers size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No stagnant inventory recorded for this window</span>
            </div>
          )}
        </div>

        {/* Chart 2: Top 10 Most Stagnant Products by Inventory Units */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <AlertTriangle size={16} className="text-amber-500" />
                Top 10 Most Stagnant Products by Inventory Units
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Highest dormant inventory volume tying up warehouse capacity
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              {loadingStagnant && (
                <RefreshCw size={12} className="animate-spin text-amber-600 dark:text-amber-400" />
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setStagnantDaysWindow(30)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    stagnantDaysWindow === 30
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  30D
                </button>
                <button
                  type="button"
                  onClick={() => setStagnantDaysWindow(60)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    stagnantDaysWindow === 60
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  60D
                </button>
                <button
                  type="button"
                  onClick={() => setStagnantDaysWindow(90)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    stagnantDaysWindow === 90
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  90D
                </button>
              </div>
            </div>
          </div>

          {top10StagnantByQty.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                layout="vertical"
                data={top10StagnantByQty}
                margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                barSize={12}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis
                  dataKey="shortSku"
                  type="category"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={95}
                />
                <Tooltip
                  formatter={(val: any, name: any, item: any) => [
                    `${val.toLocaleString()} Units (${item.payload.days} days stagnant)`,
                    item.payload.name,
                  ]}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <Bar dataKey="quantity" fill="#f59e0b" radius={[0, 4, 4, 0]} name="Inventory Units" />
              </BarChart>
            </ResponsiveContainer>
          ) : stagnantError ? (
            <ReportServiceFallback
              message={stagnantError}
              onRetry={() => setStagnantRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <AlertTriangle size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No dormant inventory units for this window</span>
            </div>
          )}
        </div>
      </div>

      {/* Slow Moving Inventory Analytics: Single Line / Row (3 Columns: Sales Velocity, Turnover Ratio, Top 10 Slow Moving) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Chart 1: Sales Velocity Distribution (Products vs Stock Units) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <Layers size={16} className="text-amber-500" />
                Sales Velocity Distribution
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Products vs Stock Units (&le; {slowMovingThreshold}% sales)
              </p>
            </div>
            <div className="flex items-center gap-1 self-start sm:self-auto">
              {loadingSlowMoving && (
                <RefreshCw size={12} className="animate-spin text-amber-600 dark:text-amber-400 mr-1" />
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setSlowMovingDaysWindow(30)}
                  className={`px-2 py-0.5 rounded-lg transition-all ${
                    slowMovingDaysWindow === 30
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  30D
                </button>
                <button
                  type="button"
                  onClick={() => setSlowMovingDaysWindow(60)}
                  className={`px-2 py-0.5 rounded-lg transition-all ${
                    slowMovingDaysWindow === 60
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  60D
                </button>
                <button
                  type="button"
                  onClick={() => setSlowMovingDaysWindow(90)}
                  className={`px-2 py-0.5 rounded-lg transition-all ${
                    slowMovingDaysWindow === 90
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  90D
                </button>
              </div>
            </div>
          </div>

          {slowMovingItems.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={slowMovingVelocityData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#94a3b8' }} interval={0} angle={-25} textAnchor="end" height={45} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: any, name: any) => [Number(val).toLocaleString(), name === 'Products' ? 'SKUs' : 'Stock Units']}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
                <Bar dataKey="Products" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Products" />
                <Bar dataKey="TotalStock" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Stock Units" />
              </BarChart>
            </ResponsiveContainer>
          ) : slowMovingError ? (
            <ReportServiceFallback
              message={slowMovingError}
              onRetry={() => setSlowMovingRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <Layers size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No slow moving items found</span>
            </div>
          )}
        </div>

        {/* Chart 2: Turnover Velocity Ratio (Donut Chart) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <TrendingDown size={16} className="text-rose-500" />
                Turnover Velocity Ratio
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Share of slow catalog by conversion tier
              </p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {slowMovingItems.length.toLocaleString()} SKUs
            </span>
          </div>

          {slowMovingPieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={slowMovingPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {slowMovingPieData.map((entry, index) => (
                      <Cell key={`cell-sm-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any, name: any, item: any) => [
                      `${Number(val).toLocaleString()} SKUs (${item.payload.stock?.toLocaleString()} units)`,
                      name,
                    ]}
                    contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="space-y-1 mt-1 max-h-24 overflow-y-auto scrollbar-thin pr-1 text-[11px]">
                {slowMovingPieData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between py-0.5 border-b border-slate-50 dark:border-slate-800/40 last:border-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-slate-600 dark:text-slate-400 truncate">{item.name}</span>
                    </div>
                    <span className="font-600 text-slate-800 dark:text-slate-200 tabular-nums ml-2">
                      {item.value.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : slowMovingError ? (
            <ReportServiceFallback
              message={slowMovingError}
              onRetry={() => setSlowMovingRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <TrendingDown size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No turnover ratio data</span>
            </div>
          )}
        </div>

        {/* Chart 3: Top 10 Slow Moving Products by Total Stock Volume */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex items-center gap-1.5">
                <AlertCircle size={16} className="text-blue-500" />
                Top 10 Slow Moving Products
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                By total stock volume (unsold capital)
              </p>
            </div>
          </div>

          {top10SlowMovingByStock.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                layout="vertical"
                data={top10SlowMovingByStock}
                margin={{ top: 5, right: 15, left: 0, bottom: 5 }}
                barSize={10}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis
                  dataKey="shortSku"
                  type="category"
                  tick={{ fontSize: 9, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={85}
                />
                <Tooltip
                  formatter={(val: any, name: any, item: any) => [
                    `${Number(val).toLocaleString()} Units (${item.payload.orders} sold • ${item.payload.salesPct}%)`,
                    item.payload.name,
                  ]}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
                <Bar dataKey="totalStock" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Total Stock" />
                <Bar dataKey="orders" fill="#10b981" radius={[0, 4, 4, 0]} name="Orders Sold" />
              </BarChart>
            </ResponsiveContainer>
          ) : slowMovingError ? (
            <ReportServiceFallback
              message={slowMovingError}
              onRetry={() => setSlowMovingRetryKey((k) => k + 1)}
            />
          ) : (
            <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <AlertCircle size={28} className="opacity-40 mb-2" />
              <span className="text-xs">No slow moving products found</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row - Commented out: Top Clients by Orders, Stock Alerts, Recent Orders */}
      {/*
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm">
          <h3 className="text-sm font-700 text-slate-800 dark:text-white mb-1">Top Clients by Orders</h3>
          <p className="text-xs text-slate-400 mb-4">This month</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={topClientsData} layout="vertical" barSize={10}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="client" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={60} />
              <Tooltip contentStyle={{ borderRadius: 12, border: 'none', fontSize: 12 }} />
              <Bar dataKey="orders" name="Orders" fill="#3b82f6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm">
          <h3 className="text-sm font-700 text-slate-800 dark:text-white mb-1">Stock Alerts</h3>
          <p className="text-xs text-slate-400 mb-4">Low & damaged stock by warehouse</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-700">
                  <th className="text-left py-2 text-slate-400 font-600">SKU</th>
                  <th className="text-left py-2 text-slate-400 font-600">Warehouse</th>
                  <th className="text-right py-2 text-slate-400 font-600">Stock</th>
                  <th className="text-right py-2 text-slate-400 font-600">Damaged</th>
                </tr>
              </thead>
              <tbody>
                {stockAlerts.map((row) => (
                  <tr key={row.sku} className="border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-2.5 font-600 text-slate-700 dark:text-slate-300">{row.sku}</td>
                    <td className="py-2.5 text-slate-500 dark:text-slate-400">{row.warehouse}</td>
                    <td className="py-2.5 text-right">
                      <span className={`font-700 ${row.status === 'critical' ? 'text-red-600' : row.status === 'warning' ? 'text-amber-600' : 'text-emerald-600'}`}>{row.stock}</span>
                    </td>
                    <td className="py-2.5 text-right font-600 text-slate-500 dark:text-slate-400">{row.damaged}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 shadow-sm">
        <h3 className="text-sm font-700 text-slate-800 dark:text-white mb-1">Recent Orders</h3>
        <p className="text-xs text-slate-400 mb-4">Latest order activity</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-700">
                <th className="text-left py-2 text-slate-400 font-600">Order ID</th>
                <th className="text-left py-2 text-slate-400 font-600">Client</th>
                <th className="text-left py-2 text-slate-400 font-600">Status</th>
                <th className="text-left py-2 text-slate-400 font-600">Courier</th>
                <th className="text-right py-2 text-slate-400 font-600">Date</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map((order) => (
                <tr key={order.id} className="border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="py-2.5 font-600 text-blue-600 dark:text-blue-400">{order.id}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300">{order.client}</td>
                  <td className="py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-600 ${orderStatusConfig?.[order.status] || 'bg-slate-100 text-slate-600'}`}>{order.status}</span>
                  </td>
                  <td className="py-2.5 text-slate-500 dark:text-slate-400">{order.courier}</td>
                  <td className="py-2.5 text-right text-slate-400">{order.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      */}
    </div>
  </AdminLayout>
  );
}
