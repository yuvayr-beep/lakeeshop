'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calculator,
  Search,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertTriangle,
  Info,
  TrendingUp,
  Percent,
  Check,
  Package,
  Layers,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowRight,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  pricingService,
  ProposedAveragePriceItem,
} from '@/services/pricing.service';

const PER_PAGE_OPTIONS = [10, 20, 50, 100];

export default function DerivedPricingDeskClient() {
  const [items, setItems] = useState<ProposedAveragePriceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Row Selection
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(20);

  // Blanket % Modal
  const [isIncreaseModalOpen, setIsIncreaseModalOpen] = useState<boolean>(false);
  const [percentageIncrease, setPercentageIncrease] = useState<string>('5.0');
  const [isIncreasing, setIsIncreasing] = useState<boolean>(false);

  // Bulk Commit state
  const [isCommitting, setIsCommitting] = useState<boolean>(false);

  // Single Commit state
  const [committingId, setCommittingId] = useState<number | null>(null);

  // Fetch proposed prices
  const fetchProposedPrices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pricingService.getProposedAveragePrices();
      setItems(data);
    } catch (err: any) {
      console.error('Failed to fetch derived courier prices:', err);
      toast.error('Failed to load derived average courier rates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProposedPrices();
  }, [fetchProposedPrices]);

  // Filtered Items
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(
      (item) =>
        item.productCode?.toLowerCase().includes(q) ||
        item.productName?.toLowerCase().includes(q) ||
        String(item.productId).includes(q)
    );
  }, [items, searchQuery]);

  // Metrics
  const metrics = useMemo(() => {
    const totalProducts = items.length;
    const totalShipments = items.reduce((acc, i) => acc + (i.totalShipmentsInMonth || 0), 0);
    const validShipments = items.reduce((acc, i) => acc + (i.shipmentCount || 0), 0);
    const discardedOutliers = Math.max(0, totalShipments - validShipments);
    const avgProposedRate =
      totalProducts > 0
        ? items.reduce((acc, i) => acc + (i.proposedAverageCourierPrice || 0), 0) / totalProducts
        : 0;

    return { totalProducts, totalShipments, validShipments, discardedOutliers, avgProposedRate };
  }, [items]);

  // Pagination slice
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, currentPage, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));

  // Selection handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedProductIds(paginatedItems.map((i) => i.productId));
    } else {
      setSelectedProductIds([]);
    }
  };

  const handleSelectRow = (productId: number, checked: boolean) => {
    setSelectedProductIds((prev) =>
      checked ? [...prev, productId] : prev.filter((id) => id !== productId)
    );
  };

  const isAllPageSelected =
    paginatedItems.length > 0 && paginatedItems.every((i) => selectedProductIds.includes(i.productId));

  // Bulk Commit Handler
  const handleBulkCommit = async () => {
    const targetItems = selectedProductIds.length
      ? items.filter((i) => selectedProductIds.includes(i.productId))
      : items;

    if (targetItems.length === 0) {
      toast.error('No items available to commit.');
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to commit ${targetItems.length} derived courier price(s) to Product Master?`
      )
    ) {
      return;
    }

    setIsCommitting(true);
    const toastId = toast.loading(`Committing ${targetItems.length} average prices to master...`);
    try {
      const payload = targetItems.map((i) => ({
        productId: i.productId,
        averageCourierPrice: i.proposedAverageCourierPrice,
      }));

      await pricingService.bulkCommitAveragePrices(payload);
      toast.success('Derived courier rates successfully applied to product master!', { id: toastId });
      setSelectedProductIds([]);
      fetchProposedPrices();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to commit average courier prices', { id: toastId });
    } finally {
      setIsCommitting(false);
    }
  };

  // Single Item Commit
  const handleSingleCommit = async (item: ProposedAveragePriceItem) => {
    setCommittingId(item.productId);
    try {
      await pricingService.updateProductAverageCourierPrice(item.productId, {
        averageCourierPrice: item.proposedAverageCourierPrice,
        changeReason: `IQR derived rate for ${item.referenceMonth}`,
      });
      toast.success(`Updated average courier price for ${item.productCode}`);
      fetchProposedPrices();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to commit single courier price');
    } finally {
      setCommittingId(null);
    }
  };

  // Blanket Percentage Increase Handler
  const handleBlanketIncrease = async () => {
    const pct = parseFloat(percentageIncrease);
    if (isNaN(pct) || pct <= 0) {
      toast.error('Please enter a valid percentage > 0');
      return;
    }

    setIsIncreasing(true);
    const toastId = toast.loading(`Applying +${pct}% blanket adjustment to all master courier prices...`);
    try {
      await pricingService.increaseAveragePricesByPercentage(pct);
      toast.success(`Successfully increased courier prices by ${pct}%`, { id: toastId });
      setIsIncreaseModalOpen(false);
      fetchProposedPrices();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to apply blanket price increase', { id: toastId });
    } finally {
      setIsIncreasing(false);
    }
  };

  // Export CSV
  const handleExportCsv = () => {
    if (!filteredItems.length) {
      toast.error('No items to export');
      return;
    }

    const headers = [
      'Product ID',
      'SKU Code',
      'Product Name',
      'Proposed Average Courier Price',
      'Reference Month',
      'Cleaned Shipments',
      'Total Shipments',
      'Outliers Discarded',
    ];

    const rows = filteredItems.map((i) => [
      i.productId,
      `"${i.productCode || ''}"`,
      `"${(i.productName || '').replace(/"/g, '""')}"`,
      i.proposedAverageCourierPrice,
      i.referenceMonth,
      i.shipmentCount,
      i.totalShipmentsInMonth,
      (i.totalShipmentsInMonth || 0) - (i.shipmentCount || 0),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `derived_courier_prices_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success('Derived courier rates CSV exported!');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* IQR Statistical Methodology Banner */}
      <div className="bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-4 text-xs shadow-xs flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 font-bold">
          <Sparkles size={16} />
        </div>
        <div className="flex-1 text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <span>Statistical IQR Outlier Removal Engine Active</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
              IQR = Q3 - Q1
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Historical carrier actuals are aggregated per product. Values outside the valid range of [Q1 - 1.5·IQR, Q3 + 1.5·IQR] (such as re-attempts, remote surcharges, and abnormal weight discrepancies) are automatically discarded to establish true operational baseline shipping rates.
          </p>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Analyzed Products
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {metrics.totalProducts.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Package size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Recommended Freight
            </p>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              ₹{metrics.avgProposedRate.toFixed(2)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <TrendingUp size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cleaned Inlier Shipments
            </p>
            <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              {metrics.validShipments.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Anomalies Filtered Out
            </p>
            <p className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">
              {metrics.discardedOutliers.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle size={20} />
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search SKU Code, Product Name..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
          />
        </div>

        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCurrentPage(1);
            }}
            className="h-9 px-3 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          >
            Clear
          </button>
        )}

        <div className="flex-1" />

        <button
          type="button"
          onClick={fetchProposedPrices}
          className="h-9 w-9 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          title="Refresh List"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="h-9 px-3 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Download size={14} className="text-blue-600 dark:text-blue-400" />
          Export CSV
        </button>

        <button
          type="button"
          onClick={() => setIsIncreaseModalOpen(true)}
          className="h-9 px-3 border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Percent size={14} />
          Blanket % Increase
        </button>

        <button
          type="button"
          onClick={handleBulkCommit}
          disabled={isCommitting}
          className="h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          {isCommitting ? (
            <RefreshCw size={14} className="animate-spin" />
          ) : (
            <CheckCircle2 size={14} />
          )}
          {selectedProductIds.length > 0
            ? `Commit (${selectedProductIds.length}) to Master`
            : 'Commit All to Master'}
        </button>
      </div>

      {/* Derived Prices Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={isAllPageSelected}
                    onChange={handleSelectAll}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                </th>
                <th className="py-3 px-4">SKU / Code</th>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-4 text-right">Proposed Avg Courier Price</th>
                <th className="py-3 px-4 text-center">Reference Month</th>
                <th className="py-3 px-4 text-center">Shipment Sample</th>
                <th className="py-3 px-4 text-center">Outliers Discarded</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={20} className="animate-spin text-blue-600" />
                      <span>Computing statistical IQR derived prices...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Calculator size={28} className="text-slate-300 dark:text-slate-600" />
                      <span>No proposed courier prices found matching filter</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => {
                  const isSelected = selectedProductIds.includes(item.productId);
                  const outliersCount = Math.max(
                    0,
                    (item.totalShipmentsInMonth || 0) - (item.shipmentCount || 0)
                  );
                  return (
                    <tr
                      key={item.productId}
                      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-blue-50/30 dark:bg-blue-900/10' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleSelectRow(item.productId, e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {item.productCode || `PROD-${item.productId}`}
                      </td>
                      <td className="py-3 px-4 max-w-[240px] truncate text-slate-800 dark:text-slate-200" title={item.productName}>
                        {item.productName || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        ₹{Number(item.proposedAverageCourierPrice || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-400">
                        {item.referenceMonth || '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {item.shipmentCount}
                        </span>
                        <span className="text-slate-400"> / {item.totalShipmentsInMonth}</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {outliersCount > 0 ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400">
                            {outliersCount} anomalies removed
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">0 anomalies</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleSingleCommit(item)}
                          disabled={committingId === item.productId}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1"
                        >
                          {committingId === item.productId ? (
                            <RefreshCw size={12} className="animate-spin" />
                          ) : (
                            <Check size={12} />
                          )}
                          Commit to Master
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300 font-medium"
            >
              {PER_PAGE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <span className="ml-2">
              Showing {filteredItems.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredItems.length)} of {filteredItems.length} records
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 font-medium">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => (p < totalPages ? p + 1 : p))}
              disabled={currentPage >= totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Blanket % Increase Modal */}
      {isIncreaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Blanket Percentage Increase
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Applies fleet-wide adjustment to all master average courier rates
                </p>
              </div>
              <button
                onClick={() => setIsIncreaseModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl text-amber-800 dark:text-amber-200">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle size={15} />
                  Global Revision Warning
                </p>
                <p className="mt-1 text-[11px] leading-relaxed">
                  This action will immediately update the average courier price across <strong>ALL</strong> products in the catalog by the specified percentage.
                </p>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Adjustment Percentage (%):
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    value={percentageIncrease}
                    onChange={(e) => setPercentageIncrease(e.target.value)}
                    placeholder="e.g. 5.0"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 font-bold text-slate-900 dark:text-white"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                    %
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsIncreaseModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBlanketIncrease}
                disabled={isIncreasing}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isIncreasing ? <RefreshCw size={14} className="animate-spin" /> : <TrendingUp size={14} />}
                Apply Global Increase
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
