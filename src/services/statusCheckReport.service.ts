import axiosInstance from '@/lib/axios';
import { permissionService } from '@/services/permission.service';
import { getMediaViewUrl } from '@/services/mediaApi';

export interface OrderTimelineItem {
  id: number;
  status?: boolean | number;
  executionStatus?: number;
  remarks?: string | null;
  actionType?: number;
  actionName?: string;
  statusName?: string;
  parentOrderId?: number;
  childOrderId?: number;
  executionId?: number;
  packRefNo?: string | null;
  reversePickupRefNo?: string | null;
  executionType?: number;
  awbNumber?: string | null;
  courierId?: number | null;
  courierServiceId?: number | null;
  shipMode?: string | null;
  reason?: string | null;
  actionSource?: string | null;
  courierAssignBatchNo?: string | null;
  actionTime?: string | null;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
  updatedBy?: number;
  updatedByName?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ParentOrderDetails {
  id: number;
  clientId?: number | null;
  businessUnitId?: number | null;
  customerFirstName?: string | null;
  customerLastName?: string | null;
  mobile?: string | null;
  alternateMobile?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  addressLine3?: string | null;
  addressLine4?: string | null;
  landmark?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  [key: string]: any;
}

export interface SplitChildOrderSummary {
  childOrderId: number;
  childOrderRefNo: string;
  executionId?: number | null;
  executionRefNo?: string | null;
  awbNumber?: string | null;
  statusName?: string | null;
}

export interface StatusCheckReportDetails {
  matchedValue?: string | null;
  matchedField?: string | null;
  clientId?: number | null;
  clientName?: string | null;
  resolvedClientName?: string | null;
  businessUnitName?: string | null;
  clientOrderNo?: string | null;
  orderRefNo?: string | null;
  orderDate?: string | null;
  poNumber?: string | null;
  customerFirstName?: string | null;
  customerLastName?: string | null;
  mobile?: string | null;
  alternateMobile?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  addressLine3?: string | null;
  addressLine4?: string | null;
  landmark?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  parentOrderId?: number | null;
  parent_order_id?: number | null;
  childOrderId?: number | string | null;
  childOrderRefNo?: string | null;
  productId?: number | string | null;
  productCode?: string | null;
  productName?: string | null;
  clientProductCode?: string | null;
  clientProductName?: string | null;
  productImageUrl?: string | null;
  productImages?: string[];
  productCostPrice?: number | null;
  productMrp?: number | null;
  quantity?: number | null;
  isSplit?: boolean | null;
  splitCount?: number | null;
  splitChildOrders?: SplitChildOrderSummary[];
  totalAmount?: number | null;
  isExternal?: boolean | null;
  executionId?: number | null;
  executionType?: number | null;
  executionRefNo?: string | null;
  packRefNo?: string | null;
  isExternalFulfillment?: boolean | null;
  externalFulfillmentType?: string | null;
  alternateProductName?: string | null;
  executionQty?: number | null;
  courierName?: string | null;
  awbNumber?: string | null;
  shipMode?: string | null;
  courierAssignDate?: string | null;
  awbAssignDate?: string | null;
  outscanDate?: string | null;
  deliveryDate?: string | null;
  executionStatus?: number | null;
  executionStatusName?: string | null;
  isPreorder?: boolean | null;
  preorderDate?: string | null;
  reshipReason?: string | null;
  remarks?: string | null;
  isHold?: boolean | null;
  holdReason?: string | null;
  createdBy?: number | null;
  createdByName?: string | null;
  updatedBy?: number | null;
  updatedByName?: string | null;
  lastUpdatedBy?: number | null;
  lastUpdatedByName?: string | null;
  lastProcessedBy?: number | null;
  lastProcessedByName?: string | null;
  timeline?: OrderTimelineItem[];
  [key: string]: any;
}

export const formatInvoicePrice = (amount?: number | string | null): string => {
  if (amount === null || amount === undefined || amount === '') return 'N/A';
  const num = Number(amount);
  if (Number.isNaN(num)) return 'N/A';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

export const getAddressLines = (item?: Partial<StatusCheckReportDetails> | null): string[] => {
  if (!item) return [];
  return [item.addressLine1, item.addressLine2, item.addressLine3, item.addressLine4]
    .map((line) => (typeof line === 'string' ? line.trim() : ''))
    .filter((line) => line.length > 0);
};

const parentOrderCache = new Map<string, Promise<ParentOrderDetails | null>>();
const clientNameCache = new Map<number, string>();
let allClientsLoadPromise: Promise<Map<number, string>> | null = null;

export const DEFAULT_EXECUTION_STATUS_MAP: Record<number, string> = {
  1: 'RECEIVED',
  2: 'ACCEPTED',
  3: 'STOCK_ASSIGNED',
  4: 'COURIER_ASSIGNED',
  5: 'AWB_ASSIGNED',
  6: 'INVOICE_PRINTED',
  7: 'OUTSCAN_DONE',
  8: 'PICKUP_CONFIRMED',
  9: 'IN_TRANSIT',
  10: 'OUT_FOR_DELIVERY',
  11: 'DELIVERED',
  12: 'EXPECTING_RETURN',
  13: 'RETURNED',
  14: 'LOST',
  15: 'CANCELLED',
  16: 'REVERSE_PICKUP_CREATED',
  17: 'REVERSE_PICKUP_PICKED',
  18: 'REVERSE_PICKUP_IN_TRANSIT',
  19: 'REVERSE_PICKUP_DELIVERED',
  20: 'REVERSE_PICKUP_RECEIVED',
  21: 'REVERSE_PICKUP_FAILED',
};

let executionStatusCache: Record<number, string> | null = null;
let executionStatusLoadPromise: Promise<Record<number, string>> | null = null;
let userNameMapCache: Record<number, string> | null = null;
let userNameMapLoadPromise: Promise<Record<number, string>> | null = null;
export interface ProductMediaAndPricing {
  imageUrl: string | null;
  images: string[];
  costPrice: number | null;
  mrp: number | null;
}

const productMediaCache = new Map<string, Promise<ProductMediaAndPricing>>();
const splitLookupCache = new Map<string, Promise<SplitChildOrderSummary[]>>();

const toFiniteNumberOrNull = (val: unknown): number | null => {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const extractProductSummary = (productData: any): ProductMediaAndPricing => {
  if (!productData || typeof productData !== 'object') {
    return { imageUrl: null, images: [], costPrice: null, mrp: null };
  }
  const urls = extractProductImageUrls(productData);
  const costPrice = toFiniteNumberOrNull(
    productData.costPrice ?? productData.productCostPrice ?? productData.cost_price
  );
  const mrp = toFiniteNumberOrNull(productData.mrp ?? productData.productMrp);
  return {
    imageUrl: urls[0] || null,
    images: urls,
    costPrice,
    mrp,
  };
};

const extractProductImageUrls = (productData: any): string[] => {
  if (!productData || typeof productData !== 'object') return [];
  const rawCandidates: any[] = [];
  if (Array.isArray(productData.images)) {
    rawCandidates.push(...productData.images);
  }
  if (productData.imageUrl) rawCandidates.push(productData.imageUrl);
  if (productData.productImageUrl) rawCandidates.push(productData.productImageUrl);
  if (productData.productImage) rawCandidates.push(productData.productImage);
  if (productData.thumbnailUrl) rawCandidates.push(productData.thumbnailUrl);

  const normalized = rawCandidates
    .map((entry) => getMediaViewUrl(entry))
    .filter((u): u is string => Boolean(u && typeof u === 'string'));

  return Array.from(new Set(normalized));
};

const parseExecutionStatusResponse = (raw: any): Record<number, string> => {
  const map: Record<number, string> = {};
  const addEntry = (entry: any) => {
    if (!entry || typeof entry !== 'object') return;
    const code = Number(entry.code ?? entry.statusCode ?? entry.id);
    const statusName = entry.statusName || entry.name;
    if (!Number.isNaN(code) && code > 0 && statusName) {
      map[code] = String(statusName).trim();
    }
  };

  if (Array.isArray(raw)) {
    raw.forEach(addEntry);
    return map;
  }
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) {
      raw.data.forEach(addEntry);
      return map;
    }
    addEntry(raw);
    return map;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return map;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        parsed.forEach(addEntry);
        return map;
      }
      if (parsed && Array.isArray(parsed.data)) {
        parsed.data.forEach(addEntry);
        return map;
      }
      addEntry(parsed);
      return map;
    } catch {
      // Fallback to NDJSON line parsing
    }
    trimmed.split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) return;
      try {
        const obj = JSON.parse(t);
        if (Array.isArray(obj)) obj.forEach(addEntry);
        else if (obj && Array.isArray(obj.data)) obj.data.forEach(addEntry);
        else addEntry(obj);
      } catch {
        // Ignore malformed line
      }
    });
  }
  return map;
};

