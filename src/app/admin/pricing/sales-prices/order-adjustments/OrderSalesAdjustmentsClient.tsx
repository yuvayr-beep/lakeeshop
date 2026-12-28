'use client';
import React, { useState } from 'react';
import {
  Search,
  RefreshCw,
  Download,
  Upload,
  Edit3,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Package,
  DollarSign,
  TrendingUp,
  Percent,
  Receipt,
  ShoppingCart,
  Layers,
  ArrowRight,
  ShieldCheck,
  Calculator,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  pricingService,
  OrderChildOrderItem,
  ChildOrderUpdateRequest,
} from '@/services/pricing.service';

const DYNAMIC_ORDER_FIELDS = [
  'Client Unit Price',
  'Client Unit Courier Price',
  'Lakee Unit Price',
  'Lakee Unit Courier Price',
  'Commission Percentage',
  'Predefined Cost',
  'Quantity',
  'Tax Percentage',
];

export default function OrderSalesAdjustmentsClient() {
  const [orderQuery, setOrderQuery] = useState<string>('');
  const [activeOrderId, setActiveOrderId] = useState<string>('');
  const [childOrders, setChildOrders] = useState<OrderChildOrderItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  // Edit Line Item Modal
  const [editingItem, setEditingItem] = useState<OrderChildOrderItem | null>(null);
  const [editFormData, setEditFormData] = useState<ChildOrderUpdateRequest>({});
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  // Bulk Edit Modal
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);
  const [selectedFields, setSelectedFields] = useState<string[]>([
    'Client Unit Price',
    'Client Unit Courier Price',
    'Lakee Unit Price',
    'Lakee Unit Courier Price',
    'Commission Percentage',
  ]);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState<boolean>(false);

  // Search Parent Order Lines
  const handleSearchOrder = async (targetId?: string) => {
    const idToSearch = (targetId || orderQuery).trim();
    if (!idToSearch) {
      toast.error('Please enter a Parent Order ID or Reference');
      return;
    }

    setLoading(true);
    setHasSearched(true);
    setActiveOrderId(idToSearch);

    try {
      const items = await pricingService.getOrderChildOrders(idToSearch);
      setChildOrders(items);
      if (items.length === 0) {
        toast.info(`No order line items found for Parent Order ID: ${idToSearch}`);
      } else {
        toast.success(`Loaded ${items.length} order lines for Order #${idToSearch}`);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(`Failed to load order lines for Order #${idToSearch}`);
      setChildOrders([]);
    } finally {
      setLoading(false);
    }
  };

  // Order Aggregate Summary
  const orderSummary = React.useMemo(() => {
    const totalLines = childOrders.length;
    const totalQty = childOrders.reduce((acc, c) => acc + (c.quantity || 1), 0);
    const totalTaxable = childOrders.reduce((acc, c) => acc + (c.taxableAmount || 0), 0);
    const totalTax = childOrders.reduce((acc, c) => acc + (c.taxAmount || 0), 0);
    const grandTotal = childOrders.reduce(
      (acc, c) => acc + (c.totalAmount || (c.clientUnitPrice || 0) * (c.quantity || 1)),
      0
    );
    const clientName = childOrders[0]?.clientName || (childOrders[0]?.clientId ? `Client #${childOrders[0].clientId}` : '—');

    return { totalLines, totalQty, totalTaxable, totalTax, grandTotal, clientName };
  }, [childOrders]);

  // Open Edit Line Modal
  const handleOpenEdit = (item: OrderChildOrderItem) => {
    setEditingItem(item);
    setEditFormData({
      parentOrderId: item.parentOrderId,
      clientId: item.clientId,
      productId: item.productId,
      productCode: item.productCode || item.childOrderRefNo,
      productName: item.productName,
      quantity: item.quantity || 1,
      clientUnitPrice: item.clientUnitPrice || 0,
      clientUnitCourierPrice: item.clientUnitCourierPrice || 0,
      lakeeUnitPrice: item.lakeeUnitPrice || 0,
      lakeeUnitCourierPrice: item.lakeeUnitCourierPrice || 0,
      commissionPercentage: item.commissionPercentage || 0,
      taxableAmount: item.taxableAmount || 0,
      taxAmount: item.taxAmount || 0,
      totalAmount: item.totalAmount || 0,
      hsnCode: item.hsnCode || '',
      taxPercentage: item.taxPercentage || 18,
      predefinedCost: item.predefinedCost || 0,
    });
  };

  // Live Recalculate Tax & Total when unit price or qty or tax % changes
  const handlePriceRecalculate = (updates: Partial<ChildOrderUpdateRequest>) => {
    setEditFormData((prev) => {
      const merged = { ...prev, ...updates };
      const qty = merged.quantity || 1;
      const clientUnit = merged.clientUnitPrice || 0;
      const clientCourier = merged.clientUnitCourierPrice || 0;
      const taxPct = merged.taxPercentage || 18;

      const lineTotal = (clientUnit + clientCourier) * qty;
      const taxable = lineTotal / (1 + taxPct / 100);
      const tax = lineTotal - taxable;

      // commission auto calc if lakee unit changed or client unit changed
      const lakeeUnit = merged.lakeeUnitPrice || 0;
      let commission = merged.commissionPercentage || 0;
      if (clientUnit > 0 && lakeeUnit > 0 && updates.clientUnitPrice !== undefined) {
        commission = parseFloat((((clientUnit - lakeeUnit) / clientUnit) * 100).toFixed(2));
      }

      return {
        ...merged,
        commissionPercentage: commission,
        totalAmount: parseFloat(lineTotal.toFixed(2)),
        taxableAmount: parseFloat(taxable.toFixed(2)),
        taxAmount: parseFloat(tax.toFixed(2)),
      };
    });
  };

  // Save Single Order Line Edit
  const handleSaveEdit = async () => {
    const childId = editingItem?.childOrderId || editingItem?.id;
    if (!childId) {
      toast.error('Invalid Child Order ID');
      return;
    }
    setIsUpdating(true);
    try {
      await pricingService.updateOrderChildOrder(childId, editFormData);
      toast.success('Order line sales pricing updated and taxes recalculated!');
      setEditingItem(null);
      handleSearchOrder(activeOrderId);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to update order sales price');
    } finally {
      setIsUpdating(false);
    }
  };

  // Download Bulk Order Edit Template
  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    const toastId = toast.loading('Generating dynamic order edit spreadsheet...');
    try {
      const refNos = childOrders
        .map((c) => c.childOrderRefNo || String(c.childOrderId || c.id))
        .filter(Boolean);

      await pricingService.downloadOrderEditTemplate({
        fields: selectedFields,
        childOrderRefNos: refNos.length ? refNos : undefined,
      });
      toast.success('Order edit template downloaded!', { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to download template', { id: toastId });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  // Upload Bulk Order Edit Spreadsheet
  const handleUploadSpreadsheet = async () => {
    if (!uploadFile) {
      toast.error('Please choose an Excel file to upload');
      return;
    }
    setIsUploading(true);
    const toastId = toast.loading('Uploading and recalculating order pricing...');
    try {
      await pricingService.uploadOrderEditFile(uploadFile);
      toast.success('Bulk order sales prices revised and recalculated!', { id: toastId });
      setIsBulkModalOpen(false);
      setUploadFile(null);
      if (activeOrderId) {
        handleSearchOrder(activeOrderId);
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to process bulk order edits', { id: toastId });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* Search Order Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Enter Parent Order ID (e.g. 12054, 165009916)..."
            value={orderQuery}
            onChange={(e) => setOrderQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearchOrder();
              }
            }}
            className="w-full h-10 pl-10 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 font-medium"
          />
        </div>

        <button
          type="button"
          onClick={() => handleSearchOrder()}
          disabled={loading || !orderQuery.trim()}
          className="h-10 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          {loading ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
          Fetch Order Lines
        </button>

        <div className="flex-1" />

        <button
          type="button"
          onClick={() => setIsBulkModalOpen(true)}
          className="h-10 px-3.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <FileSpreadsheet size={15} className="text-emerald-600 dark:text-emerald-400" />
          Bulk Order Edit Spreadsheet
        </button>
      </div>

      {/* Order Aggregate Summary Cards (When order is loaded) */}
      {childOrders.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Parent Order Ref
            </p>
            <p className="text-lg font-bold text-blue-600 dark:text-blue-400 mt-1 font-mono">
              #{activeOrderId}
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{orderSummary.clientName}</p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Order Lines
            </p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">
              {orderSummary.totalLines} lines ({orderSummary.totalQty} items)
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Active fulfillment items</p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Taxable Value
            </p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">
              ₹{orderSummary.totalTaxable.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Base net realization</p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Combined GST Tax
            </p>
            <p className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-1">
              ₹{orderSummary.totalTax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Calculated tax share</p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/20 dark:bg-emerald-950/20 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Order Grand Total
            </p>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              ₹{orderSummary.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <p className="text-[11px] text-emerald-600/80 mt-0.5">All line items inclusive</p>
          </div>
        </div>
      )}

      {/* Order Line Items Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Line Ref No</th>
                <th className="py-3 px-4">SKU / Product</th>
                <th className="py-3 px-4 text-center">Qty</th>
                <th className="py-3 px-4 text-right">Client Unit (₹)</th>
                <th className="py-3 px-4 text-right">Client Courier (₹)</th>
                <th className="py-3 px-4 text-right">Lakee Unit (₹)</th>
                <th className="py-3 px-4 text-right">Lakee Courier (₹)</th>
                <th className="py-3 px-4 text-center">Comm %</th>
                <th className="py-3 px-4 text-right">Taxable (₹)</th>
                <th className="py-3 px-4 text-right">Tax (₹)</th>
                <th className="py-3 px-4 text-right">Line Total (₹)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-20 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={22} className="animate-spin text-blue-600" />
                      <span>Fetching order lines and commercial components...</span>
                    </div>
                  </td>
                </tr>
              ) : childOrders.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-20 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <ShoppingCart size={32} className="text-slate-300 dark:text-slate-600" />
                      <span>
                        {hasSearched
                          ? `No child line items found for Parent Order #${activeOrderId}`
                          : 'Enter a Parent Order ID above to inspect and adjust line prices'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                childOrders.map((item) => (
                  <tr
                    key={item.childOrderId || item.id || item.childOrderRefNo}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {item.childOrderRefNo || `COR-${item.childOrderId || item.id}`}
                    </td>
                    <td className="py-3 px-4 max-w-[180px]">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.productName || item.productCode}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">{item.productCode}</p>
                    </td>
                    <td className="py-3 px-4 text-center text-slate-700 dark:text-slate-300">
                      {item.quantity || 1}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                      ₹{Number(item.clientUnitPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                      ₹{Number(item.clientUnitCourierPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(item.lakeeUnitPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                      ₹{Number(item.lakeeUnitCourierPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400">
                        {Number(item.commissionPercentage || 0).toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                      ₹{Number(item.taxableAmount || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right text-amber-600 dark:text-amber-400 font-medium">
                      ₹{Number(item.taxAmount || 0).toFixed(2)}
                      {item.taxPercentage ? ` (${item.taxPercentage}%)` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(item.totalAmount || (item.clientUnitPrice || 0) * (item.quantity || 1)).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                        title="Edit Line Sales Price"
                      >
                        <Edit3 size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: Edit Single Order Line Price */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Adjust Order Line Sales Price
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Line: <span className="font-mono text-blue-600 font-bold">{editingItem.childOrderRefNo || editingItem.childOrderId}</span> • {editingItem.productName}
                </p>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editFormData.quantity ?? 1}
                    onChange={(e) =>
                      handlePriceRecalculate({ quantity: parseInt(e.target.value, 10) || 1 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Tax %
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={editFormData.taxPercentage ?? 18}
                    onChange={(e) =>
                      handlePriceRecalculate({ taxPercentage: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* 1. Client Unit Price & 3. Lakee Unit Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Client Unit Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.clientUnitPrice ?? 0}
                    onChange={(e) =>
                      handlePriceRecalculate({ clientUnitPrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Lakee Unit Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.lakeeUnitPrice ?? 0}
                    onChange={(e) =>
                      handlePriceRecalculate({ lakeeUnitPrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-bold text-emerald-600 dark:text-emerald-400"
                  />
                </div>
              </div>

              {/* 2. Client Courier & 4. Lakee Courier */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Client Courier Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.clientUnitCourierPrice ?? 0}
                    onChange={(e) =>
                      handlePriceRecalculate({
                        clientUnitCourierPrice: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Lakee Courier Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.lakeeUnitCourierPrice ?? 0}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        lakeeUnitCourierPrice: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Live Recalculation Summary Box */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Recalculated Taxable Amount:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    ₹{editFormData.taxableAmount?.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Recalculated GST ({editFormData.taxPercentage}%):</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    ₹{editFormData.taxAmount?.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-1.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200">New Line Grand Total:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                    ₹{editFormData.totalAmount?.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isUpdating}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isUpdating ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                Update & Recalculate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Bulk Dynamic Order Edit via Spreadsheet */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Bulk Order Pricing Revisions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Dynamic spreadsheet editing with automatic order tax recalculation
                </p>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Step 1: Template with selected fields */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">
                  Step 1: Choose Dynamic Columns for Template:
                </label>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-1">
                  {DYNAMIC_ORDER_FIELDS.map((f) => {
                    const checked = selectedFields.includes(f);
                    return (
                      <label
                        key={f}
                        className={`flex items-center gap-2 p-2 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-500/40 bg-blue-50/50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFields((prev) => [...prev, f]);
                            } else {
                              setSelectedFields((prev) => prev.filter((field) => field !== f));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        {f}
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  disabled={isDownloadingTemplate}
                  className="mt-2 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold"
                >
                  <Download size={13} />
                  Download Order Edit Spreadsheet (.xlsx)
                </button>
              </div>

              {/* Step 2: Upload File */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-2">
                  Step 2: Upload Revised Order Prices Spreadsheet:
                </label>
                <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-2xl p-5 text-center transition-colors">
                  <input
                    type="file"
                    id="order-price-upload-input"
                    accept=".xlsx,.xls"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setUploadFile(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="order-price-upload-input"
                    className="cursor-pointer flex flex-col items-center justify-center gap-2"
                  >
                    <FileSpreadsheet size={32} className="text-emerald-600 dark:text-emerald-400" />
                    <p className="font-semibold text-slate-700 dark:text-slate-200 text-xs">
                      {uploadFile ? uploadFile.name : 'Select or drop edited order .xlsx spreadsheet'}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      System automatically triggers tax and order summary recalculation
                    </p>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleUploadSpreadsheet}
                disabled={!uploadFile || isUploading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isUploading ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}
                Process Order Edits
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
