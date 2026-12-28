'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Truck, Store, FileCheck2, UploadCloud } from 'lucide-react';

interface ExternalNavHeaderProps {
  title?: string;
  subtitle?: string;
  mode?: 'supplier' | 'marketplace';
  activeMainTab?: string;
}

export const ExternalNavHeader: React.FC<ExternalNavHeaderProps> = ({ mode, activeMainTab }) => {
  const pathname = usePathname();

  const isMarketplace = mode === 'marketplace' || pathname?.includes('/marketplace');

  // Supplier-only navigation tabs (Zero Marketplace Direct)
  const supplierTabs = [
    {
      id: 'supplier',
      name: 'External Supplier Desk',
      description: 'Vendor Drop-Ship POs (Type 1)',
      href: '/admin/orders/external-management/supplier/pending',
      icon: Truck,
      color: 'blue',
      matches: [
        '/supplier/pending',
        '/supplier/batches',
        '/supplier/awaiting-awb',
        '/supplier/in-transit',
        '/supplier/delivered',
      ],
    },
    {
      id: 'mark',
      name: 'Mark External Supply',
      description: 'Intake Single / Bulk Orders',
      href: '/admin/orders/external-management/supplier/mark',
      icon: FileCheck2,
      color: 'purple',
      matches: ['/supplier/mark', '/orders/external-management/mark'],
    },
    {
      id: 'upload-shipping',
      name: 'Upload Shipping & AWB',
      description: 'Bulk Tracking Assignment',
      href: '/admin/orders/external-management/upload-shipping',
      icon: UploadCloud,
      color: 'emerald',
      matches: ['/upload-shipping'],
    },
  ];

  // Marketplace-only navigation tabs (Zero External Supplier)
  const marketplaceTabs = [
    {
      id: 'marketplace',
      name: 'Marketplace Direct Desk',
      description: 'Amazon MCF & Flipkart (Type 2)',
      href: '/admin/orders/external-management/marketplace/active',
      icon: Store,
      color: 'amber',
      matches: ['/marketplace/active', '/marketplace/delivered'],
    },
    {
      id: 'mark-marketplace',
      name: 'Mark Marketplace Direct',
      description: 'Intake Single / Direct Manifest',
      href: '/admin/orders/external-management/marketplace/mark',
      icon: FileCheck2,
      color: 'purple',
      matches: ['/marketplace/mark'],
    },
    {
      id: 'upload-manifest',
      name: 'Bulk Upload Manifests',
      description: 'Amazon & Flipkart Carrier AWBs',
      href: '/admin/orders/external-management/marketplace/upload-manifest',
      icon: UploadCloud,
      color: 'emerald',
      matches: ['/marketplace/upload-manifest'],
    },
  ];

  const activeTabs = isMarketplace ? marketplaceTabs : supplierTabs;

  return (
    <div className="mb-6">
      {/* Flow Navigation Tabs */}
      <div className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5`}>
        {activeTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            activeMainTab === tab.id || tab.matches.some((m) => pathname?.includes(m));

          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={`p-3.5 rounded-2xl border transition-all text-left group flex items-start gap-3 cursor-pointer ${
                isActive
                  ? isMarketplace
                    ? 'bg-white dark:bg-slate-900 border-amber-600 dark:border-amber-500 shadow-md ring-1 ring-amber-500/20'
                    : 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-500 shadow-md ring-1 ring-blue-500/20'
                  : 'bg-slate-50/70 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-800 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div
                className={`p-2 rounded-xl transition-colors shrink-0 ${
                  isActive
                    ? isMarketplace
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 group-hover:text-blue-600'
                }`}
              >
                <Icon size={18} />
              </div>
              <div className="min-w-0">
                <div
                  className={`text-xs font-black truncate ${
                    isActive
                      ? isMarketplace
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-800 dark:text-slate-200 group-hover:text-blue-600'
                  }`}
                >
                  {tab.name}
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5 font-medium">
                  {tab.description}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
