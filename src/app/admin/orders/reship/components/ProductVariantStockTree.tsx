'use client';

import React from 'react';
import { Layers, Boxes, CheckCircle2, AlertTriangle } from 'lucide-react';

interface VariantItem {
  productId: number;
  productCode: string;
  productName: string;
  productType: string;
  availableStock: number;
}

interface ProductVariantStockTreeProps {
  variants?: VariantItem[];
  totalFamilyStock?: number;
  currentProductCode?: string;
}

export function ProductVariantStockTree({
  variants = [],
  totalFamilyStock = 0,
  currentProductCode,
}: ProductVariantStockTreeProps) {
  if (!variants || variants.length === 0) {
    return (
      <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 text-center text-xs text-slate-400">
        No variant hierarchy available for this product.
      </div>
    );
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3">
      {/* Header with Total Family Stock */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="flex items-center gap-2">
          <Layers size={16} className="text-blue-600" />
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
            Product Variant Hierarchy & Live Stock Availability
          </h4>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Total Family Pool Stock:
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono ${
              totalFamilyStock > 0
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
            }`}
          >
            {totalFamilyStock} units
          </span>
        </div>
      </div>

      {/* Variants Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[10px]">
            <tr>
              <th className="px-3 py-2 text-center w-10">#</th>
              <th className="px-3 py-2">Product Code</th>
              <th className="px-3 py-2">Product Name</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2 text-right">Available Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
            {variants.map((v, idx) => {
              const isCurrent = currentProductCode && v.productCode === currentProductCode;
              return (
                <tr
                  key={v.productId || idx}
                  className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                    isCurrent ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                  }`}
                >
                  <td className="px-3 py-2 text-center text-slate-400 font-mono text-[11px]">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2 font-mono font-semibold">
                    <div className="flex items-center gap-1.5">
                      <span>{v.productCode}</span>
                      {isCurrent && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-blue-100 text-blue-700 font-bold uppercase">
                          Target
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 max-w-sm truncate" title={v.productName}>
                    {v.productName}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        v.productType?.toLowerCase() === 'parent'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {v.productType || 'Variant'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold">
                    <span
                      className={
                        v.availableStock > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500'
                      }
                    >
                      {v.availableStock} units
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
