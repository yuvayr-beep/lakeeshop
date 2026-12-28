'use client';

import React from 'react';
import {
  X,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Truck,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Package,
  Layers,
  ArrowRight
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

export interface DeliverySpeedRow {
  slno: number;
  client_name?: string;
  courier_name?: string;
  total_orders: number;
  total_delivered: number;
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
  day8_count: number;
  day8_percentage: number;
  day9_count: number;
  day9_percentage: number;
  day10_count: number;
  day10_percentage: number;
  [key: string]: any;
}

interface DeliverySpeedGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: DeliverySpeedRow[];
  targetDate: string;
  dateType?: string;
  groupBy?: string;
}

const COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444'];

export default function DeliverySpeedGraphModal({
  isOpen,
  onClose,
  data,
  targetDate,
  dateType,
  groupBy,
}: DeliverySpeedGraphModalProps) {
  if (!isOpen) return null;

  const totalOrders = data.reduce((s, r) => s + (Number(r.total_orders) || 0), 0);
  const totalDelivered = data.reduce((s, r) => s + (Number(r.total_delivered) || 0), 0);
  const overallDeliveryRate = totalOrders > 0 ? ((totalDelivered / totalOrders) * 100).toFixed(1) : '0';

  // 1. Progression across Days 1 through 10
  let prevCount = 0;
  const progressionData = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((dayNum) => {
    const cumCount = data.reduce((s, r) => s + (Number(r[`day${dayNum}_count`]) || 0), 0);
    const cumPct = totalOrders > 0 ? Number(((cumCount / totalOrders) * 100).toFixed(1)) : 0;
    const incCount = dayNum === 1 ? cumCount : Math.max(0, cumCount - prevCount);
    prevCount = cumCount;

    return {
      day: `D${dayNum}`,
      cumulativeCount: cumCount,
      cumulativeRate: cumPct,
      incrementalCount: incCount,
    };
  });

  // 2. Delivery Turnaround Tiers
  const d2Delivered = data.reduce((s, r) => s + (Number(r.day2_count) || 0), 0);
  const d5Delivered = data.reduce((s, r) => s + (Number(r.day5_count) || 0), 0);
  const d10Delivered = data.reduce((s, r) => s + (Number(r.day10_count) || 0), 0);

  const expressD1D2 = d2Delivered;
  const standardD3D5 = Math.max(0, d5Delivered - d2Delivered);
  const extendedD6D10 = Math.max(0, d10Delivered - d5Delivered);
  const inTransitOrUndelivered = Math.max(0, totalOrders - totalDelivered);

  const pieData = [
    { name: 'Day 1 - 2 (Express)', value: expressD1D2, color: '#10b981' },
    { name: 'Day 3 - 5 (Standard)', value: standardD3D5, color: '#3b82f6' },
    { name: 'Day 6 - 10 (Extended)', value: extendedD6D10, color: '#f59e0b' },
    { name: 'In-Transit / Pending', value: inTransitOrUndelivered, color: '#ef4444' },
  ].filter((p) => p.value > 0);

  // 3. Top 10 Entities by Volume & Delivery Rate
  const top10Entities = [...data]
    .sort((a, b) => (Number(b.total_orders) || 0) - (Number(a.total_orders) || 0))
    .slice(0, 10)
    .map((r) => {
      const name = r.client_name || r.courier_name || `ID #${r.slno}`;
      const orders = Number(r.total_orders) || 0;
      const delivered = Number(r.total_delivered) || 0;
      const rate = orders > 0 ? Number(((delivered / orders) * 100).toFixed(1)) : 0;
      return {
        name,
        orders,
        delivered,
        rate,
      };
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
              <Truck size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Delivery Speed Performance Analytics
                <span className="text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 rounded-full">
                  Target: {targetDate}
                </span>
                {dateType && (
                  <span className="text-[11px] font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 rounded-full capitalize">
                    {dateType} Date
                  </span>
                )}
                {groupBy && (
                  <span className="text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full capitalize">
                    Grouped by {groupBy}
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualizing cumulative delivery velocity, in-transit clearance, and Day 1 through Day 10 delivery milestones.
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
                Total Targeted Orders
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {totalOrders.toLocaleString()}
              </span>
              <span className="text-[10px] text-indigo-600 font-medium">Orders matched for {targetDate}</span>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                Overall Delivered
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {overallDeliveryRate}%
              </span>
              <span className="text-[10px] text-emerald-600 font-medium">
                {totalDelivered.toLocaleString()} confirmed deliveries
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                Day 1 - 3 Deliveries
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(data.reduce((s, r) => s + (Number(r.day3_count) || 0), 0)).toLocaleString()}
              </span>
              <span className="text-[10px] text-blue-600 font-medium">Fast delivery turnaround</span>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/40">
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
                In-Transit / Undelivered
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {inTransitOrUndelivered.toLocaleString()}
              </span>
              <span className="text-[10px] text-rose-600 font-medium">Still in network pipeline</span>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: Cumulative Delivery Progression Curve (Area Chart - 7 Cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-emerald-600" />
                Cumulative Delivery Velocity (Day 1 to Day 10)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Cumulative percentage and parcel volume delivered day-by-day.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="deliveryCurveGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${val}% (${item.payload.cumulativeCount.toLocaleString()} delivered)`,
                        'Cumulative Delivered',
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
                      name="Cumulative Delivered %"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#deliveryCurveGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Delivery Speed Tiers Donut (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <PieChartIcon size={14} className="text-blue-600" />
                Delivery Turnaround Speed Buckets
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Order share delivered across operational timeframes.
              </p>
              <div className="h-64 w-full flex items-center justify-center">
                {pieData.length === 0 ? (
                  <span className="text-xs text-slate-400">No delivery data available</span>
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
                            (val / Math.max(1, totalOrders)) *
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

            {/* Chart 3: Incremental Daily Delivery Volume (12 Cols) */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <BarChart3 size={14} className="text-emerald-600" />
                Incremental Deliveries Completed per Day
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Volume of consignments delivered specifically on each elapsed day (Day 1 through Day 10).
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={progressionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any) => [`${val.toLocaleString()} deliveries`, 'Delivered on Day']}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                    <Bar dataKey="incrementalCount" fill="#10b981" radius={[4, 4, 0, 0]} name="Orders Delivered" />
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
