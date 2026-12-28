import axiosInstance from '@/lib/axios';

export interface OrderLookupDetails {
  execution_id: number;
  child_order_id: number;
  parent_order_id: number;
  po_number?: string | null;
  execution_ref_no?: string | null;
  order_processed_date?: string | null;
  execution_created_at?: string | null;
  order_ref_no?: string | null;
  order_date?: string | null;
  pack_ref_no?: string | null;
  pack_status?: string | null;
  client_order_no?: string | null;
  is_alternate?: string | null;
  client_name?: string | null;
  is_preorder?: string | null;
  is_split?: string | null;

  person_to_deliver?: string | null;
  mobile?: string | null;
  email?: string | null;

  shipment_address_line1?: string | null;
  shipment_address_line2?: string | null;
  shipment_address_line3?: string | null;
  shipment_address_line4?: string | null;
  zip?: string | null;
  city?: string | null;
  state?: string | null;

  product_name?: string | null;
  order_qty?: number | null;
  pack_qty?: number | null;
  product_brand?: string | null;
  product_code?: string | null;
  client_product_code?: string | null;

  courier_name?: string | null;
  ship_mode?: string | null;
  courier_awb_no?: string | null;
  [key: string]: any;
}

export interface SingleCourierAssignItem {
  executionId: number;
  courierServiceId: number;
  courierCode?: string;
  shipMode: string;
  awbNo?: string;
}

export interface CourierServiceItem {
  id: number;
  courierId: number;
  serviceCode: string;
  serviceName: string;
  serviceType: string;
  status: boolean;
  description?: string;
  attributes?: any;
  sequenceNumber?: number | null;
  priorityType?: string | null;
  maxAssignPerDay?: number | null;
  minWeight?: number | null;
  maxWeight?: number | null;
  [key: string]: any;
}

// ---------------------------------------------------------------------------
// cURL LOGGING HELPERS
// ---------------------------------------------------------------------------
const getAuthToken = (): string => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('accessToken') || '';
  }
  return '';
};

const getOrigin = (): string => {
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
};

const logCurlRequest = (
  tag: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  endpoint: string,
  headers: Record<string, string>,
  body?: any
) => {
  const token = getAuthToken();
  const origin = getOrigin();

  let headerLines = '';
  Object.entries(headers).forEach(([k, v]) => {
    headerLines += ` \\\n  -H '${k}: ${v}'`;
  });
  if (token) {
    headerLines += ` \\\n  -H 'Authorization: Bearer ${token}'`;
  } else {
    headerLines += ` \\\n  -H 'Authorization: Bearer <YOUR_ACCESS_TOKEN>'`;
  }

  let bodyLine = '';
  if (body !== undefined && body !== null && method !== 'GET') {
    const jsonStr = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
    bodyLine = ` \\\n  -d '${jsonStr}'`;
  }

  const swaggerCurl = `curl -X '${method}' \\\n  'https://v2.lakeetech.com${endpoint}'${headerLines}${bodyLine}`;
  const localCurl = `curl -X '${method}' \\\n  '${origin}/api/proxy${endpoint}'${headerLines}${bodyLine}`;

  console.group(
    `%c🚀 [${tag}] REQUEST cURL & Details`,
    'color: #f59e0b; font-weight: bold; font-size: 13px;'
  );
  console.log(
    '%cDirect Backend cURL (Swagger / Production):',
    'color: #2563eb; font-weight: bold;'
  );
  console.log(swaggerCurl);
  console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
  console.log(localCurl);
  if (body !== undefined && body !== null) {
    console.log('%cPayload:', 'color: #10b981; font-weight: bold;', body);
  }
  console.groupEnd();
};

const logCurlResponse = (tag: string, status: number | string, data: any) => {
  console.group(
    `%c✅ [${tag}] RESPONSE (${status})`,
    'color: #10b981; font-weight: bold; font-size: 13px;'
  );
  console.log('Status Code:', status);
  console.log('Response Data:', data);
  console.groupEnd();
};

const logCurlError = (tag: string, err: any) => {
  console.group(
    `%c❌ [${tag}] ERROR RESPONSE`,
    'color: #ef4444; font-weight: bold; font-size: 13px;'
  );
  console.error('Status:', err?.response?.status, err?.response?.statusText);
  console.error('Error Response Data:', err?.response?.data);
  console.error('Full Error Object:', err);
  console.groupEnd();
};

