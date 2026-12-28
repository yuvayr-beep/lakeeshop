import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const extractFilenameFromHeaders = (headers: any): string | null => {
  const disposition = headers?.['content-disposition'] || headers?.['Content-Disposition'];
  if (!disposition) return null;
  const match = String(disposition).match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1].trim());
    } catch {
      return match[1].trim();
    }
  }
  return null;
};

const triggerBlobDownload = (data: BlobPart, filename: string, mimeType = XLSX_MIME) => {
  const blob = data instanceof Blob && data.type ? data : new Blob([data], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

const extractErrorMessage = async (err: any, fallback: string): Promise<string> => {
  const raw = err?.response?.data;
  if (raw instanceof Blob) {
    try {
      const text = await raw.text();
      const parsed = JSON.parse(text);
      if (parsed?.message) return String(parsed.message);
    } catch {
      // Ignore non-JSON error blob
    }
  } else if (raw?.message) {
    return String(raw.message);
  }
  return err?.message || fallback;
};

export interface StockReportExcelOptions {
  endpoint: string;
  params?: Record<string, any>;
  defaultFilename: string;
  reportName: string;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
}

/**
 * Downloads a stock report Excel file, supporting both:
 * 1) Direct binary .xlsx responses (e.g. Content-Type spreadsheetml / PK zip header)
 * 2) Async export-job responses ({ data: { jobId } } -> poll /stock/reports/export-jobs/{jobId})
 */
export const downloadStockReportExcel = async ({
  endpoint,
  params,
  defaultFilename,
  reportName,
  pollIntervalMs = 2000,
  maxPollAttempts = 60,
}: StockReportExcelOptions): Promise<void> => {
  const toastId = toast.loading(`Generating ${reportName} Excel report...`);

  try {
    const res = await axiosInstance.get(endpoint, {
      params,
      responseType: 'blob',
      headers: { Accept: '*/*' },
    });

    const responseBlob =
      res.data instanceof Blob ? res.data : new Blob([res.data], { type: XLSX_MIME });
    const contentType = String(
      res.headers?.['content-type'] || responseBlob.type || ''
    ).toLowerCase();
    const headText = (await responseBlob.slice(0, 256).text()).trim();

    const looksLikeJson =
      !headText.startsWith('PK') &&
      (contentType.includes('application/json') ||
        headText.startsWith('{') ||
        headText.startsWith('['));

    if (!looksLikeJson) {
      const filename = extractFilenameFromHeaders(res.headers) || defaultFilename;
      triggerBlobDownload(responseBlob, filename, contentType || XLSX_MIME);
      toast.success(`${reportName} Excel downloaded successfully!`, { id: toastId });
      return;
    }

    // Async export job flow
    let parsed: any;
    try {
      parsed = JSON.parse(await responseBlob.text());
    } catch {
      throw new Error('Invalid response received from Excel export endpoint.');
    }

    const jobData = parsed?.data || parsed;
    const jobId = jobData?.jobId;

    if (!jobId) {
      throw new Error(parsed?.message || 'Failed to receive Export Job ID.');
    }

    toast.loading(`Export job ${String(jobId).slice(0, 8)}... initialized. Generating file...`, {
      id: toastId,
    });

    for (let attempt = 1; attempt <= maxPollAttempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));

      const statusRes = await axiosInstance.get(`/stock/reports/export-jobs/${jobId}`, {
        headers: { Accept: '*/*' },
      });
      const currentJob = statusRes.data?.data || statusRes.data;
      const status = String(currentJob?.status || '').toUpperCase();

      if (status === 'SUCCESS' || status === 'COMPLETED') {
        toast.loading(`Downloading ${reportName} Excel...`, { id: toastId });
        const downloadPath = currentJob?.downloadUrl || `/stock/reports/download/${jobId}`;
        const fileRes = await axiosInstance.get(downloadPath, {
          responseType: 'blob',
          headers: { Accept: '*/*' },
        });
        const filename =
          currentJob?.fileName || extractFilenameFromHeaders(fileRes.headers) || defaultFilename;
        triggerBlobDownload(fileRes.data, filename, XLSX_MIME);
        toast.success(`${reportName} Excel generated and downloaded!`, { id: toastId });
        return;
      }

      if (status === 'FAILED' || status === 'ERROR') {
        throw new Error(currentJob?.errorMessage || 'Excel export failed on server.');
      }

      toast.loading(`Processing ${reportName} export... (${status || 'PENDING'})`, {
        id: toastId,
      });
    }

    throw new Error('Excel export timed out while waiting for server completion.');
  } catch (err: any) {
    console.error(`Error exporting ${reportName} Excel:`, err);
    const msg = await extractErrorMessage(err, `Failed to export ${reportName} Excel`);
    toast.error(msg, { id: toastId });
  }
};
