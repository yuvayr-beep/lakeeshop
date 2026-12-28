import axiosInstance from '@/lib/axios';
import {
  InvoiceListPreviewDto,
  InvoiceListPreviewResponseData,
  InvoiceListBatchItem,
  InvoiceListBatchFilterParams,
  InvoiceListFilterRequestDto,
} from '@/types/invoiceList';

// Helper to decode user ID from JWT access token
export const getDecodedUserId = (): string | undefined => {
  if (typeof window === 'undefined') return undefined;
  const token = localStorage.getItem('accessToken');
  if (!token) return undefined;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.sub !== undefined && payload.sub !== null) {
      return String(payload.sub);
    }
    if (payload.userId !== undefined && payload.userId !== null) {
      return String(payload.userId);
    }
    return undefined;
  } catch {
    return undefined;
  }
};

// Helper to parse NDJSON or JSON array
const parseNdjsonOrJson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
    return [raw as T];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.data)) return parsed.data;
        if (Array.isArray(parsed.content)) return parsed.content;
        return [parsed as T];
      }
    } catch {
      // NDJSON line-by-line fallback
    }
    const parsed: T[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const lineTrim = line.trim();
      if (lineTrim) {
        try {
          const item = JSON.parse(lineTrim);
          if (Array.isArray(item)) {
            parsed.push(...item);
          } else if (item && typeof item === 'object' && Array.isArray(item.data)) {
            parsed.push(...item.data);
          } else {
            parsed.push(item);
          }
        } catch (e) {
          console.error('Error parsing line:', lineTrim, e);
        }
      }
    });
    return parsed;
  }
  return [];
};

// Helper to parse categorized preview response { printableInvoices, warehouseDispatchInvoices, nonPrintableInvoices }
const parseInvoiceListPreviewResponse = (raw: any): InvoiceListPreviewResponseData => {
  const empty: InvoiceListPreviewResponseData = {
    printableInvoices: [],
    warehouseDispatchInvoices: [],
    nonPrintableInvoices: [],
  };
  if (!raw) return empty;

  let parsed: any = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return empty;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return {
        ...empty,
        printableInvoices: parseNdjsonOrJson<InvoiceListPreviewDto>(trimmed),
      };
    }
  }

  if (Array.isArray(parsed)) {
    return { ...empty, printableInvoices: parsed };
  }

  if (parsed && typeof parsed === 'object') {
    const candidate =
      parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? parsed.data
        : parsed;

    if (
      candidate &&
      typeof candidate === 'object' &&
      (Array.isArray(candidate.printableInvoices) ||
        Array.isArray(candidate.warehouseDispatchInvoices) ||
        Array.isArray(candidate.nonPrintableInvoices))
    ) {
      return {
        printableInvoices: Array.isArray(candidate.printableInvoices)
          ? candidate.printableInvoices
          : [],
        warehouseDispatchInvoices: Array.isArray(candidate.warehouseDispatchInvoices)
          ? candidate.warehouseDispatchInvoices
          : [],
        nonPrintableInvoices: Array.isArray(candidate.nonPrintableInvoices)
          ? candidate.nonPrintableInvoices
          : [],
      };
    }

    return {
      ...empty,
      printableInvoices: parseNdjsonOrJson<InvoiceListPreviewDto>(parsed),
    };
  }

  return empty;
};

// Helper to trigger browser download and extract error if blob
const triggerBlobDownload = async (
  response: any,
  defaultFilename: string
): Promise<string> => {
  let fileName = defaultFilename;
  const contentDisposition = response.headers?.['content-disposition'];
  if (contentDisposition) {
    const filenameMatch = String(contentDisposition).match(
      /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i
    );
    if (filenameMatch && filenameMatch[1]) {
      try {
        fileName = decodeURIComponent(filenameMatch[1].trim());
      } catch {
        fileName = filenameMatch[1].trim();
      }
    }
  }

  const contentType =
    response.headers?.['content-type'] ||
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const blob = new Blob([response.data], { type: String(contentType) });
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);

  return fileName;
};

// Helper to parse error message from Blob response if request fails
export const extractBlobErrorMessage = async (err: any): Promise<string> => {
  if (err.response?.data instanceof Blob) {
    try {
      const text = await err.response.data.text();
      const json = JSON.parse(text);
      if (json.message) return json.message;
      if (json.error) return json.error;
    } catch {
      // not JSON
    }
  }
  return err.response?.data?.message || err.message || 'An unexpected error occurred.';
};

