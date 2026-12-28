import axiosInstance from '@/lib/axios';
import { GstHsnItem, GstHsnPageData, GstHsnPayload } from '@/types/gstHsn';

export interface GstHsnListParams {
  search?: string;
  page?: number;
  size?: number;
}

const unwrapData = <T>(resData: any): T => {
  if (resData && typeof resData === 'object' && 'data' in resData) {
    return resData.data as T;
  }
  return resData as T;
};

export const gstHsnService = {
  /**
   * GET /prod/gst-hsn?search=&page=0&size=20
   */
  getList: async (params: GstHsnListParams = {}): Promise<GstHsnPageData> => {
    const queryParams: Record<string, string | number> = {
      page: params.page ?? 0,
      size: params.size ?? 20,
    };
    if (params.search && params.search.trim()) {
      queryParams.search = params.search.trim();
    }

    const response = await axiosInstance.get('/prod/gst-hsn', {
      params: queryParams,
      headers: { Accept: 'application/json' },
    });

    const data = unwrapData<Partial<GstHsnPageData>>(response.data);
    return {
      size: Number(data?.size ?? queryParams.size),
      content: Array.isArray(data?.content) ? data.content : [],
      page: Number(data?.page ?? queryParams.page),
      totalElements: Number(data?.totalElements ?? 0),
    };
  },

  /**
   * GET /prod/gst-hsn/{id}
   */
  getById: async (id: number): Promise<GstHsnItem> => {
    const response = await axiosInstance.get(`/prod/gst-hsn/${id}`, {
      headers: { Accept: 'application/json' },
    });
    return unwrapData<GstHsnItem>(response.data);
  },

  /**
   * GET /prod/gst-hsn/code/{hsnCode}
   */
  getByCode: async (hsnCode: string): Promise<GstHsnItem> => {
    const response = await axiosInstance.get(`/prod/gst-hsn/code/${encodeURIComponent(hsnCode.trim())}`, {
      headers: { Accept: 'application/json' },
    });
    return unwrapData<GstHsnItem>(response.data);
  },

  /**
   * POST /prod/gst-hsn
   */
  create: async (payload: GstHsnPayload): Promise<GstHsnItem> => {
    const response = await axiosInstance.post('/prod/gst-hsn', payload, {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });
    return unwrapData<GstHsnItem>(response.data);
  },

  /**
   * PUT /prod/gst-hsn/{id}
   */
  update: async (id: number, payload: GstHsnPayload): Promise<GstHsnItem> => {
    const response = await axiosInstance.put(`/prod/gst-hsn/${id}`, payload, {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });
    return unwrapData<GstHsnItem>(response.data);
  },

  /**
   * DELETE /prod/gst-hsn/{id}
   */
  remove: async (id: number): Promise<{ success: boolean; message: string }> => {
    const response = await axiosInstance.delete(`/prod/gst-hsn/${id}`, {
      headers: { Accept: 'application/json' },
    });
    return {
      success: Boolean(response.data?.success ?? true),
      message: response.data?.message || 'GST HSN/SAC deleted successfully',
    };
  },
};
