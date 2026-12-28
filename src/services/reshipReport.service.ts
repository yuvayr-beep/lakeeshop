import axiosInstance from '@/lib/axios';

export interface ReshipReportItem {
  id: number;
  executionRefNo?: string;
  childOrderId?: number;
  executionType?: number;
  executionTypeName?: string;
  executionQty?: number;
  executionStatus?: number;
  executionStatusName?: string;
  packRefNo?: string;
  awbNumber?: string;
  courierId?: number;
  courierName?: string;
  shipMode?: string;
  totalProductCost?: number;
  isPreorder?: boolean;
  preorderDate?: string | null;
  invoiceTaken?: boolean;
  isHold?: boolean;
  holdReason?: string | null;
  isExternalFulfillment?: boolean;
  stockAssignDate?: string | null;
  courierAssignDate?: string | null;
  awbAssignDate?: string | null;
  invoicePrintDate?: string | null;
  outscanDate?: string | null;
  deliveryDate?: string | null;
  returnDate?: string | null;
  reversePickupDate?: string | null;
  reverseDeliveryDate?: string | null;
  closedAt?: string | null;
  createdAt?: string;
  parentOrderId?: number;
  productId?: number;
  productCode?: string;
  productName?: string;
  brandId?: number;
  brandName?: string;
  orderedQty?: number;
  clientUnitPrice?: number;
  totalAmount?: number;
  orderLineStatus?: number;
  clientId?: number;
  businessUnitId?: number;
  clientOrderNo?: string;
  orderRefNo?: string;
  orderDate?: string;
  orderDateTime?: string;
  customerFirstName?: string;
  customerLastName?: string;
  mobile?: string;
  pincode?: string;
  city?: string;
  state?: string;
  clientName?: string;
  businessUnitName?: string;
  reshipReason?: string | null;
  remarks?: string | null;
  [key: string]: any;
}

export interface ReshipReportFilterParams {
  dateFrom: string; // YYYY-MM-DD
  dateTo: string;   // YYYY-MM-DD
  executionType?: number | string; // 2=RESHIP, 3=REVERSE_PICKUP or 'ALL'
  executionStatus?: number | string; // 16..21 or 'ALL'
  clientId?: number | string;
}

export const EXECUTION_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All Execution Types' },
  { value: '2', label: '2 - RESHIP' },
  { value: '3', label: '3 - REVERSE_PICKUP' },
];

export const RESHIP_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Reship Statuses' },
  { value: '16', label: '16 - REVERSE_PICKUP_CREATED' },
  { value: '17', label: '17 - REVERSE_PICKUP_PICKED' },
  { value: '18', label: '18 - REVERSE_PICKUP_IN_TRANSIT' },
  { value: '19', label: '19 - REVERSE_PICKUP_DELIVERED' },
  { value: '20', label: '20 - REVERSE_PICKUP_RECEIVED' },
  { value: '21', label: '21 - REVERSE_PICKUP_FAILED' },
];

export const RESHIP_STATUS_NAMES: Record<number, string> = {
  16: 'REVERSE_PICKUP_CREATED',
  17: 'REVERSE_PICKUP_PICKED',
  18: 'REVERSE_PICKUP_IN_TRANSIT',
  19: 'REVERSE_PICKUP_DELIVERED',
  20: 'REVERSE_PICKUP_RECEIVED',
  21: 'REVERSE_PICKUP_FAILED',
};

export const EXECUTION_TYPE_NAMES: Record<number, string> = {
  1: 'PRIMARY',
  2: 'RESHIP',
  3: 'REVERSE_PICKUP',
};

// Helper to parse NDJSON strings or JSON arrays into typed arrays
const parseNdjson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.items)) return raw.items;
    return [raw as T];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Check if wrapped in JSON array
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // Fall back to line-by-line
      }
    }

    // Check if single JSON object
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.data && Array.isArray(parsed.data)) return parsed.data;
        return [parsed as T];
      } catch {
        // Fall back to line-by-line
      }
    }

    // Line-by-line NDJSON parser
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const results: T[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (Array.isArray(parsed)) results.push(...parsed);
        else results.push(parsed);
      } catch (e) {
        console.warn('NDJSON line parse warning:', line, e);
      }
    }
    return results;
  }
  return [];
};

