import axiosInstance from '@/lib/axios';

export type ReleaseCourierIdentifierType = 'PACK_REF' | 'AWB';

export interface ReleaseCourierPayload {
  values: string;
  identifierType: ReleaseCourierIdentifierType;
  changePackRefNo?: boolean;
}

export interface ReleaseCourierItemResult {
  value: string;
  success: boolean;
  message?: string;
  error?: string;
}

export interface ReleaseCourierBatchResult {
  totalRequested: number;
  successCount: number;
  failureCount: number;
  items: ReleaseCourierItemResult[];
}

export interface ReleaseCourierApiResponse {
  success: boolean;
  message: string;
  data?: any;
  timestamp: string;
}

const logReleaseCourierCurl = (endpoint: string, payload: any) => {
  if (typeof window === 'undefined') return;
  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';
  const origin = window.location.origin;
  const swaggerUrl = `https://v2.lakeetech.com${endpoint}`;
  const proxyUrl = `${origin}/api/proxy${endpoint}`;
  const payloadStr = JSON.stringify(payload, null, 2);

  const swaggerCurl = `curl -X 'POST' \\\n  '${swaggerUrl}' \\\n  -H 'accept: application/json' \\\n  -H 'Authorization: Bearer ${token}' \\\n  -H 'Content-Type: application/json' \\\n  -d '${payloadStr}'`;
  const proxyCurl = `curl -X 'POST' \\\n  '${proxyUrl}' \\\n  -H 'accept: application/json' \\\n  -H 'Authorization: Bearer ${token}' \\\n  -H 'Content-Type: application/json' \\\n  -d '${payloadStr}'`;

  console.groupCollapsed(`%c🚀 [Release Courier API] POST ${endpoint}`, 'color: #3b82f6; font-weight: bold;');
  console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
  console.log(swaggerCurl);
  console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
  console.log(proxyCurl);
  console.log('Payload:', payload);
  console.groupEnd();
};

export const releaseCourierService = {
  // 1. POST /order/execution/release-courier (Eligible: COURIER_ASSIGNED 4, AWB_ASSIGNED 5)
  releaseCourier: async (
    payload: ReleaseCourierPayload
  ): Promise<ReleaseCourierApiResponse> => {
    const endpoint = '/order/execution/release-courier';
    const body = {
      values: payload.values.trim(),
      identifierType: payload.identifierType,
      changePackRefNo: payload.changePackRefNo !== undefined ? payload.changePackRefNo : true,
    };
    logReleaseCourierCurl(endpoint, body);
    try {
      const response = await axiosInstance.post(endpoint, body);
      console.groupCollapsed(`%c✅ [Release Courier API] SUCCESS ${endpoint}`, 'color: #10b981; font-weight: bold;');
      console.log('Response:', response.data);
      console.groupEnd();
      return response.data;
    } catch (err: any) {
      const errorMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (err?.response?.status ? `HTTP ${err.response.status}: ${err.response.statusText || 'Error'}` : null) ||
        err?.message ||
        'Release courier failed';
      console.groupCollapsed(`%c❌ [Release Courier API] ERROR ${endpoint}`, 'color: #ef4444; font-weight: bold;');
      console.warn('Error detail:', errorMsg, err?.response?.data);
      console.groupEnd();
      throw err;
    }
  },

  // 2. POST /order/execution/release-courier/escalated (Eligible: COURIER_ASSIGNED 4, AWB_ASSIGNED 5, INVOICE_PRINTED 6)
  releaseCourierEscalated: async (
    payload: ReleaseCourierPayload
  ): Promise<ReleaseCourierApiResponse> => {
    const endpoint = '/order/execution/release-courier/escalated';
    const body = {
      values: payload.values.trim(),
      identifierType: payload.identifierType,
      changePackRefNo: payload.changePackRefNo !== undefined ? payload.changePackRefNo : true,
    };
    logReleaseCourierCurl(endpoint, body);
    try {
      const response = await axiosInstance.post(endpoint, body);
      console.groupCollapsed(`%c✅ [Release Courier Escalated API] SUCCESS ${endpoint}`, 'color: #10b981; font-weight: bold;');
      console.log('Response:', response.data);
      console.groupEnd();
      return response.data;
    } catch (err: any) {
      const errorMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (err?.response?.status ? `HTTP ${err.response.status}: ${err.response.statusText || 'Error'}` : null) ||
        err?.message ||
        'Release courier escalated failed';
      console.groupCollapsed(`%c❌ [Release Courier Escalated API] ERROR ${endpoint}`, 'color: #ef4444; font-weight: bold;');
      console.warn('Error detail:', errorMsg, err?.response?.data);
      console.groupEnd();
      throw err;
    }
  },
};
