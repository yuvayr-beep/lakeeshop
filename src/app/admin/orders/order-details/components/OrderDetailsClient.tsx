'use client';

import React, { useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  UploadCloud,
  FileCheck2,
  SlidersHorizontal,
  Tag,
} from 'lucide-react';
import { SingleOrderEditTab } from './SingleOrderEditTab';
import { ProductNameBatchUpdateTab } from './ProductNameBatchUpdateTab';
import { DynamicBulkEditTab } from './DynamicBulkEditTab';
import { BulkPoUploadTab } from './BulkPoUploadTab';

export type OrderEditTab = 'single' | 'product-name-batch' | 'bulk' | 'po';

export const OrderDetailsClient: React.FC = () => {
  const [activeTab, setActiveTab] = useState<OrderEditTab>('single');

  return (
    <div className="space-y-6 w-full pb-16">
      
      {/* 4 Top Operational Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-2 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          
          {/* Tab 1: Single Order Edit (Legacy OrderDetails.php) */}
          <button
            type="button"
            onClick={() => setActiveTab('single')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'single'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                  activeTab === 'single'
                    ? 'bg-white/20 text-white'
                    : 'bg-blue-50 dark:bg-blue-950 text-blue-600'
                }`}
              >
                <FileCheck2 size={18} />
              </div>
              <div>
                <span className="font-extrabold text-xs block">Order Details (Manual Edit)</span>
                <span
                  className={`text-[10px] font-medium block ${
                    activeTab === 'single' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Search & edit individual order information
                </span>
              </div>
            </div>
          </button>

          {/* Tab 2: Order Details Product Name Batch Update */}
          <button
            type="button"
            onClick={() => setActiveTab('product-name-batch')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'product-name-batch'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                  activeTab === 'product-name-batch'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-50 dark:bg-amber-950 text-amber-600'
                }`}
              >
                <Tag size={18} />
              </div>
              <div>
                <span className="font-extrabold text-xs block">Order Details Product Name Batch Update</span>
                <span
                  className={`text-[10px] font-medium block ${
                    activeTab === 'product-name-batch' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Validate orders & batch rename product name
                </span>
              </div>
            </div>
          </button>

          {/* Tab 3: Dynamic Bulk Edit (Module 1) */}
          <button
            type="button"
            onClick={() => setActiveTab('bulk')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'bulk'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                  activeTab === 'bulk'
                    ? 'bg-white/20 text-white'
                    : 'bg-purple-50 dark:bg-purple-950 text-purple-600'
                }`}
              >
                <SlidersHorizontal size={18} />
              </div>
              <div>
                <span className="font-extrabold text-xs block">Dynamic Bulk Edit (Excel)</span>
                <span
                  className={`text-[10px] font-medium block ${
                    activeTab === 'bulk' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Choose 37 fields & stream NDJSON updates
                </span>
              </div>
            </div>
          </button>

          {/* Tab 3: Bulk PO Number Upload (Module 5) */}
          <button
            type="button"
            onClick={() => setActiveTab('po')}
            className={`p-3.5 rounded-2xl transition-all text-left flex items-center justify-between cursor-pointer ${
              activeTab === 'po'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                  activeTab === 'po'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600'
                }`}
              >
                <FileSpreadsheet size={18} />
              </div>
              <div>
                <span className="font-extrabold text-xs block">Bulk PO Number Upload</span>
                <span
                  className={`text-[10px] font-medium block ${
                    activeTab === 'po' ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  Excel ingestion, preview & confirmation
                </span>
              </div>
            </div>
          </button>

        </div>
      </div>

      {/* Tab Panels */}
      {activeTab === 'single' && <SingleOrderEditTab />}
      {activeTab === 'product-name-batch' && <ProductNameBatchUpdateTab />}
      {activeTab === 'bulk' && <DynamicBulkEditTab />}
      {activeTab === 'po' && <BulkPoUploadTab />}

    </div>
  );
};
