'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Filter,
  RefreshCw,
  Building2,
  Calendar,
  FileCheck2,
  Edit,
  ExternalLink,
  ChevronDown,
  X,
  Loader2,
  Check,
  Copy,
  Hash,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { orderEditService } from '@/services/orderEdit.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { EditOrderModal } from './EditOrderModal';

export const SingleOrderEditTab: React.FC = () => {
  // Filter States matching OrderDetails.php
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [sourceOrderNo, setSourceOrderNo] = useState<string>('');
  const [orderRefNo, setOrderRefNo] = useState<string>('');
  const [quickRefInput, setQuickRefInput] = useState<string>('');

  // Clients List for Dropdown
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);

  // Table & Data States
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);

  // Copy indicator
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // Fetch active clients
  useEffect(() => {
    const fetchClients = async () => {
      setLoadingClients(true);
      try {
        const clientData = await singleOrderService.getClients();
        setClients(clientData || []);
      } catch (err) {
        console.warn('Failed to load clients list:', err);
      } finally {
        setLoadingClients(false);
      }
    };
    fetchClients();
  }, []);

  // Fetch orders matching search criteria
  const handleSearch = useCallback(
    async (forcedRef?: string) => {
      const targetRef = forcedRef !== undefined ? forcedRef.trim() : orderRefNo.trim();
      const targetSource = sourceOrderNo.trim();

      if (!targetRef && !targetSource) {
        toast.error('Please enter an Order Ref No or Source Order No to search');
        return;
      }

      setLoading(true);
      setHasSearched(true);
      try {
        const res = await orderEditService.searchOrders({
          clientId: selectedClientId,
          clientOrderNo: targetSource || undefined,
          orderRefNo: targetRef || undefined,
          page: currentPage - 1,
          size: pageSize,
        });

        // Format items to ensure legacy fields and delivery address are preserved
        const mapped = (res.items || []).map((item, idx) => ({
          ...item,
          id: item.id || item.parentOrderId || item.parent_order_id || item.executionId || `ord_${idx}`,
          parentOrderId: item.parentOrderId || item.parent_order_id || undefined,
          parent_order_id: item.parent_order_id || item.parentOrderId || undefined,
          childOrderId: item.childOrderId || item.child_order_id || undefined,
          child_order_id: item.child_order_id || item.childOrderId || undefined,
          executionId: item.executionId || item.execution_id || undefined,
          addressLine1: item.addressLine1 || item.shipment_address_line1 || item.address_line1 || '',
          addressLine2: item.addressLine2 || item.shipment_address_line2 || item.address_line2 || '',
          addressLine3: item.addressLine3 || item.shipment_address_line3 || item.address_line3 || '',
          addressLine4: item.addressLine4 || item.shipment_address_line4 || item.address_line4 || '',
          shipment_address_line1: item.shipment_address_line1 || item.addressLine1 || '',
          shipment_address_line2: item.shipment_address_line2 || item.addressLine2 || '',
          shipment_address_line3: item.shipment_address_line3 || item.addressLine3 || '',
          shipment_address_line4: item.shipment_address_line4 || item.addressLine4 || '',
          city: item.city || item.vorSTAddCity || '',
          state: item.state || item.vorSTAddState || '',
          pincode: item.pincode || item.zip || item.vorSTAddPin || '',
          vmcCltName: item.clientName || item.vmcCltName || 'Client',
          vorCONum: item.clientOrderNo || item.sourceOrderNo || item.vorCONum || 'N/A',
          vorOrdRefNo: item.orderRefNo || item.executionRefNo || item.vorOrdRefNo || `REF-${item.id || idx}`,
          vorCreatedDate:
            item.orderDate ||
            item.orderDateTime ||
            item.vorCreatedDate ||
            new Date().toISOString().slice(0, 10),
          vorCFName:
            item.customerName ||
            item.CustName ||
            item.vorCFName ||
            item.person_to_deliver ||
            `${item.customerFirstName || ''} ${item.customerLastName || ''}`.trim() ||
            'Customer',
          vorSTCMobNo: item.mobile || item.CustNo || item.vorSTCMobNo || '',
          vorSTEmailAdd: item.email || item.vorSTEmailAdd || '',
          orderStatusName:
            item.orderStatusName ||
            item.executionStatusName ||
            (item.orderStatus === 2 ? 'ACCEPTED' : 'PENDING'),
        }));

        // Defensive filter: strictly ensure only matching records are shown if user searched by ref or source order no
        let finalOrders = mapped;
        if (targetRef) {
          const q = targetRef.toLowerCase();
          finalOrders = finalOrders.filter((item) => {
            const oRef = String(item.vorOrdRefNo || item.orderRefNo || item.executionRefNo || '').toLowerCase();
            const cNo = String(item.vorCONum || item.clientOrderNo || '').toLowerCase();
            const id = String(item.id || item.parentOrderId || item.executionId || '');
            return oRef.includes(q) || cNo.includes(q) || id.includes(q);
          });
        }
        if (targetSource) {
          const q = targetSource.toLowerCase();
          finalOrders = finalOrders.filter((item) => {
            const cNo = String(item.vorCONum || item.clientOrderNo || '').toLowerCase();
            return cNo.includes(q);
          });
        }

        setOrders(finalOrders);
        if (finalOrders.length === 0) {
          toast.info(`No order found matching "${targetRef || targetSource}"`);
        } else {
          toast.success(`Found ${finalOrders.length} matching order${finalOrders.length > 1 ? 's' : ''}`);
        }
      } catch (err: any) {
        console.error('Failed to search orders:', err);
        toast.error('Search query failed. Please verify reference number.');
      } finally {
        setLoading(false);
      }
    },
    [selectedClientId, sourceOrderNo, orderRefNo, currentPage, pageSize]
  );

  // Quick helper to fill a sample ID and trigger search
  const handleQuickSampleClick = (sampleId: string) => {
    setOrderRefNo(sampleId);
    handleSearch(sampleId);
  };

  // Quick Fetch directly by any identifier
  const handleQuickLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickRefInput.trim();
    if (!clean) {
      toast.error('Please enter an Order Ref No or Source Order No');
      return;
    }

    setOrderRefNo(clean);
    handleSearch(clean);
  };

  const handleOpenEdit = (orderItem: any) => {
    setSelectedOrder(orderItem);
    setIsEditModalOpen(true);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRef(text);
    setTimeout(() => setCopiedRef(null), 1500);
    toast.success('Copied to clipboard');
  };

  const handleResetFilters = () => {
    setSelectedClientId('ALL');
    setSourceOrderNo('');
    setOrderRefNo('');
    setQuickRefInput('');
    setOrders([]);
    setHasSearched(false);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Search Bar matching OrderDetails.php layout */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center font-bold">
              <Filter size={16} />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Search & Filter Orders
              </h4>
              <p className="text-[11px] text-slate-400 font-medium">
                Filter orders by client source, source order number, or system order reference
              </p>
            </div>
          </div>

          {/* Quick Direct Lookup Bar */}
          <form onSubmit={handleQuickLookup} className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Hash className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={quickRefInput}
                onChange={(e) => setQuickRefInput(e.target.value)}
                placeholder="Direct Lookup by Ref No / ID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-slate-800 dark:text-slate-200"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !quickRefInput.trim()}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
            >
              <Search size={13} />
              <span>Fetch & Edit</span>
            </button>
          </form>
        </div>

        {/* 3 Main Search Fields matching OrderDetails.php: CltName, SourceOdrNo, OrderRefNo */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCurrentPage(1);
            handleSearch();
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          {/* Order Source / Client (CltName) */}
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Order Source (Client)
            </label>
            <div className="relative">
              <select
                value={selectedClientId}
                onChange={(e) => {
                  setSelectedClientId(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-800 dark:text-slate-200 cursor-pointer appearance-none"
              >
                <option value="ALL">All Clients ({clients.length})</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.clientName} {c.clientCode ? `(${c.clientCode})` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-3 top-3 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Source Order No (SourceOdrNo / vorCONum) */}
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Source Order No
            </label>
            <input
              type="text"
              value={sourceOrderNo}
              onChange={(e) => setSourceOrderNo(e.target.value)}
              placeholder="e.g. ORD-2026-1001"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Order Ref No (OrderRefNo / vorOrdRefNo) */}
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Order Ref No
            </label>
            <input
              type="text"
              value={orderRefNo}
              onChange={(e) => setOrderRefNo(e.target.value)}
              placeholder="e.g. ZK07371088-165010287-P1"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono font-medium text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Action Buttons: Search & Reset */}
          <div className="sm:col-span-2 flex items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <Search size={14} />
              <span>Search</span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              title="Reset Filters"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </form>
      </div>

      {/* Orders Table matching OrderDetails.php */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        
        {/* Table Top Toolbar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-xs text-slate-900 dark:text-white">
              Order Results
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              {orders.length} orders
            </span>
          </div>

          {loading && (
            <span className="text-xs text-slate-400 flex items-center gap-2">
              <Loader2 size={13} className="animate-spin text-blue-600" />
              Loading order records...
            </span>
          )}
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Source Name</th>
                <th className="py-3 px-4">Source Order No</th>
                <th className="py-3 px-4">Order Ref No</th>
                <th className="py-3 px-4">Ordered Date</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Contact Number</th>
                <th className="py-3 px-4">Email ID</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {orders.length > 0 ? (
                orders.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                  >
                    {/* Source Name (vmcCltName) */}
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.vmcCltName}
                    </td>

                    {/* Source Order No (vorCONum) */}
                    <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.vorCONum}
                    </td>

                    {/* Order Ref No (vorOrdRefNo) */}
                    <td className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{row.vorOrdRefNo}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(row.vorOrdRefNo)}
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 transition-opacity cursor-pointer"
                          title="Copy reference"
                        >
                          {copiedRef === row.vorOrdRefNo ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </td>

                    {/* Ordered Date (vorCreatedDate) */}
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {row.vorCreatedDate}
                    </td>

                    {/* Customer Name (vorCFName) */}
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.vorCFName}
                    </td>

                    {/* Contact Number (vorSTCMobNo) */}
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {row.vorSTCMobNo || '-'}
                    </td>

                    {/* Email ID (vorSTEmailAdd) */}
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 max-w-[180px] truncate" title={row.vorSTEmailAdd}>
                      {row.vorSTEmailAdd || '-'}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        {row.orderStatusName || 'ACTIVE'}
                      </span>
                    </td>

                    {/* Action Button matching OrderDetails.php */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(row)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs transition-all shadow-xs cursor-pointer"
                      >
                        <Edit size={13} />
                        <span>Action</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    {!hasSearched ? (
                      <div className="flex flex-col items-center justify-center gap-3 max-w-lg mx-auto">
                        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shadow-xs">
                          <Search size={22} />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                            Search Order with Order Reference Number
                          </h4>
                          <p className="text-xs text-slate-400 mt-1">
                            Orders are not listed by default. Please enter an <strong>Order Ref No</strong> (e.g.{' '}
                            <span className="font-mono text-blue-600 dark:text-blue-400">
                              ZK07371088-165010287-P1
                            </span>
                            ) or <strong>Source Order No</strong> above and click Search.
                          </p>
                        </div>

                        {/* Quick sample buttons for fast testing */}
                        <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block w-full mb-1">
                            Quick Sample References:
                          </span>
                          {[
                            'ZK07371088-165010287-P1',
                            'ZK07371105-165010286-P1',
                            'ZK07371090-165010288-P1',
                            'ZK07371100-165010290-P1',
                          ].map((sId) => (
                            <button
                              key={sId}
                              type="button"
                              onClick={() => handleQuickSampleClick(sId)}
                              className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 hover:text-blue-600 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                            >
                              + {sId}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto">
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center shadow-xs">
                          <AlertCircle size={22} />
                        </div>
                        <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                          No Orders Found
                        </h4>
                        <p className="text-xs text-slate-400">
                          No order matched your search criteria. Please verify the <strong>Order Ref No</strong> or{' '}
                          <strong>Source Order No</strong> and try again.
                        </p>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {orders.length > 0 && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Showing {orders.length} order records
            </span>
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
                Page {currentPage}
              </span>
              <button
                type="button"
                disabled={orders.length < pageSize}
                onClick={() => setCurrentPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Order Modal */}
      <EditOrderModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSuccess={handleSearch}
        order={selectedOrder}
      />
    </div>
  );
};
