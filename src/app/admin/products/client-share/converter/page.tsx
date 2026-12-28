'use client';
import React, { useState } from 'react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import { ArrowRightLeft, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import ClientShareMigrationModal from '../components/ClientShareMigrationModal';

export default function ClientShareConverterPage() {
  const [modalOpen, setModalOpen] = useState(true);

  return (
    <AdminLayout
      pageTitle="Client Product Share Migration Tool"
      pageSubtitle="Batch convert Old ERP product shares for all 50+ clients into the new 25-column upload format."
      pageIcon={<ArrowRightLeft className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
      screenFit={true}
    >
      <div className="flex-1 flex flex-col p-6 items-center justify-center">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 max-w-lg text-center shadow-lg space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto shadow-sm">
            <ArrowRightLeft size={32} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Old ERP Data Migration Tool</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Supports single and multi-client migration for all 50+ enterprise clients. Map Old ERP columns into the official 25-column Excel upload format.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              href="/admin/products/client-share"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              <ArrowLeft size={14} /> Back to Client Share
            </Link>
            <button
              onClick={() => setModalOpen(true)}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm"
            >
              Open Migration Converter
            </button>
          </div>
        </div>

        <ClientShareMigrationModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
        />
      </div>
    </AdminLayout>
  );
}
