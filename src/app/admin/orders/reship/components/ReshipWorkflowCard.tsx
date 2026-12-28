'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Truck,
  Barcode,
  Printer,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  Package,
  Hash,
  ExternalLink,
  MapPin,
  Clock,
  Send,
  AlertCircle,
  FileText,
} from 'lucide-react';
import {
  orderExceptionsService,
  ReshipSubmitResponse,
} from '@/services/orderExceptions.service';
import { InvoicePrintLayoutFormat } from '@/types/invoicePrint';
import {
  invoicePrintService,
  buildReprintPayloadFromValidItems,
} from '@/services/invoicePrint.service';
import { mergePdfBlobs, deliverPdfBlob } from '@/lib/pdfUtils';
import { ReassignCourierModal } from './ReassignCourierModal';
import { toast } from 'sonner';

const RESHIP_PRINT_FORMATS: { format: InvoicePrintLayoutFormat; label: string }[] = [
  { format: '1x1', label: '1x1' },
  { format: '1x4', label: '1x4' },
  { format: 'thermal-4x6', label: 'Thermal 4x6' },
  { format: 'multi', label: 'Multi' },
];

export interface ActiveReshipData {
  executionId: number;
  executionRefNo: string;
  executionStatus: number; // 4: COURIER_ASSIGNED, 5: AWB_ASSIGNED, 6: INVOICE_PRINTED
  childOrderId: number;
  sourceExecutionId?: number;
  packRefNo?: string;
  courierId?: number;
  courierName?: string;
  courierServiceId?: number;
  shipMode?: string;
  preferredShipmentMode?: string | null;
  productCode?: string;
  productName?: string;
  awbNumber?: string | null;
  pincode?: string;
  city?: string;
  state?: string;
  customerName?: string;
  mobile?: string;
  invoicePrinted?: boolean;
}

interface ReshipWorkflowCardProps {
  data: ActiveReshipData;
  onUpdateData: (updater: (prev: ActiveReshipData) => ActiveReshipData) => void;
  onNewReshipment?: () => void;
  clientId?: number;
  productId?: number;
  preferredShipmentMode?: string | null;
  productCode?: string | null;
}

