'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  FileText, RefreshCw, Download, Search, X, Loader2, 
  ChevronLeft, ChevronRight, Filter, AlertCircle, 
  Package, Tag, Check, CheckCircle2, Calendar, DollarSign, ChevronDown, ChevronUp, Edit3, Warehouse, Barcode,
  Plus, GitMerge, Lock, Unlock, Ban, ArrowUp, ArrowDown, Building2, Trash2
} from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { downloadStockReportExcel } from '@/lib/stockReportExport';
import { toast } from 'sonner';
import { useAppSelector } from '@/redux/hooks';
import { getLoggedInUserId } from '@/constants/menuData';
import {
  ensureProductCatalogLoaded,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';
import BarcodePrintModal, { BarcodeInvoiceContext } from './BarcodePrintModal';
import EditGrnHeaderModal from './EditGrnHeaderModal';
import MergeGrnModal from './MergeGrnModal';
import AddGrnItemsModal from './AddGrnItemsModal';
import EditGrnLineItemModal from './EditGrnLineItemModal';
import DeleteGrnLineItemModal from './DeleteGrnLineItemModal';
import {
  SupplierInvoiceGrnItem,
  GroupedInvoice,
  PendingMergeContext,
  GrnDetailDto,
  WarehouseOption,
  round2,
  resolveGrnStatus,
  getXUserValue,
  computeDiscountedUnitPrice,
  computeDiscountedCostPriceInclTax,
  computeInvoiceTotals,
} from './grnTypes';

// Product Option Interface
interface ProductOption {
  id: number;
  baseProductName?: string;
  productName?: string;
  defaultSku?: string;
  skuCode?: string;
  productCode?: string;
}

// Brand Option Interface
interface BrandOption {
  brandId?: number;
  id?: number;
  brandName?: string;
  name?: string;
  displayName?: string;
  code?: string;
}

// Supplier Option Interface
interface SupplierFilterOption {
  id?: number;
  supplierId?: number;
  name?: string;
  legalName?: string;
  supplierName?: string;
  supplierCode?: string;
  status?: number;
}

const getSupplierId = (s: SupplierFilterOption): number | null => {
  const id = s.id ?? s.supplierId;
  return typeof id === 'number' && !Number.isNaN(id) ? id : null;
};

const getSupplierLabel = (s: SupplierFilterOption): string => {
  const id = getSupplierId(s);
  return (s.name || s.supplierName || s.legalName || (id !== null ? `Supplier #${id}` : '')).trim();
};

// Default Date Range (Last 30 days)
const getDefaultDateRange = () => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 30);

  const formatDate = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  return {
    startDate: formatDate(start),
    endDate: formatDate(end),
  };
};

// Parse NDJSON / JSON array helper
const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.result)) return raw.result;
    return [raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseNdjson(parsed);
      } catch {}
    }
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }
  return [];
};

// Format Currency
const formatCurrency = (amount: number | undefined | null) => {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

// Format Date string
const formatDateOnly = (dateStr: string | undefined | null) => {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const formatGstType = (gstType: string | number | null | undefined): string => {
  if (gstType === null || gstType === undefined || gstType === '') return '—';
  if (gstType === 1 || gstType === '1') return 'O';
  if (gstType === 0 || gstType === '0') return 'L';
  return String(gstType);
};

const formatNullableCurrency = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || isNaN(amount)) return '—';
  return formatCurrency(amount);
};

