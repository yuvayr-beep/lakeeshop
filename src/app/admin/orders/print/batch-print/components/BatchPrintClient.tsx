'use client';

import React, { useState, useMemo } from 'react';
import {
  Printer,
  FileText,
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  Tag,
  Grid,
  Layers,
  XCircle,
  RotateCcw,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ValidReprintItem,
  InvalidReprintItem,
  ValidateIdentifiersResponseData,
  BatchPrintRequestPayload,
  InvoicePrintLayoutFormat,
  InvoiceDocType,
} from '@/types/invoicePrint';
import { invoicePrintService } from '@/services/invoicePrint.service';

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

export default function BatchPrintClient() {
  // Input State
  const [rawInputText, setRawInputText] = useState('');
  const [docType, setDocType] = useState<InvoiceDocType>('challan');

  // Loading States
  const [isValidating, setIsValidating] = useState(false);
  const [printingAction, setPrintingAction] = useState<string | null>(null);

  // Validation Result State
  const [validationResult, setValidationResult] =
    useState<ValidateIdentifiersResponseData | null>(null);

  // Selected Valid Items for Print
  const [selectedIdentifiers, setSelectedIdentifiers] = useState<string[]>([]);

  // Pagination State for Valid Items
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  // Helper to parse comma-separated or newline-separated identifiers
  const parsedIdentifiers = useMemo(() => {
    if (!rawInputText.trim()) return [];
    return rawInputText
      .split(/[\n,\r]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }, [rawInputText]);

  // Handle Validate / Search Button Click
  const handleValidateIdentifiers = async () => {
    if (parsedIdentifiers.length === 0) {
      toast.warning('Please enter at least one order identifier or reference number');
      return;
    }

    setIsValidating(true);
    setValidationResult(null);
    setSelectedIdentifiers([]);

    try {
      const data = await invoicePrintService.validateReprintIdentifiers(parsedIdentifiers);
      setValidationResult(data);

      // Auto-select all valid items by default
      if (data?.validItems && data.validItems.length > 0) {
        setSelectedIdentifiers(data.validItems.map((item) => item.identifier));
        toast.success(
          `Validated ${data.validCount} valid item(s), ${data.invalidCount} invalid item(s).`
        );
      } else {
        toast.error('No valid items found matching the submitted identifiers.');
      }
    } catch (err: any) {
      console.error('Validation error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to validate identifiers';
      toast.error(msg);
    } finally {
      setIsValidating(false);
    }
  };

  // Clear Input & Results
  const handleClearAll = () => {
    setRawInputText('');
    setValidationResult(null);
    setSelectedIdentifiers([]);
    setCurrentPage(1);
  };

  // Multiselect Handlers
  const validItems = validationResult?.validItems || [];
  const invalidItems = validationResult?.invalidItems || [];

  const handleToggleSelectItem = (identifier: string) => {
    setSelectedIdentifiers((prev) =>
      prev.includes(identifier)
        ? prev.filter((id) => id !== identifier)
        : [...prev, identifier]
    );
  };

  const isAllSelected = useMemo(() => {
    if (validItems.length === 0) return false;
    return validItems.every((item) => selectedIdentifiers.includes(item.identifier));
  }, [validItems, selectedIdentifiers]);

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIdentifiers([]);
    } else {
      setSelectedIdentifiers(validItems.map((item) => item.identifier));
    }
  };

  // Selected Item Objects
  const selectedValidItems = useMemo(() => {
    return validItems.filter((item) => selectedIdentifiers.includes(item.identifier));
  }, [validItems, selectedIdentifiers]);

  // Construct BatchPrintRequestPayload from selected valid items
  const buildBatchPrintPayload = (items: ValidReprintItem[]): BatchPrintRequestPayload => {
    const packRefNos = Array.from(
      new Set(items.map((i) => i.packRefNo).filter(Boolean) as string[])
    );
    const awbNumbers = Array.from(
      new Set(items.map((i) => i.awbNumber).filter(Boolean) as string[])
    );
    const executionRefNos = Array.from(
      new Set(items.map((i) => i.executionRefNo).filter(Boolean) as string[])
    );
    const orderRefNos = Array.from(
      new Set(items.map((i) => i.orderRefNo).filter(Boolean) as string[])
    );
    const invoiceNumbers = Array.from(
      new Set(items.map((i) => i.invoiceNumber).filter(Boolean) as string[])
    );
    const batchNos = Array.from(
      new Set(items.map((i) => i.batchNo).filter(Boolean) as string[])
    );
    const identifiers = Array.from(
      new Set(items.map((i) => i.identifier).filter(Boolean) as string[])
    );

    return {
      packRefNos: packRefNos.length ? packRefNos : undefined,
      awbNumbers: awbNumbers.length ? awbNumbers : undefined,
      executionRefNos: executionRefNos.length ? executionRefNos : undefined,
      orderRefNos: orderRefNos.length ? orderRefNos : undefined,
      invoiceNumbers: invoiceNumbers.length ? invoiceNumbers : undefined,
      batchNos: batchNos.length ? batchNos : undefined,
      identifiers: identifiers.length ? identifiers : undefined,
    };
  };

  // Execute Batch Print (1x1, 1x4, Multi, or 4x6 Thermal)
  const handleExecuteBatchPrint = async (
    targetItems: ValidReprintItem[],
    format: InvoicePrintLayoutFormat,
    formatLabel: string
  ) => {
    if (targetItems.length === 0) {
      toast.warning('Please select at least one valid item to print');
      return;
    }

    const payload = buildBatchPrintPayload(targetItems);
    const toastId = toast.loading(`Generating ${formatLabel} for ${targetItems.length} item(s)...`);
    setPrintingAction(`print-${format}`);

    try {
      await invoicePrintService.batchPrintInvoices(payload, format, docType);
      toast.success(`${formatLabel} generated successfully!`, { id: toastId });
    } catch (err: any) {
      console.error(`Batch Print ${format} error:`, err);
      const msg = err?.response?.data?.message || err?.message || `Failed to print ${formatLabel}`;
      toast.error(msg, { id: toastId });
    } finally {
      setPrintingAction(null);
    }
  };

  // Pagination for Valid Items
  const totalPages = Math.max(1, Math.ceil(validItems.length / itemsPerPage));
  const paginatedValidItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return validItems.slice(start, start + itemsPerPage);
  }, [validItems, currentPage, itemsPerPage]);

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* =================================================================== */}
      {/* STEP 1: INPUT TEXTAREA & IDENTIFIER ENTRY CARD */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 shrink-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 shrink-0">
              <Printer className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Batch Order Identifier Entry
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter order identifiers (Pack Ref No, AWB No, Execution Ref No, Order Ref No, Client Order No, Invoice No, or Batch No).
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Doc Type:
            </span>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as InvoiceDocType)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-1.5 text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="challan">Challan</option>
              <option value="invoice">Invoice</option>
            </select>
          </div>
        </div>

        {/* Textarea */}
        <div className="space-y-2">
          <textarea
            rows={4}
            value={rawInputText}
            onChange={(e) => setRawInputText(e.target.value)}
            placeholder="Paste or enter identifiers separated by commas or line-by-line (e.g.&#10;2608000181, DLRY1234567890&#10;EX-2026-001&#10;INV-2026-001)"
            className="w-full p-3.5 text-xs font-mono rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-colors"
          />
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
            <span>
              Detected Tokens:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {parsedIdentifiers.length}
              </strong>
            </span>
            <span className="text-[11px] italic">
              Supports comma-separated or line-by-line values
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleClearAll}
            disabled={!rawInputText && !validationResult}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear Input & Results</span>
          </button>

          <button
            type="button"
            onClick={handleValidateIdentifiers}
            disabled={parsedIdentifiers.length === 0 || isValidating}
            className="inline-flex items-center space-x-2 px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {isValidating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            <span>Search & Validate Identifiers ({parsedIdentifiers.length})</span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* VALIDATION RESULTS SECTION (MATCHING /admin/orders/print/print-invoice) */}
      {/* =================================================================== */}
      {validationResult && (
        <div className="space-y-4">
          {/* Summary Statistics & Print Buttons Control Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
            <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
              {/* Filter Heading + Inline Summary Statistics */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                {/* Heading */}
                <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                  <Filter size={16} className="text-blue-600 dark:text-blue-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                    Batch Print Summary
                  </h3>
                </div>

                {/* Stats 1: Total Submitted */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Layers size={14} className="text-blue-600 dark:text-blue-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Total Submitted:</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">
                    {validationResult.totalSubmitted}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

                {/* Stats 2: Valid Items */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Valid Items:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {validationResult.validCount}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

                {/* Stats 3: Invalid Items */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Invalid Items:</span>
                  <span
                    className={`font-bold ${
                      validationResult.invalidCount > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {validationResult.invalidCount}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block shrink-0" />

                {/* Stats 4: Selected for Print */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <CheckSquare size={14} className="text-indigo-600 dark:text-indigo-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Selected:</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {selectedIdentifiers.length} items
                  </span>
                </div>

                <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden xl:block shrink-0" />

                {/* Stats 5: Doc Format Type */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Printer size={14} className="text-amber-600 dark:text-amber-400" />
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Doc Format:</span>
                  <span className="font-bold uppercase text-amber-600 dark:text-amber-400">
                    {docType}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Bar: Select All / Deselect All + 4 Batch Print Buttons */}
            <div className="pt-1 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  {isAllSelected ? (
                    <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-400" />
                  )}
                  <span>{isAllSelected ? 'Deselect All' : 'Select All Valid'}</span>
                </button>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {selectedIdentifiers.length} of {validItems.length} selected for batch print
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* 1x1 Thermal Label */}
                <button
                  type="button"
                  onClick={() =>
                    handleExecuteBatchPrint(selectedValidItems, '1x1', '1x1 Thermal Label')
                  }
                  disabled={selectedIdentifiers.length === 0 || Boolean(printingAction)}
                  className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {printingAction === 'print-1x1' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Tag className="h-4 w-4" />
                  )}
                  <span>1x1 Thermal Label ({selectedIdentifiers.length})</span>
                </button>

                {/* 1x4 Sheet Format */}
                <button
                  type="button"
                  onClick={() =>
                    handleExecuteBatchPrint(selectedValidItems, '1x4', '1x4 Sheet Format')
                  }
                  disabled={selectedIdentifiers.length === 0 || Boolean(printingAction)}
                  className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {printingAction === 'print-1x4' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Grid className="h-4 w-4" />
                  )}
                  <span>1x4 Sheet ({selectedIdentifiers.length})</span>
                </button>

                {/* Multi-Item Packing Slip */}
                <button
                  type="button"
                  onClick={() =>
                    handleExecuteBatchPrint(selectedValidItems, 'multi', 'Multi-Item Slip')
                  }
                  disabled={selectedIdentifiers.length === 0 || Boolean(printingAction)}
                  className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 active:bg-purple-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {printingAction === 'print-multi' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Layers className="h-4 w-4" />
                  )}
                  <span>Multi Slip ({selectedIdentifiers.length})</span>
                </button>

                {/* 4x6 Zebra Industrial Thermal Label */}
                <button
                  type="button"
                  onClick={() =>
                    handleExecuteBatchPrint(selectedValidItems, 'thermal-4x6', '4x6 Thermal Label')
                  }
                  disabled={selectedIdentifiers.length === 0 || Boolean(printingAction)}
                  className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:bg-amber-800 rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Batch Print 4x6 Zebra Industrial Thermal Label PDF"
                >
                  {printingAction === 'print-thermal-4x6' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  <span>4x6 Thermal ({selectedIdentifiers.length})</span>
                </button>
              </div>
            </div>
          </div>

          {/* Valid Items Table Section */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400 font-semibold uppercase">
                    <th className="py-3 px-3 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={isAllSelected}
                        onChange={handleSelectAll}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3 w-16 text-center">#</th>
                    <th className="py-3 px-3 font-semibold uppercase">Identifier</th>
                    <th className="py-3 px-3 font-semibold uppercase">Matched By</th>
                    <th className="py-3 px-3 font-semibold uppercase">Invoice / Pack Ref</th>
                    <th className="py-3 px-3 font-semibold uppercase">AWB / Exec Ref</th>
                    <th className="py-3 px-3 font-semibold uppercase">Batch No</th>
                    <th className="py-3 px-3 font-semibold uppercase">Client</th>
                    <th className="py-3 px-3 text-right font-semibold uppercase min-w-[280px]">Row Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {paginatedValidItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500 dark:text-slate-400">
                        No valid items to display.
                      </td>
                    </tr>
                  ) : (
                    paginatedValidItems.map((item, idx) => {
                      const isSelected = selectedIdentifiers.includes(item.identifier);
                      const sNo = (currentPage - 1) * itemsPerPage + idx + 1;

                      return (
                        <tr
                          key={`${item.identifier}-${idx}`}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-blue-50/50 dark:bg-slate-800/60' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectItem(item.identifier)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">
                            {sNo}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                            {item.identifier}
                          </td>
                          <td className="py-3 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                              {item.matchedBy || 'AUTO'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                            <div className="font-semibold text-slate-900 dark:text-white">{item.invoiceNumber || '-'}</div>
                            <div className="text-slate-400">{item.packRefNo || ''}</div>
                          </td>
                          <td className="py-3 px-3 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                            <div className="font-semibold text-slate-900 dark:text-white">{item.awbNumber || '-'}</div>
                            <div className="text-slate-400">{item.executionRefNo || ''}</div>
                          </td>
                          <td className="py-3 px-3 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                            {item.batchNo || '-'}
                          </td>
                          <td className="py-3 px-3 text-slate-700 dark:text-slate-300 font-medium">
                            {item.clientName || '-'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* Row 1x1 */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleExecuteBatchPrint([item], '1x1', '1x1 Thermal Label')
                                }
                                disabled={Boolean(printingAction)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer disabled:opacity-40"
                                title="Print 1x1 Thermal Label"
                              >
                                <span>1x1</span>
                              </button>
                              {/* Row 1x4 */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleExecuteBatchPrint([item], '1x4', '1x4 Sheet Format')
                                }
                                disabled={Boolean(printingAction)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer disabled:opacity-40"
                                title="Print 1x4 Sheet Format"
                              >
                                <span>1x4</span>
                              </button>
                              {/* Row Multi */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleExecuteBatchPrint([item], 'multi', 'Multi-Item Slip')
                                }
                                disabled={Boolean(printingAction)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-lg border border-purple-200 dark:border-purple-800 transition-colors cursor-pointer disabled:opacity-40"
                                title="Multi-Item Packing Slip"
                              >
                                <span>Multi</span>
                              </button>
                              {/* Row 4x6 */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleExecuteBatchPrint([item], 'thermal-4x6', '4x6 Thermal Label')
                                }
                                disabled={Boolean(printingAction)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg border border-amber-200 dark:border-amber-800 transition-colors cursor-pointer disabled:opacity-40"
                                title="Print 4x6 Zebra Industrial Thermal Label PDF"
                              >
                                <span>4x6</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center space-x-2">
                <span>Show</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2 py-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                >
                  {PER_PAGE_OPTIONS.map((num) => (
                    <option key={num} value={num}>
                      {num}
                    </option>
                  ))}
                </select>
                <span>entries per page</span>
              </div>

              <div>
                Showing {validItems.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
                {Math.min(currentPage * itemsPerPage, validItems.length)} of {validItems.length}{' '}
                Valid Items
              </div>

              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-3 py-1 font-bold">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Invalid Items Section (if any invalid items returned) */}
          {invalidItems.length > 0 && (
            <div className="p-4 sm:p-5 bg-rose-50/60 dark:bg-rose-950/30 rounded-3xl border border-rose-200 dark:border-rose-900 shadow-2xs space-y-3">
              <div className="flex items-center space-x-2 text-rose-800 dark:text-rose-300 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                <span>Invalid or Unmatched Identifiers ({invalidItems.length})</span>
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-400">
                The following submitted identifiers could not be matched or are invalid for printing:
              </p>

              <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/60 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-rose-100/50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 font-semibold uppercase border-b border-rose-200 dark:border-rose-900">
                      <th className="py-2.5 px-3 w-16 text-center">#</th>
                      <th className="py-2.5 px-3">Submitted Identifier</th>
                      <th className="py-2.5 px-3">Failure Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rose-100 dark:divide-rose-900/40 text-xs">
                    {invalidItems.map((inv, idx) => (
                      <tr key={`${inv.identifier}-${idx}`}>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-rose-600">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {inv.identifier}
                        </td>
                        <td className="py-2.5 px-3 text-rose-700 dark:text-rose-400">
                          {inv.reason || 'Not found or not eligible for batch print'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
