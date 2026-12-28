'use client';

import React, { useMemo } from 'react';
import {
  X,
  TrendingUp,
  TrendingDown,
  BarChart3,
  PieChart as PieChartIcon,
  IndianRupee,
  Receipt,
  Percent,
  AlertTriangle,
  CheckCircle2,
  Truck,
  Building2,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Info
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine
} from 'recharts';

export interface OrderProfitItem {
  client_name: string;
  client_order_no: string;
  order_ref_no: string;
  order_date: string;
  product_code: string;
  item_name: string;
  client_product_code: string;
  client_product_name: string;
  qty: number;
  tax_percent: number;
  share_price: number;
  lakee_price: number;
  cost_price: number;
  av_cou_price: number;
  actual_cou_price: number;
  derived_cou_price: number;
  courier_price_applied: number;
  profit: number; // Gross Profit
  gst_leakage: number;
  net_profit: number;
  comments: string;
  invoiced: boolean;
  invoice_number: string;
  awb_no: string;
  pack_ref_no: string;
  [key: string]: any;
}

export interface OrderProfitSummary {
  total_orders: number;
  total_share_price: number;
  total_lakee_price: number;
  total_cost_price: number;
  total_courier_price: number;
  total_gross_profit: number;
  total_gst_leakage: number;
  total_net_profit: number;
  average_net_margin_percent: number;
  [key: string]: any;
}

interface OrderPnlGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  summary: OrderProfitSummary | null;
  items: OrderProfitItem[];
  filterLabel?: string;
}

const formatINR = (val: number | string | null | undefined): string => {
  const num = Number(val) || 0;
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  let formatted = '';
  if (absNum >= 10000000) formatted = `₹${(absNum / 10000000).toFixed(2)} Cr`;
  else if (absNum >= 100000) formatted = `₹${(absNum / 100000).toFixed(2)} L`;
  else if (absNum >= 1000) formatted = `₹${(absNum / 1000).toFixed(1)} K`;
  else formatted = `₹${absNum.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`;
  return isNegative ? `-${formatted}` : formatted;
};

