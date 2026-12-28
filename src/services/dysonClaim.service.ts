import axiosInstance from '@/lib/axios';
import type {
  DysonClaimRecord,
  DysonClaimUploadResponse,
  DysonClaimListParams,
  DysonClaimMapPayload,
  DysonClaimMapResponse,
  DysonClaimPrintResult,
} from '@/types/dysonClaim';

const parseNdjson = <T>(raw: unknown): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.content)) return obj.content as T[];
    if (obj.data && typeof obj.data === 'object') return [obj.data as T];
    return [obj as T];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') || (trimmed.startsWith('{') && !trimmed.includes('\n'))) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed as T[];
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.data)) return parsed.data as T[];
          if (Array.isArray(parsed.items)) return parsed.items as T[];
          if (Array.isArray(parsed.content)) return parsed.content as T[];
          return [parsed as T];
        }
      } catch {
        // Fall back to line-by-line NDJSON parsing
      }
    }

    const items: T[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const cleanLine = line.trim();
      if (!cleanLine) return;
      try {
        const parsed = JSON.parse(cleanLine);
        if (Array.isArray(parsed)) {
          items.push(...(parsed as T[]));
        } else {
          items.push(parsed as T);
        }
      } catch (err) {
        console.error('Failed to parse Dyson claim NDJSON line:', cleanLine, err);
      }
    });
    return items;
  }
  return [];
};

async function decodeBlobErrorMessage(blob: Blob, fallbackStatus?: number): Promise<string> {
  try {
    const text = await blob.text();
    if (text && text.trim()) {
      try {
        const parsed = JSON.parse(text);
        if (parsed?.message) return String(parsed.message);
        if (parsed?.error) return String(parsed.error);
      } catch {
        if (!text.includes('<html') && !text.includes('<!DOCTYPE')) {
          return text.length > 250 ? `${text.substring(0, 250)}...` : text;
        }
      }
    }
  } catch {
    // ignore blob decoding failures
  }
  return fallbackStatus ? `HTTP ${fallbackStatus} Error` : 'Request failed';
}

export function extractDysonErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeAxios = err as {
      message?: unknown;
      response?: { data?: { message?: unknown; error?: unknown } };
    };
    const respMsg = maybeAxios.response?.data?.message || maybeAxios.response?.data?.error;
    if (typeof respMsg === 'string' && respMsg.trim()) return respMsg;
    if (typeof maybeAxios.message === 'string' && maybeAxios.message.trim()) {
      return maybeAxios.message;
    }
  }
  return fallback;
}

