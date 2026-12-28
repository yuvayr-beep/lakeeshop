'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Printer,
  FileText,
  Layers,
  RefreshCw,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  CheckSquare,
  Square,
  Filter,
  Tag,
  Grid,
  Package,
  X,
  AlertCircle,
  Clock,
  ChevronDown,
  Check,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  SingleReshipInvoiceItem,
  InvoicePrintLayoutFormat,
  InvoiceDocType,
} from '@/types/invoicePrint';
import {
  invoicePrintService,
  buildReprintPayloadFromValidItems,
} from '@/services/invoicePrint.service';
import { orderExceptionsService } from '@/services/orderExceptions.service';
import { singleOrderService, ClientItem } from '@/services/singleOrder.service';
import { mergePdfBlobs, deliverPdfBlob } from '@/lib/pdfUtils';
import {
  ReshipPrintProgressModal,
  ReshipBatchPrintJobState,
  ReshipPrintItemStatus,
} from './ReshipPrintProgressModal';

const FORMAT_LABELS: Record<InvoicePrintLayoutFormat, string> = {
  '1x1': '1x1 Thermal Label',
  '1x4': '1x4 Sheet Format',
  multi: 'Multi-Item Packing Slip',
  'thermal-4x6': '4x6 Thermal Label',
};

export default function BatchReshipPrintClient() {
  // List Data State
  const [pendingItems, setPendingItems] = useState<SingleReshipInvoiceItem[]>([]);
  const [preorderItems, setPreorderItems] = useState<SingleReshipInvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printingKey, setPrintingKey] = useState<string | null>(null);

  // Clients Dropdown State
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [clientSearch, setClientSearch] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [highlightedClientIdx, setHighlightedClientIdx] = useState(0);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Multiselect (Pending table only)
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Search & DocType
  const [searchQuery, setSearchQuery] = useState('');
  const [docType, setDocType] = useState<InvoiceDocType>('challan');

  // Batch / Print Progress Modal
  const [printJobState, setPrintJobState] = useState<ReshipBatchPrintJobState | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Load active clients list
  useEffect(() => {
    let active = true;
    singleOrderService
      .getClients()
      .then((list) => {
        if (active) setClients(list || []);
      })
      .catch((err) => {
        console.warn('Failed to fetch clients list:', err);
      });
    return () => {
      active = false;
    };
  }, []);

  // Close client dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clientNameMap = useMemo(() => {
    const map: Record<number, string> = {};
    clients.forEach((c) => {
      map[c.id] = c.clientName || c.clientCode || `Client #${c.id}`;
    });
    return map;
  }, [clients]);

  const filteredClientOptions = useMemo(() => {
    const base: Array<{ id: string; label: string; sub?: string }> = [
      { id: 'ALL', label: 'All Clients' },
      ...clients.map((c) => ({
        id: String(c.id),
        label: c.clientName || c.clientCode || `Client #${c.id}`,
        sub: c.clientCode ? `${c.clientCode} • ID ${c.id}` : `ID ${c.id}`,
      })),
    ];
    if (!clientSearch.trim()) return base;
    const q = clientSearch.toLowerCase().trim();
    return base.filter(
      (opt) =>
        opt.id === 'ALL' ||
        opt.label.toLowerCase().includes(q) ||
        (opt.sub && opt.sub.toLowerCase().includes(q))
    );
  }, [clients, clientSearch]);

  const selectedClientLabel = useMemo(() => {
    if (selectedClientId === 'ALL') return 'All Clients';
    const match = clients.find((c) => String(c.id) === selectedClientId);
    return match ? `${match.clientName}${match.clientCode ? ` (${match.clientCode})` : ''}` : `Client #${selectedClientId}`;
  }, [clients, selectedClientId]);

  // Fetch both Pending & Preorder Single Reship lists
  const fetchReshipLists = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const clientFilter = selectedClientId !== 'ALL' ? selectedClientId : undefined;
      const [pendingRes, preorderRes] = await Promise.all([
        invoicePrintService.getSingleReshipPending(clientFilter),
        invoicePrintService.getSingleReshipPreorders(clientFilter),
      ]);

      const pendingList = Array.isArray(pendingRes) ? pendingRes : [];
      const preorderList = Array.isArray(preorderRes) ? preorderRes : [];
      setPendingItems(pendingList);
      setPreorderItems(preorderList);

      const validPendingIds = new Set(pendingList.map((i) => i.executionId));
      setSelectedIds((prev) => prev.filter((id) => validPendingIds.has(id)));
    } catch (err: any) {
      console.error('Failed to fetch batch reship print lists:', err);
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to load single reship invoice lists.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    fetchReshipLists();
  }, [fetchReshipLists]);

  // Client-side search matching across both tables
  const matchesSearch = useCallback(
    (item: SingleReshipInvoiceItem): boolean => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const clientLabel = item.clientId ? clientNameMap[item.clientId] || '' : '';
      return Boolean(
        item.executionRefNo?.toLowerCase().includes(q) ||
          item.orderRefNo?.toLowerCase().includes(q) ||
          item.clientOrderNo?.toLowerCase().includes(q) ||
          item.invoiceNumber?.toLowerCase().includes(q) ||
          item.awbNumber?.toLowerCase().includes(q) ||
          item.packRefNo?.toLowerCase().includes(q) ||
          item.consigneeName?.toLowerCase().includes(q) ||
          item.consigneeCity?.toLowerCase().includes(q) ||
          item.productName?.toLowerCase().includes(q) ||
          item.productCode?.toLowerCase().includes(q) ||
          item.clientProductName?.toLowerCase().includes(q) ||
          item.clientProductCode?.toLowerCase().includes(q) ||
          item.programName?.toLowerCase().includes(q) ||
          item.shipMode?.toLowerCase().includes(q) ||
          clientLabel.toLowerCase().includes(q) ||
          String(item.executionId).includes(q)
      );
    },
    [searchQuery, clientNameMap]
  );

  const filteredPending = useMemo(
    () => pendingItems.filter(matchesSearch),
    [pendingItems, matchesSearch]
  );

  const filteredPreorders = useMemo(
    () => preorderItems.filter(matchesSearch),
    [preorderItems, matchesSearch]
  );

  // Eligible items in Pending view (must have executionId & awbNumber, matching ReshipWorkflowCard)
  const isPrintablePendingItem = useCallback((item: SingleReshipInvoiceItem) => {
    return Boolean(item.executionId && item.awbNumber);
  }, []);

  const printableFilteredPending = useMemo(
    () => filteredPending.filter(isPrintablePendingItem),
    [filteredPending, isPrintablePendingItem]
  );

  const isAllPendingSelected = useMemo(() => {
    if (printableFilteredPending.length === 0) return false;
    return printableFilteredPending.every((item) => selectedIds.includes(item.executionId));
  }, [printableFilteredPending, selectedIds]);

  const handleToggleSelectAllPending = () => {
    const visibleIds = printableFilteredPending.map((item) => item.executionId);
    if (isAllPendingSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleToggleSelectItem = (executionId: number) => {
    setSelectedIds((prev) =>
      prev.includes(executionId) ? prev.filter((id) => id !== executionId) : [...prev, executionId]
    );
  };

  const selectedPendingItems = useMemo(
    () => pendingItems.filter((item) => selectedIds.includes(item.executionId)),
    [pendingItems, selectedIds]
  );

  const isFiltered = searchQuery.trim() !== '' || selectedClientId !== 'ALL';

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedClientId('ALL');
    setClientSearch('');
  };

  // Single print uses /courier/invoice/print/single-reship/{executionId};
  // Multi-select (>1) uses /courier/invoice/print/single-reship/batch with [executionId1, executionId2, ...];
  // Both preserve the SURFACE 1x1/1x4 companion Batch Reprint merge condition.
  const handlePrintPendingItems = async (
    itemsToPrint: SingleReshipInvoiceItem[],
    format: InvoicePrintLayoutFormat,
    triggerKey: string
  ) => {
    const eligible = itemsToPrint.filter(isPrintablePendingItem);
    if (eligible.length === 0) {
      toast.warning('Please select at least one pending reship order with AWB assigned');
      return;
    }

    const labelDescription = FORMAT_LABELS[format] || format;
    const isMultiBatch = eligible.length > 1;
    setPrintingKey(triggerKey);

    const initialStatuses: ReshipPrintItemStatus[] = eligible.map((item, idx) => ({
      executionId: item.executionId,
      executionRefNo: item.executionRefNo || `#${item.executionId}`,
      orderRefNo: item.orderRefNo,
      awbNumber: item.awbNumber,
      shipMode: item.shipMode || item.preferredShipmentMode || '-',
      status: isMultiBatch || idx === 0 ? 'PROCESSING' : 'PENDING',
      message: isMultiBatch
        ? `Submitting batch print (${eligible.length} orders)...`
        : 'Requesting single-reship PDF...',
    }));

    setPrintJobState({
      active: true,
      finished: false,
      formatLabel: labelDescription,
      docType,
      total: eligible.length,
      processed: 0,
      succeeded: 0,
      failed: 0,
      items: initialStatuses,
    });
    setShowPrintModal(true);

    const collectedBlobs: Blob[] = [];
    let succeededCount = 0;
    let failedCount = 0;
    const itemResults = [...initialStatuses];

    if (isMultiBatch) {
      // Multi-select batch API: POST /courier/invoice/print/single-reship/batch?format={format}&docType={docType}
      try {
        const executionIds = eligible.map((item) => item.executionId);
        const batchBlob = await invoicePrintService.printBatchReshipInvoices(
          executionIds,
          format,
          docType
        );
        if (!batchBlob || batchBlob.size === 0) {
          throw new Error('Server returned an empty batch PDF response.');
        }

        collectedBlobs.push(batchBlob);
        succeededCount = eligible.length;

        // Apply SURFACE companion condition to any SURFACE items in the batch for 1x1 / 1x4
        const surfaceItems =
          format === '1x1' || format === '1x4'
            ? eligible.filter((item) => {
                const mode = String(item.shipMode || item.preferredShipmentMode || '')
                  .trim()
                  .toUpperCase();
                return mode === 'SURFACE' || mode === '2';
              })
            : [];

        let companionSuffix = '';
        let companionWarning = '';
        let companionMergedAll = false;

        if (surfaceItems.length > 0) {
          const companionFormat: InvoicePrintLayoutFormat = format === '1x1' ? '1x4' : '1x1';
          const surfaceRefs = Array.from(
            new Set(
              surfaceItems
                .map((s) => s.executionRefNo?.trim())
                .filter((r): r is string => Boolean(r))
            )
          );

          if (surfaceRefs.length > 0) {
            try {
              const validation = await invoicePrintService.validateReprintIdentifiers(surfaceRefs);
              if (validation?.validItems && validation.validItems.length > 0) {
                const reprintPayload = buildReprintPayloadFromValidItems(validation.validItems);
                const { blob: companionBlob } =
                  await invoicePrintService.fetchReprintValidIdentifiersBlob(
                    reprintPayload,
                    companionFormat,
                    docType
                  );
                collectedBlobs.push(companionBlob);
                companionMergedAll = true;
                companionSuffix = ` + merged SURFACE companion (${companionFormat})`;
              } else {
                companionWarning = `Batch printed (${format}); ${companionFormat} companion skipped (not eligible in Batch Reprint)`;
              }
            } catch (reprintErr: any) {
              const reprintMsg =
                reprintErr?.response?.data?.message ||
                reprintErr?.message ||
                `Failed to fetch ${companionFormat} companion`;
              companionWarning = `Batch printed (${format}); ${companionFormat} skipped: ${reprintMsg}`;
            }
          }
        }

        for (let i = 0; i < eligible.length; i++) {
          const mode = String(eligible[i].shipMode || eligible[i].preferredShipmentMode || '')
            .trim()
            .toUpperCase();
          const isSurfaceItem = mode === 'SURFACE' || mode === '2';

          if (isSurfaceItem && companionWarning) {
            itemResults[i] = {
              ...itemResults[i],
              status: 'WARNING',
              message: companionWarning,
              companionMerged: false,
            };
          } else {
            itemResults[i] = {
              ...itemResults[i],
              status: 'COMPLETED',
              message: `Batch printed ${format} (${docType}) with 'R' watermark${
                isSurfaceItem ? companionSuffix : ''
              }`,
              companionMerged: isSurfaceItem && companionMergedAll,
            };
          }
        }
      } catch (err: any) {
        failedCount = eligible.length;
        const errMsg =
          (err?.response?.data &&
            !(err.response.data instanceof Blob) &&
            err.response.data.message) ||
          err?.message ||
          `Failed batch reship print (${format})`;

        for (let i = 0; i < eligible.length; i++) {
          itemResults[i] = {
            ...itemResults[i],
            status: 'FAILED',
            message: errMsg,
          };
        }
      }

      setPrintJobState((prev) =>
        prev
          ? {
              ...prev,
              processed: eligible.length,
              succeeded: succeededCount,
              failed: failedCount,
              items: [...itemResults],
            }
          : prev
      );
    } else {
      // Single item print: POST /courier/invoice/print/single-reship/{executionId}?format={format}&docType={docType}
      const item = eligible[0];
      try {
        const primaryBlob = await orderExceptionsService.printSingleReshipInvoice(
          item.executionId,
          docType,
          format
        );
        if (!primaryBlob || primaryBlob.size === 0) {
          throw new Error('Server returned an empty PDF response.');
        }

        collectedBlobs.push(primaryBlob);

        const effectiveShippingMode = String(
          item.shipMode || item.preferredShipmentMode || ''
        )
          .trim()
          .toUpperCase();
        const isSurfaceMode =
          effectiveShippingMode === 'SURFACE' || effectiveShippingMode === '2';

        let itemStatus: ReshipPrintItemStatus['status'] = 'COMPLETED';
        let itemMessage = `Printed ${format} (${docType}) with 'R' watermark`;
        let companionMerged = false;

        if (isSurfaceMode && (format === '1x1' || format === '1x4')) {
          const companionFormat: InvoicePrintLayoutFormat = format === '1x1' ? '1x4' : '1x1';
          const execRefNo = item.executionRefNo?.trim();

          if (!execRefNo) {
            itemStatus = 'WARNING';
            itemMessage = `Printed ${format}; skipped ${companionFormat} companion (missing execution ref)`;
          } else {
            itemResults[0] = {
              ...itemResults[0],
              message: `SURFACE mode: checking Batch Reprint (${companionFormat})...`,
            };
            setPrintJobState((prev) =>
              prev ? { ...prev, items: [...itemResults] } : prev
            );

            try {
              const validation = await invoicePrintService.validateReprintIdentifiers([execRefNo]);
              if (validation?.validItems && validation.validItems.length > 0) {
                const reprintPayload = buildReprintPayloadFromValidItems(validation.validItems);
                const { blob: companionBlob } =
                  await invoicePrintService.fetchReprintValidIdentifiersBlob(
                    reprintPayload,
                    companionFormat,
                    docType
                  );
                collectedBlobs.push(companionBlob);
                companionMerged = true;
                itemMessage = `Printed ${format} + merged SURFACE companion (${companionFormat})`;
              } else {
                const reason =
                  validation?.invalidItems?.[0]?.reason ||
                  `${execRefNo} not eligible in Batch Reprint`;
                itemStatus = 'WARNING';
                itemMessage = `Printed ${format}; ${companionFormat} skipped: ${reason}`;
              }
            } catch (reprintErr: any) {
              const reprintMsg =
                reprintErr?.response?.data?.message ||
                reprintErr?.message ||
                `Failed to fetch ${companionFormat} companion`;
              itemStatus = 'WARNING';
              itemMessage = `Printed ${format}; ${companionFormat} skipped: ${reprintMsg}`;
            }
          }
        }

        succeededCount = 1;
        itemResults[0] = {
          ...itemResults[0],
          status: itemStatus,
          message: itemMessage,
          companionMerged,
        };
      } catch (err: any) {
        failedCount = 1;
        const errMsg =
          (err?.response?.data &&
            !(err.response.data instanceof Blob) &&
            err.response.data.message) ||
          err?.message ||
          `Failed to print (${format})`;
        itemResults[0] = {
          ...itemResults[0],
          status: 'FAILED',
          message: errMsg,
        };
      }

      setPrintJobState((prev) =>
        prev
          ? {
              ...prev,
              processed: 1,
              succeeded: succeededCount,
              failed: failedCount,
              items: [...itemResults],
            }
          : prev
      );
    }

    // Merge all collected PDF blobs into one PDF & deliver
    let finalBlob: Blob | null = null;
    let finalFileName: string | undefined;

    if (collectedBlobs.length > 0) {
      try {
        finalBlob =
          collectedBlobs.length === 1
            ? collectedBlobs[0]
            : await mergePdfBlobs(collectedBlobs);

        const suffix =
          eligible.length === 1
            ? eligible[0].executionRefNo || String(eligible[0].executionId)
            : `Batch_${eligible.length}_Orders`;
        finalFileName = `Reship_${docType}_${format}_${suffix}_${Date.now()}.pdf`;

        deliverPdfBlob(finalBlob, finalFileName, { autoDownload: true });
      } catch (mergeErr: any) {
        console.error('Failed to merge reship PDFs:', mergeErr);
        toast.error(mergeErr?.message || 'Generated individual PDFs, but merging failed');
      }
    }

    setPrintJobState((prev) =>
      prev
        ? {
            ...prev,
            active: false,
            finished: true,
            mergedBlob: finalBlob,
            mergedFileName: finalFileName,
          }
        : prev
    );
    setPrintingKey(null);

    if (succeededCount > 0) {
      if (failedCount === 0) {
        toast.success(
          `Printed ${succeededCount} reship ${docType}${succeededCount > 1 ? 's' : ''} (${format})! Status: INVOICE_PRINTED (6)`
        );
      } else {
        toast.warning(
          `Printed ${succeededCount} succeeded, ${failedCount} failed (${format}).`
        );
      }
      fetchReshipLists();
    } else {
      toast.error(`All ${failedCount} reship print request(s) failed.`);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* FILTER CONTROL BAR & MULTISELECT PRINT ACTIONS                      */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        {/* Inline Summary Statistics Strip */}
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Filter size={16} className="text-red-600 dark:text-red-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Filter Reship Invoices
              </h3>
            </div>

            {/* Total Invoices */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-blue-600 dark:text-blue-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Queue:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {pendingItems.length + preorderItems.length}{' '}
                {searchQuery.trim() ? (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredPending.length + filteredPreorders.length} shown)
                  </span>
                ) : (
                  <span className="text-[11px] font-normal text-slate-400">(loaded)</span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

            {/* Pending Print Count */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Pending Print:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {pendingItems.length}{' '}
                {searchQuery.trim() && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredPending.length} shown)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

            {/* Preorder Count */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Clock size={14} className="text-amber-500 dark:text-amber-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Preorders:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {preorderItems.length}{' '}
                {searchQuery.trim() && (
                  <span className="text-[11px] font-normal text-slate-400">
                    ({filteredPreorders.length} shown)
                  </span>
                )}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

            {/* Selected Count */}
            <div className="flex items-center gap-1.5 shrink-0">
              <CheckSquare size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Selected:</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {selectedPendingItems.length} item{selectedPendingItems.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

            {/* Doc Type */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Printer size={14} className="text-violet-600 dark:text-violet-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
              <span className="font-bold uppercase text-violet-600 dark:text-violet-400">
                {docType}
              </span>
            </div>

            {isFiltered && (
              <>
                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                >
                  <X size={14} /> Clear Filters
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search, Client Filter, DocType & Refresh */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Exec Ref, Order Ref, Client Order No, AWB, Product, Consignee..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-colors"
            />
          </div>

          {/* Searchable Client Filter Dropdown */}
          <div ref={clientDropdownRef} className="relative min-w-[220px]">
            <button
              type="button"
              onClick={() => {
                const nextOpen = !clientDropdownOpen;
                setClientDropdownOpen(nextOpen);
                setHighlightedClientIdx(0);
                if (nextOpen) {
                  setTimeout(() => clientSearchInputRef.current?.focus(), 0);
                }
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="truncate font-semibold">
                <span className="text-slate-400 font-medium mr-1">Client:</span>
                {selectedClientLabel}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </button>

            {clientDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-40 overflow-hidden">
                <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      ref={clientSearchInputRef}
                      type="text"
                      value={clientSearch}
                      onChange={(e) => {
                        setClientSearch(e.target.value);
                        setHighlightedClientIdx(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedClientIdx((prev) =>
                            Math.min(prev + 1, Math.max(0, filteredClientOptions.length - 1))
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedClientIdx((prev) => Math.max(prev - 1, 0));
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const chosen = filteredClientOptions[highlightedClientIdx];
                          if (chosen) {
                            setSelectedClientId(chosen.id);
                            setClientDropdownOpen(false);
                          }
                        } else if (e.key === 'Escape') {
                          setClientDropdownOpen(false);
                        }
                      }}
                      placeholder="Search client name or code..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto scrollbar-thin p-1">
                  {filteredClientOptions.map((opt, idx) => {
                    const isSelected = selectedClientId === opt.id;
                    const isHighlighted = idx === highlightedClientIdx;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedClientId(opt.id);
                          setClientDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isHighlighted
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{opt.label}</div>
                          {opt.sub && (
                            <div className="text-[10px] font-mono text-slate-400">{opt.sub}</div>
                          )}
                        </div>
                        {isSelected && <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Doc Type Selector */}
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Doc Type:
            </span>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as InvoiceDocType)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="challan">Challan</option>
              <option value="invoice">Invoice</option>
            </select>
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={fetchReshipLists}
            disabled={loading}
            className="flex items-center justify-center h-9 w-9 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs shrink-0 cursor-pointer"
            title="Refresh Pending & Preorder Reship Lists"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>

        {/* Top Print Buttons for Multiselect (Pending Reship Only) */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleToggleSelectAllPending}
              disabled={printableFilteredPending.length === 0}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-40"
            >
              {isAllPendingSelected ? (
                <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              <span>{isAllPendingSelected ? 'Deselect All' : 'Select All (Pending)'}</span>
            </button>

            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {selectedPendingItems.length} pending item(s) selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Button 1: 1x1 Thermal Label */}
            <button
              type="button"
              onClick={() => handlePrintPendingItems(selectedPendingItems, '1x1', 'batch-1x1')}
              disabled={selectedPendingItems.length === 0 || Boolean(printingKey)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingKey === 'batch-1x1' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Tag className="h-4 w-4" />
              )}
              <span>1x1 Thermal Label ({selectedPendingItems.length})</span>
            </button>

            {/* Button 2: 1x4 Sheet Format */}
            <button
              type="button"
              onClick={() => handlePrintPendingItems(selectedPendingItems, '1x4', 'batch-1x4')}
              disabled={selectedPendingItems.length === 0 || Boolean(printingKey)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingKey === 'batch-1x4' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Grid className="h-4 w-4" />
              )}
              <span>1x4 Sheet Format ({selectedPendingItems.length})</span>
            </button>

            {/* Button 3: Multi-Item Packing Slip */}
            <button
              type="button"
              onClick={() => handlePrintPendingItems(selectedPendingItems, 'multi', 'batch-multi')}
              disabled={selectedPendingItems.length === 0 || Boolean(printingKey)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {printingKey === 'batch-multi' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>Multi-Item Slip ({selectedPendingItems.length})</span>
            </button>

            {/* Button 4: 4x6 Thermal */}
            <button
              type="button"
              onClick={() =>
                handlePrintPendingItems(selectedPendingItems, 'thermal-4x6', 'batch-thermal-4x6')
              }
              disabled={selectedPendingItems.length === 0 || Boolean(printingKey)}
              className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:bg-amber-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Print 4x6 Zebra Industrial Thermal Label PDF"
            >
              {printingKey === 'batch-thermal-4x6' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Printer className="h-4 w-4" />
              )}
              <span>4x6 Thermal ({selectedPendingItems.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SPLIT TABLES: PENDING RESHIP PRINT vs RESHIP PREORDERS              */}
      {/* =================================================================== */}
      {loading ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-24 text-slate-500">
          <Loader2 className="h-9 w-9 animate-spin text-blue-600 mb-3" />
          <p className="text-sm font-semibold">Loading pending &amp; preorder reship invoices...</p>
          <p className="text-xs text-slate-400 mt-1">Retrieving single reship queues from gateway</p>
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-16 text-center text-red-500">
          <AlertTriangle className="h-10 w-10 text-red-500 mb-2" />
          <p className="text-sm font-semibold">{error}</p>
          <button
            type="button"
            onClick={fetchReshipLists}
            className="mt-3 px-4 py-2 text-xs font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : pendingItems.length === 0 && preorderItems.length === 0 ? (
        <div className="p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-20 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/40">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 mb-4">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            No Pending or Preorder Reship Invoices Found
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
            {selectedClientId !== 'ALL'
              ? `No single reship invoices are queued for ${selectedClientLabel}.`
              : 'All pending single reship invoices have already been printed.'}
          </p>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={fetchReshipLists}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Check Again</span>
            </button>
          </div>
        </div>
      ) : filteredPending.length === 0 && filteredPreorders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-12 shadow-2xs dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center py-16 text-center text-slate-500">
          <AlertCircle className="h-10 w-10 text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No reship invoices match your search query
          </p>
          <p className="text-xs text-slate-400 mt-1">Try adjusting or clearing your search term.</p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="mt-3 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Clear search &amp; filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* =============================================================== */}
          {/* TABLE 1: PENDING SINGLE RESHIP INVOICES (PRINT ENABLED)         */}
          {/* =============================================================== */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  <Package className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Pending Reship Print
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ready to print single-reship labels &amp; challans (&apos;R&apos; watermark)
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <span className="font-mono text-sm">{filteredPending.length}</span> Pending
                </span>
              </div>
            </div>

            {filteredPending.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No Pending Reship Invoices
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  All matching single reship invoices are already printed.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs scrollbar-thin">
                <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                      <th className="py-2.5 px-2.5 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={isAllPendingSelected}
                          onChange={handleToggleSelectAllPending}
                          disabled={printableFilteredPending.length === 0}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          title="Select / Deselect all pending reship invoices"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-10 text-center">#</th>
                      <th className="py-2.5 px-3 font-semibold uppercase">Order / Exec Ref</th>
                      <th className="py-2.5 px-3 font-semibold uppercase">Client &amp; Product</th>
                      <th className="py-2.5 px-2.5 font-semibold uppercase">AWB / Mode</th>
                      <th className="py-2.5 px-3 text-right font-semibold uppercase min-w-[235px]">
                        Print Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {filteredPending.map((item, idx) => {
                      const isSelected = selectedIds.includes(item.executionId);
                      const canPrint = isPrintablePendingItem(item);
                      const resolvedClientName =
                        (item.clientId ? clientNameMap[item.clientId] : null) ||
                        item.programName ||
                        (item.clientId ? `Client #${item.clientId}` : '-');
                      const effectiveMode = String(
                        item.shipMode || item.preferredShipmentMode || ''
                      )
                        .trim()
                        .toUpperCase();
                      const isSurface = effectiveMode === 'SURFACE' || effectiveMode === '2';

                      return (
                        <tr
                          key={item.executionId || item.id || idx}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-blue-50/50 dark:bg-slate-800/60' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!canPrint}
                              onChange={() => handleToggleSelectItem(item.executionId)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40"
                              title={
                                canPrint
                                  ? 'Select for batch reship print'
                                  : 'AWB & Execution ID required for printing'
                              }
                            />
                          </td>

                          <td className="py-2.5 px-2 text-center font-mono text-slate-400 text-[11px]">
                            {idx + 1}
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {item.executionRefNo || `Exec #${item.executionId}`}
                              </span>
                              {item.reshipTag && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                  {item.reshipTag}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {item.orderRefNo || '-'}
                              {item.clientOrderNo ? ` • ${item.clientOrderNo}` : ''}
                            </div>
                            {item.invoiceNumber && (
                              <div className="text-[10px] font-mono text-slate-400">
                                Inv: {item.invoiceNumber}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-3 max-w-[220px]">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {resolvedClientName}
                            </div>
                            <div
                              className="text-[11px] text-slate-600 dark:text-slate-300 truncate"
                              title={item.productName || item.clientProductName || ''}
                            >
                              {item.productName || item.clientProductName || '-'}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {item.productCode || ''} • Qty: {item.quantity ?? 1}
                              {item.consigneeCity ? ` • ${item.consigneeCity}` : ''}
                            </div>
                          </td>

                          <td className="py-2.5 px-2.5">
                            <div className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 text-[11px]">
                              {item.awbNumber || (
                                <span className="text-amber-600">No AWB</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isSurface
                                    ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                                title={
                                  isSurface
                                    ? 'SURFACE mode: 1x1 / 1x4 automatically merges companion Batch Reprint PDF'
                                    : undefined
                                }
                              >
                                <Truck className="h-2.5 w-2.5" />
                                {effectiveMode || '-'}
                              </span>
                            </div>
                          </td>

                          {/* Row Print Buttons (Exact same formats & conditions as ReshipWorkflowCard / Group Print) */}
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handlePrintPendingItems(
                                    [item],
                                    '1x1',
                                    `row-1x1-${item.executionId}`
                                  )
                                }
                                disabled={Boolean(printingKey) || !canPrint}
                                className="inline-flex items-center space-x-1 px-2 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800 transition-colors disabled:opacity-40 cursor-pointer"
                                title={
                                  canPrint
                                    ? `Print 1x1 Reship (${docType})`
                                    : 'AWB required before printing'
                                }
                              >
                                {printingKey === `row-1x1-${item.executionId}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Tag className="h-3.5 w-3.5" />
                                )}
                                <span>1x1</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handlePrintPendingItems(
                                    [item],
                                    '1x4',
                                    `row-1x4-${item.executionId}`
                                  )
                                }
                                disabled={Boolean(printingKey) || !canPrint}
                                className="inline-flex items-center space-x-1 px-2 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-40 cursor-pointer"
                                title={
                                  canPrint
                                    ? `Print 1x4 Reship (${docType})`
                                    : 'AWB required before printing'
                                }
                              >
                                {printingKey === `row-1x4-${item.executionId}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Grid className="h-3.5 w-3.5" />
                                )}
                                <span>1x4</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handlePrintPendingItems(
                                    [item],
                                    'multi',
                                    `row-multi-${item.executionId}`
                                  )
                                }
                                disabled={Boolean(printingKey) || !canPrint}
                                className="inline-flex items-center space-x-1 px-2 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-40 cursor-pointer"
                                title={
                                  canPrint
                                    ? `Print Multi Reship (${docType})`
                                    : 'AWB required before printing'
                                }
                              >
                                {printingKey === `row-multi-${item.executionId}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileText className="h-3.5 w-3.5" />
                                )}
                                <span>Multi</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handlePrintPendingItems(
                                    [item],
                                    'thermal-4x6',
                                    `row-thermal-4x6-${item.executionId}`
                                  )
                                }
                                disabled={Boolean(printingKey) || !canPrint}
                                className="inline-flex items-center space-x-1 px-2 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200 dark:border-amber-800 transition-colors disabled:opacity-40 cursor-pointer"
                                title={
                                  canPrint
                                    ? `Print 4x6 Thermal Reship (${docType})`
                                    : 'AWB required before printing'
                                }
                              >
                                {printingKey === `row-thermal-4x6-${item.executionId}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Printer className="h-3.5 w-3.5" />
                                )}
                                <span>4x6</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 font-semibold">
                      <td
                        colSpan={4}
                        className="py-2.5 px-3 text-right text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 font-extrabold"
                      >
                        Total Pending:
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-left">
                        <span className="inline-flex items-center justify-center min-w-[30px] px-2.5 py-0.5 text-xs font-bold font-mono rounded-full border text-emerald-800 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-900/60 border-emerald-300 dark:border-emerald-700 shadow-2xs">
                          {filteredPending.length}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* TABLE 2: RESHIP PREORDERS (VIEW ONLY — NO PRINT OPTION)         */}
          {/* =============================================================== */}
          <div className="rounded-3xl border border-amber-200/80 dark:border-amber-900/50 bg-white p-5 shadow-2xs dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 dark:border-amber-900/40 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Reship Preorders
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800 uppercase">
                      PREORDER
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Scheduled / preorder reshipments (View only — printing disabled)
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <span className="font-mono text-sm">{filteredPreorders.length}</span> Preorders
                </span>
              </div>
            </div>

            {filteredPreorders.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-8 w-8 text-amber-500 mx-auto mb-2 opacity-80" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No Reship Preorders Found
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  No single reship preorder invoices queued at this time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-amber-200/80 dark:border-amber-900/50 shadow-2xs scrollbar-thin">
                <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                  <thead>
                    <tr className="border-b border-amber-200/80 bg-amber-50/60 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 font-semibold uppercase">
                      <th className="py-2.5 px-2.5 w-10 text-center">#</th>
                      <th className="py-2.5 px-3 font-semibold uppercase">Order / Exec Ref</th>
                      <th className="py-2.5 px-3 font-semibold uppercase">Client &amp; Product</th>
                      <th className="py-2.5 px-2.5 font-semibold uppercase">AWB / Mode</th>
                      <th className="py-2.5 px-3 text-right font-semibold uppercase">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100/70 bg-white dark:divide-amber-900/30 dark:bg-slate-900">
                    {filteredPreorders.map((item, idx) => {
                      const resolvedClientName =
                        (item.clientId ? clientNameMap[item.clientId] : null) ||
                        item.programName ||
                        (item.clientId ? `Client #${item.clientId}` : '-');
                      const effectiveMode = String(
                        item.shipMode || item.preferredShipmentMode || ''
                      )
                        .trim()
                        .toUpperCase();

                      return (
                        <tr
                          key={item.executionId || item.id || idx}
                          className="hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors"
                        >
                          <td className="py-2.5 px-2.5 text-center font-mono text-slate-400 text-[11px]">
                            {idx + 1}
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {item.executionRefNo || `Exec #${item.executionId}`}
                              </span>
                              {item.reshipTag && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                  {item.reshipTag}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {item.orderRefNo || '-'}
                              {item.clientOrderNo ? ` • ${item.clientOrderNo}` : ''}
                            </div>
                            {item.orderDate && (
                              <div className="text-[10px] font-mono text-slate-400">
                                Order Date: {item.orderDate}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-3 max-w-[220px]">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {resolvedClientName}
                            </div>
                            <div
                              className="text-[11px] text-slate-600 dark:text-slate-300 truncate"
                              title={item.productName || item.clientProductName || ''}
                            >
                              {item.productName || item.clientProductName || '-'}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {item.productCode || ''} • Qty: {item.quantity ?? 1}
                              {item.consigneeCity ? ` • ${item.consigneeCity}` : ''}
                            </div>
                          </td>

                          <td className="py-2.5 px-2.5">
                            <div className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 text-[11px]">
                              {item.awbNumber || '-'}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {effectiveMode || '-'}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <Clock className="h-3 w-3" />
                                PREORDER
                              </span>
                              {item.isHold && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                  HOLD
                                </span>
                              )}
                              {item.courierStatus && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  {item.courierStatus}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-amber-200/80 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/40 font-semibold">
                      <td
                        colSpan={4}
                        className="py-2.5 px-3 text-right text-xs uppercase tracking-wider text-amber-900 dark:text-amber-200 font-extrabold"
                      >
                        Total Preorders:
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center justify-center min-w-[30px] px-2.5 py-0.5 text-xs font-bold font-mono rounded-full border text-amber-900 dark:text-amber-100 bg-amber-100/90 dark:bg-amber-900/60 border-amber-300 dark:border-amber-700 shadow-2xs">
                          {filteredPreorders.length}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* BOTTOM OF SCREEN: GRANDTOTAL SUMMARY CARD                           */}
      {/* =================================================================== */}
      {(pendingItems.length > 0 || preorderItems.length > 0) && (
        <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 p-5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 font-medium">Pending Print:</span>
              <span className="font-bold text-slate-900 dark:text-white font-mono text-sm">
                {filteredPending.length.toLocaleString()}
              </span>
            </div>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 font-medium">Preorders:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400 font-mono text-sm">
                {filteredPreorders.length.toLocaleString()}
              </span>
            </div>
            {selectedPendingItems.length > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {selectedPendingItems.length.toLocaleString()} Pending Selected
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 px-5 py-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xs">
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
              Grandtotal :
            </span>
            <span className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 font-mono tracking-tight">
              {(filteredPending.length + filteredPreorders.length).toLocaleString()}
            </span>
            <span className="text-sm font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Reship Invoices
            </span>
          </div>
        </div>
      )}

      {/* Batch Reship Print Progress & PDF Download Modal */}
      <ReshipPrintProgressModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        jobState={printJobState}
      />
    </div>
  );
}
