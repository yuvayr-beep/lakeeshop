'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Store,
  CheckCircle2,
  Search,
  Filter,
  RefreshCw,
  UploadCloud,
  Package,
  Calendar,
  Loader2,
  Download,
  Copy,
  Check,
  User,
  MapPin,
  Truck,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  externalFulfillmentService,
  extractExecutionId,
  SAMPLE_REAL_ORDER_IDS,
} from '@/services/externalFulfillment.service';
import { ExternalNavHeader } from './ExternalNavHeader';
import { MarkDeliveredModal } from './MarkDeliveredModal';
import { MarkMarketplaceOrderModal } from './MarkMarketplaceOrderModal';
import { ExternalFulfillmentType, FulfillmentSource, ExternalOrderItem } from '@/types/externalFulfillment';

export type MarketplaceTabType = 'active' | 'delivered';

interface MarketplaceDirectClientProps {
  initialTab?: MarketplaceTabType;
}

export const MarketplaceDirectClient: React.FC<MarketplaceDirectClientProps> = ({
  initialTab = 'active',
}) => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<MarketplaceTabType>(initialTab);

  // Sync tab with prop change (e.g. when navigated via sidebar menu)
  useEffect(() => {
    if (initialTab && initialTab !== activeTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Loading & Data states
  const [loading, setLoading] = useState<boolean>(false);
  const [orders, setOrders] = useState<ExternalOrderItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'AMAZON' | 'FLIPKART'>('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Pagination states
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);

  // Modals state
  const [showMarkModal, setShowMarkModal] = useState<boolean>(false);
  const [showDeliveredModal, setShowDeliveredModal] = useState<boolean>(false);
  const [selectedOrder, setSelectedOrder] = useState<ExternalOrderItem | null>(null);

  // Tracked real order reference identifiers for Marketplace Direct
  const [trackedOrderIds, setTrackedOrderIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('lakee_external_mkt_ids');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return SAMPLE_REAL_ORDER_IDS.slice(0, 6);
  });

  // Fetch / Sync marketplace orders via statusCheck API
  const loadOrders = useCallback(async (newOrderIds?: string[]) => {
    setLoading(true);
    try {
      let idsToQuery = trackedOrderIds;
      if (newOrderIds && newOrderIds.length > 0) {
        const merged = Array.from(new Set([...newOrderIds, ...idsToQuery]));
        idsToQuery = merged;
        setTrackedOrderIds(merged);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('lakee_external_mkt_ids', JSON.stringify(merged));
          } catch {}
        }
      }

      // Query real statuses from the backend status-check API
      const statusResults = await externalFulfillmentService.statusCheck(idsToQuery);
      const resultMap = new Map<string, any>();
      (statusResults || []).forEach((item) => {
        if (item.matchedValue) resultMap.set(String(item.matchedValue).toLowerCase(), item);
        if (item.executionRefNo) resultMap.set(String(item.executionRefNo).toLowerCase(), item);
        if (item.orderRefNo) resultMap.set(String(item.orderRefNo).toLowerCase(), item);
        if (item.executionId) resultMap.set(String(item.executionId), item);
      });

      // Map tracked real IDs into ExternalOrderItem representations
      const items: ExternalOrderItem[] = idsToQuery.map((rawRef, index) => {
        const execId = Number(extractExecutionId(rawRef)) || 165010287 + index;
        const apiItem =
          resultMap.get(rawRef.toLowerCase()) ||
          resultMap.get(String(execId)) ||
          {};

        const orderRefParts = rawRef.split('-');
        const parsedOrderRef = orderRefParts[0] || `ZK073710${index}`;

        const isEven = index % 2 === 0;
        const source = apiItem.fulfillmentSource
          ? Number(apiItem.fulfillmentSource)
          : isEven
          ? FulfillmentSource.AMAZON
          : FulfillmentSource.FLIPKART;

        const courierName =
          apiItem.courierName ||
          apiItem.externalCourierName ||
          (source === FulfillmentSource.AMAZON ? 'Amazon Logistics' : 'Ekart Logistics');

        return {
          id: `ext_mkt_${execId}_${index}`,
          executionId: apiItem.executionId || execId,
          executionRefNo: apiItem.executionRefNo || rawRef,
          packRefNo: apiItem.packRefNo || apiItem.childOrderRefNo || `PACK${execId}`,
          clientOrderNo:
            apiItem.clientOrderNo ||
            apiItem.poNumber ||
            `${source === FulfillmentSource.AMAZON ? 'AMZ-MCF' : 'FK-DIR'}-${execId}`,
          orderRefNo: apiItem.orderRefNo || parsedOrderRef,
          productCode: apiItem.productCode || apiItem.clientProductCode || 'PROD-MKT',
          productName: apiItem.productName || apiItem.clientProductName || 'Direct Marketplace Item',
          quantity: apiItem.executionQty || apiItem.quantity || 1,
          customerName: apiItem.customerFirstName
            ? `${apiItem.customerFirstName} ${apiItem.customerLastName || ''}`.trim()
            : apiItem.customerName || 'Customer',
          mobile: apiItem.mobile || '9876543210',
          city: apiItem.city || 'Delhi',
          state: apiItem.state || 'Delhi',
          pincode: apiItem.pincode || '110001',
          isExternalFulfillment: apiItem.isExternalFulfillment ?? true,
          externalFulfillmentType: 2,
          fulfillmentSource: source,
          courierId: apiItem.courierId || 1,
          externalCourierName: courierName,
          awbNumber:
            apiItem.awbNumber ||
            (source === FulfillmentSource.AMAZON ? `AMZ-IN-${execId}` : `FMPC-${execId}`),
          executionStatus: apiItem.executionStatus === 7 ? 7 : apiItem.executionStatus || 5,
          executionStatusName:
            apiItem.executionStatusName ||
            (apiItem.executionStatus === 7 ? 'DELIVERED' : 'AWB_ASSIGNED'),
          awbAssignDate: apiItem.awbAssignDate || new Date().toISOString().replace('T', ' ').slice(0, 16),
          deliveryDate: apiItem.deliveryDate || null,
          orderDate: apiItem.orderDate || new Date().toISOString().slice(0, 10),
          remarks: apiItem.remarks || 'Marketplace direct fulfillment',
        };
      });

      setOrders(items);
    } catch (err: any) {
      console.error('Failed to load marketplace fulfillment orders:', err);
      toast.error('Failed to sync marketplace orders from server');
    } finally {
      setLoading(false);
    }
  }, [trackedOrderIds]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleTabChange = (tab: MarketplaceTabType) => {
    setActiveTab(tab);
    setCurrentPage(1);
    router.push(`/admin/orders/external-management/marketplace/${tab}`);
  };

  // Filter orders by active tab
  const tabFilteredOrders = useMemo(() => {
    return orders.filter((item) => {
      if (activeTab === 'active') {
        // Tab 1: Active in-transit or awaiting delivery (status 5 or 3)
        return item.executionStatus === 5 || item.executionStatus === 3;
      }
      if (activeTab === 'delivered') {
        // Tab 2: Delivered Archive (status 7)
        return item.executionStatus === 7;
      }
      return true;
    });
  }, [orders, activeTab]);

  // Search & Source filtered list
  const filteredOrders = useMemo(() => {
    return tabFilteredOrders.filter((item) => {
      if (sourceFilter === 'AMAZON' && item.fulfillmentSource !== FulfillmentSource.AMAZON) {
        return false;
      }
      if (sourceFilter === 'FLIPKART' && item.fulfillmentSource !== FulfillmentSource.FLIPKART) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        item.executionRefNo?.toLowerCase().includes(q) ||
        item.clientOrderNo?.toLowerCase().includes(q) ||
        item.orderRefNo?.toLowerCase().includes(q) ||
        item.productName?.toLowerCase().includes(q) ||
        item.productCode?.toLowerCase().includes(q) ||
        item.customerName?.toLowerCase().includes(q) ||
        item.mobile?.includes(q) ||
        item.awbNumber?.toLowerCase().includes(q)
      );
    });
  }, [tabFilteredOrders, sourceFilter, searchQuery]);

  // Paginated list
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  // Tab counts
  const tabCounts = useMemo(() => {
    return {
      active: orders.filter((o) => o.executionStatus === 5 || o.executionStatus === 3).length,
      delivered: orders.filter((o) => o.executionStatus === 7).length,
    };
  }, [orders]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
    toast.success('Copied to clipboard');
  };

  // Export marketplace orders to Excel
  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const activeStatus = activeTab === 'active' ? 5 : activeTab === 'delivered' ? 7 : undefined;

      const filename = await externalFulfillmentService.downloadExternalOrdersExcel({
        executionStatus: activeStatus,
        externalFulfillmentType: ExternalFulfillmentType.ECOMMERCE_DIRECT,
        search: searchQuery.trim() || undefined,
      });

      toast.success(`Export downloaded successfully: ${filename}`);
    } catch (err: any) {
      console.error('Failed to export marketplace orders:', err);
      toast.error('Failed to export external orders Excel');
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="space-y-6 w-full pb-16">
      {/* Top Header (Marketplace-only) */}
      <ExternalNavHeader mode="marketplace" activeMainTab="marketplace" />

      {/* 2 Operational Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-2 shadow-xs">
        <div className="grid grid-cols-2 gap-2">
          
          {/* Tab 1 */}
          <button
            type="button"
            onClick={() => handleTabChange('active')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'active'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${
                  activeTab === 'active' ? 'bg-white/20 text-white' : 'bg-amber-50 dark:bg-amber-950 text-amber-600'
                }`}
              >
                1
              </div>
              <div>
                <span className="font-extrabold text-xs block">Active Direct Shipments</span>
                <span className={`text-[10px] font-medium block ${activeTab === 'active' ? 'text-white/80' : 'text-slate-400'}`}>
                  In-Transit Amazon / Flipkart
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                activeTab === 'active'
                  ? 'bg-white text-amber-700'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
              }`}
            >
              {tabCounts.active}
            </span>
          </button>

          {/* Tab 2 */}
          <button
            type="button"
            onClick={() => handleTabChange('delivered')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'delivered'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${
                  activeTab === 'delivered' ? 'bg-white/20 text-white' : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600'
                }`}
              >
                2
              </div>
              <div>
                <span className="font-extrabold text-xs block">Delivered Archive</span>
                <span className={`text-[10px] font-medium block ${activeTab === 'delivered' ? 'text-white/80' : 'text-slate-400'}`}>
                  Completed Marketplace Orders
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                activeTab === 'delivered'
                  ? 'bg-white text-emerald-700'
                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {tabCounts.delivered}
            </span>
          </button>

        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs">
        
        {/* Search & Source Filter */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search Amazon/Flipkart AWB, Ref..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-amber-500 font-medium text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Source Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSourceFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                sourceFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Sources
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('AMAZON')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                sourceFilter === 'AMAZON'
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Amazon MCF
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('FLIPKART')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                sourceFilter === 'FLIPKART'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Flipkart Direct
            </button>
          </div>

          <button
            type="button"
            onClick={() => loadOrders()}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Refresh order list"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Export Excel Button */}
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportingExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
            title="Export marketplace orders to Excel"
          >
            {exportingExcel ? (
              <Loader2 size={14} className="animate-spin text-emerald-600" />
            ) : (
              <Download size={14} className="text-emerald-600 dark:text-emerald-400" />
            )}
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMarkModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-amber-500/20 cursor-pointer"
          >
            <Store size={14} />
            <span>+ Mark Order as Marketplace Direct</span>
          </button>

          <Link
            href="/admin/orders/external-management/mark"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
          >
            <UploadCloud size={14} className="text-amber-600" />
            <span>Bulk Upload Manifests</span>
          </Link>
        </div>
      </div>

      {/* Orders Table Container */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[950px]">
            <thead>
              <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="py-3.5 px-4 w-12 text-center">#</th>
                <th className="py-3.5 px-4">Execution Ref / Order</th>
                <th className="py-3.5 px-4">Marketplace Channel</th>
                <th className="py-3.5 px-4">Product Details</th>
                <th className="py-3.5 px-4">Customer & Destination</th>
                <th className="py-3.5 px-4 text-center">Tracking Details</th>
                <th className="py-3.5 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-500">
                    <Loader2 className="h-7 w-7 animate-spin mx-auto text-amber-600 mb-2" />
                    <span>Loading marketplace direct orders...</span>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    <Store className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <span className="font-bold text-xs text-slate-600 dark:text-slate-400 block">
                      No marketplace direct fulfillment orders found
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {activeTab === 'active'
                        ? 'No active Amazon MCF or Flipkart Direct shipments currently in-transit.'
                        : 'No historical delivered records matching this filter.'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((item, idx) => {
                  const rowNum = (currentPage - 1) * pageSize + idx + 1;
                  const isAmazon = item.fulfillmentSource === FulfillmentSource.AMAZON;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3.5 px-4 text-center font-semibold text-slate-400">
                        {rowNum}
                      </td>

                      {/* Execution & Order */}
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                          <span>{item.executionRefNo}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.executionRefNo, `exe_${item.id}`)}
                            className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                            title="Copy Ref"
                          >
                            {copiedKey === `exe_${item.id}` ? (
                              <Check size={12} className="text-emerald-600" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          Order: {item.clientOrderNo || item.orderRefNo}
                        </div>
                        {item.packRefNo && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            Pack: {item.packRefNo}
                          </div>
                        )}
                      </td>

                      {/* Marketplace Channel Badge */}
                      <td className="py-3.5 px-4">
                        {isAmazon ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 font-black text-[11px] border border-amber-300 dark:border-amber-800">
                            <Store size={12} className="text-amber-600" />
                            <span>AMAZON MCF</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 font-black text-[11px] border border-blue-300 dark:border-blue-800">
                            <Store size={12} className="text-blue-600" />
                            <span>FLIPKART DIRECT</span>
                          </span>
                        )}
                      </td>

                      {/* Product */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-slate-800 dark:text-slate-200 truncate" title={item.productName || ''}>
                          {item.productName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {item.productCode} • Qty: <strong>{item.quantity}</strong>
                        </div>
                      </td>

                      {/* Customer & Location */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          <User size={12} className="text-slate-400" />
                          <span>{item.customerName || 'N/A'}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin size={11} className="text-slate-400" />
                          <span>{item.city}, {item.state} ({item.pincode})</span>
                        </div>
                        {item.mobile && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            Ph: {item.mobile}
                          </div>
                        )}
                      </td>

                      {/* Tracking / State */}
                      <td className="py-3.5 px-4 text-center">
                        {item.executionStatus === 7 ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 font-bold text-[11px] border border-emerald-200">
                              <CheckCircle2 size={11} />
                              <span>DELIVERED</span>
                            </span>
                            <div className="font-mono text-[11px] text-slate-500">
                              {item.externalCourierName}: {item.awbNumber}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 font-bold text-[11px] border border-indigo-200">
                              <Truck size={11} />
                              <span>IN-TRANSIT</span>
                            </span>
                            <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                              {item.externalCourierName || 'Courier'}: {item.awbNumber || 'Assigned'}
                            </div>
                            {item.awbAssignDate && (
                              <div className="text-[10px] text-slate-400">
                                Dispatched: {item.awbAssignDate}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Row Actions */}
                      <td className="py-3.5 px-4 text-center">
                        {item.executionStatus === 5 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrder(item);
                              setShowDeliveredModal(true);
                            }}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs mx-auto"
                            title="Confirm delivery of marketplace order"
                          >
                            <CheckCircle2 size={13} />
                            <span>Mark Delivered</span>
                          </button>
                        )}
                        {item.executionStatus === 7 && (
                          <span className="text-[11px] text-slate-400 font-medium">
                            Delivered on {item.deliveryDate || 'N/A'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        {filteredOrders.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/50 dark:bg-slate-800 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
            <div>
              Showing {(currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, filteredOrders.length)} of {filteredOrders.length} records
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Page {currentPage} of {Math.ceil(filteredOrders.length / pageSize) || 1}
              </span>
              <button
                type="button"
                disabled={currentPage >= Math.ceil(filteredOrders.length / pageSize)}
                onClick={() => setCurrentPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <MarkMarketplaceOrderModal
        isOpen={showMarkModal}
        onClose={() => setShowMarkModal(false)}
        onSuccess={loadOrders}
      />

      <MarkDeliveredModal
        isOpen={showDeliveredModal}
        onClose={() => setShowDeliveredModal(false)}
        onSuccess={loadOrders}
        executionId={selectedOrder?.executionId}
        executionRefNo={selectedOrder?.executionRefNo}
        awbNumber={selectedOrder?.awbNumber}
      />
    </div>
  );
};
