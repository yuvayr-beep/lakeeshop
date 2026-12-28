import axiosInstance from '@/lib/axios';

// NDJSON & JSON Parser helper
export const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') return [raw];
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return trimmed
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return line;
          }
        });
    }
  }
  return [];
};

// ============================================================================
// 1. COST PRICE INTERFACES
// ============================================================================

export interface ProductCostItem {
  id: number;
  defaultSku: string;
  baseProductName: string;
  mrp: number;
  costPrice: number;
  defaultCourierPrice: number;
  hsnCode?: string;
  taxPercentage?: number;
  active: boolean;
  brand?: string;
}

export interface ProductCostFilterParams {
  page?: number;
  sizeParam?: number;
  minCostPrice?: number;
  maxCostPrice?: number;
  sku?: string;
  name?: string;
  brand?: string;
}

export interface UpdateProductCostPayload {
  baseProductName?: string;
  mrp?: number;
  costPrice?: number;
  defaultCourierPrice?: number;
  hsnCode?: string;
  taxPercentage?: number;
  active?: boolean;
}

export interface SupplierProductShareItem {
  id: number;
  supplierId: number;
  supplierName?: string;
  productId: number;
  sku?: string;
  productName?: string;
  supplierPrice: number;
  moq?: number;
  leadTimeDays?: number;
  isPreferred?: boolean;
  shareStatus?: 'DRAFT' | 'APPROVED' | 'BLOCKED' | string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SupplierPriceHistoryItem {
  id?: number;
  supplierId?: number;
  supplierName?: string;
  sku?: string;
  productName?: string;
  oldPrice?: number;
  newPrice?: number;
  reason?: string;
  updatedBy?: string;
  timestamp?: string;
  createdAt?: string;
}

export interface SupplierFilterOption {
  id: number;
  name?: string;
  supplierName?: string;
  registeredCompanyName?: string;
  tradeName?: string;
}

// ============================================================================
// 2. COURIER PRICE INTERFACES
// ============================================================================

export interface CourierActualCostItem {
  id: number;
  courierCode: string;
  courierName?: string;
  awbNumber: string;
  billedWeight: number;
  actualCost: number;
  createdAt?: string;
  createdByName?: string;
  updatedAt?: string;
}

export interface ProposedAveragePriceItem {
  productId: number;
  productCode: string;
  productName: string;
  proposedAverageCourierPrice: number;
  referenceMonth: string;
  shipmentCount: number;
  totalShipmentsInMonth: number;
}

export interface CourierPartnerOption {
  id: number;
  courierCode: string;
  courierName: string;
  active?: boolean;
}

// ============================================================================
// 3. SALES PRICES INTERFACES
// ============================================================================

export interface ClientProductShareItem {
  id: number;
  clientId: number;
  clientName?: string;
  productId: number;
  sku?: string;
  productName?: string;
  clientUnitPrice: number;
  clientUnitCourierPrice: number;
  lakeeUnitPrice: number;
  lakeeUnitCourierPrice: number;
  commissionPercentage: number;
  shareStatus: 'DRAFT' | 'APPROVED' | 'BLOCKED' | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClientFilterOption {
  id: number;
  clientCode?: string;
  clientName?: string;
  legalName?: string;
  status?: number;
}

export interface OrderChildOrderItem {
  childOrderId?: number;
  id?: number;
  parentOrderId: number;
  childOrderRefNo?: string;
  clientId?: number;
  clientName?: string;
  productId?: number;
  productCode?: string;
  productName?: string;
  quantity: number;
  clientUnitPrice: number;
  clientUnitCourierPrice: number;
  lakeeUnitPrice: number;
  lakeeUnitCourierPrice: number;
  commissionPercentage: number;
  taxableAmount?: number;
  taxAmount?: number;
  totalAmount?: number;
  hsnCode?: string;
  taxPercentage?: number;
  predefinedCost?: number;
  packStatus?: string;
  createdDate?: string;
}

export interface ChildOrderUpdateRequest {
  parentOrderId?: number;
  clientId?: number;
  productId?: number;
  productCode?: string;
  productName?: string;
  quantity?: number;
  clientUnitPrice?: number;
  clientUnitCourierPrice?: number;
  lakeeUnitPrice?: number;
  lakeeUnitCourierPrice?: number;
  commissionPercentage?: number;
  taxableAmount?: number;
  taxAmount?: number;
  totalAmount?: number;
  hsnCode?: string;
  taxPercentage?: number;
  predefinedCost?: number;
}

// ============================================================================
// SERVICE IMPLEMENTATION
// ============================================================================

export const pricingService = {
  // --------------------------------------------------------------------------
  // MENU 1: COST PRICE MANAGEMENT
  // --------------------------------------------------------------------------

  /**
   * 1.1 List Products & Master Cost Prices
   * GET /prod/products
   */
  getProducts: async (
    params: ProductCostFilterParams = {}
  ): Promise<{ items: ProductCostItem[]; totalCount: number }> => {
    const queryParams: Record<string, any> = {};
    if (params.page !== undefined) queryParams.page = params.page;
    if (params.sizeParam !== undefined) queryParams.sizeParam = params.sizeParam;
    if (params.minCostPrice !== undefined && params.minCostPrice !== null)
      queryParams.minCostPrice = params.minCostPrice;
    if (params.maxCostPrice !== undefined && params.maxCostPrice !== null)
      queryParams.maxCostPrice = params.maxCostPrice;
    if (params.sku) queryParams.sku = params.sku;
    if (params.name) queryParams.name = params.name;
    if (params.brand) queryParams.brand = params.brand;

    const response = await axiosInstance.get('/prod/products', {
      params: queryParams,
      headers: { Accept: 'application/x-ndjson, application/json' },
    });

    const totalHeader =
      response.headers['x-total-count'] ||
      response.headers['X-Total-Count'] ||
      response.headers['total-count'];
    const totalCount = totalHeader ? parseInt(totalHeader, 10) : 0;

    const items = parseNdjson(response.data) as ProductCostItem[];
    return {
      items,
      totalCount: totalCount || items.length,
    };
  },

  /**
   * 1.2 Edit Single Product Master Cost Price
   * PUT /prod/products/{skuOrId}
   */
  updateProductCostPrice: async (
    skuOrId: string | number,
    payload: UpdateProductCostPayload
  ): Promise<any> => {
    const response = await axiosInstance.put(`/prod/products/${skuOrId}`, payload, {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  },

  /**
   * 1.3 Download Dynamic Cost Edit Template
   * POST /prod/products/edit-template
   */
  downloadProductCostTemplate: async (payload: {
    fields: string[];
    skus?: string[];
  }): Promise<void> => {
    const response = await axiosInstance.post('/prod/products/edit-template', payload, {
      responseType: 'blob',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `product_cost_edit_template_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 1.4 Upload Edited Cost Spreadsheet
   * POST /prod/products/edit-upload
   */
  uploadProductCostFile: async (file: File): Promise<any[]> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post('/prod/products/edit-upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'text',
      transformResponse: [(data) => data],
    });

    return parseNdjson(response.data);
  },

  /**
   * 1.5 List Supplier Contract Share Prices (Paginated)
   * GET /prod/supplier-product-share/paginated
   */
  getSupplierProductShares: async (params: {
    supplierId?: number;
    sku?: string;
    shareStatus?: string;
    page?: number;
    size?: number;
  } = {}): Promise<{ items: SupplierProductShareItem[]; totalCount: number }> => {
    const queryParams: Record<string, any> = {
      page: params.page ?? 0,
      size: params.size ?? 20,
    };
    if (params.supplierId) queryParams.supplierId = params.supplierId;
    if (params.sku) queryParams.sku = params.sku;
    if (params.shareStatus && params.shareStatus !== 'ALL') queryParams.shareStatus = params.shareStatus;

    const response = await axiosInstance.get('/prod/supplier-product-share/paginated', {
      params: queryParams,
      headers: { Accept: 'application/x-ndjson, application/json' },
    });

    const totalHeader =
      response.headers['x-total-count'] ||
      response.headers['X-Total-Count'];
    const totalCount = totalHeader ? parseInt(totalHeader, 10) : 0;
    const items = parseNdjson(response.data) as SupplierProductShareItem[];

    return {
      items,
      totalCount: totalCount || items.length,
    };
  },

  /**
   * 1.6 Edit Supplier Contract Share Cost
   * PUT /prod/supplier-product-share/{id}
   */
  updateSupplierProductShare: async (
    id: number,
    payload: Partial<SupplierProductShareItem>
  ): Promise<any> => {
    const response = await axiosInstance.put(`/prod/supplier-product-share/${id}`, payload, {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  },

  /**
   * 1.7 Cost Price Audit & Timeline History
   * GET /prod/supplier-product-share/price-history
   */
  getSupplierPriceHistory: async (params: {
    supplierId?: number;
    sku?: string;
    page?: number;
    size?: number;
  } = {}): Promise<SupplierPriceHistoryItem[]> => {
    const response = await axiosInstance.get('/prod/supplier-product-share/price-history', {
      params,
      headers: { Accept: 'application/x-ndjson, application/json' },
    });
    return parseNdjson(response.data);
  },

  /**
   * Supplier Options for dropdown
   * GET /vendor/suppliers
   */
  getSuppliers: async (): Promise<SupplierFilterOption[]> => {
    try {
      const response = await axiosInstance.get('/vendor/suppliers', {
        headers: { Accept: 'application/x-ndjson, application/json' },
      });
      return parseNdjson(response.data);
    } catch (err) {
      console.warn('Failed to fetch suppliers from /vendor/suppliers:', err);
      return [];
    }
  },

  // --------------------------------------------------------------------------
  // MENU 2: COURIER PRICE MANAGEMENT
  // --------------------------------------------------------------------------

  /**
   * 2.1 Download Courier Bill Upload Template
   * GET /courier/actuals/template
   */
  downloadCourierBillTemplate: async (): Promise<void> => {
    const response = await axiosInstance.get('/courier/actuals/template', {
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
    link.download = `courier_actuals_upload_template.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 2.2 Upload Carrier Bill (Actuals)
   * POST /courier/actuals/upload
   */
  uploadCourierBill: async (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post('/courier/actuals/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  /**
   * 2.3 List Courier Actuals
   * GET /courier/actuals
   */
  getCourierActuals: async (params: {
    courierCode?: string;
    awbNumber?: string;
  } = {}): Promise<CourierActualCostItem[]> => {
    const queryParams: Record<string, string> = {};
    if (params.courierCode && params.courierCode !== 'ALL') queryParams.courierCode = params.courierCode;
    if (params.awbNumber) queryParams.awbNumber = params.awbNumber;

    const response = await axiosInstance.get('/courier/actuals', {
      params: queryParams,
      headers: { Accept: 'application/x-ndjson, application/json' },
    });
    return parseNdjson(response.data);
  },

  /**
   * 2.4 Edit Single AWB Actual Cost
   * PUT /courier/actuals/{id}
   */
  updateCourierActual: async (
    id: number,
    payload: {
      courierCode: string;
      awbNumber: string;
      billedWeight: number;
      actualCost: number;
    }
  ): Promise<any> => {
    const response = await axiosInstance.put(`/courier/actuals/${id}`, payload, {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  },

  /**
   * 2.5 Delete Single AWB Actual Cost
   * DELETE /courier/actuals/{id}
   */
  deleteCourierActual: async (id: number): Promise<any> => {
    const response = await axiosInstance.delete(`/courier/actuals/${id}`);
    return response.data;
  },

  /**
   * 2.6 View Derived Courier Prices (IQR Outliers Engine)
   * GET /courier/actuals/proposed-average-prices
   */
  getProposedAveragePrices: async (): Promise<ProposedAveragePriceItem[]> => {
    const response = await axiosInstance.get('/courier/actuals/proposed-average-prices', {
      headers: { Accept: 'application/json' },
    });

    const resData = response.data;
    if (Array.isArray(resData)) return resData;
    if (Array.isArray(resData?.data)) return resData.data;
    if (resData?.data && typeof resData.data === 'object') return [resData.data];
    return [];
  },

  /**
   * 2.7 Bulk Commit Reconciled Average Courier Prices
   * POST /prod/average-courier-prices/bulk?userId={userId}
   */
  bulkCommitAveragePrices: async (
    items: { productId: number; averageCourierPrice: number }[],
    userId: number = 1
  ): Promise<any> => {
    const response = await axiosInstance.post(
      `/prod/average-courier-prices/bulk?userId=${userId}`,
      items,
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data;
  },

  /**
   * 2.8 Edit Single Product Average Courier Price
   * PUT /prod/average-courier-prices/{productId}?userId={userId}
   */
  updateProductAverageCourierPrice: async (
    productId: number,
    payload: { averageCourierPrice: number; changeReason?: string },
    userId: number = 1
  ): Promise<any> => {
    const response = await axiosInstance.put(
      `/prod/average-courier-prices/${productId}?userId=${userId}`,
      payload,
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data;
  },

  /**
   * 2.9 Blanket Percentage Increase
   * POST /prod/average-courier-prices/increase-by-percentage?percentage={percentage}&userId={userId}
   */
  increaseAveragePricesByPercentage: async (
    percentage: number,
    userId: number = 1
  ): Promise<any> => {
    const response = await axiosInstance.post(
      `/prod/average-courier-prices/increase-by-percentage?percentage=${percentage}&userId=${userId}`
    );
    return response.data;
  },

  /**
   * Courier Partners Options
   * GET /courier/partners
   */
  getCourierPartners: async (): Promise<CourierPartnerOption[]> => {
    try {
      const response = await axiosInstance.get('/courier/partners', {
        headers: { Accept: 'application/x-ndjson, application/json' },
      });
      return parseNdjson(response.data);
    } catch {
      return [
        { id: 1, courierCode: 'BD', courierName: 'Blue Dart' },
        { id: 2, courierCode: 'DELHIVERY', courierName: 'Delhivery' },
        { id: 3, courierCode: 'XPRESSBEES', courierName: 'Xpressbees' },
        { id: 4, courierCode: 'EKART', courierName: 'Ekart' },
        { id: 5, courierCode: 'SHADOWFAX', courierName: 'Shadowfax' },
        { id: 6, courierCode: 'DTDC', courierName: 'DTDC' },
      ];
    }
  },

  // --------------------------------------------------------------------------
  // MENU 3: SALES PRICES MANAGEMENT
  // --------------------------------------------------------------------------

  /**
   * 3.1 List Client Product Shares (Paginated)
   * GET /prod/client-product-share/paginated
   */
  getClientProductShares: async (params: {
    clientId?: number;
    sku?: string;
    shareStatus?: string;
    page?: number;
    size?: number;
  } = {}): Promise<{ items: ClientProductShareItem[]; totalCount: number }> => {
    const queryParams: Record<string, any> = {
      page: params.page ?? 0,
      size: params.size ?? 20,
    };
    if (params.clientId) queryParams.clientId = params.clientId;
    if (params.sku) queryParams.sku = params.sku;
    if (params.shareStatus && params.shareStatus !== 'ALL') queryParams.shareStatus = params.shareStatus;

    const response = await axiosInstance.get('/prod/client-product-share/paginated', {
      params: queryParams,
      headers: { Accept: 'application/x-ndjson, application/json' },
    });

    const totalHeader =
      response.headers['x-total-count'] ||
      response.headers['X-Total-Count'];
    const totalCount = totalHeader ? parseInt(totalHeader, 10) : 0;
    const items = parseNdjson(response.data) as ClientProductShareItem[];

    return {
      items,
      totalCount: totalCount || items.length,
    };
  },

  /**
   * 3.2 Edit Single Client Share Sales Price
   * PUT /prod/client-product-share/{id}
   */
  updateClientProductShare: async (
    id: number,
    payload: Partial<ClientProductShareItem>
  ): Promise<any> => {
    const response = await axiosInstance.put(`/prod/client-product-share/${id}`, payload, {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  },

  /**
   * 3.3 Download Client Price Change Template
   * GET /prod/client-product-share/price-change/template
   */
  downloadClientPriceTemplate: async (): Promise<void> => {
    const response = await axiosInstance.get('/prod/client-product-share/price-change/template', {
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
    link.download = `client_price_change_template_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 3.4 Upload Client Price Change Spreadsheet
   * POST /prod/client-product-share/price-change/upload
   */
  uploadClientPriceFile: async (file: File): Promise<any[]> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post('/prod/client-product-share/price-change/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'text',
      transformResponse: [(data) => data],
    });

    return parseNdjson(response.data);
  },

  /**
   * 3.5 List Order Child Orders (Line Items)
   * GET /order/child-orders/parent/{parentOrderId}
   */
  getOrderChildOrders: async (parentOrderId: number | string): Promise<OrderChildOrderItem[]> => {
    const response = await axiosInstance.get(`/order/child-orders/parent/${parentOrderId}`, {
      headers: { Accept: 'application/x-ndjson, application/json' },
    });
    return parseNdjson(response.data);
  },

  /**
   * 3.6 Edit Single Order Line Sales Price
   * PUT /order/child-orders/{childOrderId}
   */
  updateOrderChildOrder: async (
    childOrderId: number | string,
    payload: ChildOrderUpdateRequest
  ): Promise<any> => {
    const response = await axiosInstance.put(`/order/child-orders/${childOrderId}`, payload, {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  },

  /**
   * 3.7 Download Order Dynamic Edit Template
   * POST /order/parent-orders/edit-template
   */
  downloadOrderEditTemplate: async (payload: {
    fields: string[];
    childOrderRefNos?: string[];
  }): Promise<void> => {
    const response = await axiosInstance.post('/order/parent-orders/edit-template', payload, {
      responseType: 'blob',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `order_edit_template_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 3.8 Upload Order Edits Excel
   * POST /order/parent-orders/edit-upload
   */
  uploadOrderEditFile: async (file: File): Promise<any[]> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post('/order/parent-orders/edit-upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'text',
      transformResponse: [(data) => data],
    });

    return parseNdjson(response.data);
  },

  /**
   * Clients Options
   * GET /client
   */
  getClients: async (): Promise<ClientFilterOption[]> => {
    try {
      const response = await axiosInstance.get('/client', {
        headers: { Accept: 'application/x-ndjson, application/json' },
      });
      return parseNdjson(response.data);
    } catch (err) {
      console.warn('Failed to fetch clients from /client:', err);
      return [];
    }
  },
};
