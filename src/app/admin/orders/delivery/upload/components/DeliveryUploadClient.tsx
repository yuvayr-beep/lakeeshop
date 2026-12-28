'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import {
  UploadCloud,
  FileSpreadsheet,
  Truck,
  Loader2,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
  Download,
  RotateCcw,
  FileDown,
  Info,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { deliveryService } from '@/services/delivery.service';
import { playSuccessBeep, playErrorBeep } from '@/services/outscan.service';
import { DeliveryUploadData, DeliveryUploadFailureItem } from '@/types/delivery';

const DELIVERY_UPLOAD_BATCH_SIZE = 50;
const ERROR_ROW_REGEX = /^Row\s+(\d+)\s*\(([^)]+)\):\s*(.*)$/i;

interface PreparedChunkRow {
  srcRowIdx: number;
  excelRowNumber: number;
  identifier: string;
}

interface PreparedUploadChunk {
  file: File;
  rows: PreparedChunkRow[];
}

interface UploadProgressState {
  currentBatch: number;
  totalBatches: number;
  processedRows: number;
  totalRows: number;
  passCount: number;
  failCount: number;
}

function getCellDisplayText(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';
  if (cell.w !== undefined && cell.w !== null && String(cell.w).trim() !== '') {
    return String(cell.w).trim();
  }
  if (cell.v !== undefined && cell.v !== null) {
    return String(cell.v).trim();
  }
  return '';
}

async function prepareDeliveryUploadChunks(
  file: File
): Promise<{ chunks: PreparedUploadChunk[]; totalRows: number } | null> {
  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv');

  let wb: XLSX.WorkBook;
  if (isCsv) {
    const csvText = await file.text();
    wb = XLSX.read(csvText, { type: 'string', raw: true });
  } else {
    const buffer = await file.arrayBuffer();
    wb = XLSX.read(buffer, { type: 'array', cellNF: true });
  }

  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    return null;
  }

  const sheetName =
    wb.SheetNames.find((name) => name.trim().toLowerCase() === 'status upload') ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) {
    return null;
  }

  const range = XLSX.utils.decode_range(ws['!ref']);

  // Locate header row (normally row 0)
  let headerRowIdx = range.s.r;
  let idCol = range.s.c;
  const maxHeaderScan = Math.min(range.e.r, range.s.r + 5);
  for (let r = range.s.r; r <= maxHeaderScan; r++) {
    let rowHasValue = false;
    let foundIdCol = -1;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const txt = getCellDisplayText(ws[XLSX.utils.encode_cell({ r, c })]);
      if (txt) {
        rowHasValue = true;
        const upper = txt.toUpperCase();
        if (
          upper === 'IDENTIFIER' ||
          upper === 'AWB' ||
          upper === 'AWB_NUMBER' ||
          upper === 'AWB NO'
        ) {
          foundIdCol = c;
        }
      }
    }
    if (rowHasValue) {
      headerRowIdx = r;
      if (foundIdCol !== -1) {
        idCol = foundIdCol;
      }
      break;
    }
  }

  const dataRows: PreparedChunkRow[] = [];
  for (let r = headerRowIdx + 1; r <= range.e.r; r++) {
    const firstColText = getCellDisplayText(
      ws[XLSX.utils.encode_cell({ r, c: range.s.c })]
    ).toUpperCase();
    if (firstColText.startsWith('STATUS UPLOAD SPECIFICATION')) {
      break;
    }

    let hasAnyValue = false;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== '') {
        hasAnyValue = true;
        break;
      }
    }
    if (!hasAnyValue) continue;

    const identifier = getCellDisplayText(ws[XLSX.utils.encode_cell({ r, c: idCol })]);
    dataRows.push({
      srcRowIdx: r,
      excelRowNumber: r + 1,
      identifier,
    });
  }

  // Keep small files single-shot and completely untouched
  if (dataRows.length <= DELIVERY_UPLOAD_BATCH_SIZE) {
    return null;
  }

  const baseName = file.name.replace(/\.(xlsx|xls|csv)$/i, '') || 'delivery_upload';
  const chunks: PreparedUploadChunk[] = [];
  const totalChunks = Math.ceil(dataRows.length / DELIVERY_UPLOAD_BATCH_SIZE);

  for (let idx = 0; idx < totalChunks; idx++) {
    const start = idx * DELIVERY_UPLOAD_BATCH_SIZE;
    const chunkRows = dataRows.slice(start, start + DELIVERY_UPLOAD_BATCH_SIZE);
    const chunkWs: XLSX.WorkSheet = {};

    // Copy header row into row 0
    for (let c = range.s.c; c <= range.e.c; c++) {
      const headerCell = ws[XLSX.utils.encode_cell({ r: headerRowIdx, c })];
      if (headerCell) {
        chunkWs[XLSX.utils.encode_cell({ r: 0, c })] = { ...headerCell };
      }
    }

    // Copy chunk data rows cleanly preserving exact cell types, numeric precision, and Excel dates
    chunkRows.forEach((rowMeta, rowOffset) => {
      const dstR = rowOffset + 1;
      for (let c = range.s.c; c <= range.e.c; c++) {
        const srcCell = ws[XLSX.utils.encode_cell({ r: rowMeta.srcRowIdx, c })];
        if (srcCell) {
          chunkWs[XLSX.utils.encode_cell({ r: dstR, c })] = { ...srcCell };
        }
      }
    });

    chunkWs['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: range.s.c },
      e: { r: chunkRows.length, c: range.e.c },
    });
    if (ws['!cols']) {
      chunkWs['!cols'] = ws['!cols'];
    }

    if (isCsv) {
      const csvChunkContent = XLSX.utils.sheet_to_csv(chunkWs);
      const chunkFile = new File(
        [csvChunkContent],
        `${baseName}_part_${idx + 1}_of_${totalChunks}.csv`,
        { type: 'text/csv;charset=utf-8' }
      );
      chunks.push({ file: chunkFile, rows: chunkRows });
    } else {
      const chunkWb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(chunkWb, chunkWs, sheetName);
      const outBuffer = XLSX.write(chunkWb, { bookType: 'xlsx', type: 'array' });
      const chunkFile = new File(
        [outBuffer],
        `${baseName}_part_${idx + 1}_of_${totalChunks}.xlsx`,
        {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }
      );
      chunks.push({ file: chunkFile, rows: chunkRows });
    }
  }

  return { chunks, totalRows: dataRows.length };
}

