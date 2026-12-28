import axiosInstance from '@/lib/axios';
import {
  RandomOutscanItem,
  RandomOutscanReportParams,
  RandomOutscanScanResponse,
} from '@/types/randomOutscan';

export const randomOutscanService = {
  /**
   * POST /order/execution/random-outscan/scan
   */
  scanPackRef: async (packRefNo: string): Promise<RandomOutscanScanResponse> => {
    const cleanRef = packRefNo.trim();
    const response = await axiosInstance.post<RandomOutscanScanResponse>(
      '/order/execution/random-outscan/scan',
      { packRefNo: cleanRef },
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
   * GET /order/execution/random-outscan/report
   */
  getReport: async (params: RandomOutscanReportParams = {}): Promise<RandomOutscanItem[]> => {
    const queryParams: Record<string, string | number> = {};

    if (params.fromDate && params.fromDate.trim()) {
      queryParams.fromDate = params.fromDate.trim();
    }
    if (params.toDate && params.toDate.trim()) {
      queryParams.toDate = params.toDate.trim();
    }
    if (params.courierId !== undefined && params.courierId !== null && !Number.isNaN(params.courierId)) {
      queryParams.courierId = params.courierId;
    }
    if (
      params.courierServiceId !== undefined &&
      params.courierServiceId !== null &&
      !Number.isNaN(params.courierServiceId)
    ) {
      queryParams.courierServiceId = params.courierServiceId;
    }
    if (params.shipMode && params.shipMode.trim()) {
      queryParams.shipMode = params.shipMode.trim();
    }
    if (params.scanStatus && params.scanStatus.trim()) {
      queryParams.scanStatus = params.scanStatus.trim();
    }
    if (params.packRefNo && params.packRefNo.trim()) {
      queryParams.packRefNo = params.packRefNo.trim();
    }

    const response = await axiosInstance.get('/order/execution/random-outscan/report', {
      params: queryParams,
      headers: {
        Accept: 'application/json',
      },
    });

    const raw = response.data;
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.data)) return raw.data;
    return [];
  },
};
