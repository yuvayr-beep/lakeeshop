import axiosInstance from '@/lib/axios';

export interface ReleaseStockFailure {
  executionId: number;
  executionRefNo?: string | null;
  reason: string;
}

export interface ReleaseStockResultData {
  successCount: number;
  failureCount: number;
  successExecutionIds: number[];
  successExecutionRefNos: string[] | null;
  failures: ReleaseStockFailure[];
}

export interface ReleaseStockResponse {
  success: boolean;
  message: string;
  data: ReleaseStockResultData;
  timestamp: string;
}

export const releaseStockService = {
  // 1. Standard Release: POST /order/stock-assignment/release/standard
  releaseStandard: async (executionRefNos: string[]): Promise<ReleaseStockResponse> => {
    const payload = {
      executionRefNos: executionRefNos.map((r) => r.trim()).filter((r) => r.length > 0),
    };
    const response = await axiosInstance.post('/order/stock-assignment/release/standard', payload);
    return response.data;
  },

  // 2. External Supplier Release: POST /order/stock-assignment/release/external-supplier
  releaseExternalSupplier: async (executionRefNos: string[]): Promise<ReleaseStockResponse> => {
    const payload = {
      executionRefNos: executionRefNos.map((r) => r.trim()).filter((r) => r.length > 0),
    };
    const response = await axiosInstance.post(
      '/order/stock-assignment/release/external-supplier',
      payload
    );
    return response.data;
  },

  // 3. Ecommerce Release: POST /order/stock-assignment/release/ecommerce-direct
  releaseEcommerceDirect: async (executionRefNos: string[]): Promise<ReleaseStockResponse> => {
    const payload = {
      executionRefNos: executionRefNos.map((r) => r.trim()).filter((r) => r.length > 0),
    };
    const response = await axiosInstance.post(
      '/order/stock-assignment/release/ecommerce-direct',
      payload
    );
    return response.data;
  },
};
