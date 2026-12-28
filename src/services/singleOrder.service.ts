import axiosInstance from '@/lib/axios';
import { searchCatalogProductsFlexible } from '@/lib/productCatalogSearch';

export interface BusinessUnitItem {
  id: number;
  clientId: number;
  unitCode?: string;
  unitName?: string;
  merchantId?: string | null;
  legalName?: string;
  dispatchWithinDays?: number;
  deliverWithinDays?: number;
  hasOwnProductCode?: boolean;
  hasMultiProductOrder?: boolean;
  hasProgram?: boolean;
  status?: number;
}

export interface ClientItem {
  id: number;
  clientCode: string;
  clientName: string;
  legalName?: string;
  logoUrl?: string;
  status?: number;
  remarks?: string;
  businessUnits?: BusinessUnitItem[];
}

export interface ClientProductShareItem {
  clientShareId: number;
  clientId: number;
  businessUnitId?: number;
  productId: number;
  skuId?: number;
  clientSkuCode: string;
  minQty?: number;
  sellingPrice?: number;
  lakeePrice?: number;
  basePrice?: number;
  shippingPrice?: number;
  taxPrice?: number;
  isListed?: boolean;
  shareStatus?: string;
  status?: boolean;
}

export interface CatalogProduct {
  id: number;
  baseProductName: string;
  defaultSku: string;
  productTypeId?: number;
  sellingPrice?: number;
  basePrice?: number;
  price?: number;
}

export interface CatalogSku {
  skuId: number;
  skuCode: string;
  price?: number;
}

export interface ProductDetail {
  id: number;
  baseProductName: string;
  defaultSku?: string;
  brandName?: string;
  categoryPath?: string;
  sellingPrice?: number;
  mrp?: number;
  costPrice?: number;
}

export interface ProgramItem {
  id: number;
  businessUnitId: number;
  programCode: string;
  programName: string;
  programLabel: string;
  poweredByDescription?: string;
  allowRpi?: boolean;
  status?: number;
}

export interface SingleOrderPayloadItem {
  merchant_id: string;
  client_order_id: string;
  order_date: string;
  customer_details: {
    customer_name: string;
    customer_email: string;
    customer_mobile: number;
    alternate_number?: number;
    address_details: {
      ship_to_name: string;
      address_line1: string;
      address_line2?: string;
      address_line3?: string;
      address_line4?: string;
      landmark?: string;
      city: string;
      state: string;
      pincode: number;
    };
  };
  product_details: {
    client_product_code: string;
    product_name: string;
    quantity: number;
  };
  additional_info?: {
    program_name?: string;
    po_number?: string;
    invoice_price?: string;
    redemption_details?: {
      redemption_type?: string;
      points?: number;
      amount?: number;
    };
  };
}

export interface SingleOrderCreateResponse {
  status: string;
  code: string;
  message: string;
  data?: {
    batch_no?: string;
    total_orders?: string;
    pass_orders?: string;
    fail_orders?: string;
    fail_orders_details?: any[];
    pass_orders_details?: {
      client_order_id: string;
      lakee_order_id?: string;
      status?: string;
      remarks?: string;
    }[];
  };
}

export interface DirectSingleOrderCustomerAddress {
  ship_to_name: string;
  address_line1: string;
  address_line2?: string;
  address_line3?: string;
  address_line4?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
}

export interface DirectSingleOrderCustomerDetails {
  customer_name: string;
  customer_email: string;
  customer_mobile: string;
  alternate_number?: string;
  address_details: DirectSingleOrderCustomerAddress;
}

export interface DirectSingleOrderItem {
  client_product_code: string;
  product_name: string;
  quantity: number;
  unit_price?: number;
  remarks?: string;
}

export interface DirectSingleOrderAdditionalInfo {
  program_name?: string;
  po_number?: string;
  remarks?: string;
}

