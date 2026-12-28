export interface DeliveryItemPayload {
  identifier: string; // Execution Ref No (e.g. "ZK26644613-165214-P1")
  statusDate: string; // e.g. "2026-11-30T13:36:00"
  remarks: string;
  stockStatus: string; // e.g. "DELIVERED"
  evidenceFileUrl?: string;
}

export interface DeliveryStatusUpdateRequest {
  type: 'execution_ref_no' | 'AWB';
  statusId: 11; // 11 = DELIVERED
  items: DeliveryItemPayload[];
  typeAsString: 'execution_ref_no' | 'AWB';
}

export interface DeliveryStatusUpdateResponse {
  success: boolean;
  message: string;
  data?: any[];
  timestamp?: string;
}

export interface DeliveryRecord {
  id: string;
  executionRefNo?: string | null;
  awbNumber: string;
  orderRefNo?: string | null;
  clientOrderNo?: string | null;
  clientName?: string | null;
  productName?: string | null;
  quantity?: number | null;
  courierName?: string | null;
  deliveryDate: string;
  remarks: string;
  status: 'SUCCESS' | 'FAILED';
  message: string;
  updatedAt: string;
  timestamp: number;
}

export interface DeliveryUploadFailureItem {
  identifier: string;
  reason: string;
  row?: number | string;
  [key: string]: any;
}

export interface DeliveryUploadErrorItem {
  row?: number;
  identifier?: string;
  barcode?: string;
  error?: string;
  reason?: string;
  message?: string;
  [key: string]: any;
}

export interface DeliveryUploadData {
  totalCount: number;
  passCount: number;
  failCount: number;
  errors?: (string | DeliveryUploadErrorItem)[];
  failures?: DeliveryUploadFailureItem[];
}

export interface DeliveryUploadResponse {
  success: boolean;
  message: string;
  data: DeliveryUploadData;
  timestamp?: string;
}
