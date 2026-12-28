import axiosInstance from '@/lib/axios';
import {
  OrderExecutionItem,
  OrderExecutionTimelineItem,
  PreorderExecutionFilters,
  BulkPreorderRequestDto,
  BulkPreorderResponseDto,
  PreorderValidationRequestDto,
  PreorderValidationResponseDto,
  ShortagePreorderRequestDto,
  ShortagePreorderResponseDto,
  StockReleaseRequestDto,
  StockReleaseResponseDto,
  PreorderBatchCancelDto,
  PreorderBatchCancelResponseDto,
  PreorderAllocateResponseDto,
  StockSummaryData,
} from '@/types/preorder';
import { PreorderShortageReason } from '@/types/preorderMaster';
import { preorderMasterService } from './preorderMaster.service';

/**
 * Extracts current userId from localStorage auth token if present
 */
const getUserId = (): string | undefined => {
  if (typeof window === 'undefined') return undefined;
  const token = localStorage.getItem('accessToken');
  if (!token) return undefined;
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const decoded = JSON.parse(atob(parts[1]));
      return decoded.userId || decoded.sub || decoded.id;
    }
  } catch {
    // ignore decode error
  }
  return undefined;
};

/**
 * Helper to parse NDJSON strings, arrays, or wrapped objects
 */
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

    // Check if entire text is a JSON array
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }

    // Check if entire text is a JSON object with data array
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && Array.isArray(parsed.data)) return parsed.data;
        if (parsed && Array.isArray(parsed.items)) return parsed.items;
        if (parsed && typeof parsed === 'object') return [parsed as T];
      } catch {}
    }

    // Parse line by line NDJSON
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const results: T[] = [];
    for (const line of lines) {
      try {
        const item = JSON.parse(line.trim());
        if (item && typeof item === 'object') {
          if (Array.isArray(item.data)) {
            results.push(...item.data);
          } else {
            results.push(item);
          }
        }
      } catch (err) {
        console.warn('NDJSON parsing line warning:', line, err);
      }
    }
    return results;
  }

  return [];
};

