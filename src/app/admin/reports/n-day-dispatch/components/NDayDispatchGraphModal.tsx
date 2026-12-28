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
  Calendar,
  Zap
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

export interface NDayDispatchRow {
  slno: number;
  client_name: string;
  [dateKey: string]: any;
}

export interface NDayDispatchFilters {
  period_days?: number;
  dispatch_day_limit?: number;
  start_date?: string;
  end_date?: string;
}

interface NDayDispatchGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: NDayDispatchRow[];
  columns: string[];
  filters?: NDayDispatchFilters;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#94a3b8'];

// Helper to format date header (e.g. "2026-11-05" -> "05 Nov")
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

export default function NDayDispatchGraphModal({
  isOpen,
  onClose,
  data,
  columns,
  filters,
}: NDayDispatchGraphModalProps) {
  if (!isOpen) return null;

  const dateColumns = columns.filter((c) => c !== 'slno' && c !== 'client_name');
  const dispatchLimit = filters?.dispatch_day_limit ?? 1;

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

  // 2. Distribution Pie Chart (Overall recorded client-days)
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
    { name: `100% Dispatched (≤ ${dispatchLimit}D)`, value: perfectClientDays, color: '#3b82f6' },
    { name: `< 100% Dispatched (Delayed)`, value: partialClientDays, color: '#f59e0b' },
    { name: 'No Orders / Dispatches', value: idleClientDays, color: '#94a3b8' },
  ].filter((item) => item.value > 0);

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
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
              <TrendingUp size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                N-Day Dispatch Analytics
                <span className="text-[11px] font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 rounded-full">
                  Threshold: &le; {dispatchLimit} {dispatchLimit === 1 ? 'Day' : 'Days'}
                </span>
                <span className="text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full">
                  {filters?.period_days ?? dateColumns.length} Days Window
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualizing multi-day order fulfillment performance and enterprise SLA compliance across {filters?.start_date || dateColumns[0]} to {filters?.end_date || dateColumns[dateColumns.length - 1]}.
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
            <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                Mean N-Day Dispatch Rate
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {overallAvgDispatch}%
              </span>
              <span className="text-[10px] text-blue-600 font-medium">Dispatched within {dispatchLimit} days</span>
            </div>

            <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-800/40">
              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block">
                Monitored Clients
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {data.length.toLocaleString()}
              </span>
              <span className="text-[10px] text-indigo-600 font-medium">Active tracking registry</span>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                100% SLA Days
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {perfectClientDays.toLocaleString()}
              </span>
              <span className="text-[10px] text-emerald-600 font-medium">
                {totalRecordedActiveDays > 0
                  ? ((perfectClientDays / totalRecordedActiveDays) * 100).toFixed(1)
                  : 0}
                % of all active client-days
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                Delayed / Partial Days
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
                <TrendingUp size={14} className="text-blue-600" />
                Daily Fulfillment Rate Trend (% Dispatched &le; {dispatchLimit} Days)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Average percentage of orders dispatched within the {dispatchLimit}-day window.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="nDayRateGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any) => [`${val}%`, 'Daily Dispatch Rate']}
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
                      name={`Fulfillment % (≤ ${dispatchLimit}D)`}
                      stroke="#3b82f6"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#nDayRateGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Client Activity Distribution Donut (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <BarChart3 size={14} className="text-indigo-600" />
                Dispatch Compliance Breakdown
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Share of recorded client-days across fulfillment tiers.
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
                          <Cell key={`pie-cell-${index}`} fill={entry.color || COLORS[index % COLORS.length]} />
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
                <Building2 size={14} className="text-blue-600" />
                Daily Client Count: Full Compliance vs Partial Dispatch
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Enterprise client distribution achieving 100% dispatch within the {dispatchLimit}-day limit.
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
                    <Bar dataKey="perfectClients" fill="#3b82f6" radius={[4, 4, 0, 0]} name={`100% (≤ ${dispatchLimit}D)`} stackId="a" />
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
