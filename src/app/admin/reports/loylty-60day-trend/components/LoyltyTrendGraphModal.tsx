'use client';

import React from 'react';
import {
  X,
  TrendingUp,
  BarChart3,
  PieChart as PieChartIcon,
  Building2,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  IndianRupee
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';

export interface BankTrendItem {
  bank: string;
  fn1: number;
  amt1: number;
  fn2: number;
  amt2: number;
  fn3: number;
  amt3: number;
  fn4: number;
  amt4: number;
  fn5: number;
  amt5: number;
  fn6: number;
  amt6: number;
  fn1p?: number;
  fn2p?: number;
  fn3p?: number;
  fn4p?: number;
  fn5p?: number;
  prs1?: string;
  pre1?: string;
  prs2?: string;
  pre2?: string;
  prs3?: string;
  pre3?: string;
  prs4?: string;
  pre4?: string;
  prs5?: string;
  pre5?: string;
  prs6?: string;
  pre6?: string;
  [key: string]: any;
}

export interface PeriodInfo {
  prs: string;
  pre: string;
}

interface LoyltyTrendGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: Record<string, BankTrendItem>;
  periods: Record<string, PeriodInfo>;
  clientId: number | string;
  clientName?: string;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b'];

// Format currency
const formatINR = (val: number): string => {
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  if (val >= 1000) return `₹${(val / 1000).toFixed(1)} K`;
  return `₹${val.toLocaleString()}`;
};

export default function LoyltyTrendGraphModal({
  isOpen,
  onClose,
  data,
  periods,
  clientId,
  clientName,
}: LoyltyTrendGraphModalProps) {
  if (!isOpen) return null;

  const totalRow = data['Total'] || Object.values(data).find((d) => d.bank === 'Total');

  // 1. Chronological 60-Day Interval Trend (P6 oldest -> P1 latest)
  const chronologicalPeriods = [6, 5, 4, 3, 2, 1].map((pNum) => {
    const pInfo = periods[String(pNum)] || {
      prs: totalRow ? totalRow[`prs${pNum}`] : '',
      pre: totalRow ? totalRow[`pre${pNum}`] : '',
    };

    const orders = totalRow ? Number(totalRow[`fn${pNum}`]) || 0 : 0;
    const amount = totalRow ? Number(totalRow[`amt${pNum}`]) || 0 : 0;
    const growth = pNum < 6 && totalRow ? Number(totalRow[`fn${pNum}p`]) || 0 : 0;

    return {
      periodLabel: `P${pNum}`,
      dateRange: `${pInfo.prs} - ${pInfo.pre}`,
      orders,
      amount,
      growth,
    };
  });

  // 2. Top 5 Banks by Volume in Period 1
  const bankList = Object.values(data).filter((d) => d.bank !== 'Total');
  const top5Banks = [...bankList]
    .sort((a, b) => (Number(b.fn1) || 0) - (Number(a.fn1) || 0))
    .slice(0, 5);

  const topBanksTrend = [6, 5, 4, 3, 2, 1].map((pNum) => {
    const item: Record<string, any> = {
      period: `P${pNum}`,
    };
    top5Banks.forEach((b) => {
      item[b.bank] = Number(b[`fn${pNum}`]) || 0;
    });
    return item;
  });

  // 3. Period 1 Share Donut Chart
  const pieData = top5Banks.map((b, idx) => ({
    name: b.bank,
    value: Number(b.fn1) || 0,
    color: COLORS[idx % COLORS.length],
  }));

  const top5P1Sum = top5Banks.reduce((s, b) => s + (Number(b.fn1) || 0), 0);
  const totalP1Orders = totalRow ? Number(totalRow.fn1) || 0 : 0;
  const othersP1 = Math.max(0, totalP1Orders - top5P1Sum);

  if (othersP1 > 0) {
    pieData.push({
      name: 'Other Banks',
      value: othersP1,
      color: '#94a3b8',
    });
  }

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
                60-Day Loyalty Trend Analytics
                <span className="text-[11px] font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 rounded-full">
                  Client ID: {clientId} {clientName ? `(${clientName})` : ''}
                </span>
                <span className="text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full">
                  6 &times; 10-Day Windows
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualizing bank program order volume, revenue momentum, and 10-day bi-weekly trend velocities.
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
                Current (P1) Orders
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(totalRow ? Number(totalRow.fn1) || 0 : 0).toLocaleString()}
              </span>
              <div className="flex items-center gap-1 mt-0.5">
                {totalRow && Number(totalRow.fn1p) >= 0 ? (
                  <span className="text-[10px] text-emerald-600 font-bold flex items-center">
                    <ArrowUpRight size={12} />+{totalRow.fn1p}% vs P2
                  </span>
                ) : (
                  <span className="text-[10px] text-rose-600 font-bold flex items-center">
                    <ArrowDownRight size={12} />{totalRow?.fn1p}% vs P2
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                Current (P1) Value
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {formatINR(totalRow ? Number(totalRow.amt1) || 0 : 0)}
              </span>
              <span className="text-[10px] text-emerald-600 font-medium">Recent 10-day revenue</span>
            </div>

            <div className="p-4 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/40">
              <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">
                60-Day Cumulative Orders
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {totalRow
                  ? (
                      Number(totalRow.fn1 || 0) +
                      Number(totalRow.fn2 || 0) +
                      Number(totalRow.fn3 || 0) +
                      Number(totalRow.fn4 || 0) +
                      Number(totalRow.fn5 || 0) +
                      Number(totalRow.fn6 || 0)
                    ).toLocaleString()
                  : '0'}
              </span>
              <span className="text-[10px] text-purple-600 font-medium">Across all bank programs</span>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                Active Bank Programs
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {bankList.length}
              </span>
              <span className="text-[10px] text-amber-600 font-medium">Unique bank prefixes</span>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: 60-Day Total Orders Progression (P6 -> P1 Area Chart - 7 Cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-blue-600" />
                60-Day Orders Progression (P6: 12-Sep &rarr; P1: 01-Nov)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Overall order volume across all six consecutive 10-day intervals.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chronologicalPeriods} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="loyltyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="periodLabel" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${val.toLocaleString()} orders (${formatINR(item.payload.amount)})`,
                        `${item.payload.periodLabel} (${item.payload.dateRange})`,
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
                      dataKey="orders"
                      name="Total Orders"
                      stroke="#3b82f6"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#loyltyAreaGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: P1 Bank Volume Share (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <PieChartIcon size={14} className="text-emerald-600" />
                Current Period (P1) Bank Share
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Order share breakdown by top bank programs in Period 1.
              </p>
              <div className="h-64 w-full flex items-center justify-center">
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
                        <Cell key={`pie-cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        `${val.toLocaleString()} orders (${(
                          (val / Math.max(1, totalP1Orders)) *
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
              </div>
            </div>

            {/* Chart 3: Top 5 Banks Volume Evolution (12 Cols) */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <BarChart3 size={14} className="text-indigo-600" />
                Top 5 Bank Programs Trend Comparison (P6 to P1)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Comparison of order volume across the 6 periods for leading bank loyalty programs.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topBanksTrend} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                    {top5Banks.map((b, idx) => (
                      <Bar
                        key={b.bank}
                        dataKey={b.bank}
                        fill={COLORS[idx % COLORS.length]}
                        radius={[3, 3, 0, 0]}
                      />
                    ))}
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
