import axiosInstance from '@/lib/axios';

export interface CourierAssignmentBatchItem {
  clientName: string;
  orderDate: string;
  orderBatchNo: string;
  orderBatchId: number;
  totalOrderCount: number;
  pendingCourierAssigned: number;
}

export interface CourierAssignmentBatchQueryParams {
  clientIds?: string | number | (string | number)[];
}

export interface CourierAssignSubmitPayload {
  batchIds: number[];
}

export interface CourierUploadBatchMeta {
  id: number;
  batchNo: string;
  totalRecords: number;
  passedCount: number;
  failedCount: number;
  status: string;
  createdBy?: number;
  updatedBy?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CourierUploadDetailItem {
  id: number;
  uploadBatchId: number;
  packRefNo: string;
  courierCode: string;
  shipmodeName: string;
  awbNo?: string;
  status: string;
  errorMessage?: string | null;
  executionId: number;
  courierServiceId?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CourierUploadResponseData {
  batch: CourierUploadBatchMeta;
  details: CourierUploadDetailItem[];
}

export interface CourierAssignmentItemReason {
  status: 'SUCCESS' | 'FAILED' | string;
  pincode?: string;
  shipMode?: string;
  chargeableWeightKg?: number;
  totalQuantity?: number;
  selectedService?: {
    serviceId?: number;
    serviceCode?: string;
    serviceName?: string;
    priorityType?: string;
    sequenceNumber?: number | null;
    rateCardPrice?: number | null;
    todayAssignedCount?: number;
    maxAssignPerDay?: number | null;
  } | null;
  skippedPrecedingSequenceCouriers?: any[];
  failureMessage?: string | null;
  splitRecommended?: boolean | null;
  splitPromptMessage?: string | null;
  suggestedSplits?: any;
  surfaceRecommended?: boolean | null;
  surfacePromptMessage?: string | null;
  suggestedCouriers?: any;
}

export interface CourierAssignmentExecutionResult {
  executionId: number;
  courierId?: number | null;
  courierCode?: string | null;
  shipMode?: string | null;
  reason?: CourierAssignmentItemReason | any;
  success: boolean;
}

export interface AddServiceablePincodePayload {
  courierServiceId: number;
  pincode: string;
  codAvailable: boolean;
  prepaidAvailable: boolean;
  expectedDeliveryDays: number;
  active: boolean;
}

export interface CourierPartnerOption {
  id: number;
  courierCode: string;
  courierName: string;
  logoUrl?: string;
}

export interface CourierServiceOption {
  id: number;
  courierId: number;
  serviceCode: string;
  serviceName: string;
  serviceType: string;
  courierName?: string;
  courierCode?: string;
}

// Helper to parse NDJSON or JSON safely
const parseNdjsonOrJson = (raw: any): any[] => {
  if (!raw) return [];

  // 1. If it's already an array
  if (Array.isArray(raw)) return raw;

  // 2. If it's already an object with an array property
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
    return [raw];
  }

  // 3. If it's a string (could be JSON string or NDJSON text)
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Attempt 1: Try parsing the whole string as standard JSON first
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.data)) return parsed.data;
        if (Array.isArray(parsed.content)) return parsed.content;
        if (Array.isArray(parsed.items)) return parsed.items;
        return [parsed];
      }
    } catch {
      // Entire string is not a single valid JSON (e.g. true NDJSON with multiple lines)
    }

    // Attempt 2: Fallback to NDJSON line-by-line parsing
    const list: any[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const lineTrim = line.trim();
      if (lineTrim) {
        try {
          const item = JSON.parse(lineTrim);
          if (Array.isArray(item)) {
            list.push(...item);
          } else if (item && typeof item === 'object' && Array.isArray(item.data)) {
            list.push(...item.data);
          } else {
            list.push(item);
          }
        } catch {
          // Ignore invalid line
        }
      }
    });
    return list;
  }

  return [];
};

