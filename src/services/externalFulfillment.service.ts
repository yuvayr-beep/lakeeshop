import axiosInstance from '@/lib/axios';
import {
  MarkExternalFulfillmentRequestDto,
  MarkExternalFulfillmentResponseDto,
  UpdateExternalShippingParams,
  ExternalBulkUploadResponse,
  ApiResponse,
  BrandSummary,
  BrandDetail,
  PendingExternalOrdersParams,
  SendToSupplierParams,
  SupplierDispatchSummaryDto,
  ExternalSupplierBatchLog,
} from '@/types/externalFulfillment';

export const EXTERNAL_DOWNLOAD_BASE_URL = 'https://newdownload.lakeeshop.com/';

/**
 * Builds direct production download URL for stored relative excelFilePath values.
 */
export const buildExternalDownloadUrl = (excelFilePath?: string | null): string | null => {
  if (!excelFilePath || !excelFilePath.trim()) return null;
  const cleanPath = excelFilePath.trim().replace(/^\/+/, '');
  if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
  return `${EXTERNAL_DOWNLOAD_BASE_URL}${cleanPath}`;
};

/**
 * Parses JSON (array, { data }, single object) or multi-line NDJSON responses uniformly.
 */
const parseJsonOrNdjson = <T = any>(raw: any): T[] => {
  const items: T[] = [];

  const pushParsed = (parsed: any) => {
    if (!parsed) return;
    if (Array.isArray(parsed)) {
      items.push(...parsed);
    } else if (typeof parsed === 'object') {
      if (Array.isArray(parsed.data)) {
        items.push(...parsed.data);
      } else if (parsed.data && typeof parsed.data === 'object') {
        items.push(parsed.data);
      } else {
        items.push(parsed);
      }
    }
  };

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return items;

    try {
      const parsed = JSON.parse(trimmed);
      pushParsed(parsed);
      if (items.length > 0) return items;
    } catch {
      // Fallback to line-by-line NDJSON parsing
    }

    trimmed.split(/\r?\n/).forEach((line) => {
      const l = line.trim();
      if (!l) return;
      try {
        pushParsed(JSON.parse(l));
      } catch {
        // Ignore malformed NDJSON line
      }
    });
    return items;
  }

  pushParsed(raw);
  return items;
};

const brandDetailCache = new Map<string, Promise<BrandDetail | null>>();

export interface SupplierOption {
  id: number;
  name?: string;
  legalName?: string;
  supplierCode?: string;
  status?: number;
}

export interface ResolvedExecutionTarget {
  input: string;
  executionId: string;
  executionRefNo: string;
  orderRefNo?: string | null;
  statusItem?: any;
}

export interface ResolveExecutionResult {
  resolved: ResolvedExecutionTarget[];
  errors: { input: string; message: string }[];
}

export interface ExternalOrdersExcelParams extends PendingExternalOrdersParams {
  fulfillmentSource?: number | string;
  search?: string;
  status?: number | string;
  supplierFormat?: boolean;
}

