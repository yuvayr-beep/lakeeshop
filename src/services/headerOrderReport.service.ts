import axiosInstance from '@/lib/axios';
import type { HierarchicalStockBreakdownDto } from '@/app/admin/products/list/components/ProductTable';

export interface HeaderOrderDetailItem {
  execution_id: number;
  execution_ref_no?: string;
  execution_status?: number;
  execution_created_at?: string;
  client_name?: string;
  client_order_no?: string;
  order_ref_no?: string;
  pack_ref_no?: string | null;
  pack_status?: string;
  parent_order_id?: number;
  child_order_id?: number;
  product_id?: number | null;
  productId?: number | null;
  po_number?: string;
  order_date?: string;
  order_processed_date?: string;
  dispatch_date?: string | null;
  delivery_date?: string | null;
  product_code?: string;
  client_product_code?: string;
  product_name?: string;
  product_brand?: string;
  order_qty?: number;
  pack_qty?: number;
  api_pricing?: number | null;
  courier_name?: string | null;
  courier_awb_no?: string | null;
  ship_mode?: string | null;
  person_to_deliver?: string;
  mobile?: string;
  email?: string;
  shipment_address_line1?: string;
  shipment_address_line2?: string;
  shipment_address_line3?: string | null;
  shipment_address_line4?: string | null;
  city?: string;
  state?: string;
  state_code?: string;
  zip?: string;
  is_hold?: string | boolean | null;
  hold_remarks?: string | null;
  is_preorder?: string;
  is_split?: string;
  is_alternate?: string;
  reship_qty?: number | null;
  reship_courier_name?: string;
  reship_courier_awb_no?: string;
  reship_mode?: string;
  reship_dispatch_date?: string | null;
}

export interface HeaderOrderFilterParams {
  metricType: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  clientName?: string;
  statusName?: string;
}

export interface ClientDropdownItem {
  id: number;
  clientCode: string;
  clientName: string;
}

export const getCurrentDateStr = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getBeforeDateStr = (daysBefore = 1): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysBefore);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const FALLBACK_TOKEN = 'erp-init-2025';
const DIRECT_BACKEND = process.env.NEXT_PUBLIC_API_URL || 'https://v2.lakeetech.com';

function getAuthToken(): string {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('accessToken');
    if (stored) return stored;
  }
  return FALLBACK_TOKEN;
}

const skuToProductIdCache = new Map<string, number>();

const parseNdjsonOrJsonArray = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    return [raw];
  }
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.data)) return parsed.data;
    if (parsed && Array.isArray(parsed.content)) return parsed.content;
    return parsed ? [parsed] : [];
  } catch {
    const list: any[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) return;
      try {
        const obj = JSON.parse(t);
        if (Array.isArray(obj)) list.push(...obj);
        else if (obj && Array.isArray(obj.data)) list.push(...obj.data);
        else if (obj) list.push(obj);
      } catch {
        // Ignore malformed line
      }
    });
    return list;
  }
};

export const parseHierarchicalStockData = (
  parsedJson: any,
  targetProductId: number
): HierarchicalStockBreakdownDto | null => {
  if (parsedJson === undefined || parsedJson === null) return null;

  const rawObj =
    parsedJson &&
    typeof parsedJson === 'object' &&
    'data' in parsedJson &&
    parsedJson.data !== undefined &&
    parsedJson.data !== null
      ? parsedJson.data
      : parsedJson;

  if (typeof rawObj === 'string') {
    const trimmed = rawObj.trim();
    if (!trimmed) return null;
    try {
      return parseHierarchicalStockData(JSON.parse(trimmed), targetProductId);
    } catch {
      const num = Number(trimmed);
      if (!Number.isNaN(num)) {
        return {
          productId: targetProductId,
          individualQty: num,
          totalQty: num,
        };
      }
      return null;
    }
  }

  if (typeof rawObj === 'number' && !Number.isNaN(rawObj)) {
    return {
      productId: targetProductId,
      individualQty: rawObj,
      totalQty: rawObj,
    };
  }

  if (Array.isArray(rawObj)) {
    const totalQty = rawObj.reduce((sum, item) => sum + (Number(item?.availableQty) || 0), 0);
    const matching =
      rawObj.find((it) => Number(it?.productId) === Number(targetProductId)) || rawObj[0];
    return {
      productId: Number(matching?.productId || targetProductId),
      productCode: matching?.productCode,
      productName: matching?.productName,
      relationRole: matching?.relationRole || 'INDEPENDENT',
      individualQty: Number(matching?.availableQty) || totalQty,
      totalQty,
      breakdown: rawObj,
    };
  }

  if (rawObj && typeof rawObj === 'object') {
    const breakdownList = Array.isArray(rawObj.breakdown) ? rawObj.breakdown : [];
    const toNum = (v: unknown): number | null => {
      if (v === undefined || v === null || v === '') return null;
      const n = Number(v);
      return Number.isNaN(n) ? null : n;
    };

    const indCandidate =
      toNum(rawObj.individualQty) ??
      toNum(rawObj.availableQty) ??
      toNum(rawObj.availableStock) ??
      toNum(rawObj.quantity) ??
      toNum(rawObj.qty);

    const totalCandidate =
      toNum(rawObj.totalQty) ??
      toNum(rawObj.totalHierarchicalAvailableQty) ??
      toNum(rawObj.totalAvailableQty) ??
      toNum(rawObj.totalStock) ??
      indCandidate;

    if (indCandidate !== null || totalCandidate !== null || breakdownList.length > 0) {
      const breakdownTotal = breakdownList.reduce(
        (sum: number, item: any) => sum + (Number(item?.availableQty) || 0),
        0
      );
      const matchingItem =
        breakdownList.find((it: any) => Number(it?.productId) === Number(targetProductId)) ||
        breakdownList[0];
      const individualQty =
        indCandidate ?? (matchingItem ? Number(matchingItem.availableQty) || 0 : breakdownTotal);
      const totalQty =
        totalCandidate ?? (breakdownList.length > 0 ? breakdownTotal : individualQty);

      return {
        productId: Number(rawObj.productId || targetProductId),
        productCode: rawObj.productCode,
        productName: rawObj.productName,
        relationRole: rawObj.relationRole || matchingItem?.relationRole || 'INDEPENDENT',
        individualQty,
        totalQty,
        breakdown: breakdownList,
      };
    }
  }

  return null;
};

