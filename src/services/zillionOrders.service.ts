import axiosInstance from '@/lib/axios';

export interface ZillionOrderItem {
  zillionOrderId: number;
  empName?: string;
  mobileNo?: string;
  availablePoints?: string;
  empNumber?: string;
  emailId?: string;
  partnerId?: number;
  partnerName?: string;
  logo?: string;
  footerLogo?: string;
  favicon?: string;
  footerColor?: string;
  fontFamily?: string;
  headerColor?: string;
  borderColor?: string;
  pgEnabled?: number;
  coinUsageType?: string;
  minimumCoin?: number;
  maximumCoin?: number;
  currencyname?: string;
  coinValue?: string;
  feedback?: number;
  convenienceFee?: number;
  orderId: number | string;
  email?: string;
  telephone?: number | string;
  paymentType?: string;
  pointUsed?: number;
  amountUsed?: string;
  pointConversionRate?: string;
  partnerOrderNumber?: string;
  productId?: number;
  name?: string;
  quantity?: number;
  productPrice?: string | number;
  discountAmount?: string;
  basePrice?: string;
  total?: string;
  orderStatusId?: number;
  skuName?: string;
  refProductId?: string;
  orderProductId?: number;
  categoryName?: string;
  categorySlug?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  pincode?: string;
  city?: string;
  state?: string;
  address1?: string;
  address2?: string;
  landmark?: string;
  status?: string;
  createdDate?: string;
  [key: string]: any;
}

export interface ZillionTimelineItem {
  zillionTimelineId?: number;
  zillionOrderId?: number;
  lakeeOrderId?: number;
  batchId?: number;
  action?: string;
  status?: string;
  remarks?: string;
  createdAt?: string;
  createdDate?: string;
  [key: string]: any;
}

export interface ZillionOrdersQueryParams {
  startDate?: string;
  endDate?: string;
  status?: string;
  page?: number;
  size?: number;
}

// Parse NDJSON or JSON array
export const parseNdjsonOrJson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (raw.data && Array.isArray(raw.data)) return raw.data;
    if (raw.items && Array.isArray(raw.items)) return raw.items;
    return [raw as T];
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Attempt JSON array parse
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // Fall back to line-by-line
      }
    }

    // Attempt single JSON object parse
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.data && Array.isArray(parsed.data)) return parsed.data;
        return [parsed as T];
      } catch {
        // Fall back to line-by-line
      }
    }

    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const results: T[] = [];
    for (const line of lines) {
      try {
        const item = JSON.parse(line.trim());
        if (item && typeof item === 'object') {
          if (item.data && Array.isArray(item.data)) {
            results.push(...item.data);
          } else {
            results.push(item);
          }
        }
      } catch {
        // Ignore unparseable line
      }
    }
    return results;
  }

  return [];
};

export const zillionOrdersService = {
  /**
   * 1. Get Zillion Orders list (Supports NDJSON, Pagination, Date and Status filter)
   * GET /order/zillion/orders?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&status=...&page=1&size=10
   */
  getZillionOrders: async (params?: ZillionOrdersQueryParams): Promise<ZillionOrderItem[]> => {
    const queryParams: Record<string, any> = {};

    if (params?.startDate) queryParams.startDate = params.startDate;
    if (params?.endDate) queryParams.endDate = params.endDate;
    if (params?.status && params.status !== 'ALL') queryParams.status = params.status;
    if (params?.page) queryParams.page = params.page;
    if (params?.size) queryParams.size = params.size;

    const response = await axiosInstance.get('/order/zillion/orders', {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjsonOrJson<ZillionOrderItem>(response.data);
  },

  /**
   * 2. Download Zillion Orders Excel report
   * GET /order/zillion/orders/excel?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&status=...
   */
  downloadZillionOrdersExcel: async (params?: ZillionOrdersQueryParams): Promise<void> => {
    const queryParams: Record<string, any> = {};

    if (params?.startDate) queryParams.startDate = params.startDate;
    if (params?.endDate) queryParams.endDate = params.endDate;
    if (params?.status && params.status !== 'ALL') queryParams.status = params.status;

    const response = await axiosInstance.get('/order/zillion/orders/excel', {
      params: queryParams,
      responseType: 'blob',
      headers: {
        Accept: '*/*',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const start = params?.startDate || 'all';
    const end = params?.endDate || 'all';
    link.setAttribute('download', `Zillion_Orders_Report_${start}_to_${end}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 3. Get Zillion Order Timeline
   * GET /order/zillion/orders/{zillionOrderId}/timeline
   */
  getZillionOrderTimeline: async (zillionOrderId: number | string): Promise<ZillionTimelineItem[]> => {
    const url = `/order/zillion/orders/${zillionOrderId}/timeline`;
    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjsonOrJson<ZillionTimelineItem>(response.data);
  },
};