const buildPendingSupplierQueryParams = (
  params?: PendingExternalOrdersParams
): Record<string, any> => {
  const queryParams: Record<string, any> = {};
  if (!params) return queryParams;

  if (
    params.brandId !== undefined &&
    params.brandId !== null &&
    String(params.brandId) !== 'ALL' &&
    String(params.brandId) !== ''
  ) {
    queryParams.brandId = params.brandId;
  }
  if (params.clientId !== undefined && params.clientId !== null && String(params.clientId) !== '') {
    queryParams.clientId = params.clientId;
  }
  if (
    params.businessUnitId !== undefined &&
    params.businessUnitId !== null &&
    String(params.businessUnitId) !== ''
  ) {
    queryParams.businessUnitId = params.businessUnitId;
  }
  if (params.shipMode && String(params.shipMode) !== 'ALL') {
    queryParams.shipMode = params.shipMode;
  }
  if (
    params.executionStatus !== undefined &&
    params.executionStatus !== null &&
    String(params.executionStatus) !== 'ALL' &&
    String(params.executionStatus) !== ''
  ) {
    queryParams.executionStatus = params.executionStatus;
  }
  if (
    params.externalFulfillmentType !== undefined &&
    params.externalFulfillmentType !== null &&
    String(params.externalFulfillmentType) !== ''
  ) {
    queryParams.externalFulfillmentType = params.externalFulfillmentType;
  }
  if (params.assignedDateFrom) {
    queryParams.assignedDateFrom = params.assignedDateFrom;
  }
  if (params.assignedDateTo) {
    queryParams.assignedDateTo = params.assignedDateTo;
  }
  if (params.orderDateFrom) {
    queryParams.orderDateFrom = params.orderDateFrom;
  }
  if (params.orderDateTo) {
    queryParams.orderDateTo = params.orderDateTo;
  }
  if (params.pendingAwbOnly !== undefined && params.pendingAwbOnly !== null) {
    queryParams.pendingAwbOnly = params.pendingAwbOnly;
  }
  if (
    params.emailSent !== undefined &&
    params.emailSent !== null &&
    String(params.emailSent) !== ''
  ) {
    queryParams.emailSent = params.emailSent;
  }
  if (params.executionRefNo) {
    queryParams.executionRefNo = params.executionRefNo;
  }
  if (params.packRefNo) {
    queryParams.packRefNo = params.packRefNo;
  }
  if (params.awbNumber) {
    queryParams.awbNumber = params.awbNumber;
  }

  return queryParams;
};

const buildExternalOrdersExcelQueryParams = (
  params?: ExternalOrdersExcelParams
): Record<string, any> => {
  const queryParams = buildPendingSupplierQueryParams(params);
  if (!params) return queryParams;

  if (
    params.status !== undefined &&
    params.status !== null &&
    String(params.status) !== 'ALL' &&
    String(params.status) !== ''
  ) {
    queryParams.status = params.status;
  }
  if (params.fulfillmentSource) {
    queryParams.fulfillmentSource = params.fulfillmentSource;
  }
  if (params.search) {
    queryParams.search = params.search;
  }
  if (params.supplierFormat !== undefined && params.supplierFormat !== null) {
    queryParams.supplierFormat = params.supplierFormat;
  }

  return queryParams;
};

const triggerBlobFileDownload = (
  blobData: BlobPart,
  headers: any,
  defaultFilename: string
): string => {
  let filename = defaultFilename;
  const contentDisposition = headers?.['content-disposition'];
  if (contentDisposition) {
    const filenameMatch = String(contentDisposition).match(
      /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i
    );
    if (filenameMatch && filenameMatch[1]) {
      try {
        filename = decodeURIComponent(filenameMatch[1].trim());
      } catch {
        filename = filenameMatch[1].trim();
      }
    }
  }

  const contentType =
    headers?.['content-type'] ||
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = new Blob([blobData], { type: String(contentType) });
  const downloadUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(downloadUrl);
  return filename;
};

/**
 * Extracts current authenticated user ID from JWT access token 'sub' field
 */
