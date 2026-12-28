import axiosInstance from '@/lib/axios';
import { AlternateOrderItem, AlternateOrdersFilterParams } from '@/types/alternateOrders';

// Helper to parse NDJSON strings or JSON arrays into typed arrays
const parseNdjson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.items)) return raw.items;
    return [raw as T];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Check if wrapped in JSON array
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // Fall back to line-by-line
      }
    }

    // Check if single JSON object
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.data && Array.isArray(parsed.data)) return parsed.data;
        return [parsed as T];
      } catch {
        // Fall back to line-by-line
      }
    }

    // Line-by-line NDJSON parser
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const results: T[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (Array.isArray(parsed)) results.push(...parsed);
        else results.push(parsed);
      } catch (e) {
        console.warn('NDJSON line parse warning:', line, e);
      }
    }
    return results;
  }
  return [];
};

export const alternateOrdersReportService = {
  /**
   * Fetch Alternate Orders by date range
   * GET /order/executions?orderDateFrom={from}&orderDateTo={to}&isAlternate=true
   */
  getAlternateOrders: async (
    params: AlternateOrdersFilterParams
  ): Promise<AlternateOrderItem[]> => {
    const endpoint = '/order/executions';
    const queryParams: Record<string, any> = {
      orderDateFrom: params.orderDateFrom,
      orderDateTo: params.orderDateTo,
      isAlternate: params.isAlternate ?? true,
    };

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const qs = `orderDateFrom=${params.orderDateFrom}&orderDateTo=${params.orderDateTo}&isAlternate=true`;
    const swaggerUrl = `https://v2.lakeetech.com${endpoint}?${qs}`;
    const proxyUrl = `${origin}/api/proxy${endpoint}?${qs}`;

    console.groupCollapsed(
      `%c🔄 [Alternate Orders API] GET ${endpoint}`,
      'color: #3b82f6; font-weight: bold;'
    );
    console.log(`%cDirect Backend cURL (Swagger / Production):`, 'color: #2563eb; font-weight: bold;');
    console.log(`curl -X 'GET' '${swaggerUrl}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || 'TOKEN'}'`);
    console.log(`%cLocal Proxy cURL:`, 'color: #0284c7; font-weight: bold;');
    console.log(`curl -X 'GET' '${proxyUrl}' -H 'accept: application/x-ndjson' -H 'Authorization: Bearer ${token || 'TOKEN'}'`);
    console.log('Query Parameters:', queryParams);
    console.groupEnd();

    const response = await axiosInstance.get(endpoint, {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    const parsed = parseNdjson<AlternateOrderItem>(response.data);
    return parsed;
  },
};
