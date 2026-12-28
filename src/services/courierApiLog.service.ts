import axiosInstance from '@/lib/axios';
import {
  CourierApiLogFilterParams,
  CourierApiLogResponse,
  CourierApiLogItem,
} from '@/types/courierApiLog';

export const courierApiLogService = {
  // 1. Query Filtered API Logs
  getApiLogs: async (params: CourierApiLogFilterParams): Promise<CourierApiLogResponse> => {
    const query: Record<string, any> = {};
    if (params.assignmentMode && params.assignmentMode !== 'ALL') {
      query.assignmentMode = params.assignmentMode;
    }
    if (params.courierId && params.courierId !== 'ALL' && params.courierId !== '') {
      query.courierId = params.courierId;
    }
    if (params.apiStatus && params.apiStatus !== 'ALL') {
      query.apiStatus = params.apiStatus;
    }
    if (params.fromDate) query.fromDate = params.fromDate;
    if (params.toDate) query.toDate = params.toDate;
    if (params.search?.trim()) query.search = params.search.trim();
    if (params.page !== undefined) query.page = params.page;
    if (params.limit !== undefined) query.limit = params.limit;

    const res = await axiosInstance.get('/courier/awb/logs', {
      params: query,
      headers: { Accept: 'application/json, application/x-ndjson, text/plain, */*' },
    });

    const data = res.data;

    // Resilient parsing:
    // Case 1: Standard wrapper { status: 200, success: true, data: { totalRecords, page, limit, items } }
    if (data?.data && Array.isArray(data.data.items)) {
      return {
        totalRecords: Number(data.data.totalRecords ?? data.data.items.length),
        page: Number(data.data.page ?? 0),
        limit: Number(data.data.limit ?? 50),
        items: data.data.items,
      };
    }

    // Case 2: { totalRecords, items }
    if (Array.isArray(data?.items)) {
      return {
        totalRecords: Number(data.totalRecords ?? data.items.length),
        page: Number(data.page ?? 0),
        limit: Number(data.limit ?? 50),
        items: data.items,
      };
    }

    // Case 3: Direct array
    if (Array.isArray(data)) {
      return {
        totalRecords: data.length,
        page: 0,
        limit: data.length,
        items: data,
      };
    }

    // Case 4: NDJSON string
    if (typeof data === 'string') {
      const items: CourierApiLogItem[] = [];
      data.split(/\r?\n/).forEach((l) => {
        const trimmed = l.trim();
        if (trimmed) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) items.push(...parsed);
            else if (parsed.id != null || parsed.orderRefNo != null) items.push(parsed);
          } catch {}
        }
      });
      return {
        totalRecords: items.length,
        page: 0,
        limit: items.length,
        items,
      };
    }

    return {
      totalRecords: 0,
      page: 0,
      limit: 50,
      items: [],
    };
  },

  // 2. Download API Log Audit Excel Report
  downloadExcelReport: async (params: CourierApiLogFilterParams): Promise<void> => {
    const query: Record<string, any> = {};
    if (params.assignmentMode && params.assignmentMode !== 'ALL') {
      query.assignmentMode = params.assignmentMode;
    }
    if (params.courierId && params.courierId !== 'ALL' && params.courierId !== '') {
      query.courierId = params.courierId;
    }
    if (params.apiStatus && params.apiStatus !== 'ALL') {
      query.apiStatus = params.apiStatus;
    }
    if (params.fromDate) query.fromDate = params.fromDate;
    if (params.toDate) query.toDate = params.toDate;
    if (params.search?.trim()) query.search = params.search.trim();

    const response = await axiosInstance.get('/courier/awb/logs/download', {
      params: query,
      responseType: 'blob',
      headers: { Accept: '*/*' },
    });

    const nowStr = new Date().toISOString().slice(0, 10);
    const filename = `Courier_API_Log_Audit_${nowStr}.xlsx`;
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

  // 3. Helper to get courier partner options
  getCourierPartners: async (): Promise<Array<{ id: number; name: string; code: string }>> => {
    try {
      const res = await axiosInstance.get('/courier', {
        params: { status: 'all' },
        headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
      });
      let raw = res.data;
      let list: any[] = [];
      if (Array.isArray(raw)) list = raw;
      else if (typeof raw === 'object' && Array.isArray(raw?.data)) list = raw.data;
      else if (typeof raw === 'string') {
        raw.split(/\r?\n/).forEach((l: string) => {
          if (l.trim()) {
            try {
              const item = JSON.parse(l.trim());
              if (Array.isArray(item)) list.push(...item);
              else if (item?.id) list.push(item);
            } catch {}
          }
        });
      }
      return list
        .filter((c) => c && c.id)
        .map((c) => ({
          id: c.id,
          name: c.courierName || c.businessName || `Courier ${c.id}`,
          code: c.courierCode || '',
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  },
};
