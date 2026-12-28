'use client';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Filter,
  Download,
  Upload,
  RefreshCw,
  Package,
  AlertCircle,
  List,
  LayoutGrid,
} from 'lucide-react';
import SplitSurfaceTable from './SplitSurfaceTable';
import SplitSurfaceGrid from './SplitSurfaceGrid';
import SplitSurfaceEditModal from './SplitSurfaceEditModal';
import SplitSurfaceFilters, { SplitSurfaceFiltersState } from './SplitSurfaceFilters';
import ProductModal from '@/app/admin/products/list/components/ProductModal';
import SplitSurfaceImportModal from './SplitSurfaceImportModal';
import SplitSurfaceExportModal from './SplitSurfaceExportModal';
import EmptyState from '@/components/ui/EmptyState';
import { Product, ProductImage } from '@/app/admin/products/list/data/mockProducts';
import axiosInstance from '@/lib/axios';
import { parseProductsNdjson } from '@/lib/productCatalogSearch';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';

type ApiProductImage = ProductImage & { priority?: number };

interface ApiProduct {
  id: number | string;
  baseProductName?: string;
  defaultSku?: string;
  categoryPath?: string;
  categoryJsonPath?: string;
  brandName?: string;
  brandId?: number | null;
  productTypeName?: string;
  productTypeId?: number | null;
  modelName?: string;
  modelNumber?: string;
  taxPercentage?: number | string | null;
  status?: boolean;
  hsnCode?: string;
  hsnId?: number | null;
  mrp?: number | null;
  costPrice?: number | null;
  preferredShipmentMode?: string | null;
  weight?: number | null;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  isCombo?: boolean;
  comboItems?: any[];
  images?: ApiProductImage[] | string | null;
  shortDescription?: string;
  longDescription?: string | null;
  longDescriptionHtml?: string | null;
  createdAt?: string;
  updatedAt?: string;
  productStatusCode?: string;
  offlineStatusCode?: string;
  isBlocked?: boolean;
  isOffline?: boolean;
  defaultCourierPrice?: number | null;
  isExternal?: boolean;
  isSplit?: boolean;
  splitQuantity?: number | null;
  surfaceQuantity?: number | null;
  eanCode?: string | null;
  variant?: string | null;
  size?: string | null;
  capacity?: string | null;
  packQuantity?: number | null;
  colorCode?: string | null;
  materialCode?: string | null;
  gender?: string | null;
  patternFinishCode?: string | null;
  editionCode?: string | null;
  warrantyCode?: string | null;
  handlingCode?: string | null;
}

const getCategoryLeaf = (categoryPath?: string) => {
  if (!categoryPath) return '-';
  const parts = categoryPath
    .split('>')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts[parts.length - 1] || categoryPath;
};

const normalizeImages = (images: ApiProduct['images']): ProductImage[] => {
  if (!images) return [];
  if (typeof images === 'string') return [{ url: images, alt: 'Product image' }];
  return [...images]
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
    .filter((image) => Boolean(image.url))
    .map((image) => ({ url: image.url, alt: image.alt || 'Product image' }));
};

const toProduct = (product: ApiProduct): Product => {
  const length = product.length ?? 0;
  const width = product.width ?? 0;
  const height = product.height ?? 0;

  return {
    id: String(product.id),
    sku: product.defaultSku || '-',
    name: product.baseProductName || '-',
    category: getCategoryLeaf(product.categoryPath),
    brand: product.brandName || '-',
    manufacturer: product.brandName || '-',
    productTypeName: product.productTypeName || '-',
    modelName: product.modelName || '-',
    modelNumber: product.modelNumber || '-',
    taxSlab:
      product.taxPercentage !== null && product.taxPercentage !== undefined
        ? `${product.taxPercentage}%`
        : '-',
    status: product.status ? 'active' : 'inactive',
    productStatusCode:
      product.productStatusCode || (product as any).product_status_code || 'TEMP_BLOCKED',
    offlineStatusCode:
      product.offlineStatusCode || (product as any).offline_status_code || 'OFFLINE',
    defaultCourierPrice: product.defaultCourierPrice ?? 0,
    uom: '',
    hsnCode: product.hsnCode || '-',
    unitPrice: Number(product.costPrice ?? 0),
    mrp: Number(product.mrp ?? 0),
    stockQty: 0,
    shipMode: product.preferredShipmentMode || '-',
    weight:
      product.weight !== null && product.weight !== undefined ? `${product.weight}` : undefined,
    dimensions: length || width || height ? `${length}x${width}x${height}` : undefined,
    description: product.shortDescription,
    isCombo: Boolean(product.isCombo),
    images: normalizeImages(product.images),
    createdAt: product.createdAt || '',
    updatedAt: product.updatedAt || '',
    isSplit: Boolean(product.isSplit),
    splitQuantity:
      product.splitQuantity !== null && product.splitQuantity !== undefined
        ? Number(product.splitQuantity)
        : null,
    surfaceQuantity:
      product.surfaceQuantity !== null && product.surfaceQuantity !== undefined
        ? Number(product.surfaceQuantity)
        : 1,
  };
};

