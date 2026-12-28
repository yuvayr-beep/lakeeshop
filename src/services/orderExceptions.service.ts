import axiosInstance from '@/lib/axios';
import { StatusCheckReportDetails } from './statusCheckReport.service';
import { InvoicePrintLayoutFormat } from '@/types/invoicePrint';

const FALLBACK_TOKEN = 'erp-init-2025';
const DIRECT_BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://v2.lakeetech.com';

function getAuthToken(): string {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('accessToken');
    if (stored) return stored;
  }
  return FALLBACK_TOKEN;
}

// -------------------------------------------------------------
// 1. Reshipment Interfaces
// -------------------------------------------------------------
export type ReshipSearchParamType =
  | 'ORDER_REF_NO'
  | 'SOURCE_ORDER_ID'
  | 'CHILD_ORDER_REF_NO'
  | 'EXECUTION_REF_NO'
  | 'PACK_REF_NO'
  | 'AWB_NO'
  | 'PHONE_NUMBER';

export interface ReshipSearchMatchItem {
  childOrderId: number;
  executionId: number;
  orderRefNo: string;
  sourceOrderId?: string;
  childOrderRefNo?: string;
  executionRefNo?: string;
  packRefNo?: string;
  orderDate?: string;
  customerName?: string;
  mobile?: string;
  productName?: string;
  productCode?: string;
  clientProductName?: string;
  clientProductCode?: string;
  executionStatus?: number;
  executionStatusName?: string;
  courierName?: string | null;
  awbNumber?: string | null;
  reshipCount?: number;
  isReshipEligible?: boolean;
  courierId?: number;
  shipMode?: string;
  city?: string;
  state?: string;
  pincode?: string;
  statusId?: number;
  [key: string]: any;
}

export interface ReshipSearchResponse {
  success?: boolean;
  status?: boolean;
  message: string;
  data: {
    isMultiple?: boolean;
    totalMatches?: number;
    matches?: ReshipSearchMatchItem[];
    // If single match returned directly:
    childOrderId?: number;
    sourceExecutionId?: number;
    orderMetadata?: any;
    clientProductDetails?: any;
    productHierarchy?: any;
    consigneeDetails?: any;
    isAllowed?: boolean;
    allowed?: boolean;
    reason?: string;
    reshipCount?: number;
    isAdminEscalationRequired?: boolean;
    [key: string]: any;
  };
  timestamp?: string;
}

export interface ReshipEligibilityData {
  allowed?: boolean;
  isAllowed?: boolean;
  reason?: string;
  latestExecutionId?: number;
  latestExecutionStatus?: number;
  latestAwb?: string | null;
  latestCourierId?: number | null;
  reshipCount: number;
  isAdminEscalationRequired: boolean;
  childOrderId: number;
  parentOrderId?: number;
  orderRefNo: string;
  sourceOrderId?: string;
  childOrderRefNo?: string;
  executionRefNo?: string;
  packRefNo?: string;
  originalCourierName?: string | null;
  originalCourierId?: number | null;
  originalAwbNumber?: string | null;
  originalInvoiceNumber?: string | null;
  clientSkuCode?: string;
  clientProductName?: string;
  clientUnitPrice?: number;
  productId?: number;
  productCode?: string;
  productName?: string;
  originalQuantity?: number;
  availableStock?: number | null;
  customerFirstName?: string | null;
  customerMiddleName?: string | null;
  customerLastName?: string | null;
  mobile?: string;
  alternateMobile?: string | null;
  homePhone?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  addressLine3?: string | null;
  addressLine4?: string | null;
  landmark?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;

  // Optional legacy nested shapes
  orderMetadata?: {
    clientId?: number;
    clientName?: string;
    orderRefNo?: string;
    sourceOrderId?: string;
    childOrderRefNo?: string;
    executionRefNo?: string;
    orderDate?: string;
    packRefNo?: string | null;
    originalCourierId?: number | null;
    originalCourierName?: string | null;
    originalAwbNumber?: string | null;
    originalInvoiceNumber?: string | null;
    currentExecutionStatus?: number;
    currentExecutionStatusName?: string;
  };

  clientProductDetails?: {
    clientSkuCode?: string;
    clientProductName?: string;
    clientUnitPrice?: number;
    hsnCode?: string;
    taxPercentage?: number;
  };