export const courierAssignmentService = {
  // 1. GET /order/execution/courier-assignment/batch (supports clientIds multiselect)
  getCourierAssignmentBatches: async (
    params?: CourierAssignmentBatchQueryParams
  ): Promise<CourierAssignmentBatchItem[]> => {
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
    }

    // Logging cURL command
    const qs = Object.entries(queryParams)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v)).replace(/%2C/g, ',')}`)
      .join('&');
    const endpointUrl = `/order/execution/courier-assignment/batch${qs ? `?${qs}` : ''}`;

    console.log('====================================');
    console.log(`[API REQUEST] GET ${endpointUrl}`);
    console.log('cURL command:');
    console.log(
      `curl -X 'GET' \\\n  'https://v2.lakeetech.com${endpointUrl}' \\\n  -H 'accept: application/json' \\\n  -H 'Authorization: Bearer YOUR_TOKEN_HERE'`
    );
    console.log('====================================');

    const response = await axiosInstance.get('/order/execution/courier-assignment/batch', {
      params: queryParams,
      paramsSerializer: (p) => {
        return Object.entries(p)
          .filter(([_, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v)).replace(/%2C/g, ',')}`)
          .join('&');
      },
      headers: {
        Accept: 'application/json, application/x-ndjson, */*',
      },
    });

    console.log('📦 [Courier Assignment API Raw Response]:', response.data);
    const parsed = parseNdjsonOrJson(response.data);
    console.log('📦 [Courier Assignment API Parsed Batches]:', parsed);
    return parsed;
  },

  // 2. POST /order/execution/courier-assignment/batch
  submitCourierAssignmentBatch: async (payload: CourierAssignSubmitPayload): Promise<any> => {
    const url = '/order/execution/courier-assignment/batch';
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeaderSwagger = token ? " \\\n  -H 'Authorization: Bearer " + token + "'" : " \\\n  -H 'Authorization: Bearer YOUR_ACCESS_TOKEN'";
    const payloadStr = JSON.stringify(payload);

    const swaggerCurl = "curl -X 'POST' \\\n  'https://v2.lakeetech.com" + url + "' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'" + authHeaderSwagger + " \\\n  -d '" + payloadStr + "'";
    const localCurl = "curl -X 'POST' \\\n  '" + origin + "/api/proxy" + url + "' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'" + authHeaderSwagger + " \\\n  -d '" + payloadStr + "'";

    console.group('%c🚚 [Assign Courier] REQUEST cURL & Details', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.log('Payload:', payload);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, payload, {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        timeout: 600000, // 10 minutes timeout for evaluating large courier assignment batches
      });

      console.group('%c✅ [Assign Courier] RESPONSE (' + response.status + ' ' + (response.statusText || 'OK') + ')', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status:', response.status, response.statusText);
      console.log('Headers:', response.headers);
      console.log('Data:', response.data);
      console.groupEnd();

      return response.data;
    } catch (err: any) {
      console.group('%c❌ [Assign Courier] ERROR RESPONSE', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status, err?.response?.statusText);
      console.error('Error Response Data:', err?.response?.data);
      console.error('Full Error Object:', err);
      console.groupEnd();
      throw err;
    }
  },

  // 3. GET /order/dashboard/details/excel?metricType=pendingCourierAssign
  downloadPendingCourierAssignExcel: async (): Promise<void> => {
    const url = '/order/dashboard/details/excel?metricType=pendingCourierAssign';

    const response = await axiosInstance.get(url, {
      responseType: 'blob',
      headers: {
        accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
      timeout: 300000,
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', `Pending_Courier_Assignment_${Date.now()}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },

  // 4. GET /order/execution/courier-assignment/template (Download Excel Template)
  downloadCourierAssignTemplate: async (): Promise<void> => {
    const url = '/order/execution/courier-assignment/template';

    const response = await axiosInstance.get(url, {
      responseType: 'blob',
      headers: {
        accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
      timeout: 300000,
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', `courier_assign_template.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },

  // 5. POST /order/execution/courier-assignment/upload (Upload Excel File)
  uploadCourierAssignExcel: async (file: File): Promise<any> => {
    const url = '/order/execution/courier-assignment/upload';
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post(url, formData, {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'multipart/form-data',
      },
      timeout: 600000,
    });

    return response.data;
  },

  // 6. GET /order/execution/courier-assignment/upload-batch/{batchId} (Fetch batch validation status & details)
  getUploadBatchDetails: async (batchId: number): Promise<any> => {
    const url = `/order/execution/courier-assignment/upload-batch/${batchId}`;
    const response = await axiosInstance.get(url, {
      headers: { Accept: 'application/json' },
    });

    return response.data;
  },

  // 7. POST /order/execution/courier-assignment/upload-batch/{batchId}/submit (Complete Final Courier Assignment)
  submitUploadBatchFinal: async (batchId: number): Promise<any> => {
    const url = `/order/execution/courier-assignment/upload-batch/${batchId}/submit`;
    const response = await axiosInstance.post(url, '', {
      headers: { Accept: 'application/json' },
      timeout: 600000,
    });

    return response.data;
  },

  // 8. GET Courier Partners and All Services (for "Add Serviceable Pincode" selection)
  getAllCouriersAndServices: async (): Promise<{
    couriers: CourierPartnerOption[];
    services: CourierServiceOption[];
  }> => {
    let couriers: CourierPartnerOption[] = [];
    try {
      const res = await axiosInstance.get('/courier', {
        headers: { Accept: 'application/x-ndjson, application/json' },
      });
      couriers = parseNdjsonOrJson(res.data);
    } catch (e) {
      console.warn('Failed to fetch courier partners:', e);
    }

    let services: CourierServiceOption[] = [];
    try {
      const res = await axiosInstance.get('/courier/services', {
        headers: { Accept: 'application/x-ndjson, application/json' },
      });
      services = parseNdjsonOrJson(res.data);
    } catch (e) {
      console.warn('Failed to fetch /courier/services, falling back to per-courier:', e);
    }

    // Fallback if /courier/services returned empty
    if (services.length === 0 && couriers.length > 0) {
      try {
        const perCourier = await Promise.all(
          couriers.map(async (c) => {
            try {
              const res = await axiosInstance.get(`/courier/services/courier/${c.id}`, {
                headers: { Accept: 'application/x-ndjson, application/json' },
              });
              const svcs = parseNdjsonOrJson(res.data);
              return svcs.map((s: any) => ({
                ...s,
                courierId: c.id,
                courierName: c.courierName,
                courierCode: c.courierCode,
              }));
            } catch {
              return [];
            }
          })
        );
        services = perCourier.flat();
      } catch (e) {
        console.warn('Failed to fetch per-courier services:', e);
      }
    } else if (services.length > 0 && couriers.length > 0) {
      // Map courier details to services
      const courierMap = new Map<number, CourierPartnerOption>();
      couriers.forEach((c) => courierMap.set(c.id, c));
      services = services.map((s) => {
        const c = courierMap.get(s.courierId);
        return {
          ...s,
          courierName: c?.courierName || s.courierName,
          courierCode: c?.courierCode || s.courierCode,
        };
      });
    }

    return { couriers, services };
  },

  // 9. POST /courier/serviceable-pincodes (Add Serviceable Pincode)
  addServiceablePincode: async (payload: AddServiceablePincodePayload): Promise<any> => {
    const url = '/courier/serviceable-pincodes';
    const response = await axiosInstance.post(url, payload, {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        timeout: 600000, // 10 minutes timeout for evaluating large courier assignment batches
    });
    return response.data;
  },
};
