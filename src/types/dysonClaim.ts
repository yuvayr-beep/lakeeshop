export interface DysonClaimRecord {
  id: number;
  executionId: number | null;
  orderRefNo: string | null;
  packRefNo: string | null;
  awbNumber: string | null;
  prodCode: string;
  prodName: string;
  qty: number;
  invNo: string;
  invDt: string;
  eachPrice: number;
  taxRate: number;
  eachPriceInclTax: number;
  taxable: number;
  taxAmount: number;
  serialNo: string;
  uploadId: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface DysonClaimUploadResponseData {
  uploadId: number;
  uploadedCount: number;
  records: DysonClaimRecord[];
}

export interface DysonClaimUploadResponse {
  success: boolean;
  message: string;
  data: DysonClaimUploadResponseData;
  timestamp?: string;
}

export interface DysonClaimListParams {
  invNo?: string;
  serialNo?: string;
  prodCode?: string;
  mapped?: boolean;
  page?: number;
  size?: number;
}

export interface DysonClaimMapPayload {
  executionId?: number;
  awbNumber?: string;
  orderRefNo?: string;
  packRefNo?: string;
}

export interface DysonClaimMapResponseData {
  id: number;
  executionId: number;
  orderRefNo: string | null;
  packRefNo: string | null;
  awbNumber: string | null;
  invNo: string;
  serialNo: string;
}

export interface DysonClaimMapResponse {
  success: boolean;
  message: string;
  data: DysonClaimMapResponseData;
  timestamp?: string;
}

export interface DysonClaimPrintResult {
  blobUrl: string;
  fileName: string;
  sizeBytes: number;
}