const parseTimelineResponse = (raw: any): OrderTimelineItem[] => {
  let rawData = raw;
  if (typeof rawData === 'string') {
    const text = rawData.trim();
    if (text.startsWith('[') || text.startsWith('{')) {
      try {
        rawData = JSON.parse(text);
      } catch (_) {
        const lines = text.split(/\r?\n/).filter(Boolean);
        const items: OrderTimelineItem[] = [];
        for (const line of lines) {
          try {
            items.push(JSON.parse(line));
          } catch {
            // Ignore malformed line
          }
        }
        rawData = items;
      }
    }
  }
  if (Array.isArray(rawData)) {
    return rawData;
  }
  if (rawData?.data && Array.isArray(rawData.data)) {
    return rawData.data;
  }
  return [];
};

const parseClientsResponse = (raw: any): Map<number, string> => {
  const map = new Map<number, string>();
  const addEntry = (entry: any) => {
    if (!entry || typeof entry !== 'object') return;
    const id = Number(entry.id ?? entry.clientId);
    const name = entry.clientName || entry.name || entry.legalName;
    if (!Number.isNaN(id) && id > 0 && name) {
      map.set(id, String(name).trim());
    }
  };

  if (Array.isArray(raw)) {
    raw.forEach(addEntry);
    return map;
  }
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) {
      raw.data.forEach(addEntry);
      return map;
    }
    addEntry(raw);
    return map;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return map;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        parsed.forEach(addEntry);
        return map;
      }
      if (parsed && Array.isArray(parsed.data)) {
        parsed.data.forEach(addEntry);
        return map;
      }
      addEntry(parsed);
      return map;
    } catch {
      // Fallback to NDJSON line parsing
    }
    trimmed.split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) return;
      try {
        const obj = JSON.parse(t);
        if (Array.isArray(obj)) obj.forEach(addEntry);
        else if (obj && Array.isArray(obj.data)) obj.data.forEach(addEntry);
        else addEntry(obj);
      } catch {
        // Ignore malformed line
      }
    });
  }
  return map;
};

