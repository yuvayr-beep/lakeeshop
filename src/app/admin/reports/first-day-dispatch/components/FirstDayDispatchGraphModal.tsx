'use client';

import React from 'react';
import {
  X,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Calendar
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';

export interface FirstDayDispatchRow {
  slno: number;
  client_name: string;
  [dateKey: string]: any;
}

export interface FirstDayDispatchFilters {
  period_days?: number;
  dispatch_day_limit?: number;
  start_date?: string;
  end_date?: string;
}

interface FirstDayDispatchGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: FirstDayDispatchRow[];
  columns: string[];
  filters?: FirstDayDispatchFilters;
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#94a3b8'];

// Helper to format date header for graphs (e.g., "2026-11-05" -> "05 Nov")
const formatDateLabel = (dStr: string) => {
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
};

export default function FirstDayDispatchGraphModal({
  isOpen,
  onClose,
  data,
  columns,
  filters,
}: FirstDayDispatchGraphModalProps) {
  if (!isOpen) return null;

  // Extract pure date columns
  const dateColumns = columns.filter((c) => c !== 'slno' && c !== 'client_name');

  // 1. Calculate Daily Aggregates for Trend Chart
  const dailyTrendData = dateColumns.map((dateStr) => {
    let sumRate = 0;
    let validCount = 0;
    let perfectCount = 0;
    let partialCount = 0;

    data.forEach((row) => {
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

  // 2. Client Performance Aggregates
  const clientPerformance = data.map((row) => {
    let totalRate = 0;
    let activeDays = 0;
    let perfectDays = 0;

    dateColumns.forEach((col) => {
      const val = row[col];
      if (val !== null && val !== undefined && !isNaN(Number(val))) {
        const rate = Number(val);
        totalRate += rate;
        activeDays += 1;
        if (rate >= 100) perfectDays += 1;
      }
    });

    const avgRate = activeDays > 0 ? Number((totalRate / activeDays).toFixed(1)) : 0;

    return {
      client: row.client_name,
      avgRate,
      activeDays,
      perfectDays,
      hasActivity: activeDays > 0,
    };
  });

  // Top active clients by average dispatch rate
  const activeClientsOnly = clientPerformance.filter((c) => c.hasActivity);
  const top10Clients = [...activeClientsOnly]
    .sort((a, b) => b.avgRate - a.avgRate || b.activeDays - a.activeDays)
    .slice(0, 10);

  // Clients with < 100% dispatch (needing attention)
  const subParClients = [...activeClientsOnly]
    .filter((c) => c.avgRate < 100)
    .sort((a, b) => a.avgRate - b.avgRate)
    .slice(0, 10);

  // 3. Distribution Pie Chart (Overall recorded client-days)
  let totalClientDays = 0;
  let perfectClientDays = 0;
  let partialClientDays = 0;
  let idleClientDays = 0;

  dateColumns.forEach((col) => {
    data.forEach((row) => {
      totalClientDays += 1;
      const val = row[col];
      if (val === null || val === undefined) {
        idleClientDays += 1;
      } else {
        const rate = Number(val);
        if (rate >= 100) {
          perfectClientDays += 1;
        } else {
          partialClientDays += 1;
        }
      }
    });
  });

  const pieData = [
    { name: '100% Same-Day Dispatch', value: perfectClientDays, color: '#10b981' },
    { name: '< 100% Dispatch (Partial)', value: partialClientDays, color: '#f59e0b' },
    { name: 'No Orders / Dispatches', value: idleClientDays, color: '#94a3b8' },
  ].filter((item) => item.value > 0);

  // Overarching period average
  const totalRecordedActiveDays = perfectClientDays + partialClientDays;
  const overallAvgDispatch =
    totalRecordedActiveDays > 0
      ? (
          (dailyTrendData.reduce((acc, curr) => acc + curr.avgDispatchRate * curr.activeClients, 0) /
            Math.max(1, totalRecordedActiveDays))
        ).toFixed(1)
      : '0.0';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
              <TrendingUp size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                First Day Dispatch Analytics
                <span className="text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 rounded-full">
                  {filters?.period_days ?? dateColumns.length} Days Window
                </span>
                <span className="text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full">
                  {filters?.start_date || dateColumns[0]} to {filters?.end_date || dateColumns[dateColumns.length - 1]}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualizing same-day dispatch consistency, client compliance rates, and daily order fulfillment velocity.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                Mean Dispatch Rate
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {overallAvgDispatch}%
              </span>
              <span className="text-[10px] text-emerald-600 font-medium">Same-day turnaround</span>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                Monitored Clients
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {data.length.toLocaleString()}
              </span>
              <span className="text-[10px] text-blue-600 font-medium">
                {activeClientsOnly.length} active with dispatches
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-800/40">
              <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-wider block">
                100% Perfect Days
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {perfectClientDays.toLocaleString()}
              </span>
              <span className="text-[10px] text-teal-600 font-medium">
                {totalRecordedActiveDays > 0
                  ? ((perfectClientDays / totalRecordedActiveDays) * 100).toFixed(1)
                  : 0}
                % of all active client-days
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                Partial / Delayed Days
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {partialClientDays.toLocaleString()}
              </span>
              <span className="text-[10px] text-amber-600 font-medium">Dispatches &lt; 100%</span>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: Daily Average Dispatch Rate Trend (Area Chart - 7 Cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-emerald-600" />
                Daily Dispatch Performance Trend (% Same-Day Dispatch)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Average dispatch percentage across all active clients for each day.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dispatchRateGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any) => [`${val}%`, 'Avg Dispatch Rate']}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                    <Area
                      type="monotone"
                      dataKey="avgDispatchRate"
                      name="Dispatch %"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#dispatchRateGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Client Activity Distribution Donut (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <PieChartIcon size={14} className="text-blue-600" />
                Dispatch Ratio Breakdown
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Share of recorded client-days across dispatch achievement tiers.
              </p>
              <div className="h-64 w-full flex items-center justify-center">
                {pieData.length === 0 ? (
                  <span className="text-xs text-slate-400">No data available</span>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={4}
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color || COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          `${val.toLocaleString()} client-days (${(
                            (val / Math.max(1, totalClientDays)) *
                            100
                          ).toFixed(1)}%)`,
                          name,
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Chart 3: Active Client Counts by Fulfillment Speed (12 Cols) */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <Building2 size={14} className="text-indigo-600" />
                Daily Active Clients: Perfect Dispatches vs Partial Dispatches
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Count of enterprise clients achieving 100% same-day order dispatch on each date.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                    <Bar dataKey="perfectClients" fill="#10b981" radius={[4, 4, 0, 0]} name="100% Same Day" stackId="a" />
                    <Bar dataKey="partialClients" fill="#f59e0b" radius={[4, 4, 0, 0]} name="< 100% Partial" stackId="a" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold transition-all shadow-xs"
          >
            Close Analytics
          </button>
        </div>
      </div>
    </div>
  );
}