export const getAuthenticatedUserId = (): number => {
  if (typeof window === 'undefined') return 39;
  try {
    const token = localStorage.getItem('accessToken');
    if (token) {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1]));
        if (payload?.sub) {
          const parsed = parseInt(payload.sub, 10);
          if (!isNaN(parsed)) return parsed;
        }
      }
    }
    const storedId = localStorage.getItem('userId');
    if (storedId) {
      const parsed = parseInt(storedId, 10);
      if (!isNaN(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed to parse user ID from token:', e);
  }
  return 39; // fallback ID
};

// Helper to log cURL command matching Swagger / direct lakeetech API and local Next.js proxy
const logCurlRequest = (
  method: string,
  endpoint: string,
  queryParams?: Record<string, any>,
  body?: any,
  isMultipart = false
) => {
  if (typeof window === 'undefined') return;

  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';
  const userId = getAuthenticatedUserId();

  let queryString = '';
  if (queryParams && Object.keys(queryParams).length > 0) {
    const qs = Object.entries(queryParams)
      .filter(([_, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    if (qs) {
      queryString = `?${qs}`;
    }
  }

  const swaggerUrl = `https://v2.lakeetech.com${endpoint}${queryString}`;
  const origin = window.location.origin;
  const proxyUrl = `${origin}/api/proxy${endpoint}${queryString}`;

  let bodyStr = '';
  let contentTypeHeader = " \\\n  -H 'Content-Type: application/json'";
  if (isMultipart) {
    contentTypeHeader = " \\\n  -H 'Content-Type: multipart/form-data'";
    bodyStr = body ? ` \\\n  -F 'file=@<filename>'` : '';
  } else if (body !== undefined && body !== null) {
    bodyStr = ` \\\n  -d '${typeof body === 'string' ? body : JSON.stringify(body, null, 2)}'`;
  } else if (method === 'POST' || method === 'PUT') {
    bodyStr = ` \\\n  -d ''`;
  }

  const swaggerCurl = `curl -X '${method}' \\\n  '${swaggerUrl}' \\\n  -H 'accept: application/json' \\\n  -H 'Authorization: Bearer ${token}'${
    body || isMultipart ? contentTypeHeader : ''
  }${bodyStr}`;

  const proxyCurl = `curl -X '${method}' \\\n  '${proxyUrl}' \\\n  -H 'accept: application/json' \\\n  -H 'Authorization: Bearer ${token}'${
    body || isMultipart ? contentTypeHeader : ''
  }${bodyStr}`;

  console.groupCollapsed(
    `%c🌐 External Fulfillment cURL [${method}] ${endpoint}${queryString}`,
    'color: #3b82f6; font-weight: bold;'
  );
  console.log('%cDirect Backend (Swagger / Production):', 'color: #10b981; font-weight: bold;');
  console.log(swaggerCurl);
  console.log('%cLocal Proxy (Browser Network):', 'color: #6366f1; font-weight: bold;');
  console.log(proxyCurl);
  if (queryParams)
    console.log('%cQuery Parameters:', 'color: #8b5cf6; font-weight: bold;', queryParams);
  if (body) console.log('%cPayload Body:', 'color: #f59e0b; font-weight: bold;', body);
  console.groupEnd();
};

const logCurlResponse = (method: string, endpoint: string, status: number, data: any) => {
  if (typeof window === 'undefined') return;
  console.groupCollapsed(
    `%c✅ Response [${status}] ${method} ${endpoint}`,
    'color: #10b981; font-weight: bold;'
  );
  console.log('%cStatus Code:', 'color: #10b981;', status);
  console.log('%cResponse Data:', 'color: #0284c7; font-weight: bold;', data);
  console.groupEnd();
};

export const externalFulfillmentService = {
  /**
   * 1. Mark Execution as External Fulfillment (Single)
   * POST /order/external-fulfillment/{executionId}
   */
  async markExecutionExternal(
    executionId: number | string,
    payload: MarkExternalFulfillmentRequestDto
  ): Promise<ApiResponse<MarkExternalFulfillmentResponseDto>> {
    const endpoint = `/order/external-fulfillment/${executionId}`;

    logCurlRequest('POST', endpoint, undefined, payload);

    try {
      const response = await axiosInstance.post<ApiResponse<MarkExternalFulfillmentResponseDto>>(
        endpoint,
        payload
      );
      logCurlResponse('POST', endpoint, response.status, response.data);
      return response.data;
    } catch (err: any) {
      console.error(`Error marking execution ${executionId} as external:`, err);
      throw err;
    }
  },

  /**
   * 2. Bulk Upload: Mark Executions as External Fulfillment
   * POST /order/external-fulfillment/upload-mark
   */
  async uploadMarkExternal(file: File): Promise<ExternalBulkUploadResponse> {
    const endpoint = '/order/external-fulfillment/upload-mark';

    logCurlRequest('POST', endpoint, undefined, file.name, true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axiosInstance.post<ExternalBulkUploadResponse>(endpoint, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      logCurlResponse('POST', endpoint, response.status, response.data);
      return response.data;
    } catch (err: any) {
      console.error('Error uploading external mark spreadsheet:', err);
      throw err;
    }
  },

  /**
   * 3. Automated Batch Email Dispatch to Suppliers
   * POST /order/external-fulfillment/send-to-supplier
   */
  async sendOrdersToSupplier(
    params?: SendToSupplierParams
  ): Promise<ApiResponse<SupplierDispatchSummaryDto>> {
    const endpoint = '/order/external-fulfillment/send-to-supplier';

    const queryParams: Record<string, any> = {};
    if (
      params?.brandId !== undefined &&
      params?.brandId !== null &&
      String(params.brandId) !== 'ALL' &&
      String(params.brandId) !== ''
    ) {
      queryParams.brandId = params.brandId;
    }
    if (
      params?.clientId !== undefined &&
      params?.clientId !== null &&
      String(params.clientId) !== ''
    ) {
      queryParams.clientId = params.clientId;
    }
    if (params?.shipMode && String(params.shipMode) !== 'ALL') {
      queryParams.shipMode = params.shipMode;
    }
    if (params?.assignedDateFrom) {
      queryParams.assignedDateFrom = params.assignedDateFrom;
    }
    if (params?.assignedDateTo) {
      queryParams.assignedDateTo = params.assignedDateTo;
    }
    if (params?.pendingAwbOnly !== undefined && params?.pendingAwbOnly !== null) {
      queryParams.pendingAwbOnly = params.pendingAwbOnly;
    }
    if (params?.executionIds && params.executionIds.length > 0) {
      queryParams.executionIds = params.executionIds.join(',');
    }

    logCurlRequest(
      'POST',
      endpoint,
      Object.keys(queryParams).length > 0 ? queryParams : undefined,
      null
    );

    try {
      const response = await axiosInstance.post<ApiResponse<SupplierDispatchSummaryDto>>(
        endpoint,
        {},
        {
          params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
        }
      );
      logCurlResponse('POST', endpoint, response.status, response.data);
      return response.data;
    } catch (err: any) {
      console.error('Error triggering send-to-supplier batch:', err);
      throw err;
    }
  },

  /**
   * 4. Update External Shipping Details (Single)
   * PUT /order/external-fulfillment/{executionId}/shipping
   */
  async updateShipping(
    executionId: number | string,
    params: UpdateExternalShippingParams
  ): Promise<ApiResponse<any>> {
    const endpoint = `/order/external-fulfillment/${executionId}/shipping`;

    const queryParams: Record<string, any> = {
      awbNumber: params.awbNumber,
      courierId: params.courierId || 1,
    };
    if (params.externalCourierName) {
      queryParams.externalCourierName = params.externalCourierName;
    }

    logCurlRequest('PUT', endpoint, queryParams);

    try {
      const response = await axiosInstance.put<ApiResponse<any>>(
        endpoint,
        {},
        {
          params: queryParams,
        }
      );
      logCurlResponse('PUT', endpoint, response.status, response.data);
      return response.data;
    } catch (err: any) {
      console.error(`Error updating shipping for execution ${executionId}:`, err);
      throw err;
    }
  },

  /**
   * 5. Bulk Upload: Update External Shipping & AWB Numbers
   * POST /order/external-fulfillment/upload-shipping
   */
  async uploadShipping(file: File): Promise<ExternalBulkUploadResponse> {
    const endpoint = '/order/external-fulfillment/upload-shipping';

    logCurlRequest('POST', endpoint, undefined, file.name, true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axiosInstance.post<ExternalBulkUploadResponse>(endpoint, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      logCurlResponse('POST', endpoint, response.status, response.data);
      return response.data;
    } catch (err: any) {
      console.error('Error uploading shipping spreadsheet:', err);
      throw err;
    }
  },

  /**
   * 6. Mark External Execution as Delivered (Single)
   * PUT /order/external-fulfillment/{executionId}/delivered
   */
  async markDelivered(executionId: number | string, statusDate: string): Promise<ApiResponse<any>> {
    const endpoint = `/order/external-fulfillment/${executionId}/delivered`;

    logCurlRequest('PUT', endpoint, { statusDate });

    try {
      const response = await axiosInstance.put<ApiResponse<any>>(
        endpoint,
        {},
        {
          params: { statusDate },
        }
      );
      logCurlResponse('PUT', endpoint, response.status, response.data);
      return response.data;
    } catch (err: any) {
      console.error(`Error marking execution ${executionId} as delivered:`, err);
      throw err;
    }
  },

  /**
   * 7. Fetch active suppliers list from /vendor/suppliers
   * GET /vendor/suppliers
   */
  async getSuppliers(): Promise<SupplierOption[]> {
    const endpoint = '/vendor/suppliers';
    logCurlRequest('GET', endpoint);

    try {
      const response = await axiosInstance.get(endpoint, {
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<SupplierOption>(response.data);
      logCurlResponse('GET', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error('Failed to fetch suppliers from /vendor/suppliers:', err);
      return [];
    }
  },

  /**
   * 7b. Fetch External Fulfillment Executions from /order/executions
   * GET /order/executions?stockAssignDateFrom=...&stockAssignDateTo=...&isExternalFulfillment=true
   */
  async getExternalExecutions(params: {
    stockAssignDateFrom?: string;
    stockAssignDateTo?: string;
    isExternalFulfillment?: boolean;
  }): Promise<any[]> {
    const endpoint = '/order/executions';
    const queryParams: Record<string, any> = {
      isExternalFulfillment: params.isExternalFulfillment ?? true,
    };
    if (params.stockAssignDateFrom) {
      queryParams.stockAssignDateFrom = params.stockAssignDateFrom;
    }
    if (params.stockAssignDateTo) {
      queryParams.stockAssignDateTo = params.stockAssignDateTo;
    }

    logCurlRequest('GET', endpoint, queryParams);

    try {
      const response = await axiosInstance.get(endpoint, {
        params: queryParams,
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<any>(response.data);
      logCurlResponse('GET', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error('Failed to fetch external executions from /order/executions:', err);
      throw err;
    }
  },

  /**
   * 7c. Preview Pending External Supplier Orders (UI Table)
   * GET /order/external-fulfillment/pending
   */
  async getPendingSupplierOrders(params?: PendingExternalOrdersParams): Promise<any[]> {
    const endpoint = '/order/external-fulfillment/pending';
    const queryParams = buildPendingSupplierQueryParams(params);

    logCurlRequest('GET', endpoint, Object.keys(queryParams).length > 0 ? queryParams : undefined);

    try {
      const response = await axiosInstance.get(endpoint, {
        params: queryParams,
        headers: {
          Accept: 'application/json, application/x-ndjson, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<any>(response.data);
      logCurlResponse('GET', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error(
        'Failed to fetch external supplier orders from /order/external-fulfillment/pending:',
        err
      );
      throw err;
    }
  },

  /**
   * 7d. Sent External Supplier Batches List
   * GET /order/external-fulfillment/batches
   */
  async getSentBatches(params?: {
    brandId?: number | string;
    fromDate?: string;
    toDate?: string;
  }): Promise<ExternalSupplierBatchLog[]> {
    const endpoint = '/order/external-fulfillment/batches';
    const queryParams: Record<string, any> = {};
    if (
      params?.brandId !== undefined &&
      params?.brandId !== null &&
      String(params.brandId) !== 'ALL' &&
      String(params.brandId) !== ''
    ) {
      queryParams.brandId = params.brandId;
    }
    if (params?.fromDate) {
      queryParams.fromDate = params.fromDate;
    }
    if (params?.toDate) {
      queryParams.toDate = params.toDate;
    }

    logCurlRequest('GET', endpoint, Object.keys(queryParams).length > 0 ? queryParams : undefined);

    try {
      const response = await axiosInstance.get(endpoint, {
        params: queryParams,
        headers: {
          Accept: 'application/json, application/x-ndjson, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<ExternalSupplierBatchLog>(response.data).filter(
        (b) => b && (b.id !== undefined || b.batchNo)
      );
      logCurlResponse('GET', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error('Failed to fetch sent batches from /order/external-fulfillment/batches:', err);
      throw err;
    }
  },

  /**
   * 7e. Download Sent Batch PO Excel File
   * GET /order/external-fulfillment/batches/{batchId}/download
   */
  async downloadBatchFile(
    batchId: number | string,
    defaultFilename = 'supplier_po_batch.xlsx'
  ): Promise<string> {
    const endpoint = `/order/external-fulfillment/batches/${batchId}/download`;

    logCurlRequest('GET', endpoint);

    try {
      const response = await axiosInstance.get(endpoint, {
        responseType: 'blob',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      });

      const filename = triggerBlobFileDownload(response.data, response.headers, defaultFilename);
      logCurlResponse('GET', endpoint, response.status, `Downloaded: ${filename}`);
      return filename;
    } catch (err: any) {
      console.error(`Failed to download batch ${batchId} file:`, err);
      throw err;
    }
  },

  /**
   * Helper: Check order / execution status by identifiers (Order Ref, Child Order, Execution Ref, AWB)
   * POST /order/executions/status-check
   */
  async statusCheck(identifiers: string[]): Promise<any[]> {
    if (!identifiers || identifiers.length === 0) return [];
    const endpoint = '/order/executions/status-check';
    logCurlRequest('POST', endpoint, undefined, identifiers);

    try {
      const response = await axiosInstance.post(endpoint, identifiers, {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
          'Content-Type': 'application/json',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<any>(response.data);
      logCurlResponse('POST', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error('Failed to status-check identifiers:', err);
      return [];
    }
  },

  /**
   * Resolve Order Ref / Child Order Ref / Execution Ref / Pack Ref / Client Order No / Numeric Execution ID
   * into authoritative executionId(s) via POST /order/executions/status-check (with lookup-details fallback).
   */
  async resolveExecutionIds(identifiers: string[]): Promise<ResolveExecutionResult> {
    const cleanInputs = Array.from(
      new Set(identifiers.map((id) => id.trim()).filter((id) => id.length > 0))
    );
    const resolved: ResolvedExecutionTarget[] = [];
    const errors: { input: string; message: string }[] = [];

    if (cleanInputs.length === 0) {
      return { resolved, errors };
    }

    const statusResults = await this.statusCheck(cleanInputs);
    const matchesByKey = new Map<string, any[]>();

    const addKey = (key: any, item: any) => {
      if (key === undefined || key === null) return;
      const norm = String(key).trim().toLowerCase();
      if (!norm) return;
      const list = matchesByKey.get(norm) || [];
      const itemExecId = item.executionId ?? item.execution_id;
      if (
        itemExecId === undefined ||
        itemExecId === null ||
        !list.some(
          (existing) => String(existing.executionId ?? existing.execution_id) === String(itemExecId)
        )
      ) {
        list.push(item);
        matchesByKey.set(norm, list);
      }
    };

    (statusResults || []).forEach((item) => {
      if (!item || typeof item !== 'object') return;
      addKey(item.matchedValue, item);
      addKey(item.executionRefNo ?? item.execution_ref_no, item);
      addKey(item.childOrderRefNo ?? item.child_order_ref_no, item);
      addKey(item.packRefNo ?? item.pack_ref_no, item);
      addKey(item.orderRefNo ?? item.order_ref_no, item);
      addKey(item.clientOrderNo ?? item.client_order_no, item);
      addKey(item.poNumber ?? item.po_number, item);
      addKey(item.awbNumber ?? item.awb_number, item);
      addKey(item.executionId ?? item.execution_id, item);
    });

    const seenExecIds = new Set<string>();

    for (const input of cleanInputs) {
      const matchedItems = matchesByKey.get(input.toLowerCase()) || [];
      const validMatched = matchedItems.filter(
        (m) =>
          m &&
          (m.executionId ?? m.execution_id) !== undefined &&
          (m.executionId ?? m.execution_id) !== null
      );

      if (validMatched.length > 0) {
        validMatched.forEach((m) => {
          const execId = String(m.executionId ?? m.execution_id).trim();
          if (execId && !seenExecIds.has(execId)) {
            seenExecIds.add(execId);
            resolved.push({
              input,
              executionId: execId,
              executionRefNo: String(
                m.executionRefNo ?? m.execution_ref_no ?? m.matchedValue ?? input
              ),
              orderRefNo: m.orderRefNo ?? m.order_ref_no ?? null,
              statusItem: m,
            });
          }
        });
        continue;
      }

      // Direct numeric Execution ID fallback (e.g. "162170")
      if (/^\d+$/.test(input)) {
        if (!seenExecIds.has(input)) {
          seenExecIds.add(input);
          resolved.push({
            input,
            executionId: input,
            executionRefNo: input,
          });
        }
        continue;
      }

      // Fallback to lookup-details endpoint for references not returned by status-check
      let lookupExecId: string | null = null;
      let lookupExecRef: string | null = null;
      let lookupItem: any = null;
      try {
        const lookupRes = await axiosInstance.get(
          `/order/execution/lookup-details?identifier=${encodeURIComponent(input)}`
        );
        const data = lookupRes.data?.data || lookupRes.data;
        if (data && typeof data === 'object') {
          const rawId = data.execution_id ?? data.executionId;
          if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
            lookupExecId = String(rawId).trim();
            lookupExecRef = String(data.execution_ref_no ?? data.executionRefNo ?? input);
            lookupItem = data;
          }
        }
      } catch {
        // Ignore lookup error and handle below
      }

      if (!lookupExecId) {
        const exeMatch = input.match(/^EXE(\d+)$/i);
        if (exeMatch) {
          lookupExecId = exeMatch[1];
          lookupExecRef = input;
        }
      }

      if (lookupExecId) {
        if (!seenExecIds.has(lookupExecId)) {
          seenExecIds.add(lookupExecId);
          resolved.push({
            input,
            executionId: lookupExecId,
            executionRefNo: lookupExecRef || input,
            statusItem: lookupItem,
          });
        }
      } else {
        errors.push({
          input,
          message: `Execution not found for "${input}".`,
        });
      }
    }

    return { resolved, errors };
  },

  /**
   * 8. Fetch Brand Summary List for External Fulfillment
   * GET /order/external-fulfillment/brands -> NDJSON / JSON / ApiResponse<List<BrandSummary>>
   */
  async getBrands(): Promise<BrandSummary[]> {
    const endpoint = '/order/external-fulfillment/brands';
    logCurlRequest('GET', endpoint);

    try {
      const response = await axiosInstance.get(endpoint, {
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<any>(response.data)
        .filter((b) => b && (b.brandId !== undefined || b.id !== undefined || b.brandName))
        .map((b) => ({
          ...b,
          brandId: Number(b.brandId ?? b.id),
          brandName: b.brandName || b.name || '',
          ccEmails: b.ccEmails ?? b.ccEmail ?? null,
          ccEmail: b.ccEmail ?? b.ccEmails ?? null,
        })) as BrandSummary[];

      logCurlResponse('GET', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error('Failed to fetch brands from /order/external-fulfillment/brands:', err);
      return [];
    }
  },

  /**
   * 8b. Fetch Full Brand Details by Brand ID
   * GET /prod/brands/{brandId} -> ApiResponse<BrandDetail>
   */
  async getBrandById(brandId: number | string): Promise<BrandDetail | null> {
    const cleanId = String(brandId ?? '').trim();
    if (!cleanId) return null;

    if (brandDetailCache.has(cleanId)) {
      return brandDetailCache.get(cleanId)!;
    }

    const endpoint = `/prod/brands/${encodeURIComponent(cleanId)}`;
    logCurlRequest('GET', endpoint);

    const fetchPromise = axiosInstance
      .get<ApiResponse<BrandDetail> | BrandDetail>(endpoint, {
        headers: { Accept: 'application/json, */*' },
      })
      .then((response) => {
        const raw: any = response.data;
        const data: any = raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw;
        if (!data || typeof data !== 'object') return null;

        const detail: BrandDetail = {
          brandId: Number(data.brandId ?? data.id ?? cleanId),
          brandName: data.brandName || data.name || '',
          description: data.description ?? null,
          logoUrl: data.logoUrl ?? null,
          email: data.email ?? null,
          ccEmail: data.ccEmail ?? data.ccEmails ?? null,
          ccEmails: data.ccEmails ?? data.ccEmail ?? null,
          status: data.status,
        };
        logCurlResponse('GET', endpoint, response.status, detail);
        return detail;
      })
      .catch((err) => {
        console.error(`Failed to fetch brand details from ${endpoint}:`, err);
        brandDetailCache.delete(cleanId);
        return null;
      });

    brandDetailCache.set(cleanId, fetchPromise);
    return fetchPromise;
  },

  /**
   * 8c. Bulk Lookup Products by SKUs to resolve brandId / brandName when omitted in status-check
   * POST /prod/products/bulk
   */
  async getProductsBySkusBulk(skus: string[]): Promise<any[]> {
    const cleanSkus = Array.from(new Set(skus.map((s) => s.trim()).filter(Boolean)));
    if (cleanSkus.length === 0) return [];

    const endpoint = '/prod/products/bulk';
    logCurlRequest('POST', endpoint, undefined, cleanSkus);

    try {
      const response = await axiosInstance.post(endpoint, cleanSkus, {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
          'Content-Type': 'application/json',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const items = parseJsonOrNdjson<any>(response.data);
      logCurlResponse('POST', endpoint, response.status, items);
      return items;
    } catch (err) {
      console.error('Failed to bulk fetch products by SKU:', err);
      return [];
    }
  },

  /**
   * 9. Export External Orders Excel with /pending filter params + supplierFormat
   * GET /order/external-fulfillment/excel
   */
  async exportExternalOrdersExcel(params?: ExternalOrdersExcelParams): Promise<Blob> {
    const endpoint = '/order/external-fulfillment/excel';
    const queryParams = buildExternalOrdersExcelQueryParams(params);

    logCurlRequest('GET', endpoint, queryParams);

    try {
      const response = await axiosInstance.get(endpoint, {
        params: queryParams,
        responseType: 'blob',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      });

      logCurlResponse('GET', endpoint, response.status, `Excel Blob (${response.data.size} bytes)`);
      return response.data;
    } catch (err: any) {
      console.error('Failed to export external fulfillment orders to excel:', err);
      throw err;
    }
  },

  /**
   * Triggers download of the External Orders Excel file in browser
   * Reads filename from Content-Disposition header (defaults to external_fulfillment_orders.xlsx)
   */
  async downloadExternalOrdersExcel(params?: ExternalOrdersExcelParams): Promise<string> {
    const endpoint = '/order/external-fulfillment/excel';
    const queryParams = buildExternalOrdersExcelQueryParams(params);

    logCurlRequest('GET', endpoint, queryParams);

    try {
      const response = await axiosInstance.get(endpoint, {
        params: queryParams,
        responseType: 'blob',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      });

      const defaultName = params?.supplierFormat
        ? 'external_supplier_po_orders.xlsx'
        : 'external_fulfillment_orders.xlsx';
      const filename = triggerBlobFileDownload(response.data, response.headers, defaultName);

      logCurlResponse('GET', endpoint, response.status, `Downloaded: ${filename}`);
      return filename;
    } catch (err: any) {
      console.error('Failed to download external fulfillment orders to excel:', err);
      throw err;
    }
  },
};

/**
 * Robust Execution ID extractor
 * Handles:
 * - "ZK07371088-165010287-P1" -> extracts "165010287" (the actual execution ID)
 * - "EXE165010287" -> "165010287"
 * - "165010287" -> "165010287"
 */
export const extractExecutionId = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    // Find numeric part with 5 or more digits (represents executionId in Lakee)
    const execPart = parts.find((p) => /^\d{5,}$/.test(p));
    if (execPart) return execPart;
    if (parts.length >= 2 && /^\d+$/.test(parts[1])) {
      return parts[1];
    }
  }

  const match = trimmed.match(/\d+/);
  return match ? match[0] : trimmed;
};

/**
 * Real order reference identifiers provided for external fulfillment testing
 */
export const SAMPLE_REAL_ORDER_IDS = [
  'ZK07371088-165010287-P1',
  'ZK07371105-165010286-P1',
  'ZK07371090-165010288-P1',
  'ZK07371100-165010290-P1',
  'ZK07371075-165010289-P1',
  'ZK07371103-165010292-P1',
  'ZK07371093-165010296-P1',
  'ZK07371068-165010293-P1',
  'ZK07371067-165010297-P1',
  'ZK07371069-165010299-P1',
  'ZK07371065-165010301-P1',
  'ZK07371064-165010300-P1',
  'ZK07371092-165010306-P1',
];
