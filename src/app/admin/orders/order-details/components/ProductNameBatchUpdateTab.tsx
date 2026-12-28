'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Tag,
  X,
  ArrowRight,
  Copy,
  FileSpreadsheet,
} from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import { orderEditService } from '@/services/orderEdit.service';
import { ChildOrderDto } from '@/types/orderEdit';

type SearchIdentifierType = 'SOURCE_ORDER_ID' | 'ORDER_REF_NO' | 'PACK_REF_NO' | 'AWB_NO';

interface IdentifierOption {
  value: SearchIdentifierType;
  label: string;
}

const IDENTIFIER_OPTIONS: IdentifierOption[] = [
  { value: 'SOURCE_ORDER_ID', label: 'Source Order ID' },
  { value: 'ORDER_REF_NO', label: 'Order Reference Number' },
  { value: 'PACK_REF_NO', label: 'Pack Reference Number' },
  { value: 'AWB_NO', label: 'AWB Number' },
];

interface ValidatedBatchRow {
  sno: number;
  orderType: string;
  orderNo: string;
  orderRefNo: string;
  childOrderRefNo: string;
  prodCode: string;
  prodName: string;
  orderStatus: string;
  recordStatus: 'PASS' | 'FAIL';
  reason: string;
  parentOrderId?: number;
  childOrderId?: number;
  quantity?: number;
}

interface UpdateResponseItem {
  sno: number;
  orderNo: string;
  orderRefNo: string;
  childOrderId?: number;
  oldProdName: string;
  newProdName: string;
  success: boolean;
  message: string;
}

const DISALLOWED_STATUS_KEYWORDS = ['CANCELLED', 'CANCEL', 'CLOSED'];

