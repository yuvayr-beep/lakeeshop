'use client';

import React from 'react';
import { X, BarChart3, PieChart as PieChartIcon, TrendingDown, Layers, AlertTriangle } from 'lucide-react';
import {
  ResponsiveContainer,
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

export interface StagnantItem {
  product_id: number;
  product_code: string;
  product_name: string;
  available_qty: number;
  stock_value: number;
  last_received_date: string | null;
  last_order_date: string | null;
  stagnant_since_date: string | null;
  stagnant_days: number;
}

interface StagnantGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: StagnantItem[];
  summary?: {
    total_stagnant_products: number;
    total_stagnant_qty: number;
    total_stagnant_value: number;
  };
  fromdate: string;
  todate: string;
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#f97316', '#ef4444'];

export default function StagnantGraphModal({
  isOpen,
  onClose,
  data,
  summary,
  fromdate,
  todate
}: StagnantGraphModalProps) {
  if (!isOpen) return null;

  // 1. Stagnation Aging Buckets Data
  const buckets = [
    { name: '0-15 Days', min: 0, max: 15, count: 0, qty: 0, color: '#10b981' },
    { name: '16-30 Days', min: 16, max: 30, count: 0, qty: 0, color: '#3b82f6' },
    { name: '31-60 Days', min: 31, max: 60, count: 0, qty: 0, color: '#f59e0b' },
    { name: '61-90 Days', min: 61, max: 90, count: 0, qty: 0, color: '#f97316' },
    { name: '90+ Days', min: 91, max: Infinity, count: 0, qty: 0, color: '#ef4444' },
  ];

  data.forEach((item) => {
    const days = Number(item.stagnant_days) || 0;
    const qty = Number(item.available_qty) || 0;
    const b = buckets.find((bucket) => days >= bucket.min && days <= bucket.max);
    if (b) {
      b.count += 1;
      b.qty += qty;
    }
  });

  const agingChartData = buckets.map((b) => ({
    name: b.name,
    Products: b.count,
    Quantity: b.qty,
    fill: b.color,
  }));

  const pieData = buckets
    .filter((b) => b.count > 0)
    .map((b) => ({
      name: b.name,
      value: b.count,
      qty: b.qty,
      color: b.color,
    }));

  // 2. Top 10 Most Stagnant Products by Quantity
  const top10ByQty = [...data]
    .sort((a, b) => (Number(b.available_qty) || 0) - (Number(a.available_qty) || 0))
    .slice(0, 10)
    .map((item) => ({
      sku: item.product_code || `ID:${item.product_id}`,
      name: item.product_name || item.product_code,
      quantity: Number(item.available_qty) || 0,
      days: Number(item.stagnant_days) || 0,
    }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm">
              <BarChart3 size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Stagnant Inventory Analytics
                <span className="text-[11px] font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 rounded-full">
                  {fromdate} to {todate}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visual aging breakdown and high-risk dormant inventory distribution.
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                Total Stagnant SKUs
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(summary?.total_stagnant_products ?? data.length).toLocaleString()}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                Total Stagnant Units
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(summary?.total_stagnant_qty ?? data.reduce((s, i) => s + (Number(i.available_qty) || 0), 0)).toLocaleString()}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/40">
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
                Severe Aging (&gt;60 Days)
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {data.filter((i) => (Number(i.stagnant_days) || 0) > 60).length.toLocaleString()} items
              </span>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: Aging Distribution (Bar Chart - 7 Cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <Layers size={14} className="text-blue-600" />
                Stagnation Aging Buckets (Product Count & Units)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Distribution of dormant stock grouped by aging duration.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={agingChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                    <Bar dataKey="Products" fill="#3b82f6" radius={[4, 4, 0, 0]} name="SKU Count" />
                    <Bar dataKey="Quantity" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Total Units" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Stagnation Severity Donut Chart (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <PieChartIcon size={14} className="text-emerald-600" />
                Stagnation Severity Ratio
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Share of catalog items by dormancy tier.
              </p>
              <div className="h-64 w-full flex items-center justify-center">
                {pieData.length === 0 ? (
                  <span className="text-xs text-slate-400">No stagnant data</span>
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
                        formatter={(val: any, name: any, item: any) => [
                          `${val} products (${item.payload.qty} units)`,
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

            {/* Chart 3: Top 10 Stagnant Items by Quantity (Full Width) */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <AlertTriangle size={14} className="text-amber-500" />
                Top 10 Most Stagnant Products by Available Units
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Products tying up the largest amount of dormant stock.
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={top10ByQty}
                    margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis
                      dataKey="sku"
                      type="category"
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={120}
                    />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${val} Units (Stagnant: ${item.payload.days} days)`,
                        item.payload.name,
                      ]}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Bar dataKey="quantity" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Units" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Powered by Lakee Reporting Engine • Stagnant Inventory API
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