export const preorderService = {
  /**
   * 1. Query / Filter Executions (NDJSON Stream)
   * GET /order/executions
   */
  getExecutions: async (filters?: PreorderExecutionFilters): Promise<OrderExecutionItem[]> => {
    const queryParams: Record<string, any> = {};

    if (filters) {
      if (filters.isPreorder !== undefined) queryParams.isPreorder = filters.isPreorder;
      if (filters.hasPreorderDate !== undefined)
        queryParams.hasPreorderDate = filters.hasPreorderDate;
      if (filters.preorderType !== undefined && String(filters.preorderType) !== 'ALL') {
        queryParams.preorderType = filters.preorderType;
      }
      if (filters.invoiceTaken !== undefined) queryParams.invoiceTaken = filters.invoiceTaken;
      if (filters.shortageReasonId && String(filters.shortageReasonId) !== 'ALL') {
        queryParams.shortageReasonId = filters.shortageReasonId;
      }
      if (filters.preorderDateFrom) queryParams.preorderDateFrom = filters.preorderDateFrom;
      if (filters.preorderDateTo) queryParams.preorderDateTo = filters.preorderDateTo;
      if (filters.clientId && String(filters.clientId) !== 'ALL') {
        queryParams.clientId = filters.clientId;
      }
      if (filters.businessUnitId && String(filters.businessUnitId) !== 'ALL') {
        queryParams.businessUnitId = filters.businessUnitId;
      }
      if (filters.brandId && String(filters.brandId) !== 'ALL') {
        queryParams.brandId = filters.brandId;
      }
      if (filters.isExternalFulfillment !== undefined) {
        queryParams.isExternalFulfillment = filters.isExternalFulfillment;
      }
      if (filters.productId && String(filters.productId) !== 'ALL') {
        queryParams.productId = filters.productId;
      }
      if (filters.executionStatus !== undefined && String(filters.executionStatus) !== 'ALL') {
        queryParams.executionStatus = filters.executionStatus;
      }
      if (filters.isHold !== undefined) queryParams.isHold = filters.isHold;
      if (filters.awbNumber?.trim()) queryParams.awbNumber = filters.awbNumber.trim();
      if (filters.packRefNo?.trim()) queryParams.packRefNo = filters.packRefNo.trim();
      if (filters.executionRefNo?.trim())
        queryParams.executionRefNo = filters.executionRefNo.trim();
    }

    const response = await axiosInstance.get('/order/executions', {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjson<OrderExecutionItem>(response.data);
  },

  /**
   * Validate Execution Ref Numbers for Pre-Order
   * POST /order/stock-assignment/preorder/validate
   */
  validatePreorder: async (
    executionRefNos: string[],
    preorderType: string = 'ADVANCE_SHIPPING'
  ): Promise<PreorderValidationResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, */*',
    };

    const payload: PreorderValidationRequestDto = {
      preorderType,
      executionRefNos,
    };
    const response = await axiosInstance.post(
      '/order/stock-assignment/preorder/validate',
      payload,
      { headers }
    );

    return response.data;
  },

  /**
   * 2. Convert to Advance Pre-Order (Type 1 Create)
   * POST /order/stock-assignment/preorder
   */
  convertToAdvancePreorder: async (executionRefNos: string[]): Promise<BulkPreorderResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, */*',
    };

    const payload: BulkPreorderRequestDto = { executionRefNos };
    const response = await axiosInstance.post('/order/stock-assignment/preorder', payload, {
      headers,
    });

    return response.data;
  },

  /**
   * 3. Record Warehouse Shortage Pre-Order (Type 2 Create)
   * POST /order/stock-assignment/preorder/shortage
   */
  recordWarehouseShortage: async (
    payload: ShortagePreorderRequestDto
  ): Promise<ShortagePreorderResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, */*',
    };

    const response = await axiosInstance.post(
      '/order/stock-assignment/preorder/shortage',
      payload,
      {
        headers,
      }
    );

    return response.data;
  },

  /**
   * 4. Pre-Order Release Action
   * POST /order/stock-assignment/release/preorder
   */
  releasePreorder: async (
    params: string[] | number[] | StockReleaseRequestDto
  ): Promise<StockReleaseResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, */*',
    };

    let payload: StockReleaseRequestDto;
    if (Array.isArray(params)) {
      if (params.length > 0 && typeof params[0] === 'number') {
        payload = { executionIds: params as number[] };
      } else {
        payload = { executionRefNos: params as string[] };
      }
    } else {
      payload = params;
    }

    const response = await axiosInstance.post('/order/stock-assignment/release/preorder', payload, {
      headers,
    });

    return response.data;
  },

  /**
   * 5. Single Execution Cancellation
   * POST /order/executions/{executionId}/cancel
   */
  cancelExecution: async (executionId: number): Promise<any> => {
    const headers: Record<string, string> = {
      Accept: 'application/json, */*',
    };

    const response = await axiosInstance.post(
      `/order/executions/${executionId}/cancel`,
      {},
      {
        headers,
      }
    );

    return response.data;
  },

  /**
   * 6. Batch Execution Cancellation
   * POST /order/executions/cancel-batch
   */
  cancelExecutionsBatch: async (
    executionIds: number[]
  ): Promise<PreorderBatchCancelResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, */*',
    };

    const payload: PreorderBatchCancelDto = { executionIds };
    const response = await axiosInstance.post('/order/executions/cancel-batch', payload, {
      headers,
    });

    return response.data;
  },

  /**
   * 6b. Allocate Pre-Orders by Execution IDs
   * POST /order/execution/preorder/allocate/executions
   */
  allocatePreorderExecutions: async (
    executionIds: number[]
  ): Promise<PreorderAllocateResponseDto> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, */*',
    };

    const response = await axiosInstance.post(
      '/order/execution/preorder/allocate/executions',
      executionIds,
      { headers }
    );

    let raw = response.data;
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw.trim());
      } catch {
        // leave raw as-is if not valid JSON
      }
    }

    return raw;
  },

  /**
   * 6c. Get Product Stock Summary
   * GET /stock/summary/{productId}
   */
  getStockSummary: async (productId: number): Promise<StockSummaryData | null> => {
    const response = await axiosInstance.get(`/stock/summary/${productId}`, {
      headers: {
        Accept: '*/*',
      },
    });
    return response.data?.data ?? response.data ?? null;
  },

  /**
   * 7. Execution Event Timeline
   * GET /order/executions/{id}/timeline
   */
  getExecutionTimeline: async (executionId: number): Promise<OrderExecutionTimelineItem[]> => {
    const response = await axiosInstance.get(`/order/executions/${executionId}/timeline`, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjson<OrderExecutionTimelineItem>(response.data);
  },

  /**
   * 8. Download Filtered Pre-Order Excel Report
   * GET /order/executions/excel
   */
  downloadExcelReport: async (filters?: PreorderExecutionFilters): Promise<Blob> => {
    const queryParams: Record<string, any> = {};

    if (filters) {
      if (filters.isPreorder !== undefined) queryParams.isPreorder = filters.isPreorder;
      if (filters.hasPreorderDate !== undefined)
        queryParams.hasPreorderDate = filters.hasPreorderDate;
      if (filters.preorderType !== undefined && String(filters.preorderType) !== 'ALL') {
        queryParams.preorderType = filters.preorderType;
      }
      if (filters.invoiceTaken !== undefined) queryParams.invoiceTaken = filters.invoiceTaken;
      if (filters.shortageReasonId && String(filters.shortageReasonId) !== 'ALL') {
        queryParams.shortageReasonId = filters.shortageReasonId;
      }
      if (filters.preorderDateFrom) queryParams.preorderDateFrom = filters.preorderDateFrom;
      if (filters.preorderDateTo) queryParams.preorderDateTo = filters.preorderDateTo;
      if (filters.clientId && String(filters.clientId) !== 'ALL') {
        queryParams.clientId = filters.clientId;
      }
      if (filters.businessUnitId && String(filters.businessUnitId) !== 'ALL') {
        queryParams.businessUnitId = filters.businessUnitId;
      }
      if (filters.brandId && String(filters.brandId) !== 'ALL') {
        queryParams.brandId = filters.brandId;
      }
      if (filters.isExternalFulfillment !== undefined) {
        queryParams.isExternalFulfillment = filters.isExternalFulfillment;
      }
      if (filters.productId && String(filters.productId) !== 'ALL') {
        queryParams.productId = filters.productId;
      }
      if (filters.executionStatus !== undefined && String(filters.executionStatus) !== 'ALL') {
        queryParams.executionStatus = filters.executionStatus;
      }
      if (filters.isHold !== undefined) queryParams.isHold = filters.isHold;
    }

    const response = await axiosInstance.get('/order/executions/excel', {
      params: queryParams,
      responseType: 'blob',
    });

    return response.data;
  },

  /**
   * 9. Master Shortage Reasons lookup
   */
  getShortageReasons: async (): Promise<PreorderShortageReason[]> => {
    return preorderMasterService.getShortageReasons();
  },

  /**
   * 10. Client Pre-Order Policy
   */
  getClientPreorderPolicy: async (clientId: number | string) => {
    return preorderMasterService.getClientPreorderPolicy(clientId);
  },

  updateClientPreorderPolicy: async (clientId: number | string, allowPreorder: boolean) => {
    return preorderMasterService.updateClientPreorderPolicy(clientId, allowPreorder);
  },
};
