export interface LapixTemplate {
  id: number;
  name: string;
  [key: string]: any;
}

export interface LapixBulkUploadResult {
  batchId: string | number;
  total: number;
  successCount: number;
  failureCount: number;
  message?: string;
  error?: string;
}

export interface LapixLogItem {
  id: number | string;
  batchId?: string | number;
  templateId?: number;
  fullUrl?: string;
  requestPayload?: string | null;
  responseStatus?: number;
  responseBody?: string | null;
  executedAt?: string;
  [key: string]: any;
}

export const apiStatusUpdateService = {
  /**
   * Fetch all available LAPIX status update templates
   * Upstream: GET https://lapix.lakeetech.com/templates
   */
  getTemplates: async (): Promise<LapixTemplate[]> => {
    const res = await fetch('/api/lapix/templates', { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || `Failed to load templates (HTTP ${res.status})`);
    }
    return Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  },

  /**
   * Fetch a single template by ID
   * Upstream: GET https://lapix.lakeetech.com/templates/{id}
   */
  getTemplateById: async (id: number | string): Promise<LapixTemplate | null> => {
    try {
      const res = await fetch(`/api/lapix/templates/${encodeURIComponent(String(id))}`, {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  /**
   * Execute bulk order status update via Excel upload
   * Upstream: POST https://lapix.lakeetech.com/execute/bulk/{templateId}
   * (Proxy automatically attaches Zillion token variable for templateId 18 & 19)
   */
  executeBulkUpload: async (
    templateId: number | string,
    file: File
  ): Promise<LapixBulkUploadResult> => {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`/api/lapix/execute/bulk/${encodeURIComponent(String(templateId))}`, {
      method: 'POST',
      body: formData,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.batchId === undefined || data?.batchId === null) {
      const detail = data?.message || data?.error || `Bulk upload failed (HTTP ${res.status})`;
      throw new Error(detail);
    }

    return data as LapixBulkUploadResult;
  },

  /**
   * Fetch logs for a specific batch ID and date range
   * Upstream: GET https://lapix.lakeetech.com/logs?batchId={batchId}&from={from}&to={to}
   */
  getBatchLogs: async (
    batchId: string | number,
    from: string,
    to: string
  ): Promise<LapixLogItem[]> => {
    const params = new URLSearchParams({
      batchId: String(batchId),
      from,
      to,
    });
    const res = await fetch(`/api/lapix/logs?${params.toString()}`, { cache: 'no-store' });
    const data = await res.json().catch(() => []);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to load batch logs (HTTP ${res.status})`);
    }
    return Array.isArray(data) ? data : [];
  },

  /**
   * Fetch all logs for date range (used for Batch Wise API Logs accordion)
   * Upstream: GET https://lapix.lakeetech.com/logs?from={from}&to={to}&page=0&size=10000
   */
  getLogsByDateRange: async (
    from: string,
    to: string,
    page: number = 0,
    size: number = 10000
  ): Promise<LapixLogItem[]> => {
    const params = new URLSearchParams({
      from,
      to,
      page: String(page),
      size: String(size),
    });
    const res = await fetch(`/api/lapix/logs?${params.toString()}`, { cache: 'no-store' });
    const data = await res.json().catch(() => []);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to load API logs (HTTP ${res.status})`);
    }
    return Array.isArray(data) ? data : [];
  },

  /**
   * Build download URL for batch log CSV export
   * Upstream: GET https://lapix.lakeetech.com/logs/download?batchId={batchId}&from={from}&to={to}
   */
  getDownloadCsvUrl: (batchId: string | number, from: string, to: string): string => {
    const params = new URLSearchParams({
      batchId: String(batchId),
      from,
      to,
    });
    return `/api/lapix/logs/download?${params.toString()}`;
  },
};
