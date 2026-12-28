'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  DollarSign,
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
  TrendingUp,
  Truck,
  Percent,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import { pricingService, ProductCostItem, UpdateProductCostPayload } from '@/services/pricing.service';

const PER_PAGE_OPTIONS = [10, 20, 50, 100];
const AVAILABLE_TEMPLATE_FIELDS = [
  'Cost Price',
  'MRP',
  'Default Courier Price',
  'Base Product Name',
  'HSN Code',
  'Tax Percentage',
];

export default function ProductCostCatalogClient() {
  const [products, setProducts] = useState<ProductCostItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Filters
  const [searchSku, setSearchSku] = useState<string>('');
  const [searchName, setSearchName] = useState<string>('');
  const [minCost, setMinCost] = useState<string>('');
  const [maxCost, setMaxCost] = useState<string>('');

  // Pagination
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(20);

  // Modals
  const [editItem, setEditItem] = useState<ProductCostItem | null>(null);
  const [editFormData, setEditFormData] = useState<UpdateProductCostPayload>({});
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState<boolean>(false);
  const [selectedFields, setSelectedFields] = useState<string[]>(['Cost Price', 'MRP', 'Default Courier Price']);
  const [templateSkus, setTemplateSkus] = useState<string>('');
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState<boolean>(false);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadResults, setUploadResults] = useState<any[] | null>(null);

  // Fetch products
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pricingService.getProducts({
        page,
        sizeParam: pageSize,
        sku: searchSku.trim() || undefined,
        name: searchName.trim() || undefined,
        minCostPrice: minCost ? parseFloat(minCost) : undefined,
        maxCostPrice: maxCost ? parseFloat(maxCost) : undefined,
      });
      setProducts(res.items);
      setTotalCount(res.totalCount);
    } catch (err: any) {
      console.error('Failed to fetch products:', err);
      toast.error('Failed to load product catalog');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchSku, searchName, minCost, maxCost]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    fetchProducts();
  };

  const handleClearFilters = () => {
    setSearchSku('');
    setSearchName('');
    setMinCost('');
    setMaxCost('');
    setPage(0);
  };

  // Metrics calculation
  const metrics = useMemo(() => {
    if (!products.length) return { avgCost: 0, avgMrp: 0, avgCourier: 0, avgMargin: 0 };
    const validCosts = products.filter((p) => p.costPrice > 0);
    const totalCost = validCosts.reduce((acc, p) => acc + (p.costPrice || 0), 0);
    const avgCost = validCosts.length ? totalCost / validCosts.length : 0;

    const validMrp = products.filter((p) => p.mrp > 0);
    const totalMrp = validMrp.reduce((acc, p) => acc + (p.mrp || 0), 0);
    const avgMrp = validMrp.length ? totalMrp / validMrp.length : 0;

    const validCourier = products.filter((p) => p.defaultCourierPrice > 0);
    const totalCourier = validCourier.reduce((acc, p) => acc + (p.defaultCourierPrice || 0), 0);
    const avgCourier = validCourier.length ? totalCourier / validCourier.length : 0;

    const avgMargin = avgMrp > 0 ? ((avgMrp - avgCost) / avgMrp) * 100 : 0;

    return { avgCost, avgMrp, avgCourier, avgMargin };
  }, [products]);

  // Edit Single Item handlers
  const handleOpenEdit = (item: ProductCostItem) => {
    setEditItem(item);
    setEditFormData({
      baseProductName: item.baseProductName,
      mrp: item.mrp,
      costPrice: item.costPrice,
      defaultCourierPrice: item.defaultCourierPrice,
    });
  };

  const handleSaveEdit = async () => {
    if (!editItem) return;
    setIsUpdating(true);
    try {
      await pricingService.updateProductCostPrice(editItem.defaultSku || editItem.id, editFormData);
      toast.success(`Updated cost price for ${editItem.defaultSku}`);
      setEditItem(null);
      fetchProducts();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to update product cost');
    } finally {
      setIsUpdating(false);
    }
  };

  // Download Template Handler
  const handleDownloadTemplate = async () => {
    if (selectedFields.length === 0) {
      toast.error('Please select at least one field to export in the template');
      return;
    }
    setIsDownloadingTemplate(true);
    const toastId = toast.loading('Generating dynamic cost edit template...');
    try {
      const skusList = templateSkus
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await pricingService.downloadProductCostTemplate({
        fields: selectedFields,
        skus: skusList.length ? skusList : products.slice(0, 50).map((p) => p.defaultSku).filter(Boolean),
      });
      toast.success('Template downloaded successfully!', { id: toastId });
      setIsTemplateModalOpen(false);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to generate template', { id: toastId });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  // Upload Spreadsheet Handler
  const handleUploadSpreadsheet = async () => {
    if (!uploadFile) {
      toast.error('Please choose an Excel file to upload');
      return;
    }
    setIsUploading(true);
    const toastId = toast.loading('Uploading and applying cost revisions...');
    try {
      const results = await pricingService.uploadProductCostFile(uploadFile);
      setUploadResults(results);
      toast.success('Bulk cost revisions processed successfully!', { id: toastId });
      fetchProducts();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to process cost revisions upload', { id: toastId });
    } finally {
      setIsUploading(false);
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-4">
      {/* Filter and Action Bar (With Inline Summary Statistics) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-blue-600 dark:text-blue-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Cost Catalog
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Catalog SKUs:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalCount.toLocaleString()}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <DollarSign size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Cost Price:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                ₹{metrics.avgCost.toFixed(2)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <TrendingUp size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg MRP:</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                ₹{metrics.avgMrp.toFixed(2)}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <Percent size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Margin:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {metrics.avgMargin.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-center gap-2.5">
          {/* SKU search */}
          <div className="relative flex-1 min-w-[160px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search SKU Code..."
              value={searchSku}
              onChange={(e) => setSearchSku(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Name search */}
          <div className="relative flex-1 min-w-[180px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search Product Name..."
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Min Cost */}
          <div className="w-28">
            <input
              type="number"
              placeholder="Min Cost ₹"
              value={minCost}
              onChange={(e) => setMinCost(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Max Cost */}
          <div className="w-28">
            <input
              type="number"
              placeholder="Max Cost ₹"
              value={maxCost}
              onChange={(e) => setMaxCost(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
            />
          </div>

          <button
            type="submit"
            className="h-9 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Filter size={13} />
            Filter
          </button>

          {(searchSku || searchName || minCost || maxCost) && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="h-9 px-3 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              Clear
            </button>
          )}

          <div className="flex-1" />

          {/* Actions */}
          <button
            type="button"
            onClick={fetchProducts}
            className="h-9 w-9 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Refresh List"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setIsTemplateModalOpen(true)}
            className="h-9 px-3 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Download size={14} className="text-blue-600 dark:text-blue-400" />
            Dynamic Template
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadFile(null);
              setUploadResults(null);
              setIsUploadModalOpen(true);
            }}
            className="h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Upload size={14} />
            Upload Cost File
          </button>
        </form>
      </div>

      {/* Product Cost Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">SKU Code</th>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-4 text-right">MRP (₹)</th>
                <th className="py-3 px-4 text-right">Master Cost Price (₹)</th>
                <th className="py-3 px-4 text-center">Gross Margin</th>
                <th className="py-3 px-4 text-right">Default Courier (₹)</th>
                <th className="py-3 px-4 text-center">HSN / Tax</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={20} className="animate-spin text-blue-600" />
                      <span>Loading product master costs...</span>
                    </div>
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Package size={28} className="text-slate-300 dark:text-slate-600" />
                      <span>No products found matching filters</span>
                    </div>
                  </td>
                </tr>
              ) : (
                products.map((item) => {
                  const marginPct =
                    item.mrp && item.costPrice
                      ? (((item.mrp - item.costPrice) / item.mrp) * 100).toFixed(1)
                      : null;

                  return (
                    <tr
                      key={item.id || item.defaultSku}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {item.defaultSku || `PROD-${item.id}`}
                      </td>
                      <td className="py-3 px-4 max-w-[240px] truncate text-slate-800 dark:text-slate-200" title={item.baseProductName}>
                        {item.baseProductName || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-700 dark:text-slate-300">
                        ₹{Number(item.mrp || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        ₹{Number(item.costPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {marginPct !== null ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              parseFloat(marginPct) >= 20
                                ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'
                                : parseFloat(marginPct) > 0
                                ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400'
                                : 'bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {marginPct}%
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                        ₹{Number(item.defaultCourierPrice || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center text-slate-500">
                        {item.hsnCode || '—'} / {item.taxPercentage ? `${item.taxPercentage}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            item.active !== false
                              ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {item.active !== false ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                          title="Edit Cost Price"
                        >
                          <Edit3 size={15} />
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
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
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
              Showing {products.length > 0 ? page * pageSize + 1 : 0} to{' '}
              {Math.min((page + 1) * pageSize, totalCount)} of {totalCount} records
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0 || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 font-medium">
              Page {page + 1} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => (p + 1 < totalPages ? p + 1 : p))}
              disabled={page + 1 >= totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL 1: Edit Single Cost Price */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Master Cost Price
                </h3>
                <p className="text-xs font-mono text-blue-600 dark:text-blue-400 mt-0.5">
                  {editItem.defaultSku}
                </p>
              </div>
              <button
                onClick={() => setEditItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  value={editFormData.baseProductName || ''}
                  onChange={(e) =>
                    setEditFormData((prev) => ({ ...prev, baseProductName: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Catalog MRP (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.mrp ?? ''}
                    onChange={(e) =>
                      setEditFormData((prev) => ({ ...prev, mrp: parseFloat(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Master Cost Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editFormData.costPrice ?? ''}
                    onChange={(e) =>
                      setEditFormData((prev) => ({
                        ...prev,
                        costPrice: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-emerald-600 dark:text-emerald-400 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Default Baseline Courier Price (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editFormData.defaultCourierPrice ?? ''}
                  onChange={(e) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      defaultCourierPrice: parseFloat(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Real-time Margin Calculation */}
              {editFormData.mrp && editFormData.costPrice ? (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Calculated Gross Margin:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                    {(
                      ((editFormData.mrp - editFormData.costPrice) / editFormData.mrp) *
                      100
                    ).toFixed(2)}
                    %
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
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
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Dynamic Template Downloader */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Download Dynamic Edit Template
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select which cost/product fields to include in your revision spreadsheet
                </p>
              </div>
              <button
                onClick={() => setIsTemplateModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-2">
                  Select Spreadsheet Columns:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {AVAILABLE_TEMPLATE_FIELDS.map((field) => {
                    const checked = selectedFields.includes(field);
                    return (
                      <label
                        key={field}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-500/40 bg-blue-50/50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFields((prev) => [...prev, field]);
                            } else {
                              setSelectedFields((prev) => prev.filter((f) => f !== field));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        {field}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Specific SKUs (optional, comma or line separated):
                </label>
                <textarea
                  rows={3}
                  placeholder="Leave blank to pre-fill active catalog SKUs..."
                  value={templateSkus}
                  onChange={(e) => setTemplateSkus(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={isDownloadingTemplate}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isDownloadingTemplate ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Download Spreadsheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Upload Cost Spreadsheet */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Upload Cost Revision Spreadsheet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Import updated Excel spreadsheet to revise master cost prices in bulk
                </p>
              </div>
              <button
                onClick={() => setIsUploadModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-2xl p-6 text-center transition-colors">
                <input
                  type="file"
                  id="cost-upload-input"
                  accept=".xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setUploadFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="cost-upload-input"
                  className="cursor-pointer flex flex-col items-center justify-center gap-2"
                >
                  <FileSpreadsheet size={36} className="text-emerald-600 dark:text-emerald-400" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    {uploadFile ? uploadFile.name : 'Click or drop .xlsx spreadsheet here'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Supports official dynamic edit template format
                  </p>
                </label>
              </div>

              {uploadResults && (
                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 max-h-40 overflow-y-auto space-y-1">
                  <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">Upload Results:</p>
                  {uploadResults.map((r, i) => (
                    <div key={i} className="text-[11px] flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>Row {r.rowNumber || i + 1}: {r.sku || r.productCode || 'Item'}</span>
                      <span className={r.success !== false ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {r.success !== false ? 'Updated' : (r.errorMessage || 'Failed')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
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
                Process Upload
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