function triggerFileDownload(blobUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export const dysonClaimService = {
  /**
   * 2.1 Download Dyson Claim Upload Template
   * GET /courier/dyson-claim/template
   */
  downloadTemplate: async (): Promise<void> => {
    const response = await axiosInstance.get('/courier/dyson-claim/template', {
      responseType: 'blob',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    let fileName = 'dyson_upload_template.xlsx';
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const match = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (match?.[1]) {
        fileName = match[1].replace(/['"]/g, '').trim();
      }
    }

    const blobUrl = window.URL.createObjectURL(blob);
    triggerFileDownload(blobUrl, fileName);
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 5000);
  },

  /**
   * 2.2 Upload Dyson Claim Excel (.xlsx)
   * POST /courier/dyson-claim/upload
   */
  uploadExcel: async (file: File): Promise<DysonClaimUploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post<DysonClaimUploadResponse>(
      '/courier/dyson-claim/upload',
      formData,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );

    return response.data;
  },

  /**
   * 2.3 List / Filter Dyson Claim Rows (NDJSON)
   * GET /courier/dyson-claim
   */
  listClaims: async (params: DysonClaimListParams = {}): Promise<DysonClaimRecord[]> => {
    const queryParams: Record<string, string | number | boolean> = {};

    if (params.invNo && params.invNo.trim()) {
      queryParams.invNo = params.invNo.trim();
    }
    if (params.serialNo && params.serialNo.trim()) {
      queryParams.serialNo = params.serialNo.trim();
    }
    if (params.prodCode && params.prodCode.trim()) {
      queryParams.prodCode = params.prodCode.trim();
    }
    if (typeof params.mapped === 'boolean') {
      queryParams.mapped = params.mapped;
    }
    queryParams.page = params.page ?? 0;
    queryParams.size = params.size ?? 100;

    const response = await axiosInstance.get('/courier/dyson-claim', {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });

    return parseNdjson<DysonClaimRecord>(response.data);
  },

  /**
   * 2.4 Map Claim Row to Order / Execution / AWB
   * POST /courier/dyson-claim/{id}/map
   */
  mapClaimToOrder: async (
    id: number,
    payload: DysonClaimMapPayload
  ): Promise<DysonClaimMapResponse> => {
    const body: DysonClaimMapPayload = {};
    if (
      payload.executionId !== undefined &&
      payload.executionId !== null &&
      !Number.isNaN(payload.executionId)
    ) {
      body.executionId = payload.executionId;
    }
    if (payload.awbNumber && payload.awbNumber.trim()) {
      body.awbNumber = payload.awbNumber.trim();
    }
    if (payload.orderRefNo && payload.orderRefNo.trim()) {
      body.orderRefNo = payload.orderRefNo.trim();
    }
    if (payload.packRefNo && payload.packRefNo.trim()) {
      body.packRefNo = payload.packRefNo.trim();
    }

    const response = await axiosInstance.post<DysonClaimMapResponse>(
      `/courier/dyson-claim/${id}/map`,
      body,
      {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
      }
    );

    return response.data;
  },

  /**
   * 2.5 Print 1x1 Supplier Claim Tax Invoice PDF (Batch)
   * POST /courier/dyson-claim/print/1x1
   */
  print1x1Pdf: async (
    ids: number[],
    options: { downloadOnly?: boolean } = {}
  ): Promise<DysonClaimPrintResult> => {
    let response;
    try {
      response = await axiosInstance.post(
        '/courier/dyson-claim/print/1x1',
        { ids },
        {
          headers: {
            Accept: 'application/pdf, application/json',
            'Content-Type': 'application/json',
          },
          responseType: 'blob',
          timeout: 600000,
        }
      );
    } catch (err: unknown) {
      const errorObj = err as {
        message?: string;
        response?: { status?: number; data?: Blob | { message?: string } };
      };
      if (errorObj?.response?.data instanceof Blob) {
        errorObj.message = await decodeBlobErrorMessage(
          errorObj.response.data,
          errorObj?.response?.status
        );
      } else if (
        errorObj?.response?.data &&
        typeof errorObj.response.data === 'object' &&
        'message' in errorObj.response.data &&
        errorObj.response.data.message
      ) {
        errorObj.message = String(errorObj.response.data.message);
      }
      throw err;
    }

    const contentType = String(response.headers?.['content-type'] || 'application/pdf');
    if (contentType.includes('application/json') && response.data instanceof Blob) {
      const message = await decodeBlobErrorMessage(response.data, response.status);
      throw new Error(message || 'Failed to generate Dyson 1x1 claim PDF');
    }

    let fileName = `dyson_claim_1x1_${Date.now()}.pdf`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const match = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (match?.[1]) {
        fileName = match[1].replace(/['"]/g, '').trim();
      }
    }

    const blob = new Blob([response.data], { type: 'application/pdf' });
    const blobUrl = window.URL.createObjectURL(blob);

    if (options.downloadOnly) {
      triggerFileDownload(blobUrl, fileName);
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
    } else {
      const opened = window.open(blobUrl, '_blank');
      if (!opened) {
        triggerFileDownload(blobUrl, fileName);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
      }
    }

    return {
      blobUrl,
      fileName,
      sizeBytes: blob.size,
    };
  },
};