export interface DirectSingleOrderPayload {
  client_id: number;
  business_unit_id: number;
  program_id?: number | null;
  program_name?: string;
  client_order_id: string;
  order_date: string;
  po_number?: string;
  customer_details: DirectSingleOrderCustomerDetails;
  product_details: DirectSingleOrderItem;
  items: DirectSingleOrderItem[];
  additional_info?: DirectSingleOrderAdditionalInfo;
}

export interface DirectSingleOrderResponse {
  success: boolean;
  message: string;
  data: {
    batch_id: number;
    batch_no: string;
    client_order_id: string;
    client_id: number;
    business_unit_id: number;
    total_items: number;
    status: string;
    message?: string;
  };
  timestamp: string;
}

// cURL Logging Helpers for Single Order Operations
const logCurlRequest = (method: string, endpoint: string, body?: any) => {
  if (typeof window === 'undefined') return;
  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';
  const swaggerUrl = `https://v2.lakeetech.com${endpoint}`;
  const origin = window.location.origin;
  const proxyUrl = `${origin}/api/proxy${endpoint}`;

  let bodyStr = '';
  if (body) {
    bodyStr = ` \
  -d '${JSON.stringify(body, null, 2)}'`;
  }

  const swaggerCurl = `curl -X '${method}' \
  '${swaggerUrl}' \
  -H 'accept: application/json' \
  -H 'Authorization: Bearer ${token}' \
  -H 'Content-Type: application/json'${bodyStr}`;
  const proxyCurl = `curl -X '${method}' \
  '${proxyUrl}' \
  -H 'accept: application/json' \
  -H 'Authorization: Bearer ${token}' \
  -H 'Content-Type: application/json'${bodyStr}`;

  console.groupCollapsed(`%c🌐 API cURL [${method}] ${endpoint}`, 'color: #10b981; font-weight: bold;');
  console.log('%cDirect Backend (Swagger / Production):', 'color: #10b981; font-weight: bold;');
  console.log(swaggerCurl);
  console.log('%cLocal Proxy (Browser Network):', 'color: #6366f1; font-weight: bold;');
  console.log(proxyCurl);
  if (body) console.log('%cPayload Body:', 'color: #f59e0b; font-weight: bold;', body);
  console.groupEnd();
};

const logCurlResponse = (method: string, endpoint: string, status: number, data: any) => {
  if (typeof window === 'undefined') return;
  console.groupCollapsed(`%c✅ Response [${status}] ${method} ${endpoint}`, 'color: #10b981; font-weight: bold;');
  console.log('%cStatus Code:', 'color: #10b981;', status);
  console.log('%cResponse Body:', 'color: #0284c7; font-weight: bold;', data);
  console.groupEnd();
};

const logCurlError = (method: string, endpoint: string, error: any) => {
  if (typeof window === 'undefined') return;
  const status = error?.response?.status || 'ERR';
  const errData = error?.response?.data || error?.message;
  console.groupCollapsed(`%c❌ Error [${status}] ${method} ${endpoint}`, 'color: #ef4444; font-weight: bold;');
  console.log('%cStatus Code:', 'color: #ef4444;', status);
  console.log('%cError Details:', 'color: #ef4444; font-weight: bold;', errData);
  console.groupEnd();
};

// Helper to parse NDJSON or JSON array/object responses
function parseNdjsonOrJson<T>(rawData: any): T[] {
  if (!rawData) return [];

  if (Array.isArray(rawData)) {
    return rawData;
  }

  if (typeof rawData === 'object' && rawData.data && Array.isArray(rawData.data)) {
    return rawData.data;
  }

  if (typeof rawData === 'string') {
    const trimmed = rawData.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // Fall through
      }
    }
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && parsed.data && Array.isArray(parsed.data)) {
          return parsed.data;
        }
        if (parsed && typeof parsed === 'object') {
          return [parsed as T];
        }
      } catch {
        // Fall through
      }
    }

    const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const records: T[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed && typeof parsed === 'object') {
          if (parsed.data && Array.isArray(parsed.data)) {
            return parsed.data;
          }
          records.push(parsed);
        }
      } catch (e) {
        // Not JSON
      }
    }
    return records;
  }

  return [];
}

