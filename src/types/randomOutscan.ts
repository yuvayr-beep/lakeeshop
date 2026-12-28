export interface RandomOutscanItem {
  id: number;
  packRefNo: string;
  executionId?: number | null;
  childOrderId?: number | null;
  parentOrderId?: number | null;
  courierId?: number | null;
  courierServiceId?: number | null;
  courierName?: string | null;
  shipMode?: string | null;
  awbNumber?: string | null;
  productId?: number | null;
  productCode?: string | null;
  productName?: string | null;
  quantity?: number | null;
  clientId?: number | null;
  clientName?: string | null;
  executionStatus?: number | null;
  executionStatusName?: string | null;
  scanStatus?: string | null;
  remarks?: string | null;
  scannedBy?: number | null;
  scannedByName?: string | null;
  scannedAt?: string | null;
}

export interface RandomOutscanScanResponse {
  success: boolean;
  message?: string;
  data?: RandomOutscanItem | null;
  timestamp?: string;
}

export interface RandomOutscanReportParams {
  fromDate?: string;
  toDate?: string;
  courierId?: number;
  courierServiceId?: number;
  shipMode?: string;
  scanStatus?: string;
  packRefNo?: string;
}