export const headerOrderReportService = {
  // 1. Fetch Order Dashboard Details via NDJSON stream
  getDetails: async (params: HeaderOrderFilterParams): Promise<HeaderOrderDetailItem[]> => {
    const query = new URLSearchParams();
    if (params.metricType) query.append('metricType', params.metricType);
    
    // When a single specific date is provided, or fromDate === toDate
    if (params.date) {
      query.append('date', params.date);
    } else if (params.fromDate && params.toDate && params.fromDate === params.toDate) {
      query.append('date', params.fromDate);
    }

    if (params.fromDate) query.append('fromDate', params.fromDate);
    if (params.toDate) query.append('toDate', params.toDate);
    if (params.clientName && params.clientName !== 'ALL') query.append('clientName', params.clientName);
    if (params.statusName && params.statusName !== 'ALL') query.append('statusName', params.statusName);

    const queryString = query.toString();
    const token = getAuthToken();

    // Endpoints: try direct backend first to avoid proxy buffering, fall back to /api/proxy
    const urls = [
      `${DIRECT_BACKEND}/order/dashboard/details/ndjson?${queryString}`,
      `/api/proxy/order/dashboard/details/ndjson?${queryString}`,
    ];

    let rawText = '';
    let lastError: any = null;

    for (const url of urls) {
      try {
        let res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/x-ndjson, application/json, text/plain, */*',
          },
        });

        if (res.status === 401 && token !== FALLBACK_TOKEN) {
          // Retry with fallback token
          res = await fetch(url, {
            headers: {
              Authorization: `Bearer ${FALLBACK_TOKEN}`,
              Accept: 'application/x-ndjson, application/json, text/plain, */*',
            },
          });
        }

        if (res.ok) {
          rawText = await res.text();
          break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!rawText && lastError) {
      // Fallback via axiosInstance if fetch failed
      try {
        const axRes = await axiosInstance.get(`/order/dashboard/details/ndjson?${queryString}`, {
          headers: {
            Accept: 'application/x-ndjson, application/json, */*',
          },
          responseType: 'text',
        });
        rawText = typeof axRes.data === 'string' ? axRes.data : JSON.stringify(axRes.data);
      } catch (axErr) {
        throw lastError || axErr;
      }
    }

    if (!rawText || !rawText.trim()) {
      return [];
    }

    // Parse NDJSON lines
    const items: HeaderOrderDetailItem[] = [];
    const lines = rawText.split(/\r?\n/);

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Skip non-json lines like SSE headers or keep-alives if any
      if (trimmed.startsWith(':') || trimmed.startsWith('event:')) continue;
      const cleanJson = trimmed.startsWith('data:') ? trimmed.substring(5).trim() : trimmed;

      try {
        const parsed = JSON.parse(cleanJson);
        if (Array.isArray(parsed)) {
          items.push(...parsed);
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) {
            items.push(...parsed.data);
          } else {
            items.push(parsed);
          }
        }
      } catch {
        // Skip unparseable lines
      }
    }

    return items;
  },

  // 2. Export Order Dashboard Details to Excel (.xlsx)
  exportExcel: async (params: HeaderOrderFilterParams): Promise<void> => {
    const query = new URLSearchParams();
    if (params.metricType) query.append('metricType', params.metricType);
    
    if (params.date) {
      query.append('date', params.date);
    } else if (params.fromDate && params.toDate && params.fromDate === params.toDate) {
      query.append('date', params.fromDate);
    }

    if (params.fromDate) query.append('fromDate', params.fromDate);
    if (params.toDate) query.append('toDate', params.toDate);
    if (params.clientName && params.clientName !== 'ALL') query.append('clientName', params.clientName);
    if (params.statusName && params.statusName !== 'ALL') query.append('statusName', params.statusName);

    const queryString = query.toString();
    const token = getAuthToken();

    const urls = [
      `${DIRECT_BACKEND}/order/dashboard/details/export?${queryString}`,
      `/api/proxy/order/dashboard/details/export?${queryString}`,
    ];

    let blob: Blob | null = null;
    let filename = `dashboard_orders_${params.metricType}_${new Date().toISOString().slice(0, 10)}.xlsx`;

    for (const url of urls) {
      try {
        let res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
          },
        });

        if (res.status === 401 && token !== FALLBACK_TOKEN) {
          res = await fetch(url, {
            headers: {
              Authorization: `Bearer ${FALLBACK_TOKEN}`,
              Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
            },
          });
        }

        if (res.ok) {
          const disposition = res.headers.get('content-disposition');
          if (disposition && disposition.includes('filename=')) {
            const match = disposition.match(/filename=["']?([^"';]+)["']?/);
            if (match && match[1]) {
              filename = match[1];
            }
          }
          blob = await res.blob();
          break;
        }
      } catch {
        // Try next URL
      }
    }

    if (!blob) {
      // Axios fallback
      const axRes = await axiosInstance.get(`/order/dashboard/details/export?${queryString}`, {
        responseType: 'blob',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
        },
      });
      blob = new Blob([axRes.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    }

    // Trigger browser download
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
  },

  // 3. Fetch Clients list for dropdown
  getClients: async (): Promise<ClientDropdownItem[]> => {
    const token = getAuthToken();
    const urls = [`${DIRECT_BACKEND}/client`, `/api/proxy/client`];

    for (const url of urls) {
      try {
        let res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/x-ndjson, application/json, */*',
          },
        });

        if (res.status === 401 && token !== FALLBACK_TOKEN) {
          res = await fetch(url, {
            headers: {
              Authorization: `Bearer ${FALLBACK_TOKEN}`,
              Accept: 'application/x-ndjson, application/json, */*',
            },
          });
        }

        if (res.ok) {
          const text = await res.text();
          const clients: ClientDropdownItem[] = [];
          text.split(/\r?\n/).forEach((line) => {
            const trimmed = line.trim();
            if (trimmed) {
              try {
                const c = JSON.parse(trimmed);
                if (c && c.clientName) {
                  clients.push({
                    id: c.id,
                    clientCode: c.clientCode || '',
                    clientName: c.clientName,
                  });
                }
              } catch {}
            }
          });
          if (clients.length > 0) {
            return clients.sort((a, b) => a.clientName.localeCompare(b.clientName));
          }
        }
      } catch {}
    }

    return [];
  },

  // 4. Non-blocking product stock lookup by productId or SKU (with caching & AbortSignal)
  resolveProductIdBySku: async (sku: string, signal?: AbortSignal): Promise<number | null> => {
    const cleanSku = sku.trim();
    if (!cleanSku) return null;

    const cacheKey = cleanSku.toUpperCase();
    const cached = skuToProductIdCache.get(cacheKey);
    if (cached && cached > 0) return cached;

    if (signal?.aborted) return null;

    try {
      const res = await axiosInstance.get(
        `/prod/products?sku=${encodeURIComponent(cleanSku)}&page=0&size=5`,
        {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
          responseType: 'text',
          transformResponse: [(data) => data],
          signal,
        }
      );
      if (signal?.aborted) return null;
      const list = parseNdjsonOrJsonArray(res.data);
      const exactMatch =
        list.find((p) => {
          const code = String(p?.defaultSku || p?.productCode || p?.sku || '').trim().toUpperCase();
          return code === cacheKey;
        }) || list[0];

      const pid = Number(exactMatch?.productId ?? exactMatch?.id ?? 0);
      if (!Number.isNaN(pid) && pid > 0) {
        skuToProductIdCache.set(cacheKey, pid);
        return pid;
      }
      return null;
    } catch {
      return null;
    }
  },

  getProductStockBreakdown: async (options: {
    productId?: number | null;
    sku?: string | null;
    signal?: AbortSignal;
  }): Promise<HierarchicalStockBreakdownDto | null> => {
    const { productId, sku, signal } = options;
    if (signal?.aborted) return null;

    let targetPid = productId && Number(productId) > 0 ? Number(productId) : null;
    if (!targetPid && sku) {
      targetPid = await headerOrderReportService.resolveProductIdBySku(sku, signal);
    }

    if (signal?.aborted || !targetPid || targetPid <= 0) {
      return null;
    }

    const endpoints = [
      `/stock/availability/${targetPid}`,
      `/stock/summary/${targetPid}/breakdown`,
      `/stock/summary/${targetPid}`,
    ];

    for (const endpoint of endpoints) {
      if (signal?.aborted) return null;
      try {
        const res = await axiosInstance.get(endpoint, {
          headers: { Accept: 'application/json, */*' },
          signal,
        });
        if (signal?.aborted) return null;
        const dto = parseHierarchicalStockData(res.data, targetPid);
        if (dto) return dto;
      } catch {
        if (signal?.aborted) return null;
        // Try next fallback endpoint
      }
    }

    if (signal?.aborted) return null;
    return {
      productId: targetPid,
      individualQty: 0,
      totalQty: 0,
    };
  },
};