export const singleOrderService = {
  // 1. GET Clients List
  getClients: async (): Promise<ClientItem[]> => {
    const response = await axiosInstance.get('/client', {
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });
    return parseNdjsonOrJson<ClientItem>(response.data);
  },

  // 2. GET Shared Products for Client
  getClientProducts: async (clientId: number): Promise<ClientProductShareItem[]> => {
    const response = await axiosInstance.get(`/prod/client-product-share/client/${clientId}`, {
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });
    return parseNdjsonOrJson<ClientProductShareItem>(response.data);
  },

  // 3. GET Detailed Product Info
  getProductDetail: async (productId: number): Promise<ProductDetail | null> => {
    try {
      const response = await axiosInstance.get(`/prod/products/${productId}`, {
        headers: {
          accept: 'application/json, */*',
        },
      });
      const data = response.data;
      if (data?.success && data?.data) {
        return data.data;
      }
      return data;
    } catch (err) {
      console.warn(`Failed to fetch product detail for id ${productId}:`, err);
      return null;
    }
  },

  // 4. GET Programs for Business Unit
  getPrograms: async (businessUnitId: number): Promise<ProgramItem[]> => {
    const response = await axiosInstance.get(`/client/program/${businessUnitId}`, {
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });
    return parseNdjsonOrJson<ProgramItem>(response.data);
  },

  // 5. POST Create Single Order
  createSingleOrder: async (payload: SingleOrderPayloadItem[]): Promise<SingleOrderCreateResponse> => {
    const response = await axiosInstance.post('/order/create', payload, {
      headers: {
        'Content-Type': 'application/json',
        accept: '*/*',
      },
    });
    return response.data;
  },
  // 6. POST Direct Single Order (/order/single-order)
  createDirectSingleOrder: async (payload: DirectSingleOrderPayload): Promise<DirectSingleOrderResponse> => {
    const endpoint = '/order/single-order';
    logCurlRequest('POST', endpoint, payload);

    try {
      const response = await axiosInstance.post<DirectSingleOrderResponse>(endpoint, payload, {
        headers: {
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
      });
      logCurlResponse('POST', endpoint, response.status, response.data);
      return response.data;
    } catch (error: any) {
      logCurlError('POST', endpoint, error);
      throw error;
    }
  },

  // 7. GET All Products Catalog (/prod/products)
  getAllCatalogProducts: async (): Promise<CatalogProduct[]> => {
    const endpoint = '/prod/products';
    logCurlRequest('GET', endpoint);
    try {
      const response = await axiosInstance.get(endpoint, {
        headers: {
          accept: 'application/x-ndjson, application/json, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjsonOrJson<CatalogProduct>(response.data);
      logCurlResponse('GET', endpoint, response.status, parsed);
      return parsed;
    } catch (error: any) {
      logCurlError('GET', endpoint, error);
      return [];
    }
  },

  // 8. Search Catalog Products (min 3 chars, case-insensitive, multi-keyword)
  searchCatalogProducts: async (query: string): Promise<CatalogProduct[]> => {
    const items = await searchCatalogProductsFlexible(query, {
      minLength: 3,
      limit: 150,
    });
    return items as CatalogProduct[];
  },

  // 9. GET SKUs for a Product (/prod/sku/product/:productId)
  getProductSkus: async (productId: number): Promise<CatalogSku[]> => {
    const endpoint = `/prod/sku/product/${productId}`;
    logCurlRequest('GET', endpoint);
    try {
      const response = await axiosInstance.get(endpoint, {
        headers: {
          accept: 'application/x-ndjson, application/json, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjsonOrJson<CatalogSku>(response.data);
      logCurlResponse('GET', endpoint, response.status, parsed);
      return parsed;
    } catch (error: any) {
      logCurlError('GET', endpoint, error);
      return [];
    }
  },
};

