export interface StocktakingEvent {
  id: number;
  eventName: string;
  eventType: number;
  startDate?: string;
  endDate?: string | null;
  status: number;
  createdBy?: number;
  approvedBy?: number | null;
  remarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StocktakingSession {
  id: number;
  eventId: number;
  sessionDate?: string;
  status: number;
  countedBy?: number;
  approvedBy?: number | null;
  remarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StocktakingDetail {
  id: number;
  sessionId: number;
  locationId?: number;
  locationCode?: string;
  productId?: number;
  sku?: string;
  productName?: string;
  inventoryUnitId?: number | null;
  barcode?: string | null;
  systemQty: number;
  physicalQty: number;
  variance: number;
  remarks?: string;
  status: number; // 1: ACTIVE, 0: VOID, 2: CORRECTED
  createdAt?: string;
  updatedAt?: string;
  createdBy?: number;
  updatedBy?: number;
}

export interface StocktakingDetailRequestDto {
  locationCode: string;
  sku: string;
  barcode?: string | null;
  physicalQty: number;
  remarks?: string;
}

export interface StocktakingDetailRowResult {
  rowNumber: number;
  sku: string;
  productName?: string;
  locationCode: string;
  barcode?: string;
  systemQty: number;
  physicalQty: number;
  variance: number;
  status: 'PASS' | 'FAIL';
  reason: string;
}

export interface StocktakingDetailUploadResult {
  sessionId: number;
  totalRows: number;
  passRows: number;
  failRows: number;
  rowResults: StocktakingDetailRowResult[];
}

export const EVENT_TYPES: Record<number, { label: string; desc: string; badge: string }> = {
  1: { label: 'Yearly', desc: 'Annual statutory 100% warehouse audit', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800' },
  2: { label: 'Quarterly', desc: 'Quarterly high-value & fast-moving cycle count', badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800' },
  3: { label: 'Monthly', desc: 'Monthly targeted aisle/category cycle count', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
  4: { label: 'Ad-hoc', desc: 'Discrepancy / mismatch resolution audit', badge: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
  5: { label: 'Spot-check', desc: 'Rapid spot check & found stock verification', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' },
};

export const EVENT_STATUSES: Record<number, { label: string; variant: 'muted' | 'info' | 'warning' | 'success' | 'danger'; badge: string }> = {
  0: { label: 'Draft', variant: 'muted', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700' },
  1: { label: 'In-Progress', variant: 'info', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300 dark:border-blue-800' },
  2: { label: 'Completed', variant: 'warning', badge: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800' },
  3: { label: 'Approved', variant: 'success', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800' },
  4: { label: 'Cancelled', variant: 'danger', badge: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800' },
};

export const SESSION_STATUSES: Record<number, { label: string; badge: string; editable: boolean }> = {
  1: { label: 'Draft (Counting)', badge: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-800', editable: true },
  2: { label: 'Submitted (Frozen)', badge: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800', editable: false },
  3: { label: 'Approved', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800', editable: false },
  4: { label: 'Cancelled', badge: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800', editable: false },
};

export const DETAIL_STATUSES: Record<number, { label: string; badge: string }> = {
  1: { label: 'Active', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200' },
  0: { label: 'Void', badge: 'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400 border-slate-300' },
  2: { label: 'Corrected', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200' },
};
