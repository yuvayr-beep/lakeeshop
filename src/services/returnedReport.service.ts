import axiosInstance from '@/lib/axios';

export interface ReturnedReportItem {
  id: number;
  executionRefNo?: string;
  childOrderId?: number;
  parentOrderId?: number;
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
  clientUnitPrice?: number;
  totalAmount?: number;
  orderedQty?: number;
  isPreorder?: boolean | null;
  preorderDate?: string | null;
  invoiceTaken?: boolean | null;
  preorderType?: string | null;
  shortageReasonId?: number | null;
  shortageReasonCode?: string | null;
  shortageReasonName?: string | null;
  isHold?: boolean | null;
  holdReason?: string | null;
  isExternalFulfillment?: boolean;
  externalFulfillmentType?: string | null;
  emailSent?: boolean;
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
  productId?: number;
  productCode?: string;
  productName?: string;
  brandId?: number;
  brandName?: string;
  orderLineStatus?: number;
  isAdhoc?: boolean;
  clientId?: number;
  clientName?: string;
  businessUnitId?: number;
  businessUnitName?: string;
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
  isAlternate?: boolean;
  alternateProductId?: number | null;
  alternateProductCode?: string | null;
  alternateProductName?: string | null;
  [key: string]: any;
}

export interface ReturnedReportFilterParams {
  returnDateFrom: string;
  returnDateTo: string;
  clientId?: number | string;
}

/**
 * Parse NDJSON (application/x-ndjson), JSON arrays, or wrapped JSON responses safely.
 */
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

    // JSON array
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // Fall back to line-by-line
      }
    }

    // Single JSON object (could still be single-line NDJSON or wrapped { data: [...] })
    if (trimmed.startsWith('{') && trimmed.endsWith('}') && !trimmed.includes('\n')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && Array.isArray(parsed.data)) return parsed.data;
        if (parsed && Array.isArray(parsed.items)) return parsed.items;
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
        if (Array.isArray(parsed)) {
          results.push(...parsed);
        } else if (parsed && Array.isArray(parsed.data)) {
          results.push(...parsed.data);
        } else if (parsed && typeof parsed === 'object') {
          results.push(parsed as T);
        }
      } catch (e) {
        console.warn('Returned Report NDJSON line parse warning:', line, e);
      }
    }
    return results;
  }
  return [];
};

export const returnedReportService = {
  /**
   * Fetch Returned Order Executions (executionStatus = 13) by returnDateFrom / returnDateTo and optional clientId.
   * GET /order/executions?executionStatus=13&returnDateFrom={from}&returnDateTo={to}[&clientId={clientId}]
   */
  getReturnedReport: async (
    params: ReturnedReportFilterParams
  ): Promise<ReturnedReportItem[]> => {
    const endpoint = '/order/executions';
    const queryParams: Record<string, any> = {
      executionStatus: 13,
      returnDateFrom: params.returnDateFrom,
      returnDateTo: params.returnDateTo,
    };

    if (
      params.clientId &&
      String(params.clientId) !== 'ALL' &&
      String(params.clientId).trim() !== ''
    ) {
      queryParams.clientId = params.clientId;
    }

    const token =
      typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const queryParts = [
      `executionStatus=13`,
      `returnDateFrom=${params.returnDateFrom}`,
      `returnDateTo=${params.returnDateTo}`,
    ];
    if (queryParams.clientId) {
      queryParts.push(`clientId=${queryParams.clientId}`);
    }
    const qs = queryParts.join('&');

    console.groupCollapsed(
      `%c↩️ [Returned Report API] GET ${endpoint}`,
      'color: #e11d48; font-weight: bold;'
    );
    console.log(
      `%cDirect Backend cURL:`,
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      `curl -X 'GET' 'https://v2.lakeetech.com${endpoint}?${qs}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || 'TOKEN'}'`
    );
    console.log(
      `%cLocal Proxy cURL:`,
      'color: #0284c7; font-weight: bold;'
    );
    console.log(
      `curl -X 'GET' '${origin}/api/proxy${endpoint}?${qs}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || 'TOKEN'}'`
    );
    console.log('Query Parameters:', queryParams);
    console.groupEnd();

    const response = await axiosInstance.get(endpoint, {
      params: queryParams,
      responseType: 'text',
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjson<ReturnedReportItem>(response.data);
  },

  /**
   * Download Returned Report Excel from backend API
   * GET /order/executions/excel?executionStatus=13&returnDateFrom={from}&returnDateTo={to}[&clientId={clientId}]
   * Accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
   */
  downloadReturnedReportExcel: async (
    params: ReturnedReportFilterParams
  ): Promise<{ blob: Blob; fileName: string }> => {
    const endpoint = '/order/executions/excel';
    const queryParams: Record<string, any> = {
      executionStatus: 13,
      returnDateFrom: params.returnDateFrom,
      returnDateTo: params.returnDateTo,
    };

    if (
      params.clientId &&
      String(params.clientId) !== 'ALL' &&
      String(params.clientId).trim() !== ''
    ) {
      queryParams.clientId = params.clientId;
    }

    const token =
      typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const queryParts = [
      `executionStatus=13`,
      `returnDateFrom=${params.returnDateFrom}`,
      `returnDateTo=${params.returnDateTo}`,
    ];
    if (queryParams.clientId) {
      queryParts.push(`clientId=${queryParams.clientId}`);
    }
    const qs = queryParts.join('&');

    console.groupCollapsed(
      `%c📥 [Returned Report Excel API] GET ${endpoint}`,
      'color: #e11d48; font-weight: bold;'
    );
    console.log(
      `%cDirect Backend cURL:`,
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      `curl -X 'GET' 'https://v2.lakeetech.com${endpoint}?${qs}' -H 'accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' -H 'Authorization: Bearer ${token || 'TOKEN'}'`
    );
    console.log(
      `%cLocal Proxy cURL:`,
      'color: #0284c7; font-weight: bold;'
    );
    console.log(
      `curl -X 'GET' '${origin}/api/proxy${endpoint}?${qs}' -H 'accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' -H 'Authorization: Bearer ${token || 'TOKEN'}'`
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

    const fallbackName = `Returned_Report_${params.returnDateFrom}_to_${params.returnDateTo}.xlsx`;
    const disposition =
      response.headers?.['content-disposition'] ||
      response.headers?.['Content-Disposition'];
    let fileName = fallbackName;
    if (disposition) {
      const match = String(disposition).match(
        /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i
      );
      if (match && match[1]) {
        try {
          fileName = decodeURIComponent(match[1].trim());
        } catch {
          fileName = match[1].trim();
        }
      }
    }

    return { blob: response.data, fileName };
  },
};
