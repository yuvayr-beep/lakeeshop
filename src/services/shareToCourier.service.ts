import axiosInstance from '@/lib/axios';

export interface ShareToCourierConsolidationItem {
  courierServiceId: number;
  courierCode: string;
  courierName?: string;
  courierServiceName: string;
  shipMode: string;
  reshipType?: 0 | 1 | 2; // 0 = Regular, 1 = Normal Reship, 2 = Bulk Reship
  reshipCategory?: 'REGULAR' | 'RESHIP' | 'BULK_RESHIP';
  displayName?: string; // e.g. "Delhivery", "Delhivery Reship", "Delhivery Bulk Reship"
  isReship?: boolean;
  totalPacks?: number;
  totalOrders: number;
  totalQty?: number;
}

export type CourierConsolidationItem = ShareToCourierConsolidationItem;

export interface ShareToCourierNdjsonItem {
  packRefNo?: string | null;
  productName?: string | null;
  executionQty?: number | null;
  consigneeName?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  addressLine3?: string | null;
  addressLine4?: string | null;
  city?: string | null;
  pincode?: string | null;
  mobile?: string | null;
  alternateMobile?: string | null;
  weight?: number | null;
  totalWeight?: number | null;
  rate?: number | null;
  totalRate?: number | null;
  length?: number | null;
  breadth?: number | null;
  height?: number | null;
  courierName?: string | null;
  shipMode?: string | null;
  awbNumber?: string | null;
  orderRefNo?: string | null;
  clientName?: string | null;
  reshipType?: number | null;
}

export interface ShareToCourierFilterParams {
  shipMode?: string;
  fromDate?: string;
  toDate?: string;
  isReship?: boolean | null;
  reshipType?: 0 | 1 | 2 | null;
  r?: 0 | 1 | 2 | null;
  courierId?: number | null;
  courierServiceId?: number | number[] | string | null;
}

