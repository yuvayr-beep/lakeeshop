'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Truck,
  Send,
  FileCheck2,
  Clock,
  CheckCircle2,
  Search,
  RefreshCw,
  Download,
  UploadCloud,
  Package,
  Calendar,
  ExternalLink,
  Loader2,
  Copy,
  Check,
  Building2,
  ChevronDown,
  X,
  User,
  MapPin,
  Tag,
  Mail,
  Layers,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  externalFulfillmentService,
  buildExternalDownloadUrl,
} from '@/services/externalFulfillment.service';
import { ExternalNavHeader } from './ExternalNavHeader';
import { UpdateShippingModal } from './UpdateShippingModal';
import { MarkDeliveredModal } from './MarkDeliveredModal';
import { SendToSupplierConfirmModal } from './SendToSupplierConfirmModal';
import { MarkSupplierOrderModal } from './MarkSupplierOrderModal';
import {
  ExternalFulfillmentType,
  ExternalOrderItem,
  ExternalSupplierBatchLog,
  BrandSummary,
  BrandDetail,
} from '@/types/externalFulfillment';

export type SupplierTabType = 'pending' | 'batches' | 'awaiting-awb' | 'in-transit' | 'delivered';

interface SupplierFulfillmentClientProps {
  initialTab?: SupplierTabType;
}

const getTodayDateStr = (): string => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const hasValue = (val?: string | null): boolean => Boolean(val && val.trim().length > 0);

const isOrderDelivered = (item: ExternalOrderItem): boolean => item.executionStatus === 7;
const isOrderInTransit = (item: ExternalOrderItem): boolean =>
  !isOrderDelivered(item) && item.executionStatus === 5;
const isOrderAwaitingAwb = (item: ExternalOrderItem): boolean =>
  !isOrderDelivered(item) &&
  !isOrderInTransit(item) &&
  (Boolean(item.emailSent) || hasValue(item.batchNo));
const isOrderPendingDispatch = (item: ExternalOrderItem): boolean =>
  !isOrderDelivered(item) &&
  !isOrderInTransit(item) &&
  !item.emailSent &&
  !hasValue(item.batchNo);

