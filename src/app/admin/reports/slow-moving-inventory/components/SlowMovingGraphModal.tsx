'use client';

import React from 'react';
import { X, BarChart3, PieChart as PieChartIcon, TrendingDown, Layers, AlertCircle, ShoppingCart, Boxes } from 'lucide-react';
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

export interface SlowMovingItem {
  product_id: number;
  product_code: string;
  product_name: string;
  open_stock: number;
  stock_purchased: number;
  total_stock: number;
  orders_qty: number;
  sales_percentage: number;
}

export interface SlowMovingSummary {
  total_slow_moving_products: number;
  total_open_stock: number;
  total_purchased_stock: number;
  total_stock: number;
  total_orders_qty: number;
}

interface SlowMovingGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: SlowMovingItem[];
  summary?: SlowMovingSummary;
  fromdate: string;
  todate: string;
  percentageThreshold: number;
}

const COLORS = ['#ef4444', '#f97316', '#f59e0b', '#3b82f6', '#10b981'];

export default function SlowMovingGraphModal({
  isOpen,
  onClose,
  data,
  summary,
  fromdate,
  todate,
  percentageThreshold
}: SlowMovingGraphModalProps) {
  if (!isOpen) return null;

  // 1. Velocity Buckets Data
  const buckets = [
    { name: '0% (No Sales)', min: 0, max: 0, count: 0, stock: 0, orders: 0, color: '#ef4444' },
    { name: '0.1% - 10%', min: 0.001, max: 10, count: 0, stock: 0, orders: 0, color: '#f97316' },
    { name: '10.1% - 25%', min: 10.001, max: 25, count: 0, stock: 0, orders: 0, color: '#f59e0b' },
    { name: '25.1% - 40%', min: 25.001, max: 40, count: 0, stock: 0, orders: 0, color: '#3b82f6' },
    { name: `40.1% - ${percentageThreshold}%`, min: 40.001, max: percentageThreshold, count: 0, stock: 0, orders: 0, color: '#10b981' },
  ];

  data.forEach((item) => {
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

  const velocityChartData = buckets.map((b) => ({
    name: b.name,
    Products: b.count,
    TotalStock: b.stock,
    OrdersSold: b.orders,
  }));

  const pieData = buckets
    .filter((b) => b.count > 0)
    .map((b) => ({
      name: b.name,
      value: b.count,
      stock: b.stock,
      color: b.color,
    }));

  // 2. Top 10 Products by Highest Total Stock Unsold
  const top10ByStock = [...data]
    .sort((a, b) => (Number(b.total_stock) || 0) - (Number(a.total_stock) || 0))
    .slice(0, 10)
    .map((item) => ({
      sku: item.product_code || `ID:${item.product_id}`,
      name: item.product_name || item.product_code,
      totalStock: Number(item.total_stock) || 0,
      orders: Number(item.orders_qty) || 0,
      salesPct: Number(item.sales_percentage) || 0,
    }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-sm">
              <BarChart3 size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Slow Moving Inventory Analytics
                <span className="text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-2.5 py-0.5 rounded-full">
                  Threshold: &le; {percentageThreshold}%
                </span>
                <span className="text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full">
                  {fromdate} to {todate}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visual turnover speed, dead stock ratio, and high-capital inventory retention.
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
            <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                Slow Moving SKUs
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(summary?.total_slow_moving_products ?? data.length).toLocaleString()}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                Total Stock Units
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(summary?.total_stock ?? data.reduce((s, i) => s + (Number(i.total_stock) || 0), 0)).toLocaleString()}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                Orders Sold Qty
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {(summary?.total_orders_qty ?? data.reduce((s, i) => s + (Number(i.orders_qty) || 0), 0)).toLocaleString()}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/40">
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
                Zero Sales (0%) SKUs
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white mt-1 block">
                {data.filter((i) => Number(i.sales_percentage) === 0).length.toLocaleString()} items
              </span>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: Sales Velocity Distribution (Bar Chart - 7 Cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <Layers size={14} className="text-amber-600" />
                Sales Velocity Breakdown (Product Count vs Stock Units)
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Comparison of products and stock volume grouped by sales percentage tiers.
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={velocityChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                    <Bar dataKey="Products" fill="#f59e0b" radius={[4, 4, 0, 0]} name="SKU Count" />
                    <Bar dataKey="TotalStock" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Stock Units" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Velocity Ratio Donut Chart (5 Cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <PieChartIcon size={14} className="text-rose-600" />
                Turnover Velocity Ratio
              </h3>
              <p className="text-[11px] text-slate-400 mb-2">
                Share of catalog items by conversion tier.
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
                        formatter={(val: any, name: any, item: any) => [
                          `${val} products (${item.payload.stock.toLocaleString()} units)`,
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

            {/* Chart 3: Top 10 Slow Moving Items by Total Stock (Full Width) */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                <AlertCircle size={14} className="text-amber-500" />
                Top 10 Highest Stock Items with Low Sales Conversion
              </h3>
              <p className="text-[11px] text-slate-400 mb-4">
                Comparison of available stock units versus units sold.
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={top10ByStock}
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
                      width={130}
                    />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${val} Units (${item.payload.orders} orders sold • ${item.payload.salesPct}% sales rate)`,
                        item.payload.name,
                      ]}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                    <Bar dataKey="totalStock" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Total Stock Units" />
                    <Bar dataKey="orders" fill="#10b981" radius={[0, 4, 4, 0]} name="Orders Sold" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Powered by Lakee Reporting Engine • Slow Moving Inventory API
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
