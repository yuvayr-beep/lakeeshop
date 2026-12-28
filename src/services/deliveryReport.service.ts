import axiosInstance from '@/lib/axios';

export interface DeliveryReportItem {
  id: number;
  executionRefNo?: string;
  childOrderId?: number;
  executionType?: number;
  executionQty?: number;
  executionStatus?: number;
  packRefNo?: string;
  awbNumber?: string;
  courierId?: number;
  shipMode?: string;
  totalProductCost?: number;
  isPreorder?: boolean;
  preorderDate?: string | null;
  invoiceTaken?: boolean;
  preorderType?: string | null;
  shortageReasonId?: number | null;
  shortageReasonCode?: string | null;
  shortageReasonName?: string | null;
  isHold?: boolean;
  holdReason?: string | null;
  isExternalFulfillment?: boolean;
  externalFulfillmentType?: string | null;
  courierName?: string;
  stockAssignDate?: string | null;
  courierAssignDate?: string | null;
  awbAssignDate?: string | null;
  invoicePrintDate?: string | null;
  invoiceListDate?: string | null;
  outscanDate?: string | null;
  deliveryDate?: string | null;
  returnDate?: string | null;
  reversePickupDate?: string | null;
  reverseDeliveryDate?: string | null;
  holdAt?: string | null;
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
  isAdhoc?: boolean;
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
  executionTypeName?: string;
  executionStatusName?: string;
  clientName?: string;
  businessUnitName?: string;
  isAlternate?: boolean;
  alternateProductId?: number | null;
  alternateProductCode?: string | null;
  alternateProductName?: string | null;
  [key: string]: any;
}

export interface DeliveryReportFilterParams {
  deliveryDateFrom: string;
  deliveryDateTo: string;
  clientId?: number | string;
}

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

export const deliveryReportService = {
  /**
   * Fetch Delivery Report Executions (Status 11) by date range and optional clientId
   * GET /order/executions?executionStatus=11&deliveryDateFrom={from}&deliveryDateTo={to}[&clientId={clientId}]
   */
  getDeliveryReport: async (
    params: DeliveryReportFilterParams
  ): Promise<DeliveryReportItem[]> => {
    const endpoint = '/order/executions';
    const queryParams: Record<string, any> = {
      executionStatus: 11,
      deliveryDateFrom: params.deliveryDateFrom,
      deliveryDateTo: params.deliveryDateTo,
    };

    if (params.clientId && String(params.clientId) !== 'ALL' && String(params.clientId).trim() !== '') {
      queryParams.clientId = params.clientId;
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    
    const queryParts = [
      `executionStatus=11`,
      `deliveryDateFrom=${params.deliveryDateFrom}`,
      `deliveryDateTo=${params.deliveryDateTo}`,
    ];
    if (params.clientId && String(params.clientId) !== 'ALL') {
      queryParts.push(`clientId=${params.clientId}`);
    }
    const qs = queryParts.join('&');
    const swaggerUrl = `https://v2.lakeetech.com${endpoint}?${qs}`;
    const proxyUrl = `${origin}/api/proxy${endpoint}?${qs}`;

    console.groupCollapsed(
      `%c🚚 [Delivery Report API] GET ${endpoint}`,
      'color: #059669; font-weight: bold;'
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

    const parsed = parseNdjson<DeliveryReportItem>(response.data);
    return parsed;
  },

  /**
   * Download Delivery Report Excel directly from backend API
   * GET /order/executions/excel?executionStatus=11&deliveryDateFrom={from}&deliveryDateTo={to}[&clientId={clientId}]
   * Accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
   */
  downloadDeliveryReportExcel: async (
    params: DeliveryReportFilterParams
  ): Promise<Blob> => {
    const endpoint = '/order/executions/excel';
    const queryParams: Record<string, any> = {
      executionStatus: 11,
      deliveryDateFrom: params.deliveryDateFrom,
      deliveryDateTo: params.deliveryDateTo,
    };

    if (params.clientId && String(params.clientId) !== 'ALL' && String(params.clientId).trim() !== '') {
      queryParams.clientId = params.clientId;
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const queryParts = [
      `executionStatus=11`,
      `deliveryDateFrom=${params.deliveryDateFrom}`,
      `deliveryDateTo=${params.deliveryDateTo}`,
    ];
    if (params.clientId && String(params.clientId) !== 'ALL') {
      queryParts.push(`clientId=${params.clientId}`);
    }
    const qs = queryParts.join('&');
    const swaggerUrl = `https://v2.lakeetech.com${endpoint}?${qs}`;
    const proxyUrl = `${origin}/api/proxy${endpoint}?${qs}`;

    console.groupCollapsed(
      `%c📥 [Delivery Report Excel API] GET ${endpoint}`,
      'color: #059669; font-weight: bold;'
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
