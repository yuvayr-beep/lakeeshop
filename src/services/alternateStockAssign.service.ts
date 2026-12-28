import axiosInstance from '@/lib/axios';

export interface AlternateAssignmentRequestDto {
  executionRefNos: string[];
  alternateSku: string;
  isRecurring?: boolean;
  isGlobal?: boolean;
}

export interface AlternateAssignmentResult {
  executionRefNo: string;
  success: boolean;
  message: string;
  packRefNo?: string | null;
}

export interface BulkAlternateAssignmentResponseDto {
  success: boolean;
  message: string;
  data: {
    successCount: number;
    failureCount: number;
    results: AlternateAssignmentResult[];
  };
  timestamp: string;
}

export interface OrderExecutionDetailDto {
  executionId?: number;
  executionRefNo: string;
  clientOrderNo?: string;
  customerName?: string;
  originalProductId?: number;
  originalProductCode?: string;
  originalProductName?: string;
  isAlternate?: boolean;
  alternateProductId?: number;
  alternateProductCode?: string;
  alternateProductName?: string;
  packRefNo?: string | null;
  executionStatus?: number;
  stockAssignDate?: string;
  orderDate?: string;
  clientName?: string;
  brandId?: number | null;
  brandName?: string | null;
  isExternalFulfillment?: boolean;
  quantity?: number;
  [key: string]: any;
}

export interface AlternateExecutionsQueryParams {
  isAlternate?: boolean;
  clientId?: number | string;
  brandId?: number | string;
  isExternalFulfillment?: boolean;
  orderDateFrom?: string;
  orderDateTo?: string;
  stockAssignDateFrom?: string;
  stockAssignDateTo?: string;
  executionStatus?: number | string;
}

export interface CatalogProductItem {
  id: number;
  baseProductName: string;
  defaultSku: string;
  sellingPrice?: number;
  basePrice?: number;
  totalStock?: number;
}

export interface CatalogAlternateItem {
  alternateId?: number;
  productId: number;
  alternateProductId: number;
  alternateProductName: string;
  alternateProductSku: string;
  priority: number;
  clientId?: number;
}

// Helper to parse NDJSON or JSON response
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

// Helper to get logged-in user ID
export const getActiveUserId = (): number => {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('userId') || localStorage.getItem('user_id');
    if (stored && !isNaN(Number(stored))) {
      return Number(stored);
    }
    // Attempt to decode from JWT
    try {
      const token = localStorage.getItem('accessToken');
      if (token && token.includes('.')) {
        const payloadBase64 = token.split('.')[1];
        const decoded = JSON.parse(atob(payloadBase64));
        if (decoded.userId || decoded.id || decoded.sub) {
          const id = Number(decoded.userId || decoded.id || decoded.sub);
          if (!isNaN(id) && id > 0) return id;
        }
      }
    } catch {
      // Ignore token decode failure
    }
  }
  return 1;
};

export const alternateStockAssignService = {
  // 1. Primary Action: Bulk Alternate Stock Assignment
  assignAlternateStock: async (
    payload: AlternateAssignmentRequestDto,
    _userId?: number
  ): Promise<BulkAlternateAssignmentResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    const response = await axiosInstance.post<BulkAlternateAssignmentResponseDto>(
      '/order/stock-assignment/alternate',
      payload,
      { headers }
    );
    return response.data;
  },

  // 2. Stream Alternate Executions (NDJSON / JSON)
  getAlternateExecutions: async (
    params?: AlternateExecutionsQueryParams
  ): Promise<OrderExecutionDetailDto[]> => {
    const queryParams: Record<string, any> = {
      isAlternate: true,
      ...params,
    };

    // Clean undefined / empty params
    Object.keys(queryParams).forEach((k) => {
      if (queryParams[k] === undefined || queryParams[k] === '' || queryParams[k] === 'ALL') {
        delete queryParams[k];
      }
    });

    const response = await axiosInstance.get('/order/executions', {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjsonOrJson<OrderExecutionDetailDto>(response.data);
  },

  // 3. Download Alternate Executions Excel Report
  downloadAlternateExecutionsExcel: async (
    params?: AlternateExecutionsQueryParams
  ): Promise<void> => {
    const queryParams: Record<string, any> = {
      isAlternate: true,
      ...params,
    };

    Object.keys(queryParams).forEach((k) => {
      if (queryParams[k] === undefined || queryParams[k] === '' || queryParams[k] === 'ALL') {
        delete queryParams[k];
      }
    });

    const response = await axiosInstance.get('/order/executions/excel', {
      params: queryParams,
      responseType: 'blob',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Alternate_Executions_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  // 4. Fetch Products Catalog for Alternate Selection
  getProductsCatalog: async (): Promise<CatalogProductItem[]> => {
    try {
      const response = await axiosInstance.get('/prod/products', {
        headers: { Accept: 'application/x-ndjson, application/json' },
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjsonOrJson<any>(response.data);
      return parsed.map((p: any) => ({
        id: Number(p.id),
        baseProductName: p.baseProductName || p.productName || `Product #${p.id}`,
        defaultSku: p.defaultSku || p.productSku || p.skuCode || `SKU-${p.id}`,
        sellingPrice: p.sellingPrice || p.price,
        basePrice: p.basePrice,
        totalStock: p.totalStock ?? p.availableStock,
      }));
    } catch (err) {
      console.error('Failed to load products catalog:', err);
      return [];
    }
  },

  // 4b. Fetch Live Stock Availability for a Product ID
  // GET /stock/availability/{productId} -> { success: true, data: 20 }
  getProductStockAvailability: async (productId: number): Promise<number | null> => {
    try {
      const response = await axiosInstance.get(`/stock/availability/${productId}`, {
        headers: { Accept: '*/*' },
      });
      const raw = response.data;
      const val =
        typeof raw === 'number'
          ? raw
          : raw && typeof raw === 'object'
          ? raw.data ?? raw.availableStock ?? raw.totalStock ?? raw.totalQty ?? raw.quantity
          : Number(raw);
      if (val !== null && val !== undefined && !Number.isNaN(Number(val))) {
        return Number(val);
      }
      return null;
    } catch (err) {
      console.warn(`Failed to fetch stock availability for product ${productId}:`, err);
      return null;
    }
  },

  // 5. Fetch Catalog Pre-Configured Alternates for a Product
  getProductAlternates: async (
    productId: number,
    clientId?: number
  ): Promise<CatalogAlternateItem[]> => {
    try {
      const endpoint = clientId
        ? `/prod/alternate/product/${productId}/client/${clientId}`
        : `/prod/alternate/product/${productId}`;

      const response = await axiosInstance.get(endpoint, {
        headers: { Accept: 'application/x-ndjson, application/json' },
        transformResponse: [(data) => data],
      });
      return parseNdjsonOrJson<CatalogAlternateItem>(response.data);
    } catch (err) {
      console.warn(`No preconfigured alternates found for product ${productId}:`, err);
      return [];
    }
  },

  // 6. Download Dashboard Alternate Metrics Excel
  downloadDashboardAlternateExcel: async (): Promise<void> => {
    const url = '/order/dashboard/details/excel?metricType=alternate';
    const response = await axiosInstance.get(url, {
      responseType: 'blob',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const urlBlob = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = urlBlob;
    link.setAttribute(
      'download',
      `Dashboard_Alternate_Orders_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(urlBlob);
  },
};
