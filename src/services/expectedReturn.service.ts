import axiosInstance from '@/lib/axios';
import { statusCheckReportService, StatusCheckReportDetails } from './statusCheckReport.service';
import { statusCheckBatchService } from './statusCheckBatch.service';

export interface ExecutionTransitionItem {
  identifier: string; // The EXECUTION_ID as string, e.g. "138221"
  statusDate?: string;
  remarks?: string;
  stockStatus?: string; // e.g. "AVAILABLE", "DAMAGED", "UNAVAILABLE"
  evidenceFileUrl?: string | null;
}

export interface ExecutionTransitionPayload {
  type: 'EXECUTION_ID';
  statusId: number; // 12 for EXPECTING_RETURN
  items: ExecutionTransitionItem[];
}

export interface ExecutionTransitionResponse {
  success?: boolean;
  status?: boolean;
  message: string;
  data: number[]; // array of transitioned execution IDs
  timestamp?: string;
}

export const expectedReturnService = {
  // 1. Single Order Status Check
  searchSingle: async (identifier: string): Promise<StatusCheckReportDetails | null> => {
    return statusCheckReportService.getStatusCheckDetails(identifier);
  },

  // 2. Batch Order Status Check (NDJSON Stream)
  searchBatch: async (identifiers: string[]): Promise<StatusCheckReportDetails[]> => {
    return statusCheckBatchService.postBatchStatusCheck(identifiers);
  },

  // 3. Transition Executions to Status #12 (EXPECTING_RETURN)
  transitionExecutions: async (
    items: ExecutionTransitionItem[],
    statusId: number = 12
  ): Promise<ExecutionTransitionResponse> => {
    const payload: ExecutionTransitionPayload = {
      type: 'EXECUTION_ID',
      statusId,
      items,
    };

    const response = await axiosInstance.post<ExecutionTransitionResponse>(
      '/order/execution/transition',
      payload
    );
    return response.data;
  },
};
