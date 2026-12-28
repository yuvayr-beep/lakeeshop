import { PreorderShortageReason } from './preorderMaster';

export interface OrderExecutionTimelineItem {
  id: number;
  executionId?: number;
  status: number;
  statusName?: string;
  action?: string;
  remarks?: string;
  createdBy?: number | string;
  createdAt?: string;
  [key: string]: any;
}

export interface OrderExecutionItem {
  id?: number;
  executionId: number;
  executionRefNo: string;
  childOrderId?: number;
  childOrderRefNo?: string;
  parentOrderId?: number;
  orderRefNo?: string;
  clientOrderNo?: string;
  clientId?: number;
  clientName?: string;
  businessUnitId?: number;
  businessUnitName?: string;
  productId?: number;
  productCode?: string;
  productName?: string;
  clientProductCode?: string;
  clientProductName?: string;
  quantity?: number;
  executionQty?: number;
  executionStatus: number;
  executionStatusName?: string;
  isPreorder: boolean;
  preorderType?: number | null; // 1 = Advance Preorder, 2 = Warehouse Shortage Preorder
  preorderDate?: string | null;
  invoiceTaken: boolean;
  shortageReasonId?: number | null;
  shortageReasonCode?: string | null;
  shortageReasonName?: string | null;
  shortageRemarks?: string | null;
  isHold?: boolean;
  holdReason?: string | null;
  awbNumber?: string | null;
  courierName?: string | null;
  shipMode?: string | null;
  packRefNo?: string | null;
  customerFirstName?: string | null;
  customerLastName?: string | null;
  customerName?: string | null;
  mobile?: string | null;
  alternateMobile?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  orderDate?: string | null;
  brandId?: number | null;
  brandName?: string | null;
  isExternalFulfillment?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  timeline?: OrderExecutionTimelineItem[];
  [key: string]: any;
}

export interface PreorderExecutionFilters {
  isPreorder?: boolean;
  hasPreorderDate?: boolean;
  preorderType?: 1 | 2;
  invoiceTaken?: boolean;
  shortageReasonId?: number;
  preorderDateFrom?: string; // YYYY-MM-DD
  preorderDateTo?: string; // YYYY-MM-DD
  clientId?: number | string;
  businessUnitId?: number | string;
  brandId?: number | string;
  isExternalFulfillment?: boolean;
  productId?: number | string;
  executionStatus?: number;
  isHold?: boolean;
  awbNumber?: string;
  packRefNo?: string;
  executionRefNo?: string;
  [key: string]: any;
}

export interface BulkPreorderRequestDto {
  executionRefNos: string[];
}

export interface BulkPreorderResponseDto {
  status?: boolean;
  success?: boolean;
  message: string;
  data?: {
    successCount: number;
    failureCount: number;
    successExecutionIds: number[];
    failures: Array<{
      executionRefNo?: string;
      executionId?: number;
      reason?: string;
    }>;
  };
  timestamp?: string;
}

export interface PreorderValidationRequestDto {
  preorderType?: string;
  executionRefNos: string[];
}

export interface PreorderValidationItem {
  executionRefNo: string;
  executionId?: number;
  executionStatus?: number;
  executionStatusName?: string;
  childOrderId?: number;
  parentOrderId?: number;
  clientOrderNo?: string;
  orderRefNo?: string;
  clientId?: number;
  clientCode?: string;
  clientName?: string;
  productId?: number;
  productCode?: string;
  productName?: string;
  quantity?: number;
  executionQty?: number;
  eligible: boolean;
  reason?: string | null;
  [key: string]: any;
}

export interface PreorderValidationData {
  totalRequested: number;
  eligibleCount: number;
  ineligibleCount: number;
  eligibleExecutionRefNos: string[];
  items: PreorderValidationItem[];
}

export interface PreorderValidationResponseDto {
  success?: boolean;
  status?: boolean;
  message: string;
  data: PreorderValidationData;
  timestamp?: string;
}

export interface ShortagePreorderRequestDto {
  executionIds: number[];
  shortageReasonId: number;
  remarks?: string;
}

export interface ShortagePreorderResponseDto {
  status?: boolean;
  success?: boolean;
  message: string;
  data?: {
    successCount: number;
    failureCount: number;
    successExecutionIds: number[];
    failures: Array<{
      executionId?: number;
      reason?: string;
    }>;
  };
  timestamp?: string;
}

export interface StockReleaseRequestDto {
  executionRefNos?: string[];
  executionIds?: number[];
}

export interface StockReleaseResponseDto {
  status?: boolean;
  success?: boolean;
  message: string;
  data?: {
    successCount: number;
    failureCount: number;
    successExecutionIds?: number[];
    successExecutionRefNos?: string[];
    failures?: Array<{
      executionRefNo?: string;
      executionId?: number;
      reason?: string;
    }>;
  };
  timestamp?: string;
}

export interface PreorderBatchCancelDto {
  executionIds: number[];
}

export interface PreorderBatchCancelResponseDto {
  status: boolean;
  message: string;
  data?: {
    successCount: number;
    failureCount: number;
    cancelledExecutionIds?: number[];
    failures?: Array<{
      executionId?: number;
      reason?: string;
    }>;
  };
}

export interface PreorderAllocateFailureItem {
  executionId?: number;
  executionRefNo?: string;
  packRefNo?: string;
  reason?: string;
}

export interface PreorderAllocateResultData {
  totalEligible?: number;
  successCount?: number;
  failureCount?: number;
  allocatedExecutionIds?: number[];
  failures?: PreorderAllocateFailureItem[];
}

export interface PreorderAllocateResponseDto {
  success?: boolean;
  status?: boolean;
  message: string;
  data?: PreorderAllocateResultData;
  timestamp?: string;
}

export interface StockSummaryData {
  productId: number;
  productCode?: string;
  productName?: string;
  availableQty: number;
  reservedQty?: number;
  damagedQty?: number;
  soldQty?: number;
  missingQty?: number;
  defectiveQty?: number;
  totalActiveQty?: number;
  relationRole?: string;
  parentId?: number | null;
  totalHierarchicalAvailableQty?: number;
}

export const EXECUTION_STATUS_NAMES: Record<number, string> = {
  1: 'RECEIVED',
  2: 'ACCEPTED',
  3: 'STOCK_ASSIGNED',
  4: 'COURIER_ASSIGNED',
  5: 'AWB_ASSIGNED',
  6: 'INVOICE_PRINTED',
  7: 'OUTSCAN_DONE',
  8: 'IN_TRANSIT',
  9: 'OUT_FOR_DELIVERY',
  10: 'DELIVERED',
  11: 'RTO_INITIATED',
  12: 'RTO_DELIVERED',
  15: 'CANCELLED',
};

export const PREORDER_TYPE_LABELS: Record<number, { label: string; desc: string }> = {
  1: {
    label: 'Advance Pre-Order',
    desc: 'Backordered item early tracking assignment',
  },
  2: {
    label: 'Warehouse Shortage',
    desc: 'Stock missing at packing post-invoice',
  },
};