export default function SupplierInvoiceReportClient() {
  const userProfile = useAppSelector((s) => s.user.profile);
  const authToken = useAppSelector((s) => s.auth.token);
  const xUser = useMemo(() => getXUserValue(userProfile), [userProfile]);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const currentUserId = useMemo(
    () => (isMounted ? getLoggedInUserId(userProfile?.id, authToken) : null),
    [isMounted, userProfile?.id, authToken]
  );
  const canForceDeleteItem =
    currentUserId !== null && [5, 39, 38].includes(currentUserId);

  // Date Range Filters (Required)
  const defaultDates = useMemo(() => getDefaultDateRange(), []);
  const [startDate, setStartDate] = useState<string>(defaultDates.startDate);
  const [endDate, setEndDate] = useState<string>(defaultDates.endDate);

  // Additional Filter States
  const [invoiceNumberInput, setInvoiceNumberInput] = useState<string>('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [warehouseOptions, setWarehouseOptions] = useState<WarehouseOption[]>([]);
  const [loadingWarehouses, setLoadingWarehouses] = useState<boolean>(false);

  // Main Data States
  const [reportItems, setReportItems] = useState<SupplierInvoiceGrnItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Pagination & View All States
  const [page, setPage] = useState<number>(0);
  const [size, setSize] = useState<number>(20);
  const [viewAll, setViewAll] = useState<boolean>(false);
  const [hasNextPage, setHasNextPage] = useState<boolean>(false);

  // Product, Brand & Supplier Filter States
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductOption | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierFilterOption | null>(null);

  // Product Search Dropdown States
  const [productSearchQuery, setProductSearchQuery] = useState<string>('');
  const [productOptions, setProductOptions] = useState<ProductOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [showProductDropdown, setShowProductDropdown] = useState<boolean>(false);

  // Brand Search Dropdown States
  const [brandSearchQuery, setBrandSearchQuery] = useState<string>('');
  const [brandOptions, setBrandOptions] = useState<BrandOption[]>([]);
  const [loadingBrands, setLoadingBrands] = useState<boolean>(false);
  const [showBrandDropdown, setShowBrandDropdown] = useState<boolean>(false);

  // Supplier Search Dropdown States
  const [supplierSearchQuery, setSupplierSearchQuery] = useState<string>('');
  const [supplierOptions, setSupplierOptions] = useState<SupplierFilterOption[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState<boolean>(false);
  const [showSupplierDropdown, setShowSupplierDropdown] = useState<boolean>(false);

  // Accordion Expanded State (Set of GRN groupKeys)
  const [expandedInvoices, setExpandedInvoices] = useState<Record<string, boolean>>({});
  const [productNameSortOrder, setProductNameSortOrder] = useState<'asc' | 'desc'>('asc');
  const autoExpandGroupKeyRef = useRef<string | null>(null);

  // Barcode & GRN Edit / Add Item / Merge Modal States
  const [barcodeModalInvoice, setBarcodeModalInvoice] = useState<BarcodeInvoiceContext | null>(null);
  const [editingHeaderGrn, setEditingHeaderGrn] = useState<GroupedInvoice | null>(null);
  const [editingLineItem, setEditingLineItem] = useState<SupplierInvoiceGrnItem | null>(null);
  const [deletingLineItem, setDeletingLineItem] = useState<SupplierInvoiceGrnItem | null>(null);
  const [deletingLineItemForce, setDeletingLineItemForce] = useState<boolean>(false);
  const [addingItemsGrn, setAddingItemsGrn] = useState<GroupedInvoice | null>(null);
  const [pendingMerge, setPendingMerge] = useState<PendingMergeContext | null>(null);
  const [manualMergeGrn, setManualMergeGrn] = useState<GroupedInvoice | null>(null);

  // GRN Verification State
  const [verifyingGrnId, setVerifyingGrnId] = useState<number | null>(null);
  const [unverifyingGrnId, setUnverifyingGrnId] = useState<number | null>(null);
  const [verifiedGrnIds, setVerifiedGrnIds] = useState<Record<number, boolean>>({});

  // Export State
  const [exporting, setExporting] = useState<boolean>(false);

  // Refs
  const productDropdownRef = useRef<HTMLDivElement>(null);
  const brandDropdownRef = useRef<HTMLDivElement>(null);
  const supplierDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(event.target as Node)) {
        setShowProductDropdown(false);
      }
      if (brandDropdownRef.current && !brandDropdownRef.current.contains(event.target as Node)) {
        setShowBrandDropdown(false);
      }
      if (supplierDropdownRef.current && !supplierDropdownRef.current.contains(event.target as Node)) {
        setShowSupplierDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch Active Warehouses API (/stock/warehouse/active)
  useEffect(() => {
    const fetchActiveWarehouses = async () => {
      setLoadingWarehouses(true);
      try {
        const res = await axiosInstance.get('/stock/warehouse/active', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
        });
        const parsed = parseNdjson(res.data);
        setWarehouseOptions(parsed);
      } catch (err) {
        console.error('Failed to fetch active warehouses:', err);
      } finally {
        setLoadingWarehouses(false);
      }
    };
    fetchActiveWarehouses();
  }, []);

  // Product Search API (min 3 chars, case-insensitive, multi-keyword)
  useEffect(() => {
    ensureProductCatalogLoaded().catch(() => {});
  }, []);

  useEffect(() => {
    const queryStr = productSearchQuery.trim();
    if (!queryStr || queryStr.length < 3) {
      setProductOptions([]);
      setLoadingProducts(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const parsed = (await searchCatalogProductsFlexible(queryStr, {
          minLength: 3,
          limit: 150,
        })) as ProductOption[];
        if (!cancelled) {
          setProductOptions(parsed);
          setShowProductDropdown(true);
        }
      } catch (err) {
        console.error('Failed to search products:', err);
        if (!cancelled) setProductOptions([]);
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [productSearchQuery]);

  // Brand List API (/prod/brands)
  useEffect(() => {
    const fetchBrands = async () => {
      setLoadingBrands(true);
      try {
        const res = await axiosInstance.get('/prod/brands', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
        });
        const parsed = parseNdjson(res.data) as BrandOption[];
        setBrandOptions(parsed);
      } catch (err) {
        console.warn('Failed to fetch brands list:', err);
        setBrandOptions([]);
      } finally {
        setLoadingBrands(false);
      }
    };
    fetchBrands();
  }, []);

  // Filtered Brands
  const filteredBrands = useMemo(() => {
    if (!brandSearchQuery.trim()) return brandOptions;
    const q = brandSearchQuery.toLowerCase();
    return brandOptions.filter((b) => {
      const name = b.brandName || b.name || b.displayName || b.code || '';
      return name.toLowerCase().includes(q);
    });
  }, [brandOptions, brandSearchQuery]);

  // Supplier List API (/vendor/suppliers)
  useEffect(() => {
    const fetchSuppliers = async () => {
      setLoadingSuppliers(true);
      try {
        const res = await axiosInstance.get('/vendor/suppliers', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
        });
        const parsed = parseNdjson(res.data) as SupplierFilterOption[];
        const sorted = [...parsed]
          .filter((s) => getSupplierId(s) !== null)
          .sort((a, b) =>
            getSupplierLabel(a).localeCompare(getSupplierLabel(b), undefined, {
              sensitivity: 'base',
              numeric: true,
            })
          );
        setSupplierOptions(sorted);
      } catch (err) {
        console.warn('Failed to fetch suppliers list:', err);
        setSupplierOptions([]);
      } finally {
        setLoadingSuppliers(false);
      }
    };
    fetchSuppliers();
  }, []);

  // Filtered Suppliers
  const filteredSuppliers = useMemo(() => {
    if (!supplierSearchQuery.trim()) return supplierOptions;
    const q = supplierSearchQuery.trim().toLowerCase();
    return supplierOptions.filter((s) => {
      const label = getSupplierLabel(s).toLowerCase();
      const legal = (s.legalName || '').toLowerCase();
      const code = (s.supplierCode || '').toLowerCase();
      const idStr = String(getSupplierId(s) ?? '');
      return label.includes(q) || legal.includes(q) || code.includes(q) || idStr.includes(q);
    });
  }, [supplierOptions, supplierSearchQuery]);

  // Fetch Report Data
  const fetchReportData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params: Record<string, any> = {
        startDate,
        endDate,
      };

      if (!viewAll) {
        params.page = page;
        params.size = size;
      } else {
        params.page = 0;
        params.size = 2000;
      }

      if (selectedProductId) params.productId = selectedProductId;
      if (selectedBrand) params.brand = selectedBrand;
      if (selectedSupplierId) params.supplierId = selectedSupplierId;
      if (invoiceNumberInput.trim()) params.invoiceNumber = invoiceNumberInput.trim();
      if (selectedWarehouseId) params.warehouseId = selectedWarehouseId;

      const endpointUrl = viewAll ? '/stock/reports/supplier-invoices' : '/stock/reports/supplier-invoices/page';
      const res = await axiosInstance.get(endpointUrl, {
        params,
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
      });

      const parsed = parseNdjson(res.data) as SupplierInvoiceGrnItem[];
      setReportItems(parsed);
      setHasNextPage(!viewAll && parsed.length >= size);

      // Keep collapsed by default unless returning from a merge targeting a specific GRN
      if (autoExpandGroupKeyRef.current) {
        const keyToExpand = autoExpandGroupKeyRef.current;
        autoExpandGroupKeyRef.current = null;
        setExpandedInvoices({ [keyToExpand]: true });
      } else {
        setExpandedInvoices({});
      }

    } catch (err: any) {
      console.error('Error fetching Supplier Invoice GRN Report:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to load supplier invoice report data';
      setError(errMsg);
      toast.error(errMsg);
      setReportItems([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, page, size, viewAll, selectedProductId, selectedBrand, selectedSupplierId, invoiceNumberInput, selectedWarehouseId]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  // Group Data by GRN ID (fallback to invoiceNumber) for Accordion Model
  const groupedInvoices = useMemo(() => {
    const groupsMap: Record<string, GroupedInvoice> = {};

    reportItems.forEach((item) => {
      const groupKey = item.grnId
        ? `GRN_${item.grnId}`
        : `INV_${item.invoiceNumber || item.grnNumber || item.id}`;
      const itemStatus = resolveGrnStatus(item, Boolean(verifiedGrnIds[item.grnId]));

      if (!groupsMap[groupKey]) {
        groupsMap[groupKey] = {
          groupKey,
          invoiceNumber: item.invoiceNumber || 'N/A',
          invoiceDate: item.invoiceDate || item.grnDate || '',
          grnId: item.grnId,
          grnNumber: item.grnNumber || 'N/A',
          grnDate: item.grnDate || '',
          warehouseName: item.warehouseName || 'Warehouse',
          warehouseId: item.warehouseId,
          supplierId: item.supplierId ?? null,
          supplierName: item.supplierName || '—',
          gstType: item.gstType ?? null,
          grandTotal: item.grandTotal ?? 0,
          invoiceDiscountAmount: item.invoiceDiscountAmount ?? null,
          invoiceDiscountType: item.invoiceDiscountType ?? null,
          remarks: item.remarks ?? null,
          createdBy: item.createdBy || '—',
          updatedBy: item.updatedBy || '—',
          invoiceStatus: itemStatus,
          verified: itemStatus === 1,
          verifiedBy: item.verifiedBy ?? null,
          verifiedAt: item.verifiedAt ?? item.verifiedDate ?? null,
          verifiedDate: item.verifiedDate ?? item.verifiedAt ?? null,
          items: [],
          totalQty: 0,
          totalReceivedQty: 0,
          totalValue: 0,
          itemCount: 0,
        };
      }

      const grp = groupsMap[groupKey];
      grp.items.push(item);
      grp.totalQty += item.invoiceQty || 0;
      grp.totalReceivedQty += item.receivedQty || 0;
      grp.totalValue += item.totalValue || 0;
      grp.itemCount += 1;
      if (itemStatus === 2) {
        grp.invoiceStatus = 2;
        grp.verified = false;
      } else if (itemStatus === 1 && grp.invoiceStatus !== 2) {
        grp.invoiceStatus = 1;
        grp.verified = true;
      }
      if (!grp.supplierId && item.supplierId) {
        grp.supplierId = item.supplierId;
      }
      if (!grp.verifiedBy && item.verifiedBy !== null && item.verifiedBy !== undefined) {
        grp.verifiedBy = item.verifiedBy;
      }
      if (!grp.verifiedAt && (item.verifiedAt || item.verifiedDate)) {
        grp.verifiedAt = item.verifiedAt ?? item.verifiedDate ?? null;
      }
      if (!grp.verifiedDate && (item.verifiedDate || item.verifiedAt)) {
        grp.verifiedDate = item.verifiedDate ?? item.verifiedAt ?? null;
      }
      if (grp.supplierName === '—' && item.supplierName) {
        grp.supplierName = item.supplierName;
      }
      if (grp.gstType === null && item.gstType !== null && item.gstType !== undefined) {
        grp.gstType = item.gstType;
      }
    });

    return Object.values(groupsMap).map((grp) => {
      const summedTotal = round2(grp.totalValue);
      const invTotals = computeInvoiceTotals({
        itemsTotalValue: summedTotal,
        invoiceDiscountAmount: grp.invoiceDiscountAmount,
        invoiceDiscountType: grp.invoiceDiscountType,
      });
      const backendGrandTotal = grp.grandTotal && grp.grandTotal > 0 ? round2(grp.grandTotal) : 0;
      const backendMissedInvDisc =
        invTotals.discountValue >= 1 &&
        backendGrandTotal > 0 &&
        Math.abs(backendGrandTotal - summedTotal) <= 1;
      const resolvedGrandTotal =
        backendGrandTotal > 0 && !backendMissedInvDisc
          ? backendGrandTotal
          : invTotals.roundedTotal;
      const sortedItems = [...grp.items].sort((a, b) => {
        const nameA = (a.productName || '').trim();
        const nameB = (b.productName || '').trim();
        const cmp = nameA.localeCompare(nameB, undefined, { sensitivity: 'base', numeric: true });
        return productNameSortOrder === 'asc' ? cmp : -cmp;
      });
      return {
        ...grp,
        items: sortedItems,
        totalValue: summedTotal,
        grandTotal: resolvedGrandTotal,
      };
    });
  }, [reportItems, verifiedGrnIds, productNameSortOrder]);

  // Summary Metrics
  const stats = useMemo(() => {
    const totalLineItems = reportItems.length;
    const totalInvoices = groupedInvoices.length;
    let totalQty = 0;
    let totalValue = 0;

    reportItems.forEach((row) => {
      totalQty += row.invoiceQty || 0;
      if (selectedProductId || selectedBrand) {
        totalValue += row.totalValue || 0;
      }
    });

    if (!selectedProductId && !selectedBrand) {
      groupedInvoices.forEach((grp) => {
        totalValue += grp.grandTotal || grp.totalValue || 0;
      });
    }

    return {
      totalInvoices,
      totalLineItems,
      totalQty,
      totalValue: round2(totalValue),
    };
  }, [reportItems, groupedInvoices, selectedProductId, selectedBrand]);

  // Toggle Accordion Group
  const toggleAccordion = (groupKey: string) => {
    setExpandedInvoices((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  // Expand / Collapse All
  const toggleAllAccordions = (expand: boolean) => {
    const updated: Record<string, boolean> = {};
    groupedInvoices.forEach((grp) => {
      updated[grp.groupKey] = expand;
    });
    setExpandedInvoices(updated);
  };

  // Verify GRN by separate team (PUT /stock/grn/{grnId}/verify)
  const handleVerifyGrn = async (grp: GroupedInvoice) => {
    if (!grp.grnId) {
      toast.error(`Missing GRN ID for invoice ${grp.invoiceNumber}`);
      return;
    }

    setVerifyingGrnId(grp.grnId);
    const toastId = toast.loading(`Verifying invoice ${grp.invoiceNumber} (GRN #${grp.grnId})...`);

    try {
      const res = await axiosInstance.put(`/stock/grn/${grp.grnId}/verify`, null);
      const nowIso = new Date().toISOString();
      setVerifiedGrnIds((prev) => ({ ...prev, [grp.grnId]: true }));
      setReportItems((prev) =>
        prev.map((item) =>
          item.grnId === grp.grnId
            ? {
                ...item,
                invoiceStatus: 1,
                verified: true,
                isVerified: true,
                verifiedAt: item.verifiedAt || nowIso,
              }
            : item
        )
      );
      const apiMsg = res.data?.message;
      toast.success(
        apiMsg && apiMsg !== 'Success'
          ? apiMsg
          : `Invoice ${grp.invoiceNumber} verified successfully!`,
        { id: toastId }
      );
    } catch (err: any) {
      console.error('Failed to verify GRN:', err);
      toast.error(
        err?.response?.data?.message || err?.message || 'Failed to verify invoice.',
        { id: toastId }
      );
    } finally {
      setVerifyingGrnId(null);
    }
  };

  // Unverify GRN (PUT /stock/grn/{grnId}/unverify)
  const handleUnverifyGrn = async (grp: GroupedInvoice) => {
    if (!grp.grnId) {
      toast.error(`Missing GRN ID for invoice ${grp.invoiceNumber}`);
      return;
    }

    setUnverifyingGrnId(grp.grnId);
    const toastId = toast.loading(`Unverifying invoice ${grp.invoiceNumber} (GRN #${grp.grnId})...`);

    try {
      const res = await axiosInstance.put(`/stock/grn/${grp.grnId}/unverify`, null);
      setVerifiedGrnIds((prev) => {
        const next = { ...prev };
        delete next[grp.grnId];
        return next;
      });
      setReportItems((prev) =>
        prev.map((item) =>
          item.grnId === grp.grnId
            ? {
                ...item,
                invoiceStatus: 0,
                verified: false,
                isVerified: false,
                grnVerified: false,
                verifiedBy: null,
                verifiedAt: null,
                verifiedDate: null,
              }
            : item
        )
      );
      const apiMsg = res.data?.message;
      toast.success(
        apiMsg && apiMsg !== 'Success'
          ? apiMsg
          : `Invoice ${grp.invoiceNumber} unverified successfully!`,
        { id: toastId }
      );
    } catch (err: any) {
      console.error('Failed to unverify GRN:', err);
      toast.error(
        err?.response?.data?.message || err?.message || 'Failed to unverify invoice.',
        { id: toastId }
      );
    } finally {
      setUnverifyingGrnId(null);
    }
  };

  // Handle Excel Export (supports both direct binary download and async export job polling)
  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const params: Record<string, any> = {
        startDate,
        endDate,
      };
      if (selectedProductId) params.productId = selectedProductId;
      if (selectedBrand) params.brand = selectedBrand;
      if (selectedSupplierId) params.supplierId = selectedSupplierId;
      if (invoiceNumberInput.trim()) params.invoiceNumber = invoiceNumberInput.trim();
      if (selectedWarehouseId) params.warehouseId = selectedWarehouseId;

      await downloadStockReportExcel({
        endpoint: '/stock/reports/supplier-invoices/excel',
        params,
        defaultFilename: `SUPPLIER_INVOICE_REPORT_${startDate}_${endDate}.xlsx`,
        reportName: 'Supplier Invoice',
      });
    } finally {
      setExporting(false);
    }
  };

  // Clear Filters
  const handleClearFilters = () => {
    setSelectedProductId(null);
    setSelectedProduct(null);
    setSelectedBrand('');
    setSelectedSupplierId(null);
    setSelectedSupplier(null);
    setSelectedWarehouseId('');
    setInvoiceNumberInput('');
    setProductSearchQuery('');
    setBrandSearchQuery('');
    setSupplierSearchQuery('');
    setStartDate(defaultDates.startDate);
    setEndDate(defaultDates.endDate);
    setPage(0);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 space-y-4">

        {/* =================================================================== */}
        {/* FILTER CONTROL BAR (WITH INLINE SUMMARY STATISTICS) */}
        {/* =================================================================== */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
          <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
            {/* Filter Heading + Inline Summary Statistics + Clear Filters */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <Filter size={16} className="text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Supplier Invoice Filters
                </h3>
              </div>

              {/* Stats 1: Total Invoices */}
              <div className="flex items-center gap-1.5 shrink-0">
                <FileText size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Invoices:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {stats.totalInvoices.toLocaleString('en-IN')} invoices ({stats.totalLineItems} items)
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

              {/* Stats 2: Total Qty */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Package size={14} className="text-purple-600 dark:text-purple-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Qty:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {stats.totalQty.toLocaleString('en-IN')} units
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

              {/* Stats 3: Total Value */}
              <div className="flex items-center gap-1.5 shrink-0">
                <DollarSign size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Valuation:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(stats.totalValue)}
                </span>
              </div>

              {/* Clear Filters Button (Inlined as last item) */}
              {(selectedProductId || selectedBrand || selectedSupplierId || selectedWarehouseId || invoiceNumberInput || viewAll) && (
                <>
                  <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                  <button
                    onClick={handleClearFilters}
                    className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1"
                  >
                    <X size={14} /> Clear Filters
                  </button>
                </>
              )}
            </div>
          </div>

          {/* SINGLE-LINE FILTER CONTROL GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2.5 items-end">
            
            {/* 1. START DATE (REQUIRED) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Calendar size={13} className="text-blue-600" />
                <span>Start Date *</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(0);
                }}
                className="w-full h-10 px-3 text-xs font-medium bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100"
              />
            </div>

            {/* 2. END DATE (REQUIRED) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Calendar size={13} className="text-blue-600" />
                <span>End Date *</span>
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(0);
                }}
                className="w-full h-10 px-3 text-xs font-medium bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100"
              />
            </div>

            {/* 3. WAREHOUSE DROPDOWN */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Warehouse size={13} className="text-amber-600" />
                <span>Warehouse</span>
              </label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => {
                  setSelectedWarehouseId(e.target.value);
                  setPage(0);
                }}
                className="w-full h-10 px-3 text-xs font-bold bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="">All Warehouses (Default)</option>
                {warehouseOptions.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} {wh.city ? `(${wh.city})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. INVOICE NUMBER INPUT */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <FileText size={13} className="text-purple-600" />
                <span>Invoice Number</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={invoiceNumberInput}
                  onChange={(e) => {
                    setInvoiceNumberInput(e.target.value);
                    setPage(0);
                  }}
                  placeholder="e.g. INV001/001"
                  className="w-full h-10 px-3 pr-8 text-xs font-bold bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 text-slate-800 dark:text-slate-100"
                />
                {invoiceNumberInput && (
                  <button
                    onClick={() => {
                      setInvoiceNumberInput('');
                      setPage(0);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* 5. PRODUCT SEARCH & SELECT */}
            <div className="space-y-1.5 relative" ref={productDropdownRef}>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Product Filter</span>
                {selectedProductId && (
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">
                    ID: {selectedProductId}
                  </span>
                )}
              </label>

              {selectedProduct ? (
                <div className="h-10 px-3 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700 rounded-xl flex items-center justify-between text-xs">
                  <div className="truncate font-semibold text-blue-950 dark:text-blue-100 pr-2">
                    <span className="font-bold">{selectedProduct.productName || selectedProduct.baseProductName}</span>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedProduct(null);
                      setSelectedProductId(null);
                      setProductSearchQuery('');
                      setPage(0);
                    }}
                    className="p-1 hover:bg-blue-200/50 dark:hover:bg-blue-900/50 rounded-lg text-blue-700 dark:text-blue-300 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={productSearchQuery}
                    onChange={(e) => {
                      setProductSearchQuery(e.target.value);
                      setShowProductDropdown(true);
                    }}
                    onFocus={() => setShowProductDropdown(true)}
                    placeholder="Search product..."
                    className="w-full h-10 pl-9 pr-9 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-100 transition-all"
                  />
                  {loadingProducts && (
                    <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-blue-600" />
                  )}
                </div>
              )}

              {/* Product Dropdown Popup */}
              {showProductDropdown && !selectedProduct && productOptions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 scrollbar-thin">
                  {productOptions.map((prod) => (
                    <div
                      key={prod.id}
                      onClick={() => {
                        setSelectedProduct(prod);
                        setSelectedProductId(prod.id);
                        setShowProductDropdown(false);
                        setPage(0);
                      }}
                      className="p-2.5 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 cursor-pointer transition-colors flex items-center justify-between"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {prod.productName || prod.baseProductName}
                        </p>
                        <span className="inline-block text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          SKU: {prod.defaultSku || prod.productCode || prod.skuCode || 'N/A'}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                        ID: {prod.id}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 6. BRAND SEARCH & SELECT */}
            <div className="space-y-1.5 relative" ref={brandDropdownRef}>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Brand Filter
              </label>

              {selectedBrand ? (
                <div className="h-10 px-3 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl flex items-center justify-between text-xs">
                  <div className="truncate font-bold text-amber-950 dark:text-amber-100 pr-2">
                    Brand: {selectedBrand}
                  </div>
                  <button
                    onClick={() => {
                      setSelectedBrand('');
                      setBrandSearchQuery('');
                      setPage(0);
                    }}
                    className="p-1 hover:bg-amber-200/50 dark:hover:bg-amber-900/50 rounded-lg text-amber-700 dark:text-amber-300 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={brandSearchQuery}
                    onChange={(e) => {
                      setBrandSearchQuery(e.target.value);
                      setShowBrandDropdown(true);
                    }}
                    onFocus={() => setShowBrandDropdown(true)}
                    placeholder="Search brand..."
                    className="w-full h-10 pl-9 pr-9 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all"
                  />
                  {loadingBrands && (
                    <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-amber-600" />
                  )}
                </div>
              )}

              {/* Brand Dropdown Popup */}
              {showBrandDropdown && !selectedBrand && filteredBrands.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 scrollbar-thin">
                  {filteredBrands.map((b, idx) => {
                    const bName = b.brandName || b.name || b.displayName || b.code || '';
                    if (!bName) return null;
                    return (
                      <div
                        key={b.brandId || b.id || idx}
                        onClick={() => {
                          setSelectedBrand(bName);
                          setShowBrandDropdown(false);
                          setPage(0);
                        }}
                        className="p-2.5 hover:bg-amber-50/60 dark:hover:bg-amber-950/40 cursor-pointer transition-colors flex items-center justify-between"
                      >
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {bName}
                        </span>
                        <CheckCircle2 size={14} className="text-amber-500 opacity-0 hover:opacity-100" />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 7. SUPPLIER SEARCH & SELECT */}
            <div className="space-y-1.5 relative" ref={supplierDropdownRef}>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Supplier Filter</span>
                {selectedSupplierId && (
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">
                    ID: {selectedSupplierId}
                  </span>
                )}
              </label>

              {selectedSupplier ? (
                <div className="h-10 px-3 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700 rounded-xl flex items-center justify-between text-xs">
                  <div className="truncate font-semibold text-indigo-950 dark:text-indigo-100 pr-2">
                    <span className="font-bold">{getSupplierLabel(selectedSupplier)}</span>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedSupplier(null);
                      setSelectedSupplierId(null);
                      setSupplierSearchQuery('');
                      setPage(0);
                    }}
                    className="p-1 hover:bg-indigo-200/50 dark:hover:bg-indigo-900/50 rounded-lg text-indigo-700 dark:text-indigo-300 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={supplierSearchQuery}
                    onChange={(e) => {
                      setSupplierSearchQuery(e.target.value);
                      setShowSupplierDropdown(true);
                    }}
                    onFocus={() => setShowSupplierDropdown(true)}
                    placeholder="Search supplier..."
                    className="w-full h-10 pl-9 pr-9 text-xs bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 dark:text-slate-100 transition-all"
                  />
                  {loadingSuppliers && (
                    <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-indigo-600" />
                  )}
                </div>
              )}

              {/* Supplier Dropdown Popup */}
              {showSupplierDropdown && !selectedSupplier && filteredSuppliers.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 scrollbar-thin">
                  {filteredSuppliers.map((sup, idx) => {
                    const supId = getSupplierId(sup);
                    const supLabel = getSupplierLabel(sup);
                    if (!supId) return null;
                    return (
                      <div
                        key={supId || idx}
                        onClick={() => {
                          setSelectedSupplier(sup);
                          setSelectedSupplierId(supId);
                          setShowSupplierDropdown(false);
                          setPage(0);
                        }}
                        className="p-2.5 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/40 cursor-pointer transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {supLabel}
                          </p>
                          {(sup.supplierCode || sup.legalName) && (
                            <span className="inline-block text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-full">
                              {sup.supplierCode ? `Code: ${sup.supplierCode}` : sup.legalName}
                            </span>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 shrink-0">
                          ID: {supId}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 8. ACTIONS: REFRESH & EXPORT EXCEL */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-transparent select-none hidden xl:block">
                Actions
              </label>
              <div className="flex items-center gap-1.5 h-10">
                <button
                  type="button"
                  onClick={fetchReportData}
                  disabled={loading}
                  className="flex items-center justify-center h-10 w-10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-all shadow-2xs shrink-0"
                  title="Refresh Report Data"
                >
                  <RefreshCw size={16} className={loading ? 'animate-spin text-blue-600' : ''} />
                </button>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={exporting}
                  className="flex-1 flex items-center justify-center gap-1.5 h-10 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-2xs transition-all hover:shadow-sm whitespace-nowrap"
                >
                  {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                  <span>Export Excel (Job)</span>
                </button>
              </div>
            </div>

          </div>
        </div>

        {/* =================================================================== */}
        {/* REPORT DATA TABLE (ACCORDION MODEL BY INVOICE NUMBER) */}
        {/* =================================================================== */}
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs overflow-hidden flex flex-col">
          
          {/* Accordion Controls Bar */}
          <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 font-semibold">
              <span>Grouped by <strong className="text-slate-900 dark:text-white">GRN / Invoice</strong></span>
              <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 rounded-full font-bold text-[10px]">
                {groupedInvoices.length} GRNs
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleAllAccordions(true)}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <ChevronDown size={13} /> Expand All
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                onClick={() => toggleAllAccordions(false)}
                className="text-[11px] font-bold text-slate-500 hover:underline flex items-center gap-1"
              >
                <ChevronUp size={13} /> Collapse All
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-24 text-center text-slate-400 space-y-3 flex-1 flex flex-col justify-center">
              <RefreshCw className="animate-spin text-blue-600 mx-auto" size={32} />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Fetching supplier invoice GRN items audit report...
              </p>
            </div>
          ) : error ? (
            <div className="py-20 text-center text-red-500 space-y-3 px-4 flex-1 flex flex-col justify-center">
              <AlertCircle size={36} className="mx-auto text-red-500" />
              <p className="text-xs font-bold text-red-700 dark:text-red-400">{error}</p>
              <button
                onClick={fetchReportData}
                className="px-4 py-2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold border border-red-200 dark:border-red-900 hover:bg-red-100"
              >
                Retry Request
              </button>
            </div>
          ) : groupedInvoices.length === 0 ? (
            <div className="py-24 text-center text-slate-400 space-y-2 flex-1 flex flex-col justify-center">
              <FileText size={40} className="mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                No supplier invoice records found for date range ({startDate} to {endDate})
              </p>
              <p className="text-[11px] text-slate-400">
                Try selecting a different date range or clearing product/brand/warehouse/invoice filters.
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-x-auto overflow-y-auto scrollbar-thin">
              <table className="w-full text-left border-collapse text-xs min-w-full whitespace-nowrap">
                <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shadow-2xs">
                  <tr className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    <th className="py-2.5 px-3 w-8"></th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Invoice Details</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Vendor / Supplier</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">GRN Ref & Date</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Warehouse</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-center">Items</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Inv Qty</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Rec Qty</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Grd Total</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-center">GRN Status</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-center">GRN Actions</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-center">Barcode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 font-medium whitespace-nowrap">
                  {groupedInvoices.map((grp) => {
                    const isExpanded = !!expandedInvoices[grp.groupKey];
                    const isGrnVerified = grp.invoiceStatus === 1 || grp.verified || !!verifiedGrnIds[grp.grnId];
                    const isGrnCancelled = grp.invoiceStatus === 2;
                    const isEditable = !isGrnVerified && !isGrnCancelled;
                    const isVerifying = verifyingGrnId === grp.grnId;
                    const isUnverifying = unverifyingGrnId === grp.grnId;

                    return (
                      <React.Fragment key={grp.groupKey}>
                        {/* PARENT ACCORDION ROW */}
                        <tr
                          onClick={() => toggleAccordion(grp.groupKey)}
                          className={`bg-slate-50/80 hover:bg-blue-50/60 dark:bg-slate-800 dark:hover:bg-slate-800/80 cursor-pointer transition-colors text-slate-900 dark:text-white font-bold border-t border-slate-200/60 dark:border-slate-800 whitespace-nowrap ${
                            isGrnCancelled ? 'opacity-65' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center text-slate-400">
                            {isExpanded ? <ChevronUp size={16} className="text-blue-600" /> : <ChevronDown size={16} />}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-mono text-xs font-bold border border-blue-200 dark:border-blue-800">
                                {grp.invoiceNumber}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                                Date: {formatDateOnly(grp.invoiceDate)}
                              </span>
                              {grp.gstType !== null && grp.gstType !== undefined && grp.gstType !== '' && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                  GST: {formatGstType(grp.gstType)}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              {grp.supplierName}
                            </div>
                            <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              By: {grp.createdBy}
                            </div>
                          </td>

                          <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/60 font-bold mr-2">
                              {grp.grnNumber}
                            </span>
                            <span className="text-slate-500 font-normal">{formatDateOnly(grp.grnDate)}</span>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/60">
                              {grp.warehouseName}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {grp.itemCount} item(s)
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-xs font-bold whitespace-nowrap">
                            {grp.totalQty.toLocaleString('en-IN')}
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {grp.totalReceivedQty.toLocaleString('en-IN')}
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            <div>{formatCurrency(grp.grandTotal || grp.totalValue)}</div>
                            {(grp.invoiceDiscountAmount || 0) > 0 && (() => {
                              const invTotals = computeInvoiceTotals({
                                itemsTotalValue: grp.totalValue,
                                invoiceDiscountAmount: grp.invoiceDiscountAmount,
                                invoiceDiscountType: grp.invoiceDiscountType,
                              });
                              return (
                                <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                                  Disc: -{formatCurrency(invTotals.discountValue)} (
                                  {invTotals.discountType === 'FIXED'
                                    ? 'FIXED'
                                    : `${round2(invTotals.discountAmount)}%`}
                                  )
                                </div>
                              );
                            })()}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {isGrnCancelled ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                <Ban size={12} className="text-slate-500" />
                                <span>Cancelled / Merged</span>
                              </span>
                            ) : isGrnVerified ? (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                title={
                                  grp.verifiedBy !== null && grp.verifiedBy !== undefined
                                    ? `Verified by ${grp.verifiedBy}${grp.verifiedAt ? ` on ${formatDateOnly(grp.verifiedAt)}` : ''}`
                                    : `GRN #${grp.grnId} Verified & Locked`
                                }
                              >
                                <Lock size={11} className="text-emerald-600 dark:text-emerald-400" />
                                <span>Verified / Locked</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <AlertCircle size={12} className="text-amber-600 dark:text-amber-400" />
                                <span>Not Verified</span>
                              </span>
                            )}
                          </td>

                          {/* GRN ACTIONS (Icon-only with hover tooltips) */}
                          <td className="py-3 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            {isGrnCancelled ? (
                              <span className="relative group/tip inline-flex">
                                <span
                                  aria-label="Merged / Void"
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                                >
                                  <Ban size={14} />
                                </span>
                                <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                  Merged / Void
                                </span>
                              </span>
                            ) : isGrnVerified ? (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="relative group/tip inline-flex">
                                  <span
                                    aria-label="Locked"
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                  >
                                    <Lock size={14} className="text-emerald-600 dark:text-emerald-400" />
                                  </span>
                                  <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                    {grp.verifiedBy !== null && grp.verifiedBy !== undefined
                                      ? `Locked (Verified by ${grp.verifiedBy}${grp.verifiedAt ? ` on ${formatDateOnly(grp.verifiedAt)}` : ''})`
                                      : `Locked (GRN #${grp.grnId})`}
                                  </span>
                                </span>

                                <span className="relative group/tip inline-flex">
                                  <button
                                    type="button"
                                    onClick={() => handleUnverifyGrn(grp)}
                                    disabled={isUnverifying || !grp.grnId}
                                    aria-label={isUnverifying ? 'Unverifying...' : 'Unverify'}
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isUnverifying ? (
                                      <Loader2 size={14} className="animate-spin text-amber-600 dark:text-amber-400" />
                                    ) : (
                                      <Unlock size={14} className="text-amber-600 dark:text-amber-400" />
                                    )}
                                  </button>
                                  <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                    {isUnverifying ? 'Unverifying...' : `Unverify (${grp.invoiceNumber})`}
                                  </span>
                                </span>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="relative group/tip inline-flex">
                                  <button
                                    type="button"
                                    onClick={() => setEditingHeaderGrn(grp)}
                                    disabled={!grp.grnId}
                                    aria-label="Edit Header"
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 transition-all cursor-pointer disabled:opacity-40"
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                    Edit Header ({grp.grnNumber})
                                  </span>
                                </span>

                                <span className="relative group/tip inline-flex">
                                  <button
                                    type="button"
                                    onClick={() => setManualMergeGrn(grp)}
                                    disabled={!grp.grnId}
                                    aria-label="Merge"
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 transition-all cursor-pointer disabled:opacity-40"
                                  >
                                    <GitMerge size={14} />
                                  </button>
                                  <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                    Merge GRN ({grp.grnNumber})
                                  </span>
                                </span>

                                <span className="relative group/tip inline-flex">
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyGrn(grp)}
                                    disabled={isVerifying || !grp.grnId}
                                    aria-label={isVerifying ? 'Verifying...' : 'Verify'}
                                    className="group w-8 h-8 inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-400 dark:hover:border-emerald-700 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 shadow-2xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isVerifying ? (
                                      <Loader2 size={14} className="animate-spin text-emerald-600" />
                                    ) : (
                                      <span className="w-4 h-4 rounded border border-slate-400 dark:border-slate-500 group-hover:border-emerald-500 flex items-center justify-center bg-slate-50 dark:bg-slate-800 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/50 transition-colors">
                                        <Check size={11} className="text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400" />
                                      </span>
                                    )}
                                  </button>
                                  <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                    {isVerifying ? 'Verifying...' : `Verify (${grp.invoiceNumber})`}
                                  </span>
                                </span>
                              </div>
                            )}
                          </td>

                          {/* BARCODE (Last Column, Icon-only with hover tooltip) */}
                          <td className="py-3 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <span className="relative group/tip inline-flex">
                              <button
                                type="button"
                                onClick={() => setBarcodeModalInvoice({
                                  invoiceNumber: grp.invoiceNumber,
                                  invoiceDate: grp.invoiceDate,
                                  grnNumber: grp.grnNumber,
                                  grnDate: grp.grnDate,
                                  warehouseName: grp.warehouseName,
                                  supplierName: grp.supplierName,
                                  totalQty: grp.totalQty,
                                  totalReceivedQty: grp.totalReceivedQty,
                                  totalValue: grp.totalValue,
                                })}
                                aria-label="Print Barcode"
                                className="w-8 h-8 inline-flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-2xs hover:shadow-xs transition-all active:scale-95 cursor-pointer"
                              >
                                <Barcode size={15} className="stroke-[2.2]" />
                              </button>
                              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full right-0 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                Print Barcode ({grp.invoiceNumber})
                              </span>
                            </span>
                          </td>
                        </tr>

                        {/* EXPANDED CHILD ITEMS TABLE */}
                        {isExpanded && (
                          <tr>
                            <td colSpan={12} className="p-0 bg-slate-50/30 dark:bg-slate-950/40">
                              <div className="p-3 pl-8 pr-4 border-b border-slate-200/60 dark:border-slate-800">
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs">
                                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                      <span>
                                        Inwarded Products for Invoice: <strong className="text-slate-800 dark:text-slate-200 font-mono">{grp.invoiceNumber}</strong>
                                      </span>
                                      <span className="text-slate-400 font-normal normal-case">
                                        Supplier: <strong className="text-slate-700 dark:text-slate-200">{grp.supplierName}</strong>
                                      </span>
                                      {grp.grnId ? (
                                        <span className="text-slate-400 font-mono font-normal normal-case">
                                          GRN ID: #{grp.grnId}
                                        </span>
                                      ) : null}
                                      {(grp.invoiceDiscountAmount || 0) > 0 && (() => {
                                        const invTotals = computeInvoiceTotals({
                                          itemsTotalValue: grp.totalValue,
                                          invoiceDiscountAmount: grp.invoiceDiscountAmount,
                                          invoiceDiscountType: grp.invoiceDiscountType,
                                        });
                                        return (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60 normal-case">
                                            Items: {formatCurrency(invTotals.subtotal)} &bull; Inv Disc: -{formatCurrency(invTotals.discountValue)} (
                                            {invTotals.discountType === 'FIXED'
                                              ? 'FIXED'
                                              : `${round2(invTotals.discountAmount)}%`}
                                            ) &bull; Net: {formatCurrency(grp.grandTotal)}
                                          </span>
                                        );
                                      })()}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {isEditable && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => setAddingItemsGrn(grp)}
                                            className="inline-flex items-center gap-1 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all active:scale-95 cursor-pointer"
                                          >
                                            <Plus size={13} />
                                            <span>Add Line Item</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingHeaderGrn(grp)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                                          >
                                            <Edit3 size={12} />
                                            <span>Edit Header</span>
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setBarcodeModalInvoice({
                                          invoiceNumber: grp.invoiceNumber,
                                          invoiceDate: grp.invoiceDate,
                                          grnNumber: grp.grnNumber,
                                          grnDate: grp.grnDate,
                                          warehouseName: grp.warehouseName,
                                          supplierName: grp.supplierName,
                                          totalQty: grp.totalQty,
                                          totalReceivedQty: grp.totalReceivedQty,
                                          totalValue: grp.totalValue,
                                        })}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all active:scale-95 cursor-pointer"
                                      >
                                        <Barcode size={13} className="stroke-[2.2]" />
                                        <span>Barcode Summary & Print</span>
                                      </button>
                                    </div>
                                  </div>
                                  <div className="overflow-x-auto scrollbar-thin">
                                    <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                                      <thead>
                                        <tr className="bg-slate-100/70 dark:bg-slate-800/60 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                                          <th className="py-2 px-3 text-right">Prev Price</th>
                                          <th className="py-2 px-3">
                                            <button
                                              type="button"
                                              onClick={() => setProductNameSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                                              className="inline-flex items-center gap-1 uppercase hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                              title={`Sorted by Product Name (${productNameSortOrder.toUpperCase()}). Click to toggle.`}
                                            >
                                              <span>Product</span>
                                              {productNameSortOrder === 'asc' ? (
                                                <ArrowUp size={12} className="text-blue-600 dark:text-blue-400" />
                                              ) : (
                                                <ArrowDown size={12} className="text-blue-600 dark:text-blue-400" />
                                              )}
                                            </button>
                                          </th>
                                          <th className="py-2 px-3 text-right">Cost Pr In Tax</th>
                                          <th className="py-2 px-3">HSN Code</th>
                                          <th className="py-2 px-3 text-right">Inv Qty</th>
                                          <th className="py-2 px-3 text-right">Rec Qty</th>
                                          <th className="py-2 px-3 text-right">Sht Sup</th>
                                          <th className="py-2 px-3 text-right">Txbl Val/Pc</th>
                                          <th className="py-2 px-3 text-right">Txbl Val/Pc (Disc)</th>
                                          <th className="py-2 px-3 text-right">Crtd Txbl/Pc</th>
                                          <th className="py-2 px-3 text-right">Txbl Value*Qty</th>
                                          <th className="py-2 px-3 text-right">Tax %</th>
                                          <th className="py-2 px-3 text-right">Tax Amt</th>
                                          <th className="py-2 px-3 text-right">Total</th>
                                          <th className="py-2 px-3 text-right">Grd Total</th>
                                          <th className="py-2 px-3">Created</th>
                                          <th className="py-2 px-3">Updated</th>
                                          <th className="py-2 px-3 text-center">Action</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-800 dark:text-slate-200">
                                        {grp.items.map((item) => (
                                          <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                                            <td className="py-2 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                                              {formatNullableCurrency(item.previousPrice)}
                                            </td>
                                            <td className="py-2 px-3">
                                              <div className="font-bold text-slate-900 dark:text-slate-100" title={item.productName}>
                                                {item.productName}
                                              </div>
                                              <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                                                {item.productCode || 'N/A'}
                                              </div>
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                                              {formatNullableCurrency(
                                                computeDiscountedCostPriceInclTax({
                                                  costPriceInclTax: item.costPriceInclTax,
                                                  invoiceQty: item.invoiceQty,
                                                  taxPercentage: item.taxPercentage,
                                                  discountAmount: item.discountAmount,
                                                  discountType: item.discountType,
                                                })
                                              )}
                                            </td>
                                            <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                                              {item.hsnCode || '—'}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                                              {item.invoiceQty}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                              {item.receivedQty}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono">
                                              {item.shortSupply > 0 ? (
                                                <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-red-50 dark:bg-red-950/40 text-red-600 border border-red-200">
                                                  -{item.shortSupply}
                                                </span>
                                              ) : (
                                                <span className="text-slate-400">0</span>
                                              )}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                                              {formatCurrency(item.unitPrice)}
                                            </td>
                                            <td className="py-2 px-3 text-right">
                                              {(() => {
                                                const discAmt = Math.max(0, Number(item.discountAmount) || 0);
                                                const discType = item.discountType || 'PERCENTAGE';
                                                const netUnitPrice = computeDiscountedUnitPrice({
                                                  unitPrice: item.unitPrice,
                                                  invoiceQty: item.invoiceQty,
                                                  discountAmount: discAmt,
                                                  discountType: discType,
                                                });
                                                return (
                                                  <div>
                                                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                                      {formatCurrency(netUnitPrice)}
                                                    </div>
                                                    {discAmt > 0 ? (
                                                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 mt-0.5">
                                                        {discType === 'FIXED'
                                                          ? `${formatCurrency(discAmt)} (${discType})`
                                                          : `${round2(discAmt)}% (${discType})`}
                                                      </span>
                                                    ) : (
                                                      <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                                                        {discType === 'FIXED'
                                                          ? `₹0.00 (${discType})`
                                                          : `0% (${discType})`}
                                                      </div>
                                                    )}
                                                  </div>
                                                );
                                              })()}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                                              {formatNullableCurrency(item.correctedUnitPrice)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                                              {formatNullableCurrency(item.taxableValueWithQty)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                                              {item.taxPercentage !== null && item.taxPercentage !== undefined ? `${item.taxPercentage}%` : '0%'}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                                              {formatNullableCurrency(item.taxAmount)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                              {formatCurrency(item.totalValue)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                                              {formatCurrency(grp.grandTotal)}
                                            </td>
                                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300 text-[11px]">
                                              {item.createdBy || '—'}
                                            </td>
                                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300 text-[11px]">
                                              {item.updatedBy || '—'}
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                              <div className="inline-flex items-center gap-1 justify-center">
                                                {isEditable ? (
                                                  <>
                                                    <span className="relative group/tip inline-flex">
                                                      <button
                                                        type="button"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setEditingLineItem(item);
                                                        }}
                                                        aria-label="Edit Item"
                                                        className="w-7 h-7 inline-flex items-center justify-center hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg text-blue-600 dark:text-blue-400 transition-colors cursor-pointer"
                                                      >
                                                        <Edit3 size={14} />
                                                      </button>
                                                      <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                                        Edit Item
                                                      </span>
                                                    </span>

                                                    <span className="relative group/tip inline-flex">
                                                      <button
                                                        type="button"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setDeletingLineItemForce(false);
                                                          setDeletingLineItem(item);
                                                        }}
                                                        aria-label="Delete Item"
                                                        className="w-7 h-7 inline-flex items-center justify-center hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                                                      >
                                                        <Trash2 size={14} />
                                                      </button>
                                                      <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                                        Delete Item
                                                      </span>
                                                    </span>
                                                  </>
                                                ) : (
                                                  <span className="relative group/tip inline-flex">
                                                    <span
                                                      aria-label="Locked"
                                                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/60"
                                                    >
                                                      <Lock size={13} />
                                                    </span>
                                                    <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                                      Locked
                                                    </span>
                                                  </span>
                                                )}

                                                <span className="relative group/tip inline-flex">
                                                  <button
                                                    type="button"
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      setBarcodeModalInvoice({
                                                        invoiceNumber: grp.invoiceNumber,
                                                        invoiceDate: grp.invoiceDate,
                                                        grnNumber: grp.grnNumber,
                                                        grnDate: grp.grnDate,
                                                        warehouseName: grp.warehouseName,
                                                        supplierName: grp.supplierName,
                                                        totalQty: grp.totalQty,
                                                        totalReceivedQty: grp.totalReceivedQty,
                                                        totalValue: grp.totalValue,
                                                        initialProductId: item.productId,
                                                      });
                                                    }}
                                                    aria-label="Print Barcode"
                                                    className="w-7 h-7 inline-flex items-center justify-center hover:bg-emerald-100 dark:hover:bg-emerald-950/50 rounded-lg text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer"
                                                  >
                                                    <Barcode size={14} />
                                                  </button>
                                                  <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 absolute bottom-full right-0 mb-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-lg z-30">
                                                    Print Barcode
                                                  </span>
                                                </span>

                                                {canForceDeleteItem && (
                                                  <button
                                                    type="button"
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      setDeletingLineItemForce(true);
                                                      setDeletingLineItem(item);
                                                    }}
                                                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 transition-colors cursor-pointer whitespace-nowrap"
                                                  >
                                                    Delete
                                                  </button>
                                                )}
                                              </div>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* =================================================================== */}
          {/* FOOTER BAR */}
          {/* =================================================================== */}
          <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-slate-50/50 dark:bg-slate-950/20 shrink-0">
            <div className="text-slate-500 dark:text-slate-400 font-medium">
              {viewAll ? (
                <span>Showing <span className="font-bold text-blue-600 dark:text-blue-400">All {reportItems.length} Supplier Invoice GRN Items</span></span>
              ) : (
                <span>Showing page <span className="font-bold text-slate-800 dark:text-slate-100">{page + 1}</span> ({reportItems.length} items loaded across {groupedInvoices.length} invoices)</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Rows Per Page Selector */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Rows per page:</span>
                <select
                  value={viewAll ? 'ALL' : size}
                  onChange={(e) => {
                    if (e.target.value === 'ALL') {
                      setViewAll(true);
                    } else {
                      setViewAll(false);
                      setSize(Number(e.target.value));
                    }
                    setPage(0);
                  }}
                  className="h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer text-slate-800 dark:text-slate-200 shadow-2xs"
                >
                  <option value={10}>10 rows</option>
                  <option value={20}>20 rows</option>
                  <option value={50}>50 rows</option>
                  <option value={100}>100 rows</option>
                  <option value="ALL">✨ All Invoices</option>
                </select>
              </div>

              {!viewAll ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                    disabled={page === 0 || loading}
                    className="flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-xl font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    <ChevronLeft size={16} /> Previous
                  </button>

                  <span className="px-3 py-1 bg-slate-200/60 dark:bg-slate-800 rounded-lg font-bold font-mono text-slate-700 dark:text-slate-300">
                    Page {page + 1}
                  </span>

                  <button
                    onClick={() => setPage((prev) => prev + 1)}
                    disabled={!hasNextPage || loading}
                    className="flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-xl font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              ) : null}
            </div>
          </div>

        </div>

        {/* =================================================================== */}
        {/* BARCODE PRINTING MODAL */}
        {/* =================================================================== */}
        <BarcodePrintModal
          open={!!barcodeModalInvoice}
          onClose={() => setBarcodeModalInvoice(null)}
          invoice={barcodeModalInvoice}
        />

        {/* =================================================================== */}
        {/* EDIT GRN HEADER MODAL (PUT /stock/grn/{id}) */}
        {/* =================================================================== */}
        <EditGrnHeaderModal
          grn={editingHeaderGrn}
          xUser={xUser}
          warehouses={warehouseOptions}
          suppliers={supplierOptions}
          onClose={() => setEditingHeaderGrn(null)}
          onSuccess={() => {
            if (editingHeaderGrn?.grnId) {
              autoExpandGroupKeyRef.current = `GRN_${editingHeaderGrn.grnId}`;
            }
            setEditingHeaderGrn(null);
            fetchReportData();
          }}
          onDuplicateConflict={(conflictCtx) => {
            setEditingHeaderGrn(null);
            setPendingMerge(conflictCtx);
          }}
        />

        {/* =================================================================== */}
        {/* MERGE GRN MODAL (POST /stock/grn/merge) */}
        {/* =================================================================== */}
        <MergeGrnModal
          pendingMerge={pendingMerge}
          manualSourceGrn={manualMergeGrn}
          allGrns={groupedInvoices}
          xUser={xUser}
          onClose={() => {
            setPendingMerge(null);
            setManualMergeGrn(null);
          }}
          onMerged={(mergedGrn?: GrnDetailDto | null) => {
            if (mergedGrn?.id) {
              autoExpandGroupKeyRef.current = `GRN_${mergedGrn.id}`;
            } else if (pendingMerge?.targetGrn?.id) {
              autoExpandGroupKeyRef.current = `GRN_${pendingMerge.targetGrn.id}`;
            }
            setPendingMerge(null);
            setManualMergeGrn(null);
            fetchReportData();
          }}
        />

        {/* =================================================================== */}
        {/* ADD LINE ITEMS MODAL (POST /stock/grn/{id}/items) */}
        {/* =================================================================== */}
        <AddGrnItemsModal
          grn={addingItemsGrn}
          xUser={xUser}
          onClose={() => setAddingItemsGrn(null)}
          onSuccess={() => {
            if (addingItemsGrn?.grnId) {
              autoExpandGroupKeyRef.current = `GRN_${addingItemsGrn.grnId}`;
            }
            setAddingItemsGrn(null);
            fetchReportData();
          }}
        />

        {/* =================================================================== */}
        {/* EDIT GRN LINE ITEM MODAL (PUT /stock/grn/{id}/items/{itemId}) */}
        {/* =================================================================== */}
        <EditGrnLineItemModal
          item={editingLineItem}
          xUser={xUser}
          onClose={() => setEditingLineItem(null)}
          onSuccess={() => {
            if (editingLineItem?.grnId) {
              autoExpandGroupKeyRef.current = `GRN_${editingLineItem.grnId}`;
            }
            setEditingLineItem(null);
            fetchReportData();
          }}
        />

        {/* =================================================================== */}
        {/* DELETE GRN LINE ITEM MODAL (DELETE /stock/grn/{id}/items/{itemId}) */}
        {/* =================================================================== */}
        <DeleteGrnLineItemModal
          item={deletingLineItem}
          xUser={xUser}
          force={deletingLineItemForce}
          onClose={() => {
            setDeletingLineItem(null);
            setDeletingLineItemForce(false);
          }}
          onSuccess={() => {
            if (deletingLineItem?.grnId) {
              autoExpandGroupKeyRef.current = `GRN_${deletingLineItem.grnId}`;
            }
            setDeletingLineItem(null);
            setDeletingLineItemForce(false);
            fetchReportData();
          }}
        />

      </div>
  );
}