// Helper to log cURL command matching Swagger / direct lakeetech API and local Next.js proxy
const logCurlRequest = (
  method: string,
  endpoint: string,
  queryParams?: Record<string, any>,
  body?: any,
  acceptHeader = '*/*'
) => {
  if (typeof window === 'undefined') return;

  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';

  let queryString = '';
  if (queryParams && Object.keys(queryParams).length > 0) {
    const qs = Object.entries(queryParams)
      .filter(([_, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v)).replace(/%2C/g, ',')}`)
      .join('&');
    if (qs) {
      queryString = `?${qs}`;
    }
  }

  const swaggerUrl = `https://v2.lakeetech.com${endpoint}${queryString}`;
  const origin = window.location.origin;
  const proxyUrl = `${origin}/api/proxy${endpoint}${queryString}`;

  let bodyStr = '';
  if (body) {
    bodyStr = ` \\\n  -d '${typeof body === 'string' ? body : JSON.stringify(body, null, 2)}'`;
  }

  const swaggerCurl = `curl -X '${method}' \\\n  '${swaggerUrl}' \\\n  -H 'accept: ${acceptHeader}' \\\n  -H 'Authorization: Bearer ${token}'${
    body ? " \\\n  -H 'Content-Type: application/json'" : ''
  }${bodyStr}`;

  const proxyCurl = `curl -X '${method}' \\\n  '${proxyUrl}' \\\n  -H 'accept: ${acceptHeader}' \\\n  -H 'Authorization: Bearer ${token}'${
    body ? " \\\n  -H 'Content-Type: application/json'" : ''
  }${bodyStr}`;

  console.group(
    `%c🌐 [SHARE TO COURIER] cURL Request [${method}] ${endpoint}${queryString}`,
    'color: #3b82f6; font-weight: bold; font-size: 12px;'
  );
  console.log('%c📋 cURL Command (Swagger / Production):', 'color: #10b981; font-weight: bold;');
  console.log(swaggerCurl);
  console.log('%c🔗 Local Proxy URL:', 'color: #6366f1; font-weight: bold;');
  console.log(proxyCurl);
  if (queryParams && Object.keys(queryParams).length > 0) {
    console.log('%cQuery Parameters:', 'color: #8b5cf6; font-weight: bold;', queryParams);
  }
  if (body) {
    console.log('%cPayload Body:', 'color: #f59e0b; font-weight: bold;', body);
  }
  console.groupEnd();
};

const logCurlResponse = (method: string, endpoint: string, status: number, data: any) => {
  if (typeof window === 'undefined') return;
  console.group(
    `%c✅ [SHARE TO COURIER] Response [${status}] ${method} ${endpoint}`,
    'color: #10b981; font-weight: bold; font-size: 12px;'
  );
  console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', status);
  console.log('%cResponse Body / Data:', 'color: #0284c7; font-weight: bold;', data);
  console.groupEnd();
};

const logCurlError = (method: string, endpoint: string, error: any) => {
  if (typeof window === 'undefined') return;
  const status = error?.response?.status || 'ERR';
  const errData = error?.response?.data || error?.message;
  console.group(
    `%c❌ [SHARE TO COURIER] Error [${status}] ${method} ${endpoint}`,
    'color: #ef4444; font-weight: bold; font-size: 12px;'
  );
  console.log('%cStatus Code:', 'color: #ef4444; font-weight: bold;', status);
  console.log('%cError Details:', 'color: #ef4444; font-weight: bold;', errData);
  console.groupEnd();
};

export const shareToCourierService = {
  // 1. GET /order/execution/share_to_courier/summary (or /order/execution/share_to_courier/consolidation)
  getConsolidationList: async (
    filters: ShareToCourierFilterParams
  ): Promise<ShareToCourierConsolidationItem[]> => {
    const params: Record<string, any> = {};

    if (filters.shipMode && filters.shipMode !== 'ALL') {
      params.shipMode = filters.shipMode;
    }
    if (filters.fromDate) {
      params.fromDate = filters.fromDate;
    }
    if (filters.toDate) {
      params.toDate = filters.toDate;
    }
    if (filters.reshipType !== undefined && filters.reshipType !== null) {
      params.reshipType = filters.reshipType;
      params.r = filters.reshipType;
    } else if (filters.isReship !== undefined && filters.isReship !== null) {
      params.isReship = filters.isReship;
    }
    if (filters.courierId) {
      params.courierId = filters.courierId;
    }
    if (filters.courierServiceId) {
      params.courierServiceId = filters.courierServiceId;
    }

    const endpoint = '/order/execution/share_to_courier/summary';
    logCurlRequest('GET', endpoint, params, undefined, '*/*');

    try {
      let response: any;
      try {
        response = await axiosInstance.get(endpoint, {
          params,
          headers: {
            Accept: '*/*',
          },
        });
      } catch (firstErr: any) {
        if (firstErr?.response?.status === 404) {
          const fallbackEndpoint = '/order/execution/share_to_courier/consolidation';
          logCurlRequest('GET', fallbackEndpoint, params, undefined, '*/*');
          response = await axiosInstance.get(fallbackEndpoint, {
            params,
            headers: {
              Accept: '*/*',
            },
          });
        } else {
          throw firstErr;
        }
      }

      logCurlResponse('GET', endpoint, response.status, response.data);

      if (Array.isArray(response.data)) {
        return response.data;
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        return response.data.data;
      }
      return [];
    } catch (err: any) {
      logCurlError('GET', endpoint, err);
      throw err;
    }
  },

  // 2. GET /order/execution/share_to_courier?format=excel (Single, Multi-Select, or Global All)
  downloadExcelReport: async (
    filters: ShareToCourierFilterParams,
    courierServiceId?: number | number[] | string,
    reshipType?: 0 | 1 | 2 | number | null,
    itemInfo?: Partial<ShareToCourierConsolidationItem>
  ): Promise<void> => {
    const params: Record<string, any> = {
      format: 'excel',
    };

    if (courierServiceId !== undefined && courierServiceId !== null && courierServiceId !== '') {
      let isMultiple = false;
      let ids: (number | string)[] = [];

      if (Array.isArray(courierServiceId)) {
        ids = courierServiceId;
        isMultiple = ids.length > 1;
      } else if (typeof courierServiceId === 'string' && courierServiceId.includes(',')) {
        ids = courierServiceId.split(',').map((s) => s.trim()).filter(Boolean);
        isMultiple = ids.length > 1;
      } else {
        ids = [courierServiceId];
        isMultiple = false;
      }

      if (isMultiple) {
        const val = ids.join(',');
        params.courierServiceIds = val;
        params.courierServiceId = val;
      } else if (ids.length === 1) {
        const val = ids[0];
        params.courierServiceId = val;
      }
    }

    if (filters.shipMode && filters.shipMode !== 'ALL') {
      params.shipMode = filters.shipMode;
    }
    if (filters.fromDate) {
      params.fromDate = filters.fromDate;
    }
    if (filters.toDate) {
      params.toDate = filters.toDate;
    }

    const effectiveReshipType =
      reshipType !== undefined && reshipType !== null
        ? reshipType
        : filters.reshipType !== undefined && filters.reshipType !== null
        ? filters.reshipType
        : null;

    if (effectiveReshipType !== null) {
      params.reshipType = effectiveReshipType;
      params.r = effectiveReshipType;
    } else if (filters.isReship !== undefined && filters.isReship !== null) {
      params.isReship = filters.isReship;
    }

    const endpoint = '/order/execution/share_to_courier';
    logCurlRequest('GET', endpoint, params, undefined, '*/*');

    try {
      const response = await axiosInstance.get(endpoint, {
        params,
        paramsSerializer: (p) => {
          return Object.entries(p)
            .filter(([_, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v)).replace(/%2C/g, ',')}`)
            .join('&');
        },
        responseType: 'blob',
        headers: {
          Accept: '*/*',
        },
      });

      let filename = '';
      const disposition = response.headers ? (response.headers['content-disposition'] || response.headers['Content-Disposition']) : null;
      if (disposition && disposition.includes('filename=')) {
        const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
        if (matches && matches[1]) {
          filename = matches[1].replace(/['"]/g, '').trim();
        }
      }

      if (!filename) {
        const courierLabel =
          itemInfo?.courierName ||
          itemInfo?.courierCode ||
          (courierServiceId
            ? `Courier_${Array.isArray(courierServiceId) ? courierServiceId.join('_') : courierServiceId}`
            : 'All');
        const reshipSuffix =
          effectiveReshipType === 2
            ? '_Bulk_Reship'
            : effectiveReshipType === 1
            ? '_Reship'
            : effectiveReshipType === 0
            ? ''
            : '';
        const modeSuffix = params.shipMode ? `_${params.shipMode}` : '';
        filename = `Share_to_${courierLabel}${reshipSuffix}${modeSuffix}.xlsx`;
      }

      const blobSize = response.data?.size ? `${(response.data.size / 1024).toFixed(2)} KB` : 'Unknown size';
      logCurlResponse('GET', endpoint, response.status, {
        filename,
        fileSize: blobSize,
        contentType: response.data?.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        courierServiceId: courierServiceId ?? 'ALL',
        reshipType: effectiveReshipType,
      });

      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err: any) {
      logCurlError('GET', endpoint, err);

      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          if (json?.message) {
            throw new Error(json.message);
          }
        } catch (parseErr: any) {
          if (parseErr.message && !parseErr.message.includes('JSON')) {
            throw parseErr;
          }
        }
      }
      throw err;
    }
  },

  // 3. GET /order/execution/share_to_courier?format=NDJSON&courierServiceId={courierServiceId} (Individual View)
  getIndividualNdjsonView: async (
    courierServiceId: number,
    filters: ShareToCourierFilterParams,
    reshipType?: 0 | 1 | 2 | number | null
  ): Promise<ShareToCourierNdjsonItem[]> => {
    const params: Record<string, any> = {
      format: 'NDJSON',
      courierServiceId,
      courierId: courierServiceId,
    };

    if (filters.shipMode && filters.shipMode !== 'ALL') {
      params.shipMode = filters.shipMode;
    }
    if (filters.fromDate) {
      params.fromDate = filters.fromDate;
    }
    if (filters.toDate) {
      params.toDate = filters.toDate;
    }

    const effectiveReshipType =
      reshipType !== undefined && reshipType !== null
        ? reshipType
        : filters.reshipType !== undefined && filters.reshipType !== null
        ? filters.reshipType
        : null;

    if (effectiveReshipType !== null) {
      params.reshipType = effectiveReshipType;
      params.r = effectiveReshipType;
    } else if (filters.isReship !== undefined && filters.isReship !== null) {
      params.isReship = filters.isReship;
    }

    const endpoint = '/order/execution/share_to_courier';
    logCurlRequest('GET', endpoint, params, undefined, '*/*');

    try {
      const response = await axiosInstance.get(endpoint, {
        params,
        responseType: 'text',
        headers: {
          Accept: '*/*',
        },
      });

      const items: ShareToCourierNdjsonItem[] = [];

      if (typeof response.data === 'string') {
        const lines = response.data.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line.trim());
            if (parsed && typeof parsed === 'object') {
              items.push(parsed);
            }
          } catch (e) {
            console.warn('NDJSON parsing warning line:', line, e);
          }
        }
      } else if (Array.isArray(response.data)) {
        items.push(...response.data);
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        items.push(...response.data.data);
      }

      logCurlResponse('GET', endpoint, response.status, {
        count: items.length,
        itemsPreview: items.slice(0, 3),
      });

      return items;
    } catch (err: any) {
      logCurlError('GET', endpoint, err);
      throw err;
    }
  },
};