function remapChunkFailures(
  chunkData: DeliveryUploadData,
  chunk: PreparedUploadChunk
): DeliveryUploadFailureItem[] {
  const normalized = normalizeDeliveryFailures(chunkData);
  const rowLookupById = new Map<string, number>();
  chunk.rows.forEach((rowMeta) => {
    if (rowMeta.identifier && !rowLookupById.has(rowMeta.identifier)) {
      rowLookupById.set(rowMeta.identifier, rowMeta.excelRowNumber);
    }
  });

  return normalized.map((item) => {
    const parsedRow = typeof item.row === 'number' ? item.row : Number(item.row);
    let originalRow: number | string | undefined = item.row;

    if (!Number.isNaN(parsedRow) && parsedRow >= 2 && parsedRow - 2 < chunk.rows.length) {
      originalRow = chunk.rows[parsedRow - 2].excelRowNumber;
    } else if (item.identifier && rowLookupById.has(item.identifier)) {
      originalRow = rowLookupById.get(item.identifier);
    }

    return {
      ...item,
      row: originalRow,
    };
  });
}

function normalizeDeliveryFailures(
  data: DeliveryUploadData | null | undefined
): DeliveryUploadFailureItem[] {
  if (!data) return [];

  // Parse row numbers from string errors like "Row 62 (21296614725372): ..."
  const rowByIdentifier = new Map<string, number>();
  if (Array.isArray(data.errors)) {
    for (const err of data.errors) {
      if (typeof err === 'string') {
        const match = err.match(ERROR_ROW_REGEX);
        if (match) {
          const rowNum = Number(match[1]);
          const id = match[2].trim();
          if (id && !rowByIdentifier.has(id)) {
            rowByIdentifier.set(id, rowNum);
          }
        }
      } else if (err && typeof err === 'object') {
        const id = String(err.identifier || err.barcode || '').trim();
        if (id && err.row !== undefined && !rowByIdentifier.has(id)) {
          rowByIdentifier.set(id, Number(err.row));
        }
      }
    }
  }

  if (Array.isArray(data.failures) && data.failures.length > 0) {
    return data.failures.map((item) => {
      const identifier = String(item.identifier || item.barcode || '').trim();
      const reason = String(item.reason || item.error || item.message || 'Failed to update status');
      const row = item.row ?? (identifier ? rowByIdentifier.get(identifier) : undefined);
      return {
        ...item,
        identifier: identifier || '-',
        reason,
        row,
      };
    });
  }

  if (Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((err, index) => {
      if (typeof err === 'string') {
        const match = err.match(ERROR_ROW_REGEX);
        if (match) {
          return {
            row: Number(match[1]),
            identifier: match[2].trim(),
            reason: match[3].trim(),
          };
        }
        return {
          row: index + 1,
          identifier: '-',
          reason: err,
        };
      }

      const identifier = String(err.identifier || err.barcode || '-').trim();
      const reason = String(err.reason || err.error || err.message || JSON.stringify(err));
      return {
        row: err.row ?? index + 1,
        identifier,
        reason,
      };
    });
  }

  return [];
}