export const invoiceListService = {
  // 1. POST /courier/invoice/list/preview
  // Fetches pending orders categorized into printableInvoices, warehouseDispatchInvoices, and nonPrintableInvoices
  getPendingInvoiceListPreview: async (
    filter?: InvoiceListFilterRequestDto
  ): Promise<InvoiceListPreviewResponseData> => {
    const payload: InvoiceListFilterRequestDto = {
      requestType: filter?.requestType || 'ALL',
      ...(filter?.requestType && filter.requestType !== 'ALL' && filter.requestValue && filter.requestValue.length > 0
        ? { requestValue: filter.requestValue }
        : {}),
      ...(filter?.clientId && filter.clientId.length > 0 ? { clientId: filter.clientId } : {}),
    };

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    console.group('%c🔍 [API 1: PREVIEW INVOICE LIST ORDERS]', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'POST https://v2.lakeetech.com/courier/invoice/list/preview');
    console.log('%cPayload Body:', 'color: #f59e0b; font-weight: bold;', payload);
    console.log(
      '%c📋 cURL Preview:',
      'color: #10b981; font-weight: bold;',
      `curl -X POST "https://v2.lakeetech.com/courier/invoice/list/preview" \\\n` +
        `  -H "Authorization: Bearer ${token || '<TOKEN>'}" \\\n` +
        `  -H "Accept: application/json" \\\n` +
        `  -H "Content-Type: application/json" \\\n` +
        `  -d '${JSON.stringify(payload)}'`
    );
    console.groupEnd();

    const response = await axiosInstance.post('/courier/invoice/list/preview', payload, {
      headers: {
        Accept: 'application/json, application/x-ndjson, */*',
        'Content-Type': 'application/json',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    return parseInvoiceListPreviewResponse(response.data);
  },

  // 2. POST /courier/invoice/list/download
  // Streams Excel picking sheet, creates batch (ILB-YYYYMMDD-XXXXXX), and marks targeted orders as downloaded
  downloadPendingInvoiceListExcel: async (
    filter?: InvoiceListFilterRequestDto,
    userId?: string | number
  ): Promise<string> => {
    try {
      const payload: InvoiceListFilterRequestDto = {
        requestType: filter?.requestType || 'ALL',
        ...(filter?.requestType && filter.requestType !== 'ALL' && filter.requestValue && filter.requestValue.length > 0
          ? { requestValue: filter.requestValue }
          : {}),
        ...(filter?.clientId && filter.clientId.length > 0 ? { clientId: filter.clientId } : {}),
      };

      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';

      const headers: Record<string, string> = {
        Accept:
          'application/octet-stream, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
        'Content-Type': 'application/json',
      };

      console.group('%c🚀 [API 2: DOWNLOAD INVOICE LIST & CREATE BATCH]', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'POST https://v2.lakeetech.com/courier/invoice/list/download');
      console.log('%cHeaders:', 'color: #8b5cf6; font-weight: bold;', headers);
      console.log('%cPayload Body:', 'color: #f59e0b; font-weight: bold;', payload);
      console.log(
        '%c📋 cURL Download & Batch Creation:',
        'color: #10b981; font-weight: bold;',
        `curl -X POST "https://v2.lakeetech.com/courier/invoice/list/download" \\\n` +
          `  -H "Authorization: Bearer ${token || '<TOKEN>'}" \\\n` +
          `  -H "Accept: application/octet-stream" \\\n` +
          `  -H "Content-Type: application/json" \\\n` +
          `  -d '${JSON.stringify(payload)}' \\\n` +
          `  --output invoice_list.xlsx`
      );
      console.groupEnd();

      const response = await axiosInstance.post('/courier/invoice/list/download', payload, {
        headers,
        responseType: 'blob',
      });
      const defaultName = `invoice_list_${new Date().toISOString().slice(0, 10)}.xlsx`;
      return await triggerBlobDownload(response, defaultName);
    } catch (err: any) {
      const errMsg = await extractBlobErrorMessage(err);
      throw new Error(errMsg);
    }
  },

  // 3. GET /courier/invoice/list/batches
  // Historical list of all generated invoice list batches
  getInvoiceListBatches: async (
    filters?: InvoiceListBatchFilterParams
  ): Promise<InvoiceListBatchItem[]> => {
    const params: Record<string, string> = {};
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;

    const response = await axiosInstance.get('/courier/invoice/list/batches', {
      params,
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.data && Array.isArray(response.data.data)) {
      return response.data.data;
    }
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return [];
  },

  // 4. GET /courier/invoice/list/batch/{batchId}
  // Inspect orders belonging to a specific batch
  getOrdersByBatchId: async (batchId: number): Promise<InvoiceListPreviewDto[]> => {
    const response = await axiosInstance.get(`/courier/invoice/list/batch/${batchId}`, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    return parseNdjsonOrJson<InvoiceListPreviewDto>(response.data);
  },

  // 5. GET /courier/invoice/list/batch/{batchId}/download
  // Re-downloads the original Excel sheet for a previous batch
  downloadBatchExcel: async (batchId: number, batchNo?: string): Promise<string> => {
    try {
      const response = await axiosInstance.get(
        `/courier/invoice/list/batch/${batchId}/download`,
        {
          headers: {
            Accept:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
          },
          responseType: 'blob',
        }
      );
      const defaultName = `invoice_list_${batchNo || batchId}.xlsx`;
      return await triggerBlobDownload(response, defaultName);
    } catch (err: any) {
      const errMsg = await extractBlobErrorMessage(err);
      throw new Error(errMsg);
    }
  },

  // 6. GET /client
  // Fetch master list of clients for filtering
  getClients: async (): Promise<{ id: number; clientCode?: string; clientName: string }[]> => {
    const response = await axiosInstance.get('/client', {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    return parseNdjsonOrJson<{ id: number; clientCode?: string; clientName: string }>(response.data);
  },
};
