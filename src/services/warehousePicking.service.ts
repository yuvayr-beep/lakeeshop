import axiosInstance from '@/lib/axios';
import {
  WarehousePickingBatchItem,
  BatchOrderDetailItem,
  WarehousePickingBatchFilterParams,
} from '@/types/warehousePicking';

// Helper to parse NDJSON or JSON array
const parseNdjsonOrJson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (typeof raw === 'string') {
    const parsed: T[] = [];
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (trimmed) {
        try {
          const item = JSON.parse(trimmed);
          if (Array.isArray(item)) {
            parsed.push(...item);
          } else {
            parsed.push(item);
          }
        } catch (e) {
          console.error('Error parsing NDJSON line:', trimmed, e);
        }
      }
    });
    return parsed;
  }
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.items)) return raw.items;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
  }
  return [];
};

// Helper to trigger browser download and extract filename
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

// Helper to parse error message from Blob response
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

export const warehousePickingService = {
  // A. Download Pending Invoice List Excel (Generates New Batch)
  // POST /courier/invoice-print/list/download?orderIds=...
  downloadPendingInvoiceList: async (orderIds?: (number | string)[]): Promise<string> => {
    try {
      const searchParams = new URLSearchParams();
      if (orderIds && orderIds.length > 0) {
        orderIds.forEach((id) => {
          const trimmed = String(id).trim();
          if (trimmed) searchParams.append('orderIds', trimmed);
        });
      }

      const queryString = searchParams.toString();
      const url = `/courier/invoice-print/list/download${queryString ? `?${queryString}` : ''}`;

      const response = await axiosInstance.post(
        url,
        {},
        {
          headers: {
            Accept:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
          },
          responseType: 'blob',
        }
      );

      const defaultName = `picking_list_${new Date().toISOString().slice(0, 10)}.xlsx`;
      return await triggerBlobDownload(response, defaultName);
    } catch (err: any) {
      const errMsg = await extractBlobErrorMessage(err);
      throw new Error(errMsg);
    }
  },

  // B. List Downloaded Invoice List Batches
  // GET /courier/invoice-print/list/batches?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
  getBatches: async (
    filters?: WarehousePickingBatchFilterParams
  ): Promise<WarehousePickingBatchItem[]> => {
    const params: Record<string, string> = {};
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;

    const response = await axiosInstance.get('/courier/invoice-print/list/batches', {
      params,
      headers: {
        Accept: 'application/json, application/x-ndjson, */*',
      },
      transformResponse: [(data) => {
        // If it's string, we might have NDJSON or raw JSON
        return data;
      }],
    });

    let rawData = response.data;
    if (typeof rawData === 'string') {
      try {
        rawData = JSON.parse(rawData);
      } catch {
        // keep as NDJSON string
      }
    }

    const items = parseNdjsonOrJson<any>(rawData);

    // Normalize batch items
    return items.map((item: any) => ({
      id: item.id ?? item.batchId,
      batchId: item.batchId ?? item.id ?? '',
      batchNo: item.batchNo ?? item.batchNumber ?? (item.batchId ? String(item.batchId) : ''),
      batchNumber: item.batchNumber ?? item.batchNo,
      recordCount: Number(item.recordCount ?? item.orderCount ?? item.totalOrders ?? 0),
      orderCount: Number(item.orderCount ?? item.recordCount ?? item.totalOrders ?? 0),
      totalOrders: Number(item.totalOrders ?? item.recordCount ?? item.orderCount ?? 0),
      batchStatus: item.batchStatus ?? item.status ?? 'GENERATED',
      status: item.status ?? item.batchStatus ?? 'GENERATED',
      createdAt: item.createdAt ?? item.createdDate ?? item.generationTimestamp ?? item.invoiceListDate,
      createdDate: item.createdDate ?? item.createdAt ?? item.generationTimestamp,
      generationTimestamp: item.generationTimestamp ?? item.createdAt,
      invoiceListDate: item.invoiceListDate,
      createdBy: item.createdBy,
      createdByName: item.createdByName ?? (item.createdBy ? String(item.createdBy) : undefined),
    }));
  },

  // C. View Orders in an Invoice List Batch
  // GET /courier/invoice-print/list/batch/{batchId}
  getBatchOrders: async (batchId: string | number): Promise<BatchOrderDetailItem[]> => {
    const response = await axiosInstance.get(
      `/courier/invoice-print/list/batch/${batchId}`,
      {
        headers: {
          Accept: 'application/json, application/x-ndjson, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      }
    );

    return parseNdjsonOrJson<BatchOrderDetailItem>(response.data);
  },

  // D. Re-Download Picking List Excel for an Existing Batch
  // GET /courier/invoice-print/list/batch/{batchId}/download
  downloadBatchExcel: async (
    batchId: string | number,
    batchNo?: string
  ): Promise<string> => {
    try {
      const response = await axiosInstance.get(
        `/courier/invoice-print/list/batch/${batchId}/download`,
        {
          headers: {
            Accept:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
          },
          responseType: 'blob',
        }
      );

      const defaultName = `picking_list_${batchNo || batchId}.xlsx`;
      return await triggerBlobDownload(response, defaultName);
    } catch (err: any) {
      const errMsg = await extractBlobErrorMessage(err);
      throw new Error(errMsg);
    }
  },
};