export const SupplierFulfillmentClient: React.FC<SupplierFulfillmentClientProps> = ({
  initialTab = 'pending',
}) => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SupplierTabType>(initialTab);

  // Sync tab with prop change (e.g. when navigated via sidebar menu)
  useEffect(() => {
    if (initialTab && initialTab !== activeTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Loading & Data states
  const [loading, setLoading] = useState<boolean>(false);
  const [orders, setOrders] = useState<ExternalOrderItem[]>([]);
  const [batches, setBatches] = useState<ExternalSupplierBatchLog[]>([]);
  const [apiBrands, setApiBrands] = useState<BrandSummary[]>([]);
  const [loadingBrands, setLoadingBrands] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [shipModeFilter, setShipModeFilter] = useState<string>('ALL');
  const [isBrandOpen, setIsBrandOpen] = useState<boolean>(false);
  const [brandFilterSearch, setBrandFilterSearch] = useState<string>('');
  const brandDropdownRef = React.useRef<HTMLDivElement>(null);
  const [exportingFullExcel, setExportingFullExcel] = useState<boolean>(false);
  const [exportingSupplierExcel, setExportingSupplierExcel] = useState<boolean>(false);
  const [downloadingBatchId, setDownloadingBatchId] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Selected execution IDs for Pending Dispatch batch sending
  const [selectedExecutionIds, setSelectedExecutionIds] = useState<number[]>([]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (brandDropdownRef.current && !brandDropdownRef.current.contains(event.target as Node)) {
        setIsBrandOpen(false);
      }
    };
    if (isBrandOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isBrandOpen]);

  // Pagination states
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize] = useState<number>(15);

  // Modals state
  const [showSendModal, setShowSendModal] = useState<boolean>(false);
  const [showMarkModal, setShowMarkModal] = useState<boolean>(false);
  const [showShippingModal, setShowShippingModal] = useState<boolean>(false);
  const [showDeliveredModal, setShowDeliveredModal] = useState<boolean>(false);

  // Selected item for modals
  const [selectedOrder, setSelectedOrder] = useState<ExternalOrderItem | null>(null);

  // Assigned Date filters (maps to assignedDateFrom / assignedDateTo on /pending and fromDate / toDate on /batches)
  const [assignedDateFrom, setAssignedDateFrom] = useState<string>(() => getTodayDateStr());
  const [assignedDateTo, setAssignedDateTo] = useState<string>(() => getTodayDateStr());

  // Fetch external supplier orders via GET /order/external-fulfillment/pending,
  // sent batches via GET /order/external-fulfillment/batches, and brands via /order/external-fulfillment/brands
  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadingBrands(true);
    try {
      const [rawPendingOrders, batchLogs, brandsData] = await Promise.all([
        externalFulfillmentService.getPendingSupplierOrders({
          externalFulfillmentType: ExternalFulfillmentType.EXTERNAL_SUPPLIER,
          assignedDateFrom: assignedDateFrom || undefined,
          assignedDateTo: assignedDateTo || undefined,
          shipMode: shipModeFilter !== 'ALL' ? shipModeFilter : undefined,
        }),
        externalFulfillmentService
          .getSentBatches({
            fromDate: assignedDateFrom || undefined,
            toDate: assignedDateTo || undefined,
          })
          .catch((err) => {
            console.warn('Failed to fetch sent batches:', err);
            return [] as ExternalSupplierBatchLog[];
          }),
        externalFulfillmentService.getBrands(),
      ]);

      setApiBrands(brandsData || []);
      setBatches(batchLogs || []);

      const brandSummaryMap = new Map<string, BrandSummary>();
      (brandsData || []).forEach((b) => {
        if (b.brandId !== undefined && b.brandId !== null) {
          brandSummaryMap.set(String(b.brandId), b);
        }
      });

      const supplierRows = (rawPendingOrders || []).filter((apiItem: any) => {
        if (!apiItem) return false;
        const extType = Number(
          apiItem.extType ??
            apiItem.externalFulfillmentType ??
            apiItem.external_fulfillment_type ??
            1
        );
        return extType === ExternalFulfillmentType.EXTERNAL_SUPPLIER;
      });

      const items: ExternalOrderItem[] = supplierRows.map((apiItem: any, index: number) => {
        const execId = Number(
          apiItem.executionId ?? apiItem.id ?? apiItem.execution_id ?? index + 1
        );
        const resolvedExecStatus = Number(
          apiItem.execStatus ?? apiItem.executionStatus ?? apiItem.execution_status ?? 4
        );

        const rawBrandId = apiItem.brandId ?? apiItem.brand_id ?? null;
        const numericBrandId =
          rawBrandId !== null && rawBrandId !== undefined && !Number.isNaN(Number(rawBrandId))
            ? Number(rawBrandId)
            : null;
        const rawBrandName = apiItem.brandName ?? apiItem.brand_name ?? apiItem.brand ?? null;

        const rawProductCode =
          apiItem.productCode ||
          apiItem.clientProductCode ||
          apiItem.product_code ||
          apiItem.client_product_code ||
          apiItem.sku ||
          null;
        const rawClientProductCode =
          apiItem.clientProductCode || apiItem.client_product_code || null;
        const rawProductName =
          apiItem.productName ||
          apiItem.clientProductName ||
          apiItem.alternateProductName ||
          apiItem.baseProductName ||
          apiItem.product_name ||
          apiItem.client_product_name ||
          apiItem.skuName ||
          apiItem.itemName ||
          null;
        const rawClientProductName =
          apiItem.clientProductName || apiItem.client_product_name || null;

        const firstName =
          apiItem.firstName ?? apiItem.customerFirstName ?? apiItem.customer_first_name;
        const lastName = apiItem.lastName ?? apiItem.customerLastName ?? apiItem.customer_last_name;

        return {
          id: `ext_exec_${execId}_${index}`,
          executionId: execId,
          executionRefNo: apiItem.executionRefNo || apiItem.execution_ref_no || `EXE${execId}`,
          packRefNo:
            apiItem.packRefNo ||
            apiItem.pack_ref_no ||
            apiItem.childOrderRefNo ||
            apiItem.child_order_ref_no ||
            null,
          clientOrderNo:
            apiItem.clientOrderNo ||
            apiItem.client_order_no ||
            apiItem.poNumber ||
            apiItem.po_number ||
            null,
          orderRefNo: apiItem.orderRefNo || apiItem.order_ref_no || null,
          productCode: rawProductCode,
          productName: rawProductName,
          clientProductCode: rawClientProductCode,
          clientProductName: rawClientProductName,
          quantity: Number(
            apiItem.qty ?? apiItem.executionQty ?? apiItem.orderedQty ?? apiItem.quantity ?? 1
          ),
          shipMode: apiItem.shipMode || apiItem.ship_mode || null,
          customerName: firstName
            ? `${firstName} ${lastName || ''}`.trim()
            : apiItem.customerName || apiItem.customer_name || 'Customer',
          addr1: apiItem.addr1 || null,
          addr2: apiItem.addr2 || null,
          addr3: apiItem.addr3 || null,
          addr4: apiItem.addr4 || null,
          mobile: apiItem.mobile || null,
          city: apiItem.city || '',
          state: apiItem.state || '',
          pincode: apiItem.pincode || apiItem.zip || '',
          isExternalFulfillment: Boolean(apiItem.isExternalFulfillment ?? true),
          externalFulfillmentType: Number(apiItem.extType ?? apiItem.externalFulfillmentType ?? 1),
          fulfillmentSource: apiItem.fulfillmentSource ? Number(apiItem.fulfillmentSource) : 2,
          courierId: apiItem.courierId ?? 1,
          courierName: apiItem.courierName || 'External Courier',
          externalCourierName: apiItem.externalCourierName || apiItem.courierName || null,
          courierAssignDate: apiItem.courierAssignDate || null,
          awbNumber: apiItem.awbNumber || null,
          executionStatus: resolvedExecStatus,
          executionStatusName:
            apiItem.executionStatusName ||
            (resolvedExecStatus === 7
              ? 'DELIVERED'
              : resolvedExecStatus === 5
                ? 'AWB_ASSIGNED'
                : resolvedExecStatus === 4
                  ? 'COURIER_ASSIGNED'
                  : 'ACCEPTED'),
          batchNo: apiItem.batchNo || apiItem.externalFulfillmentBatchNo || null,
          emailSent:
            apiItem.emailSent !== undefined && apiItem.emailSent !== null
              ? Boolean(apiItem.emailSent)
              : Boolean(apiItem.batchNo || apiItem.externalFulfillmentBatchNo),
          clientName: apiItem.clientName || null,
          businessUnitName: apiItem.businessUnitName || null,
          brandId: numericBrandId,
          brandName: rawBrandName,
          brandEmail: apiItem.brandEmail || null,
          brandCcEmails: apiItem.brandCcEmails || null,
          supplierId: apiItem.supplierId || null,
          supplierCode: apiItem.supplierCode || null,
          supplierName: apiItem.supplierName || apiItem.clientName || 'Assigned Supplier',
          sentDate: apiItem.sentDate || apiItem.courierAssignDate || null,
          awbAssignDate: apiItem.awbAssignDate || null,
          deliveryDate: apiItem.deliveryDate || null,
          orderDate: apiItem.orderDate || assignedDateFrom || null,
          remarks: apiItem.remarks || null,
        };
      });

      // Fallback product lookup only for rows missing brandId/brandName/productName
      const skusNeedingDetails = Array.from(
        new Set(
          items
            .filter(
              (o) =>
                (!o.brandId || !o.brandName || !o.productName) &&
                o.productCode &&
                o.productCode !== 'PROD-EXT'
            )
            .map((o) => o.productCode!)
        )
      );

      if (skusNeedingDetails.length > 0) {
        const products = await externalFulfillmentService.getProductsBySkusBulk(skusNeedingDetails);
        const productBySku = new Map<string, any>();
        products.forEach((p) => {
          [p.defaultSku, p.productCode, p.skuCode].forEach((code) => {
            if (code) productBySku.set(String(code).trim().toLowerCase(), p);
          });
        });

        items.forEach((item) => {
          if (item.productCode) {
            const matchedProd = productBySku.get(item.productCode.trim().toLowerCase());
            if (matchedProd) {
              if (!item.productName) {
                item.productName =
                  matchedProd.baseProductName ||
                  matchedProd.productName ||
                  matchedProd.name ||
                  null;
              }
              if (!item.brandId && (matchedProd.brandId ?? matchedProd.brand_id)) {
                const parsedId = Number(matchedProd.brandId ?? matchedProd.brand_id);
                if (!Number.isNaN(parsedId)) item.brandId = parsedId;
              }
              if (!item.brandName && (matchedProd.brandName ?? matchedProd.brand_name)) {
                item.brandName = matchedProd.brandName ?? matchedProd.brand_name;
              }
            }
          }
        });
      }

      // Only enrich brand metadata via /prod/brands/{id} when /pending row lacked brandName or brandEmail
      const brandIdsNeedingDetails = Array.from(
        new Set(
          items
            .filter((o) => o.brandId && (!o.brandName || !o.brandEmail))
            .map((o) => o.brandId as number)
        )
      );

      const brandDetailMap = new Map<string, BrandDetail>();
      if (brandIdsNeedingDetails.length > 0) {
        const brandDetails = await Promise.all(
          brandIdsNeedingDetails.map((id) => externalFulfillmentService.getBrandById(id))
        );
        brandDetails.forEach((detail) => {
          if (detail && detail.brandId) {
            brandDetailMap.set(String(detail.brandId), detail);
          }
        });
      }

      const enrichedItems = items.map((item) => {
        const key = item.brandId ? String(item.brandId) : '';
        const summaryBrand = key ? brandSummaryMap.get(key) : undefined;
        const detailBrand = key ? brandDetailMap.get(key) : undefined;

        return {
          ...item,
          productCode: item.productCode || item.clientProductCode || 'PROD-EXT',
          productName: item.productName || item.clientProductName || 'Supplier Direct Item',
          brandName: item.brandName || detailBrand?.brandName || summaryBrand?.brandName || null,
          brandDescription: detailBrand?.description ?? summaryBrand?.description ?? null,
          brandLogoUrl: detailBrand?.logoUrl ?? summaryBrand?.logoUrl ?? null,
          brandEmail: item.brandEmail || detailBrand?.email || summaryBrand?.email || null,
          brandCcEmails:
            item.brandCcEmails ||
            detailBrand?.ccEmail ||
            detailBrand?.ccEmails ||
            summaryBrand?.ccEmails ||
            summaryBrand?.ccEmail ||
            null,
        };
      });

      setOrders(enrichedItems);
      setSelectedExecutionIds([]);
    } catch (err: any) {
      console.error('Failed to load supplier fulfillment data:', err);
      toast.error('Failed to load external supplier orders from server');
    } finally {
      setLoading(false);
      setLoadingBrands(false);
    }
  }, [assignedDateFrom, assignedDateTo, shipModeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Combined refresh handler
  const handleRefresh = async () => {
    await loadData();
    toast.success('Refreshed orders, sent batches, and brands list');
  };

  // Export external orders to Excel (Full Report or 13-Column Supplier PO format)
  const handleExportExcel = async (supplierFormat: boolean) => {
    if (supplierFormat) {
      setExportingSupplierExcel(true);
    } else {
      setExportingFullExcel(true);
    }
    try {
      const activeStatus =
        activeTab === 'in-transit' ? 5 : activeTab === 'delivered' ? 7 : undefined;

      const filename = await externalFulfillmentService.downloadExternalOrdersExcel({
        brandId: selectedBrand !== 'ALL' ? selectedBrand : undefined,
        shipMode: shipModeFilter !== 'ALL' ? shipModeFilter : undefined,
        assignedDateFrom: assignedDateFrom || undefined,
        assignedDateTo: assignedDateTo || undefined,
        executionStatus: activeStatus,
        pendingAwbOnly: activeTab === 'pending' || activeTab === 'awaiting-awb' ? true : undefined,
        emailSent:
          activeTab === 'pending' ? false : activeTab === 'awaiting-awb' ? true : undefined,
        externalFulfillmentType: ExternalFulfillmentType.EXTERNAL_SUPPLIER,
        supplierFormat,
      });

      toast.success(`Export downloaded successfully: ${filename}`);
    } catch (err: any) {
      console.error('Failed to export external orders:', err);
      toast.error('Failed to export external orders Excel');
    } finally {
      setExportingFullExcel(false);
      setExportingSupplierExcel(false);
    }
  };

  const handleDownloadSentBatch = async (batch: ExternalSupplierBatchLog) => {
    setDownloadingBatchId(batch.id);
    try {
      const filename = await externalFulfillmentService.downloadBatchFile(
        batch.id,
        `po_${batch.batchNo || batch.id}.xlsx`
      );
      toast.success(`Downloaded batch PO: ${filename}`);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to download batch PO Excel';
      toast.error(msg);
    } finally {
      setDownloadingBatchId(null);
    }
  };

  // Unified brand options: fetched live from /order/external-fulfillment/brands API + fallback from orders/batches
  const brandOptions = useMemo(() => {
    const list: {
      brandId: number | string;
      brandName: string;
      email?: string | null;
      ccEmails?: string | null;
    }[] = apiBrands.map((b) => ({
      brandId: b.brandId,
      brandName: b.brandName || `Brand #${b.brandId}`,
      email: b.email,
      ccEmails: b.ccEmails,
    }));

    orders.forEach((o) => {
      if (
        o.brandName &&
        !list.some((l) => l.brandName.toLowerCase() === o.brandName!.toLowerCase())
      ) {
        list.push({
          brandId: o.brandId || o.brandName,
          brandName: o.brandName,
        });
      }
    });

    batches.forEach((b) => {
      if (
        b.brandName &&
        !list.some((l) => l.brandName.toLowerCase() === b.brandName!.toLowerCase())
      ) {
        list.push({
          brandId: b.brandId || b.brandName,
          brandName: b.brandName,
        });
      }
    });

    return list;
  }, [apiBrands, orders, batches]);

  // Filtered brand options based on search within dropdown
  const filteredBrandOptions = useMemo(() => {
    if (!brandFilterSearch.trim()) return brandOptions;
    const q = brandFilterSearch.toLowerCase().trim();
    return brandOptions.filter(
      (b) =>
        b.brandName.toLowerCase().includes(q) ||
        String(b.brandId).includes(q) ||
        (b.email && b.email.toLowerCase().includes(q))
    );
  }, [brandOptions, brandFilterSearch]);

  // Currently selected brand object
  const selectedBrandObj = useMemo(() => {
    if (selectedBrand === 'ALL') return null;
    return brandOptions.find(
      (b) =>
        String(b.brandId) === selectedBrand ||
        b.brandName.toLowerCase() === selectedBrand.toLowerCase()
    );
  }, [brandOptions, selectedBrand]);

  // Tab switching handler that also synchronizes route
  const handleTabChange = (tab: SupplierTabType) => {
    setActiveTab(tab);
    setCurrentPage(1);
    setSelectedExecutionIds([]);
    router.push(`/admin/orders/external-management/supplier/${tab}`);
  };

  // Filter orders by active tab (mutually exclusive stages matching new backend lifecycle)
  const tabFilteredOrders = useMemo(() => {
    return orders.filter((item) => {
      if (activeTab === 'pending') return isOrderPendingDispatch(item);
      if (activeTab === 'awaiting-awb') return isOrderAwaitingAwb(item);
      if (activeTab === 'in-transit') return isOrderInTransit(item);
      if (activeTab === 'delivered') return isOrderDelivered(item);
      return false;
    });
  }, [orders, activeTab]);

  // Search, Ship Mode & Brand filtered order list
  const filteredOrders = useMemo(() => {
    return tabFilteredOrders.filter((item) => {
      if (selectedBrand !== 'ALL') {
        const targetName =
          selectedBrandObj?.brandName?.toLowerCase().trim() || selectedBrand.toLowerCase().trim();
        const targetId = selectedBrandObj?.brandId ? String(selectedBrandObj.brandId) : null;

        const matchesBrand = Boolean(
          (targetId && item.brandId && String(item.brandId) === targetId) ||
          (item.brandName && item.brandName.toLowerCase().trim() === targetName) ||
          (item.brandName && item.brandName.toLowerCase().includes(targetName)) ||
          (item.productName && item.productName.toLowerCase().includes(targetName))
        );
        if (!matchesBrand) return false;
      }

      if (shipModeFilter !== 'ALL') {
        if ((item.shipMode || '').toUpperCase() !== shipModeFilter.toUpperCase()) {
          return false;
        }
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        item.executionRefNo?.toLowerCase().includes(q) ||
        item.packRefNo?.toLowerCase().includes(q) ||
        item.clientOrderNo?.toLowerCase().includes(q) ||
        item.orderRefNo?.toLowerCase().includes(q) ||
        item.brandName?.toLowerCase().includes(q) ||
        item.clientName?.toLowerCase().includes(q) ||
        item.businessUnitName?.toLowerCase().includes(q) ||
        item.productName?.toLowerCase().includes(q) ||
        item.productCode?.toLowerCase().includes(q) ||
        item.customerName?.toLowerCase().includes(q) ||
        item.mobile?.includes(q) ||
        item.awbNumber?.toLowerCase().includes(q) ||
        item.batchNo?.toLowerCase().includes(q)
      );
    });
  }, [tabFilteredOrders, selectedBrand, selectedBrandObj, shipModeFilter, searchQuery]);

  // Filtered batches for Sent Batches tab
  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      if (selectedBrand !== 'ALL') {
        const targetName =
          selectedBrandObj?.brandName?.toLowerCase().trim() || selectedBrand.toLowerCase().trim();
        const targetId = selectedBrandObj?.brandId ? String(selectedBrandObj.brandId) : null;

        const matchesBrand = Boolean(
          (targetId && b.brandId && String(b.brandId) === targetId) ||
          (b.brandName && b.brandName.toLowerCase().trim() === targetName) ||
          (b.brandName && b.brandName.toLowerCase().includes(targetName))
        );
        if (!matchesBrand) return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        b.batchNo?.toLowerCase().includes(q) ||
        b.brandName?.toLowerCase().includes(q) ||
        b.recipientEmail?.toLowerCase().includes(q) ||
        b.ccEmails?.toLowerCase().includes(q) ||
        b.emailStatus?.toLowerCase().includes(q)
      );
    });
  }, [batches, selectedBrand, selectedBrandObj, searchQuery]);

  const activeTotalCount = activeTab === 'batches' ? filteredBatches.length : filteredOrders.length;

  // Paginated list
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  const paginatedBatches = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBatches.slice(start, start + pageSize);
  }, [filteredBatches, currentPage, pageSize]);

  // Counts for tabs
  const tabCounts = useMemo(() => {
    return {
      pending: orders.filter(isOrderPendingDispatch).length,
      batches: batches.length,
      awaitingAwb: orders.filter(isOrderAwaitingAwb).length,
      inTransit: orders.filter(isOrderInTransit).length,
      delivered: orders.filter(isOrderDelivered).length,
    };
  }, [orders, batches]);

  // Selection helpers for Pending Dispatch tab
  const allFilteredPendingSelected = useMemo(() => {
    if (activeTab !== 'pending' || filteredOrders.length === 0) return false;
    return filteredOrders.every((o) => selectedExecutionIds.includes(o.executionId));
  }, [activeTab, filteredOrders, selectedExecutionIds]);

  const toggleSelectAllPending = () => {
    if (allFilteredPendingSelected) {
      setSelectedExecutionIds([]);
    } else {
      setSelectedExecutionIds(filteredOrders.map((o) => o.executionId));
    }
  };

  const toggleSelectExecution = (executionId: number) => {
    setSelectedExecutionIds((prev) =>
      prev.includes(executionId) ? prev.filter((id) => id !== executionId) : [...prev, executionId]
    );
  };

  // Copy helper
  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
    toast.success('Copied to clipboard');
  };

  const renderEmailStatusBadge = (status: string, errorMessage?: string | null) => {
    const normalized = (status || 'PENDING').toUpperCase();
    if (normalized === 'SENT') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 font-bold text-[11px] border border-emerald-200 dark:border-emerald-900/60">
          <CheckCircle2 size={11} />
          <span>SENT</span>
        </span>
      );
    }
    if (normalized === 'FAILED') {
      return (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-300 font-bold text-[11px] border border-red-200 dark:border-red-900/60">
            <AlertCircle size={11} />
            <span>FAILED</span>
          </span>
          {errorMessage && (
            <div className="text-[10px] text-red-500 max-w-[220px] truncate" title={errorMessage}>
              {errorMessage}
            </div>
          )}
        </div>
      );
    }
    if (normalized === 'SKIPPED') {
      return (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-bold text-[11px] border border-slate-200 dark:border-slate-700">
            <Clock size={11} />
            <span>SKIPPED</span>
          </span>
          {errorMessage && (
            <div className="text-[10px] text-slate-400 max-w-[220px] truncate" title={errorMessage}>
              {errorMessage}
            </div>
          )}
        </div>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 font-bold text-[11px] border border-amber-200 dark:border-amber-900/60">
        <Clock size={11} />
        <span>{normalized}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 w-full pb-16">
      {/* Top Navigation (Supplier-only) */}
      <ExternalNavHeader mode="supplier" activeMainTab="supplier" />

      {/* 5 Sequential Operational Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-2 shadow-xs">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
          {/* Tab 1: Pending Dispatch */}
          <button
            type="button"
            onClick={() => handleTabChange('pending')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'pending'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  activeTab === 'pending'
                    ? 'bg-white/20 text-white'
                    : 'bg-blue-50 dark:bg-blue-950 text-blue-600'
                }`}
              >
                1
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs block truncate">Pending Dispatch</span>
                <span
                  className={`text-[10px] font-medium block truncate ${
                    activeTab === 'pending' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Ready for PO Email
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
                activeTab === 'pending'
                  ? 'bg-white text-blue-700'
                  : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
              }`}
            >
              {tabCounts.pending}
            </span>
          </button>

          {/* Tab 2: Sent Batches */}
          <button
            type="button"
            onClick={() => handleTabChange('batches')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'batches'
                ? 'bg-violet-600 text-white shadow-md shadow-violet-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  activeTab === 'batches'
                    ? 'bg-white/20 text-white'
                    : 'bg-violet-50 dark:bg-violet-950 text-violet-600'
                }`}
              >
                <Layers size={14} />
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs block truncate">Sent Batches</span>
                <span
                  className={`text-[10px] font-medium block truncate ${
                    activeTab === 'batches' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  PO Logs & Re-Download
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
                activeTab === 'batches'
                  ? 'bg-white text-violet-700'
                  : 'bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300'
              }`}
            >
              {tabCounts.batches}
            </span>
          </button>

          {/* Tab 3: Awaiting Supplier AWB */}
          <button
            type="button"
            onClick={() => handleTabChange('awaiting-awb')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'awaiting-awb'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  activeTab === 'awaiting-awb'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-50 dark:bg-amber-950 text-amber-600'
                }`}
              >
                2
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs block truncate">Awaiting AWB</span>
                <span
                  className={`text-[10px] font-medium block truncate ${
                    activeTab === 'awaiting-awb' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  POs Sent to Vendors
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
                activeTab === 'awaiting-awb'
                  ? 'bg-white text-amber-700'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
              }`}
            >
              {tabCounts.awaitingAwb}
            </span>
          </button>

          {/* Tab 4: In Transit */}
          <button
            type="button"
            onClick={() => handleTabChange('in-transit')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'in-transit'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  activeTab === 'in-transit'
                    ? 'bg-white/20 text-white'
                    : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600'
                }`}
              >
                3
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs block truncate">In Transit</span>
                <span
                  className={`text-[10px] font-medium block truncate ${
                    activeTab === 'in-transit' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Active Tracking
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
                activeTab === 'in-transit'
                  ? 'bg-white text-indigo-700'
                  : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
              }`}
            >
              {tabCounts.inTransit}
            </span>
          </button>

          {/* Tab 5: Delivered Archive */}
          <button
            type="button"
            onClick={() => handleTabChange('delivered')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer col-span-2 lg:col-span-1 ${
              activeTab === 'delivered'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  activeTab === 'delivered'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600'
                }`}
              >
                4
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs block truncate">Delivered Archive</span>
                <span
                  className={`text-[10px] font-medium block truncate ${
                    activeTab === 'delivered' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Completed Drop-Ships
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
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

      {/* Action Toolbar for Current Tab */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs">
        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder={
                activeTab === 'batches'
                  ? 'Search Batch No, Brand, Email...'
                  : 'Search Ref, Batch, AWB, Customer...'
              }
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500 font-medium text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Assigned Date Range Filter (assignedDateFrom / assignedDateTo) */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            title={
              activeTab === 'batches'
                ? 'Batch Created Date Range (fromDate / toDate)'
                : 'Courier Assigned Date Range (assignedDateFrom / assignedDateTo)'
            }
          >
            <Calendar size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              type="date"
              value={assignedDateFrom}
              onChange={(e) => {
                setAssignedDateFrom(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              title="Assigned Date From"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={assignedDateTo}
              onChange={(e) => {
                setAssignedDateTo(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              title="Assigned Date To"
            />
            {(assignedDateFrom || assignedDateTo) && (
              <button
                type="button"
                onClick={() => {
                  setAssignedDateFrom('');
                  setAssignedDateTo('');
                  setCurrentPage(1);
                }}
                className="p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Clear date filter to load all dates"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Ship Mode Filter (only for order tabs) */}
          {activeTab !== 'batches' && (
            <select
              value={shipModeFilter}
              onChange={(e) => {
                setShipModeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
              title="Filter by Ship Mode (DP / SURFACE)"
            >
              <option value="ALL">All Ship Modes</option>
              <option value="DP">DP</option>
              <option value="SURFACE">SURFACE</option>
            </select>
          )}

          {/* Searchable Brand Dropdown with List & Filter */}
          <div className="relative" ref={brandDropdownRef}>
            <button
              type="button"
              onClick={() => setIsBrandOpen((prev) => !prev)}
              disabled={loadingBrands && brandOptions.length === 0}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer max-w-[240px] sm:max-w-[280px] ${
                selectedBrand !== 'ALL'
                  ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 ring-2 ring-blue-500/10'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300'
              } disabled:opacity-50`}
              title={selectedBrandObj?.brandName || 'Filter by brand'}
            >
              <Tag
                size={13}
                className={`shrink-0 ${
                  selectedBrand !== 'ALL'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate text-left flex-1">
                {selectedBrand === 'ALL'
                  ? loadingBrands && brandOptions.length === 0
                    ? 'Loading Brands...'
                    : `All Brands (${brandOptions.length})`
                  : selectedBrandObj
                    ? selectedBrandObj.brandName
                    : selectedBrand}
              </span>

              {selectedBrand !== 'ALL' ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedBrand('ALL');
                    setCurrentPage(1);
                  }}
                  className="p-0.5 hover:bg-blue-200/50 dark:hover:bg-blue-900/50 rounded-full text-blue-600 dark:text-blue-400"
                  title="Clear filter"
                >
                  <X size={12} />
                </span>
              ) : (
                <ChevronDown
                  size={13}
                  className={`text-slate-400 transition-transform duration-200 shrink-0 ${
                    isBrandOpen ? 'rotate-180' : ''
                  }`}
                />
              )}
            </button>

            {/* Dropdown Menu with Search */}
            {isBrandOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-72 sm:w-80 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2 animate-in fade-in zoom-in-95 duration-100">
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search brand name or ID..."
                    value={brandFilterSearch}
                    onChange={(e) => setBrandFilterSearch(e.target.value)}
                    autoFocus
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500 font-medium text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                  />
                  {brandFilterSearch && (
                    <button
                      type="button"
                      onClick={() => setBrandFilterSearch('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                <div className="max-h-60 overflow-y-auto space-y-0.5 custom-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBrand('ALL');
                      setCurrentPage(1);
                      setIsBrandOpen(false);
                      setBrandFilterSearch('');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left transition-colors cursor-pointer ${
                      selectedBrand === 'ALL'
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Tag size={13} className="text-slate-400 shrink-0" />
                      <span className="truncate">All Brands</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {brandOptions.length}
                      </span>
                      {selectedBrand === 'ALL' && (
                        <Check size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
                      )}
                    </div>
                  </button>

                  <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

                  {filteredBrandOptions.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      No brands match &quot;{brandFilterSearch}&quot;
                    </div>
                  ) : (
                    filteredBrandOptions.map((b) => {
                      const isSelected =
                        selectedBrand === String(b.brandId) ||
                        selectedBrand.toLowerCase() === b.brandName.toLowerCase();

                      return (
                        <button
                          key={String(b.brandId)}
                          type="button"
                          onClick={() => {
                            setSelectedBrand(String(b.brandId));
                            setCurrentPage(1);
                            setIsBrandOpen(false);
                            setBrandFilterSearch('');
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1 pr-2">
                            <Tag
                              size={13}
                              className={
                                isSelected
                                  ? 'text-blue-600 dark:text-blue-400 shrink-0'
                                  : 'text-slate-400 shrink-0'
                              }
                            />
                            <div className="flex flex-col truncate">
                              <span className="truncate">{b.brandName}</span>
                              {b.email && (
                                <span className="text-[10px] text-slate-400 flex items-center gap-1 truncate font-normal">
                                  <Mail size={10} /> {b.email}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 shrink-0 ml-auto mr-1">
                              ID: {b.brandId}
                            </span>
                          </div>
                          {isSelected && (
                            <Check
                              size={14}
                              className="text-blue-600 dark:text-blue-400 shrink-0"
                            />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="pt-2 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 px-1">
                  <span>
                    Showing {filteredBrandOptions.length} of {brandOptions.length}
                  </span>
                  {loadingBrands && (
                    <span className="flex items-center gap-1 text-blue-600 text-[10px]">
                      <Loader2 size={10} className="animate-spin" /> Updating...
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Refresh order, batch, and brand lists"
          >
            <RefreshCw size={14} className={loading || loadingBrands ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Tab-Specific Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Excel Exports (Full Report vs Supplier PO 13-Column Format) */}
          {activeTab !== 'batches' && (
            <>
              <button
                type="button"
                onClick={() => handleExportExcel(false)}
                disabled={exportingFullExcel || exportingSupplierExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                title="Download 30-column full report Excel (supplierFormat=false)"
              >
                {exportingFullExcel ? (
                  <Loader2 size={14} className="animate-spin text-emerald-600" />
                ) : (
                  <Download size={14} className="text-emerald-600 dark:text-emerald-400" />
                )}
                <span>Full Excel</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel(true)}
                disabled={exportingFullExcel || exportingSupplierExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100/70 text-teal-700 dark:text-teal-300 text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                title="Download 13-column Supplier PO Excel (supplierFormat=true)"
              >
                {exportingSupplierExcel ? (
                  <Loader2 size={14} className="animate-spin text-teal-600" />
                ) : (
                  <FileSpreadsheet size={14} className="text-teal-600 dark:text-teal-400" />
                )}
                <span>Supplier PO Excel</span>
              </button>
            </>
          )}

          {/* Tab 1 Action: Mark & Send Pending Orders to Suppliers */}
          {activeTab === 'pending' && (
            <>
              <button
                type="button"
                onClick={() => setShowMarkModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100/70 text-blue-700 dark:text-blue-300 text-xs font-bold transition-all shadow-2xs cursor-pointer"
              >
                <FileCheck2 size={14} className="text-blue-600 dark:text-blue-400" />
                <span>+ Mark Batch Order</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSendModal(true)}
                disabled={tabCounts.pending === 0 && selectedExecutionIds.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-95 text-white font-black text-xs transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
              >
                <Send size={14} />
                <span>
                  {selectedExecutionIds.length > 0
                    ? `Send Selected POs (${selectedExecutionIds.length})`
                    : `Send Pending Orders (${filteredOrders.length})`}
                </span>
              </button>
            </>
          )}

          {/* Awaiting AWB Action: Bulk Upload Shipping */}
          {activeTab === 'awaiting-awb' && (
            <Link
              href="/admin/orders/external-management/upload-shipping"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-all shadow-md shadow-amber-500/20 cursor-pointer"
            >
              <UploadCloud size={14} />
              <span>Bulk Upload Shipping / AWB</span>
            </Link>
          )}

          {/* Mark Orders External Link */}
          <Link
            href="/admin/orders/external-management/supplier/mark"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
          >
            <UploadCloud size={14} className="text-blue-600" />
            <span>Bulk Upload Mark</span>
          </Link>
        </div>
      </div>

      {/* Main Content Table Container */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
        <div className="overflow-x-auto">
          {activeTab === 'batches' ? (
            /* SENT BATCHES TABLE (GET /order/external-fulfillment/batches) */
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <th className="py-3.5 px-4 w-12 text-center">#</th>
                  <th className="py-3.5 px-4">Batch No & Timestamp</th>
                  <th className="py-3.5 px-4">Brand</th>
                  <th className="py-3.5 px-4 text-center">Orders</th>
                  <th className="py-3.5 px-4">Recipients</th>
                  <th className="py-3.5 px-4 text-center">Email Status</th>
                  <th className="py-3.5 px-4 text-center">PO File Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-500">
                      <Loader2 className="h-7 w-7 animate-spin mx-auto text-violet-600 mb-2" />
                      <span>Loading sent supplier batches...</span>
                    </td>
                  </tr>
                ) : filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-400">
                      <Layers className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                      <span className="font-bold text-xs text-slate-600 dark:text-slate-400 block">
                        No sent supplier PO batches found
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Try clearing the date filter or dispatch pending orders to create a batch.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedBatches.map((batch, idx) => {
                    const rowNum = (currentPage - 1) * pageSize + idx + 1;
                    const directUrl = buildExternalDownloadUrl(batch.excelFilePath);

                    return (
                      <tr
                        key={`batch-${batch.id}-${batch.batchNo}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3.5 px-4 text-center font-semibold text-slate-400">
                          {rowNum}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                            <span>{batch.batchNo}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(batch.batchNo, `batch_${batch.id}`)}
                              className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                              title="Copy Batch No"
                            >
                              {copiedKey === `batch_${batch.id}` ? (
                                <Check size={12} className="text-emerald-600" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                          {batch.createdAt && (
                            <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                              {batch.createdAt}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Tag
                              size={12}
                              className="text-violet-600 dark:text-violet-400 shrink-0"
                            />
                            <span>{batch.brandName || 'Unknown Brand'}</span>
                            {batch.brandId && (
                              <span className="text-[9px] font-mono px-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                                #{batch.brandId}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-black text-slate-800 dark:text-slate-200">
                            {batch.orderCount}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1 truncate">
                            <Mail size={11} className="text-slate-400 shrink-0" />
                            <span className="truncate">
                              {batch.recipientEmail || 'No recipient'}
                            </span>
                          </div>
                          {batch.ccEmails && (
                            <div
                              className="text-[10px] text-slate-400 truncate mt-0.5"
                              title={`CC: ${batch.ccEmails}`}
                            >
                              CC: {batch.ccEmails}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          {renderEmailStatusBadge(batch.emailStatus, batch.errorMessage)}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadSentBatch(batch)}
                              disabled={downloadingBatchId === batch.id}
                              className="px-2.5 py-1.5 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300 font-bold text-[11px] transition-all cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                              title="Download PO Excel via authenticated endpoint"
                            >
                              {downloadingBatchId === batch.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Download size={12} />
                              )}
                              <span>Download PO</span>
                            </button>

                            {directUrl && (
                              <a
                                href={directUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                                title={`Direct link: ${directUrl}`}
                              >
                                <ExternalLink size={12} />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            /* ORDERS TABLE (GET /order/external-fulfillment/pending) */
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {activeTab === 'pending' && (
                    <th className="py-3.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allFilteredPendingSelected}
                        onChange={toggleSelectAllPending}
                        className="rounded accent-blue-600 cursor-pointer"
                        title="Select all visible pending orders"
                      />
                    </th>
                  )}
                  <th className="py-3.5 px-4 w-12 text-center">#</th>
                  <th className="py-3.5 px-4">Execution Ref / Order</th>
                  <th className="py-3.5 px-4">Brand / Client</th>
                  <th className="py-3.5 px-4">Product Details</th>
                  <th className="py-3.5 px-4">Customer & Destination</th>
                  <th className="py-3.5 px-4 text-center">Fulfillment State</th>
                  <th className="py-3.5 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                {loading ? (
                  <tr>
                    <td
                      colSpan={activeTab === 'pending' ? 8 : 7}
                      className="py-16 text-center text-slate-500"
                    >
                      <Loader2 className="h-7 w-7 animate-spin mx-auto text-blue-600 mb-2" />
                      <span>Loading external supplier orders...</span>
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={activeTab === 'pending' ? 8 : 7}
                      className="py-16 text-center text-slate-400"
                    >
                      <Package className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                      <span className="font-bold text-xs text-slate-600 dark:text-slate-400 block">
                        No supplier fulfillment orders found in this stage
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {activeTab === 'pending'
                          ? 'All eligible orders for this date filter have already been dispatched or none match the filters.'
                          : 'No records matching the selected tab and filters.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((item, idx) => {
                    const rowNum = (currentPage - 1) * pageSize + idx + 1;
                    const isChecked = selectedExecutionIds.includes(item.executionId);
                    const fullAddr = [item.addr1, item.addr2, item.addr3, item.addr4]
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors ${
                          isChecked ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                        }`}
                      >
                        {activeTab === 'pending' && (
                          <td className="py-3.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectExecution(item.executionId)}
                              className="rounded accent-blue-600 cursor-pointer"
                            />
                          </td>
                        )}

                        <td className="py-3.5 px-4 text-center font-semibold text-slate-400">
                          {rowNum}
                        </td>

                        {/* Execution & Order Ref */}
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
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
                            Order: {item.clientOrderNo || item.orderRefNo || '-'}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {item.packRefNo && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                Pack: {item.packRefNo}
                              </span>
                            )}
                            {item.shipMode && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {item.shipMode}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Brand & Client */}
                        <td className="py-3.5 px-4">
                          <div
                            className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5"
                            title={item.brandDescription || item.brandName || undefined}
                          >
                            <Tag size={12} className="text-blue-600 dark:text-blue-400 shrink-0" />
                            <span>{item.brandName || 'Unassigned Brand'}</span>
                            {item.brandId && (
                              <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                                #{item.brandId}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <Building2 size={11} className="text-slate-400 shrink-0" />
                            <span>
                              {item.clientName || item.supplierName || 'External Vendor'}
                              {item.businessUnitName ? ` • ${item.businessUnitName}` : ''}
                            </span>
                          </div>
                          {item.brandEmail && (
                            <div
                              className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 truncate max-w-[200px]"
                              title={
                                item.brandCcEmails
                                  ? `To: ${item.brandEmail} | CC: ${item.brandCcEmails}`
                                  : `To: ${item.brandEmail}`
                              }
                            >
                              <Mail size={10} className="shrink-0" />
                              <span className="truncate">{item.brandEmail}</span>
                            </div>
                          )}
                          {item.batchNo && (
                            <span className="inline-block mt-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                              Batch: {item.batchNo}
                            </span>
                          )}
                        </td>

                        {/* Product */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div
                            className="font-bold text-slate-800 dark:text-slate-200 truncate"
                            title={item.productName || item.clientProductName || ''}
                          >
                            {item.productName || item.clientProductName || 'Supplier Direct Item'}
                          </div>
                          {item.clientProductName &&
                            item.productName &&
                            item.clientProductName.trim().toLowerCase() !==
                              item.productName.trim().toLowerCase() && (
                              <div
                                className="text-[10px] text-slate-500 truncate"
                                title={item.clientProductName}
                              >
                                {item.clientProductName}
                              </div>
                            )}
                          <div className="text-[11px] font-mono text-slate-400">
                            {item.productCode || item.clientProductCode || 'PROD-EXT'} • Qty:{' '}
                            <strong>{item.quantity}</strong>
                          </div>
                        </td>

                        {/* Customer & Location */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                            <User size={12} className="text-slate-400 shrink-0" />
                            <span>{item.customerName || 'N/A'}</span>
                          </div>
                          <div
                            className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"
                            title={fullAddr || undefined}
                          >
                            <MapPin size={11} className="text-slate-400 shrink-0" />
                            <span className="truncate">
                              {item.city}, {item.state} ({item.pincode})
                            </span>
                          </div>
                          {item.mobile && (
                            <div className="text-[11px] text-slate-400 font-mono">
                              Ph: {item.mobile}
                            </div>
                          )}
                        </td>

                        {/* State & Courier/AWB */}
                        <td className="py-3.5 px-4 text-center">
                          {isOrderPendingDispatch(item) ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 font-bold text-[11px] border border-blue-200 dark:border-blue-900/60">
                                <Clock size={11} />
                                <span>Email Pending</span>
                              </span>
                              {item.courierAssignDate && (
                                <div className="text-[10px] text-slate-400">
                                  Assigned: {item.courierAssignDate.slice(0, 10)}
                                </div>
                              )}
                              {hasValue(item.awbNumber) && (
                                <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {item.externalCourierName || item.courierName || 'Courier'}:{' '}
                                  {item.awbNumber}
                                </div>
                              )}
                            </div>
                          ) : isOrderAwaitingAwb(item) ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 font-bold text-[11px] border border-amber-200 dark:border-amber-900/60">
                                <Clock size={11} />
                                <span>Awaiting Vendor AWB</span>
                              </span>
                              {item.batchNo && (
                                <div className="text-[10px] font-mono text-slate-400">
                                  {item.batchNo}
                                </div>
                              )}
                            </div>
                          ) : isOrderInTransit(item) ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 font-bold text-[11px] border border-indigo-200 dark:border-indigo-900/60">
                                <Truck size={11} />
                                <span>In-Transit</span>
                              </span>
                              <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                                {item.externalCourierName || item.courierName || 'Courier'}:{' '}
                                {item.awbNumber || 'AWB Pending'}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 font-bold text-[11px] border border-emerald-200 dark:border-emerald-900/60">
                              <CheckCircle2 size={11} />
                              <span>DELIVERED</span>
                            </span>
                          )}
                        </td>

                        {/* Row Actions */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {isOrderPendingDispatch(item) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedExecutionIds([item.executionId]);
                                    setShowSendModal(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                                  title="Send PO batch email for this order"
                                >
                                  <Send size={12} />
                                  <span>Send PO</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrder(item);
                                    setShowShippingModal(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                                  title="Assign carrier and AWB tracking"
                                >
                                  <Truck size={12} />
                                  <span>Update AWB</span>
                                </button>
                              </>
                            )}

                            {isOrderAwaitingAwb(item) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(item);
                                  setShowShippingModal(true);
                                }}
                                className="px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                                title="Assign carrier and AWB tracking"
                              >
                                <Truck size={13} />
                                <span>Update AWB</span>
                              </button>
                            )}

                            {isOrderInTransit(item) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(item);
                                  setShowDeliveredModal(true);
                                }}
                                className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                                title="Confirm delivery of external shipment"
                              >
                                <CheckCircle2 size={13} />
                                <span>Mark Delivered</span>
                              </button>
                            )}

                            {isOrderDelivered(item) && (
                              <span className="text-[11px] text-slate-400 font-medium">
                                Delivered {item.deliveryDate || ''}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination footer */}
        {activeTotalCount > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/50 dark:bg-slate-800 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
            <div>
              Showing {(currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, activeTotalCount)} of {activeTotalCount} records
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
                Page {currentPage} of {Math.ceil(activeTotalCount / pageSize) || 1}
              </span>
              <button
                type="button"
                disabled={currentPage >= Math.ceil(activeTotalCount / pageSize)}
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
      <SendToSupplierConfirmModal
        isOpen={showSendModal}
        onClose={() => setShowSendModal(false)}
        onSuccess={loadData}
        onViewBatches={() => handleTabChange('batches')}
        pendingCount={filteredOrders.length}
        selectedExecutionIds={selectedExecutionIds}
        activeFilters={{
          brandId: selectedBrand,
          brandName: selectedBrandObj?.brandName,
          shipMode: shipModeFilter,
          assignedDateFrom,
          assignedDateTo,
        }}
      />

      <MarkSupplierOrderModal
        isOpen={showMarkModal}
        onClose={() => setShowMarkModal(false)}
        onSuccess={() => {
          loadData();
        }}
      />

      <UpdateShippingModal
        isOpen={showShippingModal}
        onClose={() => setShowShippingModal(false)}
        onSuccess={loadData}
        executionId={selectedOrder?.executionId}
        executionRefNo={selectedOrder?.executionRefNo}
        currentCourierName={selectedOrder?.externalCourierName || selectedOrder?.courierName}
        currentAwbNumber={selectedOrder?.awbNumber}
      />

      <MarkDeliveredModal
        isOpen={showDeliveredModal}
        onClose={() => setShowDeliveredModal(false)}
        onSuccess={loadData}
        executionId={selectedOrder?.executionId}
        executionRefNo={selectedOrder?.executionRefNo}
        awbNumber={selectedOrder?.awbNumber}
      />
    </div>
  );
};
