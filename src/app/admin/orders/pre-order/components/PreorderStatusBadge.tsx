'use client';

import React from 'react';
import { Clock, AlertTriangle, FileText, CheckCircle2, XCircle } from 'lucide-react';
import { OrderExecutionItem, EXECUTION_STATUS_NAMES } from '@/types/preorder';

interface PreorderStatusBadgeProps {
  execution: OrderExecutionItem;
  showTypeChip?: boolean;
  showInvoiceBadge?: boolean;
}

export default function PreorderStatusBadge({
  execution,
  showTypeChip = true,
  showInvoiceBadge = true,
}: PreorderStatusBadgeProps) {
  const statusId = execution.executionStatus;
  const statusName =
    execution.executionStatusName || EXECUTION_STATUS_NAMES[statusId] || `STATUS_${statusId}`;
  const isType1 = execution.preorderType === 1;
  const isType2 = execution.preorderType === 2;
  const isShortageActive = statusId === 6 && execution.isPreorder;
  const isReadyForOutscan = isType2 && !execution.isPreorder && statusId === 6;

  // Base status styling map according to integration guide
  const getStatusStyle = () => {
    if (isShortageActive) {
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700/60';
    }

    switch (statusId) {
      case 2: // ACCEPTED
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800/60';
      case 3: // STOCK_ASSIGNED
        return 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800/60';
      case 4: // COURIER_ASSIGNED
        return 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800/60';
      case 5: // AWB_ASSIGNED
        return 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-200 dark:border-teal-800/60';
      case 6: // INVOICE_PRINTED
        return 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800/60';
      case 7: // OUTSCAN_DONE
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60';
      case 15: // CANCELLED
        return 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {/* Primary Execution Status Badge */}
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusStyle()}`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            statusId === 2
              ? 'bg-blue-500'
              : statusId === 3
                ? 'bg-orange-500'
                : statusId === 4
                  ? 'bg-cyan-500'
                  : statusId === 5
                    ? 'bg-teal-500'
                    : statusId === 6
                      ? isShortageActive
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-purple-500'
                      : statusId === 7
                        ? 'bg-emerald-500'
                        : statusId === 15
                          ? 'bg-rose-500'
                          : 'bg-slate-400'
          }`}
        />
        {isShortageActive ? 'SHORTAGE PREORDER (6)' : `${statusName} (${statusId})`}
      </span>

      {/* Pre-order Type Chip */}
      {showTypeChip && (
        <>
          {isType1 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border border-orange-300 dark:border-orange-800"
              title="Type 1: Advance Pre-Order (Backordered item)"
            >
              <Clock size={11} className="text-orange-600 dark:text-orange-400" />
              ADVANCE PRE-ORDER
            </span>
          )}

          {isType2 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
              title={
                execution.shortageReasonName
                  ? `Shortage Reason: ${execution.shortageReasonName}`
                  : 'Type 2: Warehouse Shortage Pre-Order'
              }
            >
              <AlertTriangle size={11} className="text-amber-600 dark:text-amber-400" />
              SHORTAGE PRE-ORDER
              {execution.shortageReasonName && (
                <span className="hidden sm:inline font-normal text-amber-700 dark:text-amber-300/80">
                  • {execution.shortageReasonName}
                </span>
              )}
            </span>
          )}
        </>
      )}

      {/* Ready for Outscan Flash Badge (Type 2 resolved by GRN) */}
      {isReadyForOutscan && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 animate-pulse">
          <CheckCircle2 size={11} className="text-emerald-600 dark:text-emerald-400" />
          READY FOR OUTSCAN
        </span>
      )}

      {/* Invoice Printed Chip */}
      {showInvoiceBadge && execution.invoiceTaken && (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
          title="Customer invoice printed"
        >
          <FileText size={10} className="text-slate-500" />
          Invoice Printed
        </span>
      )}

      {/* Operational Hold Badge */}
      {execution.isHold && (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300"
          title={execution.holdReason ? `Hold: ${execution.holdReason}` : 'On Operational Hold'}
        >
          <XCircle size={10} className="text-rose-600" />
          ON HOLD
        </span>
      )}
    </div>
  );
}