export default function DeliveryUploadClient() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<DeliveryUploadData | null>(null);
  const [lastUploadedFileName, setLastUploadedFileName] = useState<string>('');
  const [failureSearchQuery, setFailureSearchQuery] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clearDropzoneFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setUploadResult(null);
      setUploadProgress(null);
      setLastUploadedFileName('');
      setFailureSearchQuery('');
      e.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
      setUploadResult(null);
      setUploadProgress(null);
      setLastUploadedFileName('');
      setFailureSearchQuery('');
    }
  };

  const handleClearFile = () => {
    clearDropzoneFile();
    setUploadResult(null);
    setUploadProgress(null);
    setLastUploadedFileName('');
    setFailureSearchQuery('');
  };

  const handleDownloadTemplate = async () => {
    try {
      setDownloadingTemplate(true);
      await deliveryService.downloadUploadTemplate('xlsx');
      toast.success('Sample delivery template downloaded successfully.');
    } catch (err: any) {
      console.error('Failed to download template:', err);
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to download sample template.';
      toast.error(msg);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select an Excel or CSV file to upload.');
      return;
    }

    const currentFileName = selectedFile.name;

    try {
      setUploading(true);
      setUploadResult(null);
      setUploadProgress(null);
      setLastUploadedFileName('');
      setFailureSearchQuery('');

      let prepared: { chunks: PreparedUploadChunk[]; totalRows: number } | null = null;
      try {
        prepared = await prepareDeliveryUploadChunks(selectedFile);
      } catch (parseErr) {
        console.warn('Could not chunk delivery file client-side, falling back to single upload:', parseErr);
      }

      // Small files (<= 50 rows) upload directly in one request
      if (!prepared) {
        // StatusId = 11 (DELIVERED), type = AWB
        const res = await deliveryService.uploadDeliveryFile(selectedFile);

        if (res && res.data) {
          setUploadResult(res.data);
          setLastUploadedFileName(currentFileName);
          clearDropzoneFile();
          const failures = normalizeDeliveryFailures(res.data);
          const failCount = Math.max(res.data.failCount ?? 0, failures.length);

          if (failCount === 0 && res.data.passCount > 0) {
            playSuccessBeep();
            toast.success(
              res.message || `Successfully marked all ${res.data.passCount} orders as DELIVERED.`
            );
          } else if (res.data.passCount > 0 && failCount > 0) {
            playErrorBeep();
            toast.warning(
              `Delivery batch processed: ${res.data.passCount} passed, ${failCount} failed.`
            );
          } else if (failCount > 0) {
            playErrorBeep();
            toast.error(
              res.message || `Delivery update failed for ${failCount} item(s) in the sheet.`
            );
          } else {
            playSuccessBeep();
            toast.success(res.message || 'File processed successfully.');
          }
        } else {
          setLastUploadedFileName(currentFileName);
          clearDropzoneFile();
          toast.info(res?.message || 'File uploaded successfully.');
        }
        return;
      }

      // Large files: upload in 50-row batches so requests complete well within gateway/Nginx timeouts
      const { chunks, totalRows } = prepared;
      let totalCount = 0;
      let passCount = 0;
      let failCount = 0;
      let processedRows = 0;
      const allFailures: DeliveryUploadFailureItem[] = [];

      setUploadProgress({
        currentBatch: 1,
        totalBatches: chunks.length,
        processedRows: 0,
        totalRows,
        passCount: 0,
        failCount: 0,
      });

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        setUploadProgress({
          currentBatch: i + 1,
          totalBatches: chunks.length,
          processedRows,
          totalRows,
          passCount,
          failCount,
        });

        try {
          const res = await deliveryService.uploadDeliveryFile(chunk.file);
          const chunkData = res?.data;

          if (chunkData) {
            const mappedFailures = remapChunkFailures(chunkData, chunk);
            const chunkFail = Math.max(chunkData.failCount ?? 0, mappedFailures.length);
            const chunkTotal = chunkData.totalCount ?? chunk.rows.length;
            const chunkPass = chunkData.passCount ?? Math.max(0, chunkTotal - chunkFail);

            totalCount += chunkTotal;
            passCount += chunkPass;
            failCount += chunkFail;
            allFailures.push(...mappedFailures);
          } else {
            totalCount += chunk.rows.length;
            passCount += chunk.rows.length;
          }
        } catch (chunkErr: any) {
          console.error(`Delivery batch ${i + 1}/${chunks.length} error:`, chunkErr);
          const chunkErrData: DeliveryUploadData | undefined = chunkErr?.response?.data?.data;

          if (chunkErrData) {
            const mappedFailures = remapChunkFailures(chunkErrData, chunk);
            const chunkFail = Math.max(chunkErrData.failCount ?? 0, mappedFailures.length);
            const chunkTotal = chunkErrData.totalCount ?? chunk.rows.length;
            const chunkPass = chunkErrData.passCount ?? Math.max(0, chunkTotal - chunkFail);

            totalCount += chunkTotal;
            passCount += chunkPass;
            failCount += chunkFail;
            allFailures.push(...mappedFailures);
          } else {
            const errMsg =
              chunkErr?.response?.data?.message ||
              chunkErr?.message ||
              `Batch ${i + 1} request failed`;
            totalCount += chunk.rows.length;
            failCount += chunk.rows.length;
            chunk.rows.forEach((rowMeta) => {
              allFailures.push({
                row: rowMeta.excelRowNumber,
                identifier: rowMeta.identifier || '-',
                reason: errMsg,
              });
            });
          }
        }

        processedRows += chunk.rows.length;

        const aggregatedResult: DeliveryUploadData = {
          totalCount,
          passCount,
          failCount,
          failures: [...allFailures],
        };
        setUploadResult(aggregatedResult);
        setUploadProgress({
          currentBatch: Math.min(i + 1, chunks.length),
          totalBatches: chunks.length,
          processedRows,
          totalRows,
          passCount,
          failCount,
        });
      }

      setLastUploadedFileName(currentFileName);
      clearDropzoneFile();

      if (failCount === 0 && passCount > 0) {
        playSuccessBeep();
        toast.success(
          `Successfully marked all ${passCount} orders as DELIVERED across ${chunks.length} batches.`
        );
      } else if (passCount > 0 && failCount > 0) {
        playErrorBeep();
        toast.warning(
          `Completed ${chunks.length} batches: ${passCount} delivered, ${failCount} failed.`
        );
      } else if (failCount > 0) {
        playErrorBeep();
        toast.error(`Delivery update failed for ${failCount} item(s) across ${chunks.length} batches.`);
      } else {
        playSuccessBeep();
        toast.success('File processed successfully.');
      }
    } catch (err: any) {
      playErrorBeep();
      console.error('Delivery upload error:', err);
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to upload and process delivery sheet.';
      toast.error(msg);

      if (err?.response?.data?.data) {
        setUploadResult(err.response.data.data);
        setLastUploadedFileName(currentFileName);
        clearDropzoneFile();
      }
    } finally {
      setUploading(false);
    }
  };

  const failuresList = useMemo(() => normalizeDeliveryFailures(uploadResult), [uploadResult]);

  const effectiveFailCount = Math.max(uploadResult?.failCount ?? 0, failuresList.length);

  const filteredFailures = useMemo(() => {
    const q = failureSearchQuery.trim().toLowerCase();
    if (!q) return failuresList;
    return failuresList.filter((item) => {
      const searchable = [item.row, item.identifier, item.reason]
        .filter((v) => v !== undefined && v !== null)
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [failuresList, failureSearchQuery]);

  const handleExportFailuresExcel = () => {
    if (failuresList.length === 0) return;

    const exportRows = failuresList.map((item, index) => ({
      '#': index + 1,
      Row: item.row ?? '-',
      'Airwaybill (AWB)': String(item.identifier || '-'),
      'Failure Reason': String(item.reason || ''),
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws['!cols'] = [{ wch: 8 }, { wch: 10 }, { wch: 24 }, { wch: 70 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Failed Deliveries');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `delivery_failed_list_${dateStamp}_${Date.now()}.xlsx`);
    toast.success(`Downloaded ${exportRows.length} failed record(s) as Excel.`);
  };

  const handleExportErrorsCSV = () => {
    if (failuresList.length === 0) return;

    const headers = ['#', 'Row', 'Airwaybill (AWB)', 'Failure Reason'];
    const rows = failuresList.map((item, index) => {
      const rowNo = item.row ?? '-';
      const awb = item.identifier || '-';
      const reason = item.reason || '';
      return [
        `"${index + 1}"`,
        `"${rowNo}"`,
        `"${String(awb).replace(/"/g, '""')}"`,
        `"${String(reason).replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `delivery_upload_failures_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 animate-fadeIn w-full pb-20">
      {/* =================================================================== */}
      {/* TOP OVERVIEW & ACTIONS BAR */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3 shrink-0">
        <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <UploadCloud size={16} className="text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Delivery Upload Overview
                </h3>
              </div>

              {/* Mode stat: Fixed to AWB */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Truck size={14} className="text-blue-600 dark:text-blue-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Identifier Mode:
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Airwaybill (AWB){' '}
                  <span className="text-[11px] font-normal text-emerald-600 dark:text-emerald-400">
                    (Target: DELIVERED)
                  </span>
                </span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:border-slate-800 hidden sm:block shrink-0" />

              {/* File stat */}
              <div className="flex items-center gap-1.5 shrink-0">
                <FileText size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Selected File:
                </span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {selectedFile ? selectedFile.name : 'None selected'}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    {selectedFile
                      ? `(${(selectedFile.size / 1024).toFixed(1)} KB)`
                      : '(.xlsx / .csv)'}
                  </span>
                </span>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Sample Template Download */}
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                title="Download sample delivery upload template"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {downloadingTemplate ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Download size={13} />
                )}
                <span>Download Sample Template</span>
              </button>

              {/* Delivery Update Link */}
              <Link
                href="/admin/orders/delivery/update"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Truck size={13} />
                <span>Delivery Update</span>
              </Link>

              {/* Courier Manifest Link */}
              <Link
                href="/admin/orders/outscan/manifest"
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet size={13} />
                <span>Courier Manifest</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Upload Config & Drag-Drop Controls */}
        <div className="space-y-4 pt-1">
          {/* Target Status Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Barcode Identifier:
              </span>
              <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 flex items-center gap-1.5 shadow-2xs">
                <Truck size={14} />
                <span>Airwaybill (AWB)</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl">
              <Info size={13} className="text-blue-500" />
              <span>
                Target Status:{' '}
                <strong className="text-slate-700 dark:text-slate-200 font-bold">
                  DELIVERED (Status ID: 11)
                </strong>
              </span>
            </div>
          </div>

          {/* Drag & Drop File Zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-7 text-center flex flex-col items-center justify-center gap-3 transition-all ${
              isDragging
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                : selectedFile
                  ? 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                  : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 bg-slate-50/30 dark:bg-slate-800/20'
            }`}
          >
            {selectedFile ? (
              <div className="flex flex-col items-center gap-2 animate-scaleIn">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-2xs">
                  <FileSpreadsheet size={26} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Size: {(selectedFile.size / 1024).toFixed(1)} KB &bull; Type:{' '}
                    {selectedFile.name.endsWith('.csv') ? 'CSV File' : 'Excel Spreadsheet'}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <label className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer">
                    Change File
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleClearFile}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <X size={13} />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-2xs">
                  <FileSpreadsheet size={24} />
                </div>

                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Select or drag & drop Excel / CSV file with AWB numbers
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Supports <strong className="text-slate-600 dark:text-slate-300">.xlsx</strong>,{' '}
                    <strong className="text-slate-600 dark:text-slate-300">.xls</strong>, and{' '}
                    <strong className="text-slate-600 dark:text-slate-300">.csv</strong> formats
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 mt-1">
                  <label className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer">
                    Browse File
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    disabled={downloadingTemplate}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingTemplate ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    <span>Download Sample Template</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>Selected mode:</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">AWB</span>
              <span>&bull; Target Status:</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                DELIVERED (Status 11)
              </span>
            </div>

            <div className="flex items-center gap-2">
              {selectedFile && (
                <button
                  type="button"
                  onClick={handleClearFile}
                  disabled={uploading}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={!selectedFile || uploading}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>
                      {uploadProgress && uploadProgress.totalBatches > 1
                        ? `Processing Batch ${uploadProgress.currentBatch} / ${uploadProgress.totalBatches}...`
                        : 'Processing Deliveries...'}
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Upload & Process Delivery</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {uploading && uploadProgress && uploadProgress.totalBatches > 1 && (
            <div className="rounded-2xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-2 animate-fadeIn">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-blue-700 dark:text-blue-300">
                  <Loader2 size={13} className="animate-spin" />
                  <span>
                    Processing Batch {uploadProgress.currentBatch} of {uploadProgress.totalBatches}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="text-slate-600 dark:text-slate-300">
                    {uploadProgress.processedRows} / {uploadProgress.totalRows} rows
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Passed: {uploadProgress.passCount}
                  </span>
                  {uploadProgress.failCount > 0 && (
                    <span className="text-rose-600 dark:text-rose-400">
                      Failed: {uploadProgress.failCount}
                    </span>
                  )}
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300 rounded-full"
                  style={{
                    width: `${
                      uploadProgress.totalRows > 0
                        ? Math.round(
                            (uploadProgress.processedRows / uploadProgress.totalRows) * 100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* UPLOAD RESULTS SUMMARY SECTION */}
      {/* =================================================================== */}
      {uploadResult && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-4 animate-fadeIn">
          {/* Result Header & Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              {effectiveFailCount === 0 ? (
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 size={18} />
                </div>
              ) : uploadResult.passCount > 0 ? (
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <AlertTriangle size={18} />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <XCircle size={18} />
                </div>
              )}
              <div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {effectiveFailCount === 0
                    ? 'Delivery Batch Completed Successfully'
                    : uploadResult.passCount > 0
                      ? 'Delivery Batch Completed with Failures'
                      : 'Delivery Batch Failed'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {effectiveFailCount === 0
                    ? `All ${uploadResult.passCount} orders were marked as DELIVERED.`
                    : `${uploadResult.passCount} of ${uploadResult.totalCount} orders processed. ${effectiveFailCount} failed.`}
                  {lastUploadedFileName ? ` (File: ${lastUploadedFileName})` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {failuresList.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExportFailuresExcel}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet size={13} />
                    <span>Download Failed (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportErrorsCSV}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown size={13} />
                    <span>Download CSV</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleClearFile}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Upload Another File</span>
              </button>
            </div>
          </div>

          {/* Metric Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Rows
                </span>
                <p className="text-lg font-black text-slate-800 dark:text-slate-100">
                  {uploadResult.totalCount}
                </p>
              </div>
              <FileSpreadsheet size={22} className="text-slate-400" />
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/50 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                  Delivered (Passed)
                </span>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {uploadResult.passCount}
                </p>
              </div>
              <CheckCircle2 size={22} className="text-emerald-500" />
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/50 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                  Failed
                </span>
                <p className="text-lg font-black text-rose-600 dark:text-rose-400">
                  {effectiveFailCount}
                </p>
              </div>
              <XCircle size={22} className="text-rose-500" />
            </div>
          </div>

          {/* Failures Detail List if any */}
          {failuresList.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle size={14} />
                    <span>Failed List ({failuresList.length})</span>
                  </h5>
                  <span className="text-[11px] text-slate-400">
                    Review the items below that failed transition to DELIVERED
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-52 sm:w-64">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filter by AWB or reason..."
                      value={failureSearchQuery}
                      onChange={(e) => setFailureSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleExportFailuresExcel}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Export Excel (.xlsx)</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/20 dark:bg-rose-950/10 max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-rose-100/60 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 uppercase font-bold text-[10px] tracking-wider sticky top-0 backdrop-blur-xs">
                    <tr>
                      <th className="py-2.5 px-3 w-12">#</th>
                      <th className="py-2.5 px-3 w-20">Row</th>
                      <th className="py-2.5 px-3">Airwaybill (AWB)</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Failure Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rose-100 dark:divide-rose-900/40 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                    {filteredFailures.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center font-sans text-slate-400">
                          No failed records match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredFailures.map((item, idx) => (
                        <tr
                          key={`${item.identifier}-${idx}`}
                          className="hover:bg-rose-100/40 dark:hover:bg-rose-900/20 transition-colors"
                        >
                          <td className="py-2 px-3 text-slate-400 font-sans">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-600 dark:text-slate-300">
                            {item.row ?? '-'}
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">
                            {item.identifier}
                          </td>
                          <td className="py-2 px-3 font-sans">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                              <XCircle size={10} /> FAILED
                            </span>
                          </td>
                          <td className="py-2 px-3 font-sans text-rose-600 dark:text-rose-400">
                            {item.reason}
                          </td>
                        </tr>
                      ))
                    )}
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
