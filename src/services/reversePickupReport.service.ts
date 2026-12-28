import axiosInstance from '@/lib/axios';

export interface ReversePickupReportItem {
  'Ticket Number'?: string;
  DATE?: string;
  Status?: string;
  Remarks?: string;
  'ORDER NUMBER'?: string;
  'RVP Awb #'?: string;
  'COMPLAINT BY'?: string;
  CLIENT?: string;
  MODE?: string;
  NAME?: string;
  ADDRESS?: string;
  CITY?: string;
  PIN?: string;
  PHONE?: string;
  PRODUCT?: string;
  QTY?: number | string;
  Wt?: number | string;
  'INVOICE PRICE'?: number | string;
  COMPLAINT?: string;
  DETAILS?: string;
  DATE_2?: string;
  Remarks_2?: string;
  L?: number | string;
  B?: number | string;
  H?: number | string;
  'EXECUTION REF NO'?: string;
  [key: string]: any;
}

export interface ReversePickupPreviewResponse {
  success?: boolean;
  message?: string;
  data?: ReversePickupReportItem[];
  timestamp?: string;
}

const extractFilenameFromHeaders = (headers: any, fallback: string): string => {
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

const downloadExcelFile = async (
  endpoint: string,
  defaultPrefix: string
): Promise<{ blob: Blob; fileName: string }> => {
  try {
    const response = await axiosInstance.get(endpoint, {
      responseType: 'blob',
      headers: {
        Accept: '*/*',
      },
      timeout: 180000,
    });

    const contentType =
      (response.headers?.['content-type'] as string) ||
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const today = new Date().toISOString().slice(0, 10);
    const fileName = extractFilenameFromHeaders(
      response.headers,
      `${defaultPrefix}_${today}.xlsx`
    );

    const blob =
      response.data instanceof Blob
        ? response.data
        : new Blob([response.data], { type: contentType });

    return { blob, fileName };
  } catch (err: any) {
    if (err?.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const parsed = JSON.parse(text);
        if (parsed?.message) {
          throw new Error(parsed.message);
        }
      } catch (parseErr: any) {
        if (parseErr?.message && parseErr.message !== 'Unexpected end of JSON input') {
          throw parseErr;
        }
      }
    }
    throw err;
  }
};

export const reversePickupReportService = {
  /**
   * Fetch Reverse Pickup Report Preview
   * GET /order/execution/reverse-pickup/report/preview
   */
  getPreview: async (): Promise<ReversePickupReportItem[]> => {
    const response = await axiosInstance.get<ReversePickupPreviewResponse | ReversePickupReportItem[]>(
      '/order/execution/reverse-pickup/report/preview',
      {
        headers: {
          Accept: 'application/json, */*',
        },
      }
    );

    const raw = response.data;
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.data)) return raw.data;
    return [];
  },

  /**
   * Download Reverse Pickup Report Excel
   * GET /order/execution/reverse-pickup/report/excel
   */
  downloadExcel: (): Promise<{ blob: Blob; fileName: string }> =>
    downloadExcelFile('/order/execution/reverse-pickup/report/excel', 'Reverse_Pickup_Report'),

  /**
   * Download Reverse Pickup Delhivery Report Excel
   * GET /order/execution/reverse-pickup/report/delhivery/excel
   */
  downloadDelhiveryExcel: (): Promise<{ blob: Blob; fileName: string }> =>
    downloadExcelFile('/order/execution/reverse-pickup/report/delhivery/excel', 'Reverse_Pickup_Delhivery_Report'),

  /**
   * Download Reverse Pickup Bluedart Report Excel
   * GET /order/execution/reverse-pickup/report/bluedart/excel
   */
  downloadBluedartExcel: (): Promise<{ blob: Blob; fileName: string }> =>
    downloadExcelFile('/order/execution/reverse-pickup/report/bluedart/excel', 'Reverse_Pickup_Bluedart_Report'),
};