export function ReshipWorkflowCard({
  data,
  onUpdateData,
  onNewReshipment,
  clientId,
  productId,
  preferredShipmentMode,
  productCode,
}: ReshipWorkflowCardProps) {
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [assigningAwb, setAssigningAwb] = useState(false);
  const [printingFormat, setPrintingFormat] = useState<InvoicePrintLayoutFormat | null>(null);
  const [awbError, setAwbError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied ${label}: ${text}`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Step 3: Call carrier API to assign AWB (POST /order/reship/assign-awb/{executionId})
  const handleAssignAwbApi = async () => {
    setAssigningAwb(true);
    setAwbError(null);
    try {
      const res = await orderExceptionsService.assignAwbViaApi(data.executionId);
      
      // Success check: res.data.successItems has assigned AWB
      if (res?.data?.successItems && res.data.successItems.length > 0) {
        const item = res.data.successItems[0];
        const newAwb = item.awbNumber;
        onUpdateData((prev) => ({
          ...prev,
          awbNumber: newAwb,
          executionStatus: 5,
        }));
        setAwbError(null);
        toast.success(`AWB Assigned successfully: ${newAwb}`);
      } else if (res?.data?.failedItems && res.data.failedItems.length > 0) {
        // Carrier failure (e.g. Delhivery API Error)
        const errMsg = res.data.failedItems[0].errorMessage || 'Carrier failed to generate AWB';
        setAwbError(errMsg);
        toast.error(errMsg);
      } else if (res?.data?.awbNumber) {
        const newAwb = res.data.awbNumber;
        onUpdateData((prev) => ({
          ...prev,
          awbNumber: newAwb,
          executionStatus: 5,
        }));
        setAwbError(null);
        toast.success(`AWB Assigned successfully: ${newAwb}`);
      } else if (res?.awbNumber) {
        onUpdateData((prev) => ({
          ...prev,
          awbNumber: res.awbNumber,
          executionStatus: 5,
        }));
        setAwbError(null);
        toast.success(`AWB Assigned: ${res.awbNumber}`);
      } else {
        toast.info(res?.message || 'AWB request completed');
      }
    } catch (err: any) {
      console.error('Assign AWB error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to assign AWB via carrier API';
      setAwbError(msg);
      toast.error(msg);
    } finally {
      setAssigningAwb(false);
    }
  };

  // Step 4: Print Single Reship Challan with 'R' watermark (POST /courier/invoice/print/single-reship/{executionId}?format={format}&docType=challan)
  const handlePrintChallan = async (format: InvoicePrintLayoutFormat) => {
    if (!data.executionId) {
      toast.error('Execution ID is missing for printing');
      return;
    }

    setPrintingFormat(format);
    try {
      const primaryBlob = await orderExceptionsService.printSingleReshipInvoice(
        data.executionId,
        'challan',
        format
      );
      if (!primaryBlob || primaryBlob.size === 0) {
        throw new Error('Server returned an empty PDF response.');
      }

      onUpdateData((prev) => ({
        ...prev,
        executionStatus: 6,
        invoicePrinted: true,
      }));

      const primaryFileName = `Reship_challan_${format}_${data.executionRefNo || data.executionId}_${Date.now()}.pdf`;

      // Only after primary 1x1 or 1x4 print succeeds AND shipping mode is SURFACE,
      // check Batch Reprint using Execution Ref No, fetch companion format (1x1 -> 1x4, 1x4 -> 1x1),
      // merge both PDFs into one file in memory, and deliver it to the user.
      const effectiveShippingMode = String(
        data.shipMode || preferredShipmentMode || data.preferredShipmentMode || ''
      )
        .trim()
        .toUpperCase();
      const isSurfaceMode =
        effectiveShippingMode === 'SURFACE' || effectiveShippingMode === '2';

      if (isSurfaceMode && (format === '1x1' || format === '1x4')) {
        const companionFormat: InvoicePrintLayoutFormat = format === '1x1' ? '1x4' : '1x1';
        const execRefNo = data.executionRefNo?.trim();

        if (!execRefNo) {
          deliverPdfBlob(primaryBlob, primaryFileName);
          toast.warning(
            `Printed ${format}, but execution reference number is missing for merged Batch Reprint (${companionFormat}).`
          );
        } else {
          const mergeToastId = toast.loading(
            `Reship (${format}) printed. Checking Batch Reprint (${companionFormat}) & merging PDF...`
          );
          try {
            const validation = await invoicePrintService.validateReprintIdentifiers([execRefNo]);
            if (validation?.validItems && validation.validItems.length > 0) {
              const reprintPayload = buildReprintPayloadFromValidItems(validation.validItems);
              const { blob: companionBlob } =
                await invoicePrintService.fetchReprintValidIdentifiersBlob(
                  reprintPayload,
                  companionFormat,
                  'challan'
                );

              const mergedBlob = await mergePdfBlobs([primaryBlob, companionBlob]);
              const mergedFileName = `Reship_${format}_Merged_${companionFormat}_${execRefNo}_${Date.now()}.pdf`;
              deliverPdfBlob(mergedBlob, mergedFileName, { autoDownload: true });

              toast.success(
                `Merged ${format} + ${companionFormat} PDF downloaded for ${execRefNo}. Status: INVOICE_PRINTED (6)`,
                { id: mergeToastId }
              );
            } else {
              deliverPdfBlob(primaryBlob, primaryFileName);
              const reason =
                validation?.invalidItems?.[0]?.reason ||
                `${execRefNo} is not eligible in Batch Reprint.`;
              toast.warning(
                `Reship (${format}) printed, Batch Reprint (${companionFormat}) skipped: ${reason}`,
                { id: mergeToastId }
              );
            }
          } catch (reprintErr: any) {
            console.warn(
              `Auto Batch Reprint (${companionFormat}) / merge error for ${execRefNo}:`,
              reprintErr?.message || reprintErr
            );
            deliverPdfBlob(primaryBlob, primaryFileName);
            const errMsg =
              reprintErr?.response?.data?.message ||
              reprintErr?.message ||
              `Failed to fetch/merge Batch Reprint (${companionFormat}); downloaded ${format} only.`;
            toast.warning(errMsg, { id: mergeToastId });
          }
        }
      } else {
        deliverPdfBlob(primaryBlob, primaryFileName);
        toast.success(
          `Reship Challan (${format}) generated with 'R' watermark! Status: INVOICE_PRINTED (6)`
        );
      }
    } catch (err: any) {
      console.warn('Print reship challan error:', err?.message || err);
      const msg =
        (err?.response?.data && !(err.response.data instanceof Blob) && err.response.data.message) ||
        err?.message ||
        `Failed to print challan (${format})`;
      toast.error(msg);
    } finally {
      setPrintingFormat(null);
    }
  };

  // Status computation
  const isAwbAssigned = Boolean(data.awbNumber || data.executionStatus >= 5);
  const isInvoicePrinted = Boolean(data.invoicePrinted || data.executionStatus >= 6);

  return (
    <>
      <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-blue-500/30 dark:border-blue-500/20 shadow-md p-6 space-y-6">
        {/* Top Header with Order Identifiers and New Action */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-mono text-xs font-black">
                {data.executionRefNo}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                (Execution ID #{data.executionId})
              </span>
              {data.executionStatus === 4 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                  Status 4: COURIER_ASSIGNED
                </span>
              )}
              {data.executionStatus === 5 && (
                <span className="px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[11px] font-bold">
                  Status 5: AWB_ASSIGNED
                </span>
              )}
              {data.executionStatus >= 6 && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                  <CheckCircle2 size={12} />
                  Status 6: INVOICE_PRINTED (Ready for Packing)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-3">
              <span>Child Order #{data.childOrderId}</span>
              {data.packRefNo && (
                <span>&bull; Pack Ref: <strong className="font-mono text-slate-700 dark:text-slate-200">{data.packRefNo}</strong></span>
              )}
              {data.pincode && (
                <span>&bull; Destination: <strong className="text-slate-700 dark:text-slate-200">{data.city || ''} {data.state || ''} ({data.pincode})</strong></span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onNewReshipment && (
              <button
                type="button"
                onClick={onNewReshipment}
                className="px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>New Reshipment</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Step Reshipment Stepper */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* ======================================================== */}
          {/* STEP 1: RESHIP CREATED */}
          {/* ======================================================== */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3 relative">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Step 1
              </span>
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                <Check size={12} strokeWidth={3} />
              </span>
            </div>

            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Package size={14} className="text-emerald-600" />
                Reship Created
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Execution Type 2 (RS-1)
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Execution ID:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {data.executionId}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Stock & Invoice:</span>
                <span className="font-bold text-emerald-600">Allocated</span>
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* STEP 2: COURIER ASSIGNED */}
          {/* ======================================================== */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3 relative">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Step 2
              </span>
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                <Check size={12} strokeWidth={3} />
              </span>
            </div>

            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Truck size={14} className="text-blue-600" />
                Courier Partner
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate" title={data.courierName || `Courier #${data.courierId}`}>
                {data.courierName || (data.courierId ? `Courier #${data.courierId}` : 'Assigned')}
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Mode:</span>
                <span className="font-bold uppercase text-slate-800 dark:text-slate-200">
                  {preferredShipmentMode || data.preferredShipmentMode || data.shipMode || 'SURFACE'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Partner:</span>
                <span className="font-bold truncate max-w-[110px]" title={data.courierName}>
                  {data.courierName || `#${data.courierId}`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReassignModalOpen(true)}
              className="w-full py-1.5 px-2 text-[11px] font-bold rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 flex items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <RefreshCw size={11} />
              <span>Re-assign Courier</span>
            </button>
          </div>

          {/* ======================================================== */}
          {/* STEP 3: AWB ASSIGNED */}
          {/* ======================================================== */}
          <div
            className={`p-4 rounded-2xl border space-y-3 relative transition-all ${
              isAwbAssigned
                ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80'
                : 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40 ring-2 ring-amber-500/20'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Step 3
              </span>
              {isAwbAssigned ? (
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                  <Check size={12} strokeWidth={3} />
                </span>
              ) : (
                <span className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px] font-black">
                  !
                </span>
              )}
            </div>

            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Barcode size={14} className="text-purple-600" />
                Carrier AWB
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isAwbAssigned ? 'Waybill Generated' : 'Requires Carrier API Assignment'}
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">AWB No:</span>
                {data.awbNumber ? (
                  <button
                    type="button"
                    onClick={() => handleCopy(data.awbNumber || '', 'awb', 'AWB')}
                    className="font-mono font-bold text-purple-600 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <span>{data.awbNumber}</span>
                    {copiedKey === 'awb' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                  </button>
                ) : (
                  <span className="font-bold text-amber-600">Pending</span>
                )}
              </div>
            </div>

            {!isAwbAssigned ? (
              <button
                type="button"
                onClick={handleAssignAwbApi}
                disabled={assigningAwb}
                className="w-full py-1.5 px-2 text-[11px] font-bold rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-95 text-white flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                {assigningAwb ? (
                  <>
                    <RefreshCw size={11} className="animate-spin" />
                    <span>Calling Carrier API...</span>
                  </>
                ) : (
                  <>
                    <Send size={11} />
                    <span>Assign AWB (Carrier API)</span>
                  </>
                )}
              </button>
            ) : (
              <div className="py-1 px-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl text-center">
                AWB Assigned
              </div>
            )}
          </div>

          {/* ======================================================== */}
          {/* STEP 4: INVOICE PRINTED */}
          {/* ======================================================== */}
          <div
            className={`p-4 rounded-2xl border space-y-3 relative transition-all ${
              isInvoicePrinted
                ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80'
                : isAwbAssigned
                ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40'
                : 'bg-slate-50/40 dark:bg-slate-800/30 border-slate-200/60 dark:border-slate-800/60 opacity-80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Step 4
              </span>
              {isInvoicePrinted ? (
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                  <Check size={12} strokeWidth={3} />
                </span>
              ) : (
                <span className="w-5 h-5 rounded-full bg-slate-300 dark:bg-slate-700 text-white flex items-center justify-center text-[10px] font-black">
                  4
                </span>
              )}
            </div>

            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Printer size={14} className="text-emerald-600" />
                Reship Print
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Challan PDF with &apos;R&apos; Watermark
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Print Status:</span>
                <span className={`font-bold ${isInvoicePrinted ? 'text-emerald-600' : 'text-slate-500'}`}>
                  {isInvoicePrinted ? 'Printed' : 'Ready to Print'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {RESHIP_PRINT_FORMATS.map(({ format, label }) => {
                const isPrintingThis = printingFormat === format;
                return (
                  <button
                    key={format}
                    type="button"
                    onClick={() => handlePrintChallan(format)}
                    disabled={Boolean(printingFormat) || !isAwbAssigned || !data.executionId}
                    className="py-1.5 px-2 text-[11px] font-bold rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 active:scale-95 text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
                    title={
                      !isAwbAssigned
                        ? 'Assign AWB in Step 3 before printing'
                        : `Print Reship Challan (${format}) for Execution #${data.executionId}`
                    }
                  >
                    {isPrintingThis ? (
                      <RefreshCw size={11} className="animate-spin" />
                    ) : (
                      <FileText size={11} />
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Carrier Error Alert Banner (e.g. Delhivery API Error) */}
        {awbError && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-amber-900 dark:text-amber-200 block font-bold">
                  Carrier AWB Assignment Failed:
                </strong>
                <p className="text-amber-800 dark:text-amber-300 mt-0.5">{awbError}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setReassignModalOpen(true)}
                className="px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 hover:bg-amber-100/60 text-amber-900 dark:text-amber-200 transition-colors cursor-pointer flex items-center gap-1"
              >
                <Truck size={12} />
                <span>Switch Courier Partner</span>
              </button>
              <button
                type="button"
                onClick={handleAssignAwbApi}
                disabled={assigningAwb}
                className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw size={12} className={assigningAwb ? 'animate-spin' : ''} />
                <span>Retry AWB</span>
              </button>
            </div>
          </div>
        )}

        {/* Completion Success Banner */}
        {isInvoicePrinted && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>
                <strong>Reshipment Process Complete!</strong> Challan PDF is generated for <span className="font-mono font-bold">{data.executionRefNo}</span>. Execution status is <strong>INVOICE_PRINTED (6)</strong> and ready for physical dispatch.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Re-assign Courier Modal */}
      {reassignModalOpen && (
        <ReassignCourierModal
          isOpen={reassignModalOpen}
          onClose={() => setReassignModalOpen(false)}
          executionId={data.executionId}
          currentCourierId={data.courierId}
          currentCourierName={data.courierName}
          pincode={data.pincode || ''}
          shipMode={data.shipMode || 'SURFACE'}
          preferredShipmentMode={preferredShipmentMode || data.preferredShipmentMode}
          productCode={productCode || data.productCode}
          clientId={clientId}
          productId={productId}
          onSuccess={(updated) => {
            onUpdateData((prev) => ({
              ...prev,
              courierId: updated.courierId,
              courierName: updated.courierName,
              courierServiceId: updated.courierServiceId,
              shipMode: updated.shipMode,
            }));
            setAwbError(null);
          }}
        />
      )}
    </>
  );
}
