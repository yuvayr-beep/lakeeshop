export type OutscanBarcodeType = 'PACK_REF_NO' | 'AWB';

export interface OutscanItemPayload {
  identifier: string;
  statusDate: string; // e.g. "2026-10-31T18:05:00"
  remarks: string;
  stockStatus: string;
  evidenceFileUrl?: string;
}

export interface OutscanStatusUpdateRequest {
  type: OutscanBarcodeType;
  statusId: number; // default 7 (OUTSCAN_DONE)
  items: OutscanItemPayload[];
  typeAsString?: OutscanBarcodeType;
}

export interface OutscanStatusUpdateResponse {
  success: boolean;
  message: string;
  data?: any[];
  timestamp?: string;
}

export interface OutscanScanRecord {
  id: string;
  identifier: string;
  type: OutscanBarcodeType;
  statusId: number;
  stockStatus: string;
  remarks: string;
  status: 'SUCCESS' | 'FAILED';
  message: string;
  statusDate: string;
  scannedAt: string;
  timestamp: number;
}

export interface OutscanUploadErrorItem {
  row?: number;
  identifier?: string;
  barcode?: string;
  error?: string;
  reason?: string;
  message?: string;
  [key: string]: any;
}

export interface OutscanUploadData {
  totalCount: number;
  passCount: number;
  failCount: number;
  errors?: OutscanUploadErrorItem[];
}

export interface OutscanUploadResponse {
  success: boolean;
  message: string;
  data: OutscanUploadData;
  timestamp?: string;
}

