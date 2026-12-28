import axiosInstance from '@/lib/axios';

export interface EligibleBusinessUnitItem {
  businessUnitId: number;
  clientName: string;
  businessUnitName: string;
  orderBatchNumber: string;
  orderDate?: string | null;
  date?: string | null;
  batchDate?: string | null;
  createdAt?: string | null;
  totalOrdersInBatch: number;
  eligibleForStockAssignmentCount: number;
  totalProductCount?: number;
  eligibleForStockAssignmentProductCount?: number;
}

export interface StockAssignmentQueryParams {
  clientIds?: string | number | (string | number)[];
  fromDate?: string;
  toDate?: string;
  clientId?: number | string;
  businessUnitId?: number | string;
}

export interface FailedStockAssignItem {
  executionId: number;
  status: string;
  errorReason: string;
  updatedAt?: string;
}

export interface StockAssignBatchDetailData {
  stockAssignBatchNo: string;
  id?: string;
  startTime?: string;
  endTime?: string | null;
  totalEligible?: number;
  pendingCount?: number;
  processingCount?: number;
  successCount?: number;
  failureCount?: number;
  status: string; // e.g. "RUNNING" | "COMPLETED" | "FAILED"
  failedItems?: FailedStockAssignItem[];
}

export interface StockAssignBatchResponse {
  success: boolean;
  message: string;
  data: StockAssignBatchDetailData;
  timestamp?: string;
}

export interface SingleStockAssignResult {
  executionId: number;
  executionRefNo?: string | null;
  packRefNo?: string | null;
  executionStatus?: number;
  isExternalFulfillment?: boolean;
  success?: boolean;
  message?: string;
  remarks?: string | null;
  assignedCostPrice?: number | null;
}

export interface SingleStockAssignResponse {
  success: boolean;
  message: string;
  data?: SingleStockAssignResult;
  timestamp?: string;
}

// Helper: Parse line-delimited NDJSON or standard JSON array safely
const parseNdjson = (raw: any): EligibleBusinessUnitItem[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.result)) return raw.result;
    return [raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const records: EligibleBusinessUnitItem[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) {
            records.push(...parsed.data);
          } else if (Array.isArray(parsed)) {
            records.push(...parsed);
          } else {
            records.push(parsed);
          }
        }
      } catch (e) {
        // Skip malformed line
      }
    }
    return records;
  }
  return [];
};

export const stockAssignmentService = {
  // 1. Fetch Eligible Business Units for Stock Assignment (supports clientIds multiselect & default all)
  getEligibleBusinessUnits: async (
    params?: StockAssignmentQueryParams
  ): Promise<EligibleBusinessUnitItem[]> => {
    const queryParams: Record<string, any> = {};

    if (params?.clientIds !== undefined && params?.clientIds !== null) {
      let cIds = '';
      if (Array.isArray(params.clientIds)) {
        cIds = params.clientIds.filter(Boolean).join(',');
      } else {
        cIds = String(params.clientIds);
      }
      if (cIds && cIds !== 'ALL') {
        queryParams.clientIds = cIds;
      }
    } else if (params?.clientId && String(params.clientId) !== 'ALL') {
      queryParams.clientIds = String(params.clientId);
    }

    if (params?.businessUnitId && String(params.businessUnitId) !== 'ALL') {
      queryParams.businessUnitId = params.businessUnitId;
    }

    // Logging cURL command
    const qs = Object.entries(queryParams)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v)).replace(/%2C/g, ',')}`)
      .join('&');
    const endpointUrl = `/order/stock-assignment/eligible-business-units${qs ? `?${qs}` : ''}`;

    console.log('====================================');
    console.log(`[API REQUEST] GET ${endpointUrl}`);
    console.log('cURL command:');
    console.log(
      `curl -X 'GET' \\\n  'https://v2.lakeetech.com${endpointUrl}' \\\n  -H 'accept: application/x-ndjson' \\\n  -H 'Authorization: Bearer YOUR_TOKEN_HERE'`
    );
    console.log('====================================');

    const response = await axiosInstance.get('/order/stock-assignment/eligible-business-units', {
      params: queryParams,
      paramsSerializer: (p) => {
        return Object.entries(p)
          .filter(([_, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v)).replace(/%2C/g, ',')}`)
          .join('&');
      },
      responseType: 'text',
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
    });

    return parseNdjson(response.data);
  },

  // 2. Trigger Stock Assignment for Selected Order Batch Numbers
  assignStockBatch: async (orderBatchNumbers: string[]): Promise<StockAssignBatchResponse> => {
    const payload = { orderBatchNumbers };
    const response = await axiosInstance.post('/order/stock-assignment/batch', payload, {
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
    });

    return response.data;
  },

  // 3. Poll / GET Stock Assignment Batch Status Details
  getStockAssignBatchStatus: async (stockAssignBatchNo: string): Promise<StockAssignBatchResponse> => {
    const url = `/order/stock-assignment/batch/${stockAssignBatchNo}`;
    const response = await axiosInstance.get(url, {
      headers: {
        accept: 'application/json',
      },
    });

    return response.data;
  },

  // 4. POST /order/dashboard/details/excel?metricType=totalPendingStockAssign
  downloadPendingStockAssignExcel: async (): Promise<void> => {
    const url = '/order/dashboard/details/excel?metricType=totalPendingStockAssign';

    const response = await axiosInstance.post(
      url,
      '',
      {
        responseType: 'blob',
        headers: {
          accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      }
    );

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute(
      'download',
      `Pending_Stock_Assignment_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },

  // 5. POST /order/stock-assignment/single/{executionId}
  // Manual single order stock assignment
  assignSingleStock: async (executionId: number): Promise<SingleStockAssignResponse> => {
    const url = `/order/stock-assignment/single/${executionId}`;
    try {
      const response = await axiosInstance.post(url, '', {
        headers: {
          accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });
      return response.data;
    } catch (err: any) {
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Failed to assign stock';
      return {
        success: false,
        message: errMsg,
        data: err.response?.data?.data,
      };
    }
  },
};
