import axiosInstance from '@/lib/axios';
import { StatusCheckReportDetails, statusCheckReportService } from './statusCheckReport.service';

export interface MarkCourierLostResponse {
  success: boolean;
  message: string;
  data?: number; // e.g. 138224 (Execution ID)
  timestamp?: string;
  [key: string]: any;
}

export const courierLostService = {
  // Search executions using Status Check API (POST /order/executions/status-check)
  searchExecutions: async (identifier: string): Promise<StatusCheckReportDetails[]> => {
    const url = '/order/executions/status-check';
    const payload = [identifier.trim()];

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;
    const payloadStr = JSON.stringify(payload);

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/x-ndjson, application/json, */*' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/x-ndjson, application/json, */*' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;

    console.group('%c🚀 [Courier Lost - Status Check API] REQUEST cURL', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.log('Payload:', payload);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, payload, {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
          'Content-Type': 'application/json',
        },
        responseType: 'text',
      });

      const results: StatusCheckReportDetails[] = [];
      if (typeof response.data === 'string') {
        const rawText = response.data.trim();
        if (rawText) {
          const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
          for (const line of lines) {
            try {
              const parsed = JSON.parse(line.trim());
              if (parsed && typeof parsed === 'object') {
                if (parsed.data && typeof parsed.data === 'object') {
                  results.push(parsed.data);
                } else if (parsed.executionId || parsed.orderRefNo || parsed.clientOrderNo || parsed.matchedValue) {
                  results.push(parsed);
                }
              }
            } catch {
              // Ignore line parse failure
            }
          }
          if (results.length === 0) {
            try {
              const single = JSON.parse(rawText);
              if (Array.isArray(single)) results.push(...single);
              else if (single && typeof single === 'object') {
                if (Array.isArray(single.data)) results.push(...single.data);
                else results.push(single);
              }
            } catch {
              // Ignore
            }
          }
        }
      } else if (Array.isArray(response.data)) {
        results.push(...response.data);
      } else if (response.data && typeof response.data === 'object') {
        if (Array.isArray(response.data.data)) results.push(...response.data.data);
        else results.push(response.data);
      }

      console.group(`%c✅ [Courier Lost - Status Check API] RESPONSE (${results.length} found)`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Results:', results);
      console.groupEnd();

      return results;
    } catch (err: any) {
      console.group('%c❌ [Courier Lost - Status Check API] ERROR', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      throw err;
    }
  },

  // Mark Execution as Courier Lost
  // POST /order/execution/lost/{executionRefNo}?remarks={remarks}&statusDate={statusDate}
  markExecutionAsLost: async (
    executionRefNo: string,
    remarks: string,
    statusDate: string
  ): Promise<MarkCourierLostResponse> => {
    const cleanRefNo = executionRefNo.trim();
    const queryParams = new URLSearchParams({
      remarks: remarks.trim() || 'Courier lost',
      statusDate: statusDate.trim() || new Date().toISOString(),
    });
    const url = `/order/execution/lost/${cleanRefNo}?${queryParams.toString()}`;

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H 'Authorization: Bearer ${token}'` : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: */*'${authHeader} \\\n  -d ''`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: */*'${authHeader} \\\n  -d ''`;

    console.group(`%c🚀 [Mark Courier Lost API] REQUEST cURL [POST] ${url}`, 'color: #f97316; font-weight: bold; font-size: 13px;');
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.groupEnd();

    try {
      const response = await axiosInstance.post<MarkCourierLostResponse>(url, '', {
        headers: {
          accept: '*/*',
          'Content-Type': 'application/json',
        },
      });

      console.group(`%c✅ [Mark Courier Lost API] RESPONSE (${response.status})`, 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('Status Code:', response.status);
      console.log('Response Body:', response.data);
      console.groupEnd();

      return response.data;
    } catch (err: any) {
      console.group(`%c❌ [Mark Courier Lost API] ERROR`, 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.error('Status:', err?.response?.status);
      console.error('Error Details:', err?.response?.data || err?.message);
      console.groupEnd();
      throw err;
    }
  },
};
