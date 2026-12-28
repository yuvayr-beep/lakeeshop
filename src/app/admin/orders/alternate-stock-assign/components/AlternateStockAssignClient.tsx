'use client';

import React, { useState } from 'react';
import { Boxes, FileSpreadsheet, Shuffle } from 'lucide-react';
import BatchAssignmentTab from './BatchAssignmentTab';
import AlternateHistoryTab from './AlternateHistoryTab';

type TabType = 'batch-assign' | 'history';

export default function AlternateStockAssignClient() {
  const [activeTab, setActiveTab] = useState<TabType>('batch-assign');

  return (
    <div className="space-y-6 pb-20">
      {/* TABS NAVIGATION */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl px-3 pt-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('batch-assign')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              activeTab === 'batch-assign'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
            }`}
          >
            <Shuffle size={14} />
            <span>Assign Alternate Stock (Batch)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
            }`}
          >
            <FileSpreadsheet size={14} />
            <span>Alternate History & Reports</span>
          </button>
        </div>
      </div>

      {/* ACTIVE TAB CONTENT */}
      {activeTab === 'batch-assign' ? <BatchAssignmentTab /> : <AlternateHistoryTab />}
    </div>
  );
}