  productHierarchy?: {
    parentProductId?: number;
    totalFamilyStock?: number;
    variants?: Array<{
      productId: number;
      productCode: string;
      productName: string;
      productType: string;
      availableStock: number;
    }>;
  };

  consigneeDetails?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    mobile?: string;
    homePhone?: string;
    email?: string;
    addressLine1?: string;
    addressLine2?: string;
    addressLine3?: string;
    addressLine4?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  sourceExecutionId?: number;
  [key: string]: any;
}

export interface ServiceableCourierItem {
  id: number;
  courierCode?: string;
  courierName?: string;
  status?: boolean;
  courierId?: number;
  courierServiceId?: number;
  serviceName?: string;
  serviceCode?: string;
  shipMode?: string;
  isPreAllottedAwb?: boolean;
  supportsApiAwb?: boolean;
  [key: string]: any;
}

export interface CourierItem {
  id: number;
  courierCode: string;
  courierName: string;
  status: boolean;
  description?: string | null;
  vendorNo?: string | null;
  businessName?: string | null;
  trackingUrlTemplate?: string | null;
  logoUrl?: string | null;
  mandatoryAwbForInvoice?: boolean;
  hasPreAllottedAwb?: boolean;
  isEnablePreOrder?: boolean;
  barcodeFormat?: string;
  [key: string]: any;
}

export interface CourierServiceItem {
  id: number;
  courierId: number;
  serviceCode: string;
  serviceName: string;
  serviceType: string;
  description?: string | null;
  status?: boolean;
  priorityType?: string;
  maxAssignPerDay?: number;
  minWeight?: number;
  maxWeight?: number;
  [key: string]: any;
}

export interface ReshipReasonItem {
  id: number;
  code: string;
  displayName: string;
}

export const DEFAULT_RESHIP_REASONS: ReshipReasonItem[] = [
  { id: 1, code: 'DELIVERY_FAILED', displayName: 'Delivery Failed' },
  { id: 2, code: 'COURIER_LOST', displayName: 'Lost by Courier Partner' },
  { id: 3, code: 'RTO', displayName: 'Returned to Origin' },
  { id: 4, code: 'DAMAGED_IN_TRANSIT', displayName: 'Damaged in Transit' },
  { id: 5, code: 'DAMAGED_PRODUCT', displayName: 'Damaged Product' },
  { id: 6, code: 'INCORRECT_PRODUCT', displayName: 'Incorrect Product Shipped' },
  { id: 7, code: 'INCORRECT_QUANTITY', displayName: 'Incorrect Quantity Shipped' },
  { id: 8, code: 'PARTIAL_PRODUCT', displayName: 'Partial/Missing Product' },
  { id: 9, code: 'MISSING_ACCESSORY', displayName: 'Missing Accessory' },
  { id: 10, code: 'DEFECTIVE_PRODUCT', displayName: 'Defective Product' },
  { id: 11, code: 'ADDRESS_CORRECTION', displayName: 'Address Correction Needed' },
  { id: 12, code: 'MOBILE_CORRECTION', displayName: 'Mobile Number Correction' },
  { id: 13, code: 'CUSTOMER_REQUEST', displayName: 'Customer Requested Reship' },
  { id: 14, code: 'PACKING_MISTAKE', displayName: 'Packing Mistake' },
  { id: 15, code: 'QC_FAILURE', displayName: 'QC Failure' },
  { id: 16, code: 'MANUAL_RESOLUTION', displayName: 'Manual Resolution' },
  { id: 17, code: 'STOCK_NOT_AVAILABLE', displayName: 'Stock Not Available' },
  { id: 18, code: 'EXTERNAL_FULFILLMENT', displayName: 'External Fulfillment' },
];

export interface FulfillmentSourceItem {
  id: number;
  code: string;
  displayName: string;
}

export const DEFAULT_FULFILLMENT_SOURCES: FulfillmentSourceItem[] = [
  { id: 1, code: 'INTERNAL', displayName: 'INTERNAL' },
  { id: 2, code: 'EXTERNAL_VENDOR', displayName: 'EXTERNAL VENDOR' },
  { id: 3, code: 'AMAZON', displayName: 'AMAZON' },
  { id: 4, code: 'FLIPKART', displayName: 'FLIPKART' },
];

export interface ReshipRequestDto {
  childOrderId: number; // mandatory
  sourceExecutionId: number; // mandatory
  fulfillmentSource: number; // mandatory
  reshipReason: string; // mandatory
  executionQty: number; // mandatory

