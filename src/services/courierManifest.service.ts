import axiosInstance from '@/lib/axios';
import {
  CourierManifestItem,
  CourierManifestFilterParams,
  CourierManifestSendEmailParams,
  CourierManifestLogParams,
  CourierManifestLog,
  CourierManifestApiResponse,
  CourierManifestSendEmailResponse,
} from '@/types/courierManifest';
import { singleOrderService, ClientItem } from './singleOrder.service';
import { getAuthenticatedUserId, buildExternalDownloadUrl } from './externalFulfillment.service';
import { CourierPartner } from '@/types/courier';

export { buildExternalDownloadUrl };

const buildManifestFilterParams = (filters?: CourierManifestFilterParams): Record<string, any> => {
  const params: Record<string, any> = {};
  if (!filters) return params;

  if (filters.onlyPendingEmail !== undefined) {
    params.onlyPendingEmail = filters.onlyPendingEmail;
  }
  if (filters.clientId) {
    params.clientId = filters.clientId;
  }
  if (filters.courierId) {
    params.courierId = filters.courierId;
  }
  if (filters.shipMode) {
    params.shipMode = filters.shipMode;
  }
  if (filters.fromDate) {
    params.fromDate = filters.fromDate;
  }
  if (filters.toDate) {
    params.toDate = filters.toDate;
  }
  return params;
};

// Helper to trigger browser download
const triggerBlobDownload = (response: any, defaultFilename: string): string => {
  let fileName = defaultFilename;
  const contentDisposition = response.headers?.['content-disposition'];
  if (contentDisposition) {
    const filenameMatch = String(contentDisposition).match(
      /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i
    );
    if (filenameMatch && filenameMatch[1]) {
      try {
        fileName = decodeURIComponent(filenameMatch[1].replace(/['"]/g, '').trim());
      } catch {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }
  }

  const contentType =
    response.headers?.['content-type'] ||
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob([response.data], { type: String(contentType) });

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

// Helper to parse NDJSON or JSON array
const parseNdjson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object' && Array.isArray(raw.data)) return raw.data;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && Array.isArray(parsed.data)) return parsed.data;
    } catch {
      // NDJSON line-by-line fallback
    }
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const result: T[] = [];
    for (const line of lines) {
      try {
        result.push(JSON.parse(line));
      } catch {
        // Ignore malformed NDJSON line
      }
    }
    return result;
  }
  return [];
};

export const courierManifestService = {
  /**
   * 1. GET /courier/manifests/pending
   * Fetch list of pending manifests with optional filters
   */
  async getPendingManifests(filters?: CourierManifestFilterParams): Promise<CourierManifestItem[]> {
    const params = buildManifestFilterParams(filters);

    const response = await axiosInstance.get<CourierManifestApiResponse>(
      '/courier/manifests/pending',
      {
        params,
        headers: {
          accept: 'application/json',
        },
      }
    );

    if (response.data && Array.isArray(response.data.data)) {
      return response.data.data;
    }
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return [];
  },

  /**
   * 2. POST /courier/manifests/send?courierId=...
   * Dispatch manifest email to courier (requires X-USER-ID header)
   */
  async sendManifestEmail(
    params: CourierManifestSendEmailParams
  ): Promise<CourierManifestSendEmailResponse> {
    const queryParams: Record<string, any> = {
      courierId: params.courierId,
    };

    if (params.shipMode) {
      queryParams.shipMode = params.shipMode;
    }
    if (params.fromDate) {
      queryParams.fromDate = params.fromDate;
    }
    if (params.toDate) {
      queryParams.toDate = params.toDate;
    }

    const response = await axiosInstance.post<CourierManifestSendEmailResponse>(
      '/courier/manifests/send',
      '',
      {
        params: queryParams,
        headers: {
          accept: 'application/json',
        },
      }
    );

    return response.data;
  },

  /**
   * 3. GET /courier/manifests/download
   * Stream Excel spreadsheet binary for manifest export
   */
  async downloadManifest(filters?: CourierManifestFilterParams): Promise<string> {
    const params = buildManifestFilterParams(filters);

    const response = await axiosInstance.get('/courier/manifests/download', {
      params,
      responseType: 'blob',
      headers: {
        accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream, */*',
      },
    });

    const defaultFilename = `Courier_Manifest_${new Date().toISOString().slice(0, 10)}.xlsx`;
    return triggerBlobDownload(response, defaultFilename);
  },

  /**
   * 4. GET /courier/manifests/logs
   * List Sent Courier Manifest Batches ordered by id DESC
   */
  async getManifestLogs(params?: CourierManifestLogParams): Promise<CourierManifestLog[]> {
    const queryParams: Record<string, any> = {};
    if (params?.courierId) {
      queryParams.courierId = params.courierId;
    }
    if (params?.fromDate) {
      queryParams.fromDate = params.fromDate;
    }
    if (params?.toDate) {
      queryParams.toDate = params.toDate;
    }

    const response = await axiosInstance.get('/courier/manifests/logs', {
      params: queryParams,
      responseType: 'text',
      transformResponse: [(data) => data],
      headers: {
        accept: 'application/json, application/x-ndjson, */*',
      },
    });

    return parseNdjson<CourierManifestLog>(response.data).filter(
      (log) => log && log.id !== undefined
    );
  },

  /**
   * 5. GET /courier/manifests/logs/{logId}/download
   * Download Sent Manifest Excel file
   */
  async downloadManifestLogFile(
    logId: number | string,
    defaultFilename = `manifest_log_${logId}.xlsx`
  ): Promise<string> {
    const response = await axiosInstance.get(`/courier/manifests/logs/${logId}/download`, {
      responseType: 'blob',
      headers: {
        accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream, */*',
      },
    });

    return triggerBlobDownload(response, defaultFilename);
  },

  /**
   * 6. Helper: Get Clients for dropdown
   */
  async getClients(): Promise<ClientItem[]> {
    try {
      return await singleOrderService.getClients();
    } catch (err) {
      console.error('Error fetching clients for Courier Manifest:', err);
      return [];
    }
  },

  /**
   * 7. Helper: Get Couriers for dropdown
   */
  async getCouriers(): Promise<CourierPartner[]> {
    try {
      const response = await axiosInstance.get('/courier', {
        responseType: 'text',
        headers: {
          accept: 'application/x-ndjson, application/json, text/plain, */*',
        },
      });
      const parsed = parseNdjson<CourierPartner>(response.data);
      return parsed.sort((a, b) =>
        (a.courierName || '').localeCompare(b.courierName || '', undefined, {
          sensitivity: 'base',
        })
      );
    } catch (err) {
      console.error('Error fetching couriers for Courier Manifest:', err);
      return [];
    }
  },
};
