'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { RotateCcw, Layers, Search, CheckCircle2 } from 'lucide-react';

interface ExpectedReturnNavHeaderProps {
  title?: string;
  subtitle?: string;
}

export function ExpectedReturnNavHeader({
  title = 'Expected Return Management',
  subtitle = 'Search orders and transition executions to Expected Return status (Status #12)',
}: ExpectedReturnNavHeaderProps) {
  const pathname = usePathname();

  const isSingle = pathname === '/admin/orders/expected-return';
  const isBulk = pathname === '/admin/orders/expected-return/bulk';

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs mb-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Title and Icon */}
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-xs border border-amber-100 dark:border-amber-900/40">
            <RotateCcw size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                {title}
              </h1>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                Status #12
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl self-start sm:self-center">
          <Link
            href="/admin/orders/expected-return"
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              isSingle
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Search size={14} />
            <span>Expected Return (Single)</span>
          </Link>
          <Link
            href="/admin/orders/expected-return/bulk"
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              isBulk
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers size={14} />
            <span>Expected Return Bulk</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
