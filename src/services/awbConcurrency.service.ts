import axiosInstance from '@/lib/axios';

export interface CourierServiceSummary {
  id: number;
  courierId: number;
  serviceCode: string;
  serviceName: string;
  serviceType: string;
  status: boolean;
  sequenceNumber?: number | null;
  priorityType?: string | null;
  maxAssignPerDay?: number | null;
}

export interface CourierAwbConcurrencyDetail {
  courierServiceId: number;
  courierId?: number | null;
  courierCode?: string | null;
  courierName?: string | null;
  serviceName?: string | null;
  active?: boolean | null;
  mandatoryAwbForInvoice?: boolean | null;
  awbJobConcurrency: number;
  version?: number | null;
  outboxSequenceId?: number | null;
  syncSource?: string | null;
  synchronizedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

const parseNdjson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    return [raw as T];
  }
  if (typeof raw !== 'string') return [];

  const trimmed = raw.trim();
  if (!trimmed) return [];

  try {
    const direct = JSON.parse(trimmed);
    if (Array.isArray(direct)) return direct;
    if (direct && typeof direct === 'object') {
      if (Array.isArray(direct.data)) return direct.data;
      return [direct as T];
    }
  } catch {
    // Parse NDJSON lines
  }

  const parsed: T[] = [];
  trimmed.split(/\r?\n/).forEach((line) => {
    const l = line.trim();
    if (!l) return;
    try {
      const obj = JSON.parse(l);
      if (Array.isArray(obj)) {
        parsed.push(...obj);
      } else if (obj && typeof obj === 'object') {
        if (Array.isArray(obj.data)) parsed.push(...obj.data);
        else parsed.push(obj as T);
      }
    } catch {
      // Ignore malformed line
    }
  });
  return parsed;
};

export const awbConcurrencyService = {
  // 1. GET /courier/services?status=all (NDJSON)
  getAllCourierServices: async (): Promise<CourierServiceSummary[]> => {
    const response = await axiosInstance.get('/courier/services?status=all', {
      headers: {
        Accept: 'application/x-ndjson, application/json',
      },
      responseType: 'text',
      transformResponse: [(d) => d],
    });
    return parseNdjson<CourierServiceSummary>(response.data);
  },

  // 2. GET /order/execution/awb-assignment/courier/{courierServiceId}/concurrency
  getCourierConcurrency: async (
    courierServiceId: number
  ): Promise<CourierAwbConcurrencyDetail> => {
    const response = await axiosInstance.get(
      `/order/execution/awb-assignment/courier/${courierServiceId}/concurrency`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    const payload = response.data;
    if (payload && payload.success === false) {
      throw new Error(payload.message || 'Failed to fetch courier AWB concurrency');
    }
    return payload?.data ?? payload;
  },

  // 3. PATCH /order/execution/awb-assignment/courier/{courierServiceId}/concurrency?value={value}
  updateCourierConcurrency: async (
    courierServiceId: number,
    value: number
  ): Promise<{ message: string; data: CourierAwbConcurrencyDetail }> => {
    const response = await axiosInstance.patch(
      `/order/execution/awb-assignment/courier/${courierServiceId}/concurrency?value=${encodeURIComponent(
        value
      )}`,
      undefined,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    const payload = response.data;
    if (payload && payload.success === false) {
      throw new Error(payload.message || 'Failed to update courier AWB concurrency');
    }
    return {
      message: payload?.message || `Courier AWB job concurrency updated to ${value}`,
      data: payload?.data ?? payload,
    };
  },
};