export const manualCourierAssignService = {
  // 1. GET /order/execution/lookup-details?identifier=...
  getOrderLookupDetails: async (identifier: string): Promise<OrderLookupDetails | null> => {
    const url = `/order/execution/lookup-details?identifier=${encodeURIComponent(identifier)}`;
    const headers = { Accept: '*/*' };
    logCurlRequest('Order Lookup Details', 'GET', url, headers);

    try {
      const response = await axiosInstance.get(url, { headers });
      logCurlResponse('Order Lookup Details', response.status, response.data);

      if (response.data?.data) {
        return response.data.data;
      }
      if (response.data && typeof response.data === 'object' && response.data.execution_id) {
        return response.data;
      }
      return null;
    } catch (err: any) {
      logCurlError('Order Lookup Details', err);
      throw err;
    }
  },

  // 2. POST /order/execution/courier-assignment/single
  submitSingleCourierAssignment: async (payload: SingleCourierAssignItem[]): Promise<any> => {
    const url = '/order/execution/courier-assignment/single';
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    logCurlRequest('Single Courier Assignment', 'POST', url, headers, payload);

    try {
      const response = await axiosInstance.post(url, payload, { headers });
      logCurlResponse('Single Courier Assignment', response.status, response.data);
      return response.data;
    } catch (err: any) {
      logCurlError('Single Courier Assignment', err);
      throw err;
    }
  },

  // 3. GET /courier/services?status=all (List all courier services: active and blocked)
  getCourierServices: async (status: string = 'all'): Promise<CourierServiceItem[]> => {
    const url = `/courier/services?status=${encodeURIComponent(status)}`;
    const headers = { Accept: 'application/x-ndjson, application/json, text/plain, */*' };
    logCurlRequest('Courier Services List', 'GET', url, headers);

    try {
      const response = await axiosInstance.get(url, {
        responseType: 'text',
        headers,
      });
      const raw = response.data;
      let parsed: CourierServiceItem[] = [];
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        try {
          const direct = JSON.parse(trimmed);
          if (Array.isArray(direct)) {
            parsed = direct;
          } else if (direct && typeof direct === 'object') {
            if (Array.isArray(direct.data)) parsed = direct.data;
            else parsed = [direct];
          }
        } catch {
          // NDJSON fallback line-by-line
          trimmed.split(/\r?\n/).forEach((line) => {
            const l = line.trim();
            if (l) {
              try {
                const item = JSON.parse(l);
                if (Array.isArray(item)) parsed.push(...item);
                else if (item && typeof item === 'object') {
                  if (Array.isArray(item.data)) parsed.push(...item.data);
                  else parsed.push(item);
                }
              } catch (e) {}
            }
          });
        }
      } else if (Array.isArray(raw)) {
        parsed = raw;
      } else if (raw?.data && Array.isArray(raw.data)) {
        parsed = raw.data;
      }
      logCurlResponse('Courier Services List', response.status, parsed);
      return parsed;
    } catch (err) {
      logCurlError('Courier Services List', err);
      return [];
    }
  },

  // 3. GET /courier?status=all (List all courier partners: both active and blocked)
  getCourierPartners: async (): Promise<any[]> => {
    const url = '/courier';
    const headers = { Accept: 'application/x-ndjson, application/json, text/plain, */*' };
    logCurlRequest('Courier Partners List', 'GET', `${url}?status=all`, headers);

    try {
      const response = await axiosInstance.get(url, {
        params: { status: 'all' },
        responseType: 'text',
        headers,
      });
      const raw = response.data;
      let parsed: any[] = [];
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        try {
          const direct = JSON.parse(trimmed);
          if (Array.isArray(direct)) {
            parsed = direct;
          } else if (direct && typeof direct === 'object') {
            if (Array.isArray(direct.data)) parsed = direct.data;
            else parsed = [direct];
          }
        } catch {
          // NDJSON fallback line-by-line
          trimmed.split(/\r?\n/).forEach((line) => {
            const l = line.trim();
            if (l) {
              try {
                const item = JSON.parse(l);
                if (Array.isArray(item)) parsed.push(...item);
                else if (item && typeof item === 'object') {
                  if (Array.isArray(item.data)) parsed.push(...item.data);
                  else parsed.push(item);
                }
              } catch (e) {}
            }
          });
        }
      } else if (Array.isArray(raw)) {
        parsed = raw;
      } else if (raw?.data && Array.isArray(raw.data)) {
        parsed = raw.data;
      }
      logCurlResponse('Courier Partners List', response.status, parsed);
      return parsed;
    } catch (err) {
      logCurlError('Courier Partners List', err);
      return [];
    }
  },

  // 4. GET /courier/services/courier/{courierId} (List services/shipModes)
  getCourierServicesByPartnerId: async (courierId: number): Promise<any[]> => {
    const url = `/courier/services/courier/${courierId}`;
    const headers = { Accept: 'application/x-ndjson, application/json' };
    logCurlRequest('Courier Services By Partner ID', 'GET', url, headers);

    try {
      const response = await axiosInstance.get(url, {
        responseType: 'text',
        headers,
      });
      const raw = response.data;
      let parsed: any[] = [];
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (trimmed) {
          try {
            const direct = JSON.parse(trimmed);
            if (Array.isArray(direct)) {
              parsed = direct;
            } else if (direct && typeof direct === 'object') {
              if (Array.isArray(direct.data)) parsed = direct.data;
              else parsed = [direct];
            }
          } catch {
            // NDJSON fallback line-by-line
            trimmed.split(/\r?\n/).forEach((line) => {
              const l = line.trim();
              if (l) {
                try {
                  const item = JSON.parse(l);
                  if (Array.isArray(item)) parsed.push(...item);
                  else if (item && typeof item === 'object') {
                    if (Array.isArray(item.data)) parsed.push(...item.data);
                    else parsed.push(item);
                  }
                } catch (e) {}
              }
            });
          }
        }
      } else if (Array.isArray(raw)) {
        parsed = raw;
      } else if (raw?.data && Array.isArray(raw.data)) {
        parsed = raw.data;
      }
      logCurlResponse('Courier Services By Partner ID', response.status, parsed);
      return parsed;
    } catch (err) {
      logCurlError('Courier Services By Partner ID', err);
      return [];
    }
  },

  // 5. GET /courier/serviceable-pincodes?pincode={pincode}&offset=0 (NDJSON)
  getServiceableCouriersByPincode: async (pincode: string): Promise<any[]> => {
    const url = `/courier/serviceable-pincodes?pincode=${encodeURIComponent(pincode)}&offset=0`;
    const headers = { Accept: 'application/x-ndjson, text/plain, */*' };
    logCurlRequest('Serviceable Couriers By Pincode', 'GET', url, headers);

    try {
      const response = await axiosInstance.get(url, {
        responseType: 'text',
        headers,
      });

      const raw = response.data;
      const parsed: any[] = [];
      if (typeof raw === 'string') {
        raw.split(/\r?\n/).forEach((line) => {
          const trimmed = line.trim();
          if (trimmed) {
            try {
              parsed.push(JSON.parse(trimmed));
            } catch (e) {}
          }
        });
      } else if (Array.isArray(raw)) {
        parsed.push(...raw);
      }

      logCurlResponse('Serviceable Couriers By Pincode', response.status, parsed);
      return parsed;
    } catch (err) {
      logCurlError('Serviceable Couriers By Pincode', err);
      return [];
    }
  },

  // 6. GET /prod/products/{sku} (Fetch product details by SKU / productCode)
  getProductBySku: async (sku: string): Promise<any> => {
    const cleanSku = sku.trim();
    const url = `/prod/products/${encodeURIComponent(cleanSku)}`;
    const headers = { Accept: 'application/json' };
    logCurlRequest('Product Details by SKU', 'GET', url, headers);

    try {
      const response = await axiosInstance.get(url, { headers });
      logCurlResponse('Product Details by SKU', response.status, response.data);
      if (response.data && response.data.data) {
        return response.data.data;
      }
      return response.data;
    } catch (err) {
      logCurlError('Product Details by SKU', err);
      return null;
    }
  },
};
