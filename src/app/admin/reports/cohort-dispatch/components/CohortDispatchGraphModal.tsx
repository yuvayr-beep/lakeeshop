'use client';

import React from 'react';
import {
  X,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Layers,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Package,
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

export interface CohortDispatchRow {
  slno: number;
  client_name: string;
  total_orders: number;
  day1_count: number;
  day1_percentage: number;
  day2_count: number;
  day2_percentage: number;
  day3_count: number;
  day3_percentage: number;
  day4_count: number;
  day4_percentage: number;
  day5_count: number;
  day5_percentage: number;
  day6_count: number;
  day6_percentage: number;
  day7_count: number;
  day7_percentage: number;
  [key: string]: any;
}

interface CohortDispatchGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: CohortDispatchRow[];
  orderDate: string;
}

const COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444'];

export default function CohortDispatchGraphModal({
  isOpen,
  onClose,
  data,
  orderDate,
}: CohortDispatchGraphModalProps) {
  if (!isOpen) return null;

  const totalCohortOrders = data.reduce((s, r) => s + (Number(r.total_orders) || 0), 0);

  // 1. Daily Cumulative & Incremental Progression (Day 1 to 7)
  let prevCount = 0;
  const progressionData = [1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
    const cumCount = data.reduce((s, r) => s + (Number(r[`day${dayNum}_count`]) || 0), 0);
    const cumPct = totalCohortOrders > 0 ? Number(((cumCount / totalCohortOrders) * 100).toFixed(1)) : 0;
    const incCount = dayNum === 1 ? cumCount : Math.max(0, cumCount - prevCount);
    prevCount = cumCount;

    return {
      day: `Day ${dayNum}`,
      cumulativeCount: cumCount,
      cumulativeRate: cumPct,
      incrementalCount: incCount,
    };
  });

  // 2. Velocity Stages Donut
  const day1Dispatched = data.reduce((s, r) => s + (Number(r.day1_count) || 0), 0);
  const day2to3Dispatched = Math.max(
    0,
    data.reduce((s, r) => s + (Number(r.day3_count) || 0), 0) - day1Dispatched
  );
  const day4to7Dispatched = Math.max(
    0,
    data.reduce((s, r) => s + (Number(r.day7_count) || 0), 0) -
      data.reduce((s, r) => s + (Number(r.day3_count) || 0), 0)
  );
  const undispatchedAfterDay7 = Math.max(
    0,
    totalCohortOrders - data.reduce((s, r) => s + (Number(r.day7_count) || 0), 0)
  );

  const pieData = [
    { name: 'Day 1 (Same Day)', value: day1Dispatched, color: '#10b981' },
    { name: 'Day 2 - 3 (Prompt)', value: day2to3Dispatched, color: '#3b82f6' },
    { name: 'Day 4 - 7 (Extended)', value: day4to7Dispatched, color: '#f59e0b' },
    { name: 'Unfulfilled (> Day 7)', value: undispatchedAfterDay7, color: '#ef4444' },
  ].filter((p) => p.value > 0);

  // 3. Top 10 Clients by Order Volume
  const top10Clients = [...data]
    .sort((a, b) => (Number(b.total_orders) || 0) - (Number(a.total_orders) || 0))
    .slice(0, 10)
    .map((r) => ({
      client: r.client_name,
      totalOrders: Number(r.total_orders) || 0,
      day1Dispatched: Number(r.day1_count) || 0,
      day7Dispatched: Number(r.day7_count) || 0,
      clearanceRate: Number(r.day7_percentage) || 0,
    }));

  const day1Rate = totalCohortOrders > 0 ? ((day1Dispatched / totalCohortOrders) * 100).toFixed(1) : '0';
  const day7Rate =
    totalCohortOrders > 0
      ? ((data.reduce((s, r) => s + (Number(r.day7_count) || 0), 0) / totalCohortOrders) * 100).toFixed(1)
      : '0';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs">
              <Zap size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Cohort Dispatch Speed Analytics
                <span className="text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full">
                  Placed on {orderDate}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualizing cumulative dispatch progression, turnaround velocity, and day 1 to 7 fulfillment curves.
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
            <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-800/40">
              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block">
                Total Cohort Orders
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {totalCohortOrders.toLocaleString()}
              </span>
              <span className="text-[10px] text-indigo-600 font-medium">{data.length} ordering clients</span>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                Day 1 Dispatch Rate
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {day1Rate}%
              </span>
              <span className="text-[10px] text-emerald-600 font-medium">
                {day1Dispatched.toLocaleString()} orders cleared same day
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                Day 7 Clearance Rate
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {day7Rate}%
              </span>
              <span className="text-[10px] text-blue-600 font-medium">Fulfilled within one week</span>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                Unfulfilled (&gt; Day 7)
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {undispatchedAfterDay7.toLocaleString()}
              </span>
              <span className="text-[10px] text-amber-600 font-medium">Pending or backordered</span>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: Cumulative Clearance Progression Curve (Area Chart - 7 Cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-indigo-600" />
                Cumulative Fulfillment Curve (Day 1 to Day 7)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Cumulative percentage and volume of child orders dispatched day-by-day.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cohortCurveGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${val}% (${item.payload.cumulativeCount.toLocaleString()} orders)`,
                        'Cumulative Dispatched',
                      ]}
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
                      dataKey="cumulativeRate"
                      name="Cumulative Dispatched %"
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#cohortCurveGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Fulfillment Speed Distribution Donut (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <PieChartIcon size={14} className="text-emerald-600" />
                Dispatch Turnaround Tiers
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Order share dispatched by turnaround velocity bucket.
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
                          `${val.toLocaleString()} orders (${(
                            (val / Math.max(1, totalCohortOrders)) *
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

            {/* Chart 3: Incremental Daily Order Clearance (12 Cols) */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <BarChart3 size={14} className="text-blue-600" />
                Incremental Orders Dispatched per Day
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Specific volume of orders cleared out on Day 1, Day 2, Day 3, through Day 7.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any) => [`${val.toLocaleString()} orders`, 'Dispatched on Day']}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                    <Bar dataKey="incrementalCount" fill="#6366f1" radius={[4, 4, 0, 0]} name="Orders Dispatched" />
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
