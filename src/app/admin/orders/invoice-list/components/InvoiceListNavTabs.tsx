'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileSpreadsheet, History, Download, Layers } from 'lucide-react';

interface InvoiceListNavTabsProps {
  pendingCount?: number;
  batchCount?: number;
}

export const InvoiceListNavTabs: React.FC<InvoiceListNavTabsProps> = ({
  pendingCount,
  batchCount,
}) => {
  const pathname = usePathname();

  const isDownloadList =
    pathname === '/admin/orders/invoice-list/download-list' ||
    pathname === '/admin/orders/invoice-list';
  const isListReport = pathname === '/admin/orders/invoice-list/list-report';

  return (
    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 mb-6 pb-2">
      <div className="flex items-center gap-2">
        <Link
          href="/admin/orders/invoice-list/download-list"
          className={`group flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
            isDownloadList
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <FileSpreadsheet className={`h-4 w-4 ${isDownloadList ? 'text-white' : 'text-slate-500'}`} />
          <span>Download List</span>
          {typeof pendingCount === 'number' && (
            <span
              className={`ml-1 px-2 py-0.5 text-xs rounded-full font-bold ${
                isDownloadList
                  ? 'bg-blue-500/40 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {pendingCount}
            </span>
          )}
        </Link>

        <Link
          href="/admin/orders/invoice-list/list-report"
          className={`group flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
            isListReport
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <History className={`h-4 w-4 ${isListReport ? 'text-white' : 'text-slate-500'}`} />
          <span>List Report</span>
          {typeof batchCount === 'number' && (
            <span
              className={`ml-1 px-2 py-0.5 text-xs rounded-full font-bold ${
                isListReport
                  ? 'bg-blue-500/40 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {batchCount}
            </span>
          )}
        </Link>
      </div>

      <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
        <span>Warehouse Picking Workflow Step 4</span>
      </div>
    </div>
  );
};