export const statusCheckReportService = {
  // POST /order/executions/status-check
  getStatusCheckDetails: async (identifier: string): Promise<StatusCheckReportDetails | null> => {
    const url = '/order/executions/status-check';
    const payload = [identifier.trim()];

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;
    const payloadStr = JSON.stringify(payload);

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'Accept: application/x-ndjson, application/json, */*' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'Accept: application/x-ndjson, application/json, */*' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;

    console.group('%c🚀 [Order Status Check API] REQUEST cURL & Details', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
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
        responseType: 'text', // Handles NDJSON text stream as well as JSON
      });

      let parsedData: any = null;

      // Handle String response (NDJSON or raw JSON string)
      if (typeof response.data === 'string') {
        const rawText = response.data.trim();
        if (rawText) {
          const lines = rawText.split(/\r?\n/).filter((line) => line.trim().length > 0);
          for (const line of lines) {
            try {
              const item = JSON.parse(line);
              if (item && (item.matchedValue || item.executionId || item.clientOrderNo || item.productCode || item.courierName)) {
                parsedData = item;
                break;
              } else if (item?.data) {
                parsedData = item.data;
                break;
              }
            } catch (e) {
              // Try parsing whole string as single JSON if line split fails
            }
          }

          if (!parsedData) {
            try {
              const singleObj = JSON.parse(rawText);
              if (Array.isArray(singleObj) && singleObj.length > 0) {
                parsedData = singleObj[0];
              } else if (singleObj?.data) {
                parsedData = Array.isArray(singleObj.data) ? singleObj.data[0] : singleObj.data;
              } else {
                parsedData = singleObj;
              }
            } catch (e) {
              // Ignored
            }
          }
        }
      } else if (Array.isArray(response.data) && response.data.length > 0) {
        parsedData = response.data[0];
      } else if (response.data?.data) {
        parsedData = Array.isArray(response.data.data) ? response.data.data[0] : response.data.data;
      } else if (response.data && typeof response.data === 'object') {
        parsedData = response.data;
      }

      console.group(`%c✅ [Order Status Check API] RESPONSE (${response.status})`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Parsed Status Data:', parsedData);
      console.groupEnd();

      if (parsedData && typeof parsedData === 'object') {
        return parsedData;
      }

      return null;
    } catch (err: any) {
      console.group('%c❌ [Order Status Check API] ERROR RESPONSE', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status, err?.response?.statusText);
      console.error('Error Response Data:', err?.response?.data);
      console.error('Full Error Object:', err);
      console.groupEnd();

      // Fallback endpoint
      try {
        const fallbackUrl = `/order/execution/lookup-details?identifier=${encodeURIComponent(identifier)}`;
        const fallbackRes = await axiosInstance.get(fallbackUrl, {
          headers: { Accept: '*/*' },
        });
        if (fallbackRes.data?.data) return fallbackRes.data.data;
        if (fallbackRes.data && typeof fallbackRes.data === 'object') return fallbackRes.data;
      } catch (fbErr) {
        // Ignored
      }

      throw err;
    }
  },

  getCachedExecutionStatusMap: (): Record<number, string> => {
    return executionStatusCache || DEFAULT_EXECUTION_STATUS_MAP;
  },

  // GET /order/master/execution-status
  getExecutionStatusMap: async (): Promise<Record<number, string>> => {
    if (executionStatusCache) {
      return executionStatusCache;
    }
    if (!executionStatusLoadPromise) {
      executionStatusLoadPromise = (async () => {
        try {
          const response = await axiosInstance.get('/order/master/execution-status', {
            headers: { Accept: 'application/x-ndjson, application/json, */*' },
            responseType: 'text',
            transformResponse: [(data) => data],
          });
          const parsedMap = parseExecutionStatusResponse(response.data);
          const mergedMap = { ...DEFAULT_EXECUTION_STATUS_MAP, ...parsedMap };
          executionStatusCache = mergedMap;
          return mergedMap;
        } catch (err: any) {
          console.warn('Failed to fetch execution status master, using defaults:', err?.message);
          executionStatusLoadPromise = null;
          return DEFAULT_EXECUTION_STATUS_MAP;
        }
      })();
    }
    return executionStatusLoadPromise;
  },

  getCachedUserNameMap: (): Record<number, string> => {
    return userNameMapCache || {};
  },

  // GET /users (NDJSON) -> Map<userId, fullName>
  getUserNameMap: async (): Promise<Record<number, string>> => {
    if (userNameMapCache) {
      return userNameMapCache;
    }
    if (!userNameMapLoadPromise) {
      userNameMapLoadPromise = (async () => {
        try {
          const users = await permissionService.getUsers();
          const map: Record<number, string> = {};
          users.forEach((user) => {
            const id = Number(user?.id);
            if (Number.isNaN(id) || id <= 0) return;
            const fullName = [user.firstName, user.lastName]
              .map((part) => (typeof part === 'string' ? part.trim() : ''))
              .filter(Boolean)
              .join(' ');
            const resolved =
              fullName ||
              (typeof (user as any).name === 'string' ? (user as any).name.trim() : '') ||
              (typeof user.email === 'string' ? user.email.trim() : '') ||
              (typeof user.phoneNumber === 'string' ? user.phoneNumber.trim() : '');
            if (resolved) {
              map[id] = resolved;
            }
          });
          userNameMapCache = map;
          return map;
        } catch (err: any) {
          console.warn('Failed to fetch users list for name lookup:', err?.message);
          userNameMapLoadPromise = null;
          return {};
        }
      })();
    }
    return userNameMapLoadPromise;
  },

  // GET /order/executions/child/{childOrderId}/timeline
  getChildTimeline: async (childOrderId: number | string): Promise<OrderTimelineItem[]> => {
    const url = `/order/executions/child/${childOrderId}/timeline`;

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;
    const swaggerCurl = `curl -X 'GET' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'Accept: */*'${authHeader}`;

    console.group('%c🕒 [Child Timeline API] REQUEST cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log(swaggerCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.get(url, {
        headers: {
          Accept: '*/*',
        },
      });

      const timelineItems = parseTimelineResponse(response.data);

      console.group(`%c✅ [Child Timeline API] RESPONSE (${response.status})`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Timeline Items Count:', timelineItems.length);
      console.groupEnd();

      return timelineItems;
    } catch (err: any) {
      console.group('%c❌ [Child Timeline API] ERROR RESPONSE', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Child Order ID:', childOrderId);
      console.error('Error:', err?.response?.data || err.message);
      console.groupEnd();
      return [];
    }
  },

  // GET /order/executions/{executionId}/timeline
  getExecutionTimeline: async (executionId: number | string): Promise<OrderTimelineItem[]> => {
    const url = `/order/executions/${executionId}/timeline`;
    try {
      const response = await axiosInstance.get(url, {
        headers: {
          Accept: '*/*',
        },
      });
      return parseTimelineResponse(response.data);
    } catch (err: any) {
      console.warn(`Failed to fetch execution timeline for #${executionId}:`, err?.response?.data || err?.message);
      return [];
    }
  },

  // GET /order/parent-orders/{parentOrderId}
  getParentOrderById: async (parentOrderId: number | string): Promise<ParentOrderDetails | null> => {
    const key = String(parentOrderId).trim();
    if (!key) return null;

    const cached = parentOrderCache.get(key);
    if (cached) return cached;

    const reqPromise = (async () => {
      try {
        const response = await axiosInstance.get(`/order/parent-orders/${encodeURIComponent(key)}`, {
          headers: { Accept: '*/*' },
        });
        const data = response.data?.data ?? response.data;
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          return data as ParentOrderDetails;
        }
        return null;
      } catch (err: any) {
        console.warn(`Failed to fetch parent order #${key}:`, err?.response?.data || err?.message);
        parentOrderCache.delete(key);
        return null;
      }
    })();

    parentOrderCache.set(key, reqPromise);
    return reqPromise;
  },

  // GET /order/parent-orders/lookup?orderNo=... -> multiple split child order IDs/refs
  getSplitChildOrders: async (orderNo?: string | null): Promise<SplitChildOrderSummary[]> => {
    const cleanOrderNo = typeof orderNo === 'string' ? orderNo.trim() : '';
    if (!cleanOrderNo) return [];

    const cacheKey = cleanOrderNo.toUpperCase();
    const cached = splitLookupCache.get(cacheKey);
    if (cached) return cached;

    const reqPromise = (async (): Promise<SplitChildOrderSummary[]> => {
      try {
        const response = await axiosInstance.get(
          `/order/parent-orders/lookup?orderNo=${encodeURIComponent(cleanOrderNo)}`,
          { headers: { Accept: 'application/json, */*' } }
        );
        const raw = response.data?.data ?? response.data;
        const groups = Array.isArray(raw) ? raw : raw ? [raw] : [];
        const seenIds = new Set<string>();
        const childrenOut: SplitChildOrderSummary[] = [];

        groups.forEach((group: any) => {
          const children = Array.isArray(group?.children) ? group.children : [];
          children.forEach((c: any) => {
            const co = c?.childOrder ?? c;
            const childIdNum = Number(co?.id ?? c?.childOrderId ?? 0);
            const childRef =
              c?.childOrderRefNo ||
              co?.childOrderRefNo ||
              (childIdNum > 0 ? String(childIdNum) : '');
            if (!childIdNum && !childRef) return;

            const dedupKey = childIdNum ? `id:${childIdNum}` : `ref:${childRef}`;
            if (seenIds.has(dedupKey)) return;
            seenIds.add(dedupKey);

            const firstExec = Array.isArray(c?.executions) && c.executions.length > 0 ? c.executions[0] : null;
            childrenOut.push({
              childOrderId: childIdNum,
              childOrderRefNo: childRef,
              executionId: firstExec?.id ?? co?.currentExecutionId ?? null,
              executionRefNo: firstExec?.executionRefNo ?? null,
              awbNumber: firstExec?.awbNumber ?? null,
              statusName: c?.orderLineStatusName ?? firstExec?.executionStatusName ?? null,
            });
          });
        });

        return childrenOut;
      } catch (err: any) {
        console.warn(`Failed to fetch split child orders for ${cleanOrderNo}:`, err?.message);
        splitLookupCache.delete(cacheKey);
        return [];
      }
    })();

    splitLookupCache.set(cacheKey, reqPromise);
    return reqPromise;
  },

  // GET /client/{clientId} with GET /client fallback
  getClientNameById: async (clientId: number | string): Promise<string | null> => {
    const numId = Number(clientId);
    if (Number.isNaN(numId) || numId <= 0) return null;

    if (clientNameCache.has(numId)) {
      return clientNameCache.get(numId) || null;
    }

    try {
      const response = await axiosInstance.get(`/client/${numId}`, {
        headers: { Accept: '*/*' },
      });
      const data = response.data?.data ?? response.data;
      const name = data?.clientName || data?.name || data?.legalName;
      if (name) {
        const trimmedName = String(name).trim();
        clientNameCache.set(numId, trimmedName);
        return trimmedName;
      }
    } catch {
      // Fallback to master client list lookup below
    }

    if (!allClientsLoadPromise) {
      allClientsLoadPromise = (async () => {
        try {
          const response = await axiosInstance.get('/client', {
            headers: { Accept: 'application/x-ndjson, application/json, */*' },
            responseType: 'text',
            transformResponse: [(data) => data],
          });
          const map = parseClientsResponse(response.data);
          map.forEach((v, k) => clientNameCache.set(k, v));
          return map;
        } catch (err: any) {
          console.warn('Failed to fetch clients list:', err?.message);
          allClientsLoadPromise = null;
          return new Map<number, string>();
        }
      })();
    }

    const map = await allClientsLoadPromise;
    return map.get(numId) || clientNameCache.get(numId) || null;
  },

  // Fetch product images, costPrice, and mrp by productId or SKU (/prod/products/{idOrSku} with ?sku= fallback)
  getProductMedia: async (
    productId?: number | string | null,
    sku?: string | null
  ): Promise<ProductMediaAndPricing> => {
    const cleanId =
      productId !== undefined && productId !== null && String(productId).trim() !== ''
        ? String(productId).trim()
        : '';
    const cleanSku = typeof sku === 'string' ? sku.trim() : '';
    const cacheKey = cleanId ? `id:${cleanId}` : cleanSku ? `sku:${cleanSku.toUpperCase()}` : '';
    if (!cacheKey) return { imageUrl: null, images: [], costPrice: null, mrp: null };

    const cached = productMediaCache.get(cacheKey);
    if (cached) return cached;

    const reqPromise = (async (): Promise<ProductMediaAndPricing> => {
      const lookupKeys = [cleanId, cleanSku].filter(Boolean);
      for (const key of lookupKeys) {
        try {
          const response = await axiosInstance.get(`/prod/products/${encodeURIComponent(key)}`, {
            headers: { Accept: 'application/json, */*' },
          });
          const data = response.data?.data ?? response.data;
          const summary = extractProductSummary(data);
          if (summary.imageUrl || summary.costPrice !== null || summary.mrp !== null) {
            return summary;
          }
        } catch {
          // Try next identifier or paginated SKU query fallback
        }
      }

      if (cleanSku) {
        try {
          const response = await axiosInstance.get('/prod/products', {
            params: { sku: cleanSku, page: 0, size: 1 },
            headers: { Accept: 'application/json, */*' },
          });
          const raw = response.data?.data ?? response.data;
          const firstItem = Array.isArray(raw)
            ? raw[0]
            : Array.isArray(raw?.content)
            ? raw.content[0]
            : null;
          const summary = extractProductSummary(firstItem);
          if (summary.imageUrl || summary.costPrice !== null || summary.mrp !== null) {
            return summary;
          }
        } catch {
          // Non-fatal: product may not exist or have pricing/image
        }
      }

      return { imageUrl: null, images: [], costPrice: null, mrp: null };
    })();

    productMediaCache.set(cacheKey, reqPromise);
    return reqPromise;
  },

  // Enrich status check item with parent order details, client name, product image, costPrice & mrp
  enrichStatusCheckItem: async (item: StatusCheckReportDetails): Promise<StatusCheckReportDetails> => {
    const parentOrderId =
      item.parentOrderId ??
      item.parent_order_id ??
      item.timeline?.[0]?.parentOrderId ??
      null;

    const directSummary = extractProductSummary(item);
    const productId = item.productId ?? item.product_id ?? null;
    const sku = item.productCode || item.clientProductCode || item.product_code || null;
    const hasCompleteProductInfo =
      Boolean(directSummary.imageUrl) &&
      directSummary.costPrice !== null &&
      directSummary.mrp !== null;

    const isSplitOrder = Boolean(item.isSplit ?? (item as any).is_split);
    const splitLookupKey =
      (typeof item.clientOrderNo === 'string' && item.clientOrderNo.trim()) ||
      (typeof item.orderRefNo === 'string' && item.orderRefNo.trim()) ||
      (typeof item.matchedValue === 'string' && item.matchedValue.trim()) ||
      null;

    const [parentOrder, fetchedMedia, splitChildOrders] = await Promise.all([
      parentOrderId ? statusCheckReportService.getParentOrderById(parentOrderId) : Promise.resolve(null),
      hasCompleteProductInfo
        ? Promise.resolve(directSummary)
        : statusCheckReportService.getProductMedia(productId, sku),
      isSplitOrder && splitLookupKey
        ? statusCheckReportService.getSplitChildOrders(splitLookupKey)
        : Promise.resolve([]),
    ]);

    const effectiveClientId = parentOrder?.clientId ?? item.clientId ?? null;
    const fetchedClientName = effectiveClientId
      ? await statusCheckReportService.getClientNameById(effectiveClientId)
      : null;

    const pickNonEmpty = (...vals: Array<string | null | undefined>): string | null => {
      for (const v of vals) {
        if (typeof v === 'string' && v.trim().length > 0) return v.trim();
      }
      return null;
    };

    const rawSplitCount = item.splitCount ?? (item as any).split_count;
    const resolvedSplitCount = isSplitOrder
      ? rawSplitCount !== undefined && rawSplitCount !== null && !Number.isNaN(Number(rawSplitCount))
        ? Number(rawSplitCount)
        : splitChildOrders.length > 0
          ? splitChildOrders.length
          : null
      : null;

    return {
      ...item,
      isSplit: isSplitOrder,
      splitCount: resolvedSplitCount,
      splitChildOrders:
        splitChildOrders.length > 0 ? splitChildOrders : item.splitChildOrders,
      parentOrderId: parentOrderId ?? item.parentOrderId ?? null,
      poNumber: pickNonEmpty(item.poNumber, item.po_number, parentOrder?.poNumber, parentOrder?.po_number),
      clientId: effectiveClientId,
      resolvedClientName: fetchedClientName || item.clientName || null,
      productImageUrl: directSummary.imageUrl || fetchedMedia.imageUrl,
      productImages:
        directSummary.images.length > 0 ? directSummary.images : fetchedMedia.images,
      productCostPrice: directSummary.costPrice ?? fetchedMedia.costPrice,
      productMrp: directSummary.mrp ?? fetchedMedia.mrp,
      email: pickNonEmpty(parentOrder?.email, item.email),
      addressLine1: pickNonEmpty(parentOrder?.addressLine1, item.addressLine1),
      addressLine2: pickNonEmpty(parentOrder?.addressLine2, item.addressLine2),
      addressLine3: pickNonEmpty(parentOrder?.addressLine3, item.addressLine3),
      addressLine4: pickNonEmpty(parentOrder?.addressLine4, item.addressLine4),
      landmark: pickNonEmpty(parentOrder?.landmark, item.landmark),
      city: pickNonEmpty(parentOrder?.city, item.city),
      state: pickNonEmpty(parentOrder?.state, item.state),
      pincode: pickNonEmpty(parentOrder?.pincode, item.pincode),
      country: pickNonEmpty(parentOrder?.country, item.country),
      customerFirstName: pickNonEmpty(item.customerFirstName, parentOrder?.customerFirstName),
      customerLastName: pickNonEmpty(item.customerLastName, parentOrder?.customerLastName),
      mobile: pickNonEmpty(item.mobile, parentOrder?.mobile),
      alternateMobile: pickNonEmpty(item.alternateMobile, parentOrder?.alternateMobile),
    };
  },
};
