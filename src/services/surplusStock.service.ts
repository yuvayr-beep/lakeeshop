import axiosInstance from '@/lib/axios';
import { searchCatalogProductsFlexible } from '@/lib/productCatalogSearch';

export interface ActiveStockLocation {
  id: number;
  warehouseId?: number;
  warehouseName?: string | null;
  locationCode: string;
  rackNo?: string | null;
  shelfNo?: string | null;
  binNo?: string | null;
  zoneName?: string | null;
  locationType?: number;
  description?: string | null;
  capacityWeight?: number | null;
  capacityVolume?: number | null;
  status?: boolean;
}

export interface SurplusProductSearchItem {
  id: number;
  baseProductName?: string;
  defaultSku?: string;
  sku?: string;
  productCode?: string;
  brandName?: string | null;
  mrp?: number | null;
}

export interface CreateSurplusStockPayload {
  locationId: number;
  locationCode: string;
  productId: number;
  sku: string;
  quantity: number;
  remarks: string;
}

export interface SurplusStockResultItem {
  productId: number;
  sku: string;
  locationId: number;
  locationCode: string;
  addedQuantity: number;
  purchaseCost?: number;
  createdUnitIds?: number[];
  message?: string;
}

export interface CreateSurplusStockResponse {
  success: boolean;
  message?: string;
  data?: SurplusStockResultItem;
  timestamp?: string;
}

export interface SurplusBulkUploadData {
  totalRows: number;
  successCount: number;
  failureCount: number;
  errors: string[];
  results: SurplusStockResultItem[];
}

export interface SurplusBulkUploadResponse {
  success: boolean;
  message?: string;
  data?: SurplusBulkUploadData;
  timestamp?: string;
}

const parseNdjsonOrJson = <T>(raw: any): T[] => {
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

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // Fallback to NDJSON lines
      }
    }

    if (trimmed.startsWith('{') && trimmed.endsWith('}') && !trimmed.includes('\n')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && Array.isArray(parsed.data)) return parsed.data;
        if (parsed && Array.isArray(parsed.items)) return parsed.items;
        return [parsed as T];
      } catch {
        // Fallback to NDJSON lines
      }
    }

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
        console.warn('NDJSON line parse warning:', line, e);
      }
    }
    return results;
  }
  return [];
};

const extractFilename = (headers: any, fallback: string): string => {
  const disposition = headers?.['content-disposition'] || headers?.['Content-Disposition'];
  if (!disposition) return fallback;
  const match = String(disposition).match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1].trim());
    } catch {
      return match[1].trim();
    }
  }
  return fallback;
};

export const surplusStockService = {
  /**
   * 1. Fetch active warehouse locations (NDJSON)
   * GET /stock/location/active
   */
  getActiveLocations: async (): Promise<ActiveStockLocation[]> => {
    const response = await axiosInstance.get('/stock/location/active', {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    const list = parseNdjsonOrJson<ActiveStockLocation>(response.data);
    return list.filter((loc) => loc && loc.id !== undefined && loc.locationCode);
  },

  /**
   * 2. Search catalog products via shared flexible case-insensitive & keyword helper
   * Enforces minimum 3 characters before firing API requests.
   */
  searchProducts: async (query: string): Promise<SurplusProductSearchItem[]> => {
    const items = await searchCatalogProductsFlexible(query, {
      minLength: 3,
      limit: 150,
    });
    return items as SurplusProductSearchItem[];
  },

  /**
   * 3. Add single surplus stock (without purchaseCost parameter)
   * POST /stock/surplus
   */
  createSurplusStock: async (
    payload: CreateSurplusStockPayload
  ): Promise<CreateSurplusStockResponse> => {
    const body: CreateSurplusStockPayload = {
      locationId: payload.locationId,
      locationCode: payload.locationCode,
      productId: payload.productId,
      sku: payload.sku,
      quantity: payload.quantity,
      remarks: payload.remarks,
    };

    const response = await axiosInstance.post<CreateSurplusStockResponse>(
      '/stock/surplus',
      body,
      {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, */*',
        },
      }
    );
    return response.data;
  },

  /**
   * 4. Download Bulk Surplus Stock Excel Template
   * GET /stock/surplus/template
   */
  downloadTemplate: async (): Promise<{ blob: Blob; fileName: string }> => {
    const response = await axiosInstance.get('/stock/surplus/template', {
      responseType: 'blob',
      headers: {
        Accept: '*/*',
      },
    });

    const contentType = String(response.headers?.['content-type'] || '');
    if (contentType.includes('application/json') && response.data instanceof Blob) {
      const errText = await response.data.text();
      let msg = 'Failed to download template';
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.message || parsed.error || msg;
      } catch {
        if (errText) msg = errText;
      }
      throw new Error(msg);
    }

    const fileName = extractFilename(response.headers, 'surplus_stock_template.xlsx');
    return { blob: response.data, fileName };
  },

  /**
   * 5. Bulk Upload Surplus Stock Excel File
   * POST /stock/surplus/upload (multipart/form-data)
   */
  uploadBulkFile: async (file: File): Promise<SurplusBulkUploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post<SurplusBulkUploadResponse>(
      '/stock/surplus/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: '*/*',
        },
      }
    );
    return response.data;
  },
};