export const reshipReportService = {
  /**
   * Fetch Reship Report Executions by date range, executionType, executionStatus, and clientId
   * GET /order/executions?orderDateFrom={from}&orderDateTo={to}[&executionType={type}][&executionStatus={status}][&clientId={clientId}]
   */
  getReshipReport: async (
    params: ReshipReportFilterParams
  ): Promise<ReshipReportItem[]> => {
    const endpoint = '/order/executions';
    const queryParams: Record<string, any> = {
      orderDateFrom: params.dateFrom,
      orderDateTo: params.dateTo,
    };

    if (params.executionType && String(params.executionType) !== 'ALL') {
      queryParams.executionType = params.executionType;
    }

    if (params.executionStatus && String(params.executionStatus) !== 'ALL') {
      queryParams.executionStatus = params.executionStatus;
    }

    if (params.clientId && String(params.clientId) !== 'ALL' && String(params.clientId).trim() !== '') {
      queryParams.clientId = params.clientId;
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const queryParts: string[] = [
      `orderDateFrom=${params.dateFrom}`,
      `orderDateTo=${params.dateTo}`,
    ];
    if (queryParams.executionType !== undefined) queryParts.push(`executionType=${queryParams.executionType}`);
    if (queryParams.executionStatus !== undefined) queryParts.push(`executionStatus=${queryParams.executionStatus}`);
    if (queryParams.clientId !== undefined) queryParts.push(`clientId=${queryParams.clientId}`);

    const qs = queryParts.join('&');
    const swaggerUrl = `https://v2.lakeetech.com${endpoint}?${qs}`;
    const proxyUrl = `${origin}/api/proxy${endpoint}?${qs}`;

    console.groupCollapsed(
      `%c🔁 [Reship Report API] GET ${endpoint}`,
      'color: #8b5cf6; font-weight: bold;'
    );
    console.log(`%cDirect Backend cURL (Swagger / Production):`, 'color: #2563eb; font-weight: bold;');
    console.log(`curl -X 'GET' '${swaggerUrl}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || 'TOKEN'}'`);
    console.log(`%cLocal Proxy cURL:`, 'color: #0284c7; font-weight: bold;');
    console.log(`curl -X 'GET' '${proxyUrl}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || 'TOKEN'}'`);
    console.log('Query Parameters:', queryParams);
    console.groupEnd();

    const response = await axiosInstance.get(endpoint, {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    const parsed = parseNdjson<ReshipReportItem>(response.data);
    return parsed;
  },

  /**
   * Download Reship Report Excel directly from backend API
   * GET /order/executions/excel?orderDateFrom={from}&orderDateTo={to}[&executionType={type}][&executionStatus={status}][&clientId={clientId}]
   * Accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
   */
  downloadReshipReportExcel: async (
    params: ReshipReportFilterParams
  ): Promise<Blob> => {
    const endpoint = '/order/executions/excel';
    const queryParams: Record<string, any> = {
      orderDateFrom: params.dateFrom,
      orderDateTo: params.dateTo,
    };

    if (params.executionType && String(params.executionType) !== 'ALL') {
      queryParams.executionType = params.executionType;
    }

    if (params.executionStatus && String(params.executionStatus) !== 'ALL') {
      queryParams.executionStatus = params.executionStatus;
    }

    if (params.clientId && String(params.clientId) !== 'ALL' && String(params.clientId).trim() !== '') {
      queryParams.clientId = params.clientId;
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const queryParts: string[] = [
      `orderDateFrom=${params.dateFrom}`,
      `orderDateTo=${params.dateTo}`,
    ];
    if (queryParams.executionType !== undefined) queryParts.push(`executionType=${queryParams.executionType}`);
    if (queryParams.executionStatus !== undefined) queryParts.push(`executionStatus=${queryParams.executionStatus}`);
    if (queryParams.clientId !== undefined) queryParts.push(`clientId=${queryParams.clientId}`);

    const qs = queryParts.join('&');
    const swaggerUrl = `https://v2.lakeetech.com${endpoint}?${qs}`;
    const proxyUrl = `${origin}/api/proxy${endpoint}?${qs}`;

    console.groupCollapsed(
      `%c📥 [Reship Report Excel API] GET ${endpoint}`,
      'color: #8b5cf6; font-weight: bold;'
    );
    console.log(`%cDirect Backend cURL (Swagger / Production):`, 'color: #2563eb; font-weight: bold;');
    console.log(
      `curl -X 'GET' '${swaggerUrl}' -H 'accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' -H 'Authorization: Bearer ${token || 'TOKEN'}'`
    );
    console.log(`%cLocal Proxy cURL:`, 'color: #0284c7; font-weight: bold;');
    console.log(
      `curl -X 'GET' '${proxyUrl}' -H 'accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' -H 'Authorization: Bearer ${token || 'TOKEN'}'`
    );
    console.log('Query Parameters:', queryParams);
    console.groupEnd();

    const response = await axiosInstance.get(endpoint, {
      params: queryParams,
      responseType: 'blob',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });

    return response.data;
  },
};