export default function OrderPnlGraphModal({
  isOpen,
  onClose,
  summary,
  items,
  filterLabel
}: OrderPnlGraphModalProps) {
  // 1. Profit vs Loss Order Distribution
  const distributionData = useMemo(() => {
    let profitableCount = 0;
    let profitableVal = 0;
    let lossCount = 0;
    let lossVal = 0;
    let breakevenCount = 0;

    items.forEach((item) => {
      const net = Number(item.net_profit) || 0;
      if (net > 0) {
        profitableCount++;
        profitableVal += net;
      } else if (net < 0) {
        lossCount++;
        lossVal += net;
      } else {
        breakevenCount++;
      }
    });

    return [
      { name: 'Profitable Orders', count: profitableCount, value: profitableCount, totalVal: profitableVal, color: '#10b981' },
      { name: 'Loss-Making Orders', count: lossCount, value: lossCount, totalVal: lossVal, color: '#ef4444' },
      { name: 'Break-Even (₹0)', count: breakevenCount, value: breakevenCount, totalVal: 0, color: '#94a3b8' }
    ].filter((d) => d.count > 0);
  }, [items]);

  // 2. Financial Waterfall / Metrics Breakdown
  const financialMetrics = useMemo(() => {
    if (!summary) return [];
    return [
      {
        category: 'Revenue (Share)',
        amount: Number(summary.total_share_price) || 0,
        fill: '#3b82f6',
        desc: 'Total client billing price'
      },
      {
        category: 'Product Cost',
        amount: Number(summary.total_cost_price) || 0,
        fill: '#64748b',
        desc: 'Inventory purchase cost'
      },
      {
        category: 'Logistics Cost',
        amount: Number(summary.total_courier_price) || 0,
        fill: '#f59e0b',
        desc: 'Applied courier shipping'
      },
      {
        category: 'Gross Profit',
        amount: Number(summary.total_gross_profit) || 0,
        fill: Number(summary.total_gross_profit) >= 0 ? '#10b981' : '#f43f5e',
        desc: 'Revenue minus cost & courier'
      },
      {
        category: 'GST Leakage',
        amount: Number(summary.total_gst_leakage) || 0,
        fill: '#d97706',
        desc: 'Tax rate arbitrage / leakage'
      },
      {
        category: 'Net Profit',
        amount: Number(summary.total_net_profit) || 0,
        fill: Number(summary.total_net_profit) >= 0 ? '#059669' : '#dc2626',
        desc: 'Final bottom line after GST'
      }
    ];
  }, [summary]);

  // 3. Top 10 Clients by Order Volume & Net Profit
  const clientPerformance = useMemo(() => {
    const map = new Map<string, { orders: number; revenue: number; netProfit: number; grossProfit: number; leakage: number }>();

    items.forEach((item) => {
      const cName = item.client_name || 'Unknown Client';
      const existing = map.get(cName) || { orders: 0, revenue: 0, netProfit: 0, grossProfit: 0, leakage: 0 };
      existing.orders += 1;
      existing.revenue += Number(item.share_price) || 0;
      existing.netProfit += Number(item.net_profit) || 0;
      existing.grossProfit += Number(item.profit) || 0;
      existing.leakage += Number(item.gst_leakage) || 0;
      map.set(cName, existing);
    });

    const arr = Array.from(map.entries()).map(([client, data]) => ({
      client,
      orders: data.orders,
      revenue: Math.round(data.revenue),
      netProfit: Math.round(data.netProfit),
      grossProfit: Math.round(data.grossProfit),
      leakage: Math.round(data.leakage),
      marginPercent: data.revenue > 0 ? Number(((data.netProfit / data.revenue) * 100).toFixed(1)) : 0
    }));

    // Sort by order count descending, top 8
    return arr.sort((a, b) => b.orders - a.orders).slice(0, 8);
  }, [items]);

  // 4. Order Status / Comments Breakdown
  const commentsBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; netProfit: number }>();
    items.forEach((item) => {
      const status = item.comments ? item.comments.trim() : 'Unspecified';
      const current = map.get(status) || { count: 0, netProfit: 0 };
      current.count += 1;
      current.netProfit += Number(item.net_profit) || 0;
      map.set(status, current);
    });

    return Array.from(map.entries())
      .map(([status, val]) => ({
        status,
        count: val.count,
        netProfit: Math.round(val.netProfit)
      }))
      .sort((a, b) => b.count - a.count);
  }, [items]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-7xl max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
              <BarChart3 size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Individual Order Profitability Analytics
                {filterLabel && (
                  <span className="text-xs font-normal px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {filterLabel}
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualizing revenue, multi-tier fallback costs, GST leakage, and net margin distribution.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Top KPI Cards */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              <div className="p-3.5 rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/50 dark:bg-blue-950/20">
                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                  Total Orders
                </span>
                <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block">
                  {summary.total_orders?.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">Analyzed lines</span>
              </div>

              <div className="p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/50 dark:bg-indigo-950/20">
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block">
                  Revenue (Share)
                </span>
                <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block">
                  {formatINR(summary.total_share_price)}
                </span>
                <span className="text-[10px] text-slate-400">Client billed value</span>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                  Product + Courier
                </span>
                <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block">
                  {formatINR((Number(summary.total_cost_price) || 0) + (Number(summary.total_courier_price) || 0))}
                </span>
                <span className="text-[10px] text-slate-400">Cost: {formatINR(summary.total_cost_price)}</span>
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-100 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20">
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                  Gross Profit
                </span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
                  {formatINR(summary.total_gross_profit)}
                </span>
                <span className="text-[10px] text-slate-400">Before GST leakage</span>
              </div>

              <div className="p-3.5 rounded-xl border border-amber-100 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20">
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                  GST Leakage
                </span>
                <span className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-1 block">
                  {formatINR(summary.total_gst_leakage)}
                </span>
                <span className="text-[10px] text-slate-400">Arbitrage leakage</span>
              </div>

              <div
                className={`p-3.5 rounded-xl border ${
                  Number(summary.total_net_profit) >= 0
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider block ${
                      Number(summary.total_net_profit) >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    Net Profit
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                      Number(summary.average_net_margin_percent) >= 0
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-900/50'
                    }`}
                  >
                    {summary.average_net_margin_percent}%
                  </span>
                </div>
                <span
                  className={`text-lg font-bold mt-1 block ${
                    Number(summary.total_net_profit) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatINR(summary.total_net_profit)}
                </span>
                <span className="text-[10px] text-slate-400">Bottom line profit</span>
              </div>
            </div>
          )}

          {/* Row 1: Financial Waterfall & Order Profitability Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left: Financial Flow Chart */}
            <div className="lg:col-span-7 bg-slate-50/50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <IndianRupee size={16} className="text-blue-600" />
                  Financial Waterfall Breakdown
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Revenue vs Cost Price vs Courier vs Gross Profit vs GST Leakage vs Final Net Profit.
                </p>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={financialMetrics} margin={{ top: 10, right: 10, left: 10, bottom: 25 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatINR(v)}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                        backgroundColor: '#ffffff',
                        boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                      }}
                      formatter={(val: any) => [formatINR(val), 'Amount']}
                    />
                    <ReferenceLine y={0} stroke="#94a3b8" />
                    <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                      {financialMetrics.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right: Profit vs Loss Order Distribution */}
            <div className="lg:col-span-5 bg-slate-50/50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col">
              <div className="mb-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <PieChartIcon size={16} className="text-emerald-600" />
                  Order Profitability Distribution
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Breakdown of order count by profitability status.
                </p>
              </div>

              <div className="h-56 w-full relative flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                    >
                      {distributionData.map((entry, index) => (
                        <Cell key={`cell-p-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12
                      }}
                      formatter={(val: any, name: any, item: any) => [
                        `${val} orders (${item.payload.totalVal !== 0 ? formatINR(item.payload.totalVal) : '₹0'})`,
                        name
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Legend with Metrics */}
              <div className="grid grid-cols-3 gap-2 mt-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {distributionData.map((d) => (
                  <div key={d.name} className="text-center p-2 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {d.name.split(' ')[0]}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white mt-1 block">
                      {d.count.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-400 block truncate">
                      {formatINR(d.totalVal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Row 2: Client Performance & Order Comments Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left: Top Clients by Orders & Net Profit */}
            <div className="lg:col-span-7 bg-slate-50/50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Building2 size={16} className="text-indigo-600" />
                  Top Clients Order Volume & Net Profit
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Order counts and resulting bottom-line net profit for top client accounts.
                </p>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clientPerformance} margin={{ top: 10, right: 10, left: 10, bottom: 25 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="client"
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}`}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatINR(v)}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12
                      }}
                      formatter={(val: any, name: any) => [
                        name === 'Net Profit' ? formatINR(val) : val,
                        name
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                    <ReferenceLine yAxisId="right" y={0} stroke="#94a3b8" />
                    <Bar yAxisId="left" dataKey="orders" name="Order Count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="right" dataKey="netProfit" name="Net Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right: Order Status / Comments */}
            <div className="lg:col-span-5 bg-slate-50/50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Truck size={16} className="text-amber-600" />
                  Order Fulfillment Status Distribution
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Volume distribution by current fulfillment comments.
                </p>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto">
                {commentsBreakdown.map((item, idx) => {
                  const total = items.length || 1;
                  const pct = Math.round((item.count / total) * 100);
                  const isDelivered = item.status.toLowerCase().includes('delivered');
                  const isProgress = item.status.toLowerCase().includes('progress');

                  return (
                    <div
                      key={item.status}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isDelivered ? 'bg-emerald-500' : isProgress ? 'bg-amber-500' : 'bg-blue-500'
                            }`}
                          />
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {item.status}
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                          {item.count.toLocaleString()} ({pct}%)
                        </span>
                      </div>

                      <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isDelivered ? 'bg-emerald-500' : isProgress ? 'bg-amber-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                        <span>Net Profit:</span>
                        <span
                          className={`font-semibold ${
                            item.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatINR(item.netProfit)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info size={14} className="text-blue-500" />
            <span>
              Net Profit = Share Price − Cost Price − Applied Courier − GST Leakage.
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl transition-colors shadow-sm"
          >
            Close Analytics
          </button>
        </div>

      </div>
    </div>
  );
}
