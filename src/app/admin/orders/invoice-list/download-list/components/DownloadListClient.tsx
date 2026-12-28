'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  RefreshCw,
  Search,
  Filter,
  Package,
  Building2,
  Truck,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Hash,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ArrowRight,
  X,
  Copy,
  Check,
  ChevronDown,
  ListFilter,
  Printer,
  Layers,
  Ban,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoiceListPreviewDto,
  InvoiceListRequestType,
  InvoiceListFilterRequestDto,
} from '@/types/invoiceList';
import { invoiceListService } from '@/services/invoiceList.service';
import { InvoiceListNavTabs } from '../../components/InvoiceListNavTabs';
import { ConfirmDownloadModal } from '../../components/ConfirmDownloadModal';

type PreviewCategoryTab = 'printable' | 'warehouseDispatch' | 'nonPrintable';

export const DownloadListClient: React.FC = () => {
  const [printableOrders, setPrintableOrders] = useState<InvoiceListPreviewDto[]>([]);
  const [warehouseDispatchOrders, setWarehouseDispatchOrders] = useState<InvoiceListPreviewDto[]>([]);
  const [nonPrintableOrders, setNonPrintableOrders] = useState<InvoiceListPreviewDto[]>([]);
  const [activeCategory, setActiveCategory] = useState<PreviewCategoryTab>('printable');
  const [loading, setLoading] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);

  const orders = useMemo(() => {
    switch (activeCategory) {
      case 'warehouseDispatch':
        return warehouseDispatchOrders;
      case 'nonPrintable':
        return nonPrintableOrders;
      default:
        return printableOrders;
    }
  }, [activeCategory, printableOrders, warehouseDispatchOrders, nonPrintableOrders]);

  // Server-side Dimension Filter States
  const [requestType, setRequestType] = useState<InvoiceListRequestType>('ALL');
  const [rawInputText, setRawInputText] = useState<string>('');
  const [appliedFilter, setAppliedFilter] = useState<InvoiceListFilterRequestDto>({ requestType: 'ALL' });

  // Server-side Multiselect Client Filter States
  const [allClients, setAllClients] = useState<{ id: number; clientCode?: string; clientName: string }[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);
  const [selectedClientIds, setSelectedClientIds] = useState<number[]>([]);
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Local Table Search & Filter States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCourier, setSelectedCourier] = useState<string>('ALL');
  const [selectedShipMode, setSelectedShipMode] = useState<string>('ALL');

  // Pagination States
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Parse raw textarea input into clean, unique identifiers (strips quotes, brackets, trims, deduplicates)
  const parsedRequestValues = useMemo<string[]>(() => {
    if (!rawInputText.trim()) return [];
    const tokens = rawInputText
      .replace(/[\[\]]/g, ' ') // Strip JSON array brackets if copied as array
      .split(/[\r\n,;\t\s]+/)
      .map((t) => t.trim().replace(/^["']+|["']+$/g, '').trim()) // Strip outer quotes
      .filter(Boolean);
    return Array.from(new Set(tokens));
  }, [rawInputText]);

  // Construct current filter payload for preview & download (supports requestType, requestValue, & clientId)
  const currentFilterPayload = useMemo<InvoiceListFilterRequestDto>(() => {
    const payload: InvoiceListFilterRequestDto = {
      requestType,
      ...(requestType !== 'ALL' && parsedRequestValues.length > 0
        ? { requestValue: parsedRequestValues }
        : {}),
      ...(selectedClientIds.length > 0 ? { clientId: selectedClientIds } : {}),
    };
    return payload;
  }, [requestType, parsedRequestValues, selectedClientIds]);

  const getDimensionLabel = (type: InvoiceListRequestType | string) => {
    switch (type) {
      case 'orderRefNo':
        return 'Order Reference Numbers (orderRefNo)';
      case 'packRefNo':
        return 'Pack Reference Numbers (packRefNo)';
      case 'awbNumber':
        return 'AWB Numbers (awbNumber)';
      default:
        return 'All Pending Orders (ALL)';
    }
  };

  const getDimensionPlaceholder = (type: InvoiceListRequestType) => {
    switch (type) {
      case 'orderRefNo':
        return 'Paste order reference numbers (e.g. ORD-100234, ORD-100235)...\nSeparate by newline, comma, tab, or space.';
      case 'packRefNo':
        return 'Paste pack reference numbers (e.g. PCK-88901, PCK-88902)...\nSeparate by newline, comma, tab, or space.';
      case 'awbNumber':
        return 'Paste AWB numbers (e.g. 3381920192, 3381920193)...\nSeparate by newline, comma, tab, or space.';
      default:
        return '';
    }
  };

  // Fetch Pending Preview List via POST endpoint
  const fetchPendingOrders = useCallback(async (filterPayload?: InvoiceListFilterRequestDto) => {
    setLoading(true);
    const payload = filterPayload ?? currentFilterPayload;

    // Safety rule: If filtered dimension selected without values, block and alert
    if (payload.requestType !== 'ALL' && (!payload.requestValue || payload.requestValue.length === 0)) {
      toast.warning(`Please enter at least one identifier to filter by ${getDimensionLabel(payload.requestType)}.`);
      setPrintableOrders([]);
      setWarehouseDispatchOrders([]);
      setNonPrintableOrders([]);
      setLoading(false);
      return;
    }

    try {
      const data = await invoiceListService.getPendingInvoiceListPreview(payload);
      const printable = Array.isArray(data?.printableInvoices) ? data.printableInvoices : [];
      const warehouseDispatch = Array.isArray(data?.warehouseDispatchInvoices)
        ? data.warehouseDispatchInvoices
        : [];
      const nonPrintable = Array.isArray(data?.nonPrintableInvoices)
        ? data.nonPrintableInvoices
        : [];

      setPrintableOrders(printable);
      setWarehouseDispatchOrders(warehouseDispatch);
      setNonPrintableOrders(nonPrintable);
      setAppliedFilter(payload);
      setCurrentPage(1);

      const totalCount = printable.length + warehouseDispatch.length + nonPrintable.length;
      if (totalCount === 0 && payload.requestType !== 'ALL') {
        toast.info(`No pending orders found matching the provided ${getDimensionLabel(payload.requestType)}.`);
      }
    } catch (err: any) {
      console.error('Failed to load pending invoice list preview:', err);
      toast.error(err.message || 'Failed to load pending orders for invoice list.');
      setPrintableOrders([]);
      setWarehouseDispatchOrders([]);
      setNonPrintableOrders([]);
    } finally {
      setLoading(false);
    }
  }, [currentFilterPayload]);

  // Initial Load (default to 'ALL')
  useEffect(() => {
    fetchPendingOrders({ requestType: 'ALL' });
  }, []); // Run once on mount

  // Fetch Master Clients List on mount
  useEffect(() => {
    const fetchMasterClients = async () => {
      setLoadingClients(true);
      try {
        const data = await invoiceListService.getClients();
        const list = Array.isArray(data) ? data : [];
        list.sort((a, b) => (a.clientName || '').localeCompare(b.clientName || ''));
        setAllClients(list);
      } catch (err) {
        console.warn('Failed to load master clients for invoice list:', err);
      } finally {
        setLoadingClients(false);
      }
    };
    fetchMasterClients();
  }, []);

  // Close client dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setIsClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter master client options by clientSearchQuery
  const filteredMasterClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return allClients;
    const q = clientSearchQuery.toLowerCase().trim();
    return allClients.filter(
      (c) =>
        (c.clientName && c.clientName.toLowerCase().includes(q)) ||
        (c.clientCode && c.clientCode.toLowerCase().includes(q)) ||
        String(c.id).includes(q)
    );
  }, [allClients, clientSearchQuery]);

  // Toggle single client selection
  const handleToggleClient = (clientId: number) => {
    setSelectedClientIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId]
    );
  };

  // Select all currently filtered master clients
  const handleSelectAllClients = () => {
    const filteredIds = filteredMasterClients.map((c) => c.id);
    setSelectedClientIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  // Clear all selected clients
  const handleClearAllClients = () => {
    setSelectedClientIds([]);
  };

  // Derived Filter Options from current orders
  const clientOptions = useMemo(() => {
    const clients = new Set<string>();
    orders.forEach((o) => {
      if (o.clientName) clients.add(o.clientName);
    });
    return Array.from(clients).sort();
  }, [orders]);

  const courierOptions = useMemo(() => {
    const couriers = new Set<string>();
    orders.forEach((o) => {
      if (o.courierName) couriers.add(o.courierName);
    });
    return Array.from(couriers).sort();
  }, [orders]);

  const shipModeOptions = useMemo(() => {
    const modes = new Set<string>();
    orders.forEach((o) => {
      if (o.shipMode) modes.add(o.shipMode.toUpperCase());
    });
    return Array.from(modes).sort();
  }, [orders]);

  // Filtered Orders for In-Table Search
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (selectedCourier !== 'ALL' && o.courierName !== selectedCourier) {
        return false;
      }
      if (selectedShipMode !== 'ALL' && (o.shipMode || '').toUpperCase() !== selectedShipMode) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          o.clientOrderNo?.toLowerCase().includes(q) ||
          o.clientName?.toLowerCase().includes(q) ||
          o.programName?.toLowerCase().includes(q) ||
          o.invoiceNumber?.toLowerCase().includes(q) ||
          o.orderRefNo?.toLowerCase().includes(q) ||
          o.packRefNo?.toLowerCase().includes(q) ||
          o.productCode?.toLowerCase().includes(q) ||
          o.productName?.toLowerCase().includes(q) ||
          o.awbNumber?.toLowerCase().includes(q) ||
          o.courierName?.toLowerCase().includes(q) ||
          o.consigneeName?.toLowerCase().includes(q) ||
          o.consigneeCity?.toLowerCase().includes(q) ||
          o.consigneePincode?.toLowerCase().includes(q) ||
          o.consigneeMobile?.toLowerCase().includes(q) ||
          o.invoiceStatus?.toLowerCase().includes(q) ||
          o.invoiceListBatchNo?.toLowerCase().includes(q) ||
          o.nonPrintableReason?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [orders, selectedCourier, selectedShipMode, searchQuery]);

  // Switch active category tab cleanly
  const handleCategoryChange = (tab: PreviewCategoryTab) => {
    setActiveCategory(tab);
    setSelectedCourier('ALL');
    setSelectedShipMode('ALL');
    setCurrentPage(1);
  };

  // Reset pagination when table filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCourier, selectedShipMode, pageSize]);

  // Paginated Slice
  const totalPages = Math.ceil(filteredOrders.length / pageSize) || 1;
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  // Summary Metrics
  const totalUnits = useMemo(() => {
    return orders.reduce((sum, o) => sum + (o.quantity || 1), 0);
  }, [orders]);

  // Action: Open Download Modal
  const handleOpenDownloadModal = () => {
    if (requestType !== 'ALL' && parsedRequestValues.length === 0) {
      toast.warning(`Please enter at least one identifier to filter by ${getDimensionLabel(requestType)}.`);
      return;
    }
    setShowConfirmModal(true);
  };

  // Action: Execute Download with the exact same filter (requestType, requestValue & clientId)
  const handleExecuteDownload = async () => {
    setShowConfirmModal(false);
    setDownloading(true);

    const payloadToDownload: InvoiceListFilterRequestDto = {
      requestType,
      ...(requestType !== 'ALL' && parsedRequestValues.length > 0
        ? { requestValue: parsedRequestValues }
        : {}),
      ...(selectedClientIds.length > 0 ? { clientId: selectedClientIds } : {}),
    };

    try {
      const filename = await invoiceListService.downloadPendingInvoiceListExcel(payloadToDownload);
      toast.success(
        `Invoice list downloaded successfully! Picking batch generated (${filename})`
      );
      // Re-fetch pending preview with the exact same filter payload (downloaded orders will now be cleared)
      await fetchPendingOrders(payloadToDownload);
    } catch (err: any) {
      console.error('Download error:', err);
      toast.error(err.message || 'Failed to download invoice list.');
    } finally {
      setDownloading(false);
    }
  };

  // Reset Server Dimension & Client Filter
  const handleResetServerFilter = () => {
    setRequestType('ALL');
    setRawInputText('');
    setSelectedClientIds([]);
    fetchPendingOrders({ requestType: 'ALL' });
  };

  // Copy to Clipboard State & Handlers
  const [copied, setCopied] = useState<boolean>(false);
  const [showCopyMenu, setShowCopyMenu] = useState<boolean>(false);
  const copyMenuRef = useRef<HTMLDivElement>(null);

  // Close copy menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(event.target as Node)) {
        setShowCopyMenu(false);
      }
    };
    if (showCopyMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showCopyMenu]);

  const handleCopyData = async (mode: 'all-tsv' | 'all-csv' | 'page-tsv' = 'all-tsv') => {
    const dataset = mode === 'page-tsv' ? paginatedOrders : filteredOrders;
    if (dataset.length === 0) {
      toast.warning('No data available to copy.');
      return;
    }

    const toastId = toast.loading(`Preparing ${dataset.length.toLocaleString()} rows for clipboard...`);

    try {
      const headers = [
        '#',
        'Client Name',
        'Program Name',
        'Client Order No',
        'Order Date',
        'Invoice No',
        'Invoice Status',
        'Order Ref No',
        'Pack Ref No',
        'Product Code',
        'Product Name',
        'Alt Product Name',
        'Quantity',
        'Courier Name',
        'Ship Mode',
        'AWB No',
        'AWB Date',
        'Preorder Date',
        'Routing Code',
        'Consignee Name',
        'Consignee Address',
        'City',
        'State',
        'Pincode',
        'Mobile',
        'Weight (g)',
        'Rate (INR)',
        'Total Rate (INR)',
        'Printed',
        'Batch No',
        'Non-Printable Reason',
      ];

      const sanitizeTsv = (val: any) => {
        if (val === undefined || val === null) return '';
        return String(val).replace(/[\t\r\n]+/g, ' ').trim();
      };

      const sanitizeCsv = (val: any) => {
        if (val === undefined || val === null) return '';
        const str = String(val).replace(/[\r\n]+/g, ' ').trim();
        if (str.includes(',') || str.includes('"') || str.includes('\t')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const isCsv = mode === 'all-csv';
      const sanitize = isCsv ? sanitizeCsv : sanitizeTsv;
      const delimiter = isCsv ? ',' : '\t';

      const rows = dataset.map((row, idx) => {
        const seq = mode === 'page-tsv' ? (currentPage - 1) * pageSize + idx + 1 : idx + 1;
        const address = [row.consigneeAddressLine1, row.consigneeAddressLine2, row.consigneeAddressLine3]
          .filter(Boolean)
          .join(', ');

        return [
          seq,
          sanitize(row.clientName),
          sanitize(row.programName),
          sanitize(row.clientOrderNo),
          sanitize(row.orderDate),
          sanitize(row.invoiceNumber),
          sanitize(row.invoiceStatus),
          sanitize(row.orderRefNo),
          sanitize(row.packRefNo),
          sanitize(row.productCode),
          sanitize(row.productName),
          sanitize(row.alternateProductName),
          row.quantity ?? 1,
          sanitize(row.courierName || row.courierCode),
          sanitize(row.shipMode),
          sanitize(row.awbNumber),
          sanitize(row.awbDate),
          sanitize(row.preorderDate),
          sanitize(row.routingCode),
          sanitize(row.consigneeName),
          sanitize(address),
          sanitize(row.consigneeCity),
          sanitize(row.consigneeState),
          sanitize(row.consigneePincode),
          sanitize(row.consigneeMobile || row.consigneePhone),
          row.weight ?? row.totalWeight ?? '',
          row.rate ?? '',
          row.totalRate ?? '',
          row.isInvoiceListPrinted ? 'Yes' : 'No',
          sanitize(row.invoiceListBatchNo),
          sanitize(row.nonPrintableReason),
        ];
      });

      const textContent = [
        headers.map((h) => (isCsv ? sanitizeCsv(h) : h)).join(delimiter),
        ...rows.map((r) => r.join(delimiter)),
      ].join('\n');

      let copiedSuccessfully = false;
      if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(textContent);
          copiedSuccessfully = true;
        } catch (clipErr) {
          console.warn('navigator.clipboard.writeText failed, using fallback:', clipErr);
        }
      }

      if (!copiedSuccessfully) {
        const textArea = document.createElement('textarea');
        textArea.value = textContent;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        copiedSuccessfully = document.execCommand('copy');
        textArea.remove();
      }

      if (copiedSuccessfully) {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
        toast.success(
          `Copied ${dataset.length.toLocaleString()} rows to clipboard! Ready to paste directly into Excel, Google Sheets, or any document.`,
          { id: toastId, duration: 4000 }
        );
      } else {
        throw new Error('Clipboard permissions denied or not supported by browser.');
      }
    } catch (err: any) {
      console.error('Copy to clipboard failed:', err);
      toast.error(err.message || 'Failed to copy data to clipboard.', { id: toastId });
    }
  };

  // Download Excel directly from preview API table data (without creating a batch)
  const [showTableDownloadMenu, setShowTableDownloadMenu] = useState<boolean>(false);
  const tableDownloadMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        tableDownloadMenuRef.current &&
        !tableDownloadMenuRef.current.contains(event.target as Node)
      ) {
        setShowTableDownloadMenu(false);
      }
    };
    if (showTableDownloadMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showTableDownloadMenu]);

  const mapRowsForExcelExport = (dataset: InvoiceListPreviewDto[], categoryLabel: string) => {
    return dataset.map((row, idx) => {
      const address = [
        row.consigneeAddressLine1,
        row.consigneeAddressLine2,
        row.consigneeAddressLine3,
        row.consigneeAddressLine4,
      ]
        .filter(Boolean)
        .join(', ');

      return {
        '#': idx + 1,
        Category: categoryLabel,
        'Execution ID': row.executionId ?? '',
        'Invoice ID': row.invoiceId ?? '',
        'Invoice No': row.invoiceNumber || '',
        'Invoice Status': row.invoiceStatus || '',
        'Client ID': row.clientId ?? '',
        'Client Name': row.clientName || '',
        'Program Name': row.programName || '',
        'Client Order No': row.clientOrderNo || '',
        'Order Date': row.orderDate || '',
        'Order Ref No': row.orderRefNo || '',
        'Pack Ref No': row.packRefNo || '',
        'Product Code': row.productCode || '',
        'Product Name': row.productName || '',
        'Alt Product Name': row.alternateProductName || '',
        Quantity: row.quantity ?? 1,
        'Preorder Date': row.preorderDate || '',
        'AWB Date': row.awbDate || '',
        'Courier Code': row.courierCode || '',
        'Courier Name': row.courierName || '',
        'Ship Mode': row.shipMode || '',
        'AWB No': row.awbNumber || '',
        'Routing Code': row.routingCode || '',
        'Consignee Name': row.consigneeName || '',
        'Consignee Address': address,
        City: row.consigneeCity || '',
        State: row.consigneeState || '',
        Pincode: row.consigneePincode || '',
        Mobile: row.consigneeMobile || row.consigneePhone || '',
        Email: row.consigneeEmail || '',
        'Weight (g)': row.weight ?? '',
        'Total Weight (g)': row.totalWeight ?? '',
        'Rate (INR)': row.rate ?? '',
        'Total Rate (INR)': row.totalRate ?? '',
        'Is Printed': row.isInvoiceListPrinted ? 'Yes' : 'No',
        'Batch No': row.invoiceListBatchNo || '',
        'Other Details': row.otherDetails || '',
        'Non-Printable Reason': row.nonPrintableReason || '',
      };
    });
  };

  const handleDownloadTableExcel = (scope: 'current' | 'all-sheets' = 'current') => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const categoryTitle =
      activeCategory === 'warehouseDispatch'
        ? 'Warehouse Dispatch'
        : activeCategory === 'nonPrintable'
        ? 'Non-Printable'
        : 'Printable';

    try {
      const wb = XLSX.utils.book_new();
      let exportedCount = 0;
      let filename = `invoice_list_preview_${dateStamp}.xlsx`;

      if (scope === 'all-sheets') {
        const sheets: { name: string; label: string; rows: InvoiceListPreviewDto[] }[] = [
          { name: 'Printable Invoices', label: 'Printable', rows: printableOrders },
          {
            name: 'Warehouse Dispatch',
            label: 'Warehouse Dispatch',
            rows: warehouseDispatchOrders,
          },
          { name: 'Non-Printable', label: 'Non-Printable', rows: nonPrintableOrders },
        ];

        sheets.forEach((sheet) => {
          if (sheet.rows.length > 0) {
            const formatted = mapRowsForExcelExport(sheet.rows, sheet.label);
            const ws = XLSX.utils.json_to_sheet(formatted);
            XLSX.utils.book_append_sheet(wb, ws, sheet.name);
            exportedCount += sheet.rows.length;
          }
        });

        if (exportedCount === 0) {
          toast.warning('No preview rows available to download.');
          return;
        }
        filename = `invoice_preview_all_categories_${dateStamp}.xlsx`;
      } else {
        if (filteredOrders.length === 0) {
          toast.warning('No rows in the current table to download.');
          return;
        }
        const formatted = mapRowsForExcelExport(filteredOrders, categoryTitle);
        const ws = XLSX.utils.json_to_sheet(formatted);
        XLSX.utils.book_append_sheet(wb, ws, categoryTitle);
        exportedCount = filteredOrders.length;
        const slug =
          activeCategory === 'warehouseDispatch'
            ? 'warehouse_dispatch'
            : activeCategory === 'nonPrintable'
            ? 'non_printable'
            : 'printable';
        filename = `invoice_preview_${slug}_${dateStamp}.xlsx`;
      }

      XLSX.writeFile(wb, filename);
      toast.success(`Downloaded ${exportedCount.toLocaleString()} row(s) to ${filename}`);
    } catch (err: any) {
      console.error('Table Excel download failed:', err);
      toast.error(err.message || 'Failed to download table Excel.');
    }
  };

  const handleResetLocalFilters = () => {
    setSearchQuery('');
    setSelectedCourier('ALL');
    setSelectedShipMode('ALL');
  };

  const isLocalFiltered =
    searchQuery.trim() !== '' ||
    selectedCourier !== 'ALL' ||
    selectedShipMode !== 'ALL';

  const isTargetedSearch = requestType !== 'ALL';
  const hasActiveServerFilter = isTargetedSearch || selectedClientIds.length > 0;
  const canDownload =
    !downloading &&
    printableOrders.length > 0 &&
    (!isTargetedSearch || parsedRequestValues.length > 0);

  return (
    <div className="space-y-4">
      {/* Navigation Tabs */}
      <InvoiceListNavTabs pendingCount={printableOrders.length} />

      {/* =================================================================== */}
      {/* FILTER CONTROL BAR & BATCHING CONFIGURATION */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        {/* SECTION 1: INLINE SUMMARY STATISTICS BAR */}
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-red-600 dark:text-red-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Invoice Orders
              </h3>
            </div>

            {/* Stats 1: Orders (Active Category + Total Breakdown) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {activeCategory === 'warehouseDispatch'
                  ? 'Warehouse Dispatch:'
                  : activeCategory === 'nonPrintable'
                  ? 'Non-Printable:'
                  : 'Printable Orders:'}
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {orders.length}{' '}
                {isLocalFiltered ? (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredOrders.length} shown)
                  </span>
                ) : (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({activeCategory === 'nonPrintable' ? 'blocked' : isTargetedSearch ? 'matched' : 'ready'})
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Breakdown Pills */}
            <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
              <button
                type="button"
                onClick={() => handleCategoryChange('printable')}
                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  activeCategory === 'printable'
                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                Printable: {printableOrders.length}
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('warehouseDispatch')}
                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  activeCategory === 'warehouseDispatch'
                    ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                Dispatch: {warehouseDispatchOrders.length}
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('nonPrintable')}
                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  activeCategory === 'nonPrintable'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                Non-Printable: {nonPrintableOrders.length}
              </button>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Stats 2: Available Qty */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Hash size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Available Qty:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {totalUnits.toLocaleString('en-IN')} units
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Stats 3: Clients */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Building2 size={14} className="text-purple-600 dark:text-purple-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Clients:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {clientOptions.length}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Stats 4: Couriers */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Truck size={14} className="text-amber-600 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Couriers:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {courierOptions.length}
              </span>
            </div>

            {/* Stats 5: Active Server Filter Scope */}
            {hasActiveServerFilter && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <SlidersHorizontal size={14} className="text-blue-600 dark:text-blue-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Server Scope:</span>
                  {isTargetedSearch && (
                    <span className="font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-mono">
                      {requestType} ({parsedRequestValues.length} values)
                    </span>
                  )}
                  {selectedClientIds.length > 0 && (
                    <span className="font-semibold px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[11px]">
                      {selectedClientIds.length} Client{selectedClientIds.length > 1 ? 's' : ''} filtered
                    </span>
                  )}
                </div>
              </>
            )}

            {/* Clear Local Filters Button */}
            {isLocalFiltered && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={handleResetLocalFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Search
                </button>
              </>
            )}
          </div>
        </div>

        {/* SECTION 2: DIMENSION FILTER SELECTOR & MULTI-INPUT */}
        <div className="bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/70 dark:border-slate-800/80 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Filter Dimension Selector & Multiselect Client Dropdown */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shrink-0">
                  <ListFilter className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Filter Mode:</span>
                </span>

                {/* Dimension Options (Pill Buttons) */}
                <div className="inline-flex rounded-xl p-1 bg-slate-200/70 dark:bg-slate-700/60 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setRequestType('ALL')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      requestType === 'ALL'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All Pending Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestType('orderRefNo')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      requestType === 'orderRefNo'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Order Ref No
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestType('packRefNo')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      requestType === 'packRefNo'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Pack Ref No
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestType('awbNumber')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      requestType === 'awbNumber'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    AWB Numbers
                  </button>
                </div>
              </div>

              {/* Multiselect Client Filter Dropdown */}
              <div className="relative" ref={clientDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsClientDropdownOpen(!isClientDropdownOpen)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all shadow-2xs cursor-pointer ${
                    selectedClientIds.length > 0
                      ? 'border-purple-300 dark:border-purple-800 bg-purple-50/70 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <Building2 className={`h-3.5 w-3.5 ${selectedClientIds.length > 0 ? 'text-purple-600 dark:text-purple-400' : 'text-slate-400'}`} />
                  <span className="font-semibold">
                    {selectedClientIds.length === 0 ? (
                      `All Clients (${allClients.length})`
                    ) : selectedClientIds.length === 1 ? (
                      allClients.find((c) => c.id === selectedClientIds[0])?.clientName || '1 Client'
                    ) : (
                      `${selectedClientIds.length} Clients Selected`
                    )}
                  </span>
                  {selectedClientIds.length > 0 && (
                    <span className="flex items-center justify-center h-4 min-w-4 px-1 rounded-full text-[10px] font-bold bg-purple-600 text-white">
                      {selectedClientIds.length}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                      isClientDropdownOpen ? 'rotate-180 text-purple-600' : ''
                    }`}
                  />
                </button>

                {/* Dropdown Menu */}
                {isClientDropdownOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-76 sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    {/* Search & Actions */}
                    <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 space-y-2">
                      <div className="relative flex items-center">
                        <Search className="absolute left-2.5 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                        <input
                          ref={clientSearchInputRef}
                          type="text"
                          value={clientSearchQuery}
                          onChange={(e) => setClientSearchQuery(e.target.value)}
                          placeholder="Search client name or code..."
                          className="w-full h-8 pl-8 pr-7 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-500"
                        />
                        {clientSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setClientSearchQuery('')}
                            className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {/* Select All & Clear All Controls */}
                      <div className="flex items-center justify-between text-[11px] pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSelectAllClients}
                            className="font-bold text-purple-600 hover:text-purple-700 dark:text-purple-400 hover:underline cursor-pointer"
                          >
                            Select All
                          </button>
                          <span className="text-slate-300 dark:text-slate-700">|</span>
                          <button
                            type="button"
                            onClick={handleClearAllClients}
                            className="font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 hover:underline cursor-pointer"
                          >
                            Clear All
                          </button>
                        </div>
                        <span className="text-slate-400 text-[10px]">
                          {selectedClientIds.length} of {allClients.length} selected
                        </span>
                      </div>
                    </div>

                    {/* Options List with Checkboxes */}
                    <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
                      {loadingClients ? (
                        <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-600" />
                          <span>Loading clients...</span>
                        </div>
                      ) : filteredMasterClients.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          No matching clients found
                        </div>
                      ) : (
                        filteredMasterClients.map((client) => {
                          const isChecked = selectedClientIds.includes(client.id);
                          return (
                            <div
                              key={client.id}
                              onClick={() => handleToggleClient(client.id)}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-xl flex items-center justify-between cursor-pointer transition-colors ${
                                isChecked
                                  ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-100 font-semibold'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 pr-2">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {}} // Handled by row container
                                  className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer h-3.5 w-3.5"
                                />
                                <span className="truncate">{client.clientName}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {client.clientCode && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                    {client.clientCode}
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-slate-400">
                                  #{client.id}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Footer with Apply Button */}
                    <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setIsClientDropdownOpen(false)}
                        className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsClientDropdownOpen(false);
                          fetchPendingOrders();
                        }}
                        className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                      >
                        <Search className="h-3 w-3" />
                        <span>Apply & Preview</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons: Preview / Reset / Download Batch */}
            <div className="flex items-center gap-2.5 flex-wrap ml-auto">
              {hasActiveServerFilter && (
                <button
                  type="button"
                  onClick={handleResetServerFilter}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset to All</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fetchPendingOrders(currentFilterPayload)}
                disabled={loading || (isTargetedSearch && parsedRequestValues.length === 0)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-3.5 py-2 text-xs font-bold text-blue-600 dark:text-blue-400 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>Preview / Search</span>
              </button>

              <button
                type="button"
                onClick={handleOpenDownloadModal}
                disabled={!canDownload}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Generating Batch...</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="h-4 w-4" />
                    <span className="whitespace-nowrap">Download Invoice List & Create Batch</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Conditional Multi-input Textarea for Specific Dimensions */}
          {isTargetedSearch && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/60 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Enter {getDimensionLabel(requestType)}:
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono text-[11px] px-2 py-0.5 rounded-md font-semibold ${
                      parsedRequestValues.length > 0
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {parsedRequestValues.length} unique values detected
                  </span>
                  {rawInputText && (
                    <button
                      type="button"
                      onClick={() => setRawInputText('')}
                      className="text-[11px] text-red-600 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <textarea
                value={rawInputText}
                onChange={(e) => setRawInputText(e.target.value)}
                placeholder={getDimensionPlaceholder(requestType)}
                rows={3}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
            </div>
          )}
        </div>

        {/* SECTION 3: IN-TABLE LOCAL FILTERS & DATA ACTIONS */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {/* Quick Search Box */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter preview rows by order no, client, product, consignee..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-colors"
            />
          </div>

          {/* Courier Filter */}
          <select
            value={selectedCourier}
            onChange={(e) => setSelectedCourier(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">All Couriers ({courierOptions.length})</option>
            {courierOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Ship Mode Filter */}
          <select
            value={selectedShipMode}
            onChange={(e) => setSelectedShipMode(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">All Ship Modes</option>
            {shipModeOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {/* Refresh Action Button */}
          <button
            type="button"
            onClick={() => fetchPendingOrders(currentFilterPayload)}
            disabled={loading}
            className="flex items-center justify-center h-9 w-9 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs shrink-0 cursor-pointer"
            title="Refresh current preview"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          {/* Copy Table Data Button with Dropdown */}
          <div className="relative inline-flex items-center shrink-0">
            <button
              type="button"
              onClick={() => handleCopyData('all-tsv')}
              disabled={loading || filteredOrders.length === 0}
              className="inline-flex items-center gap-1.5 rounded-l-xl border border-r-0 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
              title="Copy all rows formatted for pasting into Excel or Google Sheets"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600 animate-in zoom-in-75 duration-150" />
                  <span className="text-emerald-600 font-bold">Copied {filteredOrders.length.toLocaleString()} Rows!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-slate-500" />
                  <span>Copy All ({filteredOrders.length.toLocaleString()})</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowCopyMenu(!showCopyMenu)}
              disabled={loading || filteredOrders.length === 0}
              className="inline-flex items-center justify-center rounded-r-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-2 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
              title="More copy options (CSV, Current Page)"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {/* Dropdown Menu */}
            {showCopyMenu && (
              <div
                ref={copyMenuRef}
                className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 shadow-xl z-50 text-xs animate-in fade-in slide-in-from-top-2 duration-150"
              >
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Copy Format Options
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleCopyData('all-tsv');
                    setShowCopyMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Copy All for Excel (TSV)</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                    {filteredOrders.length.toLocaleString()}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleCopyData('all-csv');
                    setShowCopyMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Copy All as CSV (Comma)</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                    {filteredOrders.length.toLocaleString()}
                  </span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-700/60" />
                <button
                  type="button"
                  onClick={() => {
                    handleCopyData('page-tsv');
                    setShowCopyMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Copy Current Page Only</span>
                  <span className="text-[10px] font-bold text-slate-400 font-mono">
                    {paginatedOrders.length}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABLE DATA SECTION */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        {/* Category Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 p-1">
            <button
              type="button"
              onClick={() => handleCategoryChange('printable')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'printable'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Printable Invoices</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                  activeCategory === 'printable'
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    : 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {printableOrders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleCategoryChange('warehouseDispatch')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'warehouseDispatch'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Warehouse Dispatch</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                  activeCategory === 'warehouseDispatch'
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                    : 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {warehouseDispatchOrders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleCategoryChange('nonPrintable')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'nonPrintable'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Non-Printable</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                  activeCategory === 'nonPrintable'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    : 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {nonPrintableOrders.length}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            {activeCategory === 'nonPrintable' && nonPrintableOrders.length > 0 && (
              <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Showing blocked/excluded invoices with reasons</span>
              </div>
            )}
            {activeCategory === 'warehouseDispatch' && warehouseDispatchOrders.length > 0 && (
              <div className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span>Orders routed to Warehouse Dispatch queue</span>
              </div>
            )}

            {/* In-Table Download Excel Button (uses preview API data directly without creating a batch) */}
            <div className="relative inline-flex items-center shrink-0" ref={tableDownloadMenuRef}>
              <button
                type="button"
                onClick={() => handleDownloadTableExcel('current')}
                disabled={loading || filteredOrders.length === 0}
                className="inline-flex items-center gap-1.5 rounded-l-xl border border-r-0 border-emerald-600/30 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                title="Download current table rows as Excel (.xlsx)"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Excel ({filteredOrders.length.toLocaleString()})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowTableDownloadMenu(!showTableDownloadMenu)}
                disabled={
                  loading ||
                  printableOrders.length + warehouseDispatchOrders.length + nonPrintableOrders.length === 0
                }
                className="inline-flex items-center justify-center rounded-r-xl border border-emerald-600/30 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-2 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                title="Excel download options"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {showTableDownloadMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 shadow-xl z-50 text-xs animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Table Excel Export
                  </div>
                  <button
                    type="button"
                    disabled={filteredOrders.length === 0}
                    onClick={() => {
                      handleDownloadTableExcel('current');
                      setShowTableDownloadMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between disabled:opacity-40 cursor-pointer"
                  >
                    <span>Current Tab (.xlsx)</span>
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      {filteredOrders.length.toLocaleString()}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadTableExcel('all-sheets');
                      setShowTableDownloadMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>All Categories (Multi-Sheet .xlsx)</span>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                      {(
                        printableOrders.length +
                        warehouseDispatchOrders.length +
                        nonPrintableOrders.length
                      ).toLocaleString()}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Table / Empty State Area */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <Loader2 className="h-9 w-9 animate-spin text-blue-600 mb-3" />
            <p className="text-sm font-semibold">Loading pending invoice list orders...</p>
            <p className="text-xs text-slate-400 mt-1">Retrieving eligible orders from gateway</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 p-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 mb-4">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              {activeCategory === 'warehouseDispatch'
                ? 'No Warehouse Dispatch Invoices'
                : activeCategory === 'nonPrintable'
                ? 'No Non-Printable Invoices'
                : isTargetedSearch
                ? 'No Matching Printable Orders'
                : 'No Pending Printable Orders'}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
              {activeCategory === 'warehouseDispatch'
                ? 'No invoices in this preview are categorized under Warehouse Dispatch.'
                : activeCategory === 'nonPrintable'
                ? 'All matched orders are clear without hold or mapping restrictions.'
                : isTargetedSearch
                ? `None of the provided ${getDimensionLabel(requestType).toLowerCase()} matched any printable orders.`
                : 'All printable orders with assigned Stock, Courier, and AWB have already been downloaded into picking batches.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {activeCategory === 'printable' && warehouseDispatchOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleCategoryChange('warehouseDispatch')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>View Warehouse Dispatch ({warehouseDispatchOrders.length})</span>
                </button>
              )}
              {activeCategory === 'printable' && nonPrintableOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleCategoryChange('nonPrintable')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>View Non-Printable ({nonPrintableOrders.length})</span>
                </button>
              )}
              {isTargetedSearch ? (
                <button
                  type="button"
                  onClick={handleResetServerFilter}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>View All Pending Orders</span>
                </button>
              ) : (
                <Link
                  href="/admin/orders/invoice-list/list-report"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  <span>View Batch History</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => fetchPendingOrders(currentFilterPayload)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Check Again</span>
              </button>
            </div>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
            <AlertCircle className="h-10 w-10 text-slate-400 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No orders match your search criteria
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try adjusting your search query, client, courier, or ship mode filter.
            </p>
            <button
              type="button"
              onClick={handleResetLocalFilters}
              className="mt-3 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Clear table search
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                  <th className="px-3 py-3 font-semibold uppercase text-center w-12">#</th>
                  <th className="px-3 py-3 font-semibold uppercase">CLIENT & ORDER</th>
                  <th className="px-3 py-3 font-semibold uppercase">ORDER REF / PACK REF</th>
                  <th className="px-3 py-3 font-semibold uppercase">PRODUCT</th>
                  <th className="px-3 py-3 font-semibold uppercase text-center w-14">QTY</th>
                  <th className="px-3 py-3 font-semibold uppercase">COURIER & SHIPMODE</th>
                  <th className="px-3 py-3 font-semibold uppercase">AWB NO</th>
                  <th className="px-3 py-3 font-semibold uppercase">CONSIGNEE & DESTINATION</th>
                  <th className="px-3 py-3 font-semibold uppercase text-right">WEIGHT / RATE</th>
                  {activeCategory === 'nonPrintable' && (
                    <th className="px-3 py-3 font-semibold uppercase text-rose-600 dark:text-rose-400">
                      NON-PRINTABLE REASON
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {paginatedOrders.map((row, idx) => {
                  const seq = (currentPage - 1) * pageSize + idx + 1;
                  const effectiveWeight = row.weight ?? row.totalWeight;
                  const reasonList = row.nonPrintableReason
                    ? row.nonPrintableReason
                        .split(';')
                        .map((r) => r.trim())
                        .filter(Boolean)
                    : [];
                  return (
                    <tr
                      key={`${activeCategory}-${row.executionId || row.invoiceId || idx}`}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* 1. Seq */}
                      <td className="px-3 py-2.5 text-center font-mono text-slate-400 text-[11px]">
                        {seq}
                      </td>

                      {/* 2. Client & Order */}
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {row.clientName || '-'}
                        </div>
                        {row.programName && (
                          <div className="text-[10px] font-medium text-purple-600 dark:text-purple-400">
                            {row.programName}
                          </div>
                        )}
                        <div className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                          {row.clientOrderNo || '-'}
                        </div>
                        {row.orderDate && (
                          <div className="text-[11px] text-slate-400">
                            {row.orderDate}
                          </div>
                        )}
                      </td>

                      {/* 3. Order Ref & Pack Ref */}
                      <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                        <div>{row.orderRefNo || '-'}</div>
                        {row.packRefNo && (
                          <div className="text-[11px] text-slate-400">
                            Pack: {row.packRefNo}
                          </div>
                        )}
                        {row.invoiceNumber && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Inv: {row.invoiceNumber}
                          </div>
                        )}
                        {row.invoiceListBatchNo && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                            Batch: {row.invoiceListBatchNo}
                          </div>
                        )}
                      </td>

                      {/* 4. Product */}
                      <td className="px-3 py-2.5 max-w-[220px]">
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {row.productCode || '-'}
                        </div>
                        <div className="font-medium text-slate-900 dark:text-white truncate" title={row.productName}>
                          {row.productName || '-'}
                        </div>
                        {row.alternateProductName && (
                          <div className="text-[10px] text-slate-400 truncate italic">
                            Alt: {row.alternateProductName}
                          </div>
                        )}
                      </td>

                      {/* 5. Qty */}
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900 dark:text-white">
                        {row.quantity ?? 1}
                      </td>

                      {/* 6. Courier & Shipmode */}
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{row.courierName || row.courierCode || '-'}</span>
                        </div>
                        {row.shipMode && (
                          <span className="inline-block mt-0.5 text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase font-semibold">
                            {row.shipMode}
                          </span>
                        )}
                      </td>

                      {/* 7. AWB No */}
                      <td className="px-3 py-2.5 font-mono">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {row.awbNumber || '-'}
                        </div>
                        {row.routingCode && (
                          <div className="text-[10px] text-slate-400">
                            Route: {row.routingCode}
                          </div>
                        )}
                      </td>

                      {/* 8. Consignee & Destination */}
                      <td className="px-3 py-2.5 max-w-[220px]">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {row.consigneeName || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-red-400 shrink-0" />
                          <span>
                            {[row.consigneeCity, row.consigneeState, row.consigneePincode]
                              .filter(Boolean)
                              .join(', ') || '-'}
                          </span>
                        </div>
                        {row.consigneeMobile && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            Ph: {row.consigneeMobile}
                          </div>
                        )}
                      </td>

                      {/* 9. Weight / Rate */}
                      <td className="px-3 py-2.5 text-right font-mono text-[11px]">
                        <div className="text-slate-700 dark:text-slate-300">
                          {effectiveWeight !== null && effectiveWeight !== undefined
                            ? `${effectiveWeight} g`
                            : '-'}
                        </div>
                        {row.totalRate !== null && row.totalRate !== undefined && Number(row.totalRate) > 0 ? (
                          <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            ₹{Number(row.totalRate).toFixed(2)}
                          </div>
                        ) : null}
                      </td>

                      {/* 10. Non-Printable Reason (only on Non-Printable tab) */}
                      {activeCategory === 'nonPrintable' && (
                        <td className="px-3 py-2.5 max-w-[260px]">
                          {reasonList.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {reasonList.map((reason, rIdx) => (
                                <span
                                  key={rIdx}
                                  className="inline-block rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/80 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300"
                                >
                                  {reason}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination & Footer Controls */}
        {filteredOrders.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-3">
              <span>
                Showing <strong className="font-semibold text-slate-900 dark:text-white">{(currentPage - 1) * pageSize + 1}</strong> to{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {Math.min(currentPage * pageSize, filteredOrders.length)}
                </strong>{' '}
                of <strong className="font-semibold text-slate-900 dark:text-white">{filteredOrders.length}</strong> orders
                <button
                  type="button"
                  onClick={() => handleCopyData('all-tsv')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 hover:underline ml-2 cursor-pointer"
                  title="Copy all rows to clipboard"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy table</span>
                </button>
              </span>

              <div className="flex items-center gap-1.5 ml-2">
                <span className="text-[11px]">Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 py-1 font-semibold text-slate-800 dark:text-slate-200">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      <ConfirmDownloadModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleExecuteDownload}
        isDownloading={downloading}
        orders={printableOrders}
        filterPayload={currentFilterPayload}
      />
    </div>
  );
};
