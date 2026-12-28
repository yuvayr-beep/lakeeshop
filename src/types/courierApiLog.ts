export type AssignmentMode =
  | 'CARRIER_API_BATCH'
  | 'CARRIER_API_SINGLE'
  | 'PRE_ALLOTTED_POOL'
  | 'EXCEL_UPLOAD'
  | 'MANUAL_OVERRIDE';

export type CourierApiStatus = 'SUCCESS' | 'FAILED' | 'PENDING' | 'PROCESSING';

export interface CourierApiLogItem {
  id: number;
  batchId?: number | null;
  executionId?: number | null;
  orderRefNo: string;
  assignmentMode: AssignmentMode | string;
  courierId?: number | null;
  courierName?: string | null;
  awbNumber?: string | null;
  apiUrl?: string | null;
  apiStatus: CourierApiStatus | string;
  errorMessage?: string | null;
  createdAt: string;
  requestPayload?: any;
  responsePayload?: any;
  attributes?: Record<string, any>;
}

export interface CourierApiLogFilterParams {
  assignmentMode?: string;
  courierId?: number | string;
  apiStatus?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CourierApiLogResponse {
  totalRecords: number;
  page: number;
  limit: number;
  items: CourierApiLogItem[];
}
