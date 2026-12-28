export type ReturnBarcodeType = 'AWB' | 'COURIER_AWB' | 'PACK_REF_NO' | 'EXECUTION_REF_NO' | 'EXECUTION_ID';

export type ReturnCategory = 'RTO' | 'REVERSE_PICKUP';

export type ReturnStockCondition = 'AVAILABLE' | 'DAMAGED' | 'DEFECTIVE';

export interface ReturnParcelLookupDetails {
  identifier?: string;
  orderRefNo?: string | null;
  clientName?: string | null;
  clientOrderNo?: string | null;
  courierName?: string | null;
  shipMode?: string | null;
  awbNumber?: string | null;
  packRefNo?: string | null;
  customerName?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  outscanDate?: string | null;
  sku?: string | null;
  productName?: string | null;
  quantity?: number | null;
  flowType?: 'FORWARD (RTO)' | 'REVERSE_PICKUP' | string;
  currentStatus?: string | null;
  executionId?: number | null;
  [key: string]: any;
}

export interface ReturnInwardItem {
  identifier: string;
  statusDate: string; // ISO string e.g. "2026-11-02T16:00:00"
  stockStatus: ReturnStockCondition;
  remarks?: string;
  evidenceFileUrl?: string;
}

export interface ReturnInwardRequest {
  type: string; // "AWB", "PACK_REF_NO", etc.
  statusId: number; // 13 = RETURNED (RTO), 20 = REVERSE_PICKUP_RECEIVED
  items: ReturnInwardItem[];
  typeAsString?: string;
}

export interface ReturnSessionRecord {
  id: string;
  time: string; // HH:mm:ss
  identifier: string;
  productName: string;
  sku?: string;
  orderRefNo?: string;
  clientName?: string;
  statusId: number; // 13 or 20
  returnCategory: ReturnCategory;
  stockStatus: ReturnStockCondition;
  remarks?: string;
  evidenceFileUrl?: string;
  resultStatus: 'SUCCESS' | 'FAILED';
  responseMessage: string;
  timestamp: number;
}

export interface ReturnBulkFailureItem {
  identifier: string;
  reason: string;
  [key: string]: any;
}

export interface ReturnBulkUploadResponseData {
  totalCount: number;
  passCount: number;
  failCount: number;
  quarantinedCount?: number;
  failures?: ReturnBulkFailureItem[];
  errors?: Array<
    | string
    | {
        row?: number;
        identifier?: string;
        error?: string;
        reason?: string;
        message?: string;
        [key: string]: any;
      }
  >;
}

export interface ReturnBulkUploadResponse {
  success: boolean;
  message: string;
  data: ReturnBulkUploadResponseData;
  timestamp?: string;
}

export interface DamagedRecordItem {
  id: number | string;
  damagedCode?: string; // e.g. "#DMG-4012"
  productId?: number;
  productName: string;
  sku?: string;
  brand?: string;
  source: 'COURIER_RETURN' | 'REVERSE_PICKUP' | string;
  awbNumber?: string;
  packRefNo?: string;
  orderRefNo?: string;
  clientName?: string;
  courierName?: string;
  quantity?: number;
  createdAt: string; // Inward date
  daysInQuarantine?: number;
  remarks?: string;
  evidenceFileUrls?: string[];
  status: 'DAMAGED' | 'DEFECTIVE' | 'QUARANTINED' | string;
  resolutionStatus?: string;
  operatorName?: string;
  [key: string]: any;
}

export interface DamagedAuditLogItem {
  id: number | string;
  damagedId?: number | string;
  event: string;
  actionBy?: string | number;
  actionByName?: string;
  timestamp: string;
  notes?: string;
  evidenceUrl?: string;
}

export interface DamagedRecordsFilter {
  source?: 'ALL' | 'COURIER_RETURN' | 'REVERSE_PICKUP' | string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  productId?: number;
  page?: number;
  limit?: number;
}