export const ProductNameBatchUpdateTab: React.FC = () => {
  const [identifiersText, setIdentifiersText] = useState('');
  const [searchType, setSearchType] = useState<SearchIdentifierType>('ORDER_REF_NO');
  const [searching, setSearching] = useState(false);

  const [rows, setRows] = useState<ValidatedBatchRow[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [currentProdName, setCurrentProdName] = useState('');
  const [changeToName, setChangeToName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Centered response popup modal state
  const [responseModalOpen, setResponseModalOpen] = useState(false);
  const [updateResults, setUpdateResults] = useState<UpdateResponseItem[]>([]);

  const selectedTypeLabel = useMemo(
    () => IDENTIFIER_OPTIONS.find((opt) => opt.value === searchType)?.label || 'Order Reference Number',
    [searchType]
  );

  const parseTokens = (rawText: string): string[] => {
    const parts = rawText
      .split(/[\r\n,;\t]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return Array.from(new Set(parts));
  };

  const doesRecordMatchType = (record: any, tokenLower: string, type: SearchIdentifierType): boolean => {
    const matchedVal = String(record.matchedValue || '').trim().toLowerCase();
    const matchedField = String(record.matchedField || '').trim().toLowerCase();

    const clientOrderNo = String(record.clientOrderNo || record.client_order_no || '').trim().toLowerCase();
    const orderRefNo = String(record.orderRefNo || record.order_ref_no || '').trim().toLowerCase();
    const childOrderRefNo = String(record.childOrderRefNo || record.child_order_ref_no || '').trim().toLowerCase();
    const execRefNo = String(record.executionRefNo || record.execution_ref_no || '').trim().toLowerCase();
    const packRefNo = String(record.packRefNo || record.pack_ref_no || '').trim().toLowerCase();
    const awbNo = String(record.awbNumber || record.awb_number || '').trim().toLowerCase();

    switch (type) {
      case 'SOURCE_ORDER_ID':
        return (
          clientOrderNo === tokenLower ||
          (matchedVal === tokenLower && (matchedField.includes('client') || matchedField.includes('source')))
        );
      case 'ORDER_REF_NO':
        return (
          orderRefNo === tokenLower ||
          childOrderRefNo === tokenLower ||
          execRefNo === tokenLower ||
          (matchedVal === tokenLower &&
            (matchedField.includes('order_ref') ||
              matchedField.includes('execution_ref') ||
              matchedField.includes('child_order_ref')))
        );
      case 'PACK_REF_NO':
        return packRefNo === tokenLower || (matchedVal === tokenLower && matchedField.includes('pack'));
      case 'AWB_NO':
        return awbNo === tokenLower || (matchedVal === tokenLower && matchedField.includes('awb'));
      default:
        return matchedVal === tokenLower;
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const tokens = parseTokens(identifiersText);
    if (tokens.length === 0) {
      toast.error('Please enter at least one order identifier to search.');
      return;
    }

    setSearching(true);
    setHasSearched(true);
    setCurrentPage(1);
    setTableSearch('');
    setCurrentProdName('');

    try {
      const apiResults = await orderEditService.batchStatusCheck(tokens);

      let firstPassProdName = '';
      const builtRows: ValidatedBatchRow[] = [];
      let sno = 1;

      for (const token of tokens) {
        const tokenLower = token.toLowerCase();

        // Find all matching items for this token & selected order type
        const matchedByType = apiResults.filter((item) =>
          doesRecordMatchType(item, tokenLower, searchType)
        );

        // Fallback to lookupOrder if batch status-check didn't match directly
        let matchedItems = matchedByType;
        if (matchedItems.length === 0) {
          const anyMatched = apiResults.filter(
            (item) => String(item.matchedValue || '').trim().toLowerCase() === tokenLower
          );
          if (anyMatched.length > 0) {
            // Token exists under another field than the chosen radio type -> mark invalid for chosen type
            builtRows.push({
              sno: sno++,
              orderType: selectedTypeLabel,
              orderNo: token,
              orderRefNo: anyMatched[0]?.orderRefNo || '-',
              childOrderRefNo: anyMatched[0]?.childOrderRefNo || '-',
              prodCode: anyMatched[0]?.productCode || '-',
              prodName: anyMatched[0]?.clientProductName || anyMatched[0]?.productName || '-',
              orderStatus: anyMatched[0]?.executionStatusName || anyMatched[0]?.orderLineStatusName || '-',
              recordStatus: 'FAIL',
              reason: `${selectedTypeLabel} does not match (matched ${anyMatched[0]?.matchedField || 'another field'})`,
            });
            continue;
          }
        }

        if (matchedItems.length === 0) {
          builtRows.push({
            sno: sno++,
            orderType: selectedTypeLabel,
            orderNo: token,
            orderRefNo: '-',
            childOrderRefNo: '-',
            prodCode: '-',
            prodName: '-',
            orderStatus: '-',
            recordStatus: 'FAIL',
            reason: `${selectedTypeLabel} is invalid / not found`,
          });
          continue;
        }

        // Deduplicate multiple execution rows pointing to the same childOrderId
        const seenChildIds = new Set<string>();
        for (const item of matchedItems) {
          const pId = Number(item.parentOrderId || item.parent_order_id || 0) || undefined;
          const cId = Number(item.childOrderId || item.child_order_id || 0) || undefined;
          const dedupKey = cId ? `child_${cId}` : `ref_${item.childOrderRefNo || item.orderRefNo || token}`;
          if (seenChildIds.has(dedupKey)) continue;
          seenChildIds.add(dedupKey);

          const statusName = String(
            item.executionStatusName || item.orderLineStatusName || 'UNKNOWN'
          ).toUpperCase();
          const prodCode = String(item.clientProductCode || item.productCode || '').trim();
          const currentName = String(item.clientProductName || item.productName || '').trim();

          let recordStatus: 'PASS' | 'FAIL' = 'PASS';
          let reason = 'Valid';

          if (!pId || !cId) {
            recordStatus = 'FAIL';
            reason = 'Missing parent/child order ID for update';
          } else if (DISALLOWED_STATUS_KEYWORDS.some((kw) => statusName.includes(kw))) {
            recordStatus = 'FAIL';
            reason = `Check order status (${statusName})`;
          } else if (!currentName) {
            recordStatus = 'FAIL';
            reason = 'Product name not found on order';
          } else {
            if (!firstPassProdName) {
              firstPassProdName = currentName;
            } else if (firstPassProdName !== currentName) {
              recordStatus = 'FAIL';
              reason = 'Product name is not same as first valid order';
            }
          }

          builtRows.push({
            sno: sno++,
            orderType: selectedTypeLabel,
            orderNo: token,
            orderRefNo: item.orderRefNo || '-',
            childOrderRefNo: item.childOrderRefNo || item.executionRefNo || '-',
            prodCode: prodCode || '-',
            prodName: currentName || '-',
            orderStatus: statusName,
            recordStatus,
            reason,
            parentOrderId: pId,
            childOrderId: cId,
            quantity: Number(item.quantity || 1),
          });
        }
      }

      setRows(builtRows);
      setCurrentProdName(firstPassProdName);

      const passCount = builtRows.filter((r) => r.recordStatus === 'PASS').length;
      const failCount = builtRows.length - passCount;
      if (passCount > 0) {
        toast.success(`Validated ${builtRows.length} row(s): ${passCount} passed, ${failCount} failed.`);
      } else {
        toast.warning(`Validated ${builtRows.length} row(s): 0 eligible orders found.`);
      }
    } catch (err: any) {
      console.error('Batch product name search failed:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to validate orders');
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setIdentifiersText('');
    setRows([]);
    setHasSearched(false);
    setTableSearch('');
    setCurrentProdName('');
    setChangeToName('');
    setCurrentPage(1);
    setUpdateResults([]);
  };

  const summary = useMemo(() => {
    const pass = rows.filter((r) => r.recordStatus === 'PASS').length;
    const fail = rows.length - pass;
    return { total: rows.length, pass, fail };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.orderNo.toLowerCase().includes(q) ||
        r.orderRefNo.toLowerCase().includes(q) ||
        r.childOrderRefNo.toLowerCase().includes(q) ||
        r.prodCode.toLowerCase().includes(q) ||
        r.prodName.toLowerCase().includes(q) ||
        r.recordStatus.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
    );
  }, [rows, tableSearch]);

  const totalPages = pageSize <= 0 ? 1 : Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    if (pageSize <= 0) return filteredRows;
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const passRows = useMemo(() => rows.filter((r) => r.recordStatus === 'PASS'), [rows]);

  const handleCopyTable = async () => {
    if (filteredRows.length === 0) return;
    const header = ['S.No', 'Order Type', 'Order No', 'Order Ref No', 'Prod Code', 'Prod Name', 'Order Status', 'Record Status', 'Reason'].join('\t');
    const lines = filteredRows.map((r) =>
      [r.sno, r.orderType, r.orderNo, r.orderRefNo, r.prodCode, r.prodName, r.orderStatus, r.recordStatus, r.reason].join('\t')
    );
    try {
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      toast.success(`Copied ${filteredRows.length} rows to clipboard`);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  const handleExportExcel = () => {
    if (filteredRows.length === 0) return;
    const sheetData = filteredRows.map((r) => ({
      'S.No': r.sno,
      'Order Type': r.orderType,
      'Order No': r.orderNo,
      'Order Ref No': r.orderRefNo,
      'Prod Code': r.prodCode,
      'Prod Name': r.prodName,
      'Order Status': r.orderStatus,
      'Record Status': r.recordStatus,
      Reason: r.reason,
    }));
    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Batch Product Name');
    XLSX.writeFile(wb, `batch_product_name_preview_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleBatchUpdate = async () => {
    const newName = changeToName.trim();
    if (!newName) {
      toast.error('Please enter the new product name in "Change To".');
      return;
    }
    if (passRows.length === 0) {
      toast.error('No validated PASS orders available to update.');
      return;
    }

    setSubmitting(true);
    const results: UpdateResponseItem[] = [];
    const childCache = new Map<number, ChildOrderDto[]>();

    try {
      const concurrency = 5;
      for (let i = 0; i < passRows.length; i += concurrency) {
        const batch = passRows.slice(i, i + concurrency);
        const batchRes = await Promise.all(
          batch.map(async (row): Promise<UpdateResponseItem> => {
            if (!row.parentOrderId || !row.childOrderId) {
              return {
                sno: row.sno,
                orderNo: row.orderNo,
                orderRefNo: row.orderRefNo,
                childOrderId: row.childOrderId,
                oldProdName: row.prodName,
                newProdName: newName,
                success: false,
                message: 'Missing parentOrderId or childOrderId',
              };
            }

            try {
              // Fetch fresh ChildOrderDto from backend (same endpoint used by EditOrderModal)
              let children = childCache.get(row.parentOrderId);
              if (!children) {
                children = await orderEditService.getChildOrdersByParent(row.parentOrderId);
                childCache.set(row.parentOrderId, Array.isArray(children) ? children : []);
              }

              const rawChild =
                children.find((c) => Number(c.id) === Number(row.childOrderId)) || children[0];

              if (!rawChild) {
                return {
                  sno: row.sno,
                  orderNo: row.orderNo,
                  orderRefNo: row.orderRefNo,
                  childOrderId: row.childOrderId,
                  oldProdName: row.prodName,
                  newProdName: newName,
                  success: false,
                  message: 'Child order record not found',
                };
              }

              // Same payload shape as EditOrderModal.tsx (PUT /order/child-orders/{id}), changing ONLY product name
              const childPayload = {
                ...rawChild,
                parentOrderId: row.parentOrderId,
                quantity: Number(rawChild.quantity ?? row.quantity ?? 1),
                clientProductCode: rawChild.clientProductCode || (row.prodCode !== '-' ? row.prodCode : undefined),
                clientProductName: newName,
              };

              const apiRes = await orderEditService.updateChildOrder(rawChild.id || row.childOrderId, childPayload as any);
              const apiMsg =
                apiRes?.message ||
                apiRes?.data?.message ||
                'Product name updated successfully';

              return {
                sno: row.sno,
                orderNo: row.orderNo,
                orderRefNo: row.orderRefNo,
                childOrderId: rawChild.id || row.childOrderId,
                oldProdName: row.prodName,
                newProdName: newName,
                success: true,
                message: apiMsg,
              };
            } catch (err: any) {
              const errMsg =
                err?.response?.data?.message ||
                err?.response?.data?.error ||
                err?.message ||
                'Failed to update child order product name';
              return {
                sno: row.sno,
                orderNo: row.orderNo,
                orderRefNo: row.orderRefNo,
                childOrderId: row.childOrderId,
                oldProdName: row.prodName,
                newProdName: newName,
                success: false,
                message: errMsg,
              };
            }
          })
        );
        results.push(...batchRes);
      }

      // Reflect updated product name in preview table for successful rows
      const succeededChildIds = new Set(
        results.filter((r) => r.success && r.childOrderId).map((r) => r.childOrderId)
      );
      if (succeededChildIds.size > 0) {
        setRows((prev) =>
          prev.map((row) =>
            row.childOrderId && succeededChildIds.has(row.childOrderId)
              ? { ...row, prodName: newName, reason: 'Updated' }
              : row
          )
        );
        setCurrentProdName(newName);
      }

      setUpdateResults(results);
      setResponseModalOpen(true);

      const okCount = results.filter((r) => r.success).length;
      const errCount = results.length - okCount;
      if (errCount === 0) {
        toast.success(`Updated product name for ${okCount} order(s).`);
      } else {
        toast.warning(`Completed: ${okCount} succeeded, ${errCount} failed.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const responseStats = useMemo(() => {
    const succeeded = updateResults.filter((r) => r.success).length;
    const failed = updateResults.length - succeeded;
    return { total: updateResults.length, succeeded, failed };
  }, [updateResults]);

  return (
    <div className="space-y-5">
      {/* Top Search Panel (Textarea + Order Type Radio Buttons + Search) */}
      <form
        onSubmit={handleSearch}
        className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Tag size={16} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Batch Product Name Change
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Paste multiple order numbers, validate current product names, and update product name in batch
              </p>
            </div>
          </div>
          {hasSearched && (
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Multi-order Textarea */}
          <div className="lg:col-span-8">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Enter {selectedTypeLabel}s (One per line or comma-separated)
            </label>
            <textarea
              rows={5}
              value={identifiersText}
              onChange={(e) => setIdentifiersText(e.target.value)}
              placeholder={`Paste ${selectedTypeLabel} values here...\nExample:\nZK26645275\nZK26645276`}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none resize-y"
            />
          </div>

          {/* Right: Order Identifier Radio Selection + Search Button */}
          <div className="lg:col-span-4 space-y-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Select Identifier Type
            </div>
            <div className="space-y-2">
              {IDENTIFIER_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none"
                >
                  <input
                    type="radio"
                    name="batchProductNameSearchType"
                    value={option.value}
                    checked={searchType === option.value}
                    onChange={() => setSearchType(option.value)}
                    className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-600 cursor-pointer"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={searching}
                className="w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm shadow-blue-500/20 transition-colors cursor-pointer"
              >
                {searching ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Validating Orders...</span>
                  </>
                ) : (
                  <>
                    <Search size={14} />
                    <span>Search</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Validated Results Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold">
              Total: {summary.total}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
              Pass: {summary.pass}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold">
              Fail: {summary.fail}
            </span>

            {rows.length > 0 && (
              <div className="flex items-center gap-1.5 ml-1">
                <button
                  type="button"
                  onClick={handleCopyTable}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Copy size={12} />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet size={12} />
                  <span>Excel</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value={10}>10 rows</option>
              <option value={25}>25 rows</option>
              <option value={50}>50 rows</option>
              <option value={100}>100 rows</option>
              <option value={0}>All ({filteredRows.length})</option>
            </select>

            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Filter results..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Order Type</th>
                <th className="py-2.5 px-3">Order No</th>
                <th className="py-2.5 px-3">Order Ref No</th>
                <th className="py-2.5 px-3">Prod Code</th>
                <th className="py-2.5 px-3">Prod Name</th>
                <th className="py-2.5 px-3">Order Status</th>
                <th className="py-2.5 px-3">Record Status</th>
                <th className="py-2.5 px-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {searching ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-center gap-2 font-semibold">
                      <Loader2 size={16} className="animate-spin text-blue-600" />
                      <span>Checking orders...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400 dark:text-slate-500 font-medium">
                    {hasSearched
                      ? 'No matching records found.'
                      : 'Enter order numbers above and click Search to validate orders.'}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => (
                  <tr
                    key={`${row.sno}-${row.orderNo}-${row.childOrderId ?? 'none'}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">
                      {row.sno}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.orderType}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {row.orderNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.orderRefNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.prodCode}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 min-w-[220px]">
                      {row.prodName}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold">
                        {row.orderStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {row.recordStatus === 'PASS' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                          <CheckCircle2 size={12} />
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold">
                          <XCircle size={12} />
                          FAIL
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 min-w-[160px]">
                      {row.reason}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {pageSize > 0 && filteredRows.length > pageSize && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              Showing page {currentPage} of {totalPages} ({filteredRows.length} rows)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Section (Prod Name + Change To + Change Product Name Button) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="text-center">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Action</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Update product name for all validated PASS orders ({passRows.length} eligible)
          </p>
        </div>

        <div className="max-w-2xl mx-auto space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4">
            <label className="sm:col-span-3 sm:text-right text-xs font-bold text-slate-700 dark:text-slate-300">
              Prod Name :
            </label>
            <div className="sm:col-span-9">
              <input
                type="text"
                readOnly
                value={currentProdName}
                placeholder="Validated current product name will appear here"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-not-allowed outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4">
            <label className="sm:col-span-3 sm:text-right text-xs font-bold text-slate-700 dark:text-slate-300">
              Change To : <span className="text-rose-500">*</span>
            </label>
            <div className="sm:col-span-9">
              <input
                type="text"
                value={changeToName}
                onChange={(e) => setChangeToName(e.target.value)}
                placeholder="Enter new product name to apply"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-center">
            <button
              type="button"
              disabled={submitting || passRows.length === 0 || !changeToName.trim()}
              onClick={handleBatchUpdate}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white text-xs font-extrabold flex items-center gap-2 shadow-md shadow-blue-500/20 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Updating Product Name...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} />
                  <span>Change Product Name</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Centered Response Popup Modal in Middle of Screen */}
      {responseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/80">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-md ${
                    responseStats.failed === 0 ? 'bg-emerald-600' : 'bg-amber-600'
                  }`}
                >
                  {responseStats.failed === 0 ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Batch Product Name Update Response
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Total: {responseStats.total} | Succeeded: {responseStats.succeeded} | Failed: {responseStats.failed}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResponseModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Summary Badges */}
            <div className="px-5 py-3 bg-slate-50/40 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold">
                Processed: {responseStats.total}
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                Success: {responseStats.succeeded}
              </span>
              <span className="px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-bold">
                Failed: {responseStats.failed}
              </span>
            </div>

            {/* Results Table */}
            <div className="max-h-[55vh] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">Order No</th>
                    <th className="py-2.5 px-3">Order Ref</th>
                    <th className="py-2.5 px-3">Product Name Change</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Response</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {updateResults.map((res, idx) => (
                    <tr key={`${res.orderNo}-${res.childOrderId ?? idx}`}>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {res.orderNo}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {res.orderRefNo}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-slate-400 line-through">{res.oldProdName}</span>
                          <ArrowRight size={12} className="text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900 dark:text-white">{res.newProdName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {res.success ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                            <CheckCircle2 size={12} />
                            SUCCESS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold">
                            <XCircle size={12} />
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                        {res.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end bg-slate-50/50 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setResponseModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