  alternateProductId?: number | null;
  incorrectProductId?: number | null;
  isAdjust?: boolean;
  isPreorder?: boolean;
  isExternalFulfillment?: boolean;
  externalFulfillmentType?: number;

  courierId?: number;
  courierServiceId?: number;
  shipMode?: string;
  awbNumber?: string;
  manualAwbNumber?: string | null;

  customerFirstName?: string;
  customerMiddleName?: string;
  customerLastName?: string;
  mobile?: string;
  alternateMobile?: string;
  homePhone?: string;
  email?: string;

  addressLine1?: string;
  addressLine2?: string;
  addressLine3?: string;
  addressLine4?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;

  remarks?: string;
}

export interface ReshipSubmitResponse {
  success?: boolean;
  status?: boolean;
  message: string;
  data: {
    executionId?: number;
    executionRefNo?: string;
    packRefNo?: string;
    statusId?: number;
    statusName?: string;
    courierName?: string;
    awbNumber?: string;
    invoiceId?: number;
    isPreorder?: boolean;
    [key: string]: any;
  };
}

// -------------------------------------------------------------
// 2. Hold & Unhold Interfaces
// -------------------------------------------------------------
export interface HoldStatusCheckItem {
  executionRefNo: string;
  executionId?: number;
  executionStatus?: number;
  executionStatusName?: string;
  currentStatus?: number;
  currentStatusName?: string;
  isHold?: boolean;
  possible?: boolean;
  eligible?: boolean;
  success?: boolean | null;
  message?: string;
  holdReason?: string;
  clientName?: string;
  productName?: string;
  matchedValue?: string | null;
  matchedField?: string | null;
  orderRefNo?: string | null;
  clientOrderNo?: string | null;
  awbNumber?: string | null;
  packRefNo?: string | null;
}

export interface HoldStatusCheckResponse {
  success?: boolean;
  status?: boolean;
  message: string;
  data: {
    operation: 'HOLD' | 'UNHOLD';
    requestedCount?: number;
    totalCount?: number;
    successCount?: number;
    failureCount?: number;
    failedCount?: number;
    items: HoldStatusCheckItem[];
  };
  timestamp?: string;
}

// -------------------------------------------------------------
// 3. Cancellation Interfaces
// -------------------------------------------------------------
export interface CancelActionResponse {
  status?: boolean | string;
  success?: boolean;
  code?: string;
  content?: string;
  message?: string;
  data?: any;
  errors?: any;
  timestamp?: string;
}

