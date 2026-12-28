import axiosInstance from '@/lib/axios';
import {
  OutscanBarcodeType,
  OutscanStatusUpdateRequest,
  OutscanStatusUpdateResponse,
  OutscanScanRecord,
  OutscanUploadResponse,
} from '@/types/outscan';

const STORAGE_KEY = 'lakee_outscan_history_v1';
const COOKIE_KEY = 'lakee_outscan_recent';

/**
 * Cookie helper functions
 */
export function setCookie(name: string, value: string, days: number = 7) {
  if (typeof document === 'undefined') return;
  const date = new Date();
  date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
  const expires = `expires=${date.toUTCString()}`;
  document.cookie = `${name}=${encodeURIComponent(value)};${expires};path=/;SameSite=Lax`;
}

export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const nameEQ = `${name}=`;
  const ca = document.cookie.split(';');
  for (let i = 0; i < ca.length; i++) {
    let c = ca[i].trim();
    if (c.indexOf(nameEQ) === 0) {
      try {
        return decodeURIComponent(c.substring(nameEQ.length, c.length));
      } catch {
        return c.substring(nameEQ.length, c.length);
      }
    }
  }
  return null;
}

export function deleteCookie(name: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Lax`;
}

/**
 * Audio feedback for warehouse scanning
 */
export function playSuccessBeep() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.12);
  } catch (_) {}
}

export function playErrorBeep() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, ctx.currentTime);
    osc.frequency.setValueAtTime(240, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);
  } catch (_) {}
}

/**
 * Detects whether an API or record message signifies a failed state transition
 */
export function isTransitionFailedMessage(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('no executions were transitioned') ||
    lower.includes('may not exist') ||
    lower.includes('already in or beyond') ||
    lower.includes('beyond target status') ||
    lower.includes('not found') ||
    lower.includes('failed') ||
    lower.includes('error') ||
    lower.includes('invalid')
  );
}

/**
 * Validates and sanitizes scan records so that records containing failure messages
 * are strictly categorized as 'FAILED'
 */
export function sanitizeScanRecords(records: OutscanScanRecord[]): OutscanScanRecord[] {
  if (!Array.isArray(records)) return [];
  return records.map((rec) => {
    if (rec.status === 'SUCCESS' && isTransitionFailedMessage(rec.message)) {
      return {
        ...rec,
        status: 'FAILED',
      };
    }
    return rec;
  });
}

// Helper to log cURL request matching lakeetech API and local Next.js proxy
const logCurlRequest = (
  method: string,
  endpoint: string,
  body?: any,
  acceptHeader = 'application/json'
) => {
  if (typeof window === 'undefined') return;

  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';
  const swaggerUrl = `https://v2.lakeetech.com${endpoint}`;
  const origin = window.location.origin;
  const proxyUrl = `${origin}/api/proxy${endpoint}`;

  let bodyStr = '';
  if (body) {
    bodyStr = ` \\\n  -d '${typeof body === 'string' ? body : JSON.stringify(body, null, 2)}'`;
  }

  const swaggerCurl = `curl -X '${method}' \\\n  '${swaggerUrl}' \\\n  -H 'accept: ${acceptHeader}' \\\n  -H 'Authorization: Bearer ${token}'${
    body ? " \\\n  -H 'Content-Type: application/json'" : ''
  }${bodyStr}`;

  const proxyCurl = `curl -X '${method}' \\\n  '${proxyUrl}' \\\n  -H 'accept: ${acceptHeader}' \\\n  -H 'Authorization: Bearer ${token}'${
    body ? " \\\n  -H 'Content-Type: application/json'" : ''
  }${bodyStr}`;

  console.groupCollapsed(
    `%c🌐 API cURL [${method}] ${endpoint}`,
    'color: #3b82f6; font-weight: bold;'
  );
  console.log('%cDirect Backend (Swagger / Production):', 'color: #10b981; font-weight: bold;');
  console.log(swaggerCurl);
  console.log('%cLocal Proxy (Browser Network):', 'color: #6366f1; font-weight: bold;');
  console.log(proxyCurl);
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

export const outscanService = {
  /**
   * Transitions shipment lifecycle status to OUTSCAN_DONE
   * POST /courier/invoice/status/update
   */
  async updateOutscanStatus(
    payload: OutscanStatusUpdateRequest
  ): Promise<OutscanStatusUpdateResponse> {
    logCurlRequest('POST', '/courier/invoice/status/update', payload);
    try {
      const response = await axiosInstance.post<OutscanStatusUpdateResponse>(
        '/courier/invoice/status/update',
        payload
      );
      logCurlResponse('POST', '/courier/invoice/status/update', response.status, response.data);
      return response.data;
    } catch (err: any) {
      if (typeof window !== 'undefined') {
        console.groupCollapsed(
          `%c❌ API Error [POST] /courier/invoice/status/update`,
          'color: #ef4444; font-weight: bold;'
        );
        console.log('%cError Details:', 'color: #ef4444;', err.response?.data || err.message);
        console.groupEnd();
      }
      throw err;
    }
  },

  /**
   * Load scan history from localStorage and cookie
   */
  loadHistory(): OutscanScanRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return sanitizeScanRecords(parsed);
        }
      }
      // Fallback to cookie if localStorage is empty
      const cookieData = getCookie(COOKIE_KEY);
      if (cookieData) {
        const parsed = JSON.parse(cookieData);
        if (Array.isArray(parsed)) {
          return sanitizeScanRecords(parsed);
        }
      }
    } catch (e) {
      console.warn('Failed to parse outscan history:', e);
    }
    return [];
  },

  /**
   * Save scan history to both localStorage and cookie
   */
  saveHistory(records: OutscanScanRecord[]): void {
    if (typeof window === 'undefined') return;
    try {
      const sanitized = sanitizeScanRecords(records);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));

      // In cookie, store the recent 30 scans to fit safely inside the 4KB browser limit
      const recent = sanitized.slice(0, 30);
      setCookie(COOKIE_KEY, JSON.stringify(recent), 7);
    } catch (e) {
      console.warn('Failed to save outscan history:', e);
    }
  },

  /**
   * Clear outscan history
   */
  clearHistory(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      deleteCookie(COOKIE_KEY);
    } catch (e) {
      console.warn('Failed to clear outscan history:', e);
    }
  },

  /**
   * Download sample template for outscan / status upload
   * GET /courier/invoice/status/upload/template?format=xlsx
   */
  async downloadUploadTemplate(format: string = 'xlsx'): Promise<void> {
    const response = await axiosInstance.get(
      '/courier/invoice/status/upload/template',
      {
        params: { format },
        responseType: 'blob',
        headers: {
          Accept: '*/*',
        },
      }
    );

    const filename = `status_upload_template.${format}`;
    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },

  /**
   * Upload file for status update (e.g. statusId 7 OUTSCAN_DONE)
   * POST /courier/invoice/status/upload?type=AWB&statusId=7
   */
  async uploadOutscanFile(
    file: File,
    type: OutscanBarcodeType,
    statusId: number = 7,
    defaultStatusDate?: string
  ): Promise<OutscanUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const params: Record<string, any> = {
      type,
      statusId,
    };
    if (defaultStatusDate) {
      params.defaultStatusDate = defaultStatusDate;
    }

    const response = await axiosInstance.post<OutscanUploadResponse>(
      '/courier/invoice/status/upload',
      formData,
      {
        params,
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/json',
        },
      }
    );

    return response.data;
  },
};