const parseNdjson = (raw: unknown): any[] => parseProductsNdjson(raw);

const isSkuLikeQuery = (value: string): boolean =>
  /^[A-Z0-9-]+$/i.test(value) && value.includes('-');

const applyClientFilters = (list: ApiProduct[], filters: SplitSurfaceFiltersState): ApiProduct[] =>
  list.filter((p) => {
    if (
      filters.categoryCode &&
      p.categoryPath &&
      !p.categoryPath.toLowerCase().includes(filters.categoryCode.toLowerCase())
    ) {
      return false;
    }
    if (filters.brand && p.brandName !== filters.brand) return false;
    if (filters.productType && p.productTypeName !== filters.productType) return false;
    if (filters.isSplit !== '' && Boolean(p.isSplit) !== (filters.isSplit === 'true')) return false;
    return true;
  });

const fetchProductData = async (
  search: string,
  filters: SplitSurfaceFiltersState,
  signal?: AbortSignal
): Promise<ApiProduct[]> => {
  const q = search.trim();
  const buildFilterParams = () => {
    const params = new URLSearchParams();
    if (filters.categoryCode) params.append('sku', filters.categoryCode);
    if (filters.brand) params.append('brand', filters.brand);
    if (filters.productType) params.append('productType', filters.productType);
    if (filters.isSplit !== '') params.append('isSplit', filters.isSplit);
    return params;
  };

  if (!q) {
    const params = buildFilterParams();
    const queryString = params.toString();
    const url = `/prod/products?${queryString ? `${queryString}&` : ''}_t=${Date.now()}`;

    const response = await axiosInstance.get<string>(url, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
      signal,
    });
    return parseNdjson(response.data) as ApiProduct[];
  }

  let skuParts: string[] = [];
  let isBulkSkuSearch = false;

  if (q.includes(',') || q.includes(';') || q.includes('\n') || q.includes('\r')) {
    skuParts = q
      .split(/[,\n\r;]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    isBulkSkuSearch = skuParts.length > 0;
  } else {
    const spaceParts = q
      .split(/\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const isAllSkus =
      spaceParts.length > 1 &&
      spaceParts.every((p) => /^[A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+$/i.test(p));
    if (isAllSkus) {
      skuParts = spaceParts;
      isBulkSkuSearch = true;
    }
  }

  let rawList: ApiProduct[] = [];
  if (isBulkSkuSearch) {
    try {
      const response = await axiosInstance.post<string>(
        `/prod/products/bulk?_t=${Date.now()}`,
        skuParts,
        {
          headers: {
            Accept: 'application/x-ndjson, application/json, */*',
            'Content-Type': 'application/json',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          responseType: 'text',
          transformResponse: [(data) => data],
          signal,
        }
      );
      rawList = parseNdjson(response.data) as ApiProduct[];
    } catch (bulkErr: any) {
      if (bulkErr?.code === 'ERR_CANCELED' || signal?.aborted) throw bulkErr;
      const response = await axiosInstance.post<string>(
        `/prod/products/by-skus?_t=${Date.now()}`,
        { skus: skuParts },
        {
          headers: {
            Accept: 'application/json, application/x-ndjson, */*',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          responseType: 'text',
          transformResponse: [(data) => data],
          signal,
        }
      );
      rawList = parseNdjson(response.data) as ApiProduct[];
    }
  } else {
    try {
      const response = await axiosInstance.get<string>(
        `/prod/products/search?q=${encodeURIComponent(q)}&_t=${Date.now()}`,
        {
          headers: {
            Accept: 'application/json, application/x-ndjson, */*',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          responseType: 'text',
          transformResponse: [(data) => data],
          signal,
        }
      );
      rawList = parseNdjson(response.data) as ApiProduct[];
    } catch (searchErr: any) {
      if (searchErr?.code === 'ERR_CANCELED' || signal?.aborted) throw searchErr;
      const params = buildFilterParams();
      if (isSkuLikeQuery(q)) {
        if (!filters.categoryCode) {
          params.append('sku', q);
        }
      } else {
        params.append('name', q);
      }
      const fallbackRes = await axiosInstance.get<string>(
        `/prod/products?${params.toString()}&_t=${Date.now()}`,
        {
          headers: {
            Accept: 'application/x-ndjson, application/json, */*',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          responseType: 'text',
          transformResponse: [(data) => data],
          signal,
        }
      );
      rawList = parseNdjson(fallbackRes.data) as ApiProduct[];
      if (isSkuLikeQuery(q) && filters.categoryCode) {
        const qLower = q.toLowerCase();
        rawList = rawList.filter((p) => (p.defaultSku || '').toLowerCase().includes(qLower));
      }
    }
  }

  return applyClientFilters(rawList, filters);
};

const initialFilters: SplitSurfaceFiltersState = {
  categoryCode: '',
  brand: '',
  productType: '',
  isSplit: '',
};

export default function SplitSurfaceManagementClient() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(initialFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortCol, setSortCol] = useState<keyof Product>('sku');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  // Filter option data
  const [brands, setBrands] = useState<any[]>([]);
  const [productTypes, setProductTypes] = useState<any[]>([]);
  const [flatCategories, setFlatCategories] = useState<any[]>([]);
  const [treeCategories, setTreeCategories] = useState<any[]>([]);

  // Popup Edit Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);

  const handleViewProduct = (p: Product) => {
    router.push(`/admin/products/view?sku=${encodeURIComponent(p.sku)}`);
  };

  // Import / Export Modal States
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);

  const loadFilterOptions = useCallback(async () => {
    try {
      const [brandsRes, typesRes, catsRes] = await Promise.allSettled([
        axiosInstance.get('/prod/brands', { headers: { Accept: 'application/x-ndjson' } }),
        axiosInstance.get('/prod/types', { headers: { Accept: 'application/x-ndjson' } }),
        axiosInstance.get('/prod/categories/client/0/export', {
          headers: { Accept: 'application/x-ndjson' },
        }),
      ]);

      if (brandsRes.status === 'fulfilled') setBrands(parseNdjson(brandsRes.value.data));
      if (typesRes.status === 'fulfilled') setProductTypes(parseNdjson(typesRes.value.data));
      if (catsRes.status === 'fulfilled') {
        const parsedCats = parseNdjson(catsRes.value.data);
        setFlatCategories(parsedCats);

        const map = new Map<number, any>();
        const roots: any[] = [];
        parsedCats.forEach((cat: any) => {
          map.set(cat.categoryId, { ...cat, children: [] });
        });
        parsedCats.forEach((cat: any) => {
          const node = map.get(cat.categoryId)!;
          if (cat.parentId === null || cat.parentId === undefined || !map.has(cat.parentId)) {
            roots.push(node);
          } else {
            const parentNode = map.get(cat.parentId)!;
            parentNode.children.push(node);
          }
        });
        setTreeCategories(roots);
      }
    } catch (err) {
      console.warn('Error loading filter options:', err);
    }
  }, []);

  useEffect(() => {
    loadFilterOptions();
  }, [loadFilterOptions]);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  const loadProducts = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    setLoading(true);
    setError(null);
    try {
      const apiProducts = await fetchProductData(search, filters, controller.signal);
      if (reqId !== requestIdRef.current) return;
      const mapped = apiProducts.map(toProduct);
      setProducts(mapped);
    } catch (err: any) {
      if (
        err?.code === 'ERR_CANCELED' ||
        controller.signal.aborted ||
        reqId !== requestIdRef.current
      ) {
        return;
      }
      console.error('Error fetching product list:', err);
      setError('Failed to load products. Please check server or retry.');
      toast.error('Failed to load products');
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [search, filters]);

  useEffect(() => {
    const delay = search.trim() ? 300 : 0;
    const timer = setTimeout(() => {
      loadProducts();
    }, delay);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [loadProducts, search]);

  const handleSort = (col: keyof Product) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(initialFilters);
    setSearch('');
    setPage(1);
  };

  const activeFilterCount = useMemo(() => {
    return Object.values(filters).filter(Boolean).length;
  }, [filters]);

  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      let va: any = a[sortCol] ?? '';
      let vb: any = b[sortCol] ?? '';
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();

      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [products, sortCol, sortDir]);

  const total = sortedProducts.length;
  const totalPages = Math.ceil(total / perPage) || 1;

  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * perPage;
    return sortedProducts.slice(start, start + perPage);
  }, [sortedProducts, page, perPage]);

  // Edit popup trigger
  const handleOpenEditModal = (product: Product) => {
    setEditingProduct(product);
    setEditModalOpen(true);
  };

  // On Save Success in Edit Modal -> update state locally immediately
  const handleEditSuccess = (updatedFields: {
    id: string;
    isSplit: boolean;
    splitQuantity: number | null;
    surfaceQuantity: number;
  }) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === updatedFields.id) {
          return {
            ...p,
            isSplit: updatedFields.isSplit,
            splitQuantity: updatedFields.splitQuantity,
            surfaceQuantity: updatedFields.surfaceQuantity,
          };
        }
        return p;
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Split & Surface Config
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
              Product Configuration
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage split shipment rules, split quantities, and surface allocation for products.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setExportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-sm transition-all"
          >
            <Download size={14} />
            Export
          </button>

          <button
            onClick={() => setImportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-sm transition-all"
          >
            <Upload size={14} />
            Import
          </button>

          <button
            onClick={loadProducts}
            disabled={loading}
            className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-sm transition-all disabled:opacity-50"
            title="Refresh Data"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Control Bar (Search, Filter Toggle, View Switch) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 rounded-xl p-4 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 w-full">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Search by SKU, Product Name, or comma-separated SKUs..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full h-10 pl-10 pr-4 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-white"
            />
            {search && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            {/* Filter Toggle Button */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-1.5 px-3.5 h-10 text-xs font-semibold rounded-xl border transition-all ${
                activeFilterCount > 0
                  ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Filter size={14} />
              Filters
              {activeFilterCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
                title="Table View"
              >
                <List size={16} />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
                title="Grid View"
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Filter Panel */}
        {showFilters && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <SplitSurfaceFilters
              filters={filters}
              onChange={(f) => {
                setFilters(f);
                setPage(1);
              }}
              onClear={handleResetFilters}
              flatCategories={flatCategories}
              treeCategories={treeCategories}
              brands={brands}
              productTypes={productTypes}
            />
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 rounded-xl p-12 text-center flex flex-col items-center justify-center gap-3">
          <RefreshCw size={28} className="animate-spin text-blue-600" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Loading products...
          </p>
        </div>
      ) : error ? (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 rounded-xl p-8 text-center text-red-600 dark:text-red-400 flex flex-col items-center gap-3">
          <AlertCircle size={32} />
          <p className="text-sm font-semibold">{error}</p>
          <button
            onClick={loadProducts}
            className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors"
          >
            Retry Loading
          </button>
        </div>
      ) : paginatedProducts.length === 0 ? (
        <EmptyState
          icon={<Package size={24} className="text-slate-400" />}
          title="No products found"
          description="No products matched your search or filters. Try resetting search parameters."
          action={
            <button
              onClick={handleResetFilters}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors"
            >
              Clear Filters
            </button>
          }
        />
      ) : viewMode === 'table' ? (
        <SplitSurfaceTable
          products={paginatedProducts}
          allProducts={products}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          sortCol={sortCol}
          sortDir={sortDir}
          onSort={handleSort}
          onEdit={handleOpenEditModal}
          onView={handleViewProduct}
          page={page}
          perPage={perPage}
          total={total}
          totalPages={totalPages}
          onPageChange={setPage}
          onPerPageChange={(n) => {
            setPerPage(n);
            setPage(1);
          }}
        />
      ) : (
        <SplitSurfaceGrid
          products={paginatedProducts}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onEdit={handleOpenEditModal}
          onView={handleViewProduct}
          page={page}
          perPage={perPage}
          total={total}
          totalPages={totalPages}
          onPageChange={setPage}
          onPerPageChange={(n) => {
            setPerPage(n);
            setPage(1);
          }}
        />
      )}

      {/* Edit Popup Modal */}
      <SplitSurfaceEditModal
        product={editingProduct}
        open={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setEditingProduct(null);
        }}
        onSuccess={handleEditSuccess}
      />

      {/* Import & Export Modals */}
      <SplitSurfaceImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onSuccess={loadProducts}
      />

      <SplitSurfaceExportModal open={exportModalOpen} onClose={() => setExportModalOpen(false)} />
    </div>
  );
}