// -------------------------------------------------------------
// Helper fetch with fallback
// -------------------------------------------------------------
async function apiRequest<T>(
  endpoint: string,
  options: {
    method?: string;
    body?: any;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const token = getAuthToken();
  const method = options.method || 'GET';
  const directUrl = `${DIRECT_BACKEND}${endpoint}`;
  const proxyUrl = `/api/proxy${endpoint}`;

  const requestHeaders: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/plain, */*',
    ...options.headers,
  };

  const bodyData = options.body ? JSON.stringify(options.body) : undefined;

  let lastError: any = null;

  // Try proxy first in browser to avoid cross-origin CORS blocks, direct backend otherwise
  const isBrowser = typeof window !== 'undefined';
  const urlsToTry = isBrowser ? [proxyUrl, directUrl] : [directUrl, proxyUrl];

  for (const url of urlsToTry) {
    try {
      let res = await fetch(url, {
        method,
        headers: requestHeaders,
        body: bodyData,
      });

      if (res.status === 401 && token !== FALLBACK_TOKEN) {
        requestHeaders.Authorization = `Bearer ${FALLBACK_TOKEN}`;
        res = await fetch(url, {
          method,
          headers: requestHeaders,
          body: bodyData,
        });
      }

      if (res.ok) {
        const text = await res.text();
        try {
          return JSON.parse(text);
        } catch {
          return text as unknown as T;
        }
      } else {
        const errText = await res.text();
        try {
          const parsed = JSON.parse(errText);
          lastError = new Error(parsed.message || parsed.error || `HTTP ${res.status}`);
        } catch {
          lastError = new Error(errText || `HTTP ${res.status}`);
        }
      }
    } catch (err: any) {
      lastError = err;
    }
  }

  // Axios fallback
  try {
    const axRes = await axiosInstance.request({
      url: endpoint,
      method,
      data: options.body,
      headers: requestHeaders,
    });
    return axRes.data;
  } catch (axErr: any) {
    throw lastError || axErr;
  }
}

// -------------------------------------------------------------
// Service API Export
// -------------------------------------------------------------
export const orderExceptionsService = {
  // =========================================================
  // 1. Reshipment APIs
  // =========================================================

  // Search orders across 7 parameters
  searchReshipOrders: async (
    searchParam: ReshipSearchParamType,
    searchValue: string
  ): Promise<ReshipSearchResponse> => {
    return apiRequest<ReshipSearchResponse>('/order/reship/search', {
      method: 'POST',
      body: { searchParam, searchValue: searchValue.trim() },
    });
  },

  // Load selected order details & eligibility inspection
  getReshipEligibility: async (
    childOrderId: number
  ): Promise<{ success?: boolean; status?: boolean; message: string; data: ReshipEligibilityData }> => {
    return apiRequest<{ success?: boolean; status?: boolean; message: string; data: ReshipEligibilityData }>(
      `/order/reship/eligibility/${childOrderId}`
    );
  },

  // Fetch serviceable couriers for destination pincode & shipMode: GET /courier/serviceable-couriers?pincode={pincode}&shipMode={shipMode}
  getServiceableCouriers: async (params: {
    pincode: string;
    shipMode?: string;
  }): Promise<ServiceableCourierItem[]> => {
    const query = new URLSearchParams();
    if (params.pincode) query.append('pincode', params.pincode.trim());
    if (params.shipMode) query.append('shipMode', params.shipMode.trim().toUpperCase());

    const url = `/courier/serviceable-couriers?${query.toString()}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'GET' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json'${authHeader}`;
    const localCurl = `curl -X 'GET' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json'${authHeader}`;

    console.group(`%c🚀 [Serviceable Couriers] REQUEST cURL [GET] ${url}`, 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.get(url, {
        headers: {
          accept: 'application/json',
        },
      });

      console.group(`%c✅ [Serviceable Couriers] RESPONSE [GET] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      if (Array.isArray(response.data)) return response.data;
      if (response.data && Array.isArray(response.data.data)) return response.data.data;
      return [];
    } catch (err: any) {
      console.group(`%c❌ [Serviceable Couriers] ERROR [GET] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      return [];
    }
  },

  // Fetch courier service by ID: GET /courier/services/{id}
  getCourierServiceById: async (serviceId: number): Promise<any> => {
    const url = `/courier/services/${serviceId}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'GET' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json'${authHeader}`;
    const localCurl = `curl -X 'GET' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json'${authHeader}`;

    console.group(`%c🚀 [Courier Service by ID] REQUEST cURL [GET] ${url}`, 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.get(url, {
        headers: {
          accept: 'application/json',
        },
      });

      console.group(`%c✅ [Courier Service by ID] RESPONSE [GET] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      if (response.data && response.data.data) {
        return response.data.data;
      }
      return response.data;
    } catch (err: any) {
      console.group(`%c❌ [Courier Service by ID] ERROR [GET] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      return null;
    }
  },

  // Fetch all courier partners: GET /courier?status=all
  getAllCouriers: async (): Promise<CourierItem[]> => {
    try {
      const res = await apiRequest<any>('/courier?status=all');
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      return [];
    } catch (err) {
      console.error('Failed to load couriers:', err);
      return [];
    }
  },

  // Fetch courier services by courierId: GET /courier/services?status=all&courierId=XX (NDJSON or JSON)
  getCourierServices: async (courierId: number): Promise<CourierServiceItem[]> => {
    try {
      const res = await apiRequest<any>(`/courier/services?status=all&courierId=${courierId}`, {
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
      });
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      if (typeof res === 'string') {
        const lines = res.split('\n').map((l) => l.trim()).filter(Boolean);
        const parsed: CourierServiceItem[] = [];
        for (const line of lines) {
          try {
            parsed.push(JSON.parse(line));
          } catch {}
        }
        return parsed;
      }
      if (res && typeof res === 'object' && res.id) {
        return [res as CourierServiceItem];
      }
      return [];
    } catch (err) {
      console.error(`Failed to load courier services for courier ${courierId}:`, err);
      return [];
    }
  },

  // Fetch Reship Reasons: GET /order/master/reship-reason (NDJSON)
  getReshipReasons: async (): Promise<ReshipReasonItem[]> => {
    try {
      const res = await apiRequest<any>('/order/master/reship-reason', {
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      if (typeof res === 'string') {
        const lines = res.split('\n').map((l) => l.trim()).filter(Boolean);
        const parsed: ReshipReasonItem[] = [];
        for (const line of lines) {
          try {
            parsed.push(JSON.parse(line));
          } catch {}
        }
        if (parsed.length > 0) return parsed;
      }
      return DEFAULT_RESHIP_REASONS;
    } catch (err) {
      console.warn('Using default reship reasons fallback:', err);
      return DEFAULT_RESHIP_REASONS;
    }
  },

  // Fetch Fulfillment Sources: GET /order/master/fulfillment-source (NDJSON)
  getFulfillmentSources: async (): Promise<FulfillmentSourceItem[]> => {
    try {
      const res = await apiRequest<any>('/order/master/fulfillment-source', {
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      if (typeof res === 'string') {
        const lines = res.split('\n').map((l) => l.trim()).filter(Boolean);
        const parsed: FulfillmentSourceItem[] = [];
        for (const line of lines) {
          try {
            parsed.push(JSON.parse(line));
          } catch {}
        }
        if (parsed.length > 0) return parsed;
      }
      return DEFAULT_FULFILLMENT_SOURCES;
    } catch (err) {
      console.warn('Using default fulfillment sources fallback:', err);
      return DEFAULT_FULFILLMENT_SOURCES;
    }
  },

  // Create Reshipment Execution
  createReshipment: async (payload: ReshipRequestDto): Promise<ReshipSubmitResponse> => {
    return apiRequest<ReshipSubmitResponse>('/order/reship', {
      method: 'POST',
      body: payload,
    });
  },

  // Instant Carrier API AWB generation post-creation (POST /order/reship/assign-awb/{executionId})
  assignAwbViaApi: async (executionId: number): Promise<any> => {
    const url = `/order/reship/assign-awb/${executionId}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: */*'${authHeader} \\\n  -d ''`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: */*'${authHeader} \\\n  -d ''`;

    console.group(`%c🚀 [Assign AWB via Carrier API] REQUEST cURL [POST] ${url}`, 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, '', {
        headers: {
          Accept: '*/*',
        },
      });

      console.group(`%c✅ [Assign AWB via Carrier API] RESPONSE [POST] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      return response.data;
    } catch (err: any) {
      console.group(`%c❌ [Assign AWB via Carrier API] ERROR [POST] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      throw err;
    }
  },

  // Re-assign Courier for Single Execution (POST /order/execution/courier-assignment/single)
  reassignCourier: async (params: {
    executionId: number;
    courierId?: number;
    courierServiceId: number;
    courierCode?: string;
    shipMode: string;
  }): Promise<any> => {
    const url = '/order/execution/courier-assignment/single';
    const payload = {
      executionId: params.executionId,
      courierId: params.courierId,
      courierServiceId: params.courierServiceId,
      courierCode: params.courierCode,
      shipMode: params.shipMode,
    };

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;
    const bodyStr = JSON.stringify(payload, null, 2);

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${bodyStr}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${bodyStr}'`;

    console.group(`%c🚀 [Re-assign Courier Single] REQUEST cURL [POST] ${url}`, 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.log('Payload:', payload);
    console.groupEnd();

    try {
      let response;
      try {
        response = await axiosInstance.post(url, payload, {
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
        });
      } catch (err: any) {
        // Fallback: If backend expects array shape [ { executionId, ... } ]
        if (err?.response?.status === 400 || err?.response?.status === 422) {
          response = await axiosInstance.post(url, [payload], {
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
          });
        } else {
          throw err;
        }
      }

      console.group(`%c✅ [Re-assign Courier Single] RESPONSE [POST] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      return response.data;
    } catch (err: any) {
      console.group(`%c❌ [Re-assign Courier Single] ERROR [POST] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      throw err;
    }
  },

  // Print Single Reship Invoice/Challan with 'R' watermark (POST /courier/invoice/print/single-reship/{executionId}?format={format}&docType={docType})
  printSingleReshipInvoice: async (
    executionId: number,
    docType: 'invoice' | 'challan' = 'challan',
    format: InvoicePrintLayoutFormat = '1x1'
  ): Promise<Blob> => {
    const url = `/courier/invoice/print/single-reship/${executionId}?format=${encodeURIComponent(format)}&docType=${encodeURIComponent(docType)}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/pdf'${authHeader} \\\n  -d ''`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/pdf'${authHeader} \\\n  -d ''`;

    console.group(`%c🚀 [Print Single Reship Invoice] REQUEST cURL [POST] ${url}`, 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, '', {
        headers: {
          Accept: 'application/pdf',
        },
        responseType: 'blob',
        timeout: 1200000,
      });

      console.group(`%c✅ [Print Single Reship Invoice] RESPONSE [POST] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Content-Type:', response.headers?.['content-type']);
      console.groupEnd();

      // Check if response is actually a JSON error wrapped in a Blob
      const cType = String(response.headers?.['content-type'] || '');
      if (
        response.data instanceof Blob &&
        (response.data.type?.includes('application/json') || cType.includes('application/json'))
      ) {
        const errorText = await response.data.text();
        let parsedMsg = errorText;
        try {
          const parsed = JSON.parse(errorText);
          parsedMsg = parsed.message || parsed.error || errorText;
        } catch {
          // Non-JSON text error
        }
        throw new Error(parsedMsg || 'Server error while generating PDF');
      }

      return response.data;
    } catch (err: any) {
      let decodedError = '';
      if (err?.response?.data instanceof Blob) {
        try {
          const errText = await err.response.data.text();
          decodedError = errText;
          try {
            const parsed = JSON.parse(errText);
            decodedError = parsed.message || parsed.error || errText;
          } catch {
            // Keep plain-text error response when body is not JSON
          }
          if (decodedError) {
            err.message = decodedError;
          }
        } catch {}
      }
      console.group(`%c⚠️ [Print Single Reship Invoice] ERROR [POST] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.warn('Status:', err?.response?.status);
      console.warn('Error Details:', decodedError || err?.message || err?.response?.data);
      console.groupEnd();
      throw err;
    }
  },

  // Fetch product details by SKU / productCode: GET /prod/products/{sku}
  getProductBySku: async (sku: string): Promise<any> => {
    const cleanSku = sku.trim();
    const url = `/prod/products/${encodeURIComponent(cleanSku)}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'GET' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json'${authHeader}`;
    const localCurl = `curl -X 'GET' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json'${authHeader}`;

    console.group(`%c🚀 [Product Details by SKU] REQUEST cURL [GET] ${url}`, 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.get(url, {
        headers: {
          accept: 'application/json',
        },
      });

      console.group(`%c✅ [Product Details by SKU] RESPONSE [GET] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      if (response.data && response.data.data) {
        return response.data.data;
      }
      return response.data;
    } catch (err: any) {
      console.group(`%c❌ [Product Details by SKU] ERROR [GET] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      return null;
    }
  },

  // =========================================================
  // 2. Hold & Unhold APIs
  // =========================================================

  // Dry-run status check for Hold or Unhold
  checkHoldStatus: async (
    executionRefNos: string,
    operation: 'HOLD' | 'UNHOLD'
  ): Promise<HoldStatusCheckResponse> => {
    try {
      const response = await axiosInstance.post<HoldStatusCheckResponse>(
        '/order/execution/hold/status-check',
        {
          executionRefNos,
          operation,
        }
      );
      return response.data;
    } catch {
      return apiRequest<HoldStatusCheckResponse>('/order/execution/hold/status-check', {
        method: 'POST',
        body: {
          executionRefNos,
          operation,
        },
      });
    }
  },

  // Apply Hold
  applyHold: async (executionRefNos: string, holdReason: string): Promise<any> => {
    try {
      const response = await axiosInstance.post('/order/execution/hold', {
        executionRefNos,
        holdReason,
      });
      return response.data;
    } catch {
      return apiRequest<any>('/order/execution/hold', {
        method: 'POST',
        body: {
          executionRefNos,
          holdReason,
        },
      });
    }
  },

  // Release Unhold
  releaseUnhold: async (executionRefNos: string, unholdReason?: string): Promise<any> => {
    try {
      const response = await axiosInstance.post('/order/execution/unhold', {
        executionRefNos,
        ...(unholdReason ? { unholdReason } : {}),
      });
      return response.data;
    } catch {
      return apiRequest<any>('/order/execution/unhold', {
        method: 'POST',
        body: {
          executionRefNos,
          ...(unholdReason ? { unholdReason } : {}),
        },
      });
    }
  },

  // =========================================================
  // 3. Cancellation & Revocation APIs
  // =========================================================

  // Cancel execution (releases stock & courier)
  cancelExecution: async (executionId: number | string, reason?: string): Promise<CancelActionResponse> => {
    return apiRequest<CancelActionResponse>(`/order/execution/cancel/${executionId}`, {
      method: 'POST',
      body: { reason: reason || 'Cancelled by operator' },
    });
  },

  // Cancel raw staging upload row
  cancelStagingRow: async (stagingId: number | string, reason?: string): Promise<CancelActionResponse> => {
    return apiRequest<CancelActionResponse>(`/order/staging/cancel/${stagingId}`, {
      method: 'POST',
      body: { reason: reason || 'Cancelled staging line' },
    });
  },

  // Revoke cancellation for execution (restores to ACCEPTED 2)
  revokeExecutionCancel: async (
    executionId: number | string,
    reason?: string
  ): Promise<CancelActionResponse> => {
    const endpoint = `/order/execution/cancel-revoke/${executionId}`;
    const payload = { reason: reason || 'Restoration requested by operator' };
    const response = await axiosInstance.post<CancelActionResponse>(endpoint, payload, {
      headers: {
        accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  },

  // Revoke cancellation for staging row
  revokeStagingCancel: async (
    stagingId: number | string,
    reason?: string
  ): Promise<CancelActionResponse> => {
    return apiRequest<CancelActionResponse>(`/order/staging/cancel-revoke/${stagingId}`, {
      method: 'POST',
      body: { reason: reason || 'Staging cancellation revoked' },
    });
  },

  // Search executions using status check API (POST /order/executions/status-check)
  searchExecutionsByStatusCheck: async (identifier: string): Promise<StatusCheckReportDetails[]> => {
    const url = '/order/executions/status-check';
    const payload = [identifier.trim()];

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;
    const payloadStr = JSON.stringify(payload);

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/x-ndjson' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/x-ndjson' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;

    console.group('%c🚀 [Order Cancellation - Status Check API] REQUEST cURL', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.log('Payload:', payload);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, payload, {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
          'Content-Type': 'application/json',
        },
        responseType: 'text',
      });

      const results: StatusCheckReportDetails[] = [];
      if (typeof response.data === 'string') {
        const rawText = response.data.trim();
        if (rawText) {
          const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
          for (const line of lines) {
            try {
              const parsed = JSON.parse(line.trim());
              if (parsed && typeof parsed === 'object') {
                if (parsed.data && typeof parsed.data === 'object') {
                  results.push(parsed.data);
                } else if (parsed.executionId || parsed.orderRefNo || parsed.clientOrderNo || parsed.matchedValue) {
                  results.push(parsed);
                }
              }
            } catch {
              // Ignore invalid lines
            }
          }
          if (results.length === 0) {
            try {
              const single = JSON.parse(rawText);
              if (Array.isArray(single)) results.push(...single);
              else if (single && typeof single === 'object') results.push(single);
            } catch {
              // Ignore
            }
          }
        }
      } else if (Array.isArray(response.data)) {
        results.push(...response.data);
      } else if (response.data && typeof response.data === 'object') {
        if (Array.isArray(response.data.data)) results.push(...response.data.data);
        else results.push(response.data);
      }

      console.group(`%c✅ [Order Cancellation - Status Check API] RESPONSE (${response.status})`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Results Count:', results.length);
      console.log('Matched Executions:', results);
      console.groupEnd();

      return results;
    } catch (err: any) {
      console.group('%c❌ [Order Cancellation - Status Check API] ERROR', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      throw err;
    }
  },

  // Cancel Execution matching curl -X 'POST' /order/execution/cancel/{executionId} -H 'accept: application/json' -H 'Content-Type: application/json' -d '{"remarks": "..."}'
  cancelOrderExecution: async (
    executionId: number | string,
    remarks?: string
  ): Promise<{ success: boolean; message: string; data?: any; timestamp?: string }> => {
    const url = `/order/execution/cancel/${executionId}`;
    const resolvedRemarks = remarks?.trim() || 'Cancelled by operator';
    const payload = { remarks: resolvedRemarks };
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;
    const payloadStr = JSON.stringify(payload);

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;

    console.group(`%c🚀 [Cancel Order Execution API] REQUEST cURL [POST] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.log('Payload:', payload);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, payload, {
        headers: {
          accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });

      console.group(`%c✅ [Cancel Order Execution API] RESPONSE [POST] ${url}`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      return response.data;
    } catch (err: any) {
      console.group(`%c❌ [Cancel Order Execution API] ERROR [POST] ${url}`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      throw err;
    }
  },
};
