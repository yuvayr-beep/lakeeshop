'use client';

import React from 'react';
import { X, Check, Package, Calendar, Phone, Truck, FileText } from 'lucide-react';
import { ReshipSearchMatchItem } from '@/services/orderExceptions.service';

interface OrderSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: ReshipSearchMatchItem[];
  selectedMatch: ReshipSearchMatchItem | null;
  onSelect: (item: ReshipSearchMatchItem) => void;
  onConfirm: () => void;
}

export function OrderSelectionModal({
  isOpen,
  onClose,
  matches,
  selectedMatch,
  onSelect,
  onConfirm,
}: OrderSelectionModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600">
              <Package size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-white">
                Multiple Orders Matched ({matches.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Multiple orders were found for this customer. Please select the specific order you wish to reship.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Orders Table */}
        <div className="p-6 overflow-y-auto flex-1 scrollbar-thin">
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-3 py-2.5 text-center w-12">Select</th>
                  <th className="px-3 py-2.5">Order Ref No</th>
                  <th className="px-3 py-2.5">Channel / Source ID</th>
                  <th className="px-3 py-2.5">Order Date</th>
                  <th className="px-3 py-2.5">Product Name</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Courier & AWB</th>
                  <th className="px-3 py-2.5 text-center">Reship Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {matches.map((item) => {
                  const isSelected = selectedMatch?.childOrderId === item.childOrderId;
                  return (
                    <tr
                      key={item.childOrderId || item.executionId}
                      onClick={() => onSelect(item)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Radio Selection */}
                      <td className="px-3 py-2.5 text-center">
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center mx-auto transition-all ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </td>

                      {/* Order Ref */}
                      <td className="px-3 py-2.5 font-mono font-bold text-blue-600 dark:text-blue-400">
                        {item.orderRefNo}
                      </td>

                      {/* Channel Order No */}
                      <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                        {item.sourceOrderId || '-'}
                      </td>

                      {/* Order Date */}
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">
                        {item.orderDate || '-'}
                      </td>

                      {/* Product Name */}
                      <td className="px-3 py-2.5 max-w-xs truncate" title={item.productName}>
                        <div className="truncate font-semibold">{item.productName || '-'}</div>
                        {item.productCode && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            {item.productCode}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.executionStatusName === 'DELIVERED'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : item.executionStatusName === 'RETURNED'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : item.executionStatusName === 'LOST'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {item.executionStatusName || item.executionStatus || 'UNKNOWN'}
                        </span>
                      </td>

                      {/* Courier & AWB */}
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">
                        <div>{item.courierName || '-'}</div>
                        {item.awbNumber && (
                          <div className="text-[10px] font-mono text-slate-500">{item.awbNumber}</div>
                        )}
                      </td>

                      {/* Reship Count */}
                      <td className="px-3 py-2.5 text-center font-bold">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            (item.reshipCount || 0) > 0
                              ? 'bg-rose-100 text-rose-700 font-bold'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.reshipCount || 0}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/40">
          <div className="text-xs text-slate-500">
            {selectedMatch ? (
              <span>
                Selected: <strong className="text-slate-800 dark:text-white font-mono">{selectedMatch.orderRefNo}</strong>
              </span>
            ) : (
              <span>Please click on an order to select it.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={!selectedMatch}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs disabled:opacity-40"
            >
              <Check size={14} />
              <span>Load Selected Order</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
