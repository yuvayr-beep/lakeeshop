'use client';

import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import { dysonClaimService, extractDysonErrorMessage } from '@/services/dysonClaim.service';
import type { DysonClaimRecord, DysonClaimMapPayload } from '@/types/dysonClaim';
import { toast } from 'sonner';
import { Link2, Loader2, Hash, Package, Barcode, FileText, Info } from 'lucide-react';

type IdentifierType = 'orderRefNo' | 'awbNumber' | 'packRefNo' | 'executionId';

interface MapDysonOrderModalProps {
  open: boolean;
  record: DysonClaimRecord | null;
  onClose: () => void;
  onMapped: (updated: DysonClaimRecord) => void;
}

const IDENTIFIER_OPTIONS: Array<{
  key: IdentifierType;
  label: string;
  placeholder: string;
  helper: string;
  icon: React.ElementType;
}> = [
  {
    key: 'orderRefNo',
    label: 'Order Ref No',
    placeholder: 'e.g. ORD-2026-1001 or ZK26645275',
    helper: 'Child/Parent Order Reference Number',
    icon: FileText,
  },
  {
    key: 'awbNumber',
    label: 'AWB Number',
    placeholder: 'e.g. BD123456789',
    helper: 'Courier Air Waybill Tracking Number',
    icon: Barcode,
  },
  {
    key: 'packRefNo',
    label: 'Pack Ref No',
    placeholder: 'e.g. PCK-2026-1001',
    helper: 'Warehouse Packing Reference Number',
    icon: Package,
  },
  {
    key: 'executionId',
    label: 'Execution ID',
    placeholder: 'e.g. 164877976',
    helper: 'Numeric ERP Order Execution ID',
    icon: Hash,
  },
];

function formatCurrency(val?: number | null): string {
  if (val === undefined || val === null || Number.isNaN(Number(val))) return '₹0.00';
  return `₹${Number(val).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function MapDysonOrderModal({
  open,
  record,
  onClose,
  onMapped,
}: MapDysonOrderModalProps) {
  const [identifierType, setIdentifierType] = useState<IdentifierType>('orderRefNo');
  const [identifierValue, setIdentifierValue] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!open || !record) return;
    if (record.orderRefNo) {
      setIdentifierType('orderRefNo');
      setIdentifierValue(record.orderRefNo);
    } else if (record.awbNumber) {
      setIdentifierType('awbNumber');
      setIdentifierValue(record.awbNumber);
    } else if (record.packRefNo) {
      setIdentifierType('packRefNo');
      setIdentifierValue(record.packRefNo);
    } else if (record.executionId) {
      setIdentifierType('executionId');
      setIdentifierValue(String(record.executionId));
    } else {
      setIdentifierType('orderRefNo');
      setIdentifierValue('');
    }
  }, [open, record]);

  const activeOption =
    IDENTIFIER_OPTIONS.find((opt) => opt.key === identifierType) || IDENTIFIER_OPTIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;

    const trimmed = identifierValue.trim();
    if (!trimmed) {
      toast.error(`Please enter a ${activeOption.label}.`);
      return;
    }

    const payload: DysonClaimMapPayload = {};
    if (identifierType === 'executionId') {
      const parsedId = Number(trimmed);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        toast.error('Execution ID must be a valid positive number.');
        return;
      }
      payload.executionId = parsedId;
    } else {
      payload[identifierType] = trimmed;
    }

    setSubmitting(true);
    const toastId = toast.loading(`Mapping Dyson Claim #${record.id}...`);
    try {
      const res = await dysonClaimService.mapClaimToOrder(record.id, payload);
      const data = res?.data;

      if (res?.success === false) {
        throw new Error(res.message || 'Mapping failed');
      }

      const updatedRecord: DysonClaimRecord = {
        ...record,
        executionId: data?.executionId ?? record.executionId,
        orderRefNo: data?.orderRefNo ?? record.orderRefNo,
        packRefNo: data?.packRefNo ?? record.packRefNo,
        awbNumber: data?.awbNumber ?? record.awbNumber,
      };

      toast.success(res?.message || 'Dyson claim mapped to order successfully', { id: toastId });
      onMapped(updatedRecord);
      onClose();
    } catch (err: unknown) {
      toast.error(extractDysonErrorMessage(err, 'Failed to map Dyson claim row to order'), {
        id: toastId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!record) return null;

  const totalAmount = Number(record.taxable || 0) + Number(record.taxAmount || 0);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={`Map Dyson Claim #${record.id} to Order`}
      subtitle={`Dyson Invoice: ${record.invNo} | Serial No: ${record.serialNo}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Claim Row Summary */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-800/60 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {record.prodName}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
              {record.prodCode}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Invoice Date</div>
              <div className="font-medium text-slate-800 dark:text-slate-200">
                {record.invDt || '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Quantity</div>
              <div className="font-medium text-slate-800 dark:text-slate-200">{record.qty}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Taxable + Tax</div>
              <div className="font-medium text-slate-800 dark:text-slate-200">
                {formatCurrency(record.taxable)} + {formatCurrency(record.taxAmount)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Claim</div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(totalAmount)}
              </div>
            </div>
          </div>
        </div>

        {/* Identifier Type Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
            Select Lookup Identifier
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {IDENTIFIER_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = identifierType === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setIdentifierType(opt.key)}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Input Field */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
            {activeOption.label} <span className="text-rose-500">*</span>
          </label>
          <input
            type={identifierType === 'executionId' ? 'number' : 'text'}
            value={identifierValue}
            onChange={(e) => setIdentifierValue(e.target.value)}
            placeholder={activeOption.placeholder}
            autoFocus
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
          />
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Info className="h-3.5 w-3.5 text-blue-500 flex-shrink-0" />
            <span>
              {activeOption.helper}. Backend lookup priority: executionId → awbNumber → orderRefNo →
              packRefNo.
            </span>
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/60">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !identifierValue.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Mapping...
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                {record.executionId ? 'Update Mapping' : 'Map to Order'}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
